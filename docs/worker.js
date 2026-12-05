import createOpenSCAD from "./vendor/openscad.js";

let compiled;
function engineCode() {
  if (!compiled) {
    compiled = fetch(new URL("./vendor/openscad.wasm", import.meta.url))
      .then(response => {
        if (!response.ok) throw new Error("无法加载 OpenSCAD 引擎。");
        return response.arrayBuffer();
      })
      .then(bytes => WebAssembly.compile(bytes))
      .catch(error => { compiled = undefined; throw error; });
  }
  return compiled;
}

function decode(stl) {
  if (stl.byteLength < 84) throw new Error("模型为空。");
  const view = new DataView(stl);
  const count = view.getUint32(80, true);
  if (!count || stl.byteLength !== 84 + 50 * count) throw new Error("STL 网格格式无效。");
  const points = new Float32Array(count * 9);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let triangle = 0; triangle < count; triangle++) {
    for (let v = 0; v < 3; v++) {
      const offset = 96 + triangle * 50 + v * 12;
      const p = [view.getFloat32(offset, true), view.getFloat32(offset + 4, true),
                 view.getFloat32(offset + 8, true)];
      for (let d = 0; d < 3; d++) {
        min[d] = Math.min(min[d], p[d]);
        max[d] = Math.max(max[d], p[d]);
      }
      points.set(p, triangle * 9 + v * 3);
    }
  }
  return {points, size: min.map((v,i)=>Number((max[i]-v).toFixed(2)))};
}

self.onmessage = async ({data: {id, code, defaults}}) => {
  try {
    let stl;
    if (defaults) {
      const example = await fetch(new URL("./examples/"+id+".stl", import.meta.url));
      if (!example.ok) throw new Error("找不到默认模型示例。");
      stl = await example.arrayBuffer();
    } else {
      const binary = await engineCode();
      const messages = [];
      const module = await new Promise((resolve, reject) => {
        createOpenSCAD({
          print: () => {},
          printErr: (line) => messages.push(line),
          instantiateWasm(imports, finish) {
            WebAssembly.instantiate(binary, imports).then(finish, reject);
            return {};
          }
        }).then(resolve,reject);
      });
      module.FS.writeFile("/model.scad", code);
      const exit = module.callMain(["/model.scad","--backend","Manifold",
        "--export-format","binstl","-o","/model.stl"]);
      if (exit || messages.some(s=>s.startsWith("ERROR:"))) {
        throw new Error(messages.find(s=>s.startsWith("ERROR:"))||"OpenSCAD 无法生成这组参数。");
      }
      stl = module.FS.readFile("/model.stl").slice().buffer;
    }
    const result=decode(stl);
    self.postMessage({...result,stl},[result.points.buffer, stl]);
  } catch (error) {
    self.postMessage({error:error.message});
  }
};

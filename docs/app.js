import {attachViewer} from "./viewer.js";

const $=id=>document.getElementById(id);
const editor=$("editor"), fields=$("fields"), canvas=$("mesh"), photo=$("photo");
const status=$("status"), build=$("build"), download=$("download"), scad=$("scad"), spinner=$("spinner");
const angles=[...document.querySelectorAll("[data-view]")];
let viewer;
try {viewer=attachViewer(canvas);} catch(e) {console.warn(e);}
let model=null, built=null, busy=false, queued=false, revision=0;
const worker=new Worker(new URL("./worker.js",import.meta.url),{type:"module"});
const sources=new Map();
function downloadFile(data, filename, type){
  const url=URL.createObjectURL(new Blob([data],{type}));
  const a=document.createElement("a");
  a.href=url;a.download=filename;
  document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),10000);
}
async function loadModel(id){
  if (!sources.has(id)){
    const response=await fetch(new URL(`./models/${id}.scad`,import.meta.url));
    if(!response.ok) throw new Error("无法读取 SCAD 模型。");
    sources.set(id,await response.text());
  }
  return sources.get(id);
}
function runModel(id,code,defaults){
  return new Promise((resolve,reject)=>{
    const failed=()=>{worker.removeEventListener("message",done);reject(new Error("OpenSCAD 工作线程未能启动。"));};
    const done=({data})=>{
      worker.removeEventListener("error",failed);
      if(data.error) reject(new Error(data.error)); else resolve(data);
    };
    worker.addEventListener("error",failed,{once:true});
    worker.addEventListener("message",done,{once:true});
    worker.postMessage({id,code,defaults});
  });
}

function message(text,error=false) {
  status.textContent=text;
  status.dataset.error=String(error);
}
function formValues() {
  return Object.fromEntries(model.fields.map(f=>[f.key,editor.elements[f.key].valueAsNumber]));
}
function markDirty() {
  revision++;
  download.disabled=true;scad.disabled=true;
  $("dimensions").textContent=canvas.hidden?"等待更新":"显示上次生成的模型 · 参数待更新";
  message("参数已修改。更新预览后可下载新文件。");

}
function setView(name) {
  for(const el of angles) el.setAttribute("aria-pressed",String(el.dataset.view===name));
  viewer?.setView(name);
}
function choose(next) {
  model=next;built=null;
  const url=new URL(location.href);
  url.searchParams.set("model",next.id);
  history.replaceState(null,"",url);
  $("model-title").textContent=next.label;
  $("category").textContent=next.group;
  photo.src=new URL(`./photos/${next.id}.png`,import.meta.url);photo.hidden=false;canvas.hidden=true;
  for(const el of angles) el.disabled=true;
  for(const el of document.querySelectorAll(".model")) {
    el.setAttribute("aria-current",String(el.dataset.id===next.id));
  }
  fields.replaceChildren();
  for(const field of next.fields) {
    const node=document.createElement("div");
    node.className="field";
    const label=document.createElement("label");
    label.htmlFor="field-"+field.key;label.textContent=field.label;
    const input=document.createElement("input");
    Object.assign(input,{type:"number",name:field.key,id:label.htmlFor,min:field.min,max:field.max,
                        step:field.step,value:field.value,required:true,inputMode:field.step<1?"decimal":"numeric"});
    const wrap=document.createElement("div");
    wrap.className="number";wrap.append(input);
    if(field.unit){
      const unit=document.createElement("span");unit.textContent=field.unit;wrap.append(unit);
    }
    const range=document.createElement("small");
    range.id="range-"+field.key;
    input.setAttribute("aria-describedby",range.id);
    range.textContent=`${field.min}–${field.max}${field.unit ? " "+field.unit : ""}${field.step>1 ? " · 步长 "+field.step : ""}`;
    node.append(label,wrap,range);fields.append(node);
  }
  markDirty();
  requestBuild();
}
function drawCatalog(items) {
  let group, name;
  for(const item of items) {
    if(item.group!==name){
      name=item.group;
      group=document.createElement("section");group.className="family";
      const title=document.createElement("h3");title.textContent=name;
      group.append(title);$("catalog").append(group);
    }
    const button=document.createElement("button");
    button.type="button";button.className="model";button.textContent=item.label;button.dataset.id=item.id;
    button.onclick=()=>{if(model?.id!==item.id) choose(item);};group.append(button);
  }
}
async function requestBuild() {
  if(!model||!editor.reportValidity()) return;
  if(busy){queued=true;return;}
  busy=true;queued=false;build.disabled=true;download.disabled=true;scad.disabled=true;spinner.hidden=false;
  const current=revision;
  $("dimensions").textContent="正在生成三维模型";
  message("正在本机浏览器中生成网格…");
  try {
    const selected=model, values=formValues();
    const template=await loadModel(selected.id);
    const defaults=selected.fields.every(field=>field.value===values[field.key]);
    let code=template;
    for(const field of selected.fields){
      const key=field.key;
      const assignment=new RegExp(`^${key} = [^;]+;`,"m");
      code=code.replace(assignment,`${key} = ${values[key]};`);
    }
    if(current!==revision) return;
    const data=await runModel(selected.id,code,defaults);
    if(current!==revision) return;
    if(viewer){
      canvas.hidden=false;photo.hidden=true;
      viewer.setMesh(data.points);
      setView("iso");
      for(const el of angles) el.disabled=false;
    }
    built={stl:data.stl,code,name:[selected.id,...Object.values(values)].join("-")};
    download.disabled=false;scad.disabled=false;
    $("dimensions").textContent=data.size.join(" × ")+" mm";
    message(viewer?"预览、STL 和 SCAD 已就绪。":"文件已就绪。当前浏览器无法显示三维模型，画面为默认参考图。");
  } catch(error) {
    if(current===revision){
      $("dimensions").textContent="未生成";
      message(error.message,true);
    }
  } finally {
    busy=false;build.disabled=false;spinner.hidden=true;
    if(queued) requestBuild();
  }
}
editor.addEventListener("submit",event=>{event.preventDefault();requestBuild();});
editor.addEventListener("input",markDirty);
$("reset").onclick=()=>{
  if(!model) return;
  for(const f of model.fields) editor.elements[f.key].value=f.value;
  markDirty();requestBuild();
};
download.onclick=()=>{if(built&&!download.disabled) downloadFile(built.stl,built.name+".stl","model/stl");};
scad.onclick=()=>{if(built&&!scad.disabled) downloadFile(built.code,built.name+".scad","text/plain");};
for(const angle of angles) angle.onclick=()=>setView(angle.dataset.view);
fetch(new URL("./catalog.json",import.meta.url)).then(response=>{
  if(!response.ok) throw new Error("无法读取模型目录。");
  return response.json();
}).then(rows=>{
  const data=rows.filter(entry=>!entry.source);
  if(!data.length){
    location.replace(new URL("./",import.meta.url));
    return;
  }
  drawCatalog(data);
  const id=new URL(location.href).searchParams.get("model");
  choose(data.find(entry=>entry.id===id)||data[0]);
}).catch(error=>message(error.message,true));

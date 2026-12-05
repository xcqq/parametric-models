const presets = {iso:[0.70,0.48],front:[0,0],back:[Math.PI,0],top:[0,Math.PI/2]};
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const unit = v => { const n = Math.hypot(...v) || 1; return v.map(x=>x/n); };

function createProgram(gl) {
  const source = [
    `attribute vec3 point;
      attribute vec3 normal;
      uniform vec3 right, up, depth;
      uniform vec2 scale;
      varying vec3 lightNormal;
      void main() {
        gl_Position=vec4(dot(point,right)*scale.x,dot(point,up)*scale.y,-dot(point,depth)*0.35,1.0);
        lightNormal=vec3(dot(normal,right),dot(normal,up),dot(normal,depth));
      }`,
    `precision mediump float;
      varying vec3 lightNormal;
      void main() {
        vec3 n=normalize(lightNormal);
        if (!gl_FrontFacing) n=-n;
        float key=max(dot(n,normalize(vec3(-0.48,0.76,0.54))),0.0);
        float fill=max(dot(n,normalize(vec3(0.65,-0.4,0.65))),0.0);
        vec3 base=vec3(0.43,0.48,0.72);
        gl_FragColor=vec4(base*(0.56+0.65*key+0.16*fill),1.0);
      }`
  ];
  const program=gl.createProgram();
  for (const [i,type] of [gl.VERTEX_SHADER,gl.FRAGMENT_SHADER].entries()) {
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source[i]);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  return program;
}

function prepareMesh(coords) {
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<coords.length;i++) {
    const j=i%3;
    min[j]=Math.min(min[j],coords[i]); max[j]=Math.max(max[j],coords[i]);
  }
  const mid=min.map((v,i)=>(v+max[i])/2);
  const size=Math.max(...min.map((v,i)=>max[i]-v));
  const vertices=new Float32Array(coords.length*2);
  for(let i=0;i<coords.length;i+=9) {
    const a=coords.subarray(i,i+3),b=coords.subarray(i+3,i+6),c=coords.subarray(i+6,i+9);
    const normal=unit(cross(Array.from(b,(x,j)=>x-a[j]),Array.from(c,(x,j)=>x-a[j])));
    for(let p=0;p<3;p++) for(let j=0;j<3;j++) {
      vertices[i*2+p*6+j]=(coords[i+p*3+j]-mid[j])*1.57/size;
      vertices[i*2+p*6+3+j]=normal[j];
    }
  }
  return vertices;
}

export function attachViewer(canvas) {
  const gl=canvas.getContext("webgl",{alpha:true,antialias:true});
  if(!gl) return null;
  const program=createProgram(gl);
  const buffer=gl.createBuffer();
  gl.enable(gl.DEPTH_TEST);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  for (const [i,name] of ["point","normal"].entries()) {
    const loc=gl.getAttribLocation(program,name);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc,3,gl.FLOAT,false,24,i*12);
  }
  const uniforms=Object.fromEntries(["right","up","depth","scale"].map(name=>[name,gl.getUniformLocation(program,name)]));
  let az=presets.iso[0],el=presets.iso[1],zoom=1,count=0,drag=null;
  const limitAngle=()=>{el=Math.max(-Math.PI/2,Math.min(Math.PI/2,el));};
  function draw() {
    if(canvas.hidden) return;
    const dpr=Math.min(window.devicePixelRatio||1,2);
    const w=Math.max(1,Math.round(canvas.clientWidth*dpr)),h=Math.max(1,Math.round(canvas.clientHeight*dpr));
    if(canvas.width!==w||canvas.height!==h) {canvas.width=w;canvas.height=h;}
    gl.viewport(0,0,w,h);
    gl.clearColor(0,0,0,0);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    if(!count) return;
    const right=[Math.cos(az),Math.sin(az),0];
    const depth=[Math.sin(az)*Math.cos(el),-Math.cos(az)*Math.cos(el),Math.sin(el)];
    const up=cross(depth,right);
    gl.uniform3fv(uniforms.right,right);
    gl.uniform3fv(uniforms.up,up);
    gl.uniform3fv(uniforms.depth,depth);
    gl.uniform2f(uniforms.scale,0.82*zoom*Math.min(1,h/w),0.82*zoom*Math.min(1,w/h));
    gl.drawArrays(gl.TRIANGLES,0,count);
  }
  function changeZoom(scale) {zoom=Math.max(0.35,Math.min(5,zoom*scale)); draw();}
  new ResizeObserver(draw).observe(canvas);
  canvas.addEventListener("pointerdown",e=>{
    drag=[e.clientX,e.clientY]; canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove",e=>{
    if(!drag) return;
    az-=(e.clientX-drag[0])*0.012;el+=(e.clientY-drag[1])*0.012;
    limitAngle();drag=[e.clientX,e.clientY];draw();
  });
  canvas.addEventListener("lostpointercapture",()=>{drag=null;});
  canvas.addEventListener("wheel",e=>{e.preventDefault();changeZoom(Math.exp(-e.deltaY*0.001));},{passive:false});
  canvas.addEventListener("keydown",e=>{
    const move={ArrowLeft:[-0.12,0],ArrowRight:[0.12,0],ArrowUp:[0,0.12],ArrowDown:[0,-0.12]}[e.key];
    if(move){e.preventDefault();az+=move[0];el+=move[1];limitAngle();draw();}
    if(e.key==="+"||e.key==="="){e.preventDefault();changeZoom(1.14);}
    if(e.key==="-"){e.preventDefault();changeZoom(1/1.14);}
  });
  return {
    setMesh(coords) {
      const data=prepareMesh(coords);
      gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
      count=data.length/6;draw();
    },
    setView(preset) { [az,el]=presets[preset]; zoom=1;draw(); }
  };
}

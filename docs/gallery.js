const cards=document.getElementById("cards");
const filters=document.getElementById("filters");
const search=document.getElementById("search");
const empty=document.getElementById("empty");
let models=[], selected=null;
function text(tag, value, className){
  const element=document.createElement(tag);
  if(className) element.className=className;
  element.textContent=value;
  return element;
}
function setFilters(){
  for(const group of [null,...new Set(models.map(model=>model.group))]){
    const button=text("button",group||"全部");
    button.type="button";
    button.setAttribute("aria-pressed",String(group===selected));
    button.onclick=()=>{
      selected=group;
      for(const entry of filters.children) entry.setAttribute("aria-pressed",String(entry===button));
      render();
    };
    filters.append(button);
  }
}
function render(){
  cards.replaceChildren();
  const query=search.value.trim().toLocaleLowerCase();
  const visible=models.filter(model=>(!selected||selected===model.group)
    && [model.label,model.description,model.group,model.id].join(" ").toLocaleLowerCase().includes(query));
  for(const model of visible){
    const article=document.createElement("article");
    article.className="card";
    const link=document.createElement("a");
    const figure=document.createElement("figure");
    if(model.source){
      link.href=model.source;
      figure.className="pegboard";
      figure.setAttribute("aria-hidden","true");
    }else{
      const url=new URL("./configurator.html",location.href);
      url.searchParams.set("model",model.id);
      link.href=url;
      const img=document.createElement("img");
      img.src=new URL("./photos/"+model.id+".png",import.meta.url);
      img.alt="";img.loading="lazy";
      figure.append(img);
    }
    const caption=document.createElement("div");
    caption.className="card-text";
    caption.append(text("span",model.group,"group"),text("h3",model.label),
      text("p",model.description||""),
      text("span",model.source ? "查看 MakerWorld 原作 · "+model.author : "配置模型","action"));
    link.append(figure,caption);article.append(link);cards.append(article);
  }
  empty.hidden=visible.length>0;
  empty.textContent=models.length?"没有匹配的模型。":"暂无模型。";
}
search.addEventListener("input",render);
fetch(new URL("./catalog.json",import.meta.url)).then(response=>{
  if(!response.ok) throw Error();
  return response.json();
}).then(data=>{
  models=data;
  const canConfigure=data.some(model=>!model.source);
  document.getElementById("config-link").hidden=!canConfigure;
  document.getElementById("intro-text").textContent=canConfigure
    ? "选择模型、调整尺寸，下载可打印的 STL 或可编辑的 OpenSCAD 源文件。"
    : "按分类浏览参数化模型，打开作者原页查看尺寸选项和下载文件。";
  setFilters();render();
}).catch(()=>{
  empty.hidden=false;empty.textContent="无法读取模型目录。";
});

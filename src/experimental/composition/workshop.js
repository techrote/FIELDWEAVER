import * as E from './engine.js';
import {originals} from './originals.js';
import {pngRGB} from '../../../scripts/experimental-png.mjs';
function studio(E, originals, pngRGB){
 const $=id=>document.getElementById(id), clone=x=>JSON.parse(JSON.stringify(x)), source=originals(), history=[],future=[];
 let r=E.normalize(source[0]),runner=E.create(r),playing=false,job=0,field=0,emitter=0,material=0,pinned=null,variants=[],drag=null,rendered=0;
 const status=s=>$("status").textContent=s, cancel=()=>{playing=false;job++;$("play").disabled=false;};
 const button=(title,fn)=>{let b=document.createElement("button");b.textContent=title;b.addEventListener("click",()=>safe(fn));return b;};
 const safe=fn=>{try{fn();}catch(err){status("Refused: "+err.message);}};
 const setup=(select,items,chosen=0)=>{select.replaceChildren(...items.map((s,i)=>{const o=document.createElement("option");o.value=String(i);o.textContent=s;return o;}));select.value=String(chosen);};
 function enumControl(parent,label,choices,current,change){const l=document.createElement("label"),s=document.createElement("select");l.textContent=label;for(const c of choices){const o=document.createElement("option");o.value=String(c);o.textContent=String(c);s.append(o);}s.value=String(current);s.addEventListener("change",()=>safe(()=>change(s.value)));l.append(s);parent.append(l);}
 function numeric(parent,label,value,min,max,change){const l=document.createElement("label"),i=document.createElement("input");l.textContent=label;i.type="number";i.min=String(min);i.max=String(max);i.step="1";i.value=String(value);i.addEventListener("change",()=>safe(()=>{if(i.value.trim()==="")throw Error("Numeric input is required");change(Number(i.value));}));l.append(i);parent.append(l);}
 function remember(){history.push(clone(r));if(history.length>24)history.shift();future.length=0;}
 function adopt(candidate,why,{record=true,edited=false}={}){
   const n=E.normalize(candidate);
   if(edited){n.lineage={parent:E.recipeHash(r),seed:r.seed,operations:[why]};}
   const normalized=E.normalize(n);if(record)remember();cancel();r=normalized;runner=E.create(r);field=Math.min(field,r.fields.length-1);emitter=Math.min(emitter,r.emitters.length-1);material=Math.min(material,r.materials.length-1);sync();draw(true);status(why+" — replay reset.");
 }
 function edit(why,fn){const next=clone(r);fn(next);adopt(next,why,{edited:true});}
 function reset(){cancel();runner=E.create(r);draw(true);status("Reset to tick 0.");}
 function paint(canvas,run){const recipe=run.recipe;if(canvas.width!==recipe.width||canvas.height!==recipe.height){canvas.width=recipe.width;canvas.height=recipe.height;}const p=run.pixels();canvas.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(p),canvas.width,canvas.height),0,0);}
 function draw(full=false){paint($("plate"),runner);$("seek").value=String(runner.tick);$("progress").value=runner.tick;$("progress").max=r.ticks;
   if(full||runner.tick===r.ticks||runner.tick-rendered>=24){const v=runner.receipt();$("diagnostics").textContent="Tick "+v.tick+" / "+r.ticks+" · "+v.active+" agents · "+v.marks+" marks · "+v.rejected+" refused births · "+v.branches+" branches\nRGBA "+v.rgbaHash+" · State "+v.stateHash+" · "+v.descriptors.occupied+" occupied pixels";$("plate").dataset.rgbaHash=v.rgbaHash;$("plate").dataset.stateHash=v.stateHash;rendered=runner.tick;}
 }
 function animateTo(target,live=false){
   if(!Number.isInteger(target)||target<0||target>r.ticks)throw Error("Tick outside recipe duration");
   cancel();if(target<runner.tick){runner=E.create(r);draw(true);}
   let token=job;playing=true;$("play").disabled=true;
   const frame=()=>{if(token!==job||!playing)return;const rate=Math.max(1,Math.min(24,Math.trunc(Number($("rate").value))||1));let end=Math.min(target,runner.tick+rate);runner.runTo(end);draw(end===target);if(end<target)requestAnimationFrame(frame);else{playing=false;$("play").disabled=false;status("Reached tick "+runner.tick+" — experimental CPU replay.");}};
   if(live)requestAnimationFrame(frame);else frame();
 }
 function sync(){
   $("art-title").textContent=r.title;$("identity").textContent=r.version+" · "+E.recipeHash(r);$("title").value=r.title;$("seed").value=r.seed;
   const cmd=$("command-type"),previous=cmd.value;cmd.replaceChildren();for(const type of (r.version===E.VERSION2?E.COMMANDS2:E.COMMANDS)){const o=document.createElement("option");o.value=type;o.textContent=type;cmd.append(o);}if(Array.from(cmd.options).some(o=>o.value===previous))cmd.value=previous;
   $("upgrade-v2").disabled=r.version===E.VERSION2;
   for(const [id,value] of [["new-width",r.width],["new-height",r.height],["new-ticks",r.ticks],["new-capacity",r.capacity]])$(id).value=value;
   $("remove-material").disabled=r.materials.length===1;
   $("add-material").disabled=r.materials.length===8;
   $("add-color").disabled=r.palette.length===8;
   $("seek").max=r.ticks;$("command-tick").max=r.ticks-1;$("ramp-end").max=r.ticks-1;
   setup($("field-select"),r.fields.map((f,i)=>i+" · "+f.type),field);
   setup($("emitter-select"),r.emitters.map((e,i)=>i+" · "+e.shape+" / material "+e.material),emitter);
   setup($("material-select"),r.materials.map((m,i)=>i+" · "+m.mode),material);
   $("undo").disabled=!history.length;$("redo").disabled=!future.length;$("remove-field").disabled=r.fields.length===1;$("remove-emitter").disabled=r.emitters.length===1;
   fieldEditor();emitterEditor();materialEditor();timeline();
 }
 function fieldEditor(){
   let box=$("field-editor");box.replaceChildren();box.className="editor-grid";const f=r.fields[field];
   const set=(k,v)=>edit("Field "+field+" "+k,n=>{n.fields[field][k]=v;});
   enumControl(box,"Operator",E.TYPES,f.type,v=>set("type",v));
   for(const [k,label,min,max] of [["x","X",0,r.width-1],["y","Y",0,r.height-1],["strength","Strength",-768,768],["radius","Radius",1,1024],["period","Period",8,1024],["dx","Direction X",-256,256],["dy","Direction Y",-256,256],["start","Start tick",0,r.ticks],["end","End tick",0,r.ticks]])numeric(box,label,f[k],min,max,v=>set(k,v));
   if(r.version===E.VERSION2)enumControl(box,"Mask shape",["rect","ellipse"],f.maskShape,v=>set("maskShape",v));
   f.mask.forEach((v,i)=>numeric(box,["Mask left","Mask top","Mask right","Mask bottom"][i],v,0,i%2?r.height:r.width,x=>edit("Field mask",n=>{n.fields[field].mask[i]=x;})));
 }
 function emitterEditor(){
   const box=$("emitter-editor"),e=r.emitters[emitter];box.replaceChildren();box.className="editor-grid";
   const set=(k,v)=>edit("Emitter "+emitter+" "+k,n=>{n.emitters[emitter][k]=v;});
   enumControl(box,"Shape",E.SHAPES,e.shape,v=>set("shape",v));enumControl(box,"Material",r.materials.map((_,i)=>i),e.material,v=>set("material",Number(v)));
   for(const [k,label,min,max] of [["x","X",0,r.width-1],["y","Y",0,r.height-1],["dx","Extent X",-r.width,r.width],["dy","Extent Y",-r.height,r.height],["spread","Spread",0,64],["vx","Launch X",-768,768],["vy","Launch Y",-768,768],["rate","Births / tick",0,32],["start","Start tick",0,r.ticks],["end","End tick",0,r.ticks]])numeric(box,label,e[k],min,max,v=>set(k,v));
 }
 function materialEditor(){
   const box=$("material-editor"),m=r.materials[material];box.replaceChildren();box.className="editor-grid";
   const set=(k,v)=>edit("Material "+material+" "+k,n=>{n.materials[material][k]=v;});
   enumControl(box,"Material mode",E.MODES,m.mode,v=>set("mode",v));
   for(const [k,label,min,max] of [["memory","Memory",0,256],["speed","Speed",32,768],["life","Lifetime",1,720],["alpha","Deposition",1,255],["branch","Branch probability / 1000",0,1000],["color","Palette index",0,r.palette.length-1],["width","Mark width",1,3]])numeric(box,label,m[k],min,max,v=>set(k,v));
   m.lut.forEach((v,i)=>numeric(box,"Age LUT "+i,v,0,255,x=>edit("Material age LUT",n=>{n.materials[material].lut[i]=x;})));
   const pal=$("palette-editor");pal.replaceChildren();pal.className="editor-grid";r.palette.forEach((c,i)=>{const l=document.createElement("label"),input=document.createElement("input");l.textContent="Palette "+i;input.type="color";input.value="#"+c.map(v=>v.toString(16).padStart(2,"0")).join("");input.addEventListener("change",()=>safe(()=>edit("Palette "+i,n=>{n.palette[i]=[1,3,5].map(j=>parseInt(input.value.slice(j,j+2),16));})));l.append(input);pal.append(l);});
 }
 function timeline(){
   const box=$("timeline");box.replaceChildren();box.className="events";
   for(const c of r.commands){const row=document.createElement("div"),label=document.createElement("span");row.className="event";label.textContent="t"+c.tick+" · "+c.type+" ["+c.target+"] = "+c.value;row.append(label,button("Remove",()=>edit("Remove timeline event "+c.id,n=>{n.commands=n.commands.filter(v=>v.id!==c.id);})));box.append(row);}
 }
 function click(id,fn){$(id).addEventListener("click",()=>safe(fn));}
 function change(id,fn){$(id).addEventListener("change",()=>safe(fn));}
 setup($("original"),source.map(x=>x.title));for(const type of E.COMMANDS){const o=document.createElement("option");o.value=type;o.textContent=type;$("command-type").append(o);}
 click("new-composition",()=>{const number=id=>{if(!$(id).value.trim())throw Error("New composition dimensions required");return Number($(id).value);};const width=number("new-width"),height=number("new-height"),ticks=number("new-ticks"),capacity=number("new-capacity"),seed=number("seed");const palette=[[92,190,177],[225,155,90],[225,219,188],[131,112,184]];const materials=["filament","ink","dust","shard","erase"].map((mode,i)=>({mode,color:i%palette.length,memory:150,speed:450,life:Math.min(150,ticks),alpha:32,branch:0,width:1,lut:[140,220,170,80]}));adopt({version:E.VERSION2,title:"Untitled field composition",seed,width,height,ticks,capacity,background:[8,12,17],palette,materials,fields:[{type:"flow",x:Math.floor(width/2),y:Math.floor(height/2),strength:300,radius:Math.max(1,Math.floor(Math.min(width,height)/2)),period:64,dx:256,dy:0,mask:[0,0,width,height],maskShape:"rect",start:0,end:ticks}],emitters:[{shape:"point",x:Math.floor(width/4),y:Math.floor(height/2),dx:0,dy:0,spread:3,vx:350,vy:0,rate:3,start:0,end:ticks,material:0}],commands:[],lineage:null},"New experimental composition");});
 click("add-material",()=>{edit("Add material",n=>n.materials.push(clone(n.materials[material])));material=r.materials.length-1;sync();});
 click("remove-material",()=>{if(r.emitters.some(e=>e.material===material))throw Error("Reassign emitters before removing this material");edit("Remove material",n=>{n.materials.splice(material,1);for(const e of n.emitters)if(e.material>material)e.material--;});});
 click("add-color",()=>edit("Add palette colour",n=>n.palette.push([180,180,180])));
 click("upgrade-v2",()=>adopt(E.upgrade(r),"Explicit experimental v2 upgrade"));
 click("load-original",()=>{variants=[];$("family").replaceChildren();adopt(source[Number($("original").value)],"Loaded authored original");});
 change("title",()=>edit("Title edit",n=>{n.title=$("title").value;}));
 change("seed",()=>edit("Seed edit",n=>{if(!$("seed").value.trim())throw Error("Seed required");n.seed=Number($("seed").value);}));
 click("undo",()=>{if(history.length){future.push(clone(r));adopt(history.pop(),"Undo",{record:false});}});
 click("redo",()=>{if(future.length){history.push(clone(r));adopt(future.pop(),"Redo",{record:false});}});
 click("reset",reset);click("play",()=>{if(runner.tick===r.ticks)reset();animateTo(r.ticks,true);});click("pause",()=>{cancel();draw(true);status("Paused at tick "+runner.tick);});
 click("step",()=>{cancel();runner.step();draw(true);status("Exact tick "+runner.tick);});click("seek-go",()=>animateTo(Number($("seek").value)));
 change("field-select",()=>{field=Number($("field-select").value);fieldEditor();});change("emitter-select",()=>{emitter=Number($("emitter-select").value);emitterEditor();});change("material-select",()=>{material=Number($("material-select").value);materialEditor();});
 click("add-field",()=>{edit("Add field",n=>n.fields.push({type:"vortex",x:Math.trunc(n.width/2),y:Math.trunc(n.height/2),strength:220,radius:180,period:64,dx:256,dy:0,mask:[0,0,n.width,n.height],start:0,end:n.ticks}));field=r.fields.length-1;sync();});
 click("add-emitter",()=>{edit("Add emitter",n=>n.emitters.push({shape:"point",x:Math.trunc(n.width/2),y:Math.trunc(n.height/2),dx:0,dy:0,spread:3,vx:300,vy:0,rate:2,start:0,end:n.ticks,material}));emitter=r.emitters.length-1;sync();});
 function remove(kind,index){edit("Remove "+kind+" "+index,n=>{const key=kind==="field"?"fields":"emitters";n[key].splice(index,1);n.commands=n.commands.filter(c=>!(c.type.startsWith(kind+"-")&&c.target===index));for(const c of n.commands)if(c.type.startsWith(kind+"-")&&c.target>index)c.target--;});}
 click("remove-field",()=>remove("field",field));click("remove-emitter",()=>remove("emitter",emitter));
 click("add-command",()=>edit("Add timeline event",n=>{let id=0;while(n.commands.some(c=>c.id===id))id++;n.commands.push({id,tick:Number($("command-tick").value),type:$("command-type").value,target:Number($("command-target").value),value:Number($("command-value").value)});}));
 click("add-ramp",()=>{const number=id=>{if(!$(id).value.trim())throw Error("Ramp inputs required");return Number($(id).value);};const next=E.compileRamp(r,{type:$("command-type").value,target:number("command-target"),start:number("command-tick"),end:number("ramp-end"),stride:number("ramp-stride"),value:number("command-value")});adopt(next,"Added exact linear ramp");});
 click("record-live",()=>{const t=runner.tick;if(t>=r.ticks)throw Error("Cannot record beyond final tick");const n=clone(r);const id=1+Math.max(-1,...n.commands.map(c=>c.id));n.commands.push({id,tick:t,type:$("command-type").value,target:Number($("command-target").value),value:Number($("command-value").value)});adopt(n,"Recorded intervention at tick "+t,{edited:true});animateTo(t);});
 function position(event){const b=$("plate").getBoundingClientRect();return [Math.max(0,Math.min(r.width-1,Math.floor((event.clientX-b.left)*r.width/b.width))),Math.max(0,Math.min(r.height-1,Math.floor((event.clientY-b.top)*r.height/b.height)))];}
 function place(x,y,kind){edit("Place "+kind,n=>{const o=kind==="field"?n.fields[field]:n.emitters[emitter];o.x=x;o.y=y;});}
 $("plate").addEventListener("pointerdown",event=>{if(event.button!==0)return;safe(()=>{const p=position(event),tool=$("canvas-tool").value;if(tool==="field"||tool==="emitter")place(...p,tool);else if(tool==="mask"){drag=p;$("plate").setPointerCapture(event.pointerId);}else status("Plate coordinate "+p.join(", "));});});
 $("plate").addEventListener("pointerup",event=>{if(!drag)return;const a=drag;drag=null;safe(()=>{const b=position(event);edit("Paint rectangular field mask",n=>{n.fields[field].mask=[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[0],b[0])+1,Math.max(a[1],b[1])+1];});});});$("plate").addEventListener("pointercancel",()=>{drag=null;});
 $("plate").addEventListener("keydown",event=>{const tool=$("canvas-tool").value;if(!["field","emitter"].includes(tool))return;const o=tool==="field"?r.fields[field]:r.emitters[emitter],d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];if(d||event.key==="Enter"){event.preventDefault();safe(()=>event.key==="Enter"?place(Math.floor(r.width/2),Math.floor(r.height/2),tool):place(Math.max(0,Math.min(r.width-1,o.x+d[0])),Math.max(0,Math.min(r.height-1,o.y+d[1])),tool));}});
 function renderDetached(recipe,target,token,onDone){const run=E.create(recipe);const batch=()=>{if(token!==job)return;run.runTo(Math.min(target,run.tick+12));if(run.tick<target)requestAnimationFrame(batch);else onDone(run);};requestAnimationFrame(batch);}
 click("mutate",()=>{cancel();const parent=E.normalize(r),seed=Number($("mutation-seed").value),token=job;const exploration=$("mutation-mode").value==="explore";variants=Array.from({length:6},(_,i)=>exploration?E.explore(parent,seed,i):E.mutate(parent,seed,i));const box=$("family");box.replaceChildren();let next=0;const renderNext=()=>{if(token!==job||next>=variants.length){if(token===job)status("Six siblings ready; no automatic artistic ranking.");return;}const index=next++,v=variants[index];renderDetached(v,v.ticks,token,run=>{const rec=run.receipt(),card=document.createElement("div"),canvas=document.createElement("canvas"),desc=document.createElement("p");card.className="variant";desc.textContent="Sibling "+(index+1)+" · "+(exploration?v.lineage.operations[1]:"local mutation")+" · "+rec.descriptors.occupied+" occupied · "+rec.descriptors.boundaryPixels+" boundary · "+rec.descriptors.negativeSpace+" negative · orientation ["+rec.descriptors.orientation.join(", ")+"] · "+rec.rgbaHash;paint(canvas,run);card.append(canvas,desc,button("Develop sibling "+(index+1),()=>adopt(v,"Adopt sibling "+(index+1))));box.append(card);renderNext();});};status("Generating six isolated descendants…");renderNext();});
 click("pin",()=>{pinned=E.normalize(r);status("Pinned A · "+E.recipeHash(pinned));});
 click("compare",()=>{if(!pinned)throw Error("Pin a recipe as A first");cancel();const a=E.normalize(pinned),b=E.normalize(r),target=Math.min(a.ticks,b.ticks,runner.tick||b.ticks),token=job;$("comparison").hidden=false;status("Replaying A/B at tick "+target+"…");renderDetached(a,target,token,ra=>{paint($("plate-a"),ra);$("caption-a").textContent="A · "+a.title+" · "+ra.receipt().rgbaHash;renderDetached(b,target,token,rb=>{paint($("plate-b"),rb);$("caption-b").textContent="B · "+b.title+" · "+rb.receipt().rgbaHash;status("A/B complete at matched tick "+target);});});});
 click("cross",()=>{if(!pinned)throw Error("Pin a recipe as A first");adopt(E.recombine(r,pinned,Number($("mutation-seed").value)),"Recombined with A");});
 function download(name,content,type){const url=URL.createObjectURL(new Blob([content],{type})),a=document.createElement("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 click("save",()=>download(r.version===E.VERSION2?"fieldweaver-experimental-v2.recipe.json":"fieldweaver-experimental.recipe.json",JSON.stringify(E.normalize(r),null,2),"application/json"));
 click("save-receipt",()=>download("fieldweaver-experimental.receipt.json",JSON.stringify(runner.receipt(),null,2),"application/json"));
 click("save-render",()=>{const pixels=runner.pixels();download("fieldweaver-experimental-t"+runner.tick+".png",pngRGB(r.width,r.height,pixels),"image/png");});
 $("open").addEventListener("change",async()=>{const f=$("open").files[0];if(!f)return;try{if(f.size>E.limits.recipeBytes)throw Error("File exceeds recipe budget");const n=E.parse(await f.text());adopt(n,"Imported exact experimental recipe");}catch(e){status("Import refused; current work unchanged: "+e.message);}finally{$("open").value="";}});
 sync();draw(true);status("Ready — load, edit, play or compare.");document.documentElement.dataset.compositionStudio="ready";
}
studio(E, originals, pngRGB);

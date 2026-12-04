function experimentalEngine() {
  const VERSION = "fw-composition-experimental-v1", VERSION2="fw-composition-experimental-v2", Q=256;
  const limits=Object.freeze({width:768,height:768,pixels:262144,ticks:720,agents:3072,work:1500000,fields:16,emitters:96,commands:128,births:120000,recipeBytes:262144});
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const div=(n,d)=>Math.trunc(n/d);
  const mix=(n)=>{n=(n+0x9e3779b9)>>>0;n=Math.imul(n^(n>>>16),0x21f0aaad)>>>0;n=Math.imul(n^(n>>>15),0x735a2d97)>>>0;return(n^(n>>>15))>>>0;};
  const rand=(seed,a,b,c)=>mix((seed^Math.imul(a,0x85ebca6b)^Math.imul(b,0xc2b2ae35)^Math.imul(c,0x27d4eb2f))>>>0);
  const triangle=(n,p)=>{let x=((n%p)+p)%p;return x<p/2?div(x*512,p)-128:384-div(x*512,p);};
  function int(n,min,max,label){if(!Number.isInteger(n)||n<min||n>max)throw new RangeError(label+" must be an integer in ["+min+","+max+"]");return n===0?0:n;}
  function obj(o,label){if(!o||typeof o!=="object"||Array.isArray(o))throw new TypeError(label+" must be an object");return o;}
  function fieldsOnly(o,keys,label){for(const k of Object.keys(o))if(!keys.includes(k))throw new RangeError(label+": unknown key "+k);}
  function list(a,min,max,label){if(!Array.isArray(a)||a.length<min||a.length>max)throw new RangeError(label+" length outside limits");return a;}
  const TYPES=["flow","vortex","radial","fault","quantize","wave","trail"];
  const MODES=["ink","filament","dust","shard","erase"];
  const SHAPES=["point","line","box"];
  const COMMANDS=["field-strength","field-x","field-y","emitter-x","emitter-y","emitter-rate","palette-shift","freeze"];
  const COMMANDS2=[...COMMANDS,"palette-r","palette-g","palette-b"];
  const rgb=(a,label)=>list(a,3,3,label).map((v,i)=>int(v,0,255,label+i));
  function normalize(input){
    const r=obj(input,"recipe");
    fieldsOnly(r,["version","title","seed","width","height","ticks","capacity","background","palette","materials","fields","emitters","commands","lineage"],"recipe");
    if(r.version!==VERSION&&r.version!==VERSION2)throw new RangeError("Unsupported experimental recipe version");
    const v2=r.version===VERSION2;
    if(typeof r.title!=="string"||!r.title.trim()||r.title.length>100)throw new RangeError("Invalid title");
    const width=int(r.width,64,limits.width,"width"),height=int(r.height,64,limits.height,"height"),ticks=int(r.ticks,1,limits.ticks,"ticks"),capacity=int(r.capacity,1,limits.agents,"capacity");
    if(width*height>limits.pixels||capacity*ticks>limits.work)throw new RangeError("Pixel or agent-tick resource budget exceeded");
    const palette=list(r.palette,2,8,"palette").map((c,i)=>rgb(c,"palette"+i));
    const materials=list(r.materials,1,8,"materials").map((m,i)=>{
      obj(m,"material");fieldsOnly(m,["mode","memory","speed","life","alpha","branch","color","width","lut"],"material");
      if(!MODES.includes(m.mode))throw new RangeError("Unknown material mode");
      return {mode:m.mode,memory:int(m.memory,0,256,"memory"),speed:int(m.speed,32,768,"speed"),life:int(m.life,1,720,"life"),alpha:int(m.alpha,1,255,"alpha"),branch:int(m.branch,0,1000,"branch"),color:int(m.color,0,palette.length-1,"color"),width:int(m.width,1,3,"material width"),lut:list(m.lut,4,4,"behavior LUT").map(n=>int(n,0,255,"LUT"))};
    });
    const fields=list(r.fields,1,limits.fields,"fields").map(f=>{
      obj(f,"field");fieldsOnly(f,["type","x","y","strength","radius","period","dx","dy","mask","start","end",...(v2?["maskShape"]:[])],"field");
      if(!TYPES.includes(f.type))throw new RangeError("Unknown field type");
      const mask=list(f.mask,4,4,"mask").map((v,i)=>int(v,0,i%2?height:width,"mask"));
      if(mask[0]>=mask[2]||mask[1]>=mask[3])throw new RangeError("Empty field mask");
      const maskShape=v2?(f.maskShape??"rect"):"rect";if(!["rect","ellipse"].includes(maskShape))throw new RangeError("Unknown field mask shape");
      const start=int(f.start,0,ticks,"field start"),end=int(f.end,start,ticks,"field end");
      return {type:f.type,x:int(f.x,0,width-1,"field x"),y:int(f.y,0,height-1,"field y"),strength:int(f.strength,-768,768,"strength"),radius:int(f.radius,1,1024,"radius"),period:int(f.period,8,1024,"period"),dx:int(f.dx,-256,256,"dx"),dy:int(f.dy,-256,256,"dy"),mask,start,end,...(v2?{maskShape}:{})};
    });
    const emitters=list(r.emitters,1,limits.emitters,"emitters").map(e=>{
      obj(e,"emitter");fieldsOnly(e,["shape","x","y","dx","dy","spread","vx","vy","rate","start","end","material"],"emitter");
      if(!SHAPES.includes(e.shape))throw new RangeError("Unknown emitter shape");
      const start=int(e.start,0,ticks,"emitter start");
      return {shape:e.shape,x:int(e.x,0,width-1,"emitter x"),y:int(e.y,0,height-1,"emitter y"),dx:int(e.dx,-width,width,"emitter dx"),dy:int(e.dy,-height,height,"emitter dy"),spread:int(e.spread,0,64,"spread"),vx:int(e.vx,-768,768,"emitter vx"),vy:int(e.vy,-768,768,"emitter vy"),rate:int(e.rate,0,32,"rate"),start,end:int(e.end,start,ticks,"emitter end"),material:int(e.material,0,materials.length-1,"material id")};
    });
    const seen=new Set();
    const commands=list(r.commands,0,limits.commands,"commands").map(c=>{
      obj(c,"command");fieldsOnly(c,["id","tick","type","target","value"],"command");
      const id=int(c.id,0,65535,"command id");if(seen.has(id))throw new RangeError("Duplicate command id");seen.add(id);
      if(!(v2?COMMANDS2:COMMANDS).includes(c.type))throw new RangeError("Unknown command type");
      const isField=c.type.startsWith("field-"),isEmitter=c.type.startsWith("emitter-");
      const isChannel=["palette-r","palette-g","palette-b"].includes(c.type);
      const target=int(c.target,0,isField?fields.length-1:isEmitter?emitters.length-1:isChannel?palette.length-1:0,"target");
      let range=c.type.endsWith("-x")?[0,width-1]:c.type.endsWith("-y")?[0,height-1]:c.type==="field-strength"?[-768,768]:c.type==="emitter-rate"?[0,32]:c.type==="freeze"?[0,1]:isChannel?[0,255]:[0,palette.length-1];
      return {id,tick:int(c.tick,0,ticks-1,"command tick"),type:c.type,target,value:int(c.value,...range,"command value")};
    }).sort((a,b)=>a.tick-b.tick||a.id-b.id);
    const worstRate=emitters.map(e=>e.rate);
    for(const c of commands)if(c.type==="emitter-rate")worstRate[c.target]=Math.max(worstRate[c.target],c.value);
    if(worstRate.reduce((s,n)=>s+n,0)*ticks>limits.births)throw new RangeError("Emitter work budget exceeded");
    let lineage=null;
    if(r.lineage!==null){
      const l=obj(r.lineage,"lineage");fieldsOnly(l,["parent","seed","operations"],"lineage");
      if(typeof l.parent!=="string"||!/^[a-f0-9]{16}$/.test(l.parent))throw new RangeError("Invalid parent hash");
      lineage={parent:l.parent,seed:int(l.seed,0,0xffffffff,"mutation seed"),operations:list(l.operations,1,32,"operations").map(v=>{if(typeof v!=="string"||v.length>200)throw new RangeError("Invalid mutation operation");return v;})};
    }
    return {version:r.version,title:r.title,seed:int(r.seed,0,0xffffffff,"seed"),width,height,ticks,capacity,background:rgb(r.background,"background"),palette,materials,fields,emitters,commands,lineage};
  }
  function hash(bytes){let hi=0xcbf29ce4,lo=0x84222325;for(const b of bytes){lo=(lo^b)>>>0;const product=lo*435;hi=(Math.imul(hi,435)+(lo<<8)+Math.floor(product/4294967296))>>>0;lo=product>>>0;}return hi.toString(16).padStart(8,"0")+lo.toString(16).padStart(8,"0");}
  function ascii(s){const out=[];for(let i=0;i<s.length;i++){let v=s.charCodeAt(i);out.push(v&255,v>>>8);}return out;}
  const recipeHash=r=>hash(ascii(JSON.stringify(normalize(r))));
  function parse(text){if(typeof text!=="string"||text.length>limits.recipeBytes)throw new RangeError("Recipe input exceeds limit");return normalize(JSON.parse(text));}
  function upgrade(input){const p=normalize(input);if(p.version===VERSION2)return p;return normalize({...p,version:VERSION2,lineage:{parent:recipeHash(p),seed:p.seed,operations:["explicit upgrade to experimental v2"]}});}
  // Compile bounded linear automation into ordinary v1 exact-tick commands.
  // Existing recipes and replay semantics are untouched; no hidden clock.
  function compileRamp(input, spec){
    const p=normalize(input),r=normalize(p);
    const {type,target,start,end,stride,value}=obj(spec,"ramp");
    fieldsOnly(spec,["type","target","start","end","stride","value"],"ramp");
    const channel=["palette-r","palette-g","palette-b"].indexOf(type);
    if(!["field-strength","field-x","field-y","emitter-x","emitter-y","emitter-rate"].includes(type)&&!(r.version===VERSION2&&channel>=0))throw new RangeError("Ramp requires numeric field/emitter automation or v2 palette channel");
    const pool=channel>=0?r.palette:type.startsWith("field-")?r.fields:r.emitters;
    int(target,0,pool.length-1,"ramp target");int(start,0,r.ticks-2,"ramp start");int(end,start+1,r.ticks-1,"ramp end");int(stride,1,end-start,"ramp stride");
    const key=type.slice(type.indexOf("-")+1);
    let from=pool[target][channel>=0?channel:key];
    for(const c of r.commands){if(c.type!==type||c.target!==target)continue;if(c.tick>=start&&c.tick<=end)throw new RangeError("Ramp overlaps existing automation");if(c.tick<start)from=c.value;}
    const ticks=[];for(let t=start;t<end;t+=stride)ticks.push(t);ticks.push(end);
    if(r.commands.length+ticks.length>limits.commands)throw new RangeError("Ramp exceeds command budget; increase stride");
    const bounds=channel>=0?[0,255]:key==="strength"?[-768,768]:key==="x"?[0,r.width-1]:key==="y"?[0,r.height-1]:[0,32];
    int(value,...bounds,"ramp endpoint");
    const used=new Set(r.commands.map(c=>c.id));let id=0;
    for(const tick of ticks){while(used.has(id))id++;r.commands.push({id,tick,type,target,value:from+div((value-from)*(tick-start),end-start)});used.add(id);}
    r.lineage={parent:recipeHash(p),seed:p.seed,operations:["ramp "+type+"["+target+"] "+from+" to "+value+" ticks "+start+".."+end+" stride "+stride]};
    return normalize(r);
  }
  function create(input){
    const recipe=normalize(input), r=normalize(recipe), W=r.width,H=r.height,N=W*H,v2=r.version===VERSION2;
    const rgba=new Uint8Array(N*4),density=new Uint8Array(N);for(let i=0;i<N;i++){rgba.set(r.background,i*4);rgba[i*4+3]=255;}
    const agents=[],orientation=new Uint32Array(8);let tick=0,nextId=0,ci=0,frozen=false,shift=0,births=0,rejected=0,steps=0,marks=0,erased=0,branches=0;
    function birth(x,y,vx,vy,m,age=0){if(agents.length>=r.capacity||births>=limits.births){rejected++;return false;}if(x<0||y<0||x>=W*Q||y>=H*Q)return false;agents.push({id:nextId++,x,y,vx,vy,m,age});births++;return true;}
    function sample(x,y){return x<0||y<0||x>=W||y>=H?0:density[y*W+x];}
    function deposit(x,y,mat,age,salt){
      if(x<0||y<0||x>=W||y>=H)return;
      let i=y*W+x,p=i*4,k=mat.mode==="erase"?-mat.alpha:mat.alpha;
      let index=(mat.color+shift+((mat.mode==="shard"||mat.mode==="dust")?((salt>>>29)&1):0))%r.palette.length;
      const c=k<0?r.background:r.palette[index];
      let a=Math.abs(k);if(k>0)a=clamp(div(a*(128+mat.lut[Math.min(3,div(age*4,mat.life))]),256),1,255);
      for(let z=0;z<3;z++)rgba[p+z]=div(rgba[p+z]*(255-a)+c[z]*a+127,255);
      density[i]=clamp(density[i]+(k<0?-a:Math.max(1,div(a,4))),0,255);marks++;if(k<0)erased++;
    }
    function line(x0,y0,x1,y1,m,a,salt){
      let dx=Math.abs(x1-x0),sx=x0<x1?1:-1,dy=-Math.abs(y1-y0),sy=y0<y1?1:-1,err=dx+dy;
      for(;;){deposit(x0,y0,m,a,salt);if(m.width>1){deposit(x0+1,y0,m,a,salt);if(m.width===3)deposit(x0,y0+1,m,a,salt);}if(x0===x1&&y0===y1)break;let e=2*err;if(e>=dy){err+=dy;x0+=sx;}if(e<=dx){err+=dx;y0+=sy;}}
    }
    function command(c){switch(c.type){case"field-strength":r.fields[c.target].strength=c.value;break;case"field-x":r.fields[c.target].x=c.value;break;case"field-y":r.fields[c.target].y=c.value;break;case"emitter-x":r.emitters[c.target].x=c.value;break;case"emitter-y":r.emitters[c.target].y=c.value;break;case"emitter-rate":r.emitters[c.target].rate=c.value;break;case"palette-shift":shift=c.value;break;case"palette-r":r.palette[c.target][0]=c.value;break;case"palette-g":r.palette[c.target][1]=c.value;break;case"palette-b":r.palette[c.target][2]=c.value;break;case"freeze":frozen=Boolean(c.value);break;}}
    function step(){
      if(tick>=r.ticks)return false;
      while(ci<r.commands.length&&r.commands[ci].tick===tick)command(r.commands[ci++]);
      if(frozen){tick++;return true;}
      // Stable source order, stable birth order, and a fixed counter-based seeded stream.
      for(let ei=0;ei<r.emitters.length;ei++){
        const e=r.emitters[ei];if(tick<e.start||tick>=e.end)continue;
        for(let n=0;n<e.rate;n++){
          let z=rand(r.seed,ei+1,tick,n),u=z&255,v=(z>>>8)&255;
          let x=e.x*Q,y=e.y*Q;
          if(e.shape==="line"){x+=e.dx*u;y+=e.dy*u;}
          if(e.shape==="box"){x+=e.dx*u;y+=e.dy*v;}
          x+=div(((z>>>16)&255)-128,1)*e.spread;y+=(((z>>>24)&255)-128)*e.spread;
          birth(x,y,e.vx,e.vy,e.material);
        }
      }
      const initial=agents.length, children=[],activeFields=r.fields.filter(f=>tick>=f.start&&tick<f.end);
      let kept=0;
      for(let i=0;i<initial;i++){
        const a=agents[i],m=r.materials[a.m];if(a.age>=m.life)continue;
        let px=div(a.x,Q),py=div(a.y,Q),fx=0,fy=0,quant=0;
        for(const f of activeFields){
          if(px<f.mask[0]||py<f.mask[1]||px>=f.mask[2]||py>=f.mask[3])continue;
          if(v2&&f.maskShape==="ellipse"){const [l,t,rr,b]=f.mask,w=rr-l,h=b-t,u=2*px+1-l-rr,v=2*py+1-t-b;if(u*u*h*h+v*v*w*w>w*w*h*h)continue;}
          if(f.type==="flow"){fx+=div(f.dx*f.strength,Q);fy+=div(f.dy*f.strength,Q);}
          if(f.type==="radial"||f.type==="vortex"){const dx=f.x*Q-a.x,dy=f.y*Q-a.y,d=Math.max(Q,Math.abs(dx)+Math.abs(dy)),dist=div(d,Q),s=div(f.strength*Math.max(0,f.radius-dist),f.radius);
            if(f.type==="radial"){fx+=div(dx*s,d);fy+=div(dy*s,d);}else{fx+=div(-dy*s,d);fy+=div(dx*s,d);}}
          if(f.type==="fault"){let side=(px-f.x)*f.dy-(py-f.y)*f.dx>=0?1:-1;fx+=div(f.dx*f.strength*side,Q);fy+=div(f.dy*f.strength*side,Q);}
          if(f.type==="wave"){fx+=div(triangle(py+tick+f.x,f.period)*f.strength,128);fy+=div(triangle(px-tick+f.y,f.period)*f.strength,128);}
          if(f.type==="trail"){fx+=div((sample(px+2,py)-sample(px-2,py))*f.strength,255);fy+=div((sample(px,py+2)-sample(px,py-2))*f.strength,255);}
          if(f.type==="quantize"&&f.strength!==0)quant=clamp(quant+Math.abs(f.strength),0,256);
        }
        const z=rand(r.seed,a.id,tick,17),jitter=m.mode==="dust"?80:m.mode==="shard"?20:8;
        fx+=div(((z&255)-128)*jitter,128);fy+=div((((z>>>8)&255)-128)*jitter,128);
        let mag=Math.max(1,Math.abs(fx)+Math.abs(fy));if(mag>m.speed){fx=div(fx*m.speed,mag);fy=div(fy*m.speed,mag);}
        let vx=div(a.vx*m.memory+fx*(Q-m.memory),Q),vy=div(a.vy*m.memory+fy*(Q-m.memory),Q);
        if(m.mode==="shard")quant=Math.max(quant,192);
        if(quant){let qx=vx,qy=vy;if(Math.abs(vx)>2*Math.abs(vy))qy=0;else if(Math.abs(vy)>2*Math.abs(vx))qx=0;else{let d2=div(Math.abs(vx)+Math.abs(vy),2);qx=Math.sign(vx)*d2;qy=Math.sign(vy)*d2;}vx=div(vx*(Q-quant)+qx*quant,Q);vy=div(vy*(Q-quant)+qy*quant,Q);}
        a.vx=clamp(vx,-768,768);a.vy=clamp(vy,-768,768);a.x+=a.vx;a.y+=a.vy;a.age++;steps++;
        if(a.x<0||a.y<0||a.x>=W*Q||a.y>=H*Q)continue;
        let nx=div(a.x,Q),ny=div(a.y,Q);
        let bin=Math.abs(a.vx)>2*Math.abs(a.vy)?(a.vx>=0?0:4):Math.abs(a.vy)>2*Math.abs(a.vx)?(a.vy>=0?2:6):a.vx>=0?(a.vy>=0?1:7):(a.vy>=0?3:5);orientation[bin]++;
        if(m.mode==="dust"){if((z&3)===0)deposit(nx,ny,m,a.age,z);}
        else if(m.mode!=="shard"||a.age%3!==0)line(px,py,nx,ny,m,a.age,z);
        if(m.branch&&a.age%20===0&&(z%1000)<m.branch&&a.age<m.life/2){children.push([a.x,a.y,-a.vy,a.vx,a.m,a.age]);}
        agents[kept++]=a;
      }
      agents.length=kept;
      for(const child of children)if(birth(...child))branches++;
      tick++;return true;
    }
    function runTo(t){int(t,tick,r.ticks,"target tick");while(tick<t)step();return api;}
    function describe(){
      let occupied=0,edges=0,quadrants=[0,0,0,0],ch=[0,0,0];
      for(let y=0;y<H;y++)for(let x=0;x<W;x++){let i=y*W+x;if(density[i]>0){occupied++;quadrants[(y>=H/2?2:0)+(x>=W/2?1:0)]++;for(let k=0;k<3;k++)ch[k]+=rgba[i*4+k];if(x===0||y===0||x===W-1||y===H-1||!density[i-1]||!density[i+1]||!density[i-W]||!density[i+W])edges++;}}
      return {occupied,negativeSpace:N-occupied,boundaryPixels:edges,quadrants,meanColor:ch.map(n=>occupied?div(n,occupied):0),orientation:Array.from(orientation)};
    }
    function receipt(){return {version:r.version,classification:"experimental CPU integer raster; not FW-012 canonical",recipeHash:recipeHash(recipe),tick,rgbaHash:hash(rgba),stateHash:hash(ascii(JSON.stringify({tick,ci,frozen,shift,nextId,births,rejected,steps,marks,erased,branches,fields:r.fields,emitters:r.emitters,agents,orientation:Array.from(orientation),densityHash:hash(density),...(v2?{palette:r.palette}:{})}))),births,rejected,steps,marks,erased,branches,active:agents.length,descriptors:describe()};}
    const api={get recipe(){return normalize(recipe);},step,runTo,receipt,pixels:()=>rgba.slice(),get tick(){return tick;}};
    return api;
  }
  function mutate(input,seed,index=0){
    const p=normalize(input),r=normalize(input);int(seed,0,0xffffffff,"mutation seed");int(index,0,63,"sibling");
    const z=rand(seed,index,1,9),f=z%r.fields.length,e=(z>>>8)%r.emitters.length,m=(z>>>16)%r.materials.length;
    const operations=[];
    const adjust=(o,k,v,lo,hi,path)=>{let before=o[k];o[k]=clamp(v,lo,hi);operations.push(path+":"+before+"→"+o[k]);};
    adjust(r.fields[f],"strength",r.fields[f].strength+((z>>>24)-128)*2,-768,768,"fields."+f+".strength");
    adjust(r.fields[f],"x",r.fields[f].x+((z&63)-32),0,r.width-1,"fields."+f+".x");
    adjust(r.emitters[e],"y",r.emitters[e].y+(((z>>>6)&63)-32),0,r.height-1,"emitters."+e+".y");
    adjust(r.materials[m],"memory",r.materials[m].memory+(((z>>>12)&63)-32),0,256,"materials."+m+".memory");
    adjust(r.materials[m].lut,1,r.materials[m].lut[1]+(((z>>>18)&63)-32),0,255,"materials."+m+".lut.1");
    if(r.commands.length){let k=z%r.commands.length;adjust(r.commands[k],"tick",r.commands[k].tick+((z&31)-16),0,r.ticks-1,"commands."+k+".tick");}
    let c=z%r.palette.length;adjust(r.palette[c],1,r.palette[c][1]+((z&63)-32),0,255,"palette."+c+".1");
    r.seed=rand(p.seed,seed,index,7);operations.push("seed:"+p.seed+"→"+r.seed);
    r.lineage={parent:recipeHash(p),seed,operations};return normalize(r);
  }
  function explore(input,seed,index=0){
    const p=normalize(input),r=normalize(p);int(seed,0,0xffffffff,"exploration seed");int(index,0,63,"sibling");
    const z=rand(seed,index,3,91),group=index%6,operations=[];
    const signed=(n,s)=>((n>>>s)&255)-128;
    const f=r.fields[z%r.fields.length],m=r.materials[(z>>>8)%r.materials.length];
    if(group===0){for(let i=0;i<r.fields.length;i++){const q=r.fields[i],v=rand(seed,index,i,17);q.x=clamp(q.x+signed(v,0),0,r.width-1);q.y=clamp(q.y+signed(v,8),0,r.height-1);q.strength=clamp(div(q.strength*(128+(v>>>24)),256),-768,768);}f.type=["vortex","radial","fault","wave","flow","trail"][z%6];operations.push("field geometry and operator substitution");}
    if(group===1){for(let i=0;i<r.emitters.length;i++){const e=r.emitters[i],v=rand(seed,index,i,22);e.x=clamp(r.width-1-e.x+div(signed(v,0),3),0,r.width-1);e.y=clamp(e.y+div(signed(v,8),2),0,r.height-1);e.dx=-e.dx;e.vx=-e.vx;if(v&1){const x=e.vx;e.vx=-e.vy;e.vy=x;}}operations.push("mirrored and displaced emitter supports, rotated launch vectors");}
    if(group===2){for(let i=0;i<r.commands.length;i++){const c=r.commands[i],v=rand(seed,index,i,32);c.tick=clamp(c.tick+div(signed(v,0)*r.ticks,384),0,r.ticks-1);}for(let i=0;i<r.emitters.length;i++){const e=r.emitters[i],v=rand(seed,index,i,37);const shift=div(signed(v,0)*r.ticks,512);e.start=clamp(e.start+shift,0,r.ticks);e.end=clamp(e.end+shift,e.start,r.ticks);}f.strength=-f.strength;operations.push("phase and birth-window variation with field reversal");}
    if(group===3){for(let i=0;i<r.materials.length;i++){const q=r.materials[i],v=rand(seed,index,i,41);q.memory=clamp(q.memory+signed(v,0),0,256);q.life=clamp(q.life+signed(v,8),1,720);q.lut=q.lut.map((n,j)=>clamp(n+div(signed(rand(seed,index,i,j+43),0),2),0,255));}m.mode=m.mode==="erase"?"dust":m.mode==="dust"?"filament":"shard";operations.push("material memory, lifetime, LUT and mode variation");}
    if(group===4){const q={...f,mask:[0,0,r.width,r.height],type:"vortex",x:r.width-1-f.x,y:r.height-1-f.y,strength:clamp(f.strength===0?350:-f.strength,-768,768),radius:Math.min(1024,Math.max(1,Math.floor(Math.min(r.width,r.height)*3/4))),start:0,end:r.ticks};if(r.version===VERSION2)q.maskShape="ellipse";if(r.fields.length<limits.fields)r.fields.push(q);else Object.assign(f,q);operations.push("opposed vortex structural insertion or bounded replacement");}
    if(group===5){for(let i=0;i<r.palette.length;i++){const c=r.palette[i],v=rand(seed,index,i,51);r.palette[i]=[clamp(c[1]+div(signed(v,0),3),0,255),clamp(c[2]+div(signed(v,8),3),0,255),clamp(c[0]+div(signed(v,16),3),0,255)];}f.strength=clamp(f.strength+signed(z,16)*3,-768,768);operations.push("chromatic rotation with modified field strength");}
    r.seed=rand(p.seed,seed,index,81);r.lineage={parent:recipeHash(p),seed,operations:["exploration family "+index,...operations]};return normalize(r);
  }
  function recombine(first,second,seed){
    const a=normalize(first),b=normalize(second);int(seed,0,0xffffffff,"recombination seed");
    if(a.version!==b.version||a.width!==b.width||a.height!==b.height||a.ticks!==b.ticks)throw new RangeError("Recombination requires matched framing and duration");
    const r=normalize(a),i=seed%a.fields.length,j=rand(seed,1,2,3)%b.fields.length;r.fields[i]={...b.fields[j],mask:[...b.fields[j].mask]};
    r.lineage={parent:recipeHash(a),seed,operations:["field "+i+" from "+recipeHash(b)+" field "+j]};return normalize(r);
  }
  return {VERSION,VERSION2,limits,TYPES,MODES,SHAPES,COMMANDS,COMMANDS2,normalize,parse,recipeHash,create,mutate,explore,recombine,compileRamp,upgrade,hash};
}
const engine = experimentalEngine();
export const {VERSION,VERSION2,limits,TYPES,MODES,SHAPES,COMMANDS,COMMANDS2,normalize,parse,recipeHash,create,mutate,explore,recombine,compileRamp,upgrade,hash}=engine;

import {VERSION, normalize, compileRamp, recipeHash} from './engine.js';

/** Twenty-four independently authored systems. Metadata is editorial, never model state. */
export const portfolioMetadata = Object.freeze([
  {id:'01-city-between-tides',family:'architectural',title:'A City Held Between Tides',intent:'Two occupied districts exchange narrow population-sensitive conduits around a vacant civic axis.'},
  {id:'02-archive-of-slow-doors',family:'architectural',title:'Archive of Slow Doors',intent:'Timed thresholds interrupt a ruled archive; erosion removes inherited corridors after the structure has formed.'},
  {id:'03-courtyard-under-glass',family:'architectural',title:'Courtyard Under Glass',intent:'Four unequal inhabited edges frame an empty courtyard; hierarchical support protects the interior interval.'},
  {id:'04-load-bearing-silence',family:'architectural',title:'Load Bearing Silence',intent:'A diagonal fan and suspended upper register express load without filling the space beneath them.'},
  {id:'05-orchard-of-borrowed-light',family:'botanical',title:'Orchard of Borrowed Light',intent:'Three root populations compete for persistent resources while late spores reveal the canopy edges.'},
  {id:'06-mycelium-beneath-atlas',family:'botanical',title:'Mycelium Beneath the Atlas',intent:'Separated colonies branch into depleted territory and reconnect with unrelated recent trails.'},
  {id:'07-lichen-parliament',family:'botanical',title:'Lichen Parliament',intent:'Aged colony fronts become drifting dust; asymmetric resource-supported arcs keep the centre open.'},
  {id:'08-seedbank-remembers-rain',family:'botanical',title:'The Seedbank Remembers Rain',intent:'A descending rain population feeds an uneven root register that remembers earlier growth.'},
  {id:'09-sedimentary-parliament',family:'geological',title:'Sedimentary Parliament',intent:'Contrasting strata accumulate across an oblique fault; a younger seam erodes the oldest deposits.'},
  {id:'10-unconformity-machine',family:'geological',title:'The Unconformity Machine',intent:'An angular old formation meets a fluid younger bed; late incision exposes the contact surface.'},
  {id:'11-basalt-ledger',family:'geological',title:'Basalt Ledger',intent:'Columnar fracture and population-dependent sedimentation form discontinuous hanging columns.'},
  {id:'12-alluvial-memory',family:'geological',title:'Alluvial Memory',intent:'Sediment reinforces three braided channels while a destructive population opens their shared floodplain.'},
  {id:'13-differential-assembly',family:'mechanical',title:'Differential Assembly',intent:'Two unlike rotational assemblies exchange sharply quantized belts and a sparse axial bearing.'},
  {id:'14-escapement-long-season',family:'mechanical',title:'Escapement of the Long Season',intent:'Alternating tooth births and field interventions build a mechanism whose missing teeth remain visible.'},
  {id:'15-counter-rotating-mercy',family:'mechanical',title:'Counter Rotating Mercy',intent:'Four different-sized rotating populations cooperate through remembered paths and controlled crossflow.'},
  {id:'16-tension-unbuilt-bridge',family:'mechanical',title:'Tension Map for an Unbuilt Bridge',intent:'Opposing catenary-like fans and a suspended deck form a tension study with a deep central absence.'},
  {id:'17-estuary-returning-names',family:'fluidic',title:'Estuary of Returning Names',intent:'Three river memories merge, diverge and leave deposition ridges along a quiet diagonal channel.'},
  {id:'18-current-abandoned-rooms',family:'fluidic',title:'A Current Through Abandoned Rooms',intent:'A painted channel carries several ages of current around architectural interruptions.'},
  {id:'19-ocean-keeps-margins',family:'fluidic',title:'The Ocean Keeps Its Margins',intent:'Two nested gyres exchange a thin boundary layer; population repulsion keeps their internal languages distinct.'},
  {id:'20-plume-three-memories',family:'fluidic',title:'Plume With Three Memories',intent:'Three material responses transform one source geometry into drifting, reinforcing and eroding plumes.'},
  {id:'21-four-incompatible-clocks',family:'abstract',title:'Instrument for Four Incompatible Clocks',intent:'Independent birth rhythms and scale-separated fields articulate four competing temporal registers.'},
  {id:'22-grammar-empty-centres',family:'abstract',title:'The Grammar of Empty Centres',intent:'Painted field islands and protected apertures organize repeated motifs without bilateral equivalence.'},
  {id:'23-unresolved-boundaries',family:'abstract',title:'Choir of Unresolved Boundaries',intent:'Foreign population attraction and crowd repulsion negotiate an unstable, asymmetrical central border.'},
  {id:'24-afterimage-future-terrain',family:'abstract',title:'Afterimage for a Future Terrain',intent:'Hierarchical geological, botanical and fluid responses create an evolving palimpsest with a late chromatic turn.'}
]);

function author({refineWeak=true}={}) {
  const W = 640, H = 480, T = 360;
  const palettes = [
    [[91,197,190],[230,160,102],[231,218,184],[104,121,177],[169,87,107],[82,136,143]],
    [[225,194,123],[154,175,193],[218,103,94],[112,103,151],[217,219,195],[111,162,151]],
    [[113,184,175],[208,170,130],[190,202,171],[97,119,161],[230,205,161],[113,79,116]],
    [[214,185,143],[96,179,190],[198,126,91],[148,142,179],[224,223,198],[86,123,139]],
    [[151,199,119],[211,184,107],[88,164,150],[224,220,169],[177,113,91],[94,126,119]],
    [[204,194,161],[110,188,171],[197,134,100],[122,138,173],[222,218,193],[110,98,118]],
    [[177,197,130],[207,132,121],[98,173,173],[221,201,150],[148,111,161],[224,222,191]],
    [[195,198,139],[111,180,174],[220,163,107],[149,133,164],[222,222,196],[95,135,145]],
    [[219,167,105],[180,105,76],[131,182,173],[224,209,174],[103,123,150],[143,127,108]],
    [[208,179,128],[121,177,182],[222,117,91],[171,142,132],[218,216,188],[103,126,145]],
    [[172,181,180],[214,155,106],[112,171,164],[224,210,184],[117,111,148],[164,111,102]],
    [[192,171,121],[113,183,175],[217,205,165],[163,121,99],[108,145,166],[199,135,109]],
    [[224,173,108],[113,185,197],[185,141,171],[216,216,193],[113,119,155],[188,111,95]],
    [[218,177,108],[123,189,178],[201,126,110],[164,151,188],[226,219,183],[102,131,145]],
    [[112,187,184],[212,158,108],[191,139,170],[222,217,186],[111,129,170],[175,108,98]],
    [[219,196,143],[111,183,185],[190,128,104],[160,154,187],[224,222,201],[108,138,145]],
    [[91,181,210],[125,202,177],[228,199,143],[99,125,174],[211,135,110],[188,213,201]],
    [[116,187,200],[219,185,134],[130,183,160],[181,139,164],[220,218,187],[91,131,160]],
    [[98,174,202],[147,205,189],[225,171,123],[122,138,184],[209,218,195],[171,125,155]],
    [[109,186,203],[222,160,110],[172,198,160],[190,130,168],[225,215,176],[97,129,167]],
    [[190,139,196],[113,191,196],[229,185,121],[177,197,161],[119,128,178],[214,146,136]],
    [[181,164,203],[220,185,170],[111,187,181],[229,212,160],[104,131,164],[181,120,149]],
    [[222,141,127],[115,186,180],[207,190,137],[150,141,192],[220,218,197],[104,139,157]],
    [[181,197,168],[223,167,114],[115,178,183],[171,139,185],[225,221,195],[107,135,161]]
  ];
  const M = (mode, color, extra = {}) => ({mode,color,memory:190,speed:420,life:235,alpha:28,branch:0,width:1,lut:[100,220,170,48],population:color%4,trail:0,nutrient:0,crowd:0,foreign:0,deposit:12,consume:0,reinforce:12,erosion:0,metabolism:0,reconnect:0,maxGeneration:4,branchSpread:96,nextMaterial:-1,...extra});
  const F = (type,x,y,strength,extra = {}) => ({type,x,y,strength,radius:360,period:96,dx:256,dy:0,mask:[0,0,W,H],maskShape:'rect',start:0,end:T,parent:-1,blend:'add',weight:256,scale:1,population:-1,channel:0,paint:[],...extra});
  const S = (x,y,dx,dy,material,extra = {}) => ({shape:'line',x,y,dx,dy,material,spread:1,vx:0,vy:0,rate:2,start:0,end:180,population:-1,...extra});
  const C = (id,tick,type,target,value) => ({id,tick,type,target,value});
  const many = (count,fn) => Array.from({length:count},(_,i)=>fn(i));
  const base = (index,fields,emitters,materials,commands=[],environment={}) => normalize({
    version:VERSION,title:portfolioMetadata[index].title,seed:(0x9f31b6a7+Math.imul(index+1,0x1d3af39))>>>0,
    width:W,height:H,ticks:T,capacity:3072,segmentCapacity:1200000,
    background:[9,13,18],palette:palettes[index],fields,emitters,materials,commands,
    environment:{cellSize:8,decay:1,diffusion:24,regeneration:2,nutrient:320,erosion:0,windX:0,windY:0,...environment},lineage:null
  });
  const works = [];
  works.push(base(0,[
    F('flow',160,210,310,{dx:0,dy:-256,mask:[48,55,275,430]}),F('flow',460,250,290,{dx:0,dy:256,mask:[360,50,588,420]}),
    F('quantize',100,100,220),F('wave',0,0,90,{period:160,scale:2}),
    F('population',320,240,-150,{channel:1,population:0}),F('trail',320,240,130,{mask:[80,90,560,390]})
  ],[...many(8,i=>S(70+i*24,410-i*8,0,-9,i%2,{rate:2,vy:-410,end:145})),...many(8,i=>S(392+i*23,70+i*5,0,12,(i+1)%2,{rate:2,vy:400,end:150})),S(80,106,0,25,2,{rate:3,vx:440,start:95,end:230}),S(565,360,0,-30,3,{rate:3,vx:-440,start:115,end:250})],[M('filament',0,{trail:110,crowd:-100}),M('shard',1,{trail:40}),M('ink',2,{population:2,memory:225,life:250,alpha:22}),M('dust',3,{life:150,alpha:64})],[C(0,165,'field-strength',3,-70),C(1,210,'field-strength',0,-190)]));
  works.push(base(1,[
    F('flow',0,0,330,{dx:256,dy:0}),F('quantize',0,0,256),F('fault',315,225,230,{dx:0,dy:256,mask:[220,48,405,425]}),
    F('ridge',310,240,160,{period:72,scale:2}),F('trail',0,0,160,{population:0})
  ],[...many(11,i=>S(58,54+i*33,0,9,i%3,{vx:420,rate:2,start:(i%3)*15,end:150})),...many(7,i=>S(563,88+i*43,0,8,1,{vx:-400,rate:2,start:70,end:210})),S(282,36,50,0,3,{vy:550,rate:6,start:185,end:270})],[M('filament',0,{memory:236,trail:110}),M('shard',1,{memory:180,alpha:25}),M('dust',4,{speed:350,life:220,alpha:48}),M('erase',3,{memory:245,alpha:92,erosion:24,life:190})],[C(0,96,'field-strength',0,180),C(1,168,'field-strength',2,-160),C(2,240,'field-strength',0,300)]));
  works.push(base(2,[
    F('flow',0,0,380,{dx:256,dy:0,mask:[138,65,580,138]}),F('flow',0,0,390,{dx:0,dy:256,mask:[502,138,580,414]}),
    F('flow',0,0,-350,{dx:256,dy:0,mask:[60,342,502,414]}),F('flow',0,0,-350,{dx:0,dy:256,mask:[60,65,138,342]}),
    F('quantize',0,0,120),F('curl',320,240,25,{scale:3,period:128}),F('trail',0,0,100,{mask:[65,65,580,414]})
  ],[...many(5,i=>S(150+i*64,80+i*5,0,12,0,{vx:350,rate:1,end:80})),...many(4,i=>S(524+i*10,152+i*48,10,0,1,{vy:350,rate:1,start:25,end:110})),...many(5,i=>S(480-i*66,365+(i%2)*13,0,12,2,{vx:-350,rate:1,start:45,end:130})),...many(4,i=>S(80+i*11,326-i*49,12,0,0,{vy:-350,rate:1,start:65,end:145})),S(165,325,300,0,3,{rate:2,vy:-250,start:175,end:230})],[M('filament',0,{trail:100,crowd:-40,memory:238,life:160,speed:300}),M('sediment',1,{trail:80,deposit:22,alpha:24,life:180,speed:300}),M('ink',2,{memory:235,alpha:20,life:170,speed:290}),M('dust',4,{life:80,alpha:55,speed:250})]));
  works.push(base(3,[
    F('flow',0,0,310,{dx:160,dy:-180,mask:[50,70,330,420]}),F('flow',0,0,280,{dx:-160,dy:-180,mask:[335,70,590,420]}),
    F('radial',330,115,300,{radius:260}),F('quantize',0,0,180),F('population',320,250,-130,{channel:1,population:0})
  ],[...many(9,i=>S(78+i*20,402-i*9,8,0,0,{rate:2,vx:280,vy:-360,end:160})),...many(7,i=>S(530-i*17,405-i*13,7,0,1,{rate:2,vx:-240,vy:-390,start:22,end:175})),S(210,72,245,0,2,{rate:5,vy:300,start:90,end:170}),S(116,130,0,80,3,{rate:2,vx:450,start:170,end:250})],[M('filament',0,{memory:228,trail:80,crowd:-60}),M('fracture',1,{memory:230,deposit:20,erosion:8}),M('dust',4,{life:95,alpha:70}),M('shard',2,{life:180,alpha:24})],[C(0,160,'field-strength',2,-160)]));
  works.push(base(4,[
    F('flow',0,0,150,{dx:0,dy:-256}),F('radial',178,120,270,{radius:260,mask:[50,45,300,430]}),F('radial',445,145,270,{radius:270,mask:[300,45,590,430]}),
    F('vortex',320,210,130,{radius:250}),F('resource',320,220,210),F('curl',0,0,80,{scale:2,period:88})
  ],[S(117,411,54,0,0,{vy:-390,rate:1,end:75}),S(300,425,40,0,1,{vy:-410,rate:1,start:18,end:85}),S(480,405,50,0,2,{vy:-390,rate:1,start:35,end:100}),S(135,115,355,55,3,{shape:'box',rate:3,start:155,end:245})],[M('root',0,{branch:18,life:235,speed:290,memory:190,nutrient:170,trail:75,crowd:-150,consume:3,metabolism:1,maxGeneration:3}),M('root',1,{branch:14,life:230,speed:295,memory:210,nutrient:150,foreign:90,crowd:-110,consume:4}),M('hypha',2,{branch:16,life:225,speed:280,memory:200,nutrient:220,trail:120,crowd:-120,consume:3,reconnect:2}),M('dust',3,{life:150,alpha:54,nutrient:110,crowd:-30})],[C(0,170,'environment-regeneration',0,5),C(1,220,'field-strength',3,-100)],{nutrient:640,regeneration:3,diffusion:40}));
  works.push(base(5,[
    F('radial',320,240,220,{radius:410}),F('vortex',320,230,90,{radius:300}),F('resource',0,0,220),F('population',320,240,130,{channel:0,population:1}),F('curl',0,0,60,{period:80,scale:2})
  ],[S(115,115,45,20,0,{rate:1,vx:280,vy:210,end:30}),S(485,100,35,30,0,{rate:1,vx:-300,vy:230,start:15,end:45}),S(120,350,35,25,1,{rate:1,vx:300,vy:-210,start:30,end:60}),S(485,345,45,20,1,{rate:1,vx:-320,vy:-230,start:45,end:75}),S(303,215,30,45,2,{shape:'box',rate:2,start:170,end:230})],[M('hypha',0,{branch:24,life:245,speed:310,memory:160,nutrient:220,trail:100,crowd:-190,foreign:100,reconnect:3,consume:4,maxGeneration:3,alpha:32}),M('hypha',1,{branch:22,life:235,speed:310,memory:185,nutrient:200,trail:120,crowd:-180,foreign:120,reconnect:3,consume:4,maxGeneration:3,alpha:30}),M('dust',4,{life:105,alpha:46,foreign:-80})],[],{cellSize:4,nutrient:850,diffusion:56,regeneration:2,decay:1}));
  works.push(base(6,[
    F('vortex',220,230,260,{radius:220}),F('vortex',435,230,-190,{radius:180}),F('radial',280,220,-120,{radius:160}),
    F('resource',0,0,170),F('curl',0,0,90,{scale:3,period:112})
  ],[S(220,230,115,92,0,{shape:'ring',rate:2,end:55}),S(435,235,75,110,1,{shape:'ring',rate:2,start:28,end:85}),S(305,370,90,0,2,{rate:2,vy:-340,start:160,end:250})],[M('root',0,{branch:15,life:135,nutrient:190,crowd:-110,trail:80,nextMaterial:3,consume:3,alpha:27}),M('hypha',1,{branch:13,life:180,nutrient:170,crowd:-110,foreign:70,consume:4,nextMaterial:3}),M('filament',2,{life:180,memory:220,alpha:20,trail:70}),M('dust',4,{life:90,speed:290,alpha:52,memory:145,crowd:-70})],[C(0,175,'field-strength',0,-170),C(1,210,'environment-windY',0,-18)],{nutrient:650,regeneration:2,diffusion:40}));
  works.push(base(7,[
    F('flow',0,0,-200,{dx:0,dy:256,population:0}),F('flow',0,0,-180,{dx:0,dy:256,population:1}),F('flow',0,0,160,{dx:0,dy:256,population:2}),
    F('wave',0,0,120,{period:120,scale:2}),F('resource',0,0,210),F('population',0,0,160,{channel:2,population:0})
  ],[...many(6,i=>S(95+i*85,405-(i%2)*24,16,0,i%2,{rate:1,vy:-300,end:75})),S(90,58,460,0,2,{rate:4,vy:350,start:25,end:125}),S(115,265,400,0,3,{rate:2,vx:120,start:180,end:270})],[M('root',0,{branch:16,life:225,nutrient:180,trail:85,foreign:130,crowd:-130,consume:4}),M('hypha',1,{branch:13,life:220,nutrient:200,trail:95,crowd:-110,consume:3}),M('dust',2,{population:2,life:240,alpha:40,memory:230,reinforce:25,deposit:22}),M('filament',4,{life:110,alpha:22,trail:100,memory:185})],[C(0,195,'environment-regeneration',0,6),C(1,240,'field-strength',3,-100)],{nutrient:500,diffusion:32,regeneration:2}));
  works.push(base(8,[
    F('flow',0,0,320,{dx:256,dy:12}),F('wave',0,0,85,{period:160,scale:3}),F('fault',350,245,250,{dx:90,dy:256}),
    F('ridge',0,0,100,{period:88,scale:2}),F('trail',0,0,100,{population:0})
  ],[...many(10,i=>S(55,68+i*34,12,0,i%3,{rate:3,vx:430,end:180})),...many(4,i=>S(550,115+i*68,0,14,3,{rate:2,vx:-370,start:70,end:210})),S(320,48,20,0,4,{vy:520,rate:5,start:180,end:270})],[M('sediment',0,{memory:238,deposit:30,trail:120,alpha:25}),M('sediment',1,{memory:235,deposit:25,alpha:27}),M('filament',3,{memory:240,trail:95,alpha:22}),M('fracture',2,{memory:185,erosion:18,alpha:35}),M('erase',4,{memory:245,alpha:70,erosion:24,life:220})],[C(0,155,'field-strength',2,-180),C(1,235,'field-strength',1,-75)],{nutrient:160,erosion:1}));
  works.push(base(9,[
    F('flow',0,0,330,{dx:256,dy:32,mask:[55,48,585,235]}),F('quantize',0,0,240,{mask:[55,48,585,235]}),
    F('vortex',350,300,250,{radius:260,mask:[55,235,585,430]}),F('flow',0,0,220,{dx:256,dy:-20,mask:[55,235,585,430]}),
    F('ridge',0,0,140,{scale:3,period:100}),F('trail',0,0,170)
  ],[...many(6,i=>S(62,65+i*26,0,5,i%2,{rate:3,vx:420,end:140})),...many(5,i=>S(70,270+i*28,10,0,2+(i%2),{rate:3,vx:380,start:45,end:200})),S(580,235,-500,22,4,{rate:5,vy:-180,start:185,end:240})],[M('fracture',0,{deposit:22,memory:230,alpha:26}),M('sediment',2,{deposit:27,memory:235}),M('sediment',1,{deposit:30,trail:135,memory:195,alpha:26}),M('filament',3,{memory:210,trail:90}),M('erase',4,{speed:340,life:155,memory:225,alpha:72,erosion:30})],[C(0,185,'field-strength',2,-200)]));
  works.push(base(10,[
    F('flow',0,0,300,{dx:10,dy:256}),F('quantize',0,0,235),F('fault',320,245,220,{dx:256,dy:30}),
    F('ridge',0,0,180,{period:72,scale:2}),F('population',0,0,-120,{channel:1,population:0})
  ],[...many(12,i=>S(70+i*42,60+(i%4)*16,7,0,i%3,{rate:2,vy:430,end:160})),S(67,350,500,0,3,{rate:6,vy:-280,start:135,end:245})],[M('fracture',0,{memory:220,deposit:25,erosion:10,alpha:30}),M('sediment',1,{memory:232,deposit:30,crowd:-90,alpha:28}),M('filament',2,{memory:245,trail:120,alpha:20}),M('dust',3,{life:160,alpha:54,crowd:-60})],[C(0,140,'field-strength',2,-190),C(1,230,'field-strength',0,-240)],{erosion:2,nutrient:160}));
  works.push(base(11,[
    F('flow',0,0,290,{dx:220,dy:115}),F('wave',0,0,150,{period:168,scale:2}),F('vortex',355,260,-190,{radius:290}),
    F('ridge',0,0,125,{scale:3,period:110}),F('trail',0,0,210)
  ],[S(63,94,0,85,0,{rate:4,vx:420,vy:60,end:180}),S(91,58,150,0,1,{rate:4,vy:380,start:28,end:185}),S(81,318,0,60,2,{rate:4,vx:400,vy:-110,start:55,end:210}),S(120,220,0,45,3,{rate:3,vx:480,start:190,end:280})],[M('sediment',0,{trail:180,deposit:36,memory:205,crowd:-80,alpha:27}),M('sediment',1,{trail:150,deposit:30,memory:220,alpha:25}),M('filament',2,{trail:160,memory:230,alpha:22}),M('erase',3,{erosion:28,memory:220,alpha:60,life:170})],[C(0,170,'field-strength',2,160),C(1,245,'environment-windX',0,24)],{erosion:1,diffusion:32}));
  works.push(base(12,[
    F('vortex',210,230,350,{radius:195,mask:[55,65,340,415]}),F('vortex',450,255,-270,{radius:160,mask:[340,90,590,420]}),
    F('radial',210,230,-130,{radius:95}),F('radial',450,255,-110,{radius:85}),F('quantize',0,0,200),
    F('flow',0,0,160,{dx:256,dy:0,mask:[100,210,540,270]}),F('trail',0,0,140)
  ],[S(210,230,118,130,0,{shape:'ring',rate:4,end:155}),S(450,255,95,105,1,{shape:'ring',rate:4,start:25,end:175}),S(88,239,0,12,2,{rate:3,vx:430,start:95,end:230}),S(360,95,0,290,3,{rate:1,vx:120,start:130,end:240})],[M('shard',0,{memory:205,alpha:31,trail:60}),M('filament',1,{memory:220,alpha:27,trail:100}),M('filament',3,{memory:244,alpha:20}),M('dust',2,{life:110,alpha:62})],[C(0,175,'field-strength',0,-250),C(1,210,'field-strength',1,220)]));
  works.push(base(13,[
    F('vortex',320,235,390,{radius:260}),F('radial',320,235,-160,{radius:130}),F('quantize',0,0,225),F('ridge',0,0,130,{period:96,scale:2}),F('trail',0,0,140)
  ],[...many(12,i=>{const positions=[[320,75],[400,95],[465,155],[490,235],[465,315],[400,375],[320,395],[240,375],[175,315],[150,235],[175,155],[240,95]];return S(...positions[i],8,0,i%3,{rate:2,start:(i%4)*35,end:(i%4)*35+70,vx:i<6?-150:150,vy:i<3||i>8?210:-210});}),S(315,65,10,0,3,{rate:2,vy:450,start:205,end:280})],[M('shard',0,{memory:205,alpha:34}),M('filament',1,{memory:230,trail:100,alpha:24}),M('fracture',2,{memory:210,deposit:22,alpha:30}),M('dust',4,{life:180,alpha:55})],[C(0,120,'field-strength',0,-300),C(1,220,'field-strength',0,320),C(2,260,'field-strength',3,-90)]));
  works.push(base(14,[
    F('vortex',210,155,310,{radius:170,mask:[60,40,340,270]}),F('vortex',425,155,-280,{radius:140,mask:[330,40,590,270]}),
    F('vortex',220,335,-230,{radius:150,mask:[60,250,345,440]}),F('vortex',435,330,290,{radius:165,mask:[325,250,590,440]}),
    F('quantize',0,0,100),F('trail',0,0,180),F('population',0,0,90,{channel:0,population:1})
  ],[S(210,155,85,75,0,{shape:'ring',rate:3,end:130}),S(425,155,65,80,1,{shape:'ring',rate:3,start:20,end:145}),S(220,335,80,55,2,{shape:'ring',rate:3,start:40,end:160}),S(435,330,90,66,3,{shape:'ring',rate:3,start:60,end:180}),S(315,74,12,320,4,{rate:2,vx:250,start:135,end:230})],[M('filament',0,{trail:170,crowd:-80,memory:212}),M('shard',1,{trail:90,memory:210}),M('filament',2,{trail:140,foreign:80,memory:220}),M('sediment',3,{trail:130,deposit:26,memory:205}),M('dust',4,{life:100,alpha:50})],[C(0,180,'field-strength',4,230)]));
  works.push(base(15,[
    F('flow',0,0,200,{dx:256,dy:-70}),F('radial',320,110,290,{radius:350}),F('radial',320,385,-230,{radius:235}),
    F('vortex',320,220,100,{radius:290}),F('trail',0,0,140),F('quantize',0,0,70,{mask:[65,90,575,160]})
  ],[...many(10,i=>S(70,130+i*23,9,0,0,{rate:2,vx:460,vy:-170,end:150})),...many(10,i=>S(565,145+i*22,-8,0,1,{rate:2,vx:-440,vy:-150,start:25,end:175})),S(115,115,410,0,2,{rate:3,vy:200,start:130,end:210}),S(309,360,20,0,3,{rate:2,vy:-350,start:180,end:240})],[M('filament',0,{memory:242,trail:90,alpha:22}),M('filament',1,{memory:242,trail:100,alpha:22}),M('shard',2,{memory:230,alpha:25,life:160}),M('dust',4,{life:100,alpha:45})],[C(0,150,'field-strength',0,-180)]));
  works.push(base(16,[
    F('flow',0,0,280,{dx:220,dy:95}),F('vortex',300,220,210,{radius:300}),F('vortex',455,290,-240,{radius:210}),
    F('wave',0,0,80,{period:192,scale:3}),F('trail',0,0,200),F('resource',0,0,100)
  ],[S(65,105,0,65,0,{rate:5,vx:410,end:180}),S(90,245,0,72,1,{rate:4,vx:420,vy:-70,start:25,end:195}),S(205,55,90,0,2,{rate:4,vy:380,start:55,end:210}),S(530,355,0,50,3,{rate:2,vx:-400,start:175,end:265})],[M('filament',0,{trail:150,memory:225,alpha:25,crowd:-80}),M('sediment',1,{trail:170,deposit:26,memory:220,alpha:24}),M('ink',2,{trail:110,memory:210,alpha:20}),M('dust',4,{life:130,alpha:50,foreign:80})],[C(0,155,'field-strength',1,-160),C(1,220,'environment-windX',0,22)],{diffusion:40,erosion:1}));
  works.push(base(17,[
    F('flow',0,0,330,{dx:256,dy:15,paint:[{x:135,y:115,radius:130,value:256},{x:315,y:240,radius:170,value:256},{x:505,y:355,radius:140,value:256}]}),
    F('vortex',285,230,240,{radius:250,parent:0}),F('curl',0,0,130,{scale:2,period:96,parent:0}),
    F('radial',330,235,-230,{radius:70}),F('radial',465,310,-180,{radius:65}),F('trail',0,0,180)
  ],[S(55,75,0,100,0,{rate:5,vx:440,end:195}),S(80,170,0,65,1,{rate:4,vx:400,start:35,end:205}),S(145,85,60,0,2,{rate:3,vy:320,start:90,end:230}),S(380,130,0,55,3,{rate:2,vy:350,start:180,end:265})],[M('filament',0,{memory:225,trail:110,alpha:26}),M('ink',1,{memory:210,trail:140,alpha:22}),M('sediment',2,{memory:215,deposit:24,alpha:22}),M('dust',4,{life:150,alpha:54})],[C(0,180,'field-strength',1,-160)]));
  works.push(base(18,[
    F('vortex',235,230,330,{radius:270,mask:[50,45,370,440]}),F('vortex',430,250,-310,{radius:245,mask:[310,55,590,435]}),
    F('vortex',235,230,-130,{radius:105,parent:0,weight:180}),F('vortex',430,250,150,{radius:110,parent:1,weight:200}),
    F('population',0,0,-180,{channel:1,population:0}),F('population',0,0,-180,{channel:0,population:1}),F('wave',0,0,70,{period:180,scale:3})
  ],[S(100,180,0,100,0,{rate:5,vy:-230,end:170}),S(540,190,0,100,1,{rate:5,vy:230,start:20,end:190}),S(305,65,35,0,2,{rate:3,vy:330,start:95,end:215}),S(300,402,40,0,3,{rate:2,vy:-350,start:175,end:260})],[M('filament',0,{memory:220,trail:100,crowd:-90,foreign:-130,alpha:25}),M('filament',1,{memory:222,trail:100,crowd:-90,foreign:-130,alpha:24}),M('dust',2,{life:200,memory:190,alpha:46}),M('ink',4,{life:160,memory:200,alpha:20})],[C(0,180,'field-strength',0,-230),C(1,210,'field-strength',1,240)],{diffusion:36,decay:2}));
  works.push(base(19,[
    F('flow',0,0,240,{dx:240,dy:-60}),F('vortex',350,230,220,{radius:300}),F('curl',0,0,120,{period:112,scale:2}),
    F('resource',0,0,110),F('trail',0,0,170)
  ],[S(75,135,8,38,0,{rate:5,vx:430,end:185}),S(75,225,8,38,1,{rate:5,vx:430,start:20,end:205}),S(75,320,8,38,2,{rate:5,vx:430,start:40,end:225}),S(275,105,30,0,3,{rate:2,vy:390,start:190,end:270})],[M('filament',0,{memory:235,trail:170,alpha:23}),M('sediment',1,{memory:210,deposit:32,crowd:-140,alpha:26}),M('dust',2,{memory:170,speed:380,life:220,alpha:50,nutrient:130}),M('erase',3,{memory:220,life:160,alpha:60,erosion:24})],[C(0,170,'field-strength',1,-180),C(1,220,'field-strength',2,-90)],{nutrient:350,diffusion:40}));
  works.push(base(20,[
    F('vortex',190,150,290,{radius:190,mask:[55,40,340,275]}),F('wave',0,0,170,{period:64,mask:[310,40,590,260],scale:2}),
    F('fault',210,350,240,{dx:220,dy:100,mask:[55,255,340,440]}),F('radial',455,345,230,{radius:160,mask:[315,255,590,440]}),
    F('trail',0,0,160),F('curl',0,0,55,{scale:4,period:128})
  ],[S(190,150,90,68,0,{shape:'ring',rate:3,end:105}),S(360,75,160,0,1,{rate:3,vy:340,start:45,end:180}),S(85,310,0,90,2,{rate:3,vx:400,start:90,end:225}),S(455,345,80,55,3,{shape:'ring',rate:3,start:135,end:265})],[M('filament',0,{memory:220,trail:130}),M('shard',1,{memory:210,alpha:28}),M('fracture',2,{memory:220,erosion:12,alpha:28}),M('root',3,{memory:180,nutrient:140,branch:100,alpha:26,life:180})],[C(0,150,'field-strength',0,-230),C(1,200,'field-strength',1,-130),C(2,250,'field-strength',3,-180)]));
  works.push(base(21,[
    F('vortex',170,235,300,{radius:190,mask:[45,45,320,435],maskShape:'ellipse'}),F('vortex',455,235,-260,{radius:190,mask:[335,65,600,420],maskShape:'ellipse'}),
    F('radial',170,235,-250,{radius:85,parent:0}),F('radial',455,235,-270,{radius:95,parent:1}),
    F('flow',0,0,210,{dx:0,dy:256,mask:[250,40,390,440],paint:[{x:320,y:120,radius:85,value:256},{x:320,y:350,radius:90,value:256}]}),
    F('ridge',0,0,120,{period:104,scale:2}),F('trail',0,0,140)
  ],[S(170,235,100,155,0,{shape:'ring',rate:4,end:170}),S(455,235,95,140,1,{shape:'ring',rate:4,start:25,end:190}),S(290,65,65,0,2,{rate:3,vy:350,start:85,end:215}),S(305,405,30,0,3,{rate:2,vy:-340,start:150,end:250})],[M('filament',0,{memory:220,trail:90,crowd:-70,alpha:25}),M('ink',1,{memory:215,trail:100,alpha:22}),M('shard',3,{memory:240,alpha:29}),M('dust',2,{life:150,alpha:50})],[C(0,165,'field-strength',0,-220),C(1,205,'field-strength',1,180)]));
  works.push(base(22,[
    F('flow',0,0,250,{dx:256,dy:30,population:0}),F('flow',0,0,-240,{dx:256,dy:-40,population:1}),
    F('vortex',320,230,170,{radius:250}),F('population',0,0,140,{channel:1,population:0}),F('population',0,0,140,{channel:0,population:1}),
    F('curl',0,0,95,{scale:2,period:88}),F('resource',0,0,100)
  ],[S(65,95,0,290,0,{rate:6,vx:420,end:185}),S(570,100,0,280,1,{rate:6,vx:-420,start:20,end:205}),S(295,60,55,0,2,{rate:3,vy:330,start:140,end:245})],[M('root',0,{memory:200,branch:70,life:260,trail:100,crowd:-180,foreign:180,nutrient:90,alpha:25}),M('hypha',1,{memory:195,branch:80,life:260,trail:110,crowd:-180,foreign:150,nutrient:100,alpha:25}),M('dust',2,{memory:200,life:190,alpha:50,foreign:-100})],[C(0,180,'material-foreign',0,-130),C(1,200,'material-foreign',1,-120)],{nutrient:600,diffusion:48,regeneration:4}));
  works.push(base(23,[
    F('vortex',270,250,220,{radius:310}),F('fault',345,260,170,{dx:200,dy:150}),F('curl',0,0,110,{period:96,scale:2}),
    F('ridge',0,0,90,{period:140,scale:4}),F('resource',0,0,130),F('trail',0,0,150),F('radial',395,190,-180,{radius:100})
  ],[S(70,120,0,180,0,{rate:4,vx:410,end:170}),S(200,400,240,0,1,{rate:4,vy:-380,start:30,end:195}),S(540,110,0,180,2,{rate:3,vx:-380,start:65,end:220}),S(205,65,190,0,3,{rate:2,vy:360,start:155,end:260})],[M('sediment',0,{memory:230,deposit:26,trail:120,alpha:25}),M('root',1,{memory:195,branch:90,life:280,nutrient:150,trail:100,crowd:-100,alpha:27}),M('filament',2,{memory:220,trail:130,crowd:-70,alpha:25}),M('erase',3,{memory:210,alpha:52,erosion:20,life:180})],[C(0,170,'field-strength',0,-180),C(1,230,'field-strength',1,-140)],{nutrient:500,diffusion:40,regeneration:3}));
  // Visual development pass: retain branches as articulated growth, preserve breathing room,
  // and keep mechanical teeth inside the plate. Earlier overgrown states are archived separately.
  for (let wi = 4; wi <= 7; wi++) {
    for (const m of works[wi].materials) if (m.mode === 'root' || m.mode === 'hypha') {
      m.maxGeneration = 2;
      m.branch = wi === 5 ? 18 : wi === 6 ? 4 : 10;
      m.speed = wi === 5 ? 305 : wi === 6 ? 255 : 285;
      m.life = Math.min(m.life, wi === 6 ? 130 : 220);
    }
    for (const e of works[wi].emitters) {
      const m = works[wi].materials[e.material];
      if (m.mode === 'root' || m.mode === 'hypha') { e.rate = 1; e.end = e.start + (wi === 5 ? 32 : wi === 6 ? 30 : 22); }
    }
  }
  for (const wi of [12,13,14]) for (const m of works[wi].materials) if (m.mode === 'shard' || m.mode === 'fracture') { m.life=100; m.speed=260; m.memory=200; }
  // Suppress frame-edge clipping in the most open fluidic pieces through explicit source lifetime.
  for (const wi of [11,16,17,19]) for (const m of works[wi].materials) if(m.mode!=='dust'&&m.mode!=='erase') m.life=Math.min(m.life,190);
  if(refineWeak){
    for(const index of [2,6,11,17]){
      const previous=normalize(works[index]),r=works[index];
      if(index===2){
        const m=r.materials.length;r.materials.push(M('filament',3,{population:2,memory:220,speed:295,life:180,alpha:34,trail:100,crowd:-75}));
        r.fields.push(F('flow',0,0,330,{mask:[200,155,480,200],population:2}),F('flow',0,0,330,{dx:0,dy:256,mask:[440,200,480,325],population:2}),F('flow',0,0,-330,{mask:[160,280,440,325],population:2}),F('flow',0,0,-330,{dx:0,dy:256,mask:[160,155,200,280],population:2}),F('radial',320,240,-140,{radius:125,population:2}));
        r.emitters.push(S(210,165,0,22,m,{vx:330,rate:3,start:90,end:160}),S(445,210,25,0,m,{vy:330,rate:3,start:110,end:185}),S(425,295,0,20,m,{vx:-330,rate:3,start:130,end:205}),S(175,265,20,0,m,{vy:-330,rate:3,start:150,end:225}));
      }
      if(index===6){for(const m of r.materials)if(m.mode==='root'||m.mode==='hypha'){m.branch=6;m.life=180;m.speed=300;m.alpha=44;}for(const e of r.emitters)if(e.shape==='ring')e.end=e.start+60;}
      if(index===11){r.fields[0].strength=210;r.fields[1].strength=80;r.fields.push(F('radial',345,245,240,{radius:330}));for(const m of r.materials)if(m.mode!=='erase'&&m.mode!=='dust')m.life=265;r.materials[2].branch=10;r.materials[2].maxGeneration=1;r.emitters[0].y=100;r.emitters[0].dy=110;Object.assign(r.emitters[1],{x:110,y:225,dx:0,dy:95,vx:400,vy:-80});Object.assign(r.emitters[2],{x:110,y:370,dx:80,dy:0,vx:360,vy:-180});}
      if(index===17){r.fields[0].dx=220;r.fields[0].dy=90;r.fields[1].strength=90;r.fields[1].mask=[160,100,540,400];r.fields.push(F('flow',0,0,180,{dx:256,dy:40,parent:0,blend:'mix',weight:160,mask:[280,220,580,440]}));for(const m of r.materials)if(m.mode!=='dust'){m.life=320;m.speed=470;}Object.assign(r.emitters[0],{y:70,dy:70,vy:120});Object.assign(r.emitters[1],{y:180,dy:50,vy:80});}
      r.lineage={parents:[recipeHash(previous)],seed:r.seed,method:'authored-spatial-refinement-v1',operations:[['Nested population-specific courtyard and an inherited central aperture replace weak disconnected frame fragments','Raised colony persistence and deposition after sparse lichen stage, with bounded second-generation growth retained','Converging tributary supports, longer transport and one branching generation join previously disconnected alluvial ribbons','Weakened upstream vortex and nested downstream mix extend painted current through the authored channel'][[2,6,11,17].indexOf(index)]]};
      works[index]=normalize(r);
    }
  }
  return works;
}

export function originals() { return author(); }

export function authoredDevelopments() {
  const works = originals();
  // Explicit ramps are authorship operations and retain every bridge for lineage replay.
  const initial = works[23], bridges = [initial];
  let current = initial;
  for (const spec of [
    {type:'field-strength',target:2,start:80,end:158,stride:6,value:35},
    {type:'palette-r',target:0,start:190,end:300,stride:10,value:215},
    {type:'palette-b',target:0,start:190,end:300,stride:10,value:205},
    {type:'material-trail',target:1,start:205,end:325,stride:10,value:185}
  ]) { current = compileRamp(current,spec); bridges.push(current); }
  return {initial, final:current, bridges, identityChain:bridges.map(recipeHash)};
}

export function developmentalStudies(){const previous=author({refineWeak:false}),current=originals();return [2,6,11,17].map(index=>({index,recipe:previous[index],currentRecipeHash:recipeHash(current[index]),reason:current[index].lineage.operations[0]}));}

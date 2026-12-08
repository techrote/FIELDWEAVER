import * as E from './engine.js';
function authoredOriginals(E) {
  const W=320,H=240;
  const P=[
    [[79,194,186],[229,149,91],[234,220,177],[74,90,147]],
    [[196,94,61],[247,188,105],[104,173,177],[77,94,119]],
    [[88,184,224],[140,217,192],[222,228,187],[72,100,155]],
    [[212,185,119],[229,224,200],[102,115,164],[151,81,99]],
    [[174,213,179],[227,161,113],[100,154,151],[218,220,190]],
    [[151,204,129],[229,193,111],[83,153,143],[230,229,174]],
    [[195,108,182],[117,193,221],[246,208,158],[102,81,155]],
    [[231,202,140],[157,114,89],[132,181,170],[210,211,196]],
    [[196,224,224],[101,169,205],[235,126,103],[104,104,154]],
    [[233,150,108],[221,215,181],[101,191,199],[93,113,161]],
    [[150,162,214],[216,178,210],[242,226,175],[94,190,179]],
    [[198,219,183],[223,176,98],[99,155,143],[199,107,120]]
  ];
  const material=(mode,color,opts={})=>({mode,color,memory:170,speed:450,life:140,alpha:32,branch:0,width:1,lut:[150,220,180,90],...opts});
  const F=(type,x,y,strength,opts={})=>({type,x,y,strength,radius:420,period:64,dx:256,dy:0,mask:[0,0,W,H],start:0,end:240,...opts});
  const S=(x,y,dx,dy,material,opts={})=>({shape:"line",x,y,dx,dy,material,spread:1,vx:0,vy:0,rate:3,start:0,end:140,...opts});
  const C=(id,tick,type,target,value)=>({id,tick,type,target,value});
  const base=(i,title,fields,emitters,commands=[],materials=[])=>E.normalize({version:E.VERSION,title,seed:(0x51f04b21+Math.imul(i+1,0x1d3af39))>>>0,width:W,height:H,ticks:240,capacity:2048,background:[8,12,17],palette:P[i],materials:materials.length?materials:[material("filament",0),material("ink",1,{memory:105,alpha:25}),material("dust",2,{life:80,alpha:70}),material("shard",3,{memory:80,alpha:48}),material("erase",0,{alpha:75,memory:110})],fields,emitters,commands,lineage:null});
  const lines=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
  return [
    base(0,"The Fracture Choir",[F("fault",161,118,370,{dx:256,dy:76}),F("vortex",154,116,480,{radius:120}),F("quantize",0,0,180),F("flow",0,0,140,{dx:70,dy:180,mask:[0,118,W,H]})],[...lines(9,i=>S(20,30+i*19,15,0,0,{rate:2,vx:430,end:155})),...lines(8,i=>S(295,42+i*20,-14,0,1,{rate:2,vx:-420,end:165})),S(145,16,30,0,2,{rate:4,vy:420,start:75,end:190})],[C(0,91,"field-strength",0,-285),C(1,133,"field-x",1,188),C(2,174,"field-strength",1,-380)]),
    base(1,"Chromatic Faultline",[F("flow",0,0,360,{dx:235,dy:35}),F("fault",155,118,245,{dx:256,dy:-95}),F("wave",0,0,110,{period:88}),F("quantize",0,0,110)],[...lines(8,i=>S(10,18+i*27,0,12,i%3,{rate:4,end:155,vx:460})),...lines(5,i=>S(304,50+i*31,-4,15,(i+1)%3,{rate:3,start:45,end:195,vx:-500}))],[C(0,70,"palette-shift",0,1),C(1,122,"field-strength",0,-270),C(2,165,"palette-shift",0,0)]),
    base(2,"Atlas of Invisible Rivers",[F("vortex",105,90,440,{radius:180}),F("vortex",224,156,-420,{radius:195}),F("flow",0,0,170,{dx:230,dy:80}),F("wave",21,40,85,{period:96})],[...lines(7,i=>S(8+i*5,42+i*25,7,5,0,{rate:2,vx:350,end:170})),S(128,15,44,0,1,{rate:5,end:145,vy:320}),S(302,180,-30,26,2,{rate:5,start:60,end:180,vx:-400})],[C(0,110,"field-x",1,250),C(1,154,"field-strength",3,-110)]),
    base(3,"The Suspended Archive",[F("flow",0,0,370,{dx:0,dy:256,mask:[35,22,100,218]}),F("flow",0,0,-345,{dx:0,dy:256,mask:[219,22,280,218]}),F("flow",0,0,375,{dx:256,dy:0,mask:[35,22,280,75]}),F("flow",0,0,-330,{dx:256,dy:0,mask:[35,168,280,218]}),F("quantize",0,0,256)],[S(36,26,58,0,0,{rate:7,vy:320,end:80}),S(222,211,54,0,1,{rate:6,vy:-320,end:90}),S(35,45,0,22,2,{rate:4,vx:450,end:115}),S(278,185,0,20,2,{rate:4,vx:-450,end:115}),...lines(6,i=>S(42,90+i*17,13,0,3,{rate:1,vx:470,start:60,end:175}))],[C(0,120,"freeze",0,1),C(1,133,"freeze",0,0)]),
    base(4,"Cellular Palimpsest",[F("radial",160,120,-380,{radius:155}),F("vortex",160,120,420,{radius:165}),F("trail",0,0,240),F("wave",10,0,150,{period:48})],[S(118,90,78,56,0,{shape:"box",rate:8,end:180}),S(86,80,155,80,1,{shape:"box",rate:4,start:45,end:205}),S(145,30,30,0,4,{rate:7,start:103,end:170,vy:460}),S(145,210,30,0,4,{rate:6,start:142,end:209,vy:-460})],[C(0,92,"field-strength",0,330),C(1,155,"field-strength",1,-420),C(2,183,"palette-shift",0,1)]),
    base(5,"Magnetic Orchard",[F("radial",95,75,500,{radius:170}),F("radial",225,75,500,{radius:175}),F("radial",160,195,-330,{radius:160}),F("vortex",161,118,310,{radius:165}),F("trail",0,0,160)],[...lines(7,i=>S(64+i*31,215,5,0,0,{rate:2,vy:-500,end:160})),S(130,115,60,4,1,{rate:4,start:85,end:190}),S(35,155,5,0,2,{rate:3,vx:400,start:40,end:200})],[C(0,108,"field-strength",0,-290),C(1,160,"field-strength",1,330)],[material("filament",0,{branch:190,memory:195,life:190,alpha:35}),material("ink",1,{branch:80,memory:140,alpha:45}),material("dust",2,{life:100,alpha:65})]),
    base(6,"Counterphase Loom",[F("flow",0,0,420,{dx:256,dy:0}),F("wave",0,0,280,{period:70}),F("fault",159,120,220,{dx:0,dy:256}),F("quantize",0,0,80)],[...lines(12,i=>S(14,18+i*18,0,5,i%2,{rate:2,vx:440,end:145})),...lines(10,i=>S(40+i*25,8,8,0,2,{rate:2,vy:450,start:45,end:195}))],[C(0,85,"field-strength",0,-410),C(1,145,"field-strength",1,-280),C(2,180,"palette-shift",0,1)]),
    base(7,"Sediment of a Lost Meridian",[F("flow",0,0,230,{dx:256,dy:15}),F("wave",50,2,140,{period:110}),F("fault",160,120,190,{dx:256,dy:0}),F("trail",0,0,-180)],[...lines(10,i=>S(18,40+i*17,35,0,i%3,{rate:3,vx:380,end:175})),S(148,18,6,200,3,{rate:2,start:80,end:190,vx:80}),S(150,20,12,0,4,{rate:5,vy:500,start:120,end:200})],[C(0,77,"field-strength",2,-190),C(1,136,"palette-shift",0,2)]),
    base(8,"Drowned Observatory",[F("vortex",160,120,520,{radius:195}),F("radial",160,120,260,{radius:170}),F("wave",0,0,65,{period:85}),F("radial",160,120,-500,{radius:55})],[S(45,119,0,40,0,{rate:7,vy:-220,end:165}),S(275,105,0,30,1,{rate:7,vy:220,end:165}),S(145,12,35,0,2,{rate:3,vy:350,start:52,end:180})],[C(0,112,"field-strength",0,-520),C(1,170,"field-strength",1,-210)]),
    base(9,"Ablation Protocol",[F("flow",0,0,330,{dx:170,dy:140}),F("wave",13,35,220,{period:48}),F("vortex",170,110,440,{radius:145}),F("quantize",0,0,180)],[S(20,40,0,150,0,{rate:10,vx:400,end:140}),S(62,20,200,0,1,{rate:8,vy:450,start:15,end:150}),S(290,90,0,90,2,{rate:5,vx:-480,start:85,end:200}),S(115,15,65,0,4,{rate:12,vy:450,start:125,end:205})],[C(0,95,"field-strength",0,-360),C(1,147,"field-strength",2,-520)]),
    base(10,"Apertures of the Ninth Register",[F("radial",70,120,390,{radius:110}),F("radial",250,120,390,{radius:110}),F("vortex",70,120,-380,{radius:115}),F("vortex",250,120,380,{radius:115}),F("flow",0,0,175,{dx:0,dy:256,mask:[118,0,202,240]})],[S(14,30,0,180,0,{rate:6,vx:400,end:180}),S(306,30,0,180,1,{rate:6,vx:-400,end:180}),S(130,12,60,0,2,{rate:3,vy:350,start:55,end:180}),S(150,218,20,0,3,{rate:2,vy:-400,start:90,end:215})],[C(0,125,"field-strength",0,-250),C(1,125,"field-strength",1,-250)]),
    base(11,"The Breathing Lattice",[F("wave",0,0,350,{period:55}),F("quantize",0,0,256),F("radial",160,120,-240,{radius:210}),F("trail",0,0,210)],[...lines(8,i=>S(26+i*37,24,0,6,i%2,{rate:2,vy:380,end:155})),...lines(8,i=>S(26+i*37,218,0,-6,(i+1)%3,{rate:2,vy:-380,start:30,end:190})),S(150,25,20,0,4,{rate:5,vy:350,start:145,end:215})],[C(0,80,"field-strength",2,330),C(1,145,"field-strength",2,-330),C(2,180,"palette-shift",0,2)])
  ];
}
export const originals=()=>authoredOriginals(E);

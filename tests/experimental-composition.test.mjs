import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {inflateSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import * as E from '../src/experimental/composition/engine.js';
import {originals} from '../src/experimental/composition/originals.js';
import {pngRGB} from '../scripts/experimental-png.mjs';
import {normalizeRecipe} from '../src/recipe/index.js';
const gallery=new URL('../gallery/experimental/composition-002/',import.meta.url);
const read=p=>readFile(new URL(p,gallery));
const json=async p=>JSON.parse(await read(p));
function decodeRGB(bytes,w,h){
 assert.deepEqual([...bytes.subarray(0,8)],[137,80,78,71,13,10,26,10]);let i=8,parts=[],ihdr=false;
 while(i<bytes.length){const n=bytes.readUInt32BE(i),type=bytes.toString('ascii',i+4,i+8),data=bytes.subarray(i+8,i+8+n);if(type==='IHDR'){assert.equal(data.readUInt32BE(0),w);assert.equal(data.readUInt32BE(4),h);assert.equal(data[8],8);assert.equal(data[9],2);ihdr=true;}if(type==='IDAT')parts.push(data);i+=12+n;if(type==='IEND')break;}
 assert(ihdr);const raw=inflateSync(Buffer.concat(parts));assert.equal(raw.length,h*(1+3*w));const rgba=new Uint8Array(w*h*4);
 for(let y=0;y<h;y++){assert.equal(raw[y*(1+3*w)],0);for(let x=0;x<w;x++){let a=(y*w+x)*4,b=y*(1+3*w)+1+x*3;rgba.set(raw.subarray(b,b+3),a);rgba[a+3]=255;}}return rgba;
}
test('twelve source-bound original outputs reproduce recorded experimental pixels and state',async()=>{
 const m=await json('manifest.json'),recipes=originals();assert.equal(recipes.length,12);assert.equal(m.records.length,12);const states=new Set(),images=new Set();
 for(let i=0;i<recipes.length;i++){const r=recipes[i],record=m.records[i],path=record.path.split('/').at(-1);
 const archived=await json(path+'/recipe.json');assert.deepEqual(r,archived);const run=E.create(E.parse(JSON.stringify(archived))).runTo(r.ticks),rec=run.receipt();assert.deepEqual(rec,await json(path+'/receipt.json'));assert.equal(rec.rgbaHash,record.rgbaHash);assert.equal(rec.stateHash,record.stateHash);assert.deepEqual(decodeRGB(await read(path+'/render.png'),r.width,r.height),run.pixels());states.add(rec.stateHash);images.add(rec.rgbaHash);
 const early=E.create(r).runTo(100);assert.equal(early.receipt().rgbaHash,record.earlyHash);
 if([0,4,5].includes(i))assert.deepEqual(decodeRGB(await read(path+'/tick-100.png'),r.width,r.height),early.pixels());
 }assert.equal(states.size,12);assert.equal(images.size,12);
});
test('detached recipe, pixels, exact pause/resume and chronological commands',()=>{
 const r=originals()[3],run=E.create(r);run.recipe.fields[0].strength=0;const pix=run.pixels();pix[0]=0;
 run.runTo(120);const before=run.pixels();run.runTo(133);assert.deepEqual(run.pixels(),before);run.runTo(240);assert.deepEqual(run.receipt(),E.create(r).runTo(240).receipt());
 const shuffled={...r,commands:[...r.commands].reverse()};assert.equal(E.recipeHash(r),E.recipeHash(shuffled));assert.throws(()=>run.runTo(100));
});
test('mutation descendants, adverse retention, and two-parent recombination',async()=>{
 const atlas=await json('mutation-atlas.json'),r=originals()[5],h=E.recipeHash(r),rgba=new Set();assert.equal(atlas.parent,h);
 for(let i=0;i<atlas.children.length;i++){const expected=atlas.children[i],child=E.mutate(r,atlas.seed,i);assert.deepEqual(child,expected.recipe);assert.equal(child.lineage.parent,h);assert.deepEqual(E.create(child).runTo(child.ticks).receipt(),expected.receipt);rgba.add(expected.receipt.rgbaHash);}
 assert.equal(rgba.size,8);assert.equal(E.recipeHash(r),h);
 const child=E.recombine(originals()[0],originals()[1],12345);assert.deepEqual(child,atlas.cross.recipe);assert.deepEqual(E.create(child).runTo(child.ticks).receipt(),atlas.cross.receipt);
});
test('invalid schemas, capacities, unknown keys, target references and masks refuse; legacy unchanged',()=>{
 const r=originals()[0];for(const bad of [{...r,version:'fw-recipe-v1'},{...r,ticks:720,capacity:3072},{...r,width:768,height:768},{...r,fields:[{...r.fields[0],mask:[0,0,0,1]}]},{...r,commands:[r.commands[0],r.commands[0]]},{...r,commands:[{...r.commands[0],target:999}]},{...r,extra:true},{...r,seed:-1}])assert.throws(()=>E.normalize(bad));assert.throws(()=>E.parse('x'.repeat(E.limits.recipeBytes+1)));assert.throws(()=>normalizeRecipe(r));
});
test('experimental branching, erasure, and capacity saturation are witnessed',()=>{
 const erase=E.create(originals()[4]).runTo(240).receipt(),branch=E.create(originals()[5]).runTo(240).receipt();assert(erase.erased>0);assert(branch.branches>0);assert(branch.rejected>0);assert(branch.active<=2048);assert(branch.steps<=E.limits.work);
});
test('compressed RGB packaging independently roundtrips arbitrary colors',()=>{
 const pixels=new Uint8Array(64*64*4);for(let i=0;i<pixels.length;i+=4){pixels[i]=(i*11)&255;pixels[i+1]=(i>>2)&255;pixels[i+2]=(i>>5)&255;pixels[i+3]=255;}assert.deepEqual(decodeRGB(Buffer.from(pngRGB(64,64,pixels)),64,64),pixels);
});
test('portable evaluator embeds exact script/style hashes, no remote dependency or legacy navigation',async()=>{
 const h=await readFile(new URL('../composition-evaluator.html',import.meta.url),'utf8');const script=h.match(/<script type="module">([\s\S]*?)<\/script>/)[1],style=h.match(/<style>([\s\S]*?)<\/style>/)[1];for(const x of [script,style])assert(h.includes('sha256-'+createHash('sha256').update(x).digest('base64')));assert(!h.includes('unsafe-inline'));assert(!h.includes('src="./'));assert(!h.includes('href="./'));assert(h.includes('fw-composition-experimental-v1'));
});

test('bounded ramp compilation preserves parent and expands to exact replayable events',()=>{
 const parent=originals()[0],hash=E.recipeHash(parent),spec={type:'field-strength',target:0,start:10,end:30,stride:6,value:-230};
 const r=E.compileRamp(parent,spec),manual=E.normalize({...parent,commands:[...parent.commands,...[10,16,22,28,30].map((tick,i)=>({id:3+i,tick,type:spec.type,target:0,value:370+Math.trunc(-600*(tick-10)/20)}))],lineage:r.lineage});
 assert.equal(E.recipeHash(parent),hash);assert.equal(r.lineage.parent,hash);assert.deepEqual(r,manual);
 assert.deepEqual(E.create(r).runTo(240).receipt(),E.create(manual).runTo(240).receipt());
 assert.notEqual(E.create(r).runTo(240).receipt().rgbaHash,E.create(parent).runTo(240).receipt().rgbaHash);
 for(const invalid of [{...spec,start:80,end:110},{...spec,type:'freeze'},{...spec,stride:0},{...spec,value:999},{...spec,end:240}])assert.throws(()=>E.compileRamp(parent,invalid));
});
test('maximum-duration experimental replay with ramp, interruption and recovery remains bounded',()=>{
 const p=originals()[4];const long=E.normalize({...p,ticks:720,capacity:1024,fields:p.fields.map(f=>({...f,end:720})),emitters:p.emitters.map(e=>({...e,end:720})),commands:[...p.commands,{id:11,tick:350,type:'freeze',target:0,value:1},{id:12,tick:375,type:'freeze',target:0,value:0}]});
 const r=E.compileRamp(long,{type:'field-strength',target:1,start:400,end:640,stride:10,value:420});
 const run=E.create(r).runTo(350),frozen=run.pixels();run.runTo(375);assert.deepEqual(run.pixels(),frozen);
 run.runTo(720);const receipt=run.receipt();assert.equal(receipt.tick,720);assert(receipt.steps<=E.limits.work);assert(receipt.active<=r.capacity);assert(receipt.births<=E.limits.births);assert.notDeepEqual(run.pixels(),frozen);assert.deepEqual(receipt,E.create(r).runTo(720).receipt());
});

test('enlarged orchard studies reproduce authored ancestry, ramp lineage, exact pixels and intermediate frames',async()=>{
 const root='orchard-crossed-currents/',manifest=await json(root+'manifest.json');assert.equal(manifest.originalParent,E.recipeHash(originals()[5]));assert.equal(manifest.records.length,3);
 for(const record of manifest.records){const dir=root+record.path+'/',base=await json(dir+'base.recipe.json'),bridge=await json(dir+'bridge.recipe.json'),r=await json(dir+'recipe.json');assert.equal(base.lineage.parent,manifest.originalParent);assert.deepEqual(E.compileRamp(base,manifest.specA),bridge);assert.deepEqual(E.compileRamp(bridge,manifest.specB),r);assert.equal(E.recipeHash(base),record.baseHash);assert.equal(E.recipeHash(bridge),record.bridgeHash);
 const run=E.create(r);
 for(const frame of record.frames){run.runTo(frame.tick);const rec=run.receipt();assert.equal(rec.rgbaHash,frame.rgbaHash);assert.equal(rec.stateHash,frame.stateHash);assert.deepEqual(decodeRGB(await read(dir+frame.name),r.width,r.height),run.pixels());}
 run.runTo(r.ticks);const rec=run.receipt();assert.deepEqual(rec,await json(dir+'receipt.json'));assert.equal(rec.rgbaHash,record.rgbaHash);assert.deepEqual(decodeRGB(await read(dir+'render.png'),r.width,r.height),run.pixels());assert.equal(rec.recipeHash,record.recipeHash);assert.equal(rec.stateHash,record.stateHash);}
});

test('exact optimized FNV-1a agrees with independent bigint oracle',()=>{
 const reference=bytes=>{let h=0xcbf29ce484222325n;for(const b of bytes)h=BigInt.asUintN(64,(h^BigInt(b))*0x100000001b3n);return h.toString(16).padStart(16,'0');};
 for(const n of [0,1,2,255,256,65536,262144]){const a=Uint8Array.from({length:n},(_,i)=>(i*197+i*i*17)&255);assert.equal(E.hash(a),reference(a));}
});
test('versioned ellipse and RGB automation preserve v1, change pixels, and replay exactly',()=>{
 const p=originals()[0],originalHash=E.recipeHash(p),base=E.upgrade(p);assert.equal(base.version,E.VERSION2);assert.equal(base.lineage.parent,originalHash);assert.equal(E.recipeHash(p),originalHash);
 const ellipse=E.normalize({...base,fields:base.fields.map((f,i)=>({...f,maskShape:i===1?'ellipse':'rect',mask:i===1?[60,25,260,220]:f.mask}))});
 assert.notEqual(E.create(ellipse).runTo(240).receipt().rgbaHash,E.create(base).runTo(240).receipt().rgbaHash);
 const ramp=E.compileRamp(ellipse,{type:'palette-r',target:0,start:10,end:70,stride:1,value:230});
 assert.equal(ramp.commands.filter(c=>c.type==='palette-r').length,61);assert.equal(ramp.commands.find(c=>c.tick===70&&c.type==='palette-r').value,230);
 const r=E.compileRamp(ramp,{type:'palette-b',target:1,start:90,end:140,stride:2,value:205});
 const rec=E.create(r).runTo(240).receipt();assert.equal(rec.version,E.VERSION2);assert.equal(rec.rgbaHash,'b8e45cd1f3376ff1');assert.equal(rec.stateHash,'eb2590d8cacfb181');assert.deepEqual(rec,E.create(E.parse(JSON.stringify(r))).runTo(240).receipt());assert.notEqual(rec.rgbaHash,E.create(ellipse).runTo(240).receipt().rgbaHash);
 assert.throws(()=>E.normalize({...p,fields:ellipse.fields}));assert.throws(()=>E.compileRamp(p,{type:'palette-r',target:0,start:10,end:70,stride:1,value:230}));assert.throws(()=>E.recombine(p,r,7));
});

test('two exploratory families retain all twelve exact outputs, operation identities and visual descriptors',async()=>{
 for(const name of ['palimpsest-family','apertures-family']){const root='exploration/'+name+'/',m=await json(root+'manifest.json'),p=originals()[m.parentIndex];assert.equal(E.recipeHash(p),m.parentHash);assert.equal(m.rows.length,6);assert.equal(m.rows.filter(r=>r.selected).length,1);assert.equal(m.rows.filter(r=>r.adverse).length,1);const identities=new Set(),operations=new Set();
 for(const row of m.rows){const r=E.explore(p,m.seed,row.index),archived=await json(root+row.path+'.recipe.json');assert.deepEqual(r,archived);assert.equal(r.lineage.parent,m.parentHash);assert.equal(r.lineage.operations[1],row.operation);const run=E.create(r).runTo(r.ticks),rec=run.receipt();assert.deepEqual(rec,await json(root+row.path+'.receipt.json'));assert.equal(rec.recipeHash,row.recipeHash);assert.equal(rec.rgbaHash,row.rgbaHash);assert.equal(rec.stateHash,row.stateHash);assert.deepEqual(rec.descriptors,row.descriptors);assert.deepEqual(decodeRGB(await read(root+row.path+'.png'),r.width,r.height),run.pixels());identities.add(rec.rgbaHash);operations.add(row.operation);}assert.equal(identities.size,6);assert.equal(operations.size,6);}
});
test('thirteenth original v2 artwork preserves every authored ramp and native temporal image',async()=>{
 const dir='13-register-of-passing-light/',m=await json(dir+'manifest.json');let r=await json(dir+'base.recipe.json');assert.equal(r.version,E.VERSION2);assert.equal(E.recipeHash(r),m.baseHash);
 for(const row of m.rampChain){assert.equal(E.recipeHash(r),row.parent);r=E.compileRamp(r,row.spec);assert.equal(E.recipeHash(r),row.hash);assert.deepEqual(r,await json(dir+row.name));}
 const run=E.create(r);for(const frame of m.frames){run.runTo(frame.tick);const rec=run.receipt();assert.equal(rec.rgbaHash,frame.rgbaHash);assert.equal(rec.stateHash,frame.stateHash);assert.deepEqual(decodeRGB(await read(dir+frame.name),r.width,r.height),run.pixels());}const final=run.receipt();assert.deepEqual(final,await json(dir+'receipt.json'));assert.deepEqual(final,E.create(r).runTo(r.ticks).receipt());
 const rect=E.create({...r,fields:r.fields.map(f=>({...f,maskShape:'rect'}))}).runTo(r.ticks).receipt(),fixed=E.create({...r,commands:r.commands.filter(c=>!['palette-r','palette-g','palette-b'].includes(c.type))}).runTo(r.ticks).receipt();
 assert.equal(rect.rgbaHash,m.ablations.rect);assert.equal(fixed.rgbaHash,m.ablations.fixedPalette);assert.notEqual(final.rgbaHash,rect.rgbaHash);assert.notEqual(final.rgbaHash,fixed.rgbaHash);
});

test('integer recipe normalization canonicalizes signed zero before JSON persistence',()=>{
 const base=originals()[4],p=E.normalize({...base,emitters:base.emitters.map(e=>({...e,vx:-0,vy:-0,dx:-0,dy:-0}))});
 assert(p.emitters.every(e=>[e.vx,e.vy,e.dx,e.dy].every(v=>Object.is(v,0))));assert.deepEqual(p,E.parse(JSON.stringify(p)));
 for(const index of [4,10]){const parent=originals()[index],r=E.explore(parent,index===4?0x874a6f31:0x79a31cce,1);assert.deepEqual(r,E.parse(JSON.stringify(r)));assert.deepEqual(E.create(r).runTo(r.ticks).receipt(),E.create(E.parse(JSON.stringify(r))).runTo(r.ticks).receipt());}
});

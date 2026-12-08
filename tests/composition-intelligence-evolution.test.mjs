import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/experimental/composition-intelligence/engine.js';
import * as V from '../src/experimental/composition-intelligence/evolution.js';
import {originals,portfolioMetadata,authoredDevelopments} from '../src/experimental/composition-intelligence/originals.js';
import {pngRGBA,decodeRGBA} from '../scripts/composition-intelligence-png.mjs';
const clone=v=>JSON.parse(JSON.stringify(v));
function source(){const r=E.defaultRecipe({width:160,height:128,ticks:48,capacity:96,segmentCapacity:50000});for(const e of r.emitters){e.rate=1;e.end=Math.min(e.end,25);}for(const m of r.materials)m.branch=0;return E.normalize(r);}
const candidate=(recipe,tick=recipe.ticks,spec={})=>{const run=E.create(recipe).runTo(tick);return{recipe,receipt:run.receipt(),descriptor:V.describe(recipe,run,spec)};};
test('twenty-four authored systems span six families and retain a complete temporal refinement chain',()=>{
 const works=originals();assert.equal(works.length,24);assert.equal(new Set(works.map(E.recipeHash)).size,24);
 assert.deepEqual([...new Set(portfolioMetadata.map(m=>m.family))],['architectural','botanical','geological','mechanical','fluidic','abstract']);
 for(const family of new Set(portfolioMetadata.map(m=>m.family)))assert.equal(portfolioMetadata.filter(m=>m.family===family).length,4);
 for(const r of works){assert.deepEqual(E.parse(JSON.stringify(r)),r);assert.equal(r.width,640);assert.equal(r.height,480);}
 const d=authoredDevelopments();assert.equal(d.bridges.length,5);for(let i=1;i<d.bridges.length;i++)assert.deepEqual(d.bridges[i].lineage.parents,[E.recipeHash(d.bridges[i-1])]);
});
test('seeded composition development is deterministic, detached and preserves simulation seed',()=>{
 const p=source(),before=clone(p);for(let i=0;i<V.MUTATION_MODES.length;i++){
  const opts={seed:0x3b1141,index:i,mode:V.MUTATION_MODES[i]},child=V.mutate(p,opts);
  assert.deepEqual(child,V.mutate(p,opts));assert.deepEqual(p,before);assert.equal(child.seed,p.seed);assert.deepEqual(child.lineage.parents,[E.recipeHash(p)]);assert.ok(child.lineage.operations.length);assert.notEqual(E.recipeHash(child),E.recipeHash(p));
 }
});
test('regional edits insert supported local influences and clone materials without rewriting outside source blocks',()=>{
 const p=source();p.emitters[1].material=0;const region=[0,0,80,128];
 const flow=V.mutate(p,{seed:707,index:1,mode:'flow',constraints:{region}});
 assert.deepEqual(flow.fields.slice(0,p.fields.length),p.fields);assert.equal(flow.fields.length,p.fields.length+1);assert.deepEqual(flow.fields.at(-1).mask,region);assert.ok(flow.fields.at(-1).parent>=0);assert.deepEqual(flow.emitters[1],p.emitters[1]);
 const ecology=V.mutate(p,{seed:708,index:2,mode:'ecology',constraints:{region}});
 assert.deepEqual(ecology.materials.slice(0,p.materials.length),p.materials);assert.equal(ecology.materials.length,p.materials.length+1);assert.equal(ecology.emitters[0].material,p.materials.length);assert.deepEqual(ecology.emitters[1],p.emitters[1]);
});
test('zero ranges and all locked targets refuse instead of manufacturing no-op descendants',()=>{
 const p=source(),zero={position:0,strength:0,speed:0,life:0,phase:0,color:0};
 for(const mode of V.MUTATION_MODES)assert.throws(()=>V.mutate(p,{seed:9,index:1,mode,constraints:{ranges:zero}}),/no effective mutation/);
 for(const mode of ['flow','structure','regional'])assert.throws(()=>V.mutate(p,{seed:9,index:1,mode,constraints:{region:[0,0,80,128],ranges:zero}}),/no effective mutation/);
 assert.throws(()=>V.mutate(p,{seed:9,mode:'flow',constraints:{lockedFields:p.fields.map((_,i)=>i),lockedEmitters:p.emitters.map((_,i)=>i)}}),/no effective mutation/);
});
test('scoped chromatic changes refuse shared palette modulo consumers and refinement names its alternative',()=>{
 const p=source();p.materials[1].mode='dust';const constraints={region:[0,0,80,128]};
 assert.throws(()=>V.mutate(p,{seed:1,mode:'palette',constraints}),/shared dust\/fracture or palette-shift/);
 const siblings=V.refine(p,{seed:0x31841,count:6,constraints});assert.equal(siblings.length,6);assert.equal(siblings[4].lineage.method,'composition-regional-v1');assert.ok(siblings[4].lineage.operations.some(s=>s.includes('Palette slot held')));
});
test('multi-parent recombination binds all identities and remaps donor field ancestry',()=>{
 const a=source(),b=V.mutate(a,{seed:17,mode:'flow'}),c=V.mutate(a,{seed:19,mode:'structure'}),before=[clone(a),clone(b),clone(c)];
 const r=V.recombine([a,b,c],{seed:0x4148,constraints:{region:[10,10,150,118]}});
 assert.deepEqual(r.lineage.parents,[a,b,c].map(E.recipeHash));assert.equal(r.lineage.method,'composition-multi-parent-v1');assert.deepEqual([a,b,c],before);assert.ok(r.fields.length>a.fields.length);
 for(let i=0;i<r.fields.length;i++)assert.ok(r.fields[i].parent<i);
 assert.deepEqual(r,V.recombine([a,b,c],{seed:0x4148,constraints:{region:[10,10,150,118]}}));
 assert.throws(()=>V.recombine([a,a],{seed:1}),/distinct/);assert.throws(()=>V.recombine([a,{...b,width:192}],{seed:1}),/matched/);
});
test('descriptors bind exact pixels and zones while preserving all runner state',()=>{
 const r=source(),run=E.create(r).runTo(30),before=run.receipt(),constraints=V.normalizeConstraints(r,{zones:[{name:'left source',rect:[0,0,80,128],occupancy:[0,1000]}]});
 const d=V.describe(r,run,constraints);assert.equal(d.signature.length,76);assert.equal(d.recipeHash,E.recipeHash(r));assert.equal(d.rgbaHash,before.rgbaHash);assert.deepEqual(run.receipt(),before);assert.equal(d.regions.length,1);assert.ok([999,1000].includes(d.occupancy+d.negativeSpace));
 assert.equal(V.evaluateConstraints(d,constraints).pass,true);assert.equal(V.evaluateConstraints(d,{...constraints,negativeSpace:[0,0]}).pass,false);assert.throws(()=>V.describe({...r,seed:11},run),/differs/);
});
test('diversity provides deterministic coverage and retains rejected, duplicate and preferred candidates',()=>{
 const r=source(),recipes=V.refine(r,{seed:0x31841,count:6}),candidates=recipes.map(q=>candidate(q)),chosen=V.selectDiverse(candidates,3);
 assert.equal(chosen.selected.length,3);assert.equal(chosen.rejected.length,3);assert.match(chosen.report.interpretation,/no artistic-quality ranking/);
 assert.deepEqual(chosen.selected.map(c=>c.descriptor.recipeHash),V.selectDiverse([...candidates].reverse(),3).selected.map(c=>c.descriptor.recipeHash));
 assert.equal(V.selectDiverse(candidates,2,{preferredHashes:[candidates[5].descriptor.recipeHash]}).selected[0].descriptor.recipeHash,candidates[5].descriptor.recipeHash);
 assert.ok(V.selectDiverse([...candidates,candidates[0]],3).rejected.some(c=>c.reason.includes('duplicate')));
 const failed=V.selectDiverse(candidates,3,{constraints:{negativeSpace:[0,0]}});assert.equal(failed.selected.length,0);assert.equal(failed.report.constraintFailures,6);
});
test('comparison refuses mixed time, framing, receipts and nonfinite descriptor signatures',()=>{
 const r=source(),a=candidate(r),b=candidate(V.mutate(r,{seed:8,mode:'flow'}));
 for(const invalid of [()=>{const x=clone(b);x.descriptor.tick--;return x;},()=>{const x=clone(b);x.descriptor.signature[0]=NaN;return x;},()=>{const x=clone(b);x.receipt.rgbaHash='0000000000000000';return x;}])assert.throws(()=>V.selectDiverse([a,invalid()],2));
 assert.throws(()=>V.selectDiverse([a,candidate(E.normalize({...r,width:176}))],2),/matched/);
});
test('mutated child replays exactly after seeking and JSON reopening',()=>{
 const r=V.mutate(source(),{seed:0xb3149,index:2,mode:'ecology'}),run=E.create(r).runTo(r.ticks),expected=run.receipt();run.seek(7).runTo(r.ticks);assert.deepEqual(run.receipt(),expected);assert.deepEqual(E.create(E.parse(JSON.stringify(r))).runTo(r.ticks).receipt(),expected);
});
test('invalid constraints and exhausted inherited field capacity refuse explicitly',()=>{
 const r=source();for(const bad of [{region:[2,3,1,9]},{ranges:{position:Infinity}},{lockedFields:[0,0]},{zones:[{name:'x',rect:[0,0,20,20],occupancy:[900,100]}]},{secret:1}])assert.throws(()=>V.normalizeConstraints(r,bad));
 const full=E.normalize({...r,fields:Array.from({length:32},()=>clone(r.fields[0]))});assert.throws(()=>V.mutate(full,{seed:5,mode:'flow',constraints:{region:[0,0,80,128]}}),/free field slot/);assert.throws(()=>V.recombine([full,r],{seed:1}),/field capacity/);
});
test('archival PNG independently decodes source RGBA and rejects bad CRCs',()=>{
 const r=source(),run=E.create(r).runTo(24),pixels=run.pixels(),png=pngRGBA(r.width,r.height,pixels),decoded=decodeRGBA(png);assert.deepEqual(decoded.pixels,pixels);assert.equal(E.hash(decoded.pixels),run.receipt().rgbaHash);const corrupt=Buffer.from(png);corrupt[50]^=128;assert.throws(()=>decodeRGBA(corrupt),/CRC/);
});

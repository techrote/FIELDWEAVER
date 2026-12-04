import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {execFileSync} from 'node:child_process';
import * as E from '../src/experimental/composition/engine.js';
import {originals} from '../src/experimental/composition/originals.js';
import {pngRGB} from './experimental-png.mjs';
const baseline='29d286f5a6b35a2e418c6e4661f132ef2e0510b9';
const oldSource=execFileSync('git',['show',baseline+':src/experimental/composition/engine.js']);
const old=await import('data:text/javascript;base64,'+oldSource.toString('base64'));
const rows=[];
for(const index of [0,1,4,5,10]){
 const r=originals()[index],expected=old.create(r).runTo(r.ticks).receipt();
 assert.deepEqual(E.create(r).runTo(r.ticks).receipt(),expected);
 for(let repeat=0;repeat<3;repeat++)for(const [kind,engine] of (repeat%2?[['candidate',E],['baseline',old]]:[['baseline',old],['candidate',E]])){
  const a=performance.now(),run=engine.create(r).runTo(r.ticks),b=performance.now(),rec=run.receipt(),c=performance.now(),pixels=run.pixels(),d=performance.now(),png=pngRGB(r.width,r.height,pixels),e=performance.now();
  assert.deepEqual(rec,expected);rows.push({title:r.title,kind,repeat,simulationMs:b-a,receiptMs:c-b,pixelCopyMs:d-c,pngMs:e-d,pngBytes:png.length,steps:rec.steps,marks:rec.marks,recipeHash:rec.recipeHash,stateHash:rec.stateHash,rgbaHash:rec.rgbaHash});
 }
}
console.log(JSON.stringify({classification:'Exact matched-work v1 experimental CPU profiling; no browser/GPU performance claim',baseline,source:execFileSync('git',['rev-parse','HEAD']).toString().trim(),rows},null,2));

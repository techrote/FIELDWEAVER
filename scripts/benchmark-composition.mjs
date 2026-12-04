import {performance} from 'node:perf_hooks';
import * as E from '../src/experimental/composition/engine.js';
import {originals} from '../src/experimental/composition/originals.js';
const original=originals()[0], rows=[];
for(const capacity of [512,1024,2048,3072]){const r=E.normalize({...original,capacity});for(let repeat=0;repeat<3;repeat++){const start=performance.now(),run=E.create(r).runTo(r.ticks),replayMs=performance.now()-start,exportStart=performance.now(),receipt=run.receipt();rows.push({capacity,repeat,replayMs,receiptMs:performance.now()-exportStart,steps:receipt.steps,marks:receipt.marks,rejected:receipt.rejected,rgba:receipt.rgbaHash});}}
for(const c of [512,1024,2048,3072]){const r=rows.filter(x=>x.capacity===c);if(new Set(r.map(x=>x.rgba)).size!==1)throw Error('Nondeterministic benchmark');}


// Upper-size and duration witnesses use distinct recipes; never claim equivalent-work speedup.
const extended=[];
for(const [width,height,ticks,capacity] of [[512,512,240,2048],[768,340,360,3072],[320,240,720,1024]]){
 const base=originals()[4],sx=width/base.width,sy=height/base.height;
 const r=E.normalize({...base,width,height,ticks,capacity,fields:base.fields.map(f=>({...f,x:Math.min(width-1,Math.round(f.x*sx)),y:Math.min(height-1,Math.round(f.y*sy)),mask:f.mask.map((n,i)=>Math.round(n*(i%2?sy:sx))),end:ticks})),emitters:base.emitters.map(e=>({...e,x:Math.min(width-1,Math.round(e.x*sx)),y:Math.min(height-1,Math.round(e.y*sy)),end:ticks}))});
 for(let repeat=0;repeat<3;repeat++){const start=performance.now(),run=E.create(r).runTo(ticks),replayMs=performance.now()-start,exportStart=performance.now(),rec=run.receipt();extended.push({width,height,ticks,capacity,repeat,replayMs,receiptMs:performance.now()-exportStart,steps:rec.steps,marks:rec.marks,rejected:rec.rejected,rgba:rec.rgbaHash});}
}
for(let i=0;i<extended.length;i+=3)if(new Set(extended.slice(i,i+3).map(x=>x.rgba)).size!==1)throw Error('Nondeterministic scale witness');

console.log(JSON.stringify({classification:'Experimental CPU; scale changes alter work and images; no GPU equivalence claim',rows,extended},null,2));

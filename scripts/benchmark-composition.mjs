import {performance} from 'node:perf_hooks';
import * as E from '../src/experimental/composition/engine.js';
import {originals} from '../src/experimental/composition/originals.js';
const original=originals()[0], rows=[];
for(const capacity of [512,1024,2048,3072]){const r=E.normalize({...original,capacity});for(let repeat=0;repeat<3;repeat++){const start=performance.now(),run=E.create(r).runTo(r.ticks),replayMs=performance.now()-start,exportStart=performance.now(),receipt=run.receipt();rows.push({capacity,repeat,replayMs,receiptMs:performance.now()-exportStart,steps:receipt.steps,marks:receipt.marks,rejected:receipt.rejected,rgba:receipt.rgbaHash});}}
for(const c of [512,1024,2048,3072]){const r=rows.filter(x=>x.capacity===c);if(new Set(r.map(x=>x.rgba)).size!==1)throw Error('Nondeterministic benchmark');}
console.log(JSON.stringify({classification:'Experimental CPU, capacity changes alter results; not a legacy/GPU equivalence benchmark',rows},null,2));

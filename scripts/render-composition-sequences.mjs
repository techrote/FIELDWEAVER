import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import * as E from '../src/experimental/composition/engine.js';
import {originals} from '../src/experimental/composition/originals.js';
import {pngRGB} from './experimental-png.mjs';
const out=resolve(process.argv[2]??'composition-sequences');await mkdir(out,{recursive:true});const manifest=[];
for(const index of [0,4,5,10]){const r=originals()[index],run=E.create(r),slug=r.title.toLowerCase().replace(/[^a-z0-9]+/g,'-'),dir=resolve(out,slug);await mkdir(dir,{recursive:true});for(const tick of [0,40,80,120,160,200,240]){run.runTo(tick);const rec=run.receipt(),name='tick-'+String(tick).padStart(3,'0')+'.png';await writeFile(resolve(dir,name),pngRGB(r.width,r.height,run.pixels()));manifest.push({title:r.title,path:slug+'/'+name,tick,recipeHash:rec.recipeHash,rgbaHash:rec.rgbaHash,stateHash:rec.stateHash});}}
await writeFile(resolve(out,'manifest.json'),JSON.stringify({classification:'experimental temporal CPU sequence',frames:manifest},null,2));

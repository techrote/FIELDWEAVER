import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import * as E from '../src/experimental/composition-intelligence/engine.js';
import * as V from '../src/experimental/composition-intelligence/evolution.js';
import {originals,portfolioMetadata,authoredDevelopments,developmentalStudies} from '../src/experimental/composition-intelligence/originals.js';
import {renderJournal} from '../src/experimental/composition-intelligence/render.js';
import {pngRGBA,decodeRGBA} from './composition-intelligence-png.mjs';
import {buildContactSheets} from './contact-composition-intelligence.mjs';
import {buildReview} from './review-composition-intelligence.mjs';
const out=resolve(process.argv[2]??'gallery/experimental/composition-003');
const quick=process.argv.includes('--quick');
const selectedOnly=process.argv.find(v=>v.startsWith('--only='));
const only=selectedOnly?new Set(selectedOnly.slice(7).split(',').map(Number)):null;
const selected=[0,4,8,12,13,16,18,21];
const canonicalJSON=value=>JSON.stringify(value,null,2)+'\n';
await mkdir(out,{recursive:true});
const manifest={partial:Boolean(only),version:'fw-composition-portfolio-v1',classification:'Experimental / Draft / HOLD — artist-authored v3 systems, no canonical production admission',sourceEngine:E.VERSION,works:[],developments:[],evolution:[],ablations:[]};
const timings=[];
const saveJSON=(path,value)=>writeFile(path,canonicalJSON(value));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
async function image(path,width,height,pixels){const encoded=pngRGBA(width,height,pixels),decoded=decodeRGBA(encoded);if(!Buffer.from(decoded.pixels).equals(Buffer.from(pixels)))throw Error('Independent PNG pixel roundtrip failed');await writeFile(path,encoded);return{width,height,pngBytes:encoded.length,sha256:sha(encoded),rgbaHash:E.hash(pixels)};}
async function render(recipe,directory,{stages=false,large=false,constraints={}}={}){
  await mkdir(directory,{recursive:true});
  const task=join(directory,'render-task.json');await saveJSON(task,{recipe,directory,stages,large,constraints,resume:process.argv.includes('--resume')});
  const child=spawnSync(process.execPath,['--max-old-space-size=512',fileURLToPath(new URL('./composition-intelligence-render-worker.mjs',import.meta.url)),task],{encoding:'utf8',maxBuffer:4*1024*1024});
  if(child.status!==0)throw Error(`Isolated artwork render failed (${child.status??child.signal}): ${child.stderr||child.stdout}. Completed work remains recoverable with --resume.`);
  const result=JSON.parse(await readFile(join(directory,'work.json'),'utf8'));timings.push({title:recipe.title,...result.timing});return result;
}

const works=originals();
for(let i=0;i<works.length;i++){
  if(only&&!only.has(i+1))continue;
  const meta=portfolioMetadata[i];const result=await render(works[i],join(out,meta.id),{stages:!quick&&selected.includes(i),large:!quick&&selected.includes(i)});
  manifest.works.push({...meta,recipeHash:result.recipeHash,frames:result.frames,full:result.full,descriptor:result.descriptor,receipt:result.receipt});
  console.log(`${i+1}/24 ${meta.title}: ${result.receipt.rgbaHash} occupied ${result.descriptor.occupancy}/1000`);
  globalThis.gc?.();
}
if(!quick&&!only){
  for(const study of developmentalStudies()){const path=`development-studies/${portfolioMetadata[study.index].id}`,result=await render(study.recipe,join(out,path));manifest.developments.push({title:study.recipe.title+' — retained pre-refinement study',path,recipeHash:result.recipeHash,currentRecipeHash:study.currentRecipeHash,reason:study.reason,frames:result.frames,descriptor:result.descriptor});}

  const development=authoredDevelopments(),dir=join(out,'development-afterimage');await mkdir(dir,{recursive:true});
  for(let i=0;i<development.bridges.length;i++)await saveJSON(join(dir,`bridge-${i}.recipe.json`),development.bridges[i]);
  const result=await render(development.final,dir,{stages:true,large:false}),bridges=[];
  for(let i=0;i<development.bridges.length;i++){const path=i===0?portfolioMetadata[23].id:i===development.bridges.length-1?'development-afterimage':`development-afterimage/bridge-${i}`,bridge=i===0?manifest.works[23]:i===development.bridges.length-1?result:await render(development.bridges[i],join(out,path));bridges.push({path,recipeHash:bridge.recipeHash,rgbaHash:bridge.receipt.rgbaHash});}
  manifest.developments.push({title:'Afterimage — authored chromatic and environmental refinement',path:'development-afterimage',identityChain:development.identityChain,bridges,recipeHash:result.recipeHash,frames:result.frames,descriptor:result.descriptor});
  for(const index of [2,5,16]){
    const parent=works[index],meta=portfolioMetadata[index],familyDir=join(out,'evolution',meta.id);await mkdir(familyDir,{recursive:true});
    const constraints=V.normalizeConstraints(parent,{negativeSpace:[200,980],edgeOccupancy:[0,800],zones:[{name:'central interval',rect:[250,170,390,310],occupancy:[0,900]}]});
    const children=V.refine(parent,{seed:0x18ce319a+index,count:6,constraints}),candidates=[];
    for(let n=0;n<children.length;n++){const child=children[n],result=await render(child,join(familyDir,`sibling-${n+1}`),{constraints});candidates.push({recipe:child,descriptor:result.descriptor,receipt:result.receipt});}
    const chosen=V.selectDiverse(candidates,4,{constraints});
    await saveJSON(join(familyDir,'constraints.json'),constraints);
    const entry={title:parent.title,parent:E.recipeHash(parent),path:`evolution/${meta.id}`,seed:0x18ce319a+index,constraints,selection:chosen.report,selected:chosen.selected.map(c=>E.recipeHash(c.recipe)),siblings:candidates.map((c,i)=>({path:`sibling-${i+1}`,recipeHash:E.recipeHash(c.recipe),lineage:c.recipe.lineage,rgbaHash:c.receipt.rgbaHash,descriptor:c.descriptor,constraintResult:V.evaluateConstraints(c.descriptor,constraints)})),retained:chosen.rejected.map(c=>({recipeHash:E.recipeHash(c.candidate.recipe),reason:c.reason,violations:c.violations??[]}))};
    await saveJSON(join(familyDir,'manifest.json'),entry);manifest.evolution.push(entry);
  }
  const recombined=V.recombine([works[16],works[11],works[19]],{seed:0x3b601b27,constraints:{region:[170,100,540,400],lockedMaterials:[0]}});
  const crossed=await render(recombined,join(out,'three-parent-confluence'),{stages:true,large:false});manifest.developments.push({title:'Three-parent confluence',path:'three-parent-confluence',recipeHash:crossed.recipeHash,lineage:recombined.lineage,frames:crossed.frames,descriptor:crossed.descriptor});
  // Mechanism ablations retain their actual images for honest artistic comparison.
  for(const index of [4,8,17,22]){
    const parent=works[index],muted=E.normalize(parent);for(const m of muted.materials){m.trail=0;m.nutrient=0;m.crowd=0;m.foreign=0;m.reconnect=0;}for(const f of muted.fields)if(['trail','resource','population','ridge'].includes(f.type))f.strength=0;
    muted.lineage={parents:[E.recipeHash(parent)],seed:parent.seed,method:'environment-response-ablation',operations:['Set material environmental steering/reconnection and environmental field strength to zero; retain identical sources, root seed, lifetime and capacity']};
    const normalized=E.normalize(muted),path=`ablations/${portfolioMetadata[index].id}`,result=await render(normalized,join(out,path));manifest.ablations.push({path,parent:E.recipeHash(parent),recipeHash:result.recipeHash,rgbaHash:result.receipt.rgbaHash,originalRgbaHash:manifest.works[index].receipt.rgbaHash,descriptor:result.descriptor,differentPixels:result.receipt.rgbaHash!==manifest.works[index].receipt.rgbaHash});
  }
}
await saveJSON(join(out,'manifest.json'),manifest);await saveJSON(join(out,'render-costs.json'),{note:'Host observations; timing never enters canonical state or artwork identity',results:timings});
await buildReview(out);
await buildContactSheets(out);
console.log(`Wrote ${out}`);

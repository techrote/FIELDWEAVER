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
const out=resolve(process.argv[2]??'gallery/experimental/composition-003');
const quick=process.argv.includes('--quick');
const selectedOnly=process.argv.find(v=>v.startsWith('--only='));
const only=selectedOnly?new Set(selectedOnly.slice(7).split(',').map(Number)):null;
const selected=[0,4,8,12,16,21];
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
  const result=await render(development.final,dir,{stages:true,large:false});manifest.developments.push({title:'Afterimage — authored chromatic and environmental refinement',path:'development-afterimage',identityChain:development.identityChain,recipeHash:result.recipeHash,frames:result.frames,descriptor:result.descriptor});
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
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cards=manifest.works.map(w=>`<article id="${w.id}"><a href="${w.id}/final.png"><img loading="lazy" src="${w.id}/final.png" width="640" height="480" alt="${esc(w.title)}"></a><h2>${esc(w.title)}</h2><p class="family">${esc(w.family)}</p><p>${esc(w.intent)}</p><p><a href="${w.id}/recipe.json">Editable recipe</a> · <a href="${w.id}/final.receipt.json">Exact receipt</a>${w.full?` · <a href="${w.id}/${w.full.file}">1920×1440 export</a>`:''}</p><details><summary>Intermediate evolution and diagnostics</summary><p>Occupied ${w.descriptor.occupancy}/1000 · negative space ${w.descriptor.negativeSpace}/1000 · edge occupancy ${w.descriptor.edgeOccupancy}/1000. These describe spatial behaviour; they do not rank beauty.</p><div class="stages">${w.frames.filter(f=>f.tick!==360).map(f=>`<a href="${w.id}/${f.file}"><img src="${w.id}/${f.file}" alt="${esc(w.title)} at tick ${f.tick}" width="640" height="480"><span>tick ${f.tick}</span></a>`).join('')}</div></details></article>`).join('\n');
const evolved=manifest.evolution.map(e=>`<section><h2>${esc(e.title)} — six retained siblings</h2><p><a href="${e.path}/manifest.json">Parent identities, edits, constraints, rejected candidates and diversity subset</a>. Automatic selection covers distinct structures, not better art.</p><div class="siblings">${e.siblings.map((s,i)=>`<a href="${e.path}/${s.path}/final.png"><img src="${e.path}/${s.path}/final.png" width="640" height="480" alt="${esc(e.title)} sibling ${i+1}"><span>${i+1} · ${esc(s.lineage.method)}${e.selected.includes(s.recipeHash)?' · diversity subset':''}</span></a>`).join('')}</div></section>`).join('\n');
await writeFile(join(out,'review.html'),`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; base-uri 'none'"><title>FIELDWEAVER — Composition intelligence studies</title><style>body{margin:0;background:#0b1017;color:#ddd6c6;font:16px/1.6 system-ui,sans-serif}header,main,footer{max-width:1500px;margin:auto;padding:36px}h1{font-size:clamp(32px,5vw,68px);line-height:1.05;font-weight:500;max-width:900px}h2{font-size:20px;font-weight:500}.lead{max-width:900px;color:#b6c5c9}a{color:#a9d9d2}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,370px),1fr));gap:32px}article{min-width:0;background:#111922;padding:18px;border:1px solid #263640}img{display:block;width:100%;height:auto}.family{text-transform:uppercase;letter-spacing:.18em;font-size:12px;color:#bfa781}.stages,.siblings{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}.stages span,.siblings span{font-size:12px}section{margin-top:60px}details{font-size:14px}summary{cursor:pointer}:focus-visible{outline:3px solid #e8bd81;outline-offset:4px}footer{color:#93a5aa}</style></head><body><header><p>FIELDWEAVER / EXPERIMENTAL V3 / DRAFT · HOLD</p><h1>Composition intelligence studies</h1><p class="lead">Twenty-four authored systems across architecture, botany, geology, mechanics, fluids and abstract structure. These are actual deterministic CPU renders of interacting fields, populations and persistent environments. Open a native image, inspect developmental stages, or import its editable recipe into the offline instrument. Every earlier FIELDWEAVER artifact remains separate and unchanged.</p><p><a href="manifest.json">Complete identities and lineage</a> · <a href="contact-sheet.png">Contact sheet</a> · <a href="README.md">Artistic review and reproduction</a></p></header><main><div class="grid">${cards}</div>${evolved}</main><footer>Spatial diagnostics assist judgement. No automatic artistic admission, historical recipe migration or Windows hardware qualification is implied.</footer></body></html>`);
await buildContactSheets(out);
console.log(`Wrote ${out}`);

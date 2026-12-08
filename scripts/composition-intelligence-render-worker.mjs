import {mkdir,readFile,writeFile,rename} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import * as E from '../src/experimental/composition-intelligence/engine.js';
import * as V from '../src/experimental/composition-intelligence/evolution.js';
import {renderJournal} from '../src/experimental/composition-intelligence/render.js';
import {pngRGBA,decodeRGBA} from './composition-intelligence-png.mjs';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const json=value=>JSON.stringify(value,null,2)+'\n';
const saveJSON=(path,value)=>writeFile(path,json(value));
export async function renderSourceIdentity(){
 const sources={};for(const path of ['../src/experimental/composition-intelligence/engine.js','../src/experimental/composition-intelligence/render.js','../src/experimental/composition-intelligence/evolution.js','./composition-intelligence-png.mjs','./composition-intelligence-render-worker.mjs'])sources[path]=sha(await readFile(new URL(path,import.meta.url)));return sources;
}
async function archiveImage(path,width,height,pixels){const bytes=pngRGBA(width,height,pixels),decoded=decodeRGBA(bytes);if(decoded.width!==width||decoded.height!==height||!Buffer.from(decoded.pixels).equals(Buffer.from(pixels)))throw Error('Independent PNG decode does not match source pixels');await writeFile(path,bytes);return{width,height,pngBytes:bytes.length,sha256:sha(bytes),rgbaHash:E.hash(pixels)};}
async function cached(directory,recipe,sourceIdentity,configuration){
 try{
  const result=JSON.parse(await readFile(join(directory,'work.json'),'utf8'));
  if(JSON.stringify(result.sourceIdentity)!==JSON.stringify(sourceIdentity)||JSON.stringify(result.configuration)!==JSON.stringify(configuration)||JSON.stringify(result.recipe)!==JSON.stringify(recipe))return null;
  if(result.recipeHash!==E.recipeHash(recipe)||result.receipt.recipeHash!==result.recipeHash)return null;
  for(const frame of [...result.frames,...(result.full?[result.full]:[])]){
   const bytes=await readFile(join(directory,frame.file));if(sha(bytes)!==frame.sha256)return null;const decoded=decodeRGBA(bytes);if(decoded.width!==frame.width||decoded.height!==frame.height||E.hash(decoded.pixels)!==frame.rgbaHash)return null;
  }
  if(result.frames.at(-1).rgbaHash!==result.receipt.rgbaHash||result.frames.at(-1).stateHash!==result.receipt.stateHash)return null;
  return {...result,resumed:true};
 }catch{return null;}
}
export async function renderWork(job){
 const recipe=E.normalize(job.recipe),directory=job.directory,sourceIdentity=await renderSourceIdentity();
 const configuration={stages:Boolean(job.stages),large:Boolean(job.large),constraints:V.normalizeConstraints(recipe,job.constraints??{})};
 await mkdir(directory,{recursive:true});
 if(job.resume){const existing=await cached(directory,recipe,sourceIdentity,configuration);if(existing)return existing;}
 await saveJSON(join(directory,'recipe.json'),recipe);
 const run=E.create(recipe),started=performance.now(),frames=[];let simulationMS=0,renderMS=0,exportMS=0;
 const targets=configuration.stages?[Math.trunc(recipe.ticks/4),Math.trunc(recipe.ticks/2),Math.trunc(recipe.ticks*3/4),recipe.ticks]:[recipe.ticks];
 for(const tick of [...new Set(targets)]){
  let t=performance.now();run.runTo(tick);simulationMS+=performance.now()-t;t=performance.now();const receipt=run.receipt(),pixels=run.pixels();renderMS+=performance.now()-t;
  const file=tick===recipe.ticks?'final.png':`tick-${String(tick).padStart(3,'0')}.png`;const artifact=await archiveImage(join(directory,file),recipe.width,recipe.height,pixels);if(artifact.rgbaHash!==receipt.rgbaHash)throw Error('Archive pixel identity differs from source receipt');await saveJSON(join(directory,file.replace('.png','.receipt.json')),receipt);frames.push({tick,file,...artifact,stateHash:receipt.stateHash,segmentHash:receipt.segmentHash,environmentHash:receipt.environmentHash});
 }
 const receipt=run.receipt(),descriptor=V.describe(recipe,run,configuration.constraints);await saveJSON(join(directory,'descriptor.json'),descriptor);
 let full=null;
 if(configuration.large){const started=performance.now(),view=renderJournal(recipe,run.iterateSegments(),{width:1920,height:1440,tileWidth:320,tileHeight:256});full={file:'full-1920x1440.png',...(await archiveImage(join(directory,'full-1920x1440.png'),view.width,view.height,view.pixels)),raster:view.stats,sourceRecipeHash:receipt.recipeHash,sourceStateHash:receipt.stateHash,sourceSegmentHash:receipt.segmentHash};exportMS=performance.now()-started;await saveJSON(join(directory,'full-1920x1440.provenance.json'),full);}
 const result={recipeHash:receipt.recipeHash,sourceIdentity,configuration,frames,full,descriptor,receipt,recipe,timing:{simulationMS,renderMS,exportMS,totalMS:performance.now()-started,diagnostics:run.diagnostics()},resumed:false};
 await saveJSON(join(directory,'work.json.tmp'),result);await rename(join(directory,'work.json.tmp'),join(directory,'work.json'));return result;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const job=JSON.parse(await readFile(process.argv[2],'utf8'));const result=await renderWork(job);console.log(JSON.stringify({recipeHash:result.recipeHash,rgbaHash:result.receipt.rgbaHash,resumed:result.resumed}));
}

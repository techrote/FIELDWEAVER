import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {verifyCandidate} from './review-gallery.mjs';
import {createCanonicalExport,decodePngRgba} from '../src/export/index.js';
import {parseRecipe,recipeHash} from '../src/recipe/index.js';
import {getBuiltinPreset} from '../src/presets/index.js';
import {mutateRecipe,readMutationLineage} from '../src/mutation/index.js';
const donors=[
 {pr:41,ref:'c6f5ecc0995071c45ae90a00d53ee23dc53b6641',root:'gallery/originals/03-the-interval-engine',stem:'the-interval-engine',recipe:'recipe.json',png:'e9de8bb28e258b0c175f38292ab9517e924f7961',prov:'1599c1bbb78fe73c02f82280a70878e72e1375b4'},
 {pr:57,ref:'23cd907ddf260baf5420b611fe8359d590fcd9dc',root:'gallery/originals/08-registry-of-vacant-rooms',stem:'the-vacant-rooms',recipe:'recipe.json',png:'1eba3a0bd4100f79403c9a4022f250ebea34f5e3',prov:'0429633914ceeff266c8e42b983e43f101c12997'},
 {pr:50,ref:'25e6de1906e3e5a4ee66345b8210028b47185507',root:'gallery/variants/06-unwound-metronome',stem:'selected',recipe:'selected.recipe.json',png:'d2d77692fe0ad38d598c999e4580bf0290287a4e',prov:'85931e36ad2930f963801c44728afd523679d4c2'}
];
const git=(args)=>execFileSync('git',args,{maxBuffer:16*1024*1024});
const read=(d,path)=>git(['show',d.ref+':'+d.root+'/'+path]);
const blob=bytes=>createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
const rows=[];
for(const d of donors){
 const archived=read(d,d.stem+'.png'),provBytes=read(d,d.stem+'.provenance.json');assert.equal(blob(archived),d.png);assert.equal(blob(provBytes),d.prov);
 const p=JSON.parse(provBytes),r=parseRecipe(read(d,d.recipe).toString('utf8'));assert.equal(recipeHash(r),p.recipeHash);
 const proof=verifyCandidate(p,archived);assert.deepEqual(decodePngRgba(archived).rgba,proof.rgba);
 rows.push({pr:d.pr,source:d.ref,pngBlob:d.png,provenanceBlob:d.prov,recipeHash:p.recipeHash,rgbaHash:p.rawRgbaHash,stateHash:p.stateHash,depositionHash:p.depositionHash,resultHash:p.resultHash,tick:p.targetTick});
}
const d=donors[2],m=JSON.parse(read(d,'atlas.manifest.json')),parent=getBuiltinPreset(m.acceptedParent.id).recipe;assert.equal(recipeHash(parent),m.acceptedParent.recipeHash);assert.equal(m.candidates.length,18);
const opts={crop:m.crop,targetTick:m.targetTick,agentCapacity:m.agentCapacity,maxDepositions:m.maxDepositions,tileWidthPx:47,tileHeightPx:39};
const parentProof=createCanonicalExport(parent,opts);assert.equal(parentProof.rawRgbaHash,m.acceptedParent.rawRgbaHash);assert.deepEqual(decodePngRgba(read(d,'parent.png')).rgba,parentProof.rgba);
const atlas=[];
for(const row of m.candidates){const bridge=mutateRecipe(parent,row.bridgeConfig),child=mutateRecipe(bridge.recipe,row.config);assert.equal(bridge.childRecipeHash,row.bridgeRecipeHash);assert.equal(child.childRecipeHash,row.recipeHash);assert.equal(readMutationLineage(child.recipe).parentRecipeHash,row.bridgeRecipeHash);assert.equal(readMutationLineage(bridge.recipe).parentRecipeHash,m.acceptedParent.recipeHash);const proof=createCanonicalExport(child.recipe,opts);assert.equal(proof.rawRgbaHash,row.rawRgbaHash);
 const finalist=m.finalists.findIndex(x=>x.siblingIndex===row.siblingIndex);if(finalist>=0){const name=String(finalist+1).padStart(2,'0');const archived=read(d,'candidates/'+name+'.png'),recipe=parseRecipe(read(d,'candidates/'+name+'.recipe.json').toString('utf8'));assert.equal(recipeHash(recipe),row.recipeHash);assert.deepEqual(decodePngRgba(archived).rgba,proof.rgba);const early=createCanonicalExport(child.recipe,{...opts,targetTick:m.earlyTick});assert.equal(early.rawRgbaHash,m.finalists[finalist].earlyRgbaHash);}
 atlas.push({siblingIndex:row.siblingIndex,recipeHash:row.recipeHash,rgbaHash:row.rawRgbaHash,finalist:finalist>=0});
}
console.log(JSON.stringify({classification:'Read-only historical reference reproduction; not artistic admission',source:git(['rev-parse','HEAD']).toString().trim(),rows,atlas},null,2));

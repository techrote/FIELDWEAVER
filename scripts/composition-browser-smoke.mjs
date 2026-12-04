import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,writeFile,readFile,readdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const browser=process.argv[2],mode=process.argv[3]??'offline';
if(!['chrome','firefox'].includes(browser)||!['offline','served'].includes(mode))throw Error('Usage: composition-browser-smoke.mjs <chrome|firefox> [offline|served]');
const dir=resolve('composition-browser-evidence',browser+'-'+mode);await mkdir(dir,{recursive:true});
const port=browser==='chrome'?9517:4447,driver=spawn(browser==='chrome'?'chromedriver':'geckodriver',['--port',String(port)],{stdio:['ignore','pipe','pipe']});
let log='',driverError=null,session;driver.on('error',e=>{driverError=e;});driver.stdout.on('data',b=>{log+=b;});driver.stderr.on('data',b=>{log+=b;});
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function request(method,path,body){const res=await fetch('http://127.0.0.1:'+port+path,{method,headers:body===undefined?undefined:{'content-type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});const payload=await res.json();if(!res.ok)throw Error(method+' '+path+' '+res.status+' '+JSON.stringify(payload));return payload.value;}
async function wait(fn,ms=30000){const until=Date.now()+ms;let last;while(Date.now()<until){try{if(driverError)throw driverError;last=await fn();if(last)return last;}catch(e){last=e;}await pause(100);}throw Error('Timed out: '+String(last));}
try{
 await wait(()=>request('GET','/status').then(x=>x.ready),15000);
 const caps=browser==='chrome'?{browserName:'chrome','goog:chromeOptions':{args:['--headless=new','--no-sandbox','--disable-dev-shm-usage'],prefs:{'download.default_directory':dir,'download.prompt_for_download':false,'download.directory_upgrade':true}}}:{browserName:'firefox','moz:firefoxOptions':{args:process.env.DISPLAY?[]:['-headless'],prefs:{'browser.download.dir':dir,'browser.download.folderList':2,'browser.download.useDownloadDir':true,'browser.download.always_ask_before_handling_new_types':false,'browser.helperApps.neverAsk.saveToDisk':'application/json,image/png'}}};
 const created=await request('POST','/session',{capabilities:{alwaysMatch:caps}});session=created.sessionId;assert(session);
 const call=(method,path,body)=>request(method,'/session/'+session+path,body);
 const exec=(script,args=[])=>call('POST','/execute/sync',{script,args});
 const snapshot=()=>exec("return {ready:document.documentElement.dataset.compositionStudio,identity:document.querySelector('#identity')?.textContent,status:document.querySelector('#status')?.textContent,tick:Number(document.querySelector('#seek')?.value),rgba:document.querySelector('#plate')?.dataset.rgbaHash,family:document.querySelectorAll('.variant').length,a:document.querySelector('#caption-a')?.textContent,b:document.querySelector('#caption-b')?.textContent};");
 const click=id=>exec("document.getElementById(arguments[0]).click()",[id]);
 const set=(id,value)=>exec("const n=document.getElementById(arguments[0]);n.value=String(arguments[1]);n.dispatchEvent(new Event('change',{bubbles:true}));",[id,value]);
 const url=mode==='offline'?pathToFileURL(resolve('composition-evaluator.html')).href:'http://127.0.0.1:4173/workshop.html';
 await call('POST','/window/rect',{width:1440,height:1000,x:0,y:0});await call('POST','/url',{url});
 const initial=await wait(async()=>{let s=await snapshot();return s.ready==='ready'&&s.rgba?s:null;});
 await click('step');let stepped=await snapshot();assert.equal(stepped.tick,1);assert.notEqual(stepped.rgba,initial.rgba);
 await set('seek',50);await click('seek-go');const sought=await wait(async()=>{const s=await snapshot();return s.tick===50&&s.status.includes('Reached tick 50')?s:null;});
 await set('seek',10);await click('seek-go');await wait(async()=>{const s=await snapshot();return s.tick===10&&s.status.includes('Reached tick 10');});
 await set('seek',50);await click('seek-go');const replay=await wait(async()=>{const s=await snapshot();return s.tick===50&&s.status.includes('Reached tick 50')?s:null;});assert.equal(replay.rgba,sought.rgba);
 await set('title','Browser authored composition');const edited=await snapshot();assert.notEqual(edited.identity,initial.identity);await click('undo');assert.equal((await snapshot()).identity,initial.identity);await click('redo');assert.equal((await snapshot()).identity,edited.identity);
 await click('pin');await set('seed',12345678);const changed=await snapshot();assert.notEqual(changed.identity,edited.identity);
 await set('canvas-tool','field');await exec("document.getElementById('plate').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));");const placed=await snapshot();assert.notEqual(placed.identity,changed.identity);
 await set('command-tick',25);await set('command-type','palette-shift');await set('command-target',0);await set('command-value',1);await click('add-command');assert((await snapshot()).status.includes('Add timeline event'));
 await set('seek',60);await click('seek-go');await wait(async()=>{const s=await snapshot();return s.tick===60&&s.status.includes('Reached tick 60');});
 await click('compare');const pair=await wait(async()=>{const s=await snapshot();return s.status.includes('A/B complete')?s:null;});assert(pair.a.startsWith('A ·'));assert(pair.b.startsWith('B ·'));assert.notEqual(pair.a.split(' · ').at(-1),pair.b.split(' · ').at(-1));
 await click('mutate');const family=await wait(async()=>{let s=await snapshot();return s.family===6&&s.status.includes('Six siblings ready')?s:null;},90000);assert.equal(family.identity,pair.identity);
 await exec("document.querySelector('.variant button').click()");const child=await snapshot();assert.notEqual(child.identity,pair.identity);
 await click('save');const savedPath=await wait(async()=>{const files=await readdir(dir),name=files.find(n=>n.endsWith('.recipe.json'));return name?resolve(dir,name):null;});const saved=JSON.parse(await readFile(savedPath,'utf8'));assert.equal(saved.version,'fw-composition-experimental-v1');assert(saved.lineage.parent);
 await set('seed',7);assert.notEqual((await snapshot()).identity,child.identity);
 const fileInput=await call('POST','/element',{using:'css selector',value:'#open'});const key=fileInput['element-6066-11e4-a52e-4f735466cecf'];
 await call('POST','/element/'+key+'/value',{text:savedPath,value:Array.from(savedPath)});
 await wait(async()=>{const s=await snapshot();return s.identity===child.identity&&s.status.includes('Imported exact experimental recipe');});
 const bad=resolve(dir,'invalid.json');await writeFile(bad,JSON.stringify({version:'fw-recipe-v1'}));await call('POST','/element/'+key+'/value',{text:bad,value:Array.from(bad)});
 await wait(async()=>{const s=await snapshot();return s.identity===child.identity&&s.status.includes('Import refused');});
 await set('seek',80);await click('seek-go');const final=await wait(async()=>{const s=await snapshot();return s.tick===80&&s.status.includes('Reached tick 80')?s:null;});
 await click('save-render');await wait(async()=>{const files=await readdir(dir);return files.some(n=>n.endsWith('.png'));});
 await writeFile(resolve(dir,'screen.png'),Buffer.from(await call('GET','/screenshot'),'base64'));
 await writeFile(resolve(dir,'evidence.json'),JSON.stringify({browser,mode,capabilities:created.capabilities,initial,sought,replay,edited,placed,pair,family,child,final,savedRecipe:savedPath},null,2));console.log('Experimental browser workflow passed',browser,mode);
}finally{if(session)try{await request('DELETE','/session/'+session);}catch{}driver.kill('SIGTERM');await writeFile(resolve(dir,'webdriver.log'),log);}

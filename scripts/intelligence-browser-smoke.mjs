import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir, mkdtemp, readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {inflateSync} from 'node:zlib';
import * as E from '../src/experimental/composition-intelligence/engine.js';
import * as A from '../src/experimental/composition-intelligence/authoring.js';
import * as X from '../src/experimental/composition-intelligence/render.js';
import {originals} from '../src/experimental/composition-intelligence/originals.js';

const browser = process.argv[2], mode = process.argv[3] ?? 'offline';
if (!['chrome', 'firefox'].includes(browser) || !['offline', 'served'].includes(mode)) throw new Error('Usage: intelligence-browser-smoke.mjs <chrome|firefox> [offline|served]');
const directory = resolve('intelligence-browser-evidence', browser + '-' + mode);
await mkdir(directory, {recursive: true});
const downloads = await mkdtemp(resolve(directory, 'downloads-'));
const port = browser === 'chrome' ? 9518 : 4448;
const driver = spawn(browser === 'chrome' ? 'chromedriver' : 'geckodriver', browser === 'chrome' ? ['--port=' + port] : ['--port', String(port)], {stdio: ['ignore', 'pipe', 'pipe']});
let log = '', driverError = null, session = null, call = null, snapshot = null;
driver.on('error', error => { driverError = error; });
driver.stdout.on('data', bytes => { log += bytes; }); driver.stderr.on('data', bytes => { log += bytes; });
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function request(method, path, body) {
  const response = await fetch('http://127.0.0.1:' + port + path, {method, headers: body === undefined ? undefined : {'content-type': 'application/json'}, body: body === undefined ? undefined : JSON.stringify(body)});
  const text = await response.text();
  let payload;
  try { payload = text ? JSON.parse(text) : null; } catch { throw new Error(method + ' ' + path + ' returned non-JSON: ' + text.slice(0, 600)); }
  if (!response.ok) throw new Error(method + ' ' + path + ' ' + response.status + ' ' + JSON.stringify(payload));
  return payload?.value;
}
async function wait(fn, timeout = 30000) {
  const end = Date.now() + timeout; let last;
  while (Date.now() < end) {
    try { if (driverError) throw driverError; last = await fn(); if (last) return last; } catch (error) { last = error; }
    await delay(90);
  }
  throw new Error('Timed out: ' + String(last) + '\nWebDriver: ' + log.slice(-2500));
}
function decodePNG(bytes) {
  assert.deepEqual([...bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  let position = 8, width, height; const idat = [];
  const crc = input => { let c = 0xffffffff; for (const byte of input) { c ^= byte; for (let n = 0; n < 8; n++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; } return (c ^ 0xffffffff) >>> 0; };
  while (position < bytes.length) {
    const length = bytes.readUInt32BE(position), type = bytes.toString('ascii', position + 4, position + 8), data = bytes.subarray(position + 8, position + 8 + length);
    assert.equal(crc(bytes.subarray(position + 4, position + 8 + length)), bytes.readUInt32BE(position + 8 + length), type + ' CRC');
    if (type === 'IHDR') { width = data.readUInt32BE(0); height = data.readUInt32BE(4); assert.equal(data[8], 8); assert.equal(data[9], 6); }
    if (type === 'IDAT') idat.push(data);
    position += length + 12;
  }
  const rows = inflateSync(Buffer.concat(idat)), pixels = Buffer.alloc(width * height * 4), stride = width * 4 + 1;
  assert.equal(rows.length, stride * height);
  for (let y = 0; y < height; y++) { assert.equal(rows[y * stride], 0); rows.copy(pixels, y * width * 4, y * stride + 1, (y + 1) * stride); }
  return {width, height, pixels};
}

try {
  await wait(() => request('GET', '/status').then(value => value.ready), 15000);
  const capabilities = browser === 'chrome' ? {
    browserName: 'chrome', 'goog:chromeOptions': {args: ['--headless=new', '--no-sandbox', '--disable-dev-shm-usage'], prefs: {'download.default_directory': downloads, 'download.prompt_for_download': false, 'download.directory_upgrade': true, 'profile.default_content_setting_values.automatic_downloads': 1}}
  } : {
    browserName: 'firefox', 'moz:firefoxOptions': {args: process.env.DISPLAY ? [] : ['-headless'], prefs: {'browser.download.dir': downloads, 'browser.download.alwaysOpenPanel': false, 'browser.download.folderList': 2, 'browser.download.useDownloadDir': true, 'browser.download.always_ask_before_handling_new_types': false, 'browser.helperApps.neverAsk.saveToDisk': 'application/json,image/png'}}
  };
  const created = await request('POST', '/session', {capabilities: {alwaysMatch: capabilities}});
  session = created.sessionId; assert(session);
  call = (method, path, body) => request(method, '/session/' + session + path, body);
  const exec = (script, args = []) => call('POST', '/execute/sync', {script, args});
  const element = selector => call('POST', '/element', {using: 'css selector', value: selector});
  const elementKey = node => node['element-6066-11e4-a52e-4f735466cecf'];
  const clickSelector = async selector => { const node = await element(selector); await call('POST', '/element/' + elementKey(node) + '/click', {}); };
  const click = id => clickSelector('#' + id);
  const set = (id, value) => exec("const n=document.getElementById(arguments[0]);n.value=String(arguments[1]);n.dispatchEvent(new Event('change',{bubbles:true}));", [id, value]);
  const property = (section, name, value) => exec("const n=document.querySelector('#'+arguments[0]+' [data-property=\"'+arguments[1]+'\"]');if(!n)throw Error('Property control missing');n.value=String(arguments[2]);n.dispatchEvent(new Event('change',{bubbles:true}));", [section, name, value]);
  snapshot = () => exec("return {ready:document.documentElement.dataset.intelligenceStudio,busy:document.documentElement.dataset.intelligenceBusy,identity:document.querySelector('#identity')?.dataset.recipeHash,status:document.querySelector('#status')?.textContent,error:document.querySelector('#status')?.dataset.error,tick:Number(document.querySelector('#seek')?.value),rgba:document.querySelector('#plate')?.dataset.rgbaHash,state:document.querySelector('#plate')?.dataset.stateHash,receiptTick:Number(document.querySelector('#plate')?.dataset.receiptTick),renderState:document.querySelector('#plate')?.dataset.renderState,candidates:document.querySelectorAll('.variant[data-recipe-hash]').length,selected:document.querySelectorAll('.variant.selected').length,pinned:document.querySelector('#pinned-count')?.textContent,a:document.querySelector('#caption-a')?.textContent,b:document.querySelector('#caption-b')?.textContent,exportStatus:document.querySelector('#export-status')?.textContent};");
  const idle = async () => wait(async () => { const state = await snapshot(); return state.busy === 'idle' ? state : null; });
  const seek = async (tick, timeout = 30000) => { await set('seek', tick); await click('seek-go'); return wait(async () => { const state = await snapshot(); return state.busy === 'idle' && state.tick === tick && state.receiptTick === tick && state.status.includes('exact replay complete') ? state : null; }, timeout); };
  const keyActions = async (keys, id = 'keyboard') => { await call('POST', '/actions', {actions: [{type: 'key', id, actions: keys.flatMap(value => [{type: 'keyDown', value}, {type: 'keyUp', value}])}]}); await call('DELETE', '/actions'); };
  const keyboardClick = async id => { assert(await exec("const n=document.getElementById(arguments[0]);n.scrollIntoView({block:'center'});n.focus();return document.activeElement===n;", [id])); await keyActions(['\uE007'], 'download'); };
  const completeDownload = async (name, validate) => {
    const path = resolve(downloads, name), bytes = await wait(async () => { const found = await readFile(path); return validate(found) ? found : null; });
    return {path, bytes};
  };
  const upload = async path => { const node = await element('#open'); await call('POST', '/element/' + elementKey(node) + '/value', {text: path, value: Array.from(path)}); };
  const url = mode === 'offline' ? pathToFileURL(resolve(process.env.FIELDWEAVER_INTELLIGENCE_EVALUATOR ?? 'intelligence-evaluator.html')).href : 'http://127.0.0.1:4173/intelligence.html';
  await call('POST', '/window/rect', {width: 1440, height: 1050, x: 0, y: 0});
  await call('POST', '/url', {url});
  const initial = await wait(async () => { const state = await snapshot(); return state.ready === 'ready' && state.rgba && state.renderState === 'ready' ? state : null; });
  assert(await exec("return document.querySelector('#original').options.length>=20"));
  await exec("window.__intelligenceErrors=[];window.addEventListener('error',e=>window.__intelligenceErrors.push(e.message));window.addEventListener('unhandledrejection',e=>window.__intelligenceErrors.push(String(e.reason))); ");

  // A compact authoring workload allows thorough interactions; gallery rendering
  // and performance qualification use the full, unchanged artistic workloads.
  await clickSelector('.composition-controls details summary');
  await set('new-width', 160); await set('new-height', 120); await set('new-ticks', 60); await set('new-capacity', 128);
  await click('new-composition'); await idle();
  await set('title', 'Browser directed structure'); await idle();
  const fresh = await snapshot(); assert.notEqual(fresh.identity, initial.identity);
  await click('step'); const stepped = await idle(); assert.equal(stepped.tick, 1);
  // A new authoring intent cancels replay without an older Add handler restoring
  // its now-invalid selection into the replacement recipe.
  await exec("document.getElementById('add-field').click();document.getElementById('new-composition').click();");
  await delay(150);
  const replacement = await idle(); assert.equal(replacement.tick, 0); assert.equal(replacement.error, 'false');
  assert(await exec("const s=document.getElementById('field-select');return s.value!==''&&Number(s.value)<s.options.length"));
  await set('title', 'Browser directed structure'); await idle(); await set('field-select', 0);
  const forward = await seek(35); await seek(11); const backwardReplay = await seek(35);
  assert.equal(backwardReplay.rgba, forward.rgba); assert.equal(backwardReplay.state, forward.state);

  // Topological invalidity is refused; legal reorder remaps hierarchy and events.
  await click('field-down'); const refusedOrder = await idle();
  assert.equal(refusedOrder.identity, forward.identity); assert(refusedOrder.status.includes('parent must remain'));
  await set('field-select', 1); await property('field-editor', 'parent', -1); await idle();
  const reparented = await snapshot(); await click('field-up'); const reordered = await idle(); assert.notEqual(reordered.identity, reparented.identity);
  await click('undo'); const undone = await idle(); assert.equal(undone.identity, reparented.identity);
  await click('redo'); const redone = await idle(); assert.equal(redone.identity, reordered.identity);
  await click('undo'); await idle(); await set('field-select', 0);

  // Real keyboard Enter paints a canonical mask; a real W3C pointer drag erases it.
  await set('canvas-tool', 'paint'); await set('brush-radius', 8); await set('brush-value', 192);
  await exec("const n=document.getElementById('overlay');n.scrollIntoView({block:'center'});n.focus();");
  const beforePaint = await snapshot(); await keyActions(['\uE014', '\uE007'], 'canvas-keyboard');
  const painted = await idle(); assert.notEqual(painted.identity, beforePaint.identity);
  await set('canvas-tool', 'erase'); await set('brush-radius', 5); await set('brush-value', 96);
  await exec("document.getElementById('overlay').scrollIntoView({block:'center'});");
  const overlay = await element('#overlay');
  await call('POST', '/actions', {actions: [{type: 'pointer', id: 'paint-pointer', parameters: {pointerType: 'mouse'}, actions: [{type: 'pointerMove', duration: 0, origin: overlay, x: -30, y: -15}, {type: 'pointerDown', button: 0}, {type: 'pointerMove', duration: 240, origin: overlay, x: 30, y: 15}, {type: 'pointerUp', button: 0}]}]});
  await call('DELETE', '/actions'); const erased = await idle(); assert.notEqual(erased.identity, painted.identity);
  await click('tab-memory'); await property('environment-editor', 'diffusion', 32); await idle();
  await property('environment-editor', 'capacity', 256); const expandedCapacity = await idle(); assert.equal(expandedCapacity.error, 'false');
  assert(await exec("return document.querySelector('#environment-editor [data-property=\"capacity\"]').value==='256'"));
  await click('tab-materials'); await property('material-editor', 'life', 20); await idle(); await property('material-editor', 'nextMaterial', 1); await idle();
  await click('tab-emitters'); await property('emitter-editor', 'shape', 'ring'); await idle(); await property('emitter-editor', 'dx', 12); await idle(); await property('emitter-editor', 'dy', 8); await idle();
  await click('tab-fields');

  await set('command-tick', 12); await set('command-type', 'field-strength'); await set('command-target', 0); await set('command-value', 100); await click('add-command'); await idle();
  await set('command-tick', 20); await set('ramp-end', 24); await set('ramp-stride', 2); await set('command-type', 'environment-windX'); await set('command-target', 0); await set('command-value', 48); await click('add-ramp'); const ramped = await idle(); assert(ramped.status.includes('Compiled exact integer transition'));
  await seek(30); await set('command-type', 'material-trail'); await set('command-target', 0); await set('command-value', 120); await click('record-live'); const recorded = await idle(); assert.equal(recorded.tick, 30); assert(recorded.status.includes('Recorded intervention'));
  await seek(45); await click('pin');
  await set('seed', 303); await idle(); await property('field-editor', 'strength', 330); await idle(); await click('pin');
  await set('candidate-tick', 30); await click('compare'); const comparison = await wait(async () => { const state = await snapshot(); return state.busy === 'idle' && state.status.includes('A/B complete') ? state : null; });
  assert(comparison.a.startsWith('A ·')); assert(comparison.b.startsWith('B ·')); assert.notEqual(comparison.a.split(' · ').at(-1), comparison.b.split(' · ').at(-1));

  await click('region-full'); await set('zone-name', 'Browser entire plate'); await set('zone-max', 1000); await click('add-zone');
  await clickSelector('#field-locks input[value="0"]');
  await set('candidate-count', 6); await set('mutation-mode', 'all'); await click('mutate');
  const family = await wait(async () => { const state = await snapshot(); return state.busy === 'idle' && state.status.includes('Candidate exploration complete') ? state : null; }, 180000);
  assert.equal(family.candidates, 6); assert.equal(family.identity, comparison.identity);
  await click('select-diverse'); const diverse = await snapshot(); assert(diverse.selected > 0);
  await clickSelector('.variant[data-recipe-hash] button'); const developed = await idle(); assert.notEqual(developed.identity, family.identity);
  // Unlock before crossing parents to leave structural recombination room.
  await exec("for(const n of document.querySelectorAll('#field-locks input'))n.checked=false;document.querySelector('#field-locks input').dispatchEvent(new Event('change',{bubbles:true}));");
  await click('cross'); const crossed = await idle(); assert(crossed.status.includes('Recombined')); assert.notEqual(crossed.identity, developed.identity);
  const final = await seek(45);
  await keyboardClick('save-recipe');
  const recipeFile = await completeDownload('fieldweaver-intelligence.recipe.json', bytes => { try { return E.recipeHash(E.parse(bytes.toString('utf8'))) === final.identity; } catch { return false; } });
  const saved = E.parse(recipeFile.bytes.toString('utf8'));
  assert.equal(saved.capacity, 256);
  assert(saved.lineage.parents.length >= 2); assert(saved.fields.some(f => f.paint.some(p => p.value > 0))); assert(saved.fields.some(f => f.paint.some(p => p.value < 0)));
  const oracle = E.create(saved).runTo(45).receipt(); assert.equal(oracle.rgbaHash, final.rgba); assert.equal(oracle.stateHash, final.state);
  await keyboardClick('save-workspace');
  const workspaceFile = await completeDownload('fieldweaver-intelligence.workspace.json', bytes => { try { const work = A.parseWorkspace(bytes.toString('utf8')); return work.tick === 45 && E.recipeHash(work.recipe) === final.identity && work.pinned.length === 2; } catch { return false; } });
  const savedWorkspace = A.parseWorkspace(workspaceFile.bytes.toString('utf8')); assert.equal(savedWorkspace.constraints.zones.length, 1);
  assert.deepEqual(await exec('return window.__intelligenceErrors'), []);
  // A delayed file read may not overwrite edits made after the import started.
  // Only the I/O completion is held; real file-picker input and editor controls
  // still execute their ordinary application handlers.
  await exec("window.__normalFileText=File.prototype.text;File.prototype.text=function(){const f=this;return new Promise(resolve=>{window.__finishImport=async()=>resolve(await window.__normalFileText.call(f));});};");
  await upload(workspaceFile.path); await set('seed', 777); const newerEdit = await idle();
  await exec('window.__finishImport();File.prototype.text=window.__normalFileText;');
  const cancelledImport = await wait(async () => { const state = await snapshot(); return state.status.includes('Import cancelled') ? state : null; });
  assert.equal(cancelledImport.identity, newerEdit.identity); assert.notEqual(cancelledImport.identity, final.identity);

  // Fresh page reopening, then native file-picker input, exercises persistence
  // without reusing the previous JavaScript model or transient raster cache.
  await call('POST', '/url', {url});
  await wait(async () => (await snapshot()).ready === 'ready');
  await exec("window.__intelligenceErrors=[];window.addEventListener('error',e=>window.__intelligenceErrors.push(e.message));window.addEventListener('unhandledrejection',e=>window.__intelligenceErrors.push(String(e.reason)));");
  await upload(workspaceFile.path);
  const reopened = await wait(async () => { const state = await snapshot(); return state.busy === 'idle' && state.tick === 45 && state.identity === final.identity && state.status.includes('Imported exact workspace') ? state : null; });
  assert.equal(reopened.rgba, final.rgba); assert.equal(reopened.state, final.state); assert(reopened.pinned.startsWith('2 /'));
  const invalid = resolve(directory, 'incompatible-recipe.json'); await writeFile(invalid, '{"version":"fw-recipe-v1"}\n'); await upload(invalid);
  const refused = await wait(async () => { const state = await snapshot(); return state.status.includes('Import refused') ? state : null; });
  assert.equal(refused.identity, final.identity); assert.equal(refused.rgba, final.rgba); assert.equal(refused.tick, 45);

  await set('export-width', 320); await set('tile-width', 37); await set('tile-height', 43);
  const source = E.create(saved).runTo(45), options = {width: 320, height: 240, crop: {x: 0, y: 0, width: 160, height: 120}, tileWidth: 37, tileHeight: 43};
  const expected = X.renderJournal(saved, source.iterateSegments(), options), expectedPNG = Buffer.from(X.encodePNG(expected.width, expected.height, expected.pixels));
  const stem = (saved.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70) || 'composition') + '-t45-320x240';
  await keyboardClick('save-render');
  const pngFile = await completeDownload(stem + '.png', bytes => bytes.equals(expectedPNG));
  const provenanceFile = await completeDownload(stem + '.provenance.json', bytes => { try { const value = JSON.parse(bytes.toString('utf8')); return value.rgbaHash === expected.hash && value.source.recipeHash === final.identity; } catch { return false; } });
  const decoded = decodePNG(pngFile.bytes); assert.equal(decoded.width, 320); assert.equal(decoded.height, 240); assert.deepEqual(decoded.pixels, Buffer.from(expected.pixels));
  const exported = await idle(); assert(exported.exportStatus.startsWith('Exported 320'));
  await click('export-full'); await set('export-width', 321); await click('save-render'); const invalidAspect = await snapshot(); assert(invalidAspect.status.includes('aspect ratio')); assert.equal(invalidAspect.identity, final.identity);
  await click('export-native'); await set('diagnostic-view', 'density'); await set('canvas-tool', 'inspect');
  const diagnosticCaption = await exec("const n=document.getElementById('diagnostic-caption');return {text:n.textContent,hidden:n.hidden,font:parseFloat(getComputedStyle(n).fontSize),outsideRaster:!document.getElementById('plate-wrap').contains(n)}");
  assert(diagnosticCaption.text.includes('Occupied-pixel density')); assert(!diagnosticCaption.hidden); assert(diagnosticCaption.font >= 11 && diagnosticCaption.font <= 16); assert(diagnosticCaption.outsideRaster);
  await exec("document.getElementById('stage').scrollIntoView({block:'center'});");
  await writeFile(resolve(directory, 'studio.png'), Buffer.from(await call('GET', '/screenshot'), 'base64'));
  await call('POST', '/window/rect', {width: 420, height: 900, x: 0, y: 0});
  await exec('window.scrollTo(0,0)');
  const narrow = await exec('return {width:innerWidth,scroll:document.documentElement.scrollWidth,body:document.body.scrollWidth}');
  assert(narrow.scroll <= narrow.width + 2, 'No horizontal document overflow in narrow viewport');
  await writeFile(resolve(directory, 'narrow.png'), Buffer.from(await call('GET', '/screenshot'), 'base64'));

  // A substantial authored work runs without reducing its source populations,
  // duration or image size. Cancellation must stop at an exact recoverable tick.
  const authoredRecipe = originals()[18];
  assert.equal(authoredRecipe.title, 'The Ocean Keeps Its Margins');
  assert.equal(authoredRecipe.width, 640); assert.equal(authoredRecipe.height, 480); assert.equal(authoredRecipe.ticks, 360);
  await call('POST', '/window/rect', {width: 1440, height: 1200, x: 0, y: 0});
  await set('original', 18); await click('load-original'); await idle();
  await set('diagnostic-view', 'artwork');
  if (await exec("return document.getElementById('show-overlay').checked")) await click('show-overlay');
  await set('rate', 1); await click('play');
  await wait(async () => { const state = await snapshot(); return state.busy === 'replay' && state.tick > 0 && state.tick < 360; });
  await click('cancel-work'); const cancelledAuthored = await idle();
  assert(cancelledAuthored.status.includes('Cancelled pending work')); assert(cancelledAuthored.tick > 0 && cancelledAuthored.tick < 360);
  assert.equal(cancelledAuthored.receiptTick, cancelledAuthored.tick);
  const cancelledOracle = E.create(authoredRecipe).runTo(cancelledAuthored.tick).receipt();
  assert.equal(cancelledAuthored.rgba, cancelledOracle.rgbaHash); assert.equal(cancelledAuthored.state, cancelledOracle.stateHash);
  await delay(160); assert.equal((await snapshot()).tick, cancelledAuthored.tick);
  await set('rate', 64);
  const authoredStarted = Date.now(), authoredForward = await seek(360, 180000), authoredWallMs = Date.now() - authoredStarted;
  await seek(120, 180000); const authoredReplayed = await seek(360, 180000);
  const authoredOracle = E.create(authoredRecipe).runTo(360).receipt();
  assert.equal(authoredForward.identity, E.recipeHash(authoredRecipe)); assert.equal(authoredReplayed.rgba, authoredForward.rgba); assert.equal(authoredReplayed.state, authoredForward.state);
  assert.equal(authoredReplayed.rgba, authoredOracle.rgbaHash); assert.equal(authoredReplayed.state, authoredOracle.stateHash);
  const authoredDisplay = await exec("return {width:document.getElementById('plate').width,height:document.getElementById('plate').height,view:document.getElementById('diagnostic-view').value,guides:document.getElementById('show-overlay').checked,captionHidden:document.getElementById('diagnostic-caption').hidden,diagnostics:document.getElementById('diagnostics').textContent}");
  assert.equal(authoredDisplay.width, 640); assert.equal(authoredDisplay.height, 480); assert.equal(authoredDisplay.view, 'artwork'); assert(!authoredDisplay.guides); assert(authoredDisplay.captionHidden);
  await exec("document.querySelector('.stage-panel').scrollIntoView({block:'start'});");
  await writeFile(resolve(directory, 'authored-artwork.png'), Buffer.from(await call('GET', '/screenshot'), 'base64'));
  await writeFile(resolve(directory, 'authored-receipt.json'), JSON.stringify(authoredOracle, null, 2));
  const authored = {title:authoredRecipe.title,sourceRecipe:authoredRecipe,cancelled:cancelledAuthored,forward:authoredForward,replayed:authoredReplayed,display:authoredDisplay,replayWallMs:authoredWallMs};
  const resources = await exec('return performance.getEntriesByType("resource").map(r=>r.name)');
  assert(resources.every(resource => resource.startsWith(mode === 'offline' ? 'file:' : 'http://127.0.0.1:4173/') || resource.startsWith('data:') || resource.startsWith('blob:')));
  assert.deepEqual(await exec('return window.__intelligenceErrors'), []);
  await writeFile(resolve(directory, 'evidence.json'), JSON.stringify({browser, mode, url, capabilities: created.capabilities, initial, fresh, replacement, forward, backwardReplay, refusedOrder, reordered, painted, erased, expandedCapacity, ramped, recorded, comparison, family, diverse, developed, crossed, final, cancelledImport, reopened, refused, exported, invalidAspect, diagnosticCaption, narrow, authored, resources, exactRecipe: recipeFile.path, exactWorkspace: workspaceFile.path, exactPNG: pngFile.path, exactProvenance: provenanceFile.path, rgbaHash: expected.hash, pngBytes: pngFile.bytes.length}, null, 2));
  console.log('Composition intelligence browser qualification PASS', browser, mode);
} catch (error) {
  if (session && call) {
    try { await writeFile(resolve(directory, 'failure.png'), Buffer.from(await call('GET', '/screenshot'), 'base64')); } catch {}
    if (snapshot) try { await writeFile(resolve(directory, 'failure-state.json'), JSON.stringify(await snapshot(), null, 2)); } catch {}
  }
  throw error;
} finally {
  if (session) try { await request('DELETE', '/session/' + session); } catch {}
  driver.kill('SIGTERM'); await writeFile(resolve(directory, 'webdriver.log'), log);
}

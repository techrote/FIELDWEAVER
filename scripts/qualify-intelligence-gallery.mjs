import assert from 'node:assert/strict';
import {readFile, readdir, writeFile} from 'node:fs/promises';
import {resolve, relative, dirname, join, basename, posix} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {inflateSync} from 'node:zlib';
import * as E from '../src/experimental/composition-intelligence/engine.js';
import {renderJournal} from '../src/experimental/composition-intelligence/render.js';

// This verifier deliberately does not import the gallery's PNG decoder or
// render worker. Archive integrity and fresh simulation are different checks.
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = async path => JSON.parse(await readFile(path, 'utf8'));
const option = name => process.argv.find(arg => arg.startsWith(name + '='))?.slice(name.length + 1);
const root = resolve(process.argv[2] ?? 'gallery/experimental/composition-003');
const child = option('--child');
const replay = process.argv.includes('--replay');
const comparison = option('--compare');
const reportPath = option('--out');
const key = path => path.replaceAll('\\', '/');
const sourcePaths = ['../src/experimental/composition-intelligence/engine.js', '../src/experimental/composition-intelligence/render.js', '../src/experimental/composition-intelligence/evolution.js', './composition-intelligence-png.mjs', './composition-intelligence-render-worker.mjs'];
const source = Object.fromEntries(await Promise.all(sourcePaths.map(async path => [path, sha(await readFile(new URL(path, import.meta.url)))])));

function decode(bytes) {
  assert.deepEqual([...bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], 'PNG signature');
  const crcTable = new Uint32Array(256);
  for (let i = 0; i < 256; i++) { let c = i; for (let j = 0; j < 8; j++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; crcTable[i] = c; }
  const crc = data => { let c = 0xffffffff; for (const b of data) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  let position = 8, width = 0, height = 0, channels = 0, ended = false; const streams = [];
  while (position < bytes.length) {
    assert(position + 12 <= bytes.length, 'Truncated chunk');
    const length = bytes.readUInt32BE(position), end = position + length + 12;
    assert(end <= bytes.length, 'Chunk length');
    const type = bytes.toString('ascii', position + 4, position + 8), data = bytes.subarray(position + 8, end - 4);
    assert.equal(crc(bytes.subarray(position + 4, end - 4)), bytes.readUInt32BE(end - 4), type + ' CRC');
    if (type === 'IHDR') {
      assert.equal(position, 8); assert.equal(length, 13); width = data.readUInt32BE(0); height = data.readUInt32BE(4);
      assert(width > 0 && height > 0 && width * height <= 67108864, 'Archive image bounds');
      assert.equal(data[8], 8); assert([2, 6].includes(data[9]), 'RGB/RGBA8'); channels = data[9] === 6 ? 4 : 3;
      assert.deepEqual([...data.subarray(10)], [0, 0, 0], 'Noninterlaced standard compression/filter');
    } else if (type === 'IDAT') streams.push(data);
    else if (type === 'IEND') { assert.equal(length, 0); assert.equal(end, bytes.length); ended = true; }
    position = end;
  }
  assert(ended && streams.length, 'Complete PNG');
  const stride = width * channels + 1, rows = inflateSync(Buffer.concat(streams), {maxOutputLength: stride * height});
  assert.equal(rows.length, stride * height);
  const pixels = new Uint8Array(width * height * 4);
  const previous = new Uint8Array(width * channels), row = new Uint8Array(previous.length);
  for (let y = 0; y < height; y++) {
    const filter = rows[y * stride]; assert(filter <= 4, 'PNG filter');
    for (let x = 0; x < row.length; x++) {
      const left = x >= channels ? row[x - channels] : 0, up = previous[x], corner = x >= channels ? previous[x - channels] : 0;
      let predictor = 0;
      if (filter === 1) predictor = left;
      else if (filter === 2) predictor = up;
      else if (filter === 3) predictor = Math.floor((left + up) / 2);
      else if (filter === 4) { const p = left + up - corner, a = Math.abs(p - left), b = Math.abs(p - up), c = Math.abs(p - corner); predictor = a <= b && a <= c ? left : b <= c ? up : corner; }
      row[x] = (rows[y * stride + 1 + x] + predictor) & 255;
    }
    for (let x = 0; x < width; x++) { const at = (y * width + x) * 4, input = x * channels; pixels[at] = row[input]; pixels[at + 1] = row[input + 1]; pixels[at + 2] = row[input + 2]; pixels[at + 3] = channels === 4 ? row[input + 3] : 255; }
    previous.set(row);
  }
  return {width, height, pixels};
}

async function walk(directory) {
  const files = [];
  for (const entry of (await readdir(directory, {withFileTypes: true})).sort((a, b) => a.name.localeCompare(b.name))) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await walk(path));
    else if (entry.isFile()) files.push(path);
    else throw new Error('Archive may contain only regular files and directories: ' + path);
  }
  return files;
}

async function replayWork(path) {
  const archived = await json(path), run = E.create(archived.recipe), receipts = [];
  for (const frame of archived.frames) {
    run.runTo(frame.tick);
    const expected = await json(join(dirname(path), frame.file.replace(/\.png$/, '.receipt.json'))), actual = run.receipt();
    assert.deepEqual(actual, expected, path + ' complete receipt at tick ' + frame.tick);
    receipts.push({tick: frame.tick, stateHash: actual.stateHash, environmentHash: actual.environmentHash, segmentHash: actual.segmentHash, rgbaHash: actual.rgbaHash});
  }
  let full = null;
  if (archived.full) {
    // Different awkward tiles from the archive exercise the shared global journal.
    const image = renderJournal(run.recipe, run.iterateSegments(), {width: archived.full.width, height: archived.full.height, tileWidth: 257, tileHeight: 193});
    assert.equal(image.hash, archived.full.rgbaHash, path + ' full output with alternate tiles');
    full = {width: image.width, height: image.height, rgbaHash: image.hash, tileWidth: 257, tileHeight: 193};
  }
  // Reopen an independent runner, then seek backward and forward to the same state.
  const finalTick = archived.frames.at(-1).tick, reopened = E.create(JSON.parse(JSON.stringify(archived.recipe))).runTo(finalTick);
  assert.deepEqual(reopened.receipt(), archived.receipt, path + ' reopened receipt');
  reopened.seek(Math.trunc(finalTick / 3)).runTo(finalTick);
  assert.deepEqual(reopened.receipt(), archived.receipt, path + ' seek receipt');
  return {path: key(relative(root, dirname(path))), recipeHash: archived.recipeHash, archivedSourceMatch: JSON.stringify(archived.sourceIdentity) === JSON.stringify(source), receipts, full, reopened: true, sought: true, peakProcessRssBytes: process.resourceUsage().maxRSS * 1024};
}

if (child) {
  console.log(JSON.stringify(await replayWork(resolve(child))));
} else {
  const files = await walk(root), manifest = await json(join(root, 'manifest.json'));
  assert.equal(manifest.version, 'fw-composition-portfolio-v1'); assert.equal(manifest.partial, false);
  assert.equal(manifest.works.length, 24); assert.equal(new Set(manifest.works.map(work => work.family)).size, 6);
  const recipes = new Map(), pictures = new Map(), workRecords = new Map(), parentEdges = [];
  for (const path of files.filter(path => basename(path) === 'recipe.json' || path.endsWith('.recipe.json'))) {
    const recipe = E.parse(await readFile(path, 'utf8')); const identity = E.recipeHash(recipe);
    recipes.set(identity, {recipe, path: key(relative(root, path))});
  }
  for (const path of files.filter(path => path.endsWith('.png'))) {
    const bytes = await readFile(path), image = decode(bytes);
    pictures.set(key(relative(root, path)), {width: image.width, height: image.height, pngBytes: bytes.length, sha256: sha(bytes), rgbaHash: E.hash(image.pixels)});
  }
  for (const path of files.filter(path => basename(path) === 'work.json')) {
    const work = await json(path), directory = key(relative(root, dirname(path))), recipe = await json(join(dirname(path), 'recipe.json'));
    assert.deepEqual(E.normalize(recipe), recipe, directory + ' normalized recipe');
    assert.deepEqual(work.recipe, recipe, directory + ' recipe copy');
    assert.equal(work.recipeHash, E.recipeHash(recipe)); assert.equal(work.receipt.recipeHash, work.recipeHash);
    assert.deepEqual(Object.keys(work.sourceIdentity), sourcePaths, directory + ' source binding');
    for (const value of Object.values(work.sourceIdentity)) assert(/^[0-9a-f]{64}$/.test(value));
    assert(work.frames.length > 0);
    let previousTick = -1;
    for (const frame of work.frames) {
      assert(frame.tick > previousTick && frame.tick <= recipe.ticks); previousTick = frame.tick;
      const artifact = pictures.get(posix.join(directory, frame.file)); assert(artifact, directory + ' missing frame');
      for (const key of ['width', 'height', 'pngBytes', 'sha256', 'rgbaHash']) assert.equal(artifact[key], frame[key], directory + ' frame ' + key);
      const receipt = await json(join(dirname(path), frame.file.replace(/\.png$/, '.receipt.json')));
      assert.equal(receipt.recipeHash, work.recipeHash); assert.equal(receipt.tick, frame.tick);
      for (const key of ['rgbaHash', 'stateHash', 'environmentHash', 'segmentHash']) assert.equal(receipt[key], frame[key], directory + ' receipt ' + key);
      if (frame === work.frames.at(-1)) assert.deepEqual(receipt, work.receipt);
    }
    assert.equal(previousTick, recipe.ticks);
    assert.deepEqual(await json(join(dirname(path), 'descriptor.json')), work.descriptor);
    assert.equal(work.descriptor.recipeHash, work.recipeHash); assert.equal(work.descriptor.rgbaHash, work.receipt.rgbaHash); assert.equal(work.descriptor.tick, recipe.ticks);
    if (work.full) {
      const artifact = pictures.get(posix.join(directory, work.full.file)); assert(artifact);
      for (const key of ['width', 'height', 'pngBytes', 'sha256', 'rgbaHash']) assert.equal(artifact[key], work.full[key], directory + ' full ' + key);
      assert.equal(work.full.sourceRecipeHash, work.recipeHash); assert.equal(work.full.sourceStateHash, work.receipt.stateHash); assert.equal(work.full.sourceSegmentHash, work.receipt.segmentHash);
    }
    workRecords.set(directory, work);
  }
  for (const [identity, {recipe, path}] of recipes) for (const parent of recipe.lineage?.parents ?? []) {
    assert(recipes.has(parent), path + ' missing editable parent ' + parent);
    assert.notEqual(parent, identity); parentEdges.push({child: identity, parent});
  }
  for (const work of manifest.works) {
    const record = workRecords.get(work.id); assert(record, 'Missing original ' + work.id);
    assert.equal(record.recipeHash, work.recipeHash); assert.deepEqual(record.receipt, work.receipt); assert.deepEqual(record.frames, work.frames); assert.deepEqual(record.full, work.full);
  }
  assert.equal(manifest.evolution.length, 3);
  for (const family of manifest.evolution) {
    assert(recipes.has(family.parent)); assert.equal(family.siblings.length, 6);
    assert.deepEqual(await json(join(root, family.path, 'manifest.json')), family);
    for (const sibling of family.siblings) {
      const record = workRecords.get(posix.join(family.path, sibling.path)); assert(record);
      assert.equal(record.recipeHash, sibling.recipeHash); assert.equal(record.receipt.rgbaHash, sibling.rgbaHash); assert.deepEqual(record.recipe.lineage, sibling.lineage);
    }
    const children = new Set(family.siblings.map(sibling => sibling.recipeHash));
    for (const selected of family.selected) assert(children.has(selected));
    for (const rejected of family.retained) assert(children.has(rejected.recipeHash));
  }
  for (const work of manifest.developments) {
    const record = workRecords.get(work.path); assert(record); assert.equal(record.recipeHash, work.recipeHash);
    for (const identity of work.identityChain ?? []) assert(recipes.has(identity));
    if (work.currentRecipeHash) assert(recipes.has(work.currentRecipeHash));
  }
  for (const work of manifest.ablations) {
    const record = workRecords.get(work.path); assert(record); assert.equal(record.recipeHash, work.recipeHash); assert.equal(record.receipt.rgbaHash, work.rgbaHash);
    assert(recipes.has(work.parent)); assert.equal(work.differentPixels, work.rgbaHash !== work.originalRgbaHash);
  }
  let compared = 0;
  if (comparison) {
    const otherRoot = resolve(comparison), otherFiles = (await walk(otherRoot)).filter(path => basename(path) === 'work.json');
    assert.equal(otherFiles.length, workRecords.size, 'Same reproduction work count');
    for (const path of otherFiles) {
      const name = key(relative(otherRoot, dirname(path))), other = await json(path), current = workRecords.get(name); assert(current, 'Missing reproduced work ' + name);
      assert.deepEqual(current.recipe, other.recipe, name + ' recipe'); assert.deepEqual(current.receipt, other.receipt, name + ' complete receipt');
      assert.deepEqual(current.frames.map(({tick, width, height, rgbaHash, stateHash, environmentHash, segmentHash}) => ({tick, width, height, rgbaHash, stateHash, environmentHash, segmentHash})), other.frames.map(({tick, width, height, rgbaHash, stateHash, environmentHash, segmentHash}) => ({tick, width, height, rgbaHash, stateHash, environmentHash, segmentHash})), name + ' intermediate states');
      assert.equal(current.full?.rgbaHash, other.full?.rgbaHash, name + ' full output'); compared++;
    }
  }
  const replays = [];
  if (replay) for (const directory of workRecords.keys()) {
    const result = spawnSync(process.execPath, ['--max-old-space-size=512', fileURLToPath(import.meta.url), root, '--child=' + join(root, directory, 'work.json')], {encoding: 'utf8', maxBuffer: 4 * 1024 * 1024});
    assert.equal(result.status, 0, directory + ': ' + (result.stderr || result.stdout || result.signal));
    replays.push(JSON.parse(result.stdout)); console.error('Replay PASS', directory);
  }
  const report = {version: 'fw-composition-archive-qualification-v1', result: 'PASS', source, originals: manifest.works.length, families: [...new Set(manifest.works.map(work => work.family))], recipes: recipes.size, parentEdges: parentEdges.length, renderedWorks: workRecords.size, pngs: pictures.size, nativeFrames: [...workRecords.values()].reduce((n, work) => n + work.frames.length, 0), fullResolutionWorks: [...workRecords.values()].filter(work => work.full).length, mutationSiblings: manifest.evolution.reduce((n, family) => n + family.siblings.length, 0), ablations: manifest.ablations.length, comparedReproductions: compared, currentEngineReplay: replay ? 'PASS; all full receipts, reopening, seeking and alternate-tile full images' : 'Not requested; artifact integrity alone does not qualify current engine equivalence', replays};
  if (reportPath) await writeFile(resolve(reportPath), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {inflateSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {
  renderJournal, renderJournalAsync, iterateRasterTiles, createRaster,
  encodePNG, encodePNGAsync, exportArtwork, hashPixels, normalizeExport
} from '../src/experimental/composition-intelligence/render.js';

const plate = {width: 40, height: 30, background: [7, 11, 19]};
const segment = (x0, y0, x1, y1, color, alpha = 100, width = 384, mode = 'over') => ({
  x0, y0, x1, y1, color, alpha, width, mode
});
const strokes = [
  segment(-400, 200, 11000, 7500, [220, 90, 39], 170, 621),
  segment(37, 7400, 10100, -128, [41, 191, 169], 73, 256),
  segment(19 * 256, 15 * 256, 19 * 256, 15 * 256, [240, 231, 214], 233, 1499),
  segment(17 * 256, 0, 17 * 256, 30 * 256, [0, 0, 0], 199, 513, 'erase'),
  segment(0, 128, 40 * 256, 128, [113, 90, 187], 128, 256),
  segment(40 * 256, 0, 40 * 256, 30 * 256, [9, 240, 180], 255, 256)
];

// Deliberately slow independent all-pixel/all-stroke BigInt oracle. It has no
// tile/index/bounding-box code and never calls the production coverage routine.
function oracle(p, journal, opts = {}) {
  const crop = opts.crop ?? {x: 0, y: 0, width: p.width, height: p.height};
  const w = opts.width ?? crop.width, h = opts.height ?? crop.height;
  const floor = (n, d) => n >= 0n ? n / d : -((-n + d - 1n) / d);
  const mapped = n => floor(2n * BigInt(n) * BigInt(w) + BigInt(crop.width), 2n * BigInt(crop.width));
  const rgba = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const rgb = [...p.background];
    for (const s of journal) {
      const ax = 2n * mapped(s.x0 - crop.x * 256), ay = 2n * mapped(s.y0 - crop.y * 256);
      const bx = 2n * mapped(s.x1 - crop.x * 256), by = 2n * mapped(s.y1 - crop.y * 256);
      const radius = mapped(s.width) < 1n ? 1n : mapped(s.width);
      const dx = bx - ax, dy = by - ay, xx = BigInt(512 * x + 256) - ax, yy = BigInt(512 * y + 256) - ay;
      const length = dx * dx + dy * dy, dot = xx * dx + yy * dy;
      const cover = length === 0n || dot <= 0n ? xx * xx + yy * yy <= radius * radius
        : dot >= length ? (xx - dx) ** 2n + (yy - dy) ** 2n <= radius * radius
          : (xx * dy - yy * dx) ** 2n <= radius * radius * length;
      if (cover) for (let k = 0; k < 3; k++) {
        const c = s.mode === 'erase' ? p.background[k] : s.color[k];
        rgb[k] = Math.floor((c * s.alpha + rgb[k] * (255 - s.alpha) + 127) / 255);
      }
    }
    rgba.set([...rgb, 255], (y * w + x) * 4);
  }
  return rgba;
}

test('v3 raster agrees with independent BigInt capsule oracle including crop, subpixels, erasure and edges', () => {
  const cases = [
    {}, {width: 80, height: 60},
    {width: 63, height: 42, crop: {x: 7, y: 3, width: 27, height: 18}},
    {width: 9, height: 6, crop: {x: 7, y: 3, width: 27, height: 18}}
  ];
  for (const options of cases) {
    const expected = oracle(plate, strokes, options);
    const actual = renderJournal(plate, strokes, {...options, tileWidth: 7, tileHeight: 11});
    assert.deepEqual(actual.pixels, expected);
    assert.equal(actual.hash, hashPixels(expected));
  }
});

test('tile layouts, nondivisible seams, incremental batches and crop subwindows preserve exact pixels', () => {
  const base = renderJournal(plate, strokes, {tileWidth: 40, tileHeight: 30});
  for (const [tileWidth, tileHeight] of [[1, 1], [7, 13], [23, 5], [2048, 2048]]) {
    const next = renderJournal(plate, strokes.values(), {tileWidth, tileHeight});
    assert.deepEqual(next.pixels, base.pixels);
    assert.equal(next.hash, base.hash);
  }
  const incremental = createRaster(plate);
  for (let i = 0; i < strokes.length; i++) incremental.append(strokes.slice(i, i + 1));
  assert.deepEqual(incremental.pixels(), base.pixels);
  assert.equal(incremental.image().hash, base.hash);
  assert.equal(incremental.count, strokes.length);
  const detached = incremental.pixels(); detached.fill(0);
  assert.equal(incremental.image().hash, base.hash);
  const crop = {x: 5, y: 8, width: 17, height: 11};
  const cropped = renderJournal(plate, strokes, {crop});
  for (let y = 0; y < crop.height; y++) {
    assert.deepEqual(cropped.pixels.subarray(y * crop.width * 4, (y + 1) * crop.width * 4),
      base.pixels.subarray(((y + crop.y) * plate.width + crop.x) * 4, ((y + crop.y) * plate.width + crop.x + crop.width) * 4));
  }
  assert.notEqual(renderJournal(plate, [...strokes].reverse()).hash, base.hash, 'alpha/erase ordering must matter');
});

test('spatial index remains exact for seeded varied geometry, long strokes and empty output', () => {
  const records = [];
  let z = 0x1729ab;
  const rand = n => { z = (Math.imul(z, 1664525) + 1013904223) >>> 0; return z % n; };
  for (let i = 0; i < 97; i++) records.push(segment(rand(12000) - 900, rand(10000) - 800,
    rand(12000) - 900, rand(10000) - 800, [rand(256), rand(256), rand(256)], rand(256), 1 + rand(1700), i % 11 ? 'over' : 'erase'));
  assert.deepEqual(renderJournal(plate, records, {tileWidth: 3, tileHeight: 2}).pixels, oracle(plate, records));
  const empty = renderJournal(plate, []);
  assert.equal(empty.stats.segments, 0);
  assert.deepEqual(empty.pixels, oracle(plate, []));
  const farPlate = {width: 2048, height: 2048, background: [1, 2, 3]};
  const far = [segment(-524288, -524288, 1048576, 1048576, [251, 90, 19], 120, 700)];
  const farOptions = {width: 64, height: 64, crop: {x: 1300, y: 1300, width: 1, height: 1}};
  assert.deepEqual(renderJournal(farPlate, far, farOptions).pixels, oracle(farPlate, far, farOptions), 'large-coordinate BigInt fallback');
});

function decodeIndependent(png) {
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  const buffer = Buffer.from(png), idat = [];
  let width, height, p = 8;
  while (p < buffer.length) {
    const length = buffer.readUInt32BE(p), type = buffer.toString('ascii', p + 4, p + 8);
    let crc = 0xffffffff;
    for (const value of buffer.subarray(p + 4, p + 8 + length)) {
      crc ^= value;
      for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
    assert.equal((crc ^ 0xffffffff) >>> 0, buffer.readUInt32BE(p + 8 + length));
    if (type === 'IHDR') {width = buffer.readUInt32BE(p + 8); height = buffer.readUInt32BE(p + 12); assert.equal(buffer[p + 17], 6);}
    if (type === 'IDAT') idat.push(buffer.subarray(p + 8, p + 8 + length));
    p += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(idat)), pixels = new Uint8Array(width * height * 4);
  assert.equal(raw.length, (width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    assert.equal(raw[y * (width * 4 + 1)], 0);
    pixels.set(raw.subarray(y * (width * 4 + 1) + 1, (y + 1) * (width * 4 + 1)), y * width * 4);
  }
  return {width, height, pixels};
}

test('PNG packaging survives independent inflate, CRC, multiple DEFLATE blocks and deterministic repeat', () => {
  const image = renderJournal(plate, strokes, {width: 400, height: 300});
  const png = encodePNG(image.width, image.height, image.pixels), decoded = decodeIndependent(png);
  assert.equal(decoded.width, image.width); assert.equal(decoded.height, image.height);
  assert.deepEqual(decoded.pixels, image.pixels);
  assert.equal(createHash('sha256').update(png).digest('hex'), createHash('sha256').update(encodePNG(400, 300, image.pixels)).digest('hex'));
});

test('async export yields, reports exact tiles, cancels cleanly and preserves result', async () => {
  let yields = 0; const progress = [];
  const options = {tileWidth: 10, tileHeight: 6, yieldControl: async () => {yields++;}, onProgress: p => progress.push(p)};
  const image = await renderJournalAsync(plate, strokes, options);
  assert.equal(image.hash, renderJournal(plate, strokes).hash);
  assert.equal(progress.length, 20); assert.equal(progress.at(-1).fraction, 1); assert.equal(yields, 20);
  const controller = new AbortController();
  await assert.rejects(renderJournalAsync(plate, strokes, {...options, signal: controller.signal, onProgress: () => controller.abort()}), {name: 'AbortError'});
  await assert.rejects(renderJournalAsync(plate, strokes, {signal: controller.signal}), {name: 'AbortError'});
});

test('full-resolution output and bounded tile iterator preserve seams without independent simulation', () => {
  const p = {width: 128, height: 128, background: [10, 20, 30]};
  const s = [segment(0, 128, 128 * 256, 128, [255, 99, 12], 100, 256)];
  const high = renderJournal(p, s, {width: 4096, height: 4096, tileWidth: 257, tileHeight: 251});
  assert.equal(high.pixels.length, 4096 * 4096 * 4);
  assert.equal(high.stats.segments, 1);
  let coveredPixels = 0;
  for (const tile of iterateRasterTiles(p, s, {width: 4096, height: 4096, tileWidth: 1024, tileHeight: 1024})) {
    coveredPixels += tile.width * tile.height;
    for (let y = 0; y < tile.height; y++) assert.deepEqual(tile.pixels.subarray(y * tile.width * 4, (y + 1) * tile.width * 4),
      high.pixels.subarray(((y + tile.y) * 4096 + tile.x) * 4, ((y + tile.y) * 4096 + tile.x + tile.width) * 4));
  }
  assert.equal(coveredPixels, 4096 * 4096);
});

test('invalid framing, unknown options, excessive memory/work and malformed journals refuse explicitly', () => {
  for (const options of [{width: 40.5}, {width: 80, height: 30}, {crop: {x: 39, y: 0, width: 3, height: 2}},
    {width: 8193}, {width: 8192, height: 6144}, {tileWidth: 0}, {shader: true}]) assert.throws(() => renderJournal(plate, strokes, options));
  assert.throws(() => normalizeExport(plate, {width: 65, height: 65, crop: {x: 0, y: 0, width: 1, height: 1}}), /64/);
  for (const s of [{...strokes[0], alpha: NaN}, {...strokes[0], mode: 'multiply'}, {...strokes[0], width: 0}, {...strokes[0], x0: 2 ** 40}]) assert.throws(() => renderJournal(plate, [s]));
  assert.throws(() => encodePNG(40, 30, new Uint8Array(4)), /RGBA8/);
  const p = {width: 1024, height: 1024, background: [0, 0, 0]};
  const costly = Array.from({length: 20}, () => segment(0, 0, 1024 * 256, 1024 * 256, [255, 255, 255], 100, 16384));
  assert.throws(() => renderJournal(p, costly, {width: 8192, height: 8192}), /Assembled/);
  assert.throws(() => [...iterateRasterTiles(p, costly, {width: 8192, height: 8192})], /work budget/);
});

test('large async preparation and PNG packaging remain cancellable without changing exact bytes', async () => {
  const records = Array.from({length: 2500}, (_, i) => ({...strokes[i % strokes.length]}));
  const stop = new AbortController(); let turns = 0;
  await assert.rejects(renderJournalAsync(plate, records, {signal: stop.signal, yieldControl: async () => {if (++turns === 2) stop.abort();}}), {name: 'AbortError'});
  assert.equal(turns, 2, 'cancellation is processed during journal preparation before tile publication');
  const pixels = new Uint8Array(512 * 512 * 4); pixels.fill(130);
  let packagingYields = 0;
  const png = await encodePNGAsync(512, 512, pixels, {yieldControl: async () => {packagingYields++;}});
  assert(packagingYields > 0);
  assert.deepEqual(png, encodePNG(512, 512, pixels));
  const cancelled = new AbortController();
  await assert.rejects(encodePNGAsync(512, 512, pixels, {signal: cancelled.signal, yieldControl: async () => cancelled.abort()}), {name: 'AbortError'});
});

test('target-frame export binds logical source identity without requiring native preview rasterization', async () => {
  const source = {version: 'fw-composition-intelligence-v3', recipeHash: '0123456789abcdef', tick: 12,
    stateHash: '1111111111111111', environmentHash: '2222222222222222', segmentHash: '3333333333333333'};
  const run = {tick: 12, recipe: plate, iterateSegments: () => strokes.values(), stateReceipt: () => structuredClone(source),
    receipt: () => {throw new Error('Native preview deliberately unavailable');}};
  const exported = await exportArtwork(run, {width: 80, height: 60, tileWidth: 13, tileHeight: 11, yieldControl: async () => {}});
  assert.deepEqual(exported.receipt.source, source);
  assert.equal(exported.receipt.rgbaHash, renderJournal(plate, strokes, {width: 80, height: 60}).hash);
  assert.deepEqual(decodeIndependent(exported.png).pixels, exported.image.pixels);
});

test('excessive tiny-tile indexing refuses before consuming even an empty journal', async () => {
  const p = {width: 128, height: 64, background: [0, 0, 0]};
  const options = {width: 8192, height: 4096, tileWidth: 1, tileHeight: 1};
  let visited = false;
  const journal = {[Symbol.iterator]() { visited = true; return [][Symbol.iterator](); }};
  assert.throws(() => normalizeExport(p, options), /Tile count/);
  assert.throws(() => renderJournal(p, journal, options), /Tile count/);
  assert.throws(() => iterateRasterTiles(p, journal, options).next(), /Tile count/);
  await assert.rejects(renderJournalAsync(p, journal, options), /Tile count/);
  assert.equal(visited, false, 'tile-count preflight precedes journal/index allocation');
  const square = {width: 512, height: 512, background: [0, 0, 0]};
  assert.equal(normalizeExport(square, {width: 256, height: 256, tileWidth: 1, tileHeight: 1}).width, 256);
  assert.throws(() => normalizeExport(square, {width: 257, height: 257, tileWidth: 1, tileHeight: 1}), /Tile count/);
});

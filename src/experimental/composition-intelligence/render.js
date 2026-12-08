// Experimental v3 raster. This contract is deliberately separate from FW-012.
// Geometry is Q8 in world space. Output geometry is rounded to Q8 once, then
// closed capsule coverage and compositing use integer arithmetic only.
export const RASTER_VERSION = 'fw-intelligence-capsule-raster-v1';
export const EXPORT_VERSION = 'fw-intelligence-export-v1';
export const renderLimits = Object.freeze({
  dimension: 8192, assembledPixels: 33554432, tilePixels: 4194304,
  segments: 2000000, tiles: 65536, references: 16000000, coverageTests: 750000000,
  scale: 64, worldDimension: 2048
});
const Q = 256, CHUNK = 4096, STRIDE = 10;
const MAX_SAFE = Number.MAX_SAFE_INTEGER;

function integer(n, lo, hi, name) {
  if (!Number.isSafeInteger(n) || n < lo || n > hi) {
    throw new RangeError(`${name} must be an integer in [${lo}, ${hi}]`);
  }
  return n === 0 ? 0 : n;
}
function rgb(a, name) {
  if (!Array.isArray(a) || a.length !== 3) throw new TypeError(`${name} must contain three RGB bytes`);
  return a.map((x, i) => integer(x, 0, 255, `${name}[${i}]`));
}
function keys(o, allowed, name) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new TypeError(`${name} must be an object`);
  for (const key of Object.keys(o)) if (!allowed.includes(key)) throw new RangeError(`${name}: unknown key ${key}`);
}

export function normalizeExport(plate, options = {}) {
  if (!plate || typeof plate !== 'object') throw new TypeError('A finite plate is required');
  const pw = integer(plate.width, 1, renderLimits.worldDimension, 'plate.width');
  const ph = integer(plate.height, 1, renderLimits.worldDimension, 'plate.height');
  const background = rgb(plate.background, 'background');
  keys(options, ['width', 'height', 'crop', 'tileWidth', 'tileHeight', 'onProgress', 'signal', 'yieldControl'], 'export options');
  const c = options.crop ?? {x: 0, y: 0, width: pw, height: ph};
  keys(c, ['x', 'y', 'width', 'height'], 'crop');
  const crop = {
    x: integer(c.x, 0, pw - 1, 'crop.x'), y: integer(c.y, 0, ph - 1, 'crop.y'),
    width: integer(c.width, 1, pw, 'crop.width'), height: integer(c.height, 1, ph, 'crop.height')
  };
  if (crop.x + crop.width > pw || crop.y + crop.height > ph) throw new RangeError('Crop leaves the simulated finite plate');
  const width = integer(options.width ?? crop.width, 1, renderLimits.dimension, 'output width');
  const height = integer(options.height ?? crop.height, 1, renderLimits.dimension, 'output height');
  if (width * crop.height !== height * crop.width) throw new RangeError('Output and crop must have the same aspect ratio');
  if (width > crop.width * renderLimits.scale) throw new RangeError('Output magnification exceeds 64×');
  const tileWidth = integer(options.tileWidth ?? 256, 1, 2048, 'tileWidth');
  const tileHeight = integer(options.tileHeight ?? 256, 1, 2048, 'tileHeight');
  if (tileWidth * tileHeight > renderLimits.tilePixels) throw new RangeError('Tile exceeds the raster memory budget');
  if (Math.ceil(width / tileWidth) * Math.ceil(height / tileHeight) > renderLimits.tiles) {
    throw new RangeError('Tile count exceeds 65,536; increase tile dimensions before allocating the spatial index');
  }
  return {width, height, crop, tileWidth, tileHeight, background, plateWidth: pw, plateHeight: ph};
}

export function hashPixels(bytes) {
  let hi = 0xcbf29ce4, lo = 0x84222325;
  for (const b of bytes) {
    lo = (lo ^ b) >>> 0;
    const product = lo * 435;
    hi = (Math.imul(hi, 435) + (lo << 8) + Math.floor(product / 4294967296)) >>> 0;
    lo = product >>> 0;
  }
  return hi.toString(16).padStart(8, '0') + lo.toString(16).padStart(8, '0');
}

function geometry(stroke, frame, index) {
  if (!stroke || typeof stroke !== 'object') throw new TypeError(`Segment ${index} must be an object`);
  const wx = frame.plateWidth * Q, wy = frame.plateHeight * Q;
  const x0 = integer(stroke.x0, -wx, 2 * wx, `segment ${index} x0`);
  const y0 = integer(stroke.y0, -wy, 2 * wy, `segment ${index} y0`);
  const x1 = integer(stroke.x1, -wx, 2 * wx, `segment ${index} x1`);
  const y1 = integer(stroke.y1, -wy, 2 * wy, `segment ${index} y1`);
  const diameter = integer(stroke.width, 1, 64 * Q, `segment ${index} width`);
  const alpha = integer(stroke.alpha, 0, 255, `segment ${index} alpha`);
  if (stroke.mode !== 'over' && stroke.mode !== 'erase') throw new RangeError(`Segment ${index}: unknown compositing mode`);
  const color = rgb(stroke.color, `segment ${index} color`);
  const ink = stroke.mode === 'erase' ? frame.background : color;
  // Half-up ties toward +infinity, including negative off-crop coordinates.
  const map = n => Math.floor((n * frame.width + frame.crop.width / 2) / frame.crop.width);
  const ax = 2 * map(x0 - frame.crop.x * Q), ay = 2 * map(y0 - frame.crop.y * Q);
  const bx = 2 * map(x1 - frame.crop.x * Q), by = 2 * map(y1 - frame.crop.y * Q);
  // Doubled Q8 coordinate system keeps a half-diameter exact.
  const radius = Math.max(1, map(diameter));
  const l = Math.max(0, Math.ceil((Math.min(ax, bx) - radius - Q) / (2 * Q)));
  const t = Math.max(0, Math.ceil((Math.min(ay, by) - radius - Q) / (2 * Q)));
  const r = Math.min(frame.width - 1, Math.floor((Math.max(ax, bx) + radius - Q) / (2 * Q)));
  const b = Math.min(frame.height - 1, Math.floor((Math.max(ay, by) + radius - Q) / (2 * Q)));
  return [ax, ay, bx, by, radius, l, t, r, b, (ink[0] | (ink[1] << 8) | (ink[2] << 16) | (alpha << 24)) | 0];
}

function fill(bytes, background) {
  for (let p = 0; p < bytes.length; p += 4) {
    bytes[p] = background[0]; bytes[p + 1] = background[1]; bytes[p + 2] = background[2]; bytes[p + 3] = 255;
  }
}

function coversBig(wx, wy, dx, dy, radius) {
  const x = BigInt(wx), y = BigInt(wy), vx = BigInt(dx), vy = BigInt(dy), rr = BigInt(radius) ** 2n;
  const ll = vx * vx + vy * vy, dot = x * vx + y * vy;
  if (ll === 0n || dot <= 0n) return x * x + y * y <= rr;
  if (dot >= ll) return (x - vx) ** 2n + (y - vy) ** 2n <= rr;
  const cross = x * vy - y * vx;
  return cross * cross <= rr * ll;
}

function paintGeometry(bytes, frame, tile, g, offset = 0, stats = null) {
  const ax = g[offset], ay = g[offset + 1], dx = g[offset + 2] - ax, dy = g[offset + 3] - ay;
  const radius = g[offset + 4], color = g[offset + 9], alpha = color >>> 24;
  if (alpha === 0) return;
  const l = Math.max(tile.x, g[offset + 5]), t = Math.max(tile.y, g[offset + 6]);
  const r = Math.min(tile.x + tile.width - 1, g[offset + 7]), b = Math.min(tile.y + tile.height - 1, g[offset + 8]);
  if (l > r || t > b) return;
  const rr = radius * radius, ll = dx * dx + dy * dy;
  const unsafe = !Number.isSafeInteger(ll) || Math.max(Math.abs(ax), Math.abs(ay), Math.abs(dx), Math.abs(dy)) > 33554431;
  const red = color & 255, green = (color >>> 8) & 255, blue = (color >>> 16) & 255, inverse = 255 - alpha;
  if (stats) stats.coverageTests += (r - l + 1) * (b - t + 1);
  for (let y = t; y <= b; y++) {
    const wy = (2 * y + 1) * Q - ay;
    let p = ((y - tile.y) * tile.width + l - tile.x) * 4;
    for (let x = l; x <= r; x++, p += 4) {
      const wx = (2 * x + 1) * Q - ax;
      let covered;
      if (unsafe) covered = coversBig(wx, wy, dx, dy, radius);
      else {
        const dot = wx * dx + wy * dy;
        if (ll === 0 || dot <= 0) covered = wx * wx + wy * wy <= rr;
        else if (dot >= ll) covered = (wx - dx) ** 2 + (wy - dy) ** 2 <= rr;
        else {
          const cross = wx * dy - wy * dx, lhs = cross * cross, rhs = rr * ll;
          covered = lhs <= MAX_SAFE && rhs <= MAX_SAFE
            ? lhs <= rhs : BigInt(cross) ** 2n <= BigInt(radius) ** 2n * BigInt(ll);
        }
      }
      if (!covered) continue;
      bytes[p] = Math.floor((red * alpha + bytes[p] * inverse + 127) / 255);
      bytes[p + 1] = Math.floor((green * alpha + bytes[p + 1] * inverse + 127) / 255);
      bytes[p + 2] = Math.floor((blue * alpha + bytes[p + 2] * inverse + 127) / 255);
    }
  }
}

function assertAssembly(frame) {
  if (frame.width * frame.height > renderLimits.assembledPixels) {
    throw new RangeError('Assembled image exceeds 33,554,432 pixels; use tile iteration or reduce output dimensions');
  }
}

// Incremental native preview cache. Appending changes only this raster view;
// neither journal nor simulation is mutated. Snapshot buffers are detached.
export function createRaster(plate, options = {}) {
  const frame = normalizeExport(plate, options); assertAssembly(frame);
  const pixels = new Uint8Array(frame.width * frame.height * 4); fill(pixels, frame.background);
  let count = 0;
  const stats = {coverageTests: 0, segments: 0, tiles: 1, rasterBytes: pixels.byteLength};
  const tile = {x: 0, y: 0, width: frame.width, height: frame.height};
  return {
    append(journal) {
      if (!journal || typeof journal[Symbol.iterator] !== 'function') throw new TypeError('Ordered segment iterable required');
      for (const s of journal) {
        if (count >= renderLimits.segments) throw new RangeError('Raster segment budget exceeded');
        const g = geometry(s, frame, count);
        const area = Math.max(0, g[7] - g[5] + 1) * Math.max(0, g[8] - g[6] + 1);
        if (stats.coverageTests + area > renderLimits.coverageTests) throw new RangeError('Raster coverage work budget exceeded');
        paintGeometry(pixels, frame, tile, g, 0, stats); count++; stats.segments = count;
      }
      return this;
    },
    pixels() { return pixels.slice(); },
    image() { return {version: RASTER_VERSION, width: frame.width, height: frame.height, pixels: pixels.slice(), hash: hashPixels(pixels), stats: {...stats}, frame}; },
    get count() { return count; },
    get bytes() { return pixels.byteLength; }
  };
}

function* prepareWork(plate, journal, options) {
  const frame = normalizeExport(plate, options), chunks = [];
  if (!journal || typeof journal[Symbol.iterator] !== 'function') throw new TypeError('Ordered segment iterable required');
  const columns = Math.ceil(frame.width / frame.tileWidth), rows = Math.ceil(frame.height / frame.tileHeight);
  const counts = new Uint32Array(columns * rows);
  let count = 0, references = 0, coverageTests = 0;
  for (const stroke of journal) {
    if (count >= renderLimits.segments) throw new RangeError('Raster segment budget exceeded');
    const g = geometry(stroke, frame, count);
    const chunk = Math.floor(count / CHUNK), at = (count % CHUNK) * STRIDE;
    if (!chunks[chunk]) chunks[chunk] = new Int32Array(CHUNK * STRIDE);
    chunks[chunk].set(g, at); count++;
    if ((count & 2047) === 0) yield;
    if (g[5] > g[7] || g[6] > g[8] || (g[9] >>> 24) === 0) continue;
    coverageTests += (g[7] - g[5] + 1) * (g[8] - g[6] + 1);
    if (coverageTests > renderLimits.coverageTests) throw new RangeError('Raster coverage work budget exceeded');
    const left = Math.floor(g[5] / frame.tileWidth), right = Math.floor(g[7] / frame.tileWidth);
    const top = Math.floor(g[6] / frame.tileHeight), bottom = Math.floor(g[8] / frame.tileHeight);
    references += (right - left + 1) * (bottom - top + 1);
    if (references > renderLimits.references) throw new RangeError('Raster spatial index budget exceeded; increase tile size');
    for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) counts[y * columns + x]++;
  }
  const starts = new Uint32Array(counts.length + 1);
  for (let i = 0; i < counts.length; i++) starts[i + 1] = starts[i] + counts[i];
  const indices = new Uint32Array(references), cursors = starts.slice(0, -1);
  // Stable insertion in original journal order retains noncommutative alpha/erase.
  for (let i = 0; i < count; i++) {
    if (i > 0 && (i & 4095) === 0) yield;
    const g = chunks[Math.floor(i / CHUNK)], at = (i % CHUNK) * STRIDE;
    if (g[at + 5] > g[at + 7] || g[at + 6] > g[at + 8] || (g[at + 9] >>> 24) === 0) continue;
    const left = Math.floor(g[at + 5] / frame.tileWidth), right = Math.floor(g[at + 7] / frame.tileWidth);
    const top = Math.floor(g[at + 6] / frame.tileHeight), bottom = Math.floor(g[at + 8] / frame.tileHeight);
    for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) indices[cursors[y * columns + x]++] = i;
  }
  const stats = {
    segments: count, tiles: counts.length, references, coverageTests,
    geometryBytes: chunks.length * CHUNK * STRIDE * 4,
    indexBytes: indices.byteLength + starts.byteLength + counts.byteLength + cursors.byteLength,
    maxTileBytes: Math.min(frame.width, frame.tileWidth) * Math.min(frame.height, frame.tileHeight) * 4
  };
  return {frame, chunks, starts, indices, columns, stats};
}

function prepare(plate, journal, options) {
  const work = prepareWork(plate, journal, options);
  let result;
  do { result = work.next(); } while (!result.done);
  return result.value;
}
async function prepareAsync(plate, journal, options, yieldControl) {
  const work = prepareWork(plate, journal, options);
  for (;;) {
    cancelled(options.signal);
    const result = work.next();
    if (result.done) return result.value;
    await yieldControl();
  }
}
async function hashPixelsAsync(bytes, options, yieldControl) {
  let hi = 0xcbf29ce4, lo = 0x84222325;
  for (let i = 0; i < bytes.length; i++) {
    if (i > 0 && (i & 1048575) === 0) { await yieldControl(); cancelled(options.signal); }
    lo = (lo ^ bytes[i]) >>> 0;
    const product = lo * 435;
    hi = (Math.imul(hi, 435) + (lo << 8) + Math.floor(product / 4294967296)) >>> 0;
    lo = product >>> 0;
  }
  return hi.toString(16).padStart(8, '0') + lo.toString(16).padStart(8, '0');
}
function rasterTile(prepared, id) {
  const {frame, chunks, starts, indices, columns} = prepared;
  const x = (id % columns) * frame.tileWidth, y = Math.floor(id / columns) * frame.tileHeight;
  const tile = {x, y, width: Math.min(frame.tileWidth, frame.width - x), height: Math.min(frame.tileHeight, frame.height - y)};
  const pixels = new Uint8Array(tile.width * tile.height * 4); fill(pixels, frame.background);
  for (let n = starts[id]; n < starts[id + 1]; n++) {
    const i = indices[n];
    paintGeometry(pixels, frame, tile, chunks[Math.floor(i / CHUNK)], (i % CHUNK) * STRIDE);
  }
  return {...tile, pixels};
}

export function* iterateRasterTiles(plate, journal, options = {}) {
  const prepared = prepare(plate, journal, options);
  for (let id = 0; id < prepared.stats.tiles; id++) yield rasterTile(prepared, id);
}

function assembleTile(output, width, tile) {
  for (let y = 0; y < tile.height; y++) {
    output.set(tile.pixels.subarray(y * tile.width * 4, (y + 1) * tile.width * 4), ((y + tile.y) * width + tile.x) * 4);
  }
}
function completeImage(prepared, pixels, pixelHash = hashPixels(pixels)) {
  return {version: RASTER_VERSION, width: prepared.frame.width, height: prepared.frame.height, pixels,
    hash: pixelHash, frame: prepared.frame,
    stats: {...prepared.stats, assembledBytes: pixels.byteLength}};
}

export function renderJournal(plate, journal, options = {}) {
  const frame = normalizeExport(plate, options); assertAssembly(frame);
  const prepared = prepare(plate, journal, options), pixels = new Uint8Array(frame.width * frame.height * 4);
  for (let id = 0; id < prepared.stats.tiles; id++) assembleTile(pixels, frame.width, rasterTile(prepared, id));
  return completeImage(prepared, pixels);
}

function cancelled(signal) {
  if (signal?.aborted) { const e = new Error('Export cancelled before publication'); e.name = 'AbortError'; throw e; }
}
export async function renderJournalAsync(plate, journal, options = {}) {
  cancelled(options.signal);
  const frame = normalizeExport(plate, options); assertAssembly(frame);
  const yieldControl = options.yieldControl ?? (() => new Promise(resolve => setTimeout(resolve, 0)));
  await yieldControl(); cancelled(options.signal);
  const prepared = await prepareAsync(plate, journal, options, yieldControl), pixels = new Uint8Array(frame.width * frame.height * 4);
  for (let id = 0; id < prepared.stats.tiles; id++) {
    cancelled(options.signal);
    assembleTile(pixels, frame.width, rasterTile(prepared, id));
    options.onProgress?.({completed: id + 1, total: prepared.stats.tiles, fraction: (id + 1) / prepared.stats.tiles});
    if (id + 1 < prepared.stats.tiles) await yieldControl();
  }
  cancelled(options.signal);
  return completeImage(prepared, pixels, await hashPixelsAsync(pixels, options, yieldControl));
}

const CRC_TABLE = Uint32Array.from({length: 256}, (_, n) => {
  for (let bit = 0; bit < 8; bit++) n = (n & 1) ? (0xedb88320 ^ (n >>> 1)) : n >>> 1;
  return n >>> 0;
});
function u32(bytes, offset, n) { bytes[offset] = n >>> 24; bytes[offset + 1] = n >>> 16; bytes[offset + 2] = n >>> 8; bytes[offset + 3] = n; }
function finishChunk(bytes, offset, type, length) {
  u32(bytes, offset, length);
  for (let i = 0; i < 4; i++) bytes[offset + 4 + i] = type.charCodeAt(i);
  let crc = 0xffffffff;
  for (let i = offset + 4; i < offset + 8 + length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 255] ^ (crc >>> 8);
  u32(bytes, offset + 8 + length, (crc ^ 0xffffffff) >>> 0);
}

// One final allocation, no JS byte arrays, spreads or duplicate raw scanlines.
// Stored DEFLATE packaging is deterministic; the decoded RGBA identity is truth.
function* encodePNGWork(width, height, pixels) {
  integer(width, 1, renderLimits.dimension, 'PNG width'); integer(height, 1, renderLimits.dimension, 'PNG height');
  if (width * height > renderLimits.assembledPixels) throw new RangeError('PNG assembled pixel budget exceeded');
  if (!(pixels instanceof Uint8Array) || pixels.length !== width * height * 4) throw new RangeError('PNG requires exact RGBA8 buffer');
  const rowLength = width * 4 + 1, rawLength = rowLength * height;
  const blocks = Math.ceil(rawLength / 65535), zLength = rawLength + blocks * 5 + 6;
  const png = new Uint8Array(zLength + 57);
  png.set([137, 80, 78, 71, 13, 10, 26, 10]);
  u32(png, 16, width); u32(png, 20, height); png[24] = 8; png[25] = 6; finishChunk(png, 8, 'IHDR', 13);
  let out = 41, raw = 0, a = 1, b = 0, block = 0;
  png[out++] = 0x78; png[out++] = 0x01;
  while (raw < rawLength) {
    const length = Math.min(65535, rawLength - raw), inverse = (~length) & 65535;
    png[out++] = raw + length === rawLength ? 1 : 0;
    png[out++] = length & 255; png[out++] = length >>> 8;
    png[out++] = inverse & 255; png[out++] = inverse >>> 8;
    for (let i = 0; i < length; i++, raw++) {
      const position = raw % rowLength, y = Math.floor(raw / rowLength);
      const value = position === 0 ? 0 : pixels[y * width * 4 + position - 1];
      png[out++] = value; a += value; b += a;
      if ((i & 4095) === 4095) { a %= 65521; b %= 65521; }
    }
    a %= 65521; b %= 65521;
    if ((++block & 7) === 0 && raw < rawLength) yield;
  }
  u32(png, out, ((b << 16) | a) >>> 0);
  finishChunk(png, 33, 'IDAT', zLength); finishChunk(png, 45 + zLength, 'IEND', 0);
  return png;
}

export function encodePNG(width, height, pixels) {
  const work = encodePNGWork(width, height, pixels);
  let result;
  do { result = work.next(); } while (!result.done);
  return result.value;
}
export async function encodePNGAsync(width, height, pixels, options = {}) {
  const work = encodePNGWork(width, height, pixels);
  const yieldControl = options.yieldControl ?? (() => new Promise(resolve => setTimeout(resolve, 0)));
  for (;;) {
    cancelled(options.signal);
    const result = work.next();
    if (result.done) return result.value;
    await yieldControl();
  }
}
export async function exportArtwork(run, options = {}) {
  if (!run || typeof run.iterateSegments !== 'function' || typeof run.receipt !== 'function') throw new TypeError('A v3 global simulation runner is required');
  const tick = run.tick, recipe = run.recipe, source = typeof run.stateReceipt === 'function' ? run.stateReceipt() : run.receipt();
  const image = await renderJournalAsync(recipe, run.iterateSegments(), options);
  if (run.tick !== tick) throw new Error('Simulation advanced during export; pause it and export again');
  const png = await encodePNGAsync(image.width, image.height, image.pixels, options);
  cancelled(options.signal);
  const receipt = {version: EXPORT_VERSION, classification: 'Experimental v3; global simulation followed by exact tiled CPU raster',
    rasterVersion: RASTER_VERSION, source, recipe, targetTick: tick, width: image.width, height: image.height,
    crop: image.frame.crop, background: image.frame.background, rgbaHash: image.hash, pngBytes: png.length};
  return {png, receipt, image};
}

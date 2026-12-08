import { createRaster } from './render.js';

/** A separate, explicitly versioned finite-plate model. No legacy recipe is reinterpreted. */
export const VERSION = 'fw-composition-intelligence-v3';
export const limits = Object.freeze({ width: 2048, height: 2048, pixels: 2097152, ticks: 4096, agents: 8192,
  work: 12000000, fieldWork: 250000000, environmentWork: 80000000, environmentCells: 131072,
  fields: 32, materials: 16, palette: 16, emitters: 128, commands: 2048, births: 500000,
  segments: 2000000, paint: 4096, recipeBytes: 1048576 });
export const TYPES = Object.freeze(['flow', 'vortex', 'radial', 'fault', 'quantize', 'wave', 'trail', 'curl', 'ridge', 'resource', 'population']);
export const MODES = Object.freeze(['ink', 'filament', 'dust', 'shard', 'erase', 'root', 'hypha', 'sediment', 'fracture']);
export const SHAPES = Object.freeze(['point', 'line', 'box', 'ring']);
export const COMMANDS = Object.freeze(['field-strength', 'field-x', 'field-y', 'field-weight', 'emitter-x', 'emitter-y', 'emitter-rate', 'palette-shift', 'freeze', 'palette-r', 'palette-g', 'palette-b', 'material-trail', 'material-nutrient', 'material-crowd', 'material-foreign', 'material-branch', 'environment-decay', 'environment-diffusion', 'environment-regeneration', 'environment-windX', 'environment-windY']);
const Q = 256, MAX_CHANNEL = 4095, CHUNK = 4096;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const div = (a, b) => Math.trunc(a / b);
const copy = value => JSON.parse(JSON.stringify(value));
function int(v, min, max, label) { if (!Number.isSafeInteger(v) || v < min || v > max) throw new RangeError(`${label} must be an integer in [${min},${max}]`); return v === 0 ? 0 : v; }
function object(v, label) { if (!v || typeof v !== 'object' || Array.isArray(v)) throw new TypeError(`${label} must be an object`); return v; }
function only(v, keys, label) { object(v, label); for (const key of Object.keys(v)) if (!keys.includes(key)) throw new RangeError(`${label}: unknown key ${key}`); }
function list(v, min, max, label) { if (!Array.isArray(v) || v.length < min || v.length > max) throw new RangeError(`${label} length outside limits`); return v; }
function choice(v, choices, label) { if (!choices.includes(v)) throw new RangeError(`Unknown ${label}: ${v}`); return v; }
const rgb = (v, label) => list(v, 3, 3, label).map(n => int(n, 0, 255, label));
const DEFAULT_ENV = Object.freeze({ cellSize: 8, decay: 1, diffusion: 24, regeneration: 1, nutrient: 160, erosion: 0, windX: 0, windY: 0 });

export function normalize(input) {
  only(input, ['version', 'title', 'seed', 'width', 'height', 'ticks', 'capacity', 'segmentCapacity', 'background', 'palette', 'materials', 'fields', 'emitters', 'environment', 'commands', 'lineage'], 'recipe');
  if (input.version !== VERSION) throw new RangeError('Unsupported recipe version; v1/v2 and historical recipes require explicit re-authoring, not an automatic migration');
  if (typeof input.title !== 'string' || !input.title.trim() || input.title.length > 120) throw new RangeError('Invalid title');
  const width = int(input.width, 64, limits.width, 'width'), height = int(input.height, 64, limits.height, 'height');
  const ticks = int(input.ticks, 1, limits.ticks, 'ticks'), capacity = int(input.capacity, 1, limits.agents, 'capacity');
  const segmentCapacity = int(input.segmentCapacity ?? 1000000, 16, limits.segments, 'segmentCapacity');
  if (width * height > limits.pixels || capacity * ticks > limits.work) throw new RangeError('Pixel or agent-tick resource budget exceeded');
  if (segmentCapacity < capacity * 2) throw new RangeError('Segment capacity must reserve two segments per active agent for one atomic tick');
  const palette = list(input.palette, 2, limits.palette, 'palette').map((c, i) => rgb(c, `palette ${i}`));
  const materials = list(input.materials, 1, limits.materials, 'materials').map(m => {
    only(m, ['mode', 'memory', 'speed', 'life', 'alpha', 'branch', 'color', 'width', 'lut', 'population', 'trail', 'nutrient', 'crowd', 'foreign', 'deposit', 'consume', 'reinforce', 'erosion', 'metabolism', 'reconnect', 'maxGeneration', 'branchSpread', 'nextMaterial'], 'material');
    const n = { mode: choice(m.mode, MODES, 'material mode'), memory: int(m.memory, 0, 256, 'memory'), speed: int(m.speed, 16, 1024, 'speed'), life: int(m.life, 1, limits.ticks, 'life'), alpha: int(m.alpha, 1, 255, 'alpha'), branch: int(m.branch, 0, 1000, 'branch'), color: int(m.color, 0, palette.length - 1, 'color'), width: int(m.width, 1, 12, 'mark width'), lut: list(m.lut, 4, 4, 'age LUT').map(v => int(v, 0, 255, 'LUT')), population: int(m.population ?? 0, 0, 3, 'population') };
    for (const k of ['trail', 'nutrient', 'crowd', 'foreign']) n[k] = int(m[k] ?? 0, -256, 256, `material ${k}`);
    for (const [k, value] of [['deposit', 12], ['consume', 0], ['reinforce', 12], ['erosion', 0], ['metabolism', 0]]) n[k] = int(m[k] ?? value, 0, 64, `material ${k}`);
    n.reconnect = int(m.reconnect ?? 0, 0, 32, 'reconnect'); n.maxGeneration = int(m.maxGeneration ?? 4, 0, 8, 'maxGeneration'); n.branchSpread = int(m.branchSpread ?? 112, 16, 256, 'branchSpread'); n.nextMaterial = int(m.nextMaterial ?? -1, -1, input.materials.length - 1, 'nextMaterial');
    return n;
  });
  let strokeCount = 0;
  const fields = list(input.fields, 1, limits.fields, 'fields').map((f, index) => {
    only(f, ['type', 'x', 'y', 'strength', 'radius', 'period', 'dx', 'dy', 'mask', 'maskShape', 'start', 'end', 'parent', 'blend', 'weight', 'scale', 'population', 'channel', 'paint'], 'field');
    const mask = list(f.mask, 4, 4, 'mask').map((v, i) => int(v, 0, i % 2 ? height : width, 'mask'));
    if (mask[0] >= mask[2] || mask[1] >= mask[3]) throw new RangeError('Empty field mask');
    const start = int(f.start, 0, ticks, 'field start'), end = int(f.end, start, ticks, 'field end');
    const paint = list(f.paint ?? [], 0, 512, 'paint strokes').map(s => { only(s, ['x', 'y', 'radius', 'value'], 'paint stroke'); return { x: int(s.x, 0, width - 1, 'brush x'), y: int(s.y, 0, height - 1, 'brush y'), radius: int(s.radius, 1, 512, 'brush radius'), value: int(s.value, -256, 256, 'brush value') }; });
    strokeCount += paint.length;
    return { type: choice(f.type, TYPES, 'field type'), x: int(f.x, 0, width - 1, 'field x'), y: int(f.y, 0, height - 1, 'field y'), strength: int(f.strength, -1024, 1024, 'field strength'), radius: int(f.radius, 1, 4096, 'radius'), period: int(f.period, 4, 4096, 'period'), dx: int(f.dx, -256, 256, 'direction x'), dy: int(f.dy, -256, 256, 'direction y'), mask, maskShape: choice(f.maskShape ?? 'rect', ['rect', 'ellipse'], 'mask shape'), start, end, parent: int(f.parent ?? -1, -1, index - 1, 'parent field'), blend: choice(f.blend ?? 'add', ['add', 'mix', 'rotate'], 'blend'), weight: int(f.weight ?? 256, 0, 256, 'field weight'), scale: int(f.scale ?? 1, 1, 16, 'field scale'), population: int(f.population ?? -1, -1, 3, 'field population'), channel: int(f.channel ?? 0, 0, 3, 'field channel'), paint };
  });
  if (strokeCount > limits.paint || capacity * ticks * fields.length > limits.fieldWork) throw new RangeError('Paint or field-evaluation resource budget exceeded');
  const emitters = list(input.emitters, 1, limits.emitters, 'emitters').map(e => {
    only(e, ['shape', 'x', 'y', 'dx', 'dy', 'spread', 'vx', 'vy', 'rate', 'start', 'end', 'material', 'population'], 'emitter');
    const start = int(e.start, 0, ticks, 'emitter start');
    return { shape: choice(e.shape, SHAPES, 'emitter shape'), x: int(e.x, 0, width - 1, 'emitter x'), y: int(e.y, 0, height - 1, 'emitter y'), dx: int(e.dx, -width, width, 'emitter dx'), dy: int(e.dy, -height, height, 'emitter dy'), spread: int(e.spread, 0, 128, 'spread'), vx: int(e.vx, -1024, 1024, 'launch x'), vy: int(e.vy, -1024, 1024, 'launch y'), rate: int(e.rate, 0, 64, 'birth rate'), start, end: int(e.end, start, ticks, 'emitter end'), material: int(e.material, 0, materials.length - 1, 'material reference'), population: int(e.population ?? -1, -1, 3, 'emitter population') };
  });
  const suppliedEnv = input.environment ?? {};
  only(suppliedEnv, Object.keys(DEFAULT_ENV), 'environment');
  const environment = {};
  for (const [k, value] of Object.entries(DEFAULT_ENV)) environment[k] = k === 'cellSize' ? choice(suppliedEnv[k] ?? value, [4, 8, 16, 32], 'environment cell size') : int(suppliedEnv[k] ?? value, k.startsWith('wind') ? -256 : 0, k === 'nutrient' ? MAX_CHANNEL : 256, `environment ${k}`);
  const cells = Math.ceil(width / environment.cellSize) * Math.ceil(height / environment.cellSize);
  if (cells > limits.environmentCells || cells * ticks > limits.environmentWork) throw new RangeError('Environmental grid resource budget exceeded; increase cellSize');
  const commandIds = new Set();
  const commands = list(input.commands ?? [], 0, limits.commands, 'commands').map(c => {
    only(c, ['id', 'tick', 'type', 'target', 'value'], 'command');
    const id = int(c.id, 0, 0x7fffffff, 'command id'); if (commandIds.has(id)) throw new RangeError('Duplicate command id'); commandIds.add(id);
    const type = choice(c.type, COMMANDS, 'command type');
    const [pool, key, min, max] = commandSpec(type, { width, height, fields, emitters, materials, palette });
    return { id, tick: int(c.tick, 0, ticks - 1, 'command tick'), type, target: int(c.target, 0, pool - 1, 'command target'), value: int(c.value, min, max, `command ${key}`) };
  }).sort((a, b) => a.tick - b.tick || a.id - b.id);
  const worstRates = emitters.map(e => e.rate); for (const c of commands) if (c.type === 'emitter-rate') worstRates[c.target] = Math.max(worstRates[c.target], c.value);
  if (worstRates.reduce((s, n) => s + n, 0) * ticks > limits.births * 4) throw new RangeError('Emitter attempt resource budget exceeded');
  let lineage = null;
  if (input.lineage != null) {
    const l = input.lineage; only(l, ['parents', 'seed', 'method', 'operations'], 'lineage');
    const parents = list(l.parents, 1, 8, 'lineage parents').map(p => { if (typeof p !== 'string' || !/^[a-f0-9]{16}$/.test(p)) throw new RangeError('Invalid parent hash'); return p; });
    if (new Set(parents).size !== parents.length) throw new RangeError('Duplicate lineage parents');
    if (typeof l.method !== 'string' || !l.method || l.method.length > 80) throw new RangeError('Invalid lineage method');
    const operations = list(l.operations, 1, 128, 'lineage operations').map(v => { if (typeof v !== 'string' || !v || v.length > 400) throw new RangeError('Invalid lineage operation'); return v; });
    lineage = { parents, seed: int(l.seed, 0, 0xffffffff, 'lineage seed'), method: l.method, operations };
  }
  return { version: VERSION, title: input.title, seed: int(input.seed, 0, 0xffffffff, 'seed'), width, height, ticks, capacity, segmentCapacity, background: rgb(input.background, 'background'), palette, materials, fields, emitters, environment, commands, lineage };
}

function commandSpec(type, r) {
  const hyphen = type.indexOf('-'), group = type.slice(0, hyphen), key = type.slice(hyphen + 1);
  if (group === 'field') return [r.fields.length, key, key === 'strength' ? -1024 : 0, key === 'x' ? r.width - 1 : key === 'y' ? r.height - 1 : key === 'weight' ? 256 : 1024];
  if (group === 'emitter') return [r.emitters.length, key, 0, key === 'x' ? r.width - 1 : key === 'y' ? r.height - 1 : 64];
  if (group === 'material') return [r.materials.length, key, key === 'branch' ? 0 : -256, key === 'branch' ? 1000 : 256];
  if (group === 'environment') return [1, key, key.startsWith('wind') ? -256 : 0, 256];
  if (group === 'palette' && key !== 'shift') return [r.palette.length, key, 0, 255];
  return [1, key, 0, type === 'freeze' ? 1 : r.palette.length - 1];
}

class Digest {
  constructor() { this.hi = 0xcbf29ce4; this.lo = 0x84222325; }
  byte(b) { this.lo = (this.lo ^ b) >>> 0; const p = this.lo * 435; this.hi = (Math.imul(this.hi, 435) + (this.lo << 8) + Math.floor(p / 4294967296)) >>> 0; this.lo = p >>> 0; return this; }
  word(v) { v >>>= 0; this.byte(v & 255).byte((v >>> 8) & 255).byte((v >>> 16) & 255).byte(v >>> 24); return this; }
  string(s) { for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); this.byte(c & 255).byte(c >>> 8); } return this; }
  value() { return this.hi.toString(16).padStart(8, '0') + this.lo.toString(16).padStart(8, '0'); }
}
export function hash(bytes) { const d = new Digest(); for (const b of bytes) d.byte(b); return d.value(); }
export const recipeHash = recipe => new Digest().string(JSON.stringify(normalize(recipe))).value();
export function parse(text) { if (typeof text !== 'string' || text.length > limits.recipeBytes) throw new RangeError('Recipe input exceeds limit'); return normalize(JSON.parse(text)); }

export function compileRamp(input, spec) {
  const r = normalize(input); only(spec, ['type', 'target', 'start', 'end', 'stride', 'value'], 'ramp');
  const type = choice(spec.type, COMMANDS.filter(t => !['freeze', 'palette-shift'].includes(t)), 'numeric ramp type');
  const [count, key, min, max] = commandSpec(type, r), target = int(spec.target, 0, count - 1, 'ramp target');
  const start = int(spec.start, 0, r.ticks - 2, 'ramp start'), end = int(spec.end, start + 1, r.ticks - 1, 'ramp end'), stride = int(spec.stride, 1, end - start, 'ramp stride');
  const value = int(spec.value, min, max, 'ramp endpoint'), group = type.split('-')[0];
  let from = group === 'palette' ? r.palette[target][['r', 'g', 'b'].indexOf(key)] : group === 'environment' ? r.environment[key] : r[`${group}s`][target][key];
  for (const c of r.commands) if (c.type === type && c.target === target) { if (c.tick >= start && c.tick <= end) throw new RangeError('Ramp overlaps existing automation'); if (c.tick < start) from = c.value; }
  const points = []; for (let t = start; t < end; t += stride) points.push(t); points.push(end);
  if (r.commands.length + points.length > limits.commands) throw new RangeError('Ramp exceeds command budget');
  let id = Math.max(-1, ...r.commands.map(c => c.id)) + 1;
  for (const tick of points) r.commands.push({ id: id++, tick, type, target, value: from + div((value - from) * (tick - start), end - start) });
  r.lineage = { parents: [recipeHash(input)], seed: r.seed, method: 'timeline-ramp', operations: [`${type}[${target}] ${from} to ${value}, ticks ${start}..${end}, stride ${stride}`] };
  return normalize(r);
}

export function defaultRecipe(overrides = {}) {
  const width = overrides.width ?? 640, height = overrides.height ?? 480, ticks = overrides.ticks ?? 320;
  return normalize({ version: VERSION, title: 'Ecology of a suspended river', seed: 0x5a17c0de, width, height, ticks, capacity: 2048, segmentCapacity: 1000000,
    background: [9, 14, 20], palette: [[80, 181, 168], [220, 163, 96], [218, 224, 205], [134, 116, 178]],
    materials: [{ mode: 'hypha', memory: 196, speed: 380, life: 260, alpha: 64, branch: 36, color: 0, width: 1, lut: [130, 230, 190, 80], population: 0, nutrient: 160, trail: 32, crowd: -140, consume: 8, reinforce: 20, reconnect: 5, maxGeneration: 4 }, { mode: 'sediment', memory: 210, speed: 300, life: 220, alpha: 38, branch: 4, color: 1, width: 2, lut: [120, 170, 220, 110], population: 1, trail: -32, foreign: -80, deposit: 22, erosion: 0 }],
    fields: [{ type: 'flow', x: div(width, 2), y: div(height, 2), strength: 260, radius: 250, period: 96, dx: 256, dy: -30, mask: [0, 0, width, height], start: 0, end: ticks }, { type: 'vortex', x: div(width * 3, 5), y: div(height, 2), strength: 210, radius: div(Math.min(width, height) * 2, 3), period: 96, dx: 0, dy: 0, mask: [0, 0, width, height], maskShape: 'ellipse', start: 0, end: ticks, parent: 0, weight: 210 }],
    emitters: [{ shape: 'line', x: div(width, 8), y: div(height, 4), dx: 0, dy: div(height, 2), spread: 4, vx: 300, vy: 0, rate: 3, start: 0, end: div(ticks * 2, 3), material: 0 }, { shape: 'line', x: div(width * 7, 8), y: div(height, 3), dx: 0, dy: div(height, 3), spread: 3, vx: -280, vy: 40, rate: 2, start: div(ticks, 5), end: div(ticks * 3, 4), material: 1 }],
    environment: DEFAULT_ENV, commands: [], lineage: null, ...overrides });
}

function mix(n) { n = (n + 0x9e3779b9) >>> 0; n = Math.imul(n ^ (n >>> 16), 0x21f0aaad) >>> 0; n = Math.imul(n ^ (n >>> 15), 0x735a2d97) >>> 0; return (n ^ (n >>> 15)) >>> 0; }
const rand = (seed, a, b, c) => mix((seed ^ Math.imul(a, 0x85ebca6b) ^ Math.imul(b, 0xc2b2ae35) ^ Math.imul(c, 0x27d4eb2f)) >>> 0);
function triangle(n, period) { const v = ((n % period) + period) % period; return v * 2 < period ? div(v * 512, period) - 128 : 384 - div(v * 512, period); }
const DIRECTIONS = [[256, 0], [237, 98], [181, 181], [98, 237], [0, 256], [-98, 237], [-181, 181], [-237, 98], [-256, 0], [-237, -98], [-181, -181], [-98, -237], [0, -256], [98, -237], [181, -181], [237, -98]];

class Journal {
  constructor(capacity) { this.capacity = capacity; this.chunks = []; this.length = 0; this.digest = new Digest(); }
  append(x0, y0, x1, y1, width, color, alpha, erase) {
    if (this.length >= this.capacity) throw new RangeError('Internal journal reservation violated');
    const ci = div(this.length, CHUNK), i = this.length % CHUNK;
    if (!this.chunks[ci]) this.chunks[ci] = { geometry: new Int32Array(CHUNK * 5), style: new Uint8Array(CHUNK * 5) };
    const c = this.chunks[ci], g = i * 5;
    c.geometry[g] = x0; c.geometry[g + 1] = y0; c.geometry[g + 2] = x1; c.geometry[g + 3] = y1; c.geometry[g + 4] = width;
    c.style[g] = color[0]; c.style[g + 1] = color[1]; c.style[g + 2] = color[2]; c.style[g + 3] = alpha; c.style[g + 4] = erase ? 1 : 0;
    this.digest.word(x0).word(y0).word(x1).word(y1).word(width).byte(color[0]).byte(color[1]).byte(color[2]).byte(alpha).byte(erase ? 1 : 0); this.length++;
  }
  *iterate(start = 0, end = this.length) {
    int(start, 0, end, 'segment start'); int(end, start, this.length, 'segment end');
    for (let n = start; n < end; n++) { const c = this.chunks[div(n, CHUNK)], i = (n % CHUNK) * 5; yield { x0: c.geometry[i], y0: c.geometry[i + 1], x1: c.geometry[i + 2], y1: c.geometry[i + 3], width: c.geometry[i + 4], color: [c.style[i], c.style[i + 1], c.style[i + 2]], alpha: c.style[i + 3], mode: c.style[i + 4] ? 'erase' : 'over' }; }
  }
  get bytes() { return this.chunks.length * CHUNK * 25; }
}

function paintedMask(field, gridWidth, gridHeight, cellSize) {
  if (!field.paint.length) return null;
  // Sparse 8x8 blocks reduce Map entries and retain exact cell-centre semantics.
  const base = field.paint.some(p => p.value > 0) ? 0 : 256;
  const columns = Math.ceil(gridWidth / 8), tiles = new Map(); let count = 0;
  const sample = (gx, gy) => tiles.get((gy >>> 3) * columns + (gx >>> 3))?.values[(gy & 7) * 8 + (gx & 7)] ?? base;
  for (const p of field.paint) {
    const minX = clamp(div(p.x - p.radius, cellSize), 0, gridWidth - 1), maxX = clamp(div(p.x + p.radius, cellSize), 0, gridWidth - 1);
    const minY = clamp(div(p.y - p.radius, cellSize), 0, gridHeight - 1), maxY = clamp(div(p.y + p.radius, cellSize), 0, gridHeight - 1);
    const rr = p.radius * p.radius * 4;
    for (let gy = minY; gy <= maxY; gy++) for (let gx = minX; gx <= maxX; gx++) {
      const dx = gx * cellSize * 2 + cellSize - p.x * 2, dy = gy * cellSize * 2 + cellSize - p.y * 2, d = dx * dx + dy * dy;
      if (d > rr) continue;
      const key = (gy >>> 3) * columns + (gx >>> 3), index = (gy & 7) * 8 + (gx & 7);
      let tile = tiles.get(key);
      const previous = tile ? tile.values[index] : base;
      const next = clamp(previous + div(p.value * (rr - d), rr), 0, 256);
      if (next === previous) continue;
      if (!tile) { tile = { values: new Uint16Array(64), count: 0 }; if (base) tile.values.fill(base); tiles.set(key, tile); }
      if (previous === base) { count++; tile.count++; }
      if (next === base) { count--; tile.count--; }
      tile.values[index] = next;
      if (!tile.count) tiles.delete(key);
    }
  }
  return { base, tiles, count, sample, bytes: tiles.size * 128, storageEstimate: tiles.size * 192 };
}

const AGENT_KEYS = ['x', 'y', 'vx', 'vy', 'age', 'material', 'population', 'energy', 'generation', 'transitions', 'id', 'root'];
class Simulation {
  constructor(recipe) {
    this.recipe = recipe; this.r = copy(recipe); this.tick = 0; this.commandIndex = 0; this.frozen = false; this.paletteShift = 0;
    this.nextId = 1; this.activeCount = 0; this.births = 0; this.refusedBirths = 0; this.boundaryBirths = 0; this.branches = 0; this.reconnections = 0; this.retired = 0; this.starved = 0; this.transitions = 0; this.agentSteps = 0; this.erased = 0; this.peakActive = 0;
    this.journal = new Journal(recipe.segmentCapacity); this.raster = null; this.cachedReceipt = null;
    this.a = {}; for (const key of AGENT_KEYS) this.a[key] = new Int32Array(recipe.capacity);
    this.order = new Uint32Array(recipe.capacity); this.nextOrder = new Uint32Array(recipe.capacity);
    this.free = Array.from({ length: recipe.capacity }, (_, i) => recipe.capacity - i - 1);
    this.branchQueue = new Int32Array(recipe.capacity * 8);
    this.gw = Math.ceil(recipe.width / recipe.environment.cellSize); this.gh = Math.ceil(recipe.height / recipe.environment.cellSize); this.cells = this.gw * this.gh;
    this.channels = Array.from({ length: 7 }, () => new Uint16Array(this.cells)); this.channels[1].fill(recipe.environment.nutrient);
    // Memoization only: untouched channels are uniform, so diffusion/decay is a no-op.
    this.channelActive = new Uint8Array(7);
    this.scratch = new Uint16Array(this.cells);
    this.anchorX = new Int32Array(this.cells); this.anchorY = new Int32Array(this.cells); this.anchorRoot = new Uint32Array(this.cells); this.anchorId = new Uint32Array(this.cells); this.anchorPopulation = new Uint8Array(this.cells);
    this.painted = recipe.fields.map(f => paintedMask(f, this.gw, this.gh, recipe.environment.cellSize));
    this.weights = new Int32Array(recipe.fields.length); this.orientation = new Uint32Array(8);
    this.gradientScratch = new Int32Array(2); this.forceScratch = new Int32Array(2); this.responseScratch = new Int32Array(2);
    this.populations = new Uint32Array(4); this.lastRefusal = null;
  }
  cell(x, y) { return div(y, this.r.environment.cellSize) * this.gw + div(x, this.r.environment.cellSize); }
  birth(x, y, vx, vy, material, population, generation = 0, root = 0, energy = 1024) {
    if (x < 0 || y < 0 || x >= this.r.width * Q || y >= this.r.height * Q) { this.boundaryBirths++; return false; }
    if (!this.free.length || this.births >= limits.births) { this.refusedBirths++; return false; }
    const slot = this.free.pop(), id = this.nextId++, a = this.a;
    a.x[slot] = x; a.y[slot] = y; a.vx[slot] = vx; a.vy[slot] = vy; a.age[slot] = 0; a.material[slot] = material; a.population[slot] = population; a.generation[slot] = generation; a.energy[slot] = energy; a.transitions[slot] = 0; a.id[slot] = id; a.root[slot] = root || id;
    this.order[this.activeCount++] = slot; this.births++; this.populations[population]++; this.peakActive = Math.max(this.peakActive, this.activeCount); return true;
  }
  applyCommands() {
    const r = this.r;
    while (this.commandIndex < r.commands.length && r.commands[this.commandIndex].tick === this.tick) {
      const c = r.commands[this.commandIndex++], split = c.type.indexOf('-'), group = c.type.slice(0, split), key = c.type.slice(split + 1);
      if (c.type === 'freeze') this.frozen = c.value === 1;
      else if (c.type === 'palette-shift') this.paletteShift = c.value;
      else if (group === 'palette') r.palette[c.target][['r', 'g', 'b'].indexOf(key)] = c.value;
      else if (group === 'environment') r.environment[key] = c.value;
      else r[`${group}s`][c.target][key] = c.value;
    }
  }
  emit() {
    const r = this.r;
    for (let ei = 0; ei < r.emitters.length; ei++) {
      const e = r.emitters[ei]; if (this.tick < e.start || this.tick >= e.end || !e.rate) continue;
      for (let b = 0; b < e.rate; b++) {
        const h = rand(r.seed, ei + 1, this.tick, b), h2 = mix(h), h3 = mix(h2);
        let x = e.x * Q, y = e.y * Q;
        if (e.shape === 'line') { const t = h & 65535; x += div(e.dx * Q * t, 65535); y += div(e.dy * Q * t, 65535); }
        if (e.shape === 'box') { x += div(e.dx * Q * (h & 65535), 65535); y += div(e.dy * Q * (h2 & 65535), 65535); }
        if (e.shape === 'ring') { const d = DIRECTIONS[h & 15]; x += e.dx * d[0]; y += e.dy * d[1]; }
        if (e.spread) { x += (h2 % (e.spread * Q * 2 + 1)) - e.spread * Q; y += (h3 % (e.spread * Q * 2 + 1)) - e.spread * Q; }
        this.birth(x, y, e.vx, e.vy, e.material, e.population < 0 ? r.materials[e.material].population : e.population);
      }
    }
  }
  sample(channel, gx, gy) { return channel[clamp(gy, 0, this.gh - 1) * this.gw + clamp(gx, 0, this.gw - 1)]; }
  gradient(channel, gx, gy, scale = 1) { const out = this.gradientScratch; out[0] = this.sample(channel, gx + scale, gy) - this.sample(channel, gx - scale, gy); out[1] = this.sample(channel, gx, gy + scale) - this.sample(channel, gx, gy - scale); return out; }
  fieldForce(x, y, population, gx, gy, index) {
    let fx = 0, fy = 0;
    const r = this.r, weights = this.weights;
    for (let fi = 0; fi < r.fields.length; fi++) {
      const f = r.fields[fi], mask = f.mask;
      let weight = f.weight;
      if (this.tick < f.start || this.tick >= f.end || (f.population >= 0 && f.population !== population) || x < mask[0] || x >= mask[2] || y < mask[1] || y >= mask[3]) weight = 0;
      if (weight && f.maskShape === 'ellipse') { const mw = mask[2] - mask[0], mh = mask[3] - mask[1], dx = x * 2 + 1 - mask[0] - mask[2], dy = y * 2 + 1 - mask[1] - mask[3]; if (dx * dx * mh * mh + dy * dy * mw * mw > mw * mw * mh * mh) weight = 0; }
      if (weight && this.painted[fi]) { const p = this.painted[fi]; weight = div(weight * (p.sample(gx, gy)), 256); }
      if (f.parent >= 0) weight = div(weight * weights[f.parent], 256);
      weights[fi] = weight; if (!weight) continue;
      let vx = 0, vy = 0, strength = f.strength;
      const dx = x - f.x, dy = y - f.y, distance = Math.max(Math.abs(dx), Math.abs(dy), 1);
      if (f.type === 'flow') { vx = div(f.dx * strength, 256); vy = div(f.dy * strength, 256); }
      else if (f.type === 'vortex' || f.type === 'radial') {
        if (distance > f.radius) continue;
        const falloff = div((f.radius - distance) * 256, f.radius); strength = div(strength * falloff, 256);
        vx = div((f.type === 'vortex' ? -dy : -dx) * strength, distance); vy = div((f.type === 'vortex' ? dx : -dy) * strength, distance);
      } else if (f.type === 'fault') { const side = dy * f.dx - dx * f.dy < 0 ? -1 : 1; vx = div(f.dx * strength * side, 256); vy = div(f.dy * strength * side, 256); }
      else if (f.type === 'wave') { const wave = triangle(div(x * f.dx + y * f.dy, 256 * f.scale) + this.tick, f.period); vx = div(-f.dy * wave * strength, 32768); vy = div(f.dx * wave * strength, 32768); }
      else if (f.type === 'curl') { vx = div(triangle(div(y - f.y, f.scale) + div(this.tick, 4), f.period) * strength, 128); vy = -div(triangle(div(x - f.x, f.scale) - div(this.tick, 6), f.period) * strength, 128); }
      else if (f.type === 'quantize') {
        const qx = Math.abs(fx) >= Math.abs(fy) ? fx : 0, qy = Math.abs(fy) > Math.abs(fx) ? fy : 0, amount = div(clamp(Math.abs(strength), 0, 256) * weight, 256);
        fx += div((qx - fx) * amount, 256); fy += div((qy - fy) * amount, 256); continue;
      } else {
        const channel = f.type === 'trail' ? this.channels[0] : f.type === 'resource' ? this.channels[1] : f.type === 'ridge' ? this.channels[2] : this.channels[3 + f.channel];
        const gradient = this.gradient(channel, gx, gy, f.scale), sx = gradient[0], sy = gradient[1], norm = Math.abs(sx) + Math.abs(sy) + 32;
        vx = div((f.type === 'ridge' ? -sy : sx) * strength, norm); vy = div((f.type === 'ridge' ? sx : sy) * strength, norm);
      }
      if (f.blend === 'mix') { fx += div((vx - fx) * weight, 256); fy += div((vy - fy) * weight, 256); }
      else if (f.blend === 'rotate') { const turn = div(clamp(vx + vy, -256, 256) * weight, 256), old = fx; fx -= div(fy * turn, 256); fy += div(old * turn, 256); }
      else { fx += div(vx * weight, 256); fy += div(vy * weight, 256); }
      fx = clamp(fx, -4096, 4096); fy = clamp(fy, -4096, 4096);
    }
    this.forceScratch[0] = fx; this.forceScratch[1] = fy; return this.forceScratch;
  }
  response(material, population, gx, gy) {
    let fx = this.r.environment.windX, fy = this.r.environment.windY;
    for (let c = 0; c < 3; c++) {
      const coefficient = c === 0 ? material.trail : c === 1 ? material.nutrient : material.crowd;
      if (!coefficient) continue;
      const channel = this.channels[c < 2 ? c : 3 + population];
      const gradient = this.gradient(channel, gx, gy), dx = gradient[0], dy = gradient[1], norm = Math.abs(dx) + Math.abs(dy) + 32;
      fx += div(dx * coefficient, norm); fy += div(dy * coefficient, norm);
    }
    if (material.foreign) {
      let dx = 0, dy = 0;
      for (let p = 0; p < 4; p++) if (p !== population) { const g = this.gradient(this.channels[3 + p], gx, gy); dx += g[0]; dy += g[1]; }
      const norm = Math.abs(dx) + Math.abs(dy) + 32; fx += div(dx * material.foreign, norm); fy += div(dy * material.foreign, norm);
    }
    if (material.mode === 'sediment' || material.mode === 'fracture') {
      const gradient = this.gradient(this.channels[2], gx, gy), dx = gradient[0], dy = gradient[1], norm = Math.abs(dx) + Math.abs(dy) + 32;
      if (material.mode === 'sediment') { fx -= div(dx * 80, norm); fy += 24 - div(dy * 80, norm); }
      else { fx += div(-dy * 160, norm); fy += div(dx * 160, norm); }
    }
    this.responseScratch[0] = fx; this.responseScratch[1] = fy; return this.responseScratch;
  }
  connection(x, y, population, root, radius) {
    if (!radius) return -1;
    const cellSize = this.r.environment.cellSize, gx = div(x, Q * cellSize), gy = div(y, Q * cellSize), reach = Math.ceil(radius / cellSize), rr = radius * radius * Q * Q;
    let best = -1, bestDistance = rr + 1;
    for (let cy = Math.max(0, gy - reach); cy <= Math.min(this.gh - 1, gy + reach); cy++) for (let cx = Math.max(0, gx - reach); cx <= Math.min(this.gw - 1, gx + reach); cx++) {
      const i = cy * this.gw + cx;
      if (!this.anchorRoot[i] || this.anchorRoot[i] === root || this.anchorPopulation[i] !== population || this.channels[0][i] < 16) continue;
      const dx = this.anchorX[i] - x, dy = this.anchorY[i] - y, distance = dx * dx + dy * dy;
      if (distance <= rr && distance < bestDistance) { best = i; bestDistance = distance; }
    }
    return best;
  }
  mark(slot, material, x0, y0, x1, y1, alpha, width, salt) {
    const r = this.r, a = this.a, erase = material.mode === 'erase';
    const color = r.palette[(material.color + this.paletteShift + ((material.mode === 'dust' || material.mode === 'fracture') ? ((salt >>> 29) & 1) : 0)) % r.palette.length];
    this.journal.append(x0, y0, x1, y1, width, color, alpha, erase); if (erase) this.erased++;
    const x = clamp(div(x1, Q), 0, r.width - 1), y = clamp(div(y1, Q), 0, r.height - 1), index = this.cell(x, y);
    if (erase) {
      const amount = Math.max(material.erosion, div(alpha, 2), 1);
      this.channels[0][index] = Math.max(0, this.channels[0][index] - amount); this.channels[2][index] = Math.max(0, this.channels[2][index] - amount);
      for (let p = 3; p < 7; p++) this.channels[p][index] = Math.max(0, this.channels[p][index] - amount);
    } else {
      if (material.reinforce) { this.channelActive[0] = 1; this.channelActive[3 + a.population[slot]] = 1; }
      if (material.deposit) this.channelActive[2] = 1;
      this.channels[0][index] = Math.min(MAX_CHANNEL, this.channels[0][index] + material.reinforce);
      this.channels[2][index] = clamp(this.channels[2][index] + material.deposit - material.erosion, 0, MAX_CHANNEL);
      const pop = 3 + a.population[slot]; this.channels[pop][index] = Math.min(MAX_CHANNEL, this.channels[pop][index] + material.reinforce);
      if (material.erosion) for (let p = 3; p < 7; p++) if (p !== pop) this.channels[p][index] = Math.max(0, this.channels[p][index] - material.erosion);
      if (material.reinforce) { this.anchorX[index] = x1; this.anchorY[index] = y1; this.anchorRoot[index] = a.root[slot]; this.anchorId[index] = a.id[slot]; this.anchorPopulation[index] = a.population[slot]; }
    }
  }
  diffuse() {
    const env = this.r.environment, gw = this.gw, gh = this.gh;
    for (let c = 0; c < this.channels.length; c++) {
      if (!this.channelActive[c]) continue;
      let nonuniform = 0;
      const uniform = c === 1 ? env.nutrient : 0;
      const source = this.channels[c], dest = this.scratch, diffusion = c === 2 ? div(env.diffusion, 8) : env.diffusion;
      for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
        const i = y * gw + x, v = source[i];
        const sum = source[x ? i - 1 : i] + source[x + 1 < gw ? i + 1 : i] + source[y ? i - gw : i] + source[y + 1 < gh ? i + gw : i];
        let next = v + div((sum - v * 4) * diffusion, 1024);
        if (c === 1) next += next < env.nutrient ? Math.min(env.regeneration, env.nutrient - next) : 0;
        else next -= c === 2 ? env.erosion : env.decay;
        dest[i] = clamp(next, 0, MAX_CHANNEL);
        nonuniform |= dest[i] ^ uniform;
      }
      this.channels[c] = dest; this.scratch = source; this.channelActive[c] = nonuniform ? 1 : 0;
    }
  }
  step() {
    const r = this.r; if (this.tick >= r.ticks) return false;
    let nextFrozen = this.frozen;
    for (let i = this.commandIndex; i < r.commands.length && r.commands[i].tick === this.tick; i++) if (r.commands[i].type === 'freeze') nextFrozen = r.commands[i].value === 1;
    if (!nextFrozen && this.journal.length + r.capacity * 2 > r.segmentCapacity) {
      this.lastRefusal = `Ordered segment capacity exhausted before tick ${this.tick}; no partial tick was committed`;
      throw new RangeError(this.lastRefusal);
    }
    this.applyCommands(); this.cachedReceipt = null; this.lastRefusal = null;
    if (this.frozen) { this.tick++; return true; }
    this.emit();
    const a = this.a; let survivors = 0, queued = 0;
    for (let orderIndex = 0; orderIndex < this.activeCount; orderIndex++) {
      const slot = this.order[orderIndex], material = r.materials[a.material[slot]], population = a.population[slot], x0 = a.x[slot], y0 = a.y[slot], x = div(x0, Q), y = div(y0, Q), gx = div(x, r.environment.cellSize), gy = div(y, r.environment.cellSize), index = gy * this.gw + gx;
      const force = this.fieldForce(x, y, population, gx, gy, index), response = this.response(material, population, gx, gy);
      let vx = div(a.vx[slot] * material.memory + (force[0] + response[0]) * (256 - material.memory), 256), vy = div(a.vy[slot] * material.memory + (force[1] + response[1]) * (256 - material.memory), 256), salt = rand(r.seed, a.id[slot], this.tick, a.age[slot]);
      if (material.mode === 'dust') { vx += (salt & 127) - 64; vy += ((salt >>> 8) & 127) - 64; }
      if (material.mode === 'shard' || material.mode === 'fracture') {
        if (Math.abs(vx) > Math.abs(vy) * 2) vy = 0; else if (Math.abs(vy) > Math.abs(vx) * 2) vx = 0; else { const magnitude = Math.max(Math.abs(vx), Math.abs(vy)); vx = vx < 0 ? -magnitude : magnitude; vy = vy < 0 ? -magnitude : magnitude; }
      }
      const ageWeight = material.lut[Math.min(3, div(a.age[slot] * 4, material.life))];
      let speed = div(material.speed * (128 + div(ageWeight, 2)), 256);
      if (material.mode === 'sediment') speed = div(speed * 256, 256 + Math.min(512, div(this.channels[2][index], 4)));
      const magnitude = Math.max(Math.abs(vx), Math.abs(vy), 1); vx = div(vx * speed, magnitude); vy = div(vy * speed, magnitude);
      if (!vx && !vy) { const d = DIRECTIONS[salt & 15]; vx = div(d[0] * speed, 256); vy = div(d[1] * speed, 256); }
      const x1 = x0 + vx, y1 = y0 + vy; a.vx[slot] = vx; a.vy[slot] = vy; this.agentSteps++;
      let alive = x1 >= 0 && y1 >= 0 && x1 < r.width * Q && y1 < r.height * Q;
      if (alive) {
        a.x[slot] = x1; a.y[slot] = y1;
        // Activity costs are charged exactly once per motion tick, independent of
        // the material's mark cadence or whether a reconnection adds a second mark.
        const destination = this.cell(div(x1, Q), div(y1, Q));
        const consumed = Math.min(material.consume, this.channels[1][destination]);
        this.channels[1][destination] -= consumed;
        if (consumed) this.channelActive[1] = 1;
        a.energy[slot] = clamp(a.energy[slot] + consumed * 8 - material.metabolism, 0, 2048);
        // Query and capture the previous trail before this tip replaces its cell's
        // anchor. Same-cell contacts are valid; the root check prevents self joins.
        const match = material.reconnect && a.age[slot] >= 8 ? this.connection(x1, y1, population, a.root[slot], material.reconnect) : -1;
        const joinX = match >= 0 ? this.anchorX[match] : 0, joinY = match >= 0 ? this.anchorY[match] : 0;
        const alpha = clamp(div(material.alpha * (96 + ageWeight), 256), 1, 255), width = material.width * Q;
        if (material.mode !== 'dust' || (salt & 3) === 0) this.mark(slot, material, material.mode === 'dust' ? x1 : x0, material.mode === 'dust' ? y1 : y0, x1, y1, alpha, width, salt);
        const octant = Math.abs(vx) > Math.abs(vy) * 2 ? (vx >= 0 ? 0 : 4) : Math.abs(vy) > Math.abs(vx) * 2 ? (vy >= 0 ? 2 : 6) : vx >= 0 ? (vy >= 0 ? 1 : 7) : (vy >= 0 ? 3 : 5); this.orientation[octant]++;
        if (match >= 0) { this.mark(slot, material, x1, y1, joinX, joinY, alpha, width, salt); this.reconnections++; alive = false; }
        a.age[slot]++;
        if (alive && material.metabolism && a.energy[slot] === 0) { this.starved++; alive = false; }
        if (alive && a.age[slot] >= material.life) {
          if (material.nextMaterial >= 0 && a.transitions[slot] < 8) { const next = r.materials[material.nextMaterial]; this.populations[population]--; a.material[slot] = material.nextMaterial; a.population[slot] = next.population; this.populations[next.population]++; a.age[slot] = 0; a.transitions[slot]++; this.transitions++; }
          else alive = false;
        }
        if (alive && material.branch && a.age[slot] > 4 && a.generation[slot] < material.maxGeneration && a.energy[slot] > 128) {
          let chance = material.branch;
          if (material.mode === 'root' || material.mode === 'hypha') chance = div(chance * Math.min(1024, this.channels[1][index] + 256), 512);
          if (salt % 1000 < chance && queued < r.capacity) {
            const direction = (salt & 0x10000) ? 1 : -1, turn = material.branchSpread * direction, q = queued++ * 8;
            this.branchQueue[q] = x1; this.branchQueue[q + 1] = y1; this.branchQueue[q + 2] = vx - div(vy * turn, 256); this.branchQueue[q + 3] = vy + div(vx * turn, 256); this.branchQueue[q + 4] = a.material[slot]; this.branchQueue[q + 5] = a.population[slot]; this.branchQueue[q + 6] = a.generation[slot] + 1; this.branchQueue[q + 7] = a.root[slot]; a.energy[slot] = Math.max(0, a.energy[slot] - 128);
          }
        }
      }
      if (alive) this.nextOrder[survivors++] = slot;
      else { this.free.push(slot); this.populations[a.population[slot]]--; this.retired++; }
    }
    [this.order, this.nextOrder] = [this.nextOrder, this.order]; this.activeCount = survivors;
    for (let i = 0; i < queued; i++) { const q = i * 8; if (this.birth(this.branchQueue[q], this.branchQueue[q + 1], this.branchQueue[q + 2], this.branchQueue[q + 3], this.branchQueue[q + 4], this.branchQueue[q + 5], this.branchQueue[q + 6], this.branchQueue[q + 7], 768)) this.branches++; }
    this.diffuse(); this.tick++; return true;
  }
  environmentHash() { const d = new Digest(); for (const c of this.channels) for (const value of c) d.word(value); for (let i = 0; i < this.cells; i++) d.word(this.anchorX[i]).word(this.anchorY[i]).word(this.anchorRoot[i]).word(this.anchorId[i]).byte(this.anchorPopulation[i]); return d.value(); }
  stateHash(environmentHash) {
    const d = new Digest().string(recipeHash(this.recipe)).string(JSON.stringify({ fields: this.r.fields, materials: this.r.materials, emitters: this.r.emitters, palette: this.r.palette, environment: this.r.environment }));
    for (const value of [this.tick, this.commandIndex, Number(this.frozen), this.paletteShift, this.nextId, this.activeCount, this.births, this.refusedBirths, this.boundaryBirths, this.branches, this.reconnections, this.retired, this.starved, this.transitions, this.agentSteps, this.erased, this.peakActive]) d.word(value);
    for (let i = 0; i < this.activeCount; i++) { const slot = this.order[i]; for (const key of AGENT_KEYS) d.word(this.a[key][slot]); }
    for (const v of this.orientation) d.word(v);
    return d.string(environmentHash).string(this.journal.digest.value()).value();
  }
  pixels() { if (!this.raster) this.raster = createRaster(this.recipe); this.raster.append(this.journal.iterate(this.raster.count)); return this.raster.pixels(); }
  diagnostics() {
    const paintCells = this.painted.reduce((s, p) => s + (p ? p.count : 0), 0);
    const paintBytes = this.painted.reduce((s, p) => s + (p ? p.bytes : 0), 0), paintStorage = this.painted.reduce((s, p) => s + (p ? p.storageEstimate : 0), 0);
    const allocatedBytes = AGENT_KEYS.length * this.r.capacity * 4 + this.order.byteLength + this.nextOrder.byteLength + this.branchQueue.byteLength + this.channels.reduce((s, c) => s + c.byteLength, 0) + this.scratch.byteLength + this.channelActive.byteLength + this.cells * 17 + this.weights.byteLength + this.orientation.byteLength + this.gradientScratch.byteLength + this.forceScratch.byteLength + this.responseScratch.byteLength + this.journal.bytes + paintBytes + (this.raster?.bytes ?? 0);
    return { tick: this.tick, active: this.activeCount, populations: Array.from(this.populations), births: this.births, refusedBirths: this.refusedBirths, boundaryBirths: this.boundaryBirths, branches: this.branches, reconnections: this.reconnections, retired: this.retired, starved: this.starved, transitions: this.transitions, agentSteps: this.agentSteps, segments: this.journal.length, segmentCapacity: this.r.segmentCapacity, erased: this.erased, peakActive: this.peakActive, environmentCells: this.cells, paintedCells: paintCells, allocatedBytes, paintStorageEstimateBytes: paintStorage, refusal: this.lastRefusal };
  }
  stateReceipt() {
    const environmentHash = this.environmentHash();
    const { allocatedBytes: _allocated, paintStorageEstimateBytes: _paintBytes, refusal: _refusal, ...counters } = this.diagnostics();
    return { version: VERSION, recipeHash: recipeHash(this.recipe), tick: this.tick, stateHash: this.stateHash(environmentHash), environmentHash, segmentHash: this.journal.digest.value(), ...counters };
  }
  receipt() {
    if (!this.cachedReceipt) {
      const pixels = this.pixels(), envHash = this.environmentHash(), background = this.r.background;
      let occupied = 0, boundaryPixels = 0; const quadrants = [0, 0, 0, 0];
      for (let y = 0; y < this.r.height; y++) for (let x = 0; x < this.r.width; x++) { const i = (y * this.r.width + x) * 4; if (pixels[i] === background[0] && pixels[i + 1] === background[1] && pixels[i + 2] === background[2]) continue; occupied++; quadrants[(y * 2 >= this.r.height ? 2 : 0) + (x * 2 >= this.r.width ? 1 : 0)]++; if (x < 2 || y < 2 || x >= this.r.width - 2 || y >= this.r.height - 2) boundaryPixels++; }
      const { allocatedBytes: _allocated, paintStorageEstimateBytes: _paintBytes, refusal: _refusal, ...counters } = this.diagnostics();
      this.cachedReceipt = { version: VERSION, recipeHash: recipeHash(this.recipe), tick: this.tick, stateHash: this.stateHash(envHash), environmentHash: envHash, segmentHash: this.journal.digest.value(), rgbaHash: hash(pixels), ...counters, descriptors: { occupied, negativeSpace: this.r.width * this.r.height - occupied, boundaryPixels, quadrants, orientation: Array.from(this.orientation) } };
    }
    return copy(this.cachedReceipt);
  }
}

export function create(input) {
  const recipe = normalize(input); let simulation = new Simulation(recipe);
  const runner = {
    get recipe() { return copy(recipe); }, get tick() { return simulation.tick; },
    step() { return simulation.step(); },
    runTo(target) { int(target, simulation.tick, recipe.ticks, 'forward target tick'); while (simulation.tick < target) simulation.step(); return runner; },
    seek(target) { int(target, 0, recipe.ticks, 'seek tick'); if (target < simulation.tick) simulation = new Simulation(recipe); return runner.runTo(target); },
    pixels() { return simulation.pixels(); }, receipt() { return simulation.receipt(); }, stateReceipt() { return simulation.stateReceipt(); }, diagnostics() { return simulation.diagnostics(); },
    iterateSegments(start = 0) { const journal = simulation.journal; return journal.iterate(start, journal.length); }, segments() { return Array.from(simulation.journal.iterate()); },
    environment() { return { width: simulation.gw, height: simulation.gh, cellSize: recipe.environment.cellSize, trail: simulation.channels[0].slice(), nutrient: simulation.channels[1].slice(), sediment: simulation.channels[2].slice(), populations: simulation.channels.slice(3).map(c => c.slice()) }; }
  };
  return runner;
}

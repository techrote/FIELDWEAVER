import test from 'node:test';
import assert from 'node:assert/strict';
import { VERSION, limits, normalize, parse, recipeHash, defaultRecipe, create, compileRamp, hash } from '../src/experimental/composition-intelligence/engine.js';
import { renderJournal, exportArtwork } from '../src/experimental/composition-intelligence/render.js';
const clone = x => JSON.parse(JSON.stringify(x));
const fixture = () => defaultRecipe({ width: 160, height: 120, ticks: 64, capacity: 256 });
function altered(recipe, fn) { const r = clone(recipe); fn(r); return normalize(r); }

test('v3 repeat, arbitrary batching, seek and save/reopen share logical and pixel identities', () => {
  const r = fixture(), first = create(r).runTo(r.ticks), expected = first.receipt();
  const second = create(parse(JSON.stringify(r)));
  for (const tick of [1, 7, 12, 23, 38, 64]) second.runTo(tick);
  assert.deepEqual(second.receipt(), expected);
  second.seek(17); assert.deepEqual(second.receipt(), create(r).runTo(17).receipt());
  second.seek(64); assert.deepEqual(second.receipt(), expected);
  assert.equal(expected.version, VERSION); assert.equal(expected.active, expected.populations.reduce((s, n) => s + n, 0));
  assert.ok(expected.branches > 0); assert.ok(expected.reconnections > 0); assert.ok(expected.descriptors.occupied > 1000);
  assert.equal(expected.rgbaHash, hash(first.pixels()));
});

test('v3 frozen golden model, environment, deposition and decoded image identities', () => {
  const r = defaultRecipe({ width: 160, height: 120, ticks: 40, capacity: 256 }), q = create(r).runTo(40).receipt();
  assert.deepEqual([q.recipeHash, q.stateHash, q.environmentHash, q.segmentHash, q.rgbaHash], ['0c70d48373e123b9', 'd8481cda6aea95d3', '28a0e1dcb8dc6dac', '32f3fb3ea5970ad6', '36bdd076a978da6a']);
});

test('inspection copies, presentation raster order and preview cadence cannot mutate model', () => {
  const r = fixture(), a = create(r), b = create(r);
  for (let t = 0; t < r.ticks; t++) { a.step(); if (t % 7 === 0) { const pixels = a.pixels(); pixels.fill(255); const e = a.environment(); e.trail.fill(4095); const exposed = a.recipe; exposed.seed = 999; const q = a.receipt(); q.populations[0] = 9999; } }
  b.runTo(r.ticks); assert.deepEqual(a.receipt(), b.receipt());
  const segments = a.segments(); segments[0].x0 = -9999; segments[0].color[0] = 0;
  assert.deepEqual(a.receipt(), b.receipt());
  assert.deepEqual(Array.from(a.iterateSegments(13)), b.segments().slice(13));
  assert.throws(() => Array.from(a.iterateSegments(-1)), /segment start/);
  const whole = renderJournal(r, a.iterateSegments(), { tileWidth: r.width, tileHeight: r.height });
  const tiled = renderJournal(r, a.iterateSegments(), { tileWidth: 17, tileHeight: 23 });
  assert.deepEqual(whole.pixels, tiled.pixels); assert.deepEqual(whole.pixels, a.pixels());
});

test('strict version, unknown-key, integer and excessive resource refusal', () => {
  const r = fixture();
  for (const mutate of [
    n => n.version = 'fw-composition-experimental-v2', n => n.extra = true, n => n.seed = NaN,
    n => n.width = 2049, n => n.width = 1.5, n => n.height = -1, n => n.ticks = 4097,
    n => n.capacity = 8193, n => n.segmentCapacity = 12, n => n.segmentCapacity = 2e6 + 1,
    n => n.fields[0].parent = 0, n => n.fields[1].parent = 1, n => n.fields[0].extra = 5,
    n => n.fields[0].paint = [{ x: 0, y: 0, radius: 1, value: 257 }], n => n.fields[0].mask = [0, 0, 0, 1],
    n => n.materials[0].nextMaterial = 2, n => n.materials[0].population = 4,
    n => n.environment.cellSize = 3, n => n.environment.windX = 257,
    n => n.emitters[0].rate = 65, n => n.commands = [{ id: 1, tick: 0, type: 'freeze', target: 0, value: 2 }],
    n => n.commands = [{ id: 1, tick: 0, type: 'freeze', target: 0, value: 1 }, { id: 1, tick: 1, type: 'freeze', target: 0, value: 0 }],
    n => n.lineage = { parents: ['bad'], seed: 1, method: 'mutation', operations: ['bad'] }
  ]) { const n = clone(r); mutate(n); assert.throws(() => normalize(n)); }
  assert.throws(() => parse('x'.repeat(limits.recipeBytes + 1)), /exceeds/);
  assert.throws(() => normalize({ ...r, width: 2048, height: 2048 }), /budget/);
  assert.throws(() => normalize({ ...r, width: 2048, height: 1024, ticks: 4096, capacity: 1, environment: { ...r.environment, cellSize: 4 } }), /grid resource budget/);
  assert.throws(() => normalize({ ...r, capacity: 8192, ticks: 4096 }), /budget/);
  const zero = altered(r, n => { n.fields[0].dy = -0; n.environment.windX = -0; });
  assert.equal(Object.is(zero.fields[0].dy, -0), false); assert.deepEqual(zero, parse(JSON.stringify(zero)));
});

test('material crowd, nutrient, foreign and persistent memory produce observable mechanisms', () => {
  const r = fixture();
  const base = create(r).runTo(r.ticks).receipt();
  const ablated = altered(r, n => { n.materials.forEach(m => { m.nutrient = 0; m.trail = 0; m.crowd = 0; m.foreign = 0; m.consume = 0; m.reinforce = 0; m.reconnect = 0; }); n.environment.diffusion = 0; n.environment.decay = 0; });
  const ab = create(ablated).runTo(r.ticks);
  assert.notEqual(ab.receipt().rgbaHash, base.rgbaHash); assert.notEqual(ab.receipt().environmentHash, base.environmentHash);
  assert.equal(ab.receipt().reconnections, 0);
  const env = create(r).runTo(40).environment();
  assert.ok(env.trail.some(v => v > 0)); assert.ok(env.nutrient.some(v => v < r.environment.nutrient)); assert.ok(env.sediment.some(v => v > 0)); assert.ok(env.populations[0].some(v => v > 0)); assert.ok(env.populations[1].some(v => v > 0));
});

test('hierarchical support, ancestor weight and painted additive/subtractive masks affect field meaning', () => {
  const r = fixture();
  const base = create(r).runTo(64).receipt().rgbaHash;
  const parentOff = altered(r, n => n.fields[0].weight = 0);
  assert.notEqual(create(parentOff).runTo(64).receipt().rgbaHash, base);
  const childIndependent = altered(parentOff, n => n.fields[1].parent = -1);
  assert.notEqual(create(childIndependent).runTo(64).receipt().rgbaHash, create(parentOff).runTo(64).receipt().rgbaHash);
  const painted = altered(r, n => { n.fields[0].paint = [{ x: 40, y: 60, radius: 55, value: 256 }, { x: 42, y: 60, radius: 12, value: -256 }]; });
  const run = create(painted).runTo(64);
  assert.ok(run.diagnostics().paintedCells > 0); assert.notEqual(run.receipt().rgbaHash, base);
  assert.deepEqual(run.receipt(), create(parse(JSON.stringify(painted))).runTo(64).receipt());
  const paintRemoved = altered(painted, n => n.fields[0].paint = []);
  assert.equal(create(paintRemoved).runTo(64).receipt().rgbaHash, base);
});

test('exact timeline includes material/environment controls, freeze, channels and ramps', () => {
  const base = fixture();
  let r = compileRamp(base, { type: 'environment-windX', target: 0, start: 8, end: 24, stride: 4, value: -100 });
  r = compileRamp(r, { type: 'material-crowd', target: 0, start: 12, end: 28, stride: 4, value: 100 });
  r = compileRamp(r, { type: 'palette-r', target: 0, start: 4, end: 20, stride: 4, value: 250 });
  r = altered(r, n => n.commands.push({ id: 300, tick: 30, type: 'freeze', target: 0, value: 1 }, { id: 301, tick: 35, type: 'freeze', target: 0, value: 0 }));
  assert.equal(r.commands.find(c => c.type === 'material-crowd' && c.tick === 28).value, 100);
  const run = create(r).runTo(30), previous = run.receipt(); run.runTo(35);
  assert.equal(run.receipt().segmentHash, previous.segmentHash); assert.equal(run.receipt().environmentHash, previous.environmentHash);
  run.runTo(64); const final = run.receipt(); run.seek(7); run.runTo(64); assert.deepEqual(run.receipt(), final);
  assert.notEqual(final.rgbaHash, create(base).runTo(64).receipt().rgbaHash);
  assert.throws(() => compileRamp(r, { type: 'material-crowd', target: 0, start: 12, end: 28, stride: 1, value: -20 }), /overlaps/);
  assert.throws(() => compileRamp(r, { type: 'freeze', target: 0, start: 1, end: 5, stride: 1, value: 0 }), /numeric ramp/);
});

test('saturated births are bounded; journal exhaustion refuses a whole tick without state drift', () => {
  const r = altered(fixture(), n => { n.capacity = 8; n.emitters[0].rate = 20; n.emitters[0].end = 64; n.materials[0].reconnect = 0; n.materials[0].branch = 1000; n.materials[0].life = 100; });
  const full = create(r).runTo(64), q = full.receipt();
  assert.ok(q.refusedBirths > 0); assert.ok(q.active <= 8); assert.ok(q.peakActive <= 8); assert.equal(q.births - q.retired, q.active);
  const bounded = create({ ...r, segmentCapacity: 80 });
  let before, refused = false;
  while (bounded.tick < 64) { before = bounded.receipt(); try { bounded.step(); } catch (error) { assert.match(error.message, /no partial tick/); refused = true; break; } }
  assert.equal(refused, true); assert.deepEqual(bounded.receipt(), before);
  assert.ok(bounded.diagnostics().refusal); assert.throws(() => bounded.step(), /capacity exhausted/); assert.deepEqual(bounded.receipt(), before);
});

test('finite boundary is closed for diffusion, no wrap for agents or marks', () => {
  const noAgents = altered(fixture(), n => { n.emitters.forEach(e => e.rate = 0); n.environment.regeneration = 0; });
  const empty = create(noAgents).runTo(64).environment();
  assert.ok(empty.nutrient.every(v => v === noAgents.environment.nutrient)); assert.ok(empty.trail.every(v => v === 0));
  const edge = altered(fixture(), n => { n.fields = [{ ...n.fields[0], strength: 600, dx: -256, dy: 0 }]; n.emitters = [{ ...n.emitters[0], shape: 'point', x: 1, y: 60, dx: 0, dy: 0, spread: 0, vx: -600, vy: 0 }]; n.materials[0].speed = 1024; n.materials[0].branch = 0; n.materials[0].reconnect = 0; n.environment.diffusion = 0; });
  const run = create(edge).runTo(64);
  for (const s of run.iterateSegments()) for (const [key, bound] of [['x0', edge.width], ['x1', edge.width], ['y0', edge.height], ['y1', edge.height]]) assert.ok(s[key] >= 0 && s[key] < bound * 256);
  const e = run.environment(); for (let y = 0; y < e.height; y++) assert.equal(e.trail[y * e.width + e.width - 1], 0);
});

test('lifecycle transitions and starvation have distinct stable population outcomes', () => {
  const r = altered(fixture(), n => { n.materials[0].life = 4; n.materials[0].nextMaterial = 1; n.materials[0].branch = 0; n.materials[0].reconnect = 0; n.materials[1].life = 10; n.materials[1].branch = 0; n.emitters = [{ ...n.emitters[0], end: 1 }]; });
  const run = create(r).runTo(8), q = run.receipt(); assert.equal(q.transitions, 3); assert.deepEqual(q.populations, [0, 3, 0, 0]);
  run.runTo(20); assert.equal(run.diagnostics().active, 0);
  const starved = altered(fixture(), n => { n.materials.forEach(m => { m.consume = 0; m.metabolism = 64; m.branch = 0; m.reconnect = 0; }); n.emitters.forEach(e => { e.end = Math.max(e.start, 1); }); });
  const s = create(starved).runTo(64); assert.ok(s.receipt().starved > 0); assert.equal(s.receipt().active, 0);
});

test('4096-tick environmental history and journal remain bounded and exactly replayable', () => {
  const r = defaultRecipe({ width: 64, height: 64, ticks: 4096, capacity: 32, segmentCapacity: 1000000 });
  r.emitters.forEach(e => { e.rate = 1; e.end = 4096; }); r.materials.forEach(m => { m.reconnect = 0; m.branch = 6; });
  const run = create(r).runTo(2048), half = run.receipt(); run.runTo(4096); const final = run.receipt();
  const d = run.diagnostics(); assert.ok(d.active <= 32); assert.ok(d.segments <= 32 * 4096 * 2); assert.ok(d.allocatedBytes < 14000000);
  run.seek(2048); assert.deepEqual(run.receipt(), half); run.runTo(4096); assert.deepEqual(run.receipt(), final);
});

test('multiparent lineage is normalized and preserved without being an artistic score', () => {
  const a = fixture(), b = altered(a, n => n.seed++), child = altered(a, n => { n.lineage = { parents: [recipeHash(a), recipeHash(b)], seed: 42, method: 'recombination', operations: ['inherit fields from parent B'] }; });
  assert.deepEqual(parse(JSON.stringify(child)), child); assert.equal(child.lineage.parents.length, 2);
  assert.throws(() => normalize({ ...child, lineage: { ...child.lineage, parents: [recipeHash(a), recipeHash(a)] } }), /Duplicate lineage/);
});

function contactFixture() {
  const r = defaultRecipe({ width: 64, height: 64, ticks: 24, capacity: 16 });
  r.materials = [{ ...r.materials[0], mode: 'filament', memory: 256, speed: 32, life: 80, alpha: 64, branch: 0, lut: [255, 255, 255, 255], trail: 0, nutrient: 0, crowd: 0, foreign: 0, consume: 3, reinforce: 64, reconnect: 2, metabolism: 0 }];
  r.fields = [{ ...r.fields[0], strength: 0 }];
  r.emitters = [20, 21].map(x => ({ ...r.emitters[0], shape: 'point', x, y: 20, dx: 0, dy: 0, spread: 0, vx: 32, vy: 0, rate: 1, start: 0, end: 1, material: 0 }));
  r.environment = { cellSize: 32, decay: 0, diffusion: 0, regeneration: 0, nutrient: 500, erosion: 0, windX: 0, windY: 0 };
  return normalize(r);
}

test('same-cell prior-root contacts close networks before replacing anchors; resource cost is once per step', () => {
  const r = contactFixture(), run = create(r).runTo(9), q = run.receipt();
  assert.equal(q.reconnections, 2); assert.equal(q.active, 0); assert.equal(q.agentSteps, 18);
  assert.equal(q.segments, 20);
  const env = run.environment();
  assert.equal(env.nutrient.reduce((s, v) => s + v, 0), env.width * env.height * 500 - 18 * 3);
  const noJoin = altered(r, n => n.materials[0].reconnect = 0), continued = create(noJoin).runTo(9);
  assert.equal(continued.receipt().reconnections, 0); assert.equal(continued.receipt().active, 2);
  assert.deepEqual(continued.environment().nutrient, env.nutrient);
});

test('dust pays metabolism on every movement tick, independent of sparse mark cadence', () => {
  const r = altered(contactFixture(), n => { n.materials[0].mode = 'dust'; n.materials[0].consume = 0; n.materials[0].metabolism = 64; n.materials[0].reconnect = 0; n.emitters.length = 1; });
  const run = create(r).runTo(15); assert.equal(run.diagnostics().active, 1);
  run.step(); assert.equal(run.diagnostics().active, 0); assert.equal(run.diagnostics().starved, 1); assert.equal(run.diagnostics().agentSteps, 16);
  assert.ok(run.diagnostics().segments < 16);
});

test('a material transition resets age before branching and retains the new population', () => {
  const r = altered(contactFixture(), n => { n.materials[0].life = 5; n.materials[0].branch = 1000; n.materials[0].nextMaterial = 1; n.materials[0].reconnect = 0; n.materials.push({ ...n.materials[0], population: 2, branch: 0, life: 80, nextMaterial: -1 }); n.emitters.length = 1; });
  const run = create(r).runTo(5), q = run.receipt();
  assert.equal(q.transitions, 1); assert.equal(q.branches, 0); assert.equal(q.active, 1); assert.deepEqual(q.populations, [0, 0, 1, 0]);
});

test('source-only receipt is available without raster allocation and survives export refusal', () => {
  const r = fixture(), run = create(r).runTo(64), bytes = run.diagnostics().allocatedBytes;
  const source = run.stateReceipt();
  assert.equal(run.diagnostics().allocatedBytes, bytes);
  assert.equal('rgbaHash' in source, false); assert.equal('descriptors' in source, false); assert.equal('allocatedBytes' in source, false);
  assert.throws(() => renderJournal(r, run.iterateSegments(), { width: 8192, height: 6144 }), /Assembled image/);
  assert.deepEqual(run.stateReceipt(), source);
  const { rgbaHash: _rgba, descriptors: _descriptors, ...fullSource } = run.receipt();
  assert.deepEqual(fullSource, source); assert.ok(run.diagnostics().allocatedBytes > bytes);
});

test('sparse painted tiles preserve the independently frozen per-cell mask image', () => {
  const r = defaultRecipe({ width: 160, height: 120, ticks: 48, capacity: 256 });
  r.fields[0].paint = [{ x: 3, y: 4, radius: 31, value: 256 }, { x: 40, y: 60, radius: 55, value: 220 }, { x: 42, y: 60, radius: 12, value: -256 }, { x: 155, y: 115, radius: 39, value: 196 }];
  r.fields[1].paint = [{ x: 70, y: 50, radius: 31, value: -256 }, { x: 1, y: 118, radius: 18, value: -100 }];
  const run = create(r).runTo(48), q = run.receipt();
  assert.deepEqual([q.recipeHash, q.stateHash, q.environmentHash, q.segmentHash, q.rgbaHash], ['e160db2bcd5f6762', '190a1cc937cbf554', '77350040215e7d58', '6745c2a65192f87c', 'c8038387c8998b28']);
  assert.equal(q.paintedCells, 216); assert.ok(run.diagnostics().paintStorageEstimateBytes < 6912);
});

test('journal iterators snapshot their endpoint across append and backwards seeking', () => {
  const run = create(fixture()).runTo(20), snapshot = run.iterateSegments(), expected = run.segments();
  run.runTo(25); run.seek(20);
  assert.deepEqual(Array.from(snapshot), expected);
  const later = run.iterateSegments(13); run.step();
  assert.deepEqual(Array.from(later), expected.slice(13));
});

test('async export cannot consume an extended old journal after a step-and-seek race', async () => {
  const run = create(fixture()).runTo(20), source = run.stateReceipt(), pixels = run.pixels();
  let intervened = false;
  const result = await exportArtwork(run, { tileWidth: 37, tileHeight: 29, yieldControl: async () => {
    if (!intervened) { intervened = true; run.step(); run.seek(20); }
  } });
  assert.equal(intervened, true); assert.deepEqual(run.stateReceipt(), source);
  assert.deepEqual(result.image.pixels, pixels); assert.equal(result.receipt.source.stateHash, source.stateHash);
  assert.equal(result.receipt.source.segmentHash, source.segmentHash);
});

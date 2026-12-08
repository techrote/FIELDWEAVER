import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile, mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import * as E from '../src/experimental/composition-intelligence/engine.js';
import * as A from '../src/experimental/composition-intelligence/authoring.js';
import {normalizeConstraints} from '../src/experimental/composition-intelligence/evolution.js';
import {buildEvaluator} from '../scripts/build-intelligence-evaluator.mjs';

function fixture() {
  const r = E.defaultRecipe({width: 96, height: 80, ticks: 48, capacity: 64, segmentCapacity: 20000});
  r.materials.forEach(m => { m.branch = 0; m.life = 30; });
  r.emitters.forEach(e => { e.rate = 1; });
  return E.normalize(r);
}

test('field reorder remaps command targets and parent indices, refusing topology inversion', () => {
  const source = fixture();
  source.fields[1].parent = -1;
  source.fields.push({...source.fields[0], type: 'ridge', parent: 0});
  source.commands = [{id: 5, tick: 4, type: 'field-strength', target: 0, value: 88}, {id: 6, tick: 8, type: 'field-weight', target: 2, value: 140}];
  const original = JSON.stringify(source), moved = A.reorderField(source, 0, 1);
  assert.deepEqual(moved.fields.map(f => f.type), ['vortex', 'flow', 'ridge']);
  assert.equal(moved.fields[2].parent, 1);
  assert.deepEqual(moved.commands.map(c => c.target), [1, 2]);
  assert.deepEqual(moved.lineage.parents, [E.recipeHash(source)]);
  assert.equal(JSON.stringify(source), original);
  assert.throws(() => A.reorderField(moved, 1, 2), /parent must remain/);
  assert.equal(E.recipeHash(A.reorderField(source, 0, 1)), E.recipeHash(moved));
});

test('removing a field reparents descendants and preserves unrelated exact command identities', () => {
  const r = fixture();
  r.fields.push({...r.fields[0], parent: 1});
  r.commands = [{id: 3, tick: 2, type: 'field-strength', target: 1, value: 70}, {id: 4, tick: 4, type: 'field-x', target: 2, value: 40}, {id: 9, tick: 8, type: 'emitter-rate', target: 1, value: 0}];
  const removed = A.removeField(r, 1);
  assert.equal(removed.fields[1].parent, 0);
  assert.deepEqual(removed.commands, [{id: 4, tick: 4, type: 'field-x', target: 1, value: 40}, {id: 9, tick: 8, type: 'emitter-rate', target: 1, value: 0}]);
  assert.equal(r.fields.length, 3);
});

test('material and emitter deletion remap lifecycle and timeline references transactionally', () => {
  const r = fixture(); r.materials.push({...r.materials[1], nextMaterial: 0});
  r.materials[0].nextMaterial = 2; r.emitters[1].material = 2;
  r.commands = [{id: 0, tick: 8, type: 'material-trail', target: 2, value: 120}, {id: 1, tick: 9, type: 'emitter-rate', target: 1, value: 0}];
  const before = E.recipeHash(r);
  assert.throws(() => A.removeMaterial(r, 2), /Reassign/);
  assert.equal(E.recipeHash(r), before);
  const removed = A.removeMaterial(r, 1);
  assert.equal(removed.emitters[1].material, 1); assert.equal(removed.materials[0].nextMaterial, 1); assert.equal(removed.commands[0].target, 1);
  const emitter = A.removeEmitter(removed, 0);
  assert.equal(emitter.commands[1].target, 0); assert.equal(emitter.emitters.length, 1);
  assert.throws(() => A.removeEmitter(emitter, 0), /at least one/);
});

test('painted paths become bounded deterministic signed circle inputs and preserve originals', () => {
  const r = fixture(), parent = E.recipeHash(r), points = [[10, 15], [44, 15], [44, 38]];
  const samples = A.brushSamples(points, {radius: 12, value: 192}, r.width, r.height);
  assert.deepEqual(samples[0], {x: 10, y: 15, radius: 12, value: 192});
  assert.deepEqual(samples.at(-1), {x: 44, y: 38, radius: 12, value: 192});
  const child = A.paintField(r, 0, points, {radius: 12, value: 192});
  assert.deepEqual(child.fields[0].paint, samples);
  const erased = A.paintField(child, 0, [[44, 38]], {radius: 6, value: 128, erase: true});
  assert.equal(erased.fields[0].paint.at(-1).value, -128);
  assert.equal(E.recipeHash(r), parent); assert.equal(r.fields[0].paint.length, 0);
  const first = E.create(erased).runTo(32).receipt(), second = E.create(JSON.parse(JSON.stringify(erased))).runTo(32).receipt();
  assert.deepEqual(first, second);
  assert.throws(() => A.brushSamples([[0, 0], [95, 79]], {radius: 0, value: 1}, 96, 80), /radius/);
  assert.throws(() => A.paintField(r, 0, [[-1, 0]], {radius: 8, value: 100}), /Brush x/);
  const saturated = E.normalize(r); saturated.fields[0].paint = Array.from({length: 512}, () => ({x: 4, y: 4, radius: 3, value: 1}));
  assert.throws(() => A.paintField(saturated, 0, [[5, 5]], {radius: 2, value: 20}), /512 brush/);
  assert.equal(saturated.fields[0].paint.length, 512);
});

test('workspace round-trip restores exact seek tick, source, constraints and distinct pinned parents', () => {
  const r = fixture(), parent = A.authoredEdit(r, 'Parent variation', next => { next.seed = 19; });
  const constraints = normalizeConstraints(r, {region: [10, 8, 70, 60], lockedFields: [1], negativeSpace: [100, 950], zones: [{name: 'Quiet centre', rect: [30, 20, 65, 50], occupancy: [0, 200]}]});
  const saved = A.workspace(r, 27, constraints, [parent]), reopened = A.parseWorkspace(JSON.stringify(saved));
  assert.deepEqual(reopened, saved); assert.equal(reopened.tick, 27);
  assert.deepEqual(E.create(reopened.recipe).runTo(reopened.tick).receipt(), E.create(r).runTo(27).receipt());
  reopened.pinned[0].seed = 100; assert.equal(parent.seed, 19);
  assert.equal(A.parseWorkspace(JSON.stringify(r)).tick, 0);
  assert.throws(() => A.workspace(r, 49), /Saved workspace tick/);
  assert.throws(() => A.workspace(r, 1, {}, [parent, parent]), /distinct/);
  assert.throws(() => A.parseWorkspace('{"version":"fw-recipe-v1"}'), /Unsupported/);
  assert.throws(() => A.normalizeWorkspace({...saved, unexpected: true}), /unknown key/);
  assert.throws(() => A.parseWorkspace(' '.repeat(A.workspaceLimits.bytes + 1)), /8 MiB/);
});

test('authoring commands allocate stable noncolliding IDs and retain explicit lineage', () => {
  const r = fixture(); r.commands = [{id: 0, tick: 3, type: 'field-strength', target: 0, value: 20}, {id: 2, tick: 4, type: 'freeze', target: 0, value: 1}];
  const child = A.addCommand(r, {tick: 3, type: 'field-strength', target: 0, value: 30});
  assert.deepEqual(child.commands.map(c => c.id), [0, 1, 2]);
  assert.equal(child.lineage.parents[0], E.recipeHash(r));
  assert.throws(() => A.addCommand(r, {tick: 48, type: 'freeze', target: 0, value: 1}), /command tick/);
  assert.equal(r.commands.length, 2);
});

test('standalone evaluator is source-exact, module-isolated and protected by exact script/style CSP hashes', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'fieldweaver-studio-build-'));
  try {
    const output = join(dir, 'intelligence.html'), first = await buildEvaluator(output), bytes = await readFile(output, 'utf8');
    const script = bytes.match(/<script type="module">([\s\S]*?)<\/script>/)[1], css = bytes.match(/<style>([\s\S]*?)<\/style>/)[1];
    assert.equal(createHash('sha256').update(script).digest('base64'), first.scriptHash);
    assert.equal(createHash('sha256').update(css).digest('base64'), first.styleHash);
    assert(bytes.includes(`script-src 'sha256-${first.scriptHash}'`)); assert(bytes.includes(`style-src 'sha256-${first.styleHash}'`));
    assert(!/^\s*(?:import|export)\b/m.test(script)); assert(!/<script[^>]+\bsrc=/.test(bytes)); assert(!/<link[^>]+rel="stylesheet"/.test(bytes));
    assert(!/(?:src|href)="https?:/.test(bytes)); assert(first.modules.includes('src/experimental/composition-intelligence/render.js'));
    new vm.Script(script, {filename: 'intelligence-evaluator-inline.js'});
    await buildEvaluator(output); assert.equal(await readFile(output, 'utf8'), bytes);
  } finally { await rm(dir, {recursive: true, force: true}); }
});

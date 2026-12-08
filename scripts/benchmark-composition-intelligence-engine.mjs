import { readFile, writeFile } from 'node:fs/promises';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve } from 'node:path';
import { cpus, totalmem, platform, release } from 'node:os';
import { performance } from 'node:perf_hooks';
import * as Current from '../src/experimental/composition-intelligence/engine.js';
import { encodePNG } from '../src/experimental/composition-intelligence/render.js';

// Each measured run gets a fresh process and a bounded heap. Repeat ordering is
// interleaved. A baseline comparison is admitted only after complete receipts
// match; lower agent counts or a different image cannot count as a speedup.
const root = fileURLToPath(new URL('..', import.meta.url));
const script = fileURLToPath(import.meta.url);
const enginePath = 'src/experimental/composition-intelligence/engine.js';
const args = new Map(process.argv.slice(2).map(v => { const i = v.indexOf('='); return i < 0 ? [v, true] : [v.slice(0, i), v.slice(i + 1)]; }));
const baselineRef = args.get('--baseline-ref');
if (baselineRef && !/^[0-9a-f]{40}$/.test(baselineRef)) throw new Error('--baseline-ref requires an exact 40-character commit SHA');
const repeatCount = Number(args.get('--repeats') ?? 3);
if (!Number.isInteger(repeatCount) || repeatCount < 1 || repeatCount > 5) throw new Error('--repeats must be 1..5');
const digest = text => createHash('sha256').update(text).digest('hex');

function workloads() {
  const standard = Current.defaultRecipe();
  const large = Current.defaultRecipe({ title: 'Large ecological plate', width: 1024, height: 768, ticks: 360, capacity: 3072, segmentCapacity: 1500000 });
  const dense = Current.defaultRecipe({ title: 'Dense four-population interaction', width: 640, height: 480, ticks: 360, capacity: 4096, segmentCapacity: 1800000 });
  dense.materials.push({ ...dense.materials[0], mode: 'root', population: 2, color: 2, branch: 12, reconnect: 3 }, { ...dense.materials[1], mode: 'fracture', population: 3, color: 3, branch: 4, erosion: 8 });
  dense.emitters = dense.emitters.map(e => ({ ...e, rate: 7, end: dense.ticks }));
  dense.emitters.push({ ...dense.emitters[0], material: 2, x: 320, y: 30, dx: 140, dy: 0, vx: 0, vy: 250, rate: 3 }, { ...dense.emitters[1], material: 3, x: 320, y: 450, dx: 140, dy: 0, vx: 0, vy: -240, rate: 3, start: 0 });
  const long = Current.defaultRecipe({ title: 'Long bounded memory', width: 96, height: 96, ticks: 4096, capacity: 64 });
  long.emitters.forEach(e => { e.rate = 1; e.end = long.ticks; });
  long.materials.forEach(m => { m.reconnect = 0; m.branch = 6; });
  return [standard, large, dense, long].map(Current.normalize);
}

async function moduleFor(ref) {
  if (!ref) return { module: Current, source: await readFile(resolve(root, enginePath), 'utf8'), ref: 'working-tree' };
  const source = execFileSync('git', ['show', `${ref}:${enginePath}`], { cwd: root, encoding: 'utf8', maxBuffer: 2000000 });
  // Only the import locator changes; the comparison uses the same renderer for
  // both engines. Logical/pixel receipt equality is independently asserted.
  const renderer = pathToFileURL(resolve(root, dirname(enginePath), 'render.js')).href;
  const executable = source.replaceAll("'./render.js'", JSON.stringify(renderer)).replaceAll('"./render.js"', JSON.stringify(renderer));
  const module = await import(`data:text/javascript;base64,${Buffer.from(executable).toString('base64')}`);
  return { module, source, ref };
}

async function child() {
  const which = args.get('--child'), index = Number(args.get('--case'));
  if (!['current', 'baseline'].includes(which) || !Number.isInteger(index) || index < 0 || index > 3) throw new Error('Invalid benchmark child');
  if (which === 'baseline' && !baselineRef) throw new Error('Baseline SHA missing');
  const loaded = await moduleFor(which === 'baseline' ? baselineRef : null), E = loaded.module;
  const recipe = workloads()[index];
  // Small identical warmup reaches agent/field/environment paths without a large
  // retained image. Child-process peak RSS still includes this stated warmup.
  E.create(E.defaultRecipe({ width: 64, height: 64, ticks: 16, capacity: 32 })).runTo(16);
  global.gc?.();
  const memoryBefore = process.memoryUsage();
  let start = performance.now(); const runner = E.create(recipe); const allocationMs = performance.now() - start;
  start = performance.now(); runner.runTo(recipe.ticks); const simulationMs = performance.now() - start;
  const afterSimulation = process.memoryUsage();
  start = performance.now(); const pixels = runner.pixels(); const nativeRenderMs = performance.now() - start;
  start = performance.now(); const receipt = runner.receipt(); const receiptAfterRenderMs = performance.now() - start;
  start = performance.now(); const png = encodePNG(recipe.width, recipe.height, pixels); const pngMs = performance.now() - start;
  const afterExport = process.memoryUsage(), diagnostics = runner.diagnostics();
  process.stdout.write(JSON.stringify({ which, sourceRef: loaded.ref, engineSourceSha256: digest(loaded.source), title: recipe.title,
    dimensions: [recipe.width, recipe.height], targetTick: recipe.ticks, capacity: recipe.capacity,
    allocationMs, simulationMs, nativeRenderMs, receiptAfterRenderMs, pngMs, pngBytes: png.length,
    agentStepsPerSecond: diagnostics.agentSteps * 1000 / simulationMs, ticksPerSecond: recipe.ticks * 1000 / simulationMs,
    memoryBefore, afterSimulation, afterExport, peakProcessRssBytes: process.resourceUsage().maxRSS * 1024,
    diagnostics, receipt }));
}

function median(values) { const a = values.slice().sort((a, b) => a - b); return a[Math.floor(a.length / 2)]; }
async function parent() {
  if (args.has('--help')) { console.log('node --expose-gc scripts/benchmark-composition-intelligence-engine.mjs --repeats=3 [--baseline-ref=FULL_SHA] [--output=report.json]'); return; }
  const recipes = workloads(), runs = [];
  for (let repeat = 0; repeat < repeatCount; repeat++) for (let index = 0; index < recipes.length; index++) {
    const order = baselineRef ? (repeat % 2 ? ['current', 'baseline'] : ['baseline', 'current']) : ['current'];
    for (const which of order) {
      const command = ['--expose-gc', '--max-old-space-size=256', script, `--child=${which}`, `--case=${index}`];
      if (baselineRef) command.push(`--baseline-ref=${baselineRef}`);
      const child = spawnSync(process.execPath, command, { cwd: root, encoding: 'utf8', maxBuffer: 2000000, timeout: 120000 });
      if (child.status !== 0) throw new Error(`Benchmark child ${which}/${index} failed: ${child.error?.message ?? child.stderr}`);
      const result = JSON.parse(child.stdout); result.repeat = repeat; result.caseIndex = index; runs.push(result);
      process.stderr.write(`${which} ${index + 1}/${recipes.length} repeat ${repeat + 1}/${repeatCount}: ${result.simulationMs.toFixed(1)}ms simulation, ${result.nativeRenderMs.toFixed(1)}ms render\n`);
    }
  }
  const summaries = recipes.map((recipe, index) => {
    const current = runs.filter(x => x.caseIndex === index && x.which === 'current'), baseline = runs.filter(x => x.caseIndex === index && x.which === 'baseline');
    for (const run of [...current, ...baseline]) if (JSON.stringify(run.receipt) !== JSON.stringify(current[0].receipt)) throw new Error(`Receipt mismatch for ${recipe.title}; no performance comparison admitted`);
    const summarize = group => group.length ? { simulationMsMedian: median(group.map(x => x.simulationMs)), nativeRenderMsMedian: median(group.map(x => x.nativeRenderMs)), receiptAfterRenderMsMedian: median(group.map(x => x.receiptAfterRenderMs)), pngMsMedian: median(group.map(x => x.pngMs)), peakProcessRssBytesMax: Math.max(...group.map(x => x.peakProcessRssBytes)), active: group[0].diagnostics.active, peakActive: group[0].diagnostics.peakActive, refusedBirths: group[0].diagnostics.refusedBirths, segments: group[0].diagnostics.segments, receipt: group[0].receipt } : null;
    const c = summarize(current), b = summarize(baseline);
    return { title: recipe.title, receiptEquivalence: 'PASS', current: c, baseline: b, simulationRatioCurrentOverBaseline: b ? c.simulationMsMedian / b.simulationMsMedian : null };
  });
  const report = { version: 'fw-composition-intelligence-engine-benchmark-v1', capturedAt: new Date().toISOString(), runtime: process.version,
    platform: platform(), osRelease: release(), cpu: cpus()[0]?.model, logicalCpus: cpus().length, systemMemoryBytes: totalmem(),
    method: 'Fresh bounded-heap process per run, interleaved baseline/current repeats, complete receipt equality; peak RSS includes imports and identical small warmup. Host results are not Windows/TITAN measurements.',
    baselineRef: baselineRef ?? null, repeats: repeatCount, summaries, runs };
  const text = JSON.stringify(report, null, 2) + '\n';
  if (args.has('--output')) await writeFile(String(args.get('--output')), text); else process.stdout.write(text);
}
if (args.has('--child')) await child(); else await parent();

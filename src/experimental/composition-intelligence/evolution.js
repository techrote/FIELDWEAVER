import * as E from './engine.js';

function compositionEvolution(E) {
  const {normalize, recipeHash, limits} = E;
  const MUTATION_MODES = Object.freeze(['structure', 'flow', 'ecology', 'rhythm', 'palette', 'regional']);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), copy = v => JSON.parse(JSON.stringify(v));
  function integer(v, lo, hi, label) { if (!Number.isSafeInteger(v) || v < lo || v > hi) throw new RangeError(`${label} must be an integer in [${lo},${hi}]`); return v === 0 ? 0 : v; }
  function keys(v, names, label) { if (!v || typeof v !== 'object' || Array.isArray(v)) throw new TypeError(`${label} must be an object`); for (const k of Object.keys(v)) if (!names.includes(k)) throw new RangeError(`Unknown ${label} key ${k}`); }
  function mix(v) { v = (v + 0x9e3779b9) >>> 0; v = Math.imul(v ^ (v >>> 16), 0x21f0aaad) >>> 0; v = Math.imul(v ^ (v >>> 15), 0x735a2d97) >>> 0; return (v ^ (v >>> 15)) >>> 0; }
  const random = (seed, index, lane) => mix(seed ^ Math.imul(index + 1, 0x85ebca6b) ^ Math.imul(lane + 1, 0xc2b2ae35));
  const inside = (x, y, rect) => !rect || (x >= rect[0] && y >= rect[1] && x < rect[2] && y < rect[3]);
  function rectangle(v, r, label) { if (!Array.isArray(v) || v.length !== 4) throw new RangeError(`${label} needs four coordinates`); const out = v.map((n, i) => integer(n, 0, i % 2 ? r.height : r.width, label)); if (out[0] >= out[2] || out[1] >= out[3]) throw new RangeError(`${label} has no area`); return out; }
  function interval(v, label) { if (!Array.isArray(v) || v.length !== 2) throw new RangeError(`${label} needs a per-mille interval`); return [integer(v[0], 0, 1000, label), integer(v[1], v[0], 1000, label)]; }
  function locks(v, count, label) { if (!Array.isArray(v) || v.length > count) throw new RangeError(`Invalid ${label}`); const a = v.map(n => integer(n, 0, count - 1, label)).sort((x, y) => x - y); if (a.some((n, i) => i && a[i - 1] === n)) throw new RangeError(`Duplicate ${label}`); return a; }
  function normalizeConstraints(input, spec = {}) {
    const r = normalize(input); keys(spec, ['region', 'lockedFields', 'lockedEmitters', 'lockedMaterials', 'ranges', 'negativeSpace', 'edgeOccupancy', 'zones'], 'constraints');
    const range = spec.ranges ?? {}; keys(range, ['position', 'strength', 'speed', 'life', 'phase', 'color'], 'mutation ranges');
    const ranges = {}; for (const [name, value, max] of [['position', 32, 2048], ['strength', 128, 1024], ['speed', 80, 1024], ['life', 40, 4096], ['phase', 24, 4096], ['color', 24, 255]]) ranges[name] = integer(range[name] ?? value, 0, max, `${name} range`);
    const zones = spec.zones ?? [], names = new Set(); if (!Array.isArray(zones) || zones.length > 16) throw new RangeError('At most sixteen diagnostic zones');
    return {region: spec.region == null ? null : rectangle(spec.region, r, 'mutation region'), lockedFields: locks(spec.lockedFields ?? [], r.fields.length, 'field locks'), lockedEmitters: locks(spec.lockedEmitters ?? [], r.emitters.length, 'emitter locks'), lockedMaterials: locks(spec.lockedMaterials ?? [], r.materials.length, 'material locks'), ranges, negativeSpace: interval(spec.negativeSpace ?? [0, 1000], 'negative space'), edgeOccupancy: interval(spec.edgeOccupancy ?? [0, 1000], 'edge occupancy'), zones: zones.map(z => { keys(z, ['name', 'rect', 'occupancy'], 'zone'); if (typeof z.name !== 'string' || !z.name.trim() || z.name.length > 80 || names.has(z.name)) throw new RangeError('Invalid or duplicate zone name'); names.add(z.name); return {name: z.name, rect: rectangle(z.rect, r, 'zone rectangle'), occupancy: interval(z.occupancy, 'zone occupancy')}; })};
  }
  function describe(input, runner, spec = {}) {
    const r = normalize(input), constraints = normalizeConstraints(r, spec);
    if (!runner || typeof runner.pixels !== 'function' || typeof runner.receipt !== 'function') throw new TypeError('Engine runner required');
    const receipt = runner.receipt(); if (receipt.recipeHash !== recipeHash(r)) throw new RangeError('Descriptor recipe differs from rendered source');
    const pixels = runner.pixels(), W = r.width, H = r.height, N = W * H;
    if (!(pixels instanceof Uint8Array || pixels instanceof Uint8ClampedArray) || pixels.length !== N * 4) throw new RangeError('Exact complete RGBA pixels required');
    const mask = new Uint8Array(N), density = new Uint32Array(64), areas = new Uint32Array(64), directions = new Uint32Array(8), counts = new Uint32Array(constraints.zones.length);
    let occupied = 0, edges = 0, edgeArea = 0, boundary = 0, sx = 0, sy = 0, sx2 = 0, sy2 = 0, contrast = 0;
    const margin = Math.max(1, Math.trunc(Math.min(W, H) / 32));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, p = i * 4, cell = Math.min(7, Math.trunc(y * 8 / H)) * 8 + Math.min(7, Math.trunc(x * 8 / W)), edge = x < margin || y < margin || x >= W - margin || y >= H - margin; areas[cell]++; if (edge) edgeArea++;
      const delta = Math.abs(pixels[p] - r.background[0]) + Math.abs(pixels[p + 1] - r.background[1]) + Math.abs(pixels[p + 2] - r.background[2]); if (!delta) continue;
      mask[i] = 1; occupied++; density[cell]++; if (edge) edges++; const nx = Math.trunc(x * 1000 / W), ny = Math.trunc(y * 1000 / H); sx += nx; sy += ny; sx2 += nx * nx; sy2 += ny * ny; contrast += delta;
      for (let z = 0; z < constraints.zones.length; z++) if (inside(x, y, constraints.zones[z].rect)) counts[z]++;
    }
    const luminance = i => pixels[i * 4] * 54 + pixels[i * 4 + 1] * 183 + pixels[i * 4 + 2] * 19;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; if (!mask[i]) continue;
      if (!x || !y || x === W - 1 || y === H - 1 || !mask[i - 1] || !mask[i + 1] || !mask[i - W] || !mask[i + W]) boundary++;
      if (!x || !y || x === W - 1 || y === H - 1) continue;
      const dx = luminance(i + 1) - luminance(i - 1), dy = luminance(i + W) - luminance(i - W); if (!dx && !dy) continue;
      const bin = Math.abs(dx) > Math.abs(dy) * 2 ? (dx >= 0 ? 0 : 4) : Math.abs(dy) > Math.abs(dx) * 2 ? (dy >= 0 ? 2 : 6) : dx >= 0 ? (dy >= 0 ? 1 : 7) : (dy >= 0 ? 3 : 5); directions[bin]++;
    }
    const densityGrid = Array.from(density, (n, i) => Math.trunc(n * 1000 / areas[i])), total = directions.reduce((a, b) => a + b, 0), orientation = Array.from(directions, n => total ? Math.trunc(n * 1000 / total) : 0);
    const centroid = occupied ? [Math.trunc(sx / occupied), Math.trunc(sy / occupied)] : [500, 500], spread = occupied ? [Math.max(0, Math.trunc(sx2 / occupied) - centroid[0] ** 2), Math.max(0, Math.trunc(sy2 / occupied) - centroid[1] ** 2)] : [0, 0];
    const quadrants = [0, 0, 0, 0]; for (let i = 0; i < 64; i++) quadrants[(i >= 32 ? 2 : 0) + (i % 8 >= 4 ? 1 : 0)] += density[i];
    let horizontal = 0, vertical = 0; for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) horizontal += Math.abs(densityGrid[y * 8 + x] - densityGrid[y * 8 + 7 - x]); for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) vertical += Math.abs(densityGrid[y * 8 + x] - densityGrid[(7 - y) * 8 + x]);
    const regions = constraints.zones.map((z, i) => ({name: z.name, rect: [...z.rect], occupied: counts[i], occupancy: Math.trunc(counts[i] * 1000 / ((z.rect[2] - z.rect[0]) * (z.rect[3] - z.rect[1])))})), occupancy = Math.trunc(occupied * 1000 / N), edgeOccupancy = edgeArea ? Math.trunc(edges * 1000 / edgeArea) : 0;
    return {version: 'fw-composition-descriptor-v1', interpretation: 'Spatial diagnostics, not artistic quality or a beauty ranking', recipeHash: receipt.recipeHash, rgbaHash: receipt.rgbaHash, tick: receipt.tick, occupied, occupancy, negativeSpace: Math.trunc((N - occupied) * 1000 / N), edgeOccupancy, boundaryPixels: boundary, centroid, spread, quadrants, density: densityGrid, orientation, orientationBasis: 'local image-luminance gradient', directionalCoherence: total ? Math.trunc(Math.max(...[0, 1, 2, 3].map(i => directions[i] + directions[i + 4])) * 1000 / total) : 0, bilateralAgreement: [1000 - Math.trunc(horizontal / 32), 1000 - Math.trunc(vertical / 32)], meanContrast: occupied ? Math.trunc(contrast / occupied) : 0, regions, signature: [...densityGrid, ...orientation, ...centroid, occupancy, edgeOccupancy]};
  }
  function evaluateConstraints(d, c) {
    if (!d || !c) throw new TypeError('Descriptor and constraints required'); const violations = [];
    for (const [key, label] of [['negativeSpace', 'negative space'], ['edgeOccupancy', 'edge occupancy']]) { const range = c[key] ?? [0, 1000], value = integer(d[key], 0, 1000, key); if (value < range[0] || value > range[1]) violations.push({kind: key, value, expected: [...range], message: `${label} ${value}/1000 outside ${range[0]}–${range[1]}`}); }
    for (const zone of c.zones ?? []) { const found = d.regions.find(v => v.name === zone.name && v.rect.every((n, i) => n === zone.rect[i])); if (!found) throw new RangeError(`Descriptor lacks zone ${zone.name}`); if (found.occupancy < zone.occupancy[0] || found.occupancy > zone.occupancy[1]) violations.push({kind: 'zone', name: zone.name, value: found.occupancy, expected: [...zone.occupancy], message: `${zone.name} occupancy outside artist bounds`}); }
    return {pass: !violations.length, violations};
  }
  function validateSignature(d) { if (d.version !== 'fw-composition-descriptor-v1' || !Array.isArray(d.signature) || d.signature.length !== 76 || d.signature.some(n => !Number.isInteger(n) || n < 0 || n > 1000)) throw new RangeError('Invalid bounded spatial descriptor signature'); }
  function descriptorDistance(a, b) { validateSignature(a); validateSignature(b); return a.signature.reduce((sum, n, i) => sum + Math.abs(n - b.signature[i]), 0); }
  function selectDiverse(candidates, count = 6, options = {}) {
    if (!Array.isArray(candidates) || !candidates.length || candidates.length > 64) throw new RangeError('One to sixty-four rendered candidates required'); integer(count, 1, 64, 'selection count'); keys(options, ['constraints', 'preferredHashes'], 'selection options');
    const reference = normalize(candidates[0].recipe), tick = integer(candidates[0].descriptor?.tick, 0, reference.ticks, 'comparison tick'), preferred = options.preferredHashes ?? [];
    if (!Array.isArray(preferred) || preferred.length > 64 || preferred.some(h => typeof h !== 'string' || !/^[a-f0-9]{16}$/.test(h))) throw new RangeError('Invalid preferred identities');
    const rejected = [], valid = [], seenRecipes = new Set(), seenPixels = new Set();
    for (const candidate of candidates) {
      const r = normalize(candidate.recipe), hash = recipeHash(r), d = candidate.descriptor;
      if (!d || d.recipeHash !== hash || typeof d.rgbaHash !== 'string' || !/^[a-f0-9]{16}$/.test(d.rgbaHash)) throw new RangeError('Candidate descriptor identity mismatch'); validateSignature(d);
      if (r.version !== reference.version || r.width !== reference.width || r.height !== reference.height || d.tick !== tick) throw new RangeError('Diversity comparison requires matched schema, dimensions and exact tick');
      if (candidate.receipt && (candidate.receipt.recipeHash !== hash || candidate.receipt.rgbaHash !== d.rgbaHash || candidate.receipt.tick !== d.tick)) throw new RangeError('Candidate receipt and descriptor disagree');
      if (seenRecipes.has(hash) || seenPixels.has(d.rgbaHash)) { rejected.push({candidate, reason: 'duplicate recipe or exact image identity'}); continue; } seenRecipes.add(hash); seenPixels.add(d.rgbaHash);
      const result = evaluateConstraints(d, normalizeConstraints(r, options.constraints ?? {})); if (!result.pass) { rejected.push({candidate, reason: 'outside artist constraints', violations: result.violations}); continue; } valid.push(candidate);
    }
    valid.sort((a, b) => a.descriptor.recipeHash < b.descriptor.recipeHash ? -1 : a.descriptor.recipeHash > b.descriptor.recipeHash ? 1 : 0); const selected = [];
    for (const h of preferred) { const i = valid.findIndex(c => c.descriptor.recipeHash === h); if (i >= 0 && selected.length < count) selected.push(...valid.splice(i, 1)); }
    if (!selected.length && valid.length) { let best = 0, score = Infinity; for (let i = 0; i < valid.length; i++) { const distance = valid.reduce((sum, c) => sum + descriptorDistance(valid[i].descriptor, c.descriptor), 0); if (distance < score) { best = i; score = distance; } } selected.push(...valid.splice(best, 1)); }
    while (selected.length < count && valid.length) { let best = 0, separation = -1; for (let i = 0; i < valid.length; i++) { const distance = Math.min(...selected.map(c => descriptorDistance(valid[i].descriptor, c.descriptor))); if (distance > separation) { best = i; separation = distance; } } selected.push(...valid.splice(best, 1)); }
    for (const candidate of valid) rejected.push({candidate, reason: 'retained outside diversity subset'});
    return {selected, rejected, report: {method: 'central representative then farthest-point spatial coverage', interpretation: 'Diversity subset only; no artistic-quality ranking', input: candidates.length, selected: selected.length, constraintFailures: rejected.filter(v => v.reason === 'outside artist constraints').length}};
  }
  function eligible(r, c) { return {fields: r.fields.map((_, i) => i).filter(i => !c.lockedFields.includes(i) && (!c.region || r.fields[i].mask[0] < c.region[2] && r.fields[i].mask[2] > c.region[0] && r.fields[i].mask[1] < c.region[3] && r.fields[i].mask[3] > c.region[1])), emitters: r.emitters.map((_, i) => i).filter(i => !c.lockedEmitters.includes(i) && inside(r.emitters[i].x, r.emitters[i].y, c.region)), materials: r.materials.map((_, i) => i).filter(i => !c.lockedMaterials.includes(i) && (!c.region || r.emitters.some(e => e.material === i && inside(e.x, e.y, c.region))))}; }
  function lineage(r, parents, seed, method, operations) { if (!operations.length) throw new RangeError('Constraints permit no effective mutation'); r.lineage = {parents: parents.map(recipeHash), seed, method, operations}; return normalize(r); }
  function mutate(input, options) {
    keys(options, ['seed', 'index', 'mode', 'constraints'], 'mutation options'); const p = normalize(input), r = normalize(p), seed = integer(options.seed, 0, 0xffffffff, 'mutation seed'), index = integer(options.index ?? 0, 0, 63, 'sibling index'), mode = options.mode ?? MUTATION_MODES[index % 6];
    if (!MUTATION_MODES.includes(mode)) throw new RangeError('Unknown mutation mode'); const c = normalizeConstraints(p, options.constraints ?? {}), t = eligible(r, c), operations = []; let lane = 0, edits = 0;
    const choose = a => a.length ? a[random(seed, index, lane++) % a.length] : null, delta = n => n ? random(seed, index, lane++) % (n * 2 + 1) - n : 0;
    function change(o, k, amount, min, max, path) { const before = o[k], after = clamp(before + amount, min, max); if (before === after) return; o[k] = after === 0 ? 0 : after; operations.push(`${path}: ${before} -> ${after}`); edits++; }
    function localField(i) { if (i === null) return null; if (!c.region) return r.fields[i]; if (r.fields.length >= limits.fields) throw new RangeError('Region-conditioned mutation requires one free field slot'); const f = copy(r.fields[i]); f.parent = i; f.blend = 'add'; f.weight = 256; f.mask = [Math.max(f.mask[0], c.region[0]), Math.max(f.mask[1], c.region[1]), Math.min(f.mask[2], c.region[2]), Math.min(f.mask[3], c.region[3])]; f.maskShape = 'rect'; f.paint = []; f.strength = 0; r.fields.push(f); operations.push(`Insert local influence from field ${i}, retain parent support inside ${c.region.join(',')}`); return f; }
    function localMaterial(i) { if (i === null) return null; if (!c.region) return r.materials[i]; const emitters = t.emitters.filter(e => r.emitters[e].material === i); if (!emitters.length) return null; if (r.materials.length >= limits.materials) throw new RangeError('Regional ecology requires one free material slot'); const m = copy(r.materials[i]), target = r.materials.length; r.materials.push(m); for (const e of emitters) r.emitters[e].material = target; operations.push(`Clone material ${i} as ${target} for emitters ${emitters.join(',')}; original transition references retained`); return m; }
    const bx = c.region ? [c.region[0], c.region[2] - 1] : [0, r.width - 1], by = c.region ? [c.region[1], c.region[3] - 1] : [0, r.height - 1];
    if (mode === 'structure' || mode === 'regional') {
      const ei = choose(t.emitters); if (ei !== null) { const e = r.emitters[ei]; change(e, 'x', delta(c.ranges.position), ...bx, `emitter ${ei} x`); change(e, 'y', delta(c.ranges.position), ...by, `emitter ${ei} y`); if (!c.region) { change(e, 'dx', delta(c.ranges.position), -r.width, r.width, `emitter ${ei} extent x`); change(e, 'dy', delta(c.ranges.position), -r.height, r.height, `emitter ${ei} extent y`); } }
      const fi = choose(t.fields), f = localField(fi); if (f) { change(f, 'strength', delta(c.ranges.strength), -1024, 1024, `field ${r.fields.indexOf(f)} strength`); if (!c.region) { change(f, 'x', delta(c.ranges.position), 0, r.width - 1, `field ${fi} x`); change(f, 'y', delta(c.ranges.position), 0, r.height - 1, `field ${fi} y`); } }
    }
    if (mode === 'flow') {
      const fi = choose(t.fields), f = localField(fi); if (f) { change(f, 'strength', delta(c.ranges.strength), -1024, 1024, `field ${r.fields.indexOf(f)} strength`); change(f, 'dx', delta(c.ranges.strength), -256, 256, `field direction x`); change(f, 'dy', delta(c.ranges.strength), -256, 256, `field direction y`); if (!c.region) change(f, 'scale', delta(Math.min(4, Math.trunc(c.ranges.strength / 64))), 1, 16, `field ${fi} scale`); }
      const ei = choose(t.emitters); if (ei !== null) { change(r.emitters[ei], 'vx', delta(c.ranges.speed), -1024, 1024, `emitter ${ei} launch x`); change(r.emitters[ei], 'vy', delta(c.ranges.speed), -1024, 1024, `emitter ${ei} launch y`); }
    }
    if (mode === 'ecology') {
      const m = localMaterial(choose(t.materials)); if (m) { for (const key of ['trail', 'crowd', 'nutrient']) change(m, key, delta(c.ranges.strength), -256, 256, `material ${r.materials.indexOf(m)} ${key}`); change(m, 'speed', delta(c.ranges.speed), 16, 1024, 'material speed'); change(m, 'life', delta(c.ranges.life), 1, limits.ticks, 'material lifetime'); change(m, 'branch', delta(c.ranges.strength), 0, 1000, 'material branching'); }
    }
    if (mode === 'rhythm') {
      const rhythmic = t.emitters.filter((_, i) => i % 2 === index % 2);
      for (const ei of (rhythmic.length ? rhythmic : t.emitters).slice(0, 24)) { const e = r.emitters[ei], duration = e.end - e.start; let next = clamp(e.start + delta(c.ranges.phase), 0, r.ticks - duration); if (next === e.start && c.ranges.phase) next = e.start < r.ticks - duration ? Math.min(r.ticks - duration, e.start + c.ranges.phase) : Math.max(0, e.start - c.ranges.phase); if (next !== e.start) { operations.push(`emitter ${ei} window ${e.start}..${e.end} -> ${next}..${next + duration}`); e.start = next; e.end = next + duration; edits++; } }
      if (!c.region && r.commands.length) { const command = r.commands[random(seed, index, lane++) % r.commands.length]; const locked = command.type.startsWith('field-') ? c.lockedFields.includes(command.target) : command.type.startsWith('emitter-') ? c.lockedEmitters.includes(command.target) : command.type.startsWith('material-') ? c.lockedMaterials.includes(command.target) : false; if (!locked) change(command, 'tick', delta(c.ranges.phase), 0, r.ticks - 1, `command ${command.id} tick`); }
    }
    if (mode === 'palette') {
      const mi = choose(t.materials), m = localMaterial(mi); if (m) {
        const ci = m.color, scoped = Boolean(c.region) || r.materials.some((v, i) => i !== r.materials.indexOf(m) && v.color === ci && c.lockedMaterials.includes(i));
        if (scoped) { if (r.materials.some(v => ['dust', 'fracture'].includes(v.mode)) || r.commands.some(v => v.type === 'palette-shift')) throw new RangeError('Scoped palette extension would change shared dust/fracture or palette-shift indexing; choose nonchromatic regional mutation'); if (r.palette.length >= limits.palette) throw new RangeError('Local chromatic mutation requires a free palette slot'); r.palette.push([...r.palette[ci]]); m.color = r.palette.length - 1; operations.push(`Clone palette ${ci} as ${m.color}`); }
        for (let channel = 0; channel < 3; channel++) change(r.palette[m.color], channel, delta(c.ranges.color), 0, 255, `palette ${m.color} channel ${channel}`);
      }
    }
    if (!edits) throw new RangeError('Constraints permit no effective mutation; unlock targets or increase ranges');
    return lineage(r, [p], seed, `composition-${mode}-v1`, operations);
  }
  function refine(input, options) {
    keys(options, ['seed', 'count', 'constraints'], 'refinement options'); const count = integer(options.count ?? 12, 1, 64, 'candidate count'), r = normalize(input), c = normalizeConstraints(r, options.constraints ?? {});
    const paletteUnsafe = Boolean(c.region || c.lockedMaterials.length) && (r.materials.some(m => ['dust', 'fracture'].includes(m.mode)) || r.commands.some(v => v.type === 'palette-shift'));
    return Array.from({length: count}, (_, index) => { const requested = MUTATION_MODES[index % 6], mode = requested === 'palette' && paletteUnsafe ? 'regional' : requested; const child = mutate(r, {seed: options.seed, index, mode, constraints: c}); if (mode !== requested) { child.lineage.operations.push('Palette slot held because scope shares dynamic palette indexing; this sibling explores a regional influence instead'); return normalize(child); } return child; });
  }
  function recombine(inputs, options) {
    if (!Array.isArray(inputs) || inputs.length < 2 || inputs.length > 8) throw new RangeError('Two to eight parents required'); keys(options, ['seed', 'constraints'], 'recombination options');
    const parents = inputs.map(normalize), first = parents[0], r = normalize(first), seed = integer(options.seed, 0, 0xffffffff, 'recombination seed'); if (new Set(parents.map(recipeHash)).size !== parents.length) throw new RangeError('Recombination parents must have distinct identities');
    for (const p of parents) if (p.version !== first.version || p.width !== first.width || p.height !== first.height || p.ticks !== first.ticks) throw new RangeError('Recombination requires matched schema, domain and duration');
    const c = normalizeConstraints(r, options.constraints ?? {}), targets = eligible(r, c), operations = [];
    if (!targets.fields.length) throw new RangeError('Unlock a field before inheriting a new hierarchy');
    for (let pi = 1; pi < parents.length; pi++) {
      const donor = parents[pi], z = random(seed, pi, 73), available = donor.fields.map((_, i) => i).filter(i => !c.region || donor.fields[i].mask[0] < c.region[2] && donor.fields[i].mask[2] > c.region[0] && donor.fields[i].mask[1] < c.region[3] && donor.fields[i].mask[3] > c.region[1]); if (!available.length) continue;
      const chosen = available[z % available.length], ancestry = []; for (let id = chosen; id >= 0; id = donor.fields[id].parent) ancestry.unshift(id);
      if (r.fields.length + ancestry.length > limits.fields) throw new RangeError('Inherited hierarchy exceeds field capacity'); const mapping = new Map();
      for (const id of ancestry) { const f = copy(donor.fields[id]); f.parent = f.parent < 0 ? -1 : mapping.get(f.parent); if (c.region) { f.mask = [Math.max(f.mask[0], c.region[0]), Math.max(f.mask[1], c.region[1]), Math.min(f.mask[2], c.region[2]), Math.min(f.mask[3], c.region[3])]; if (f.mask[0] >= f.mask[2] || f.mask[1] >= f.mask[3]) throw new RangeError('Inherited hierarchy has no support in region'); } mapping.set(id, r.fields.length); r.fields.push(f); }
      operations.push(`Parent ${recipeHash(donor)}: field ${chosen}, ancestry [${ancestry.join(',')}] -> fields [${ancestry.map(id => mapping.get(id)).join(',')}]`);
      if (!c.region && targets.materials.length && (z & 1)) { const mi = targets.materials[(z >>> 8) % targets.materials.length], di = (z >>> 16) % donor.materials.length; if (!r.materials.some(m => m.nextMaterial === mi)) { for (const key of ['trail', 'nutrient', 'crowd', 'foreign', 'deposit', 'consume', 'reinforce', 'erosion', 'metabolism', 'reconnect', 'maxGeneration', 'branchSpread']) r.materials[mi][key] = donor.materials[di][key]; operations.push(`Parent ${recipeHash(donor)}: material ${di} environmental response -> material ${mi}; recipient mode, palette and lifecycle references retained`); } }
    }
    return lineage(r, parents, seed, 'composition-multi-parent-v1', operations);
  }
  return {MUTATION_MODES, normalizeConstraints, describe, evaluateConstraints, descriptorDistance, selectDiverse, mutate, refine, recombine};
}
const evolution = compositionEvolution(E);
const {MUTATION_MODES, normalizeConstraints, describe, evaluateConstraints, descriptorDistance, selectDiverse, mutate, refine, recombine} = evolution;
export {MUTATION_MODES, normalizeConstraints, describe, evaluateConstraints, descriptorDistance, selectDiverse, mutate, refine, recombine};

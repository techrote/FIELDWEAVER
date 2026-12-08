import * as E from './engine.js';
import * as V from './evolution.js';
import * as X from './render.js';
import * as A from './authoring.js';
import {originals, portfolioMetadata} from './originals.js';

// All timing in this file schedules presentation work only. Canonical changes
// are explicit recipe operations or exact integer tick requests.
export function startStudio() {
  const $ = id => document.getElementById(id);
  const clone = value => JSON.parse(JSON.stringify(value));
  const catalog = originals();
  if (!Array.isArray(catalog) || !catalog.length) throw new Error('No authored compositions are available');
  const catalogHashes = new Map(catalog.map((source, index) => [E.recipeHash(source), index]));
  let recipe = E.normalize(catalog[0]), runner = E.create(recipe), raster = X.createRaster(recipe);
  let field = 0, material = 0, emitter = 0;
  let constraints = V.normalizeConstraints(recipe), pinned = [], variants = [];
  const history = [], future = [];
  let generation = 0, importRequest = 0, playing = false, exportController = null, activeJob = 'idle';
  let drag = null, cursor = [Math.floor(recipe.width / 2), Math.floor(recipe.height / 2)];
  let imageData = null, lastPixels = null, diagnostic = null, diagnosticTick = -1;
  let lastDraw = -Infinity, lastReceipt = null;
  let profile = {ticks: 0, simulationMs: 0, renderMs: 0, lastBatchMs: 0, maxBatchMs: 0};
  const smallSurface = document.createElement('canvas');

  const status = (message, error = false) => {
    $('status').textContent = message;
    $('status').dataset.error = String(error);
  };
  function integer(id, min = -2147483647, max = 2147483647) {
    const raw = $(id).value;
    const value = Number(raw);
    if (!raw.trim() || !Number.isSafeInteger(value) || value < min || value > max) throw new RangeError(`${$(id).closest('label')?.firstChild?.textContent?.trim() || id} must be an integer in [${min}, ${max}]`);
    return value === 0 ? 0 : value;
  }
  function safe(action) {
    return (...args) => {
      try {
        const result = action(...args);
        if (result?.catch) result.catch(error => report(error));
      } catch (error) { report(error); }
    };
  }
  function report(error) {
    status(`Refused: ${error.message}. Current valid recipe and completed tick remain available.`, true);
  }
  const on = (id, event, action) => $(id).addEventListener(event, safe(action));
  const click = (id, action) => on(id, 'click', action);
  const change = (id, action) => on(id, 'change', action);
  function button(text, action, title = '') {
    const node = document.createElement('button'); node.textContent = text;
    if (title) node.title = title;
    node.addEventListener('click', safe(action)); return node;
  }
  function select(node, entries, chosen = 0) {
    node.replaceChildren(...entries.map(entry => {
      const option = document.createElement('option');
      option.value = String(typeof entry === 'object' ? entry.value : entry);
      option.textContent = String(typeof entry === 'object' ? entry.label : entry);
      return option;
    }));
    node.value = String(chosen);
  }
  function numeric(parent, key, label, value, min, max, action, hint) {
    const wrapper = document.createElement('label'), input = document.createElement('input');
    wrapper.textContent = label; input.type = 'number'; input.min = String(min); input.max = String(max); input.step = '1'; input.value = String(value); input.dataset.property = key;
    if (hint) { input.title = hint; wrapper.title = hint; }
    input.addEventListener('change', safe(() => {
      const n = Number(input.value);
      if (!input.value.trim() || !Number.isSafeInteger(n) || n < min || n > max) throw new RangeError(`${label} must be an integer in [${min}, ${max}]`);
      return action(n);
    }));
    wrapper.append(input); parent.append(wrapper);
  }
  function enumInput(parent, key, label, entries, chosen, action) {
    const wrapper = document.createElement('label'), input = document.createElement('select');
    wrapper.textContent = label; input.dataset.property = key;
    select(input, entries, chosen); input.addEventListener('change', safe(() => action(input.value)));
    wrapper.append(input); parent.append(wrapper);
  }
  function setJob(name) {
    activeJob = name;
    document.documentElement.dataset.intelligenceBusy = name;
    $('play').disabled = name === 'replay';
    $('cancel-work').disabled = name === 'idle';
    $('save-render').disabled = name === 'export';
  }
  function cancel() {
    generation++; playing = false;
    if (exportController) { exportController.abort(); exportController = null; }
    setJob('idle'); return generation;
  }
  const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));
  function resetRunner(nextRunner, nextRaster) {
    runner = nextRunner ?? E.create(recipe); raster = nextRaster ?? X.createRaster(recipe);
    lastReceipt = null; lastPixels = null; imageData = null; diagnostic = null; diagnosticTick = -1;
    profile = {ticks: 0, simulationMs: 0, renderMs: 0, lastBatchMs: 0, maxBatchMs: 0};
  }
  function appendRaster(run, target) {
    target.append(run.iterateSegments(target.count));
  }
  function paint(canvas, pixels, width, height) {
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), 0, 0);
  }
  function thumbnail(canvas, pixels, width, height) {
    const factor = Math.min(1, 360 / width, 270 / height);
    canvas.width = Math.max(1, Math.round(width * factor)); canvas.height = Math.max(1, Math.round(height * factor));
    paint(smallSurface, pixels, width, height);
    const context = canvas.getContext('2d'); context.imageSmoothingEnabled = true;
    context.drawImage(smallSurface, 0, 0, canvas.width, canvas.height);
  }
  function density(pixels) {
    const bins = new Uint32Array(64), totals = new Uint32Array(64);
    for (let y = 0; y < recipe.height; y++) for (let x = 0; x < recipe.width; x++) {
      const index = Math.min(7, Math.floor(y * 8 / recipe.height)) * 8 + Math.min(7, Math.floor(x * 8 / recipe.width));
      totals[index]++;
      const p = (y * recipe.width + x) * 4;
      if (pixels[p] !== recipe.background[0] || pixels[p + 1] !== recipe.background[1] || pixels[p + 2] !== recipe.background[2]) bins[index]++;
    }
    return Array.from(bins, (count, i) => totals[i] ? Math.floor(count * 1000 / totals[i]) : 0);
  }
  function drawGuides() {
    const canvas = $('overlay');
    if (canvas.width !== recipe.width || canvas.height !== recipe.height) { canvas.width = recipe.width; canvas.height = recipe.height; }
    const context = canvas.getContext('2d'); context.clearRect(0, 0, canvas.width, canvas.height);
    const scale = recipe.width / Math.max(1, canvas.getBoundingClientRect().width);
    context.lineWidth = Math.max(1, scale);
    const view = $('diagnostic-view').value;
    const caption = $('diagnostic-caption');
    caption.hidden = view === 'artwork';
    caption.textContent = view === 'density'
      ? `Occupied-pixel density · tick ${diagnosticTick} · 8 × 8 spatial bins; warmer cells contain more occupied pixels.`
      : view === 'regions'
        ? `Density regions · ${(constraints.zones ?? []).map(zone => `${zone.name} [${zone.rect.join(', ')}] · target ${zone.occupancy.join('–')} ‰`).join('; ') || 'Add a named density region in the development controls.'}`
        : '';
    if (view === 'density' && diagnostic) {
      for (let i = 0; i < 64; i++) {
        const strength = diagnostic[i] / 1000;
        context.fillStyle = `rgba(237,180,120,${0.07 + strength * 0.55})`;
        context.fillRect((i % 8) * recipe.width / 8, Math.floor(i / 8) * recipe.height / 8, recipe.width / 8, recipe.height / 8);
      }
    }
    if (view === 'regions') {
      const zones = constraints.zones ?? [];
      for (const zone of zones) {
        const [l, t, r, b] = zone.rect; context.fillStyle = 'rgba(142,215,194,.10)'; context.fillRect(l, t, r - l, b - t);
        context.strokeStyle = '#8ed7c2'; context.strokeRect(l, t, r - l, b - t);
      }
    }
    if (!$('show-overlay').checked) return;
    const f = recipe.fields[field];
    context.strokeStyle = 'rgba(142,215,194,.7)'; context.setLineDash([5 * scale, 4 * scale]);
    const [l, t, r, b] = f.mask;
    if (f.maskShape === 'ellipse') { context.beginPath(); context.ellipse((l + r) / 2, (t + b) / 2, (r - l) / 2, (b - t) / 2, 0, 0, Math.PI * 2); context.stroke(); }
    else context.strokeRect(l + .5, t + .5, r - l - 1, b - t - 1);
    context.setLineDash([]);
    for (const stroke of f.paint) {
      context.strokeStyle = stroke.value < 0 ? 'rgba(240,165,150,.24)' : 'rgba(142,215,194,.20)';
      context.beginPath(); context.arc(stroke.x, stroke.y, stroke.radius, 0, Math.PI * 2); context.stroke();
    }
    const cross = (x, y, color) => {
      const radius = 6 * scale; context.strokeStyle = color; context.beginPath(); context.moveTo(x - radius, y); context.lineTo(x + radius, y); context.moveTo(x, y - radius); context.lineTo(x, y + radius); context.stroke();
    };
    cross(f.x, f.y, '#8ed7c2');
    const e = recipe.emitters[emitter]; cross(e.x, e.y, '#edb478');
    if (constraints.region) {
      const [x0, y0, x1, y1] = constraints.region;
      context.strokeStyle = '#c9b1e7'; context.setLineDash([8 * scale, 4 * scale]); context.strokeRect(x0, y0, x1 - x0, y1 - y0); context.setLineDash([]);
    }
    const tool = $('canvas-tool').value;
    if (tool === 'paint' || tool === 'erase') {
      context.strokeStyle = tool === 'erase' ? '#f0a596' : '#b8eac8';
      context.beginPath(); context.arc(cursor[0], cursor[1], Number($('brush-radius').value) || 1, 0, Math.PI * 2); context.stroke();
    } else cross(cursor[0], cursor[1], 'rgba(235,238,225,.7)');
    if (drag && ['paint', 'erase'].includes(drag.tool)) {
      context.strokeStyle = drag.tool === 'erase' ? '#f0a596' : '#b8eac8'; context.beginPath();
      drag.points.forEach(([x, y], i) => i ? context.lineTo(x, y) : context.moveTo(x, y)); context.stroke();
    }
    if (drag && ['mask', 'region'].includes(drag.tool)) {
      const [x0, y0] = drag.points[0], [x1, y1] = drag.points.at(-1);
      context.strokeStyle = '#edb478'; context.strokeRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
    }
  }
  function metrics(data) {
    const active = data.active ?? data.activeAgents ?? 0;
    const segments = data.segments ?? data.segmentCount ?? raster.count;
    const refused = data.refusedBirths ?? data.rejected ?? 0;
    const bytes = data.bytes ?? data.memoryBytes ?? data.allocatedBytes ?? 0;
    const rows = [
      ['Active agents', `${active} / ${recipe.capacity}`], ['Journal segments', `${segments.toLocaleString()} / ${recipe.segmentCapacity.toLocaleString()}`],
      ['Refused births', refused.toLocaleString()], ['Measured tick rate', profile.simulationMs ? `${(profile.ticks * 1000 / profile.simulationMs).toFixed(1)} / s` : '—'],
      ['Last raster update', `${profile.renderMs.toFixed(1)} ms`], ['Tracked model memory', bytes ? `${(bytes / 1048576).toFixed(2)} MiB` : 'See ledger']
    ];
    $('metrics').replaceChildren(...rows.map(([label, value]) => { const item = document.createElement('div'), strong = document.createElement('strong'), caption = document.createElement('span'); item.className = 'metric'; strong.textContent = value; caption.textContent = label; item.append(strong, caption); return item; }));
    const populations = data.populations ?? data.populationCounts;
    const hashes = lastReceipt && lastReceipt.tick === runner.tick ? `\nRGBA ${lastReceipt.rgbaHash} · State ${lastReceipt.stateHash}\nEnvironment ${lastReceipt.environmentHash} · Journal ${lastReceipt.segmentHash}` : '\nExact receipt is calculated when paused, sought or exported.';
    $('diagnostics').textContent = `Tick ${runner.tick} / ${recipe.ticks} · ${E.VERSION}\n${populations ? `Active populations [${Array.from(populations).join(', ')}] · ` : ''}Births ${data.births ?? '—'} · Branches ${data.branches ?? '—'} · Reconnections ${data.reconnections ?? '—'}\nTransient raster ${(raster.bytes / 1048576).toFixed(2)} MiB · slowest observed simulation batch ${profile.maxBatchMs.toFixed(1)} ms${hashes}`;
  }
  function drawRaw(final = false) {
    const started = performance.now();
    appendRaster(runner, raster); lastPixels = raster.pixels();
    const canvas = $('plate');
    if (canvas.width !== recipe.width || canvas.height !== recipe.height) { canvas.width = recipe.width; canvas.height = recipe.height; imageData = null; }
    if (!imageData) imageData = new ImageData(recipe.width, recipe.height);
    imageData.data.set(lastPixels); canvas.getContext('2d').putImageData(imageData, 0, 0);
    profile.renderMs = performance.now() - started; lastDraw = performance.now();
    $('seek').value = String(runner.tick); $('progress').value = runner.tick;
    if (final || $('diagnostic-view').value !== 'artwork') { diagnostic = density(lastPixels); diagnosticTick = runner.tick; }
    if (final) {
      lastReceipt = runner.receipt();
      canvas.dataset.rgbaHash = lastReceipt.rgbaHash; canvas.dataset.stateHash = lastReceipt.stateHash; canvas.dataset.receiptTick = String(runner.tick);
      // The independent incremental view must agree with the engine's full-raster receipt.
      const viewHash = X.hashPixels(lastPixels);
      if (viewHash !== lastReceipt.rgbaHash) throw new Error('Incremental preview disagrees with the canonical experimental raster');
    }
    canvas.dataset.tick = String(runner.tick); metrics(runner.diagnostics()); drawGuides();
  }
  function draw(final = false) {
    try {
      drawRaw(final);
      $('plate').dataset.renderState = 'ready';
      return true;
    } catch (error) {
      $('plate').dataset.renderState = 'refused';
      $('seek').value = String(runner.tick); $('progress').value = runner.tick;
      metrics(runner.diagnostics());
      status(`Preview / receipt refused at tick ${runner.tick}: ${error.message}. Exact model state remains saveable; displayed pixels are from the last successful raster.`, true);
      return false;
    }
  }
  function simulateBatch(run, ceiling) {
    const started = performance.now(), before = run.tick;
    do {
      if (!run.step()) break;
    } while (run.tick < ceiling && performance.now() - started < 6);
    const elapsed = performance.now() - started;
    return {ticks: run.tick - before, ms: elapsed};
  }
  async function replay(target, {live = false, message = 'Reached'} = {}) {
    if (!Number.isSafeInteger(target) || target < 0 || target > recipe.ticks) throw new RangeError('Seek target is outside this recipe');
    const token = cancel();
    if (target < runner.tick) resetRunner();
    playing = live; setJob('replay');
    try {
      while (runner.tick < target) {
        if (token !== generation) return false;
        const rate = integer('rate', 1, 64), end = Math.min(target, runner.tick + rate);
        const result = simulateBatch(runner, end);
        profile.ticks += result.ticks; profile.simulationMs += result.ms; profile.lastBatchMs = result.ms; profile.maxBatchMs = Math.max(profile.maxBatchMs, result.ms);
        if ((performance.now() - lastDraw > 80 || runner.tick === target) && !draw(false)) { playing = false; setJob('idle'); return false; }
        if (!result.ticks && runner.tick < target) throw new Error('Simulation stopped before the requested tick');
        await nextFrame();
      }
      if (token !== generation) return false;
      playing = false; setJob('idle'); if (!draw(true)) return false;
      status(`${message} tick ${runner.tick} · exact replay complete.`);
      return true;
    } catch (error) {
      if (token === generation) { playing = false; setJob('idle'); draw(true); report(error); }
      return false;
    }
  }
  async function detached(source, tick, token, progress) {
    const run = E.create(source);
    while (run.tick < tick) {
      if (token !== generation) return null;
      const result = simulateBatch(run, Math.min(tick, run.tick + 12));
      if (!result.ticks && run.tick < tick) throw new Error('Candidate stopped before target tick');
      if (progress) progress(run.tick, tick);
      await nextFrame();
    }
    return token === generation ? run : null;
  }
  function capture() { return {recipe: E.normalize(recipe), tick: runner.tick, constraints: clone(constraints)}; }
  function remember() { history.push(capture()); if (history.length > A.workspaceLimits.history) history.shift(); future.length = 0; }
  async function adopt(source, message, options = {}) {
    const next = E.normalize(source), nextConstraints = V.normalizeConstraints(next, options.constraints ?? constraints);
    const target = options.tick ?? ($('edit-behavior').value === 'current' ? Math.min(runner.tick, next.ticks) : 0);
    if (!Number.isSafeInteger(target) || target < 0 || target > next.ticks) throw new RangeError('Requested authoring view tick is invalid');
    const nextRunner = E.create(next), nextRaster = X.createRaster(next);
    const nextPinned = options.pinned ? options.pinned.map(E.normalize) : pinned;
    const resume = options.resume ?? playing;
    if (options.record !== false) remember();
    cancel(); recipe = next; constraints = nextConstraints; pinned = nextPinned; drag = null;
    field = Math.min(options.selection?.field ?? field, recipe.fields.length - 1); material = Math.min(options.selection?.material ?? material, recipe.materials.length - 1); emitter = Math.min(options.selection?.emitter ?? emitter, recipe.emitters.length - 1);
    if (options.clearVariants) { variants = []; $('family').replaceChildren(); }
    if (options.resetExport) fullCrop();
    cursor = [Math.min(cursor[0], recipe.width - 1), Math.min(cursor[1], recipe.height - 1)];
    resetRunner(nextRunner, nextRaster); sync(); if (!draw(true)) return;
    if (options.resetExport) matchingOutput('width');
    if (!target) status(`${message} · tick 0.`);
    else {
      status(`${message} · replaying the edited recipe to exact tick ${target}…`);
      const completed = await replay(target, {message});
      if (!completed) return;
    }
    if (resume && runner.tick < recipe.ticks) await replay(recipe.ticks, {live: true, message});
  }
  function edit(message, operation, options = {}) { return adopt(A.authoredEdit(recipe, message, operation), message, options); }
  function readConstraints() {
    const ranges = {};
    for (const key of ['position', 'strength', 'speed', 'life', 'phase', 'color']) ranges[key] = integer(`range-${key}`, 0);
    const locks = key => [...$(`${key}-locks`).querySelectorAll('input:checked')].map(node => Number(node.value));
    return V.normalizeConstraints(recipe, {
      ...constraints,
      region: $('region-enabled').checked ? [integer('region-left', 0), integer('region-top', 0), integer('region-right', 1), integer('region-bottom', 1)] : null,
      ranges, negativeSpace: [integer('negative-min', 0, 1000), integer('negative-max', 0, 1000)], edgeOccupancy: [integer('edge-min', 0, 1000), integer('edge-max', 0, 1000)],
      lockedFields: locks('field'), lockedMaterials: locks('material'), lockedEmitters: locks('emitter')
    });
  }
  function syncLocks(id, items, chosen, label) {
    $(id).replaceChildren(...items.map((item, index) => {
      const wrapper = document.createElement('label'), input = document.createElement('input'), text = document.createElement('span');
      input.type = 'checkbox'; input.value = String(index); input.checked = chosen.includes(index); text.textContent = `${index} · ${label(item)}`;
      input.addEventListener('change', safe(() => { constraints = readConstraints(); drawGuides(); })); wrapper.append(input, text); return wrapper;
    }));
  }
  function syncConstraints() {
    const region = constraints.region ?? [0, 0, recipe.width, recipe.height];
    ['left', 'top', 'right', 'bottom'].forEach((key, index) => { $(`region-${key}`).value = String(region[index]); $(`region-${key}`).max = String(index % 2 ? recipe.height : recipe.width); });
    $('region-enabled').checked = Boolean(constraints.region);
    for (const key of ['position', 'strength', 'speed', 'life', 'phase', 'color']) $(`range-${key}`).value = String(constraints.ranges[key]);
    $('negative-min').value = String(constraints.negativeSpace[0]); $('negative-max').value = String(constraints.negativeSpace[1]);
    $('edge-min').value = String(constraints.edgeOccupancy[0]); $('edge-max').value = String(constraints.edgeOccupancy[1]);
    syncLocks('field-locks', recipe.fields, constraints.lockedFields, item => item.type);
    syncLocks('material-locks', recipe.materials, constraints.lockedMaterials, item => item.mode);
    syncLocks('emitter-locks', recipe.emitters, constraints.lockedEmitters, item => item.shape);
    $('zones').replaceChildren(...constraints.zones.map((zone, index) => { const row = document.createElement('div'), text = document.createElement('span'); row.className = 'event'; text.textContent = `${zone.name}: ${zone.occupancy[0]}–${zone.occupancy[1]} ‰ in [${zone.rect.join(', ')}]`; row.append(text, button('Remove', () => { constraints = V.normalizeConstraints(recipe, {...readConstraints(), zones: constraints.zones.filter((_, i) => i !== index)}); syncConstraints(); drawGuides(); })); return row; }));
  }
  function sync() {
    $('art-title').textContent = recipe.title; $('title').value = recipe.title; $('seed').value = String(recipe.seed);
    const hash = E.recipeHash(recipe); $('identity').textContent = `${E.VERSION}\n${hash}`; $('identity').dataset.recipeHash = hash;
    $('lineage').textContent = recipe.lineage ? `${recipe.lineage.method} · parents ${recipe.lineage.parents.join(', ')} · ${recipe.lineage.operations.join(' / ')}` : 'Authored root · no mutation parent';
    const sourceIndex = catalogHashes.get(hash) ?? -1, metadata = sourceIndex >= 0 ? portfolioMetadata[sourceIndex] : null;
    $('family-label').textContent = sourceIndex >= 0 ? `${metadata?.family ?? 'Original'} · ${sourceIndex + 1} / ${catalog.length}` : 'Authored development';
    $('art-family').textContent = sourceIndex >= 0 ? `${metadata?.family ?? 'ORIGINAL'} / EXPERIMENTAL COLLECTION` : 'AUTHORED DEVELOPMENT / EXPERIMENTAL';
    $('art-intent').textContent = metadata?.intent ?? '';
    for (const [id, value, max] of [['new-width', recipe.width, E.limits.width], ['new-height', recipe.height, E.limits.height], ['new-ticks', recipe.ticks, E.limits.ticks], ['new-capacity', recipe.capacity, E.limits.agents]]) { $(id).value = String(value); $(id).max = String(max); }
    $('seek').max = String(recipe.ticks); $('progress').max = recipe.ticks; $('candidate-tick').max = String(recipe.ticks); $('candidate-tick').value = String(Math.min(Number($('candidate-tick').value) || recipe.ticks, recipe.ticks));
    $('command-tick').max = String(recipe.ticks - 1); $('ramp-end').max = String(recipe.ticks - 1);
    $('undo').disabled = !history.length; $('redo').disabled = !future.length;
    select($('field-select'), recipe.fields.map((f, i) => ({value: i, label: `${i} · ${f.type}${f.parent >= 0 ? ` / parent ${f.parent}` : ''}`})), field);
    select($('material-select'), recipe.materials.map((m, i) => ({value: i, label: `${i} · ${m.mode} / population ${m.population}`})), material);
    select($('emitter-select'), recipe.emitters.map((e, i) => ({value: i, label: `${i} · ${e.shape} / material ${e.material}`})), emitter);
    $('field-up').disabled = field === 0; $('field-down').disabled = field === recipe.fields.length - 1;
    $('remove-field').disabled = recipe.fields.length <= 1; $('add-field').disabled = recipe.fields.length >= E.limits.fields;
    $('remove-material').disabled = recipe.materials.length <= 1; $('add-material').disabled = recipe.materials.length >= E.limits.materials;
    $('remove-emitter').disabled = recipe.emitters.length <= 1; $('add-emitter').disabled = recipe.emitters.length >= E.limits.emitters;
    $('add-color').disabled = recipe.palette.length >= E.limits.palette;
    $('pinned-count').textContent = `${pinned.length} / ${A.workspaceLimits.parents} parents pinned`;
    fieldEditor(); materialEditor(); emitterEditor(); environmentEditor(); timeline(); syncConstraints();
    const previous = $('command-type').value; select($('command-type'), E.COMMANDS, E.COMMANDS.includes(previous) ? previous : E.COMMANDS[0]);
    if (Number($('crop-width').value) < 1 || Number($('crop-x').value) + Number($('crop-width').value) > recipe.width || Number($('crop-y').value) + Number($('crop-height').value) > recipe.height) fullCrop(false);
  }
  function fieldEditor() {
    const box = $('field-editor'), f = recipe.fields[field]; box.replaceChildren();
    const set = (key, value) => edit(`Field ${field} ${key}`, next => { next.fields[field][key] = value; });
    enumInput(box, 'type', 'Operator', E.TYPES, f.type, value => set('type', value));
    enumInput(box, 'parent', 'Parent support', [{value: -1, label: 'None / root'}, ...recipe.fields.slice(0, field).map((item, i) => ({value: i, label: `${i} · ${item.type}`}))], f.parent, value => set('parent', Number(value)));
    enumInput(box, 'blend', 'Layer composition', ['add', 'mix', 'rotate'], f.blend, value => set('blend', value));
    enumInput(box, 'maskShape', 'Analytic mask', ['rect', 'ellipse'], f.maskShape, value => set('maskShape', value));
    for (const [key, label, min, max] of [['x', 'Centre X', 0, recipe.width - 1], ['y', 'Centre Y', 0, recipe.height - 1], ['strength', 'Strength', -1024, 1024], ['weight', 'Layer weight / 256', 0, 256], ['radius', 'Influence radius', 1, 4096], ['period', 'Period', 4, 4096], ['dx', 'Direction X', -256, 256], ['dy', 'Direction Y', -256, 256], ['scale', 'Spatial scale', 1, 16], ['channel', 'Memory channel', 0, 3], ['population', 'Population (-1 all)', -1, 3], ['start', 'Start tick', 0, recipe.ticks], ['end', 'End tick', 0, recipe.ticks]]) numeric(box, key, label, f[key], min, max, value => set(key, value));
    f.mask.forEach((value, i) => numeric(box, `mask-${i}`, ['Mask left', 'Mask top', 'Mask right', 'Mask bottom'][i], value, 0, i % 2 ? recipe.height : recipe.width, n => edit(`Field ${field} mask`, next => { next.fields[field].mask[i] = n; })));
    $('paint-summary').textContent = `${f.paint.length} / 512 brush dabs. A first positive stroke starts an empty painted support; erase-only strokes carve the full analytic support. Sampling follows the ${recipe.environment.cellSize}-pixel environment grid.`;
    $('clear-paint').disabled = !f.paint.length; $('pop-paint').disabled = !f.paint.length;
  }
  function materialEditor() {
    const box = $('material-editor'), m = recipe.materials[material]; box.replaceChildren();
    const set = (key, value) => edit(`Material ${material} ${key}`, next => { next.materials[material][key] = value; });
    enumInput(box, 'mode', 'Material behaviour', E.MODES, m.mode, value => set('mode', value));
    enumInput(box, 'nextMaterial', 'Next lifecycle material', [{value: -1, label: 'Retire at end of life'}, ...recipe.materials.map((item, i) => ({value: i, label: `${i} · ${item.mode}`}))], m.nextMaterial, value => set('nextMaterial', Number(value)));
    const numbers = [['population', 'Population channel', 0, 3], ['memory', 'Directional memory', 0, 256], ['speed', 'Speed / Q8', 16, 1024], ['life', 'Lifetime / ticks', 1, E.limits.ticks], ['alpha', 'Deposition opacity', 1, 255], ['color', 'Palette index', 0, recipe.palette.length - 1], ['width', 'Stroke width / world', 1, 12], ['branch', 'Branch probability / ‰', 0, 1000], ['maxGeneration', 'Branch generations', 0, 8], ['branchSpread', 'Branch spread', 16, 256], ['reconnect', 'Reconnect radius', 0, 32], ['trail', 'Trail response', -256, 256], ['nutrient', 'Nutrient response', -256, 256], ['crowd', 'Own density response', -256, 256], ['foreign', 'Other population response', -256, 256], ['deposit', 'Sediment deposition', 0, 64], ['consume', 'Resource consumption', 0, 64], ['reinforce', 'Trail reinforcement', 0, 64], ['erosion', 'Erosion', 0, 64], ['metabolism', 'Metabolism', 0, 64]];
    for (const [key, label, min, max] of numbers) numeric(box, key, label, m[key], min, max, value => set(key, value));
    m.lut.forEach((value, i) => numeric(box, `lut-${i}`, `Age LUT ${i + 1}`, value, 0, 255, n => edit(`Material ${material} age LUT`, next => { next.materials[material].lut[i] = n; })));
  }
  function emitterEditor() {
    const box = $('emitter-editor'), e = recipe.emitters[emitter]; box.replaceChildren();
    const set = (key, value) => edit(`Emitter ${emitter} ${key}`, next => { next.emitters[emitter][key] = value; });
    enumInput(box, 'shape', 'Emission geometry', E.SHAPES, e.shape, value => set('shape', value));
    enumInput(box, 'material', 'Material', recipe.materials.map((m, i) => ({value: i, label: `${i} · ${m.mode}`})), e.material, value => set('material', Number(value)));
    for (const [key, label, min, max] of [['x', 'Origin X', 0, recipe.width - 1], ['y', 'Origin Y', 0, recipe.height - 1], ['dx', 'Extent / radius X', -recipe.width, recipe.width], ['dy', 'Extent / radius Y', -recipe.height, recipe.height], ['spread', 'Source spread', 0, 128], ['vx', 'Launch X / Q8', -1024, 1024], ['vy', 'Launch Y / Q8', -1024, 1024], ['rate', 'Births per tick', 0, 64], ['population', 'Population (-1 material)', -1, 3], ['start', 'Start tick', 0, recipe.ticks], ['end', 'End tick', 0, recipe.ticks]]) numeric(box, key, label, e[key], min, max, value => set(key, value));
  }
  function environmentEditor() {
    const box = $('environment-editor'), environment = recipe.environment; box.replaceChildren();
    const set = (key, value) => edit(`Environment ${key}`, next => { next.environment[key] = value; });
    enumInput(box, 'cellSize', 'Spatial cell size', [4, 8, 16, 32], environment.cellSize, value => set('cellSize', Number(value)));
    for (const [key, label, min, max] of [['decay', 'Memory decay', 0, 256], ['diffusion', 'Memory diffusion', 0, 256], ['regeneration', 'Resource regeneration', 0, 256], ['nutrient', 'Initial nutrient', 0, 4095], ['erosion', 'Background erosion', 0, 256], ['windX', 'Environmental wind X', -256, 256], ['windY', 'Environmental wind Y', -256, 256]]) numeric(box, key, label, environment[key], min, max, value => set(key, value));
    numeric(box, 'capacity', 'Active agent capacity', recipe.capacity, 1, E.limits.agents, value => edit('Explicit active agent capacity', next => { next.capacity = value; }), 'Capacity changes which births are accepted and creates a new recipe identity. Tick-work and journal budgets still apply.');
    numeric(box, 'segmentCapacity', 'Journal capacity', recipe.segmentCapacity, Math.max(16, recipe.capacity * 2), E.limits.segments, value => edit('Explicit journal capacity', next => { next.segmentCapacity = value; }), 'Journal exhaustion refuses an entire tick; increasing this budget changes recipe identity.');
    const palette = $('palette-editor'); palette.replaceChildren();
    const colors = [{label: 'Background', value: recipe.background, index: -1}, ...recipe.palette.map((color, i) => ({label: `Colour ${i}`, value: color, index: i}))];
    for (const entry of colors) {
      const wrapper = document.createElement('label'), input = document.createElement('input'); wrapper.textContent = entry.label; input.type = 'color'; input.value = `#${entry.value.map(byte => byte.toString(16).padStart(2, '0')).join('')}`;
      input.addEventListener('change', safe(() => edit(entry.label, next => { const color = [1, 3, 5].map(at => parseInt(input.value.slice(at, at + 2), 16)); if (entry.index < 0) next.background = color; else next.palette[entry.index] = color; })));
      wrapper.append(input); palette.append(wrapper);
    }
  }
  function timeline() {
    $('command-count').textContent = `${recipe.commands.length} / ${E.limits.commands} exact events`;
    $('timeline').replaceChildren(...recipe.commands.map(command => {
      const row = document.createElement('div'), label = document.createElement('span'); row.className = 'event'; label.textContent = `t${command.tick} · ${command.type}[${command.target}] = ${command.value}`;
      row.append(label, button('Remove', () => edit(`Remove timeline event ${command.id}`, next => { next.commands = next.commands.filter(c => c.id !== command.id); })));
      return row;
    }));
  }
  function fullCrop(setOutput = true) {
    for (const [id, value] of [['crop-x', 0], ['crop-y', 0], ['crop-width', recipe.width], ['crop-height', recipe.height]]) $(id).value = String(value);
    if (setOutput) { $('export-width').value = String(recipe.width); $('export-height').value = String(recipe.height); }
  }
  function readExport() {
    return X.normalizeExport(recipe, {
      width: integer('export-width', 1, 8192), height: integer('export-height', 1, 8192),
      crop: {x: integer('crop-x', 0), y: integer('crop-y', 0), width: integer('crop-width', 1), height: integer('crop-height', 1)},
      tileWidth: integer('tile-width', 32, 2048), tileHeight: integer('tile-height', 32, 2048)
    });
  }
  function optionsFromFrame(frame) { return {width: frame.width, height: frame.height, crop: frame.crop, tileWidth: frame.tileWidth, tileHeight: frame.tileHeight}; }
  function matchingOutput(changed) {
    const width = integer('crop-width', 1), height = integer('crop-height', 1);
    if (changed === 'width') { const output = integer('export-width', 1, 8192) * height / width; if (Number.isSafeInteger(output)) $('export-height').value = String(output); }
    else { const output = integer('export-height', 1, 8192) * width / height; if (Number.isSafeInteger(output)) $('export-width').value = String(output); }
    const frame = readExport();
    $('export-status').textContent = `${frame.width.toLocaleString()} × ${frame.height.toLocaleString()} pixels · ${Math.ceil(frame.width / frame.tileWidth) * Math.ceil(frame.height / frame.tileHeight)} raster tiles · ${(frame.width * frame.height * 4 / 1048576).toFixed(1)} MiB assembled RGBA. Geometry and PNG packaging need additional bounded memory.`;
  }
  function download(name, bytes, type) {
    const url = URL.createObjectURL(new Blob([bytes], {type})), anchor = document.createElement('a');
    anchor.href = url; anchor.download = name; document.body.append(anchor); anchor.click(); anchor.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const saveJSON = (name, value) => download(name, `${JSON.stringify(value, null, 2)}\n`, 'application/json');
  function slug() { return recipe.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70) || 'composition'; }
  function commandInput(tick = integer('command-tick', 0, recipe.ticks - 1)) { return {tick, type: $('command-type').value, target: integer('command-target', 0), value: integer('command-value')}; }

  // Core authoring controls.
  select($('original'), catalog.map((r, i) => ({value: i, label: `${String(i + 1).padStart(2, '0')} · ${r.title}`})), 0);
  click('load-original', () => adopt(catalog[integer('original', 0, catalog.length - 1)], 'Loaded authored original', {tick: 0, constraints: {}, resume: false, clearVariants: true, resetExport: true}));
  change('title', () => edit('Composition title', next => { next.title = $('title').value; }));
  change('seed', () => edit('Explicit root seed', next => { next.seed = integer('seed', 0, 0xffffffff); }));
  click('new-composition', () => {
    const next = E.defaultRecipe({title: 'Untitled composition', seed: integer('seed', 0, 0xffffffff), width: integer('new-width', 64, E.limits.width), height: integer('new-height', 64, E.limits.height), ticks: integer('new-ticks', 1, E.limits.ticks), capacity: integer('new-capacity', 1, E.limits.agents)});
    return adopt(next, 'Created new finite plate', {tick: 0, constraints: {}, resume: false, clearVariants: true, resetExport: true});
  });
  click('undo', async () => { if (!history.length) return; const prior = history.pop(); future.push(capture()); await adopt(prior.recipe, 'Undo', {tick: prior.tick, constraints: prior.constraints, record: false, resume: false}); });
  click('redo', async () => { if (!future.length) return; const next = future.pop(); history.push(capture()); await adopt(next.recipe, 'Redo', {tick: next.tick, constraints: next.constraints, record: false, resume: false}); });
  click('reset', () => { cancel(); resetRunner(); draw(true); status('Reset to initial state at tick 0.'); });
  click('play', async () => { if (runner.tick === recipe.ticks) resetRunner(); await replay(recipe.ticks, {live: true}); });
  click('pause', () => { cancel(); if (draw(true)) status(`Paused at exact tick ${runner.tick}.`); });
  click('step', () => { cancel(); const result = simulateBatch(runner, Math.min(recipe.ticks, runner.tick + 1)); profile.ticks += result.ticks; profile.simulationMs += result.ms; if (draw(true)) status(`Advanced to exact tick ${runner.tick}.`); });
  click('seek-go', () => replay(integer('seek', 0, recipe.ticks)));
  click('cancel-work', () => { cancel(); draw(true); status(`Cancelled pending work; valid state retained at tick ${runner.tick}.`); $('export-status').textContent = 'Pending export cancelled. No incomplete image was downloaded.'; });
  change('field-select', () => { field = integer('field-select', 0, recipe.fields.length - 1); fieldEditor(); $('field-up').disabled = field === 0; $('field-down').disabled = field === recipe.fields.length - 1; drawGuides(); });
  change('material-select', () => { material = integer('material-select', 0, recipe.materials.length - 1); materialEditor(); });
  change('emitter-select', () => { emitter = integer('emitter-select', 0, recipe.emitters.length - 1); emitterEditor(); drawGuides(); });
  async function moveField(delta) {
    constraints = readConstraints(); const destination = field + delta, next = A.reorderField(recipe, field, destination);
    const movedConstraints = clone(constraints); movedConstraints.lockedFields = movedConstraints.lockedFields.map(index => index === field ? destination : index === destination ? field : index).sort((a, b) => a - b);
    field = destination; await adopt(next, 'Reordered field evaluation', {constraints: movedConstraints});
  }
  click('field-up', () => moveField(-1)); click('field-down', () => moveField(1));
  click('add-field', () => { const index = recipe.fields.length; return edit('Add hierarchical field', next => { next.fields.push({...clone(next.fields[field]), parent: field, paint: []}); }, {selection: {field: index}}); });
  click('remove-field', () => {
    const index = field, next = A.removeField(recipe, index), nextConstraints = readConstraints();
    nextConstraints.lockedFields = nextConstraints.lockedFields.filter(i => i !== index).map(i => i > index ? i - 1 : i);
    return adopt(next, 'Removed field and remapped dependent references', {constraints: nextConstraints});
  });
  click('clear-paint', () => edit('Clear field brush edits', next => { next.fields[field].paint = []; }));
  click('pop-paint', () => edit('Remove last field brush dab', next => { next.fields[field].paint.pop(); }));
  click('add-material', () => { const index = recipe.materials.length; return edit('Duplicate material', next => { next.materials.push(clone(next.materials[material])); }, {selection: {material: index}}); });
  click('remove-material', () => {
    const index = material, next = A.removeMaterial(recipe, index), nextConstraints = readConstraints();
    nextConstraints.lockedMaterials = nextConstraints.lockedMaterials.filter(i => i !== index).map(i => i > index ? i - 1 : i);
    return adopt(next, 'Removed unused material and remapped references', {constraints: nextConstraints});
  });
  click('add-emitter', () => { const index = recipe.emitters.length; return edit('Add emitter', next => { next.emitters.push({...clone(next.emitters[emitter]), x: cursor[0], y: cursor[1]}); }, {selection: {emitter: index}}); });
  click('remove-emitter', () => {
    const index = emitter, next = A.removeEmitter(recipe, index), nextConstraints = readConstraints();
    nextConstraints.lockedEmitters = nextConstraints.lockedEmitters.filter(i => i !== index).map(i => i > index ? i - 1 : i);
    return adopt(next, 'Removed emitter and remapped timeline', {constraints: nextConstraints});
  });
  click('add-color', () => edit('Add palette colour', next => { next.palette.push([184, 197, 187]); }));
  click('add-command', () => adopt(A.addCommand(recipe, commandInput()), 'Added exact timeline event'));
  click('record-live', () => {
    const tick = runner.tick;
    if (tick >= recipe.ticks) throw new RangeError('There is no simulation tick after the final state; seek earlier before recording');
    return adopt(A.addCommand(recipe, commandInput(tick)), `Recorded intervention at tick ${tick}`, {tick, resume: false});
  });
  click('add-ramp', () => adopt(E.compileRamp(recipe, {type: $('command-type').value, target: integer('command-target', 0), start: integer('command-tick', 0, recipe.ticks - 2), end: integer('ramp-end', 1, recipe.ticks - 1), stride: integer('ramp-stride', 1), value: integer('command-value')}), 'Compiled exact integer transition'));

  // Keyboard-accessible inspector tabs and canvas authoring.
  const tabs = ['fields', 'materials', 'emitters', 'memory'];
  function activateTab(name, focus = false) {
    for (const tab of tabs) { const active = tab === name; $(`tab-${tab}`).setAttribute('aria-selected', String(active)); $(`tab-${tab}`).tabIndex = active ? 0 : -1; $(`panel-${tab}`).hidden = !active; }
    if (focus) $(`tab-${name}`).focus();
  }
  tabs.forEach((tab, index) => {
    click(`tab-${tab}`, () => activateTab(tab));
    on(`tab-${tab}`, 'keydown', event => { const delta = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0; if (delta) { event.preventDefault(); activateTab(tabs[(index + delta + tabs.length) % tabs.length], true); } });
  });
  function position(event) {
    const bounds = $('overlay').getBoundingClientRect();
    return [Math.max(0, Math.min(recipe.width - 1, Math.floor((event.clientX - bounds.left) * recipe.width / bounds.width))), Math.max(0, Math.min(recipe.height - 1, Math.floor((event.clientY - bounds.top) * recipe.height / bounds.height)))];
  }
  function applyTool(tool, points) {
    const point = points.at(-1); cursor = point;
    if (tool === 'field' || tool === 'emitter') return edit(`Place ${tool} at ${point.join(', ')}`, next => { const target = tool === 'field' ? next.fields[field] : next.emitters[emitter]; target.x = point[0]; target.y = point[1]; });
    if (tool === 'paint' || tool === 'erase') return adopt(A.paintField(recipe, field, points, {radius: integer('brush-radius', 1, 512), value: integer('brush-value', 1, 256), erase: tool === 'erase'}), `${tool === 'erase' ? 'Erased' : 'Painted'} spatial field support`);
    if (tool === 'mask' || tool === 'region') {
      const first = points[0], rectangle = [Math.min(first[0], point[0]), Math.min(first[1], point[1]), Math.max(first[0], point[0]) + 1, Math.max(first[1], point[1]) + 1];
      if (tool === 'mask') return edit('Authored analytic field support', next => { next.fields[field].mask = rectangle; });
      constraints = V.normalizeConstraints(recipe, {...readConstraints(), region: rectangle}); syncConstraints(); drawGuides(); status(`Evolution region [${rectangle.join(', ')}] authored; simulation unchanged.`); return;
    }
    status(`World coordinate ${point[0]}, ${point[1]} · exact tick ${runner.tick}.`); drawGuides();
  }
  on('overlay', 'pointerdown', event => {
    if (event.button !== 0) return; event.preventDefault(); $('overlay').focus();
    cursor = position(event); drag = {tool: $('canvas-tool').value, points: [cursor], pointer: event.pointerId};
    $('overlay').setPointerCapture(event.pointerId); drawGuides();
  });
  on('overlay', 'pointermove', event => {
    cursor = position(event);
    if (drag && drag.pointer === event.pointerId) {
      if (drag.points.length >= A.workspaceLimits.strokePoints - 1) { drag = null; throw new RangeError('Brush path reached its bounded point budget; use shorter strokes'); }
      if (drag.tool === 'mask' || drag.tool === 'region') drag.points = [drag.points[0], cursor];
      else if (drag.points.at(-1)[0] !== cursor[0] || drag.points.at(-1)[1] !== cursor[1]) drag.points.push(cursor);
    }
    drawGuides();
  });
  on('overlay', 'pointerup', event => {
    if (!drag || drag.pointer !== event.pointerId) return;
    const stroke = drag; drag = null; cursor = position(event); stroke.points.push(cursor);
    if ($('overlay').hasPointerCapture(event.pointerId)) $('overlay').releasePointerCapture(event.pointerId);
    return applyTool(stroke.tool, stroke.points);
  });
  on('overlay', 'pointercancel', () => { drag = null; drawGuides(); });
  on('overlay', 'keydown', event => {
    if (event.key === 'Escape') { drag = null; drawGuides(); status('Current brush gesture cancelled.'); return; }
    const delta = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[event.key];
    if (delta) { event.preventDefault(); const amount = event.shiftKey ? 10 : 1; cursor = [Math.max(0, Math.min(recipe.width - 1, cursor[0] + delta[0] * amount)), Math.max(0, Math.min(recipe.height - 1, cursor[1] + delta[1] * amount))]; drawGuides(); status(`Authoring cursor ${cursor.join(', ')}. Press Enter to apply ${$('canvas-tool').selectedOptions[0].textContent}.`); }
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); return applyTool($('canvas-tool').value, [cursor]); }
  });
  for (const id of ['canvas-tool', 'brush-radius', 'brush-value', 'show-overlay']) change(id, drawGuides);
  change('diagnostic-view', () => { if (lastPixels) { diagnostic = density(lastPixels); diagnosticTick = runner.tick; } drawGuides(); });
  window.addEventListener('resize', drawGuides);
  for (const id of ['region-left', 'region-top', 'region-right', 'region-bottom', 'region-enabled', 'range-position', 'range-strength', 'range-speed', 'range-life', 'range-phase', 'range-color', 'negative-min', 'negative-max', 'edge-min', 'edge-max']) change(id, () => { constraints = readConstraints(); drawGuides(); status('Artist constraints updated; simulation recipe unchanged.'); });
  click('region-full', () => { constraints = V.normalizeConstraints(recipe, {...readConstraints(), region: [0, 0, recipe.width, recipe.height]}); syncConstraints(); drawGuides(); });
  click('add-zone', () => {
    const zone = {name: $('zone-name').value.trim(), rect: [integer('region-left', 0), integer('region-top', 0), integer('region-right', 1), integer('region-bottom', 1)], occupancy: [integer('zone-min', 0, 1000), integer('zone-max', 0, 1000)]};
    constraints = V.normalizeConstraints(recipe, {...readConstraints(), zones: [...constraints.zones, zone]}); syncConstraints(); drawGuides(); status(`Added density constraint “${zone.name}”. Render candidates to diagnose the new region.`);
  });

  // Candidate exploration retains every generated identity and explicit refusal.
  function diagnosticText(descriptor) {
    const format = value => typeof value === 'number' ? `${Number.isInteger(value) ? value : value.toFixed(2)}` : Array.isArray(value) ? `[${value.join(', ')}]` : '—';
    return `Occupied ${format(descriptor.occupancy)} ‰ · negative ${format(descriptor.negativeSpace)} ‰ · edge ${format(descriptor.edgeOccupancy)} ‰ · coherence ${format(descriptor.directionalCoherence)}`;
  }
  function candidateCard(candidate, index, run) {
    const card = document.createElement('div'), canvas = document.createElement('canvas'), heading = document.createElement('h3'), text = document.createElement('p'), identity = document.createElement('p');
    card.className = 'variant'; card.dataset.recipeHash = E.recipeHash(candidate.recipe); heading.textContent = `${index + 1} · ${candidate.recipe.lineage?.method ?? 'Authored'}`;
    thumbnail(canvas, run.pixels(), candidate.recipe.width, candidate.recipe.height); canvas.setAttribute('aria-label', `Rendered candidate ${index + 1} display thumbnail`);
    text.textContent = diagnosticText(candidate.descriptor); identity.textContent = `Exact t${candidate.tick} · ${candidate.receipt.rgbaHash}`;
    const note = document.createElement('p'); note.className = 'candidate-diagnostic'; note.textContent = 'Not yet diversity-selected';
    card.append(canvas, heading, text, identity, note, button('Develop this candidate', () => adopt(candidate.recipe, `Developed candidate ${index + 1}`, {tick: candidate.tick, constraints, resume: false})));
    $('family').append(card); return card;
  }
  click('mutate', async () => {
    const currentConstraints = readConstraints(), seed = integer('mutation-seed', 0, 0xffffffff), count = integer('candidate-count', 2, 12), target = integer('candidate-tick', 0, recipe.ticks);
    const parent = E.normalize(recipe), mode = $('mutation-mode').value;
    const recipes = mode === 'all' ? V.refine(parent, {seed, count, constraints: currentConstraints}) : Array.from({length: count}, (_, index) => V.mutate(parent, {seed, index, mode, constraints: currentConstraints}));
    constraints = currentConstraints; const token = cancel(); setJob('candidates'); variants = []; $('family').replaceChildren();
    try {
      for (let index = 0; index < recipes.length; index++) {
        if (token !== generation) return;
        const source = E.normalize(recipes[index]);
        $('evolution-status').textContent = `Rendering candidate ${index + 1} / ${recipes.length} with the complete coupled model…`;
        try {
          const run = await detached(source, Math.min(target, source.ticks), token, (tick, end) => { $('evolution-status').textContent = `Candidate ${index + 1} / ${recipes.length} · tick ${tick} / ${end}`; });
          if (!run) return;
          const candidate = {recipe: source, descriptor: V.describe(source, run, currentConstraints), receipt: run.receipt(), tick: run.tick};
          variants.push(candidate); candidateCard(candidate, index, run);
        } catch (error) {
          const item = document.createElement('div'); item.className = 'variant failed'; item.textContent = `Candidate ${index + 1} refused: ${error.message}. Recipe ${E.recipeHash(source)}`; $('family').append(item);
        }
      }
      if (token === generation) { setJob('idle'); $('evolution-status').textContent = `${variants.length} / ${recipes.length} candidates rendered at explicit tick ${target}. Display thumbnails are scaled; identities refer to full experimental pixels. No artistic ranking.`; status('Candidate exploration complete. Current recipe unchanged.'); }
    } finally { if (token === generation) setJob('idle'); }
  });
  click('select-diverse', () => {
    if (variants.length < 2) throw new RangeError('Render at least two candidates first');
    constraints = readConstraints(); const result = V.selectDiverse(variants, Math.min(6, variants.length), {constraints});
    const selected = new Set(result.selected.map(candidate => E.recipeHash(candidate.recipe)));
    const rejected = new Map(result.rejected.map(item => [E.recipeHash(item.candidate.recipe), item.reason]));
    for (const card of $('family').querySelectorAll('.variant[data-recipe-hash]')) {
      const hash = card.dataset.recipeHash, chosen = selected.has(hash), reason = rejected.get(hash); card.classList.toggle('selected', chosen); card.classList.toggle('failed', Boolean(reason));
      card.querySelector('.candidate-diagnostic').textContent = chosen ? 'Diverse survivor · artist decision remains open' : reason ? `Constraint / selection: ${Array.isArray(reason) ? reason.join('; ') : reason}` : 'Retained comparison candidate';
    }
    $('evolution-status').textContent = `${selected.size} diverse survivors highlighted; every rendered candidate is retained. ${JSON.stringify(result.report)}`;
  });
  click('pin', () => {
    const hash = E.recipeHash(recipe);
    if (pinned.some(parent => E.recipeHash(parent) === hash)) throw new RangeError('This exact parent is already pinned');
    if (pinned.length >= A.workspaceLimits.parents) throw new RangeError('Four parents are already pinned; clear parents before starting another family');
    pinned.push(E.normalize(recipe)); $('pinned-count').textContent = `${pinned.length} / ${A.workspaceLimits.parents} parents pinned`; status(`Pinned parent ${pinned.length} · ${hash}.`);
  });
  click('clear-pinned', () => { pinned = []; $('pinned-count').textContent = 'No parents pinned'; status('Pinned parent set cleared; recipes and simulation unchanged.'); });
  click('cross', () => {
    constraints = readConstraints(); const hashes = new Set(), parents = [recipe, ...pinned].filter(source => { const hash = E.recipeHash(source); if (hashes.has(hash)) return false; hashes.add(hash); return true; });
    if (parents.length < 2) throw new RangeError('Pin at least one different parent before recombination');
    return adopt(V.recombine(parents, {seed: integer('mutation-seed', 0, 0xffffffff), constraints}), `Recombined ${parents.length} explicit parents`, {resume: false});
  });
  click('compare', async () => {
    if (!pinned.length) throw new RangeError('Pin a parent before comparing');
    const a = E.normalize(pinned[0]), b = E.normalize(recipe), tick = Math.min(integer('candidate-tick', 0, recipe.ticks), a.ticks, b.ticks), token = cancel(); setJob('comparison'); $('comparison').hidden = false;
    try {
      const left = await detached(a, tick, token); if (!left) return; paint($('plate-a'), left.pixels(), a.width, a.height); const receiptA = left.receipt(); $('caption-a').textContent = `A · ${a.title} · t${tick} · ${receiptA.rgbaHash}`;
      const right = await detached(b, tick, token); if (!right) return; paint($('plate-b'), right.pixels(), b.width, b.height); const receiptB = right.receipt(); $('caption-b').textContent = `B · ${b.title} · t${tick} · ${receiptB.rgbaHash}`;
      status(`A/B complete at matched tick ${tick}. Each image retains its own full finite-plate framing.`);
    } finally { if (token === generation) setJob('idle'); }
  });

  // Reopening a workspace validates every recipe before replacing current work.
  click('save-recipe', () => saveJSON('fieldweaver-intelligence.recipe.json', E.normalize(recipe)));
  click('save-workspace', () => { constraints = readConstraints(); cancel(); draw(true); saveJSON('fieldweaver-intelligence.workspace.json', A.workspace(recipe, runner.tick, constraints, pinned)); status(`Saved workspace with exact tick ${runner.tick}, constraints and ${pinned.length} pinned parents.`); });
  click('save-receipt', () => { cancel(); if (!draw(true)) return; saveJSON('fieldweaver-intelligence.receipt.json', lastReceipt); status(`Saved exact receipt at tick ${runner.tick}.`); });
  on('open', 'change', async () => {
    const file = $('open').files[0]; if (!file) return;
    const request = ++importRequest, startedAt = generation;
    try {
      if (file.size > A.workspaceLimits.bytes) throw new RangeError('Input file exceeds the 8 MiB workspace budget');
      const text = await file.text();
      if (request !== importRequest) return;
      if (generation !== startedAt) { status('Import cancelled because the composition changed while the file was being read. Reopen the file to apply it.'); return; }
      const restored = A.parseWorkspace(text);
      await adopt(restored.recipe, 'Imported exact workspace', {tick: restored.tick, constraints: restored.constraints, pinned: restored.pinned, resume: false, clearVariants: true, resetExport: true});
    } catch (error) { status(`Import refused; current work unchanged: ${error.message}`, true); }
    finally { if (request === importRequest) $('open').value = ''; }
  });
  click('export-full', () => { fullCrop(); matchingOutput('width'); });
  click('export-native', () => { $('export-width').value = $('crop-width').value; $('export-height').value = $('crop-height').value; matchingOutput('width'); });
  click('export-4x', () => { $('export-width').value = String(integer('crop-width', 1) * 4); $('export-height').value = String(integer('crop-height', 1) * 4); matchingOutput('width'); });
  change('export-width', () => matchingOutput('width')); change('export-height', () => matchingOutput('height'));
  for (const id of ['crop-x', 'crop-y', 'crop-width', 'crop-height', 'tile-width', 'tile-height']) change(id, () => matchingOutput('width'));
  click('save-render', async () => {
    const frame = readExport(), options = optionsFromFrame(frame), final = $('export-final').checked;
    if (frame.width * frame.height > X.renderLimits.assembledPixels) throw new RangeError('Output exceeds the assembled image budget; reduce output size');
    if (final && runner.tick < recipe.ticks) { const complete = await replay(recipe.ticks); if (!complete) return; }
    const token = cancel(); setJob('export'); exportController = new AbortController(); const controller = exportController;
    const source = runner, tick = source.tick, filename = `${slug()}-t${tick}-${frame.width}x${frame.height}`;
    const started = performance.now(); $('export-progress').value = 0; $('export-status').textContent = 'Indexing one globally simulated deposition journal…';
    try {
      await nextFrame();
      const output = await X.exportArtwork(source, {...options, signal: controller.signal, yieldControl: nextFrame, onProgress: progress => { if (token === generation) { $('export-progress').value = progress.fraction; $('export-status').textContent = `Raster tiles ${progress.completed} / ${progress.total} · exact coupled source tick ${tick}`; } }});
      if (token !== generation) return;
      download(`${filename}.png`, output.png, 'image/png'); saveJSON(`${filename}.provenance.json`, output.receipt);
      $('export-progress').value = 1; $('export-status').textContent = `Exported ${frame.width} × ${frame.height} · ${output.image.hash} · ${(output.png.byteLength / 1048576).toFixed(2)} MiB PNG · ${((performance.now() - started) / 1000).toFixed(2)} s. ${output.image.stats.tiles} raster tiles from one global simulation.`;
      status('PNG and exact provenance exported. The displayed canvas was not used as image authority.');
    } catch (error) { if (token === generation) { $('export-status').textContent = `Export refused: ${error.message}. No incomplete PNG was downloaded.`; throw error; } }
    finally { if (token === generation) { exportController = null; setJob('idle'); } }
  });

  fullCrop(); sync(); draw(true); matchingOutput('width'); setJob('idle');
  status('Ready. Load an authored work, paint its environment, or advance its exact simulation.');
  document.documentElement.dataset.intelligenceStudio = 'ready';
}

startStudio();

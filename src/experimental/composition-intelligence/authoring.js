// Pure authoring operations. This module never mutates a runner or a source recipe.
import * as E from './engine.js';
import {normalizeConstraints} from './evolution.js';

export const WORKSPACE_VERSION = 'fw-intelligence-workspace-v1';
export const workspaceLimits = Object.freeze({bytes: 8388608, parents: 4, history: 24, strokePoints: 1024});
const clone = value => JSON.parse(JSON.stringify(value));

function integer(value, min, max, name) {
  if (!Number.isSafeInteger(value) || value < min || value > max) throw new RangeError(`${name} must be an integer in [${min}, ${max}]`);
  return value === 0 ? 0 : value;
}
function keys(value, allowed, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError(`${label} must be an object`);
  for (const key of Object.keys(value)) if (!allowed.includes(key)) throw new RangeError(`${label}: unknown key ${key}`);
}

export function authoredEdit(source, label, operation) {
  const parent = E.normalize(source), next = E.normalize(parent);
  if (typeof label !== 'string' || !label || label.length > 400) throw new RangeError('An explicit edit description is required');
  operation(next);
  next.lineage = {parents: [E.recipeHash(parent)], seed: parent.seed, method: 'authoring', operations: [label]};
  return E.normalize(next);
}

export function reorderField(source, index, destination) {
  const parent = E.normalize(source);
  integer(index, 0, parent.fields.length - 1, 'Field index');
  integer(destination, 0, parent.fields.length - 1, 'Field destination');
  if (index === destination) return parent;
  const order = parent.fields.map((_, i) => i);
  order.splice(destination, 0, order.splice(index, 1)[0]);
  const remap = new Map(order.map((old, current) => [old, current]));
  const fields = order.map(old => {
    const field = clone(parent.fields[old]);
    if (field.parent >= 0) field.parent = remap.get(field.parent);
    return field;
  });
  if (fields.some((field, i) => field.parent >= i)) {
    throw new RangeError('A parent must remain before its children. Reparent the child before crossing that boundary.');
  }
  return authoredEdit(parent, `Move field ${index} to ${destination}; remap hierarchy and timeline targets`, next => {
    next.fields = fields;
    for (const command of next.commands) if (command.type.startsWith('field-')) command.target = remap.get(command.target);
  });
}

export function removeField(source, index) {
  const parent = E.normalize(source);
  integer(index, 0, parent.fields.length - 1, 'Field index');
  if (parent.fields.length <= 1) throw new RangeError('Retain at least one field');
  return authoredEdit(parent, `Remove field ${index}; reconnect children to its parent and remove its automation`, next => {
    const ancestor = next.fields[index].parent;
    next.fields.splice(index, 1);
    for (const field of next.fields) {
      if (field.parent === index) field.parent = ancestor;
      if (field.parent > index) field.parent--;
    }
    next.commands = next.commands.filter(command => !(command.type.startsWith('field-') && command.target === index));
    for (const command of next.commands) if (command.type.startsWith('field-') && command.target > index) command.target--;
  });
}

export function removeEmitter(source, index) {
  const parent = E.normalize(source);
  integer(index, 0, parent.emitters.length - 1, 'Emitter index');
  if (parent.emitters.length <= 1) throw new RangeError('Retain at least one emitter');
  return authoredEdit(parent, `Remove emitter ${index} and its timeline commands`, next => {
    next.emitters.splice(index, 1);
    next.commands = next.commands.filter(command => !(command.type.startsWith('emitter-') && command.target === index));
    for (const command of next.commands) if (command.type.startsWith('emitter-') && command.target > index) command.target--;
  });
}

export function removeMaterial(source, index) {
  const parent = E.normalize(source);
  integer(index, 0, parent.materials.length - 1, 'Material index');
  if (parent.materials.length <= 1) throw new RangeError('Retain at least one material');
  if (parent.emitters.some(emitter => emitter.material === index) || parent.materials.some((material, i) => i !== index && material.nextMaterial === index)) {
    throw new RangeError('Reassign emitters and lifecycle transitions before removing this material');
  }
  return authoredEdit(parent, `Remove unused material ${index}; remap emitters, lifecycles and timeline targets`, next => {
    next.materials.splice(index, 1);
    for (const emitter of next.emitters) if (emitter.material > index) emitter.material--;
    for (const material of next.materials) if (material.nextMaterial > index) material.nextMaterial--;
    next.commands = next.commands.filter(command => !(command.type.startsWith('material-') && command.target === index));
    for (const command of next.commands) if (command.type.startsWith('material-') && command.target > index) command.target--;
  });
}

export function brushSamples(points, {radius, value, erase = false}, width, height) {
  integer(radius, 1, 512, 'Brush radius');
  integer(value, 1, 256, 'Brush weight');
  integer(width, 1, 2048, 'Plate width'); integer(height, 1, 2048, 'Plate height');
  if (typeof erase !== 'boolean') throw new TypeError('Erase must be a boolean');
  if (!Array.isArray(points) || !points.length || points.length > workspaceLimits.strokePoints) throw new RangeError('Brush path exceeds its point budget');
  const positions = points.map(point => {
    if (!Array.isArray(point) || point.length !== 2) throw new TypeError('Brush point requires x and y');
    return [integer(point[0], 0, width - 1, 'Brush x'), integer(point[1], 0, height - 1, 'Brush y')];
  });
  const spacing = Math.max(1, Math.floor(radius / 2)), result = [];
  const push = (x, y) => {
    const last = result.at(-1);
    if (!last || last.x !== x || last.y !== y) result.push({x, y, radius, value: erase ? -value : value});
    if (result.length > 512) throw new RangeError('Brush stroke exceeds 512 dabs; use a larger brush or shorter stroke');
  };
  push(...positions[0]);
  for (let i = 1; i < positions.length; i++) {
    const [x0, y0] = positions[i - 1], [x1, y1] = positions[i];
    const intervals = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) / spacing));
    for (let j = 1; j <= intervals; j++) push(x0 + Math.trunc((x1 - x0) * j / intervals), y0 + Math.trunc((y1 - y0) * j / intervals));
  }
  return result;
}

export function paintField(source, index, points, settings) {
  const parent = E.normalize(source);
  integer(index, 0, parent.fields.length - 1, 'Painted field');
  const samples = brushSamples(points, settings, parent.width, parent.height);
  if (parent.fields[index].paint.length + samples.length > 512) throw new RangeError('This field reached 512 brush dabs; undo or clear brush edits before adding more');
  const total = parent.fields.reduce((sum, field) => sum + field.paint.length, 0);
  if (total + samples.length > 4096) throw new RangeError('The recipe reached its 4096-dab paint budget');
  return authoredEdit(parent, `${settings.erase ? 'Erase' : 'Paint'} field ${index}: ${samples.length} signed brush dabs, radius ${settings.radius}, weight ${settings.value}`, next => {
    next.fields[index].paint.push(...samples);
  });
}

export function addCommand(source, spec) {
  const parent = E.normalize(source);
  keys(spec, ['tick', 'type', 'target', 'value'], 'Timeline command');
  const used = new Set(parent.commands.map(command => command.id));
  let id = 0;
  while (used.has(id)) id++;
  return authoredEdit(parent, `Timeline ${spec.type}[${spec.target}] = ${spec.value} at tick ${spec.tick}`, next => {
    next.commands.push({...spec, id});
  });
}

export function normalizeWorkspace(input) {
  keys(input, ['version', 'recipe', 'tick', 'constraints', 'pinned'], 'Workspace');
  if (input.version !== WORKSPACE_VERSION) throw new RangeError('Unsupported composition workspace version');
  const recipe = E.normalize(input.recipe);
  const tick = integer(input.tick, 0, recipe.ticks, 'Saved workspace tick');
  const constraints = normalizeConstraints(recipe, input.constraints ?? {});
  if (!Array.isArray(input.pinned) || input.pinned.length > workspaceLimits.parents) throw new RangeError('Workspace supports at most four pinned parents');
  const pinned = input.pinned.map(E.normalize);
  const hashes = pinned.map(E.recipeHash);
  if (new Set(hashes).size !== hashes.length) throw new RangeError('Pinned parent identities must be distinct');
  return {version: WORKSPACE_VERSION, recipe, tick, constraints, pinned};
}

export function workspace(recipe, tick, constraints = {}, pinned = []) {
  return normalizeWorkspace({version: WORKSPACE_VERSION, recipe, tick, constraints, pinned});
}

export function parseWorkspace(text) {
  if (typeof text !== 'string' || new TextEncoder().encode(text).byteLength > workspaceLimits.bytes) throw new RangeError('Workspace input exceeds 8 MiB');
  const data = JSON.parse(text);
  if (data?.version === E.VERSION) return workspace(E.normalize(data), 0);
  return normalizeWorkspace(data);
}

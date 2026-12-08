import {readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve, relative, dirname, sep} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const entry = 'src/experimental/composition-intelligence/studio.js';
const importPattern = /^import\s+(.+?)\s+from\s+(['"])([^'"]+)\2;[\t ]*$/gm;
const exportedNamesPattern = /^export\s*\{([^}]+)\}\s*;[\t ]*$/gm;
const identifier = /^[A-Za-z_$][\w$]*$/;

function moduleKey(from, imported) {
  if (!imported.startsWith('.')) throw new RangeError(`Standalone evaluator refuses external import ${imported}`);
  const absolute = resolve(root, dirname(from), imported);
  const key = relative(root, absolute).split(sep).join('/');
  if (key.startsWith('../') || !/\.(js|mjs)$/.test(key)) throw new RangeError(`Invalid standalone module ${imported}`);
  return key;
}
function bindings(specifier, key) {
  const namespace = specifier.match(/^\*\s+as\s+([A-Za-z_$][\w$]*)$/);
  if (namespace) return `const ${namespace[1]} = __fwModules[${JSON.stringify(key)}];`;
  if (!specifier.startsWith('{') || !specifier.endsWith('}')) throw new SyntaxError(`Use explicit named or namespace imports in offline modules: ${specifier}`);
  const names = specifier.slice(1, -1).split(',').map(part => {
    const words = part.trim().split(/\s+as\s+/);
    if (words.length > 2 || words.some(word => !identifier.test(word))) throw new SyntaxError(`Invalid named import ${part}`);
    return words.join(': ');
  });
  return `const {${names.join(', ')}} = __fwModules[${JSON.stringify(key)}];`;
}
async function bundleModules() {
  const loaded = new Map(), visiting = new Set(), order = [];
  async function visit(key) {
    if (loaded.has(key)) return;
    if (visiting.has(key)) throw new RangeError(`Standalone dependency cycle at ${key}`);
    visiting.add(key);
    let source = await readFile(resolve(root, key), 'utf8');
    const imports = [...source.matchAll(importPattern)];
    for (const match of imports) await visit(moduleKey(key, match[3]));
    const exported = new Map();
    source = source.replace(importPattern, (_, specifier, _quote, path) => bindings(specifier, moduleKey(key, path)));
    source = source.replace(exportedNamesPattern, (_, names) => {
      for (const entry of names.split(',')) {
        const words = entry.trim().split(/\s+as\s+/);
        if (words.length > 2 || words.some(word => !identifier.test(word))) throw new SyntaxError(`Invalid named export in ${key}`);
        exported.set(words.at(-1), words[0]);
      }
      return '';
    });
    source = source.replace(/^export\s+((?:async\s+)?function\s*\*?\s+|class\s+)([A-Za-z_$][\w$]*)/gm, (_, prefix, name) => { exported.set(name, name); return `${prefix}${name}`; });
    source = source.replace(/^export\s+(const|let|var)\s+([A-Za-z_$][\w$]*)/gm, (_, kind, name) => { exported.set(name, name); return `${kind} ${name}`; });
    if (/^\s*(?:import|export)\b/m.test(source)) throw new SyntaxError(`Unsupported module syntax in ${key}; refusing an incomplete offline bundle`);
    const result = [...exported].map(([name, local]) => `${JSON.stringify(name)}: ${local}`).join(', ');
    loaded.set(key, `__fwModules[${JSON.stringify(key)}] = (() => {\n${source.trim()}\nreturn {${result}};\n})();`);
    visiting.delete(key); order.push(key);
  }
  await visit(entry);
  return {source: `const __fwModules = Object.create(null);\n${order.map(key => loaded.get(key)).join('\n\n')}\n`, modules: order};
}

export async function buildEvaluator(output = 'intelligence-evaluator.html') {
  const [html, css, bundle] = await Promise.all([
    readFile(resolve(root, 'intelligence.html'), 'utf8'),
    readFile(resolve(root, 'src/experimental/composition-intelligence/studio.css'), 'utf8'),
    bundleModules()
  ]);
  if (/<\/script/i.test(bundle.source) || /<\/style/i.test(css)) throw new RangeError('Unsafe HTML closing delimiter in bundled source');
  const digest = text => createHash('sha256').update(text).digest('base64');
  const scriptHash = digest(bundle.source), styleHash = digest(css);
  let assembled = html.replace("script-src 'self'; style-src 'self';", `script-src 'sha256-${scriptHash}'; style-src 'sha256-${styleHash}';`)
    .replace("img-src 'self' data: blob:", 'img-src data: blob:')
    .replace('<link rel="stylesheet" href="./src/experimental/composition-intelligence/studio.css">', `<style>${css}</style>`)
    .replace('<script type="module" src="./src/experimental/composition-intelligence/studio.js"></script>', `<script type="module">${bundle.source}</script>`)
    .replace(/<nav aria-label="Other instruments">[\s\S]*?<\/nav>/, '<span class="muted">Standalone offline evaluator · all authored recipes included</span>');
  if (assembled.includes('script-src \'self\'') || /<script[^>]+\bsrc=/.test(assembled) || /<link[^>]+\brel="stylesheet"/.test(assembled)) throw new Error('Standalone assembly left an external dependency');
  await writeFile(output, assembled);
  return {output, bytes: Buffer.byteLength(assembled), scriptHash, styleHash, modules: bundle.modules};
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const result = await buildEvaluator(process.argv[2] ?? 'intelligence-evaluator.html');
  console.log(`Wrote ${result.output} (${result.bytes} bytes, ${result.modules.length} local modules, exact CSP hashes)`);
}

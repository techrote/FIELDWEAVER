import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const donor = 'a5a6a70354a4165478190845a7ca1e221bb86b1d';
const git = (...args) => execFileSync('git', args, {maxBuffer: 16 * 1024 * 1024}).toString();
git('merge-base', '--is-ancestor', donor, 'HEAD');
const preserved = git('ls-tree', '-r', '--format=%(objectname) %(path)', donor).trim().split('\n');
const allowed = new Set(['index.html', 'README.md', 'RAG.md']);
const checked = [];
for (const row of preserved) {
  const at = row.indexOf(' '), hash = row.slice(0, at), path = row.slice(at + 1);
  if (allowed.has(path)) continue;
  const current = git('rev-parse', 'HEAD:' + path).trim();
  assert.equal(current, hash, 'Historical file changed: ' + path);
  checked.push(path);
}
console.log(JSON.stringify({
  donor, source: git('rev-parse', 'HEAD').trim(), tree: git('rev-parse', 'HEAD^{tree}').trim(),
  preservedFiles: checked.length, permittedNavigationAndDocumentation: [...allowed],
  result: 'PASS; all other donor file blob identities unchanged'
}, null, 2));

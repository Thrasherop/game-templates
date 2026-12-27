#!/usr/bin/env node
// Starts a new game repo in a new folder.
//   node new.mjs single     <folder> <id> "<title>"
//   node new.mjs comparison <folder> <id> "<title>"
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const here = import.meta.dirname, [kind, folder, id, title] = process.argv.slice(2);
if (!['single', 'comparison'].includes(kind) || !title || !/^[a-z0-9][a-z0-9-]{1,40}$/.test(id)) { console.error('usage: node new.mjs single|comparison <folder> <id, lowercase-with-dashes> "<title>"'); process.exit(1); }
if (fs.existsSync(folder) && fs.readdirSync(folder).length) { console.error(`${folder} isn't empty`); process.exit(1); }
const copy = (from, to) => fs.cpSync(path.join(here, from), to, { recursive: true });
copy('shared', folder); copy(kind, folder);
if (kind === 'comparison') {      // one example implementation, made from the single game
  const ex = path.join(folder, '1 - First prompt', 'Example (Name of the model, medium)'); fs.mkdirSync(ex, { recursive: true }); copy('single/game', ex); fs.writeFileSync(path.join(folder, '1 - First prompt', 'prompt.txt'), 'The exact text every model got.\n'); copy('single/cover.png', path.join(ex, 'cover.png'));
  const { version, ...m } = JSON.parse(fs.readFileSync(path.join(here, 'single/arcade.json'), 'utf8')); Object.assign(m, { id: 'example', title: 'Example' });
  fs.writeFileSync(path.join(ex, 'arcade.json'), JSON.stringify(m, null, 2) + '\n');
}
for (const e of fs.readdirSync(folder, { recursive: true, withFileTypes: true })) { const f = path.join(e.parentPath ?? e.path, e.name); if (e.isFile() && /\.(json|md|html)$/.test(f)) { const s = fs.readFileSync(f, 'utf8'); const n = s.replaceAll('__ID__', id).replaceAll('__TITLE__', title.replace(/["<\\]/g, '')); if (n !== s) fs.writeFileSync(f, n); } }
execFileSync('git', ['init', '-q', '-b', 'main', folder]); for (const [k, v] of [['user.name', 'Thrasherop'], ['user.email', '56327125+Thrasherop@users.noreply.github.com']]) execFileSync('git', ['-C', folder, '-c', 'safe.directory=*', 'config', k, v]);
console.log(`Made ${folder}. Read its README.md, then run: node tools/build.mjs`);

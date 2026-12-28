#!/usr/bin/env node
// Builds this repo into build/ and checks the result. The same file serves a single game and a comparison group.
//   node tools/build.mjs             build and check
//   node tools/build.mjs --release   also keep it as releases/<version>/, which never changes afterwards
// Needs Node 20+. Godot games also need Godot 4.7.2 with web templates: set GODOT to its path if it isn't on the PATH.
import fs from 'node:fs'; import path from 'node:path'; import { createHash } from 'node:crypto'; import { spawnSync } from 'node:child_process';
import { zipDir } from './zip.mjs'; import { readMetadata } from './metadata.mjs'; import { readCabinet, cabinetInfo } from './cabinet.mjs';
const ROOT = path.resolve(import.meta.dirname, '..'), OUT = path.join(ROOT, 'build'), CACHE = path.join(ROOT, '.cache');
const json = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), here = fs.existsSync, sha = (b) => createHash('sha256').update(b).digest('hex');
const walk = (d, skip = () => false) => !here(d) ? [] : fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => skip(e.name) ? [] : e.isDirectory() ? walk(path.join(d, e.name), skip) : [path.join(d, e.name)]);
const problems = [], notes = [], done = [], JUNK = (n) => /^(\.git|\.godot|\.venv|venv|__pycache__|node_modules)$/.test(n);

const group = here(path.join(ROOT, 'group.json')) ? json(path.join(ROOT, 'group.json')) : null;
// In a comparison, every folder with an arcade.json is one implementation. It sits anywhere inside its prompt's folder.
const find = (d) => fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory() && !JUNK(e.name) && !e.name.startsWith('.')).flatMap((e) => { const p = path.join(d, e.name); return here(path.join(p, 'arcade.json')) ? [p] : find(p); });
const folders = [...new Set((group?.prompts ?? []).map((p) => p.folder))], games = group ? [...new Set(folders.filter((f) => here(path.join(ROOT, f))).flatMap((f) => find(path.join(ROOT, f))))].sort() : [ROOT];      // a prompt's folder may be inside another's
const top = group ?? json(path.join(ROOT, 'arcade.json'));
if (!/^\d+\.\d+\.\d+$/.test(top.version ?? '')) problems.push(`${group ? 'group.json' : 'arcade.json'}: "version" must look like 1.0.0`);
const prompts = group?.prompts ?? [], meta = group && readMetadata(ROOT, prompts);
for (const p of prompts) if (!here(path.join(ROOT, p.folder ?? '?', 'prompt.txt'))) problems.push(`group.json: ${p.id}: the folder "${p.folder}" with a prompt.txt doesn't exist`);

function checkInfo(m, id, dir) {
  const bad = (s) => problems.push(`${id}: arcade.json: ${s}`), web = m.delivery === 'web';
  if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(m.id ?? '')) bad('"id" must be lowercase letters, digits and dashes');
  if (done.includes(m.id)) bad('another game already has this id');
  if (!['web', 'container', 'download', 'none'].includes(m.delivery)) bad('"delivery" must be web, container, download or none');
  for (const k of ['title', 'tagline', ...(web ? ['engine', 'cover'] : [])]) if (typeof m[k] !== 'string' || (!m[k] && !(k === 'tagline' && m.delivery === 'none'))) bad(`"${k}" is missing`);
  if (web && !['html', 'godot', 'python'].includes(m.engine)) bad('"engine" must be html, godot or python');
  if (web && !['light', 'medium', 'heavy'].includes(m.weight)) bad('"weight" must be light, medium or heavy');
  if (web && typeof m.phone !== 'boolean') bad('"phone" must be true or false');
  if (m.colors && !(m.colors.length === 2 && m.colors.every((c) => /^#[0-9a-f]{6}$/i.test(c)))) bad('"colors" must be two colours like "#14213d"');
  if (m.cover && !here(path.join(dir, m.cover))) bad(`the cover "${m.cover}" doesn't exist`);
  if (m.cabinet) { const { problems: wrong, info } = cabinetInfo(m.cabinet); if (!wrong.length) { if (!here(path.join(dir, info.file))) wrong.push(`the box "${info.file}" doesn't exist`); else wrong.push(...readCabinet(fs.readFileSync(path.join(dir, info.file))).problems.map((p) => `${info.file}: ${p} (see docs/CABINET.md)`)); } wrong.forEach(bad); }
  if ((m.delivery === 'container' || (m.delivery === 'download' && m.link)) && !/^https:\/\//.test(m.link?.url ?? '')) bad(`a ${m.delivery} game needs "link": { "label": "…", "url": "https://…" }`);
  if (group && !m.made?.model) bad(`metadata.json has no entry whose "zip" is this folder's path${m.entry ? ` and whose "name" is "${m.entry}"` : ''}, or it names no model`);
  if (group && m.made && !m.made.prompt) bad('its "prompt_group" in metadata.json fits no prompt in group.json');
}

const run = (cmd, args, cwd) => { const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', timeout: 900000, maxBuffer: 1 << 28 }); if (r.error) throw new Error(`${cmd}: ${r.error.message}`); if (r.status !== 0) throw new Error(`${path.basename(cmd)} stopped with ${r.status}:\n${(r.stdout + r.stderr).trim().split('\n').slice(-12).join('\n')}`); };
// How each kind of game becomes files. A build.mjs in the game's folder replaces this: it gets the output folder as its argument.
// When the game sits right beside arcade.json, that file, the cover, the box, prompt.txt and transcript.json aren't part of it.
const skip = (src, f, m) => JUNK(path.basename(f)) || (path.dirname(f) === src && ['arcade.json', 'build.mjs', 'prompt.txt', 'transcript.json', 'cabinet.md', m.cover, m.cabinet?.file ?? m.cabinet].includes(path.basename(f)));
const MAKE = {
  html(src, to, id, m) { fs.cpSync(src, to, { recursive: true, filter: (f) => !skip(src, f, m) }); },
  godot(src, to, id, m) {
    // Exported from a copy, so the game's own folder stays clean.
    const work = path.join(CACHE, 'godot', id), had = walk(work, JUNK), now = new Set(walk(src, JUNK).map((f) => path.relative(src, f)));
    for (const f of had) if (!now.has(path.relative(work, f)) && !/\.(import|uid)$/.test(f)) fs.rmSync(f);
    fs.cpSync(src, work, { recursive: true, filter: (f) => !skip(src, f, m) });
    const presets = path.join(work, 'export_presets.cfg'); if (!here(presets) || !/^name="Web"$/m.test(fs.readFileSync(presets, 'utf8'))) fs.copyFileSync(path.join(import.meta.dirname, 'godot-web-preset.cfg'), presets);
    const godot = process.env.GODOT ?? 'godot'; fs.mkdirSync(to, { recursive: true });
    run(godot, ['--headless', '--path', work, '--import'], work); run(godot, ['--headless', '--path', work, '--export-release', 'Web', path.join(to, 'index.html')], work);
    if (!here(path.join(to, 'index.pck'))) throw new Error('Godot wrote no index.pck');
  },
  python(src, to, id, m) {      // the arcade adds the page and Python itself
    const keep = (f) => !skip(src, path.join(src, f), m) && !/(^|\/)(__pycache__|\.git|\.venv|venv|tests|build|dist)(\/|$)|\.(cmd|bat|exe|pyc|md)$|(^|\/)(messages|About)\.txt$/i.test(f), main = m.python?.main ?? 'main.py';
    if (!here(path.join(src, main))) throw new Error(`${main} doesn't exist (name another with "python": { "main": "…" })`);
    fs.mkdirSync(to, { recursive: true }); fs.writeFileSync(path.join(to, 'game.zip'), zipDir(src, keep));
    // GLSL 1.30 and later needs WebGL 2; older shaders and old-style drawing use WebGL 1.
    const gl2 = walk(src, JUNK).filter((f) => /\.(py|vert|frag|glsl|vs|fs)$/i.test(f)).some((f) => /#version\s+(1[3-9]\d|[2-9]\d\d)|import moderngl/.test(fs.readFileSync(f, 'utf8')));
    m.python = { main, args: m.python?.args ?? [], gl2 };
  },
};

// Things that must never be in something public.
const PRIVATE = [['a path on someone\'s computer', /[A-Za-z]:[\\/]{1,2}Users[\\/]{1,2}[A-Za-z0-9._-]+|\/(?:home|Users)\/[a-z][a-z0-9._-]+\//], ['an email address', /[\w.+-]{2,}@(?:gmail|outlook|hotmail|yahoo|icloud|proton)[\w-]*\.[a-z]{2,}/i], ['something like a key', /\b(?:sk-|ghp_|gho_|github_pat_|xox[abp]-|AKIA|AIza)[A-Za-z0-9_-]{16,}/]];
function scan(files, id, base) { for (const f of files) { if (/\.(wasm|glb|png|webp|jpe?g|ogg|mp3|wav|ttf|otf|zip)$/i.test(f)) continue; const s = fs.readFileSync(f, 'latin1'); for (const [what, re] of PRIVATE) { const m = re.exec(s); if (m) problems.push(`${id}: ${path.relative(base, f).replaceAll('\\', '/')} contains ${what}: ${m[0].slice(0, 60)}`); } } }

fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
for (const dir of games) {
  let m; try { m = json(path.join(dir, 'arcade.json')); } catch (e) { problems.push(`${path.basename(dir)}: arcade.json: ${e.message}`); continue; }
  const id = m.id ?? path.basename(dir); m.delivery ??= 'web';
  if (group) { if (m.made) problems.push(`${id}: arcade.json: remove "made"; in a comparison that comes from metadata.json`); const e = meta.find(dir, m.entry); m.made = e && { ...e.made, ...(m.note ? { note: m.note } : {}), ...(m.web_note ? { web_note: m.web_note } : {}) }; m.title ??= e?.title; m.tagline ??= ''; for (const k of ['entry', 'note', 'web_note']) delete m[k]; }
  const before = problems.length; checkInfo(m, id, dir); if (problems.length > before) continue;
  const to = path.join(OUT, id), src = m.game ? path.join(dir, m.game) : here(path.join(dir, 'game')) && !group ? path.join(dir, 'game') : dir, own = path.join(dir, 'build.mjs'); fs.mkdirSync(to, { recursive: true });
  if (m.delivery === 'web') try {
    if (!here(src)) throw new Error(`the folder "${m.game ?? 'game'}" doesn't exist`); if (!group && src === dir) throw new Error('there is no game/ folder');
    // Unchanged sources aren't built again: the result is kept under a name made from everything that went into it.
    const from = walk(src, JUNK).sort(), key = sha(JSON.stringify([m.engine, m.python, here(own) && sha(fs.readFileSync(own)), sha(fs.readFileSync(import.meta.filename)), ...from.map((f) => [path.relative(src, f), sha(fs.readFileSync(f))])])).slice(0, 24), kept = path.join(CACHE, 'built', id, key);
    if (!here(path.join(kept, 'ok.json'))) {
      fs.rmSync(path.join(CACHE, 'built', id), { recursive: true, force: true }); const web = path.join(kept, 'web'); fs.mkdirSync(kept, { recursive: true });
      if (here(own)) run(process.execPath, [own, web], dir); else MAKE[m.engine](src, web, id, m);
      fs.writeFileSync(path.join(kept, 'ok.json'), JSON.stringify({ python: m.python }));
    }
    scan(from, id, dir);      // the sources too: the repo may be public
    const k = json(path.join(kept, 'ok.json')); if (k.python) m.python = k.python; fs.cpSync(path.join(kept, 'web'), to, { recursive: true, filter: (f) => !f.endsWith('.import') });
    const page = path.join(to, 'index.html');
    if (!here(page) && m.engine !== 'python') throw new Error('the build has no index.html');
    if (here(page)) { const h = fs.readFileSync(page, 'utf8');
      for (const [, u] of h.matchAll(/(?:src|href)=["'](\/[^/"'][^"']*)["']/g)) problems.push(`${id}: index.html uses the absolute path ${u}; make it relative`);
      for (const [, u] of h.matchAll(/<(?:script|link|img|iframe)[^>]+(?:src|href)=["']((?:https?:)?\/\/[^"']+)["']/g)) problems.push(`${id}: index.html loads ${u}; everything must be in the game`);
      if (!/<head[^>]*>/i.test(h)) problems.push(`${id}: index.html has no <head>`);
      if (/GODOT_THREADS_ENABLED = true/.test(h)) problems.push(`${id}: turn off Thread Support in the Web export`); }
  } catch (e) { problems.push(`${id}: ${e.message}`); continue; }
  // A Python game can also be downloaded, with everything it needs to run on a computer.
  if (group && !m.link && (m.delivery === 'download' || (m.delivery === 'web' && m.engine === 'python'))) {
    const more = {}, above = path.join(path.dirname(src), 'requirements.txt'); if (here(above)) more['requirements.txt'] = above;      // one shared by several versions, a folder up, wins
    if (!fs.readdirSync(src).some((f) => /^play.*\.cmd$/i.test(f))) more['Play.cmd'] = path.join(import.meta.dirname, 'play-python.cmd');
    const keep = (f) => !more[f] && !skip(src, path.join(src, f), m) && !/(^|\/)(__pycache__|\.git|\.venv|venv|build|dist|\.godot)(\/|$)|\.(pyc|log)$|(^|\/)messages\.txt$/i.test(f);
    fs.writeFileSync(path.join(to, 'download.zip'), zipDir(src, keep, more)); scan(walk(src, JUNK), id, dir);
  }
  delete m.game; if (m.cabinet) { const i = cabinetInfo(m.cabinet).info; fs.copyFileSync(path.join(dir, i.file), path.join(to, 'cabinet.glb')); m.cabinet = { ...i, file: 'cabinet.glb' }; }
  if (m.cover) { const c = path.basename(m.cover); fs.copyFileSync(path.join(dir, m.cover), path.join(to, c)); m.cover = c; }
  // The prompt and the conversation go out only when a person has read them and arcade.json says so.
  for (const [what, file] of [['prompt', 'prompt.txt'], ['transcript', 'transcript.json']]) if (here(path.join(dir, file))) { if (m.publish?.includes(what)) fs.copyFileSync(path.join(dir, file), path.join(to, file)); else notes.push(`${id}: ${file} is left out until arcade.json has "publish": ["${what}"]`); }
  fs.writeFileSync(path.join(to, 'arcade.json'), JSON.stringify(m, null, 1) + '\n'); scan(walk(to), id, to); done.push(id);
  console.log(`  + ${id.padEnd(34)} ${m.delivery === 'web' ? `${m.engine}, ${(walk(to).reduce((n, f) => n + fs.statSync(f).size, 0) / 1e6).toFixed(1)} MB` : m.delivery}`);
}
const out = prompts.map(({ publish, folder, match, ...p }) => { if (!here(path.join(ROOT, folder ?? '?', 'prompt.txt'))) return p; if (!publish) { notes.push(`${p.id}: prompt.txt is left out until group.json has "publish": true for it`); return p; } fs.mkdirSync(path.join(OUT, 'prompts'), { recursive: true }); fs.copyFileSync(path.join(ROOT, folder, 'prompt.txt'), path.join(OUT, 'prompts', p.id + '.txt')); return { ...p, text: `prompts/${p.id}.txt` }; });
if (here(path.join(OUT, 'prompts'))) scan(walk(path.join(OUT, 'prompts')), 'prompts', OUT);
fs.writeFileSync(path.join(OUT, 'release.json'), JSON.stringify({ format: 1, kind: group ? 'comparison' : 'game', id: top.id, title: top.title, version: top.version, ...(group ? { prompts: out } : {}), games: done }, null, 1) + '\n');

if (group) notes.push(...meta.unused(done.length));
for (const n of notes) console.log('  note: ' + n);
if (problems.length) { console.error('\nProblems:\n' + problems.map((p) => '  - ' + p).join('\n')); process.exit(1); }
console.log(`Built ${top.id} ${top.version}: ${done.length} ${done.length === 1 ? 'game' : 'games'} in build/`);
if (process.argv.includes('--release')) {
  const to = path.join(ROOT, 'releases', top.version), print = (d) => JSON.stringify(walk(d).map((f) => [path.relative(d, f), sha(fs.readFileSync(f))]).sort());
  if (here(to) && print(to) !== print(OUT)) { console.error(`releases/${top.version} already exists and is different. Raise "version" in ${group ? 'group.json' : 'arcade.json'}.`); process.exit(1); }
  if (!here(to)) fs.cpSync(OUT, to, { recursive: true }); console.log(`Kept as releases/${top.version}/`);
}

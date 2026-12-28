#!/usr/bin/env node
// Makes public copies of the AI chats, for the information panel.
//   node tools/clean-transcripts.mjs <folder with metadata.json and Transcripts/> <output folder>
//
// Kept:     what the person wrote, what the model answered, and reasoning the maker shows.
// Dropped:  every command, its output and file contents (only counted), automatic messages, and unrelated parts.
// By choice: passages listed under "edits" in transcripts.local.json: { "<id>": [["exact text", "what to write instead"], ...] }; "=" first means the whole message.
// Replaced: file paths, account and computer names, addresses, ids and anything shaped like a key.
// REVIEW.md in the output folder lists what was replaced and every line worth a second look. A person reads that
// before anything is published: see "publish" in docs/MAKE-A-GAME.md.
import fs from 'node:fs'; import path from 'node:path';
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const entryId = (g) => slug(`${g.name} ${g.model.replace(/[(].*?[)]/g, '')} ${(g.started ?? '').slice(0, 16)}`);

const [src, out] = process.argv.slice(2);
if (!out) { console.error('usage: clean-transcripts.mjs <source folder> <output folder>'); process.exit(1); }
const meta = JSON.parse(fs.readFileSync(path.join(src, 'metadata.json'), 'utf8'));
const rules = JSON.parse(fs.readFileSync(new URL('../transcripts.json', import.meta.url), 'utf8'));
const secret = new URL('../transcripts.local.json', import.meta.url);
if (!fs.existsSync(secret)) { console.error('transcripts.local.json is missing: {"words": [["private word", "(what to write instead)"], ...]}. It lists names that must not appear, so it is never committed. If the chats call the person something other than \"user\", add \"person\": \"that name\".'); process.exit(1); }
const { words, person: asker = 'user', edits = {} } = JSON.parse(fs.readFileSync(secret, 'utf8'));
fs.mkdirSync(out, { recursive: true });

// Order matters: whole blocks first, then paths, then single words.
const REPLACE = [
  ['automatic notice', /<(task-notification|system-reminder|command-[a-z]+|local-command-[a-z]+)>[\s\S]*?<\/\1>/g, ''],
  ['paste marker', /<\/?pasted_content[^>]*>/g, ''],
  ['task heading', /^\[(Task|Message) from [^\]]*\]\s*/gm, ''],
  ['Windows path', /(?:\(\.venv\) )?(?:PS )?["'`]?\b[A-Za-z]:[\\/]{1,2}[^\s"'`<>|*?)\]]*(?: (?:Files|Menu|Thingz|6\.\d|5\.\d|3\.\d+|platformer)[^\s"'`<>|*?)\]]*)*["'`]?>?/g, '(path)'],
  ['part of a path', /[^\s"'`]*(?:AppData|\\Users\\)[^\s"'`]*/g, '(path)'],
  ['link to a file on the computer', /\[([^\]\n]+)\]\(<?(?:file:\/\/)?\/?\(path\)[^()\n]*\)/g, (m, name) => name],
  ['error message', /^\{"(?:generationUUID|clientVisibleErrorMessage)"[^\n]*\}$/gm, '[left out: an error message from the editor]'],
  ['written-out space', /&#x20;/g, ' '],
  ['Unix path', /(?<![\w:/.])\/(?:c\/)?(?:Users|home|mnt|tmp|root|var)\/[^\s"'`<>|*?)\]]+/gi, '(path)'],
  ['web address with a secret', /https?:\/\/[^\s"'<>)]*(?:token|key|sig|auth|session)=[^\s"'<>)]*/gi, '(link)'],
  ['local address', /\b(?:https?:\/\/)?(?:localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+)(?::\d+)?[^\s"'<>)]*/g, '(local address)'],
  ['email', /[\w.+-]+@[\w-]+\.[\w.]+/g, '(email)'],
  ['key', /\b(?:sk|pk|ghp|gho|github_pat|xox[a-z]|AKIA|AIza)[-_A-Za-z0-9]{12,}\b/g, '(key)'],
  ['long id', /\b(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|toolu_[A-Za-z0-9]+|call_[A-Za-z0-9_-]{8,}|[0-9a-f]{24,})\b/g, '(id)'],
  ...words.map(([word, to]) => [`"${word}"`, new RegExp(`(?<![A-Za-z])${word}(?![A-Za-z-])`, 'gi'), to]),
];
const DOUBT = [
  ['a path may be left', /[A-Z]:\\|\\Users\\|AppData|Desktop\b/i], ['a secret?', /\b(password|passwd|api[ _-]?key|secret|credential|bearer|private key)\b/i],
  ['a person or place?', /\b(my (wife|husband|partner|son|daughter|kids?|mom|dad|brother|sister|boss|job|work|house|address|phone|bank|school|doctor)|Mrs?\.|birthday)\b/i],
  ['this computer', /\b(my (laptop|pc|computer|desktop)|RTX|GTX|i[579]-\d+|GPU:|Intel|3070)\b/i], ['an IP address?', /\b(?!0\.|1\.0\.|2\.0\.)\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/], ['a phone number?', /\(?\b\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b/],
  ['strong language', /\b(fuck|shit|damn|bitch|asshole)\w*/i], ['another project or service?', /\b(nextcloud|server|domain|ssh|discord|telegram|spotify|gmail|blender|3d print)\w*/i],
];

const review = ['# Review these before publishing', '', 'Made by `tools/clean-transcripts.mjs`. Nothing here is published until it is copied into an implementation and its arcade.json says so.', ''];
let files = 0, total = 0;
for (const g of meta.games) {
  const id = entryId(g); if (!g.transcript) { review.push(`## ${id}`, '', 'No transcript recorded.', ''); continue; }
  const file = path.join(src, g.transcript.replace(/^.*?Transcripts/, 'Transcripts')); if (!fs.existsSync(file)) { review.push(`## ${id}`, '', `Missing file: ${path.basename(file)}`, ''); continue; }
  const j = JSON.parse(fs.readFileSync(file, 'utf8')), rule = rules.entries[id] ?? {}, replaced = {}, doubts = [], dropped = {}; const parts = []; let work = null;
  const drop = (k, n = 1) => { dropped[k] = (dropped[k] ?? 0) + n; };
  const clean = (t) => { let s = String(t).replace(/\r/g, '').replace(/\f/g, '\\f'); for (const [k, re, to] of REPLACE) s = s.replace(re, (m, ...rest) => { replaced[k] ??= new Map(); replaced[k].set(m.slice(0, 90), (replaced[k].get(m.slice(0, 90)) ?? 0) + 1); return typeof to === 'function' ? to(m, ...rest) : to; }); return s.replace(/\n{3,}/g, '\n\n').trim(); };
  // What only a person can decide to leave out: exact passages, listed in transcripts.local.json. Each must be found once.
  const todo = (edits[id] ?? []).map(([from, to]) => ({ from, to, n: 0 })), edit = (t) => { for (const e of todo) if (e.from.startsWith('=') ? t === e.from.slice(1) : t.includes(e.from)) { if (e.from.startsWith('=')) { e.n++; t = e.to; continue; } e.n += t.split(e.from).length - 1; t = t.replace(e.from, () => e.to); } return t; };
  const chats = j.chats ?? [{ entries: j.entries }];
  chats.forEach((c, i) => {
    if (rule.chats && !rule.chats.includes(i)) { drop(`whole chat ${i + 1} (${(c.title ?? c.tool ?? '').slice(0, 40)}): ${rule.why ?? ''}`); return; }
    for (const e of c.entries ?? []) {
      const at = (e.time ?? '').slice(0, 19).replace('T', ' ');
      if (rule.until && at && at >= rule.until) { drop(`everything from ${rule.until} on: ${rule.why}`); continue; }
      if (e.kind === 'tool_call' || e.kind === 'tool_result' || e.kind === 'work') { if (e.kind !== 'tool_result') { work ??= { who: 'work', count: 0 }; if (work.count++ === 0) parts.push(work); } drop(e.kind === 'tool_result' ? 'command outputs' : 'commands and file edits'); continue; }
      if (e.kind === 'automatic_summary') { drop('automatic summaries'); continue; }
      const raw = String(e.text ?? ''); if (!raw.trim() || /^\[not shown by the maker\]$/.test(raw.trim())) { drop('empty or hidden thinking'); continue; }
      const text = clean(raw); if (!text) { drop('automatic messages'); continue; }
      const person = e.role === asker || e.role === 'user', who = person ? 'person' : e.kind === 'thinking' ? 'thinking' : 'model';
      if (text.length > 20000) { drop('text cut after 20,000 letters'); }
      const kept = text.length > 20000 ? text.slice(0, 20000) + '\n[cut here: the rest was very long]' : text;
      for (const line of kept.split('\n')) for (const [why, re] of DOUBT) if (re.test(line)) { doubts.push([why, line.trim().slice(0, 220)]); break; }
      parts.push({ who, text: edit(kept), ...(at ? { at } : {}) }); work = null; total += kept.length;
    }
  });
  for (const e of todo) if (e.n !== 1) { console.error(`${id}: a passage in transcripts.local.json is there ${e.n} times, not once: "${e.from.slice(0, 60)}"`); process.exit(1); } if (todo.length) drop('passages a person chose to leave out', todo.length);
  fs.writeFileSync(path.join(out, id + '.json'), JSON.stringify({ id, parts })); files++;
  const first = parts.find((p) => p.who === 'person'); if (first) fs.writeFileSync(path.join(out, id + '.txt'), first.text + '\n');      // the prompt by itself
  review.push(`## ${id}`, '', `${parts.filter((p) => p.who === 'person').length} messages from the person, ${parts.filter((p) => p.who === 'model').length} from the model, ${parts.filter((p) => p.who === 'thinking').length} pieces of reasoning. ${Math.round(fs.statSync(path.join(out, id + '.json')).size / 1024)} kB.`, '');
  review.push('**Left out:** ' + (Object.entries(dropped).map(([k, n]) => `${k} (${n})`).join('; ') || 'nothing') + '.', '');
  const r = Object.entries(replaced); review.push('**Replaced:** ' + (r.length ? r.map(([k, m]) => `${k} (${[...m.values()].reduce((a, b) => a + b, 0)})`).join('; ') : 'nothing') + '.', '');
  if (doubts.length) { const by = {}; for (const [w, l] of doubts) (by[w] ??= new Set()).add(l); review.push('**Worth a look:**', ''); for (const [w, s] of Object.entries(by)) { review.push(`- ${w}`); for (const l of [...s].slice(0, 12)) review.push(`  - \`${l.replace(/`/g, "'")}\``); if (s.size > 12) review.push(`  - and ${s.size - 12} more`); } review.push(''); }
}
fs.writeFileSync(path.join(out, 'REVIEW.md'), review.join('\n'));
console.log(`${files} transcripts, ${(total / 1e6).toFixed(1)} million letters. Read ${path.join(out, 'REVIEW.md')}`);

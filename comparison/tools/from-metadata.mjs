#!/usr/bin/env node
// Fills in who made each implementation, and its numbers, from the private metadata.json.
//   node tools/from-metadata.mjs path/to/metadata.json
// Only the fields named below are copied. Messages, transcripts, zip names, paths, chat titles and free-text notes stay out.
// Everything else in arcade.json, such as "note" and "web_note", is written by hand and never touched.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const isGeneric = (g) => /^(3d platformer|procedural-platformer|platformer|fps_platformer)/i.test(g.name);
// Built only from the entry itself, so an id never changes when other entries are added.
export const entryId = (g) => { const model = g.model.replace(/[(].*?[)]/g, ''); return slug(isGeneric(g) ? `${model} ${(g.started ?? '').slice(0, 16)}` : `${g.name} ${model}`); };
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) run();

function run() {
  const ROOT = path.resolve(import.meta.dirname, '..'), at = path.join(ROOT, 'implementations'), json = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), src = json(process.argv[2]);
  const num = (x) => typeof x === 'number' && isFinite(x) ? x : null, sum = (l) => l.some((x) => num(x) != null) ? l.reduce((a, x) => a + (num(x) ?? 0), 0) : null;
  const PROMPT = (g) => /^earlier/.test(g) ? 'prompt-0' : /^prompt 1/.test(g) ? 'prompt-1' : /^prompt 2/.test(g) ? 'prompt-2' : slug(g);
  const VARIANT = (g) => /follow-up|feedback/.test(g) ? 'second version, after feedback' : /slightly different/.test(g) ? 'prompt worded slightly differently' : null;
  const tool = (s) => (s ?? '').split(/ chat "|[,;(]/)[0].trim() || null;   // drops chat titles
  const have = new Map(fs.readdirSync(at).filter((d) => fs.existsSync(path.join(at, d, 'arcade.json'))).map((d) => [d, json(path.join(at, d, 'arcade.json'))]).filter(([, m]) => m.made?.metadata).map(([d, m]) => [m.made.metadata, [d, m]]));
  let added = 0, filled = 0; const seen = new Set();
  for (const g of src.games) {
    const key = entryId(g); if (seen.has(key)) { console.error(`Two entries share the id ${key}`); process.exit(1); } seen.add(key);
    const t = g.thinking && typeof g.thinking === 'object' ? g.thinking : {}, rounds = Array.isArray(g.rounds) ? g.rounds : [];
    const made = { metadata: key, prompt: PROMPT(g.prompt_group), variant: VARIANT(g.prompt_group), model: g.model, reasoning: g.reasoning_setting, tool: tool(g.made_with), date: (g.started ?? '').slice(0, 10), finished: !!g.finished,
      messages: num(g.messages_total), messages_to_start: num(g.messages_until_it_started),
      work_seconds: num(t.working_seconds) ?? sum(rounds.map((r) => r.reply_seconds)),
      think_seconds: num(t.thinking_seconds) ?? num(t.thinking_seconds_estimate) ?? sum(t.per_reply_seconds ?? []), think_estimated: num(t.thinking_seconds) == null && num(t.thinking_seconds_estimate) != null,
      tool_calls: num(t.tool_calls), lines: num(g.size?.code_lines), files: num(g.size?.code_files), runs: g.runs ?? null };
    for (const k of Object.keys(made)) if (made[k] == null || (k === 'think_estimated' && !made[k])) delete made[k];
    const bad = JSON.stringify(made).match(/[A-Za-z]:\\|\/Users\/|@[a-z]+\.[a-z]|Traceback/); if (bad) { console.error(`Refusing: private-looking text in ${key}: ${bad[0]}`); process.exit(1); }
    const [dir, m] = have.get(key) ?? [key, { id: key, title: isGeneric(g) ? '3D Platformer' : g.name, tagline: '', delivery: 'none' }]; m.made = { ...m.made, ...made }; fs.mkdirSync(path.join(at, dir), { recursive: true }); fs.writeFileSync(path.join(at, dir, 'arcade.json'), JSON.stringify(m, null, 2) + '\n');
    if (have.has(key)) filled++; else { added++; console.log(`  + ${dir}: new, not playable until it has a game/ folder and "delivery": "web"`); }
  }
  console.log(`${filled} filled in, ${added} added.`);
}

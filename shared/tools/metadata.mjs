// Reads who made what, and its numbers, from a comparison's metadata.json. That file is the only place for them.
// Only the fields named below ever reach a release. Messages, transcripts and chat titles stay out.
// null means "not recorded", and it stays null: the arcade then says "unknown" and never guesses.
import fs from 'node:fs'; import path from 'node:path';
const num = (x) => typeof x === 'number' && isFinite(x) ? x : null, sum = (l) => l.some((x) => num(x) != null) ? l.reduce((a, x) => a + (num(x) ?? 0), 0) : null;
const variant = (g) => /follow-up|feedback/.test(g) ? 'second version, after feedback' : /slightly different/.test(g) ? 'prompt worded slightly differently' : null;

const words = (x) => typeof x === 'string' && x.trim() ? x.trim() : null;
// Everything else there is to know, for the information panel.
function details(g, written) {
  const t = g.thinking && typeof g.thinking === 'object' ? g.thinking : {}, rounds = Array.isArray(g.rounds) ? g.rounds : [], hand = g.changed_by_hand;
  return {
    where: words((g.made_with ?? '').replace(/ chat "[^"]*"/g, ' chat')), model_source: words(g.model_source), reasoning_source: g.reasoning_setting ? words(g.reasoning_source) : null, started: words(g.started), finished: words(g.finished),
    // each difference as { from, to }: an empty "from" is something added, an empty "to" something left out
    prompt_changes: Array.isArray(g.prompt_changes) ? g.prompt_changes.map((c) => ({ from: c.prompt_1 ?? c.prompt_2 ?? '', to: c.this_run ?? '' })) : null, prompt_note: words((g.prompt_changes_note ?? '').replace(/^\[\] here means identical/, 'Identical').replace(/ Full text in the zip[^.]*\.txt\./, '')),
    thinking_each: [t.per_message_seconds, t.per_reply_seconds, rounds.map((r) => r.thinking_seconds ?? r.thinking_seconds_estimate ?? null)].find((l) => Array.isArray(l) && l.some((x) => num(x) != null)) ?? null, thinking_source: words(t.source), thinking_note: words(g.thinking),
    working_each: rounds.length > 1 && rounds.some((r) => num(r.reply_seconds ?? r.working_seconds) != null) ? rounds.map((r) => num(r.reply_seconds ?? r.working_seconds)) : null, output_tokens: num(t.output_tokens), reasoning_tokens: num(t.reasoning_tokens),
    changed_by_hand: Array.isArray(hand) ? hand : null, run_notes: words(g.run_notes), rounds_note: words(g.rounds_note), versions: Array.isArray(g.versions) ? g.versions.map((v) => ({ name: words(v.name), text: words(v.text) })).filter((v) => v.name && v.text) : null, checked: words(written),
  };
}

export function readMetadata(root, prompts) {
  const { games, written } = JSON.parse(fs.readFileSync(path.join(root, 'metadata.json'), 'utf8')), used = new Set();
  // "match" in group.json picks entries by the start of their prompt_group; otherwise the folder decides.
  const promptOf = (g, dir) => { const mine = prompts.filter((p) => dir.startsWith(p.folder + '/')); return (mine.find((p) => p.match && (g.prompt_group ?? '').startsWith(p.match)) ?? mine.find((p) => !p.match))?.id; };
  const made = (g, dir) => {
    const t = g.thinking && typeof g.thinking === 'object' ? g.thinking : {}, rounds = Array.isArray(g.rounds) ? g.rounds : [], group = g.prompt_group ?? '';
    const m = { prompt: promptOf(g, dir), variant: words(g.variant) ?? variant(group), model: g.model, reasoning: g.reasoning_setting, tool: (g.made_with ?? '').split(/ chat "|[,;(]/)[0].trim() || null, date: (g.started ?? '').slice(0, 10), finished: !!g.finished,      // the tool without the chat's title
      messages: num(g.messages_total), messages_to_start: num(g.messages_until_it_started), work_seconds: num(t.working_seconds) ?? sum(rounds.map((r) => r.reply_seconds)),
      think_seconds: num(t.thinking_seconds) ?? num(t.thinking_seconds_estimate) ?? sum(t.per_reply_seconds ?? []), think_estimated: num(t.thinking_seconds) == null && num(t.thinking_seconds_estimate) != null,
      tool_calls: num(t.tool_calls), lines: num(g.size?.code_lines), files: num(g.size?.code_files), runs: g.runs ?? null };
    for (const k of Object.keys(m)) if (m[k] == null || m[k] === '' || (k === 'think_estimated' && !m[k])) delete m[k];
    if (g.unknown === 'leave out') m.brief = true;      // what wasn't recorded isn't mentioned, instead of "unknown"
    m.details = details(g, written);
    return m;
  };
  return {
    // The entry whose "zip" is this folder or one above it. If several share that folder, "entry" in arcade.json gives the name.
    find(dir, name) {
      const at = path.relative(root, dir).replaceAll('\\', '/'), fits = games.filter((g) => g.zip && (at + '/').startsWith(g.zip.replace(/\.zip$/, '') + '/')), g = name ? fits.find((g) => g.name === name) : fits.length === 1 ? fits[0] : null;
      if (!g) return null; used.add(g); return { title: g.name, made: made(g, at) };
    },
    unused: () => games.filter((g) => !used.has(g)).map((g) => `metadata.json has "${g.name}" (${g.model}), but no folder with an arcade.json belongs to it`),
  };
}

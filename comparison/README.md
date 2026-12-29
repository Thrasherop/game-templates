# __TITLE__

The same job done by different AI models. The whole collection is one versioned release; the arcade's compare area reads it.

| | |
|---|---|
| `<number> - <prompt>/` | One folder per prompt, with its `prompt.txt` |
| `<prompt folder>/<TITLE (Model, reasoning)>/` | One implementation: the game's own files, plus an `arcade.json` |
| `metadata.json` | Who made each one: model, reasoning, dates, times, messages. The only place for these facts. |
| `group.json` | Version, and what the arcade shows about each prompt |
| `tools/build.mjs` | Builds everything into `build/` and checks the result |

## Adding an implementation

1. Put the game in a new folder inside its prompt's folder, named like the others.
2. Add its entry to `metadata.json`. Its `zip` is the folder's path with `.zip` at the end.
3. Copy `arcade.json` and a cover (640x360, the game being played) from a similar game, and change `id`, `title`, `tagline`, `controls`, `keys` and `colors`. Never change an `id` later: saved games depend on it.
4. Run `node tools/build.mjs` until it reports no problems. Games that didn't change aren't built again.

A new prompt is a new folder with a `prompt.txt`, and one entry in `group.json`.

## Details

- `game` in `arcade.json` names a subfolder when a folder holds several versions. `entry` names the metadata entry when several share one folder.
- `match` in `group.json` splits one folder into two prompts: it takes the entries whose `prompt_group` starts with that text.
- Python games can also be downloaded from the arcade, as a zip with a `Play.cmd`.
- One that doesn't run gets `"delivery": "none"` and still appears in the comparison.
- If the usual build for an engine doesn't fit a game, put a `build.mjs` beside its `arcade.json`; it gets the output folder as its argument. The games' own files are never changed by a build.
- In a Godot game, the cover goes in a subfolder with an empty `.gdignore`, so Godot doesn't import it.
- All fields and rules: `docs/MAKE-A-GAME.md`.

## More that `metadata.json` can say about an entry

| | |
|---|---|
| `"unknown": "leave out"` | Facts that weren't recorded aren't mentioned. Without it, the arcade writes "unknown". |
| `rounds_note` | A line such as "four: the first task, then three rounds of feedback" |
| `versions` | The versions that led to this one: `[{ "name": "Version 1, December 18, 2026", "text": "What was new" }]` |
| `variant` | What sets it apart from the others, such as "fourth version, after three rounds of feedback" |

## Releasing

Raise `version` in `group.json`, merge, then push the tag `v` + that version. GitHub builds and publishes the release, and the arcade opens a pull request to use it. Published versions never change, so going back means listing the older one. Builds never go into git.

## Transcripts

They stay out of the repo and of every release. `node tools/clean-transcripts.mjs <source folder> <output folder>` makes public copies and a `REVIEW.md`. After a person has read one, copy it beside the game as `transcript.json` and add `"publish": ["transcript"]` to its `arcade.json`. The arcade shows it once the game's id is also under `approved` in its `compare/transcripts.json`.

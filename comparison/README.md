# __TITLE__

The same kind of game made by different AI models. The whole group is one versioned release; the arcade's compare area reads it.

| | |
|---|---|
| `group.json` | Title, version and the prompts |
| `prompts/<prompt id>.md` | A prompt's full text (optional; only published with `"publish": true`) |
| `implementations/<id>/` | One folder per implementation: `arcade.json`, a cover and `game/` |
| `tools/build.mjs` | Builds every implementation into `build/` and checks the result |

## Adding an implementation

1. Copy an existing folder in `implementations/`. The folder's name is the game's `id`; saved games depend on it, so don't change it later.
2. Replace `game/` and the cover (640x360, the game being played).
3. In `arcade.json`, set `id`, `title`, `tagline`, `engine`, `controls`, `keys`, and under `made`: `model`, `reasoning`, `tool`, `date` and `prompt` (an id from `group.json`). A new prompt needs one more entry there.
4. Run `node tools/build.mjs` until it reports no problems. Unchanged implementations aren't built again.

Each implementation can use its own engine. If the usual build for its engine doesn't fit, put a `build.mjs` in its folder; it gets the output folder as its argument. One that can't run in a browser gets `"delivery": "none"` and still appears in the comparison.

The rules and all fields are in `docs/MAKE-A-GAME.md`.

## Numbers from metadata.json

`node tools/from-metadata.mjs <metadata.json>` fills in `made` (times, messages, lines of code) for every implementation whose `made.metadata` names an entry there, and adds a folder for each entry that has none. Notes written by hand stay.

## Transcripts

`node tools/clean-transcripts.mjs <source folder> <output folder>` makes public copies and a `REVIEW.md`. After a person has read them, copy one to `implementations/<id>/transcript.json` (or `prompt.txt`) and add `"publish": ["transcript", "prompt"]` to its `arcade.json`. Don't commit one that nobody has read: git remembers it.

## Releasing

Raise `version` in `group.json`, commit, then push the tag `v` + that version. GitHub publishes the release, and the arcade opens a pull request to use it. Published versions never change, so going back means listing the older one.

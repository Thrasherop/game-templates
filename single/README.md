# __TITLE__

A game for the arcade. This repo makes one versioned release; the arcade lists the version it uses.

| | |
|---|---|
| `arcade.json` | Everything the arcade shows: title, controls, colours, version |
| `cover.png` | 640x360 picture of the game being played |
| `game/` | The game itself |
| `tools/build.mjs` | Builds into `build/` and checks the result |

## For an agent

1. Read `docs/MAKE-A-GAME.md`: the rules, and every field of `arcade.json`.
2. Put the game in `game/`. Set `engine`, `controls`, `keys`, `weight` and `phone` truthfully, and make a new cover.
3. Design and build the 3D box the game stands in: `docs/CABINET.md`. It should fit this game and no other. Without one it gets the standard cabinet.
4. Run `node tools/build.mjs` until it reports no problems. It needs only Node 20 (and Godot 4.7.2 for Godot games).
5. Try it in the arcade: `docs/MAKE-A-GAME.md`, "Check it".

## Releasing

Raise `version` in `arcade.json`, commit, then push the tag `v` + that version. GitHub publishes the release, and the arcade opens a pull request to use it. Published versions never change, so going back means listing the older one.

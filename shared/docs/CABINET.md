# The box a game stands in

Every game in the 3D arcade stands in a box of its own. Whoever makes the game designs it, and it travels with the game's release. A game without one gets the standard cabinet.

It should look like it could only belong to this game. An upright cabinet is just one idea: a jukebox, a ticket booth, a cocktail table, a cockpit, a lighthouse, a piece of the game's own world are all fine, as long as they keep to the rules below. Look at the game first: its colours, shapes, materials, story and mood. Decide what the silhouette is before any detail: it has to be recognised from 10 metres away in a dark room, among 20 others.

## The place it gets

Metres, Y up, the front faces +Z, the origin is on the floor in the middle of its place.

| | A machine in the row | A table at the entrance |
|---|---|---|
| Left and right (x) | -0.72 to 0.72 | -1.6 to 1.6 |
| Up (y) | 0 to 2.3 | 0 to 0.95 |
| Back and front (z) | -0.5 to 0.75 | -0.95 to 0.95 |
| Triangles, all together | 5,000 | 8,000 |
| Surfaces (one per material when joined) | 10 | 12 |
| File | 300 kB | 400 kB |

- A wall is right behind a machine in the row, so its back is never seen. The next machine stands 1.75 m away, so its sides are.
- People can walk around a table, so all its sides count.
- The player stands in front, 0.75 m from its front edge, with eyes at 1.62 m. That can't be changed. Someone standing there must be able to look at the whole screen.
- What people bump into comes from the model's own size. The arcade closes the gap to the next machine and to the wall, so nobody gets stuck.

## What must be in it

Besides the body, three separate objects with exactly these names. Each is **one flat rectangle of two triangles**, facing the player, upright (it may lean back or lie flat, but not hang crooked).

| Name | What the arcade puts there | Size |
|---|---|---|
| `screen` | The game's picture, and the game itself when it's played | 1.6 times as wide as high. 0.6 to 1.1 m wide in the row, its middle 0.6 to 1.7 m high. 1.2 to 2.4 m wide on a table, lying flat, facing up |
| `title` | The game's name | At least 0.45 x 0.06 m. Lettering fills it, so give it the shape of the name |
| `title_back` | The name once more, for people behind a table. Tables only, and not required | The same |
| `maker` | The name of the AI model that made the game | At least 0.35 x 0.035 m. Not needed on a table |

- Nothing may cover the screen, seen from where the player stands or straight from the front. Leave no glass in front of it.
- `title` and `maker` need a plain, dark or light surface just behind them (the rectangle itself is hidden). They lie at least 3 mm in front of it.
- Don't model the game's name or any other lettering, and use no real brands.

## Materials

- Flat colours, with roughness and metal if wanted. Your own names and colours.
- A material whose name begins with `glow` shines by itself in its full colour: for tubes, lamps, buttons, eyes. The room is dark, purple and full of neon, so a few well-placed ones do more than many.
- One picture (PNG or JPEG, at most 512 x 512) may be used as a texture.
- No lights, cameras, animations, skeletons, or compression (Draco, meshopt).
- Join everything except the three rectangles into one mesh.

## In arcade.json

```json
"cabinet": { "file": "cabinet.glb", "font": "pixel", "title_color": "#ffd27a", "maker_color": "#ffffff",
             "designed_by": "Name of the model (setting)", "modelled_by": "Name of the model (setting)" }
```

`"cabinet": "cabinet.glb"` is enough. The fonts are `pixel` (Press Start 2P), `neon` (Monoton), `round` (Righteous) and `wide` (Audiowide). Who made the box is shown with the other facts about the game. Keep the idea behind it in `cabinet.md` next to it.

In a Godot game, put the file into the subfolder with the cover and the empty `.gdignore`, so that it doesn't become part of the game.

## Checking it

`node tools/cabinet.mjs cabinet.glb` (add `table` for a table) says what doesn't fit. The build does the same and refuses a box that breaks a rule.

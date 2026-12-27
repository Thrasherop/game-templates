# Game templates

Two starting points for a game repo. Both use the same `arcade.json`, the same build tool, and make the same kind of release, so the arcade reads them the same way.

- **single:** one game.
- **comparison:** implementations of similar games by different AI models, one folder each, in one or more prompts, released together.

```
node new.mjs single     ../games/my-game  my-game  "My Game"
node new.mjs comparison ../games/ai-golf  ai-golf  "AI-built golf games"
```

Then follow the new repo's README. `shared/` goes into both kinds. If `shared/tools` changes, copy it into the existing repos.

## The release

`build/`, published as the image `ghcr.io/thrasherop/<repo>:<version>`:

```
release.json          format, kind, id, version, prompts, list of games
<game id>/            arcade.json, the cover, and the finished web files
```

The arcade lists it as `{ "from": "ghcr.io/thrasherop/<repo>", "version": "1.0.0" }`.

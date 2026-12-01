# Ashen Vale — Survive the Long Night

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/Tiiashtf/makefun-best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/Tiiashtf/makefun-best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

A complete original survival game that plays offline in a desktop browser from its own files. You are Wren, a wanderer stranded in Ashen Vale, a pine valley with a pond, berry bushes and old stone. Gather wood, stone, berries and fiber by day; build a campfire, a torch and palisades before dusk; and hold the fireline when the ash wolves hunt at night. Survive three days and the vale lets you go.

## How it plays

- **Move** with WASD or the arrow keys. **Click** (or Space) to swing the axe — it fells trees, breaks rocks and drives off wolves. **Hold E** near a resource to gather it steadily.
- **Health and hunger** drain in the open: eat berries (F), cook them into a hot meal by a campfire (C) and eat that (G). At night, away from firelight, you freeze — warmth is the third bar that matters.
- **Build** with 1 (campfire: 3 wood + 2 stone), 2 (torch: 1 wood + 1 fiber) and 3 (palisade: 4 wood), then click the ground to place it. A campfire's light keeps the wolves circling instead of biting; a palisade gets chewed before you do.
- **Day and night** run on a 150-second cycle: dawn, day, dusk, night. Rain rolls in, fireflies come out, and at dusk the pack arrives — two wolves the first night, more after.
- **Win** by surviving to the end of the third night. **Lose** by starving, freezing or being bitten down. Press R to wander the vale again.

All art is drawn in code on a canvas, all sound is synthesized with WebAudio — no assets, no network, no libraries. The game is plain static files under `game/` (`index.html` plus ES modules in `game/src/`).

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in desktop Chrome and click to begin.

## Screenshots

The four screenshots under `screenshots/` are real renders of the game's own code, staged by `game/src/shots.js` through the game's own simulation (`?shot=dawn|gather|build|night`): a morning at camp, felling a pine, raising a palisade at dusk, and the wolves closing in at night.

## Layout

- `game/` — the playable game as static files: `index.html` and `game/src/` (`config.js`, `random.js`, `world.js`, `player.js`, `enemies.js`, `input.js`, `audio.js`, `render.js`, `shots.js`, `main.js`)
- `screenshots/` — 4 JPEG renders of the game, the first by name the cover
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `main.ts` — the entry program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`
- `serve.ts` — serves `game/` locally for play-testing

---

<sub>Entered on [make.fun](https://make.fun/?ref=antiah-01&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>

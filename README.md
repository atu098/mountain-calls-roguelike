# When the Mountain Calls — ASCII Roguelike

[![make.fun · u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/atu098/mountain-calls-roguelike/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/atu098/mountain-calls-roguelike/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

An original desktop-browser roguelike drawn in ASCII. One seed builds one
mountain pass of nine connected regions and exactly one quest — recover the
relic, break the curse, or drive out the beast — with one true clue. You are
`@`. Climb regions 1 → 9 on keyboard turns, finish the quest at the Summit
Shrine, then survive the storm-changed pass on the way back to the trailhead.
Death ends the run and reports its outcome.

## How it plays

- **Gear gates danger.** Crampons cross ice `%` safely, a lantern lights the
  dark cave `d` (and shows which curse altar is real), climbing rope scales
  cliff `C` shortcuts, an ice axe and `^` high ground answer the Beast, a kite
  shield makes Guard block everything and counter.
- **Ordinary encounters are choices.** Enemies telegraph intent with `!`
  tiles one turn ahead: charge goats line up a lane you can step off or shove
  them onto scree/ice/stream; wolves circle to flank (+2) unless you hug rock;
  thief crows dive for your herbs; crag ogres raise a 3×3 slam you can leave
  or guard. Move into a foe to strike, `G` guard, `H` shove, `T` throw a
  stone, `Q` eat herbs, `.` wait. Mouse click also moves/strikes.
- **The return changes the pass.** The moment the quest is done a storm buries
  the trail in snow `*`, snaps the rope bridge `x`, freezes the stream to thin
  ice, shoves you west with wind, and sends fresh wolves down to meet you.
- **Legible at a glance.** Region numbers on the map, and a side panel naming
  the seed, current region (1–9), quest, true clue, gear carried/missing,
  HP/stamina, the current encounter's choices, and the log.

Art: pure ASCII glyphs drawn in code — no external asset packs used, so
nothing to credit beyond the code itself. No libraries; plain ES modules.

## Run it

Serve `game/` with any static server (or `node serve.ts`, then open
http://localhost:8080). It plays offline with no network request.
`?seed=20261216` picks a pass; `?shot=cover|encounter|return|end` stages the
screenshot moments. Press `N` for a new seed, `R` to retry the same seed.

## Layout

- `game/index.html` — page, styles, panels
- `game/src/rng.js` — seeded randomness (one seed = one pass, one quest)
- `game/src/world.js` — nine-region pass generation, quests, clue, gear, storm
- `game/src/combat.js` — enemy intents/AI and tactical choices
- `game/src/render.js` — coloured ASCII map and readable panels
- `game/src/main.js` — state, keyboard turns, quest/return/win/death flow
- `main.ts` + `vendor/makefun-game.ts` — make.fun hand-in (dossier)
- `shots.json` — the four screenshot stagings in `screenshots/`

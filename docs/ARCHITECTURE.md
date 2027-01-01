# Infinite Breaker — architecture and working guide

This is the map of the code: how a frame runs, where each kind of content lives, how the systems
talk to each other, and the rules that keep things from breaking. Read this before changing anything.
The design principles (creativity first, evolution rules) are in `docs/DESIGN.md`.
For a full list of the content itself, see `docs/CATALOG.md` (generated: `node tools/catalog.js`).

## 1. The big picture

```
index.html (layout + CSS)      js/*.js (classic scripts, one global namespace: IB)
        │                                  │
        └──────────── python3 build.py ────┴──► dist/index.html  (single file: the artifact / GitHub Pages)
```

* **Simulation files never touch the DOM** (core, theme, meta, sim, status, upgrades, evolutions, levels, bosses,
  abilities, relics, route, flow, challenges, cheats, cards). The tests load them in Node through
  `tests/harness.js` and run whole runs headless.
* **Presentation files** (render, audio, ui, main) read the run state and listen on `IB.Bus`.
  A presentation error can never stop the simulation (bus listeners are isolated).

### Load order (build.py and index.html use the same list)
core → theme → meta → sim → news → status → upgrades → evolutions → levels → bosses → bosses_art → abilities → actives → links → relics → route → rooms → dares → prestige → flow →
challenges → cheats → cards → render → audio → ui → previews → news_ui → dares_ui → prestige_ui → main. A file may only use files above it at load
time (relics.js reads `IB.Upgrades` at load, so it must stay below upgrades.js).

## 2. One frame

`main.js` loop (requestAnimationFrame):
1. Input is read (mouse / keys / gamepad / touch pad) into `inp`.
2. **Lag guard**: a frame longer than 50 ms counts as 1/60 s. The game never jumps ahead after a stall.
3. `Sim.step(R, 1/120, inp)` runs in fixed steps (at most 3 per frame).
4. `Render.draw(R)` draws the arena; `UI.hud(R)` updates the HUD every 0.1 s.

`Sim.step` moves the paddle, balls, projectiles, pickups and enemies, resolves collisions and runs the
**hooks** (below). When all bricks are gone `clearLevel` fires and `Flow.onClear` takes over.

## 3. Run lifecycle (js/flow.js)

`Flow.start` → level → `onClear` → **draft** (pick upgrade cards) → **route** (map: pick the next stop)
→ optional **stop** (merchant / event / recovery / vault) → next level … → `finish` (bank points, record
challenge goals, mastery XP). `IB.Save.snapshot / restore` save a run between levels and mid-level.

Each level is one **path step** (`R.path`): the route options not taken, the stop and what was picked,
and marks (lives lost, relics, curses, upgrades, evolutions). The route screen and the run summary draw it
as the left-to-right map (`mapHTML` in ui.js).

## 4. Arena shapes (IB.World in core.js)

A run is **wide** (16:10, computers and sideways phones) or **tall** (narrower and taller, phones held
upright). The shape is picked when the run starts (Settings → Arena shape; "Automatic" = tall on an
upright phone), saved with the run, and never changes mid-run.

* `IB.World.set(shape)` rewrites `IB.CFG.W/H`, paddle size/position, serve height, brick grid and ball
  speed. **Never cache these values at load time**; read `IB.CFG` when you need them.
* Bosses are laid out in wide coordinates and squeezed sideways for the tall arena (bosses.js `build`).
  New fixed positions for wide-arena designs should use `IB.World.sx(x)`.
* `tests/shape_balance.js` compares clear time and lives lost in both shapes (keep the ratio near 1).
* The page follows the shape through `html.shape-tall` / `html.shape-wide` and the `--ar` CSS variable
  (`G.applyShape` in main.js). The tall phone layout (no scrolling) is the `TALL ARENA` block in index.html.

## 5. Hooks: how content plugs into the game

Every upgrade family, evolution, relic, curse, challenge and timed pickup can define `hooks`:

| Hook | When | Event fields |
|---|---|---|
| `mods(R, r, m)` | stats are rebuilt | `m` = run modifiers (dmg, paddleW, energy, grace …) |
| `levelStart` | a level is built | level info |
| `tick(R, r, dt)` | every physics step | dt in game seconds |
| `preHit` / `hit` / `damage` / `kill` | the damage pipeline | `ev.t` target, `ev.raw`, `ev.ball`, `ev.src` … |
| `paddle` | a ball rebounds off the paddle | `ev.ball`, `ev.perfect` |
| `wall`, `netBounce`, `absorb`, `ballOut`, `ballLost`, `spawnBall`, `projHit` | as named | |
| `pickup` | a pickup is caught | `ev.id`, `ev.good` |
| `bumper`, `portal`, `beat`, `slowdown`, `save`, `dash`, `wave` | the new mechanics fire | `ev.ball`, `ev.bumper` |
| `levelClear`, `lifeLost`, `band`, `ability` | as named | |

`r` is the **effective rank**: upgrade rank + relic resonance. Evolutions, curses and relics get 1 or their
copy count. **Adding a new hook type?** Add its name to `HOOKS` in sim.js and call `S.run(R, 'name', ev)`.
`IB.Bus.emit(...)` is only for presentation (sounds, particles, toasts), never for game rules.

## 6. The interaction systems

| System | Where | What it does |
|---|---|---|
| Synergy | `PAIRS` + `syn` in upgrades.js | Each owned partner gives an upgrade +10% damage (max +50%). Text: `SYNTEXT` in cards.js (only real interactions). |
| Evolutions | `EVO` in upgrades.js | Two upgrades at rank 3 (2 with Evolution Lab) unlock a new effect. New evolutions keep their effect in their own `hooks`. |
| Catch bonuses | `CATCH` in upgrades.js | Owned upgrades react when a good pickup is caught (twice with Workshop "Quick Hands"). |
| Relic resonance | `PAIRS` in relics.js, `rebuildHooks` in sim.js | Each relic gives two upgrades +1 effective rank (`IB.Relics.resoBonus`; more with "Resonance Chamber"). |
| Mastery | `S.masteryLevel`, flow.js finish | Permanent +3% damage per mastery level of an upgrade, earned by playing it. |
| Workshop | meta.js | Permanent nodes; `compute(ranks)` turns them into the run's `R.M` stats. |

## 7. Stop options are data (js/route.js)

Every event, merchant item, recovery and vault option is `{ label, give: [effect], take: [effect], cond?, outcomes?, arm? }`.
Effects are typed (`ranks`, `relic`, `curse`, `lives`, `scrap`, `elite`, `siege`, `drafts` …, see `FX`). Each
type knows its text, its timing (now / next level / after next level / rest of run) and how to apply
itself. `finish(o)` derives `apply()` and `can()` from the effects, so **the screen and the game can never
disagree**. The UI turns each effect into a row (`effRow` in ui.js) with an icon, a timing pill and a
details panel. Choices are made with a button, never by tapping the card.

## 8. Adding content (checklist)

* **Upgrade family**: `fam({...})` in upgrades.js (id, name, cat, tags, syn, text, desc(r), milestones, hooks)
  → icon `I.<id>`, `SHORT`, `SHORT2` and stat lines `S.<id>` in cards.js → optional `CATCH` entry → run tests.
* **Evolution**: an entry in `EVO` with `needs` and `hooks` (preferred) → `SYNTEXT` for the pair.
* **Relic**: an entry in relics.js (cap, icon, text, hooks) → `PAIRS` resonance entry.
* **Workshop node**: `node({...})` or `ks({...})` in meta.js → `NODE` short/value and icon in cards.js →
  default field in `base()`.
* **Event**: an entry in `EVENTS` using effect data. Use `cond` + `arm` for promises paid later, `outcomes` for gambles.
* **Glossary term**: `GLOSS` (+ `ALIAS` for plurals) in cards.js. Terms in any description are auto-linked.
* Text rules: `SHORT` lines ≤ 45 characters; distances in brick widths (`IB.U.bw`), never pixels;
  say when and for how long things happen.

## 9. Tests (run after EVERY change)

```
node tests/suite.js                 # logic: every family/evo/ability/curse/pickup/boss, flow, saves, shapes
python3 build.py && python3 tests/browser.py   # the real page in Chromium: desktop, phone (both shapes), flows
node tests/progression.js 12        # career simulation: levels reached over 12 runs (balance)
node tests/shape_balance.js         # wide vs tall difficulty
```
`ONLY=regex node tests/suite.js` runs a subset; `TRACE=1` prints each test name (to find a hang).

## 10. Pitfalls we have hit before

* The spatial hash (`S.query/near`) is rebuilt during `step`; headless tests that damage bricks without
  stepping must call `S.rebuildHash(R)` first.
* `IB.World.set` is global: creating a run (even the menu demo) changes it. `G.applyShape` keeps the page in sync.
* Clicking a card centre in browser tests can land on nested buttons; tests click headings or buttons.
* Overlays ignore clicks for 0.35 s after opening and need press and release on the same element (anti mis-click).
* Two evolutions once shared an id; the "content ids are unique" test now catches that.

## Evolutions and summons (js/evolutions.js)

* `ev(id, name, parentA, parentB, text, hooks)` defines one; `U.defineEvos(LIST)` registers them all and links the parents.
  In every hook `r` is `U.evoPower(R, e)`: 1 when the parents just qualify, +5% per extra parent rank.
* Older evolutions may also have inline bonuses in their parent's hooks (`if (R.evo.xyz)` in upgrades.js).
* `IB.Ents.add(R, look, {...})` puts a persistent thing in the arena (`R.ents`, at most 90, removed at level start).
  Each `look` needs a drawing of the same name in `LOOK` (render.js). A test checks this.
* Shared pieces: hole, pool, gun, boulder, scythe, nova, meteor, orbiter, beam, blast, zapNear, ghost. Use `ready` / `cnt` /
  `every` for cooldowns and counters.
* `U.pickEvos` offers ready evolutions, least offered first. `U.draft` always adds one as an extra card.
* `b.wreck` (a Set on a ball) = passes through bricks and hits each one once. Hook `rewind` fires when Anchor turns back time.
* Whole-level pickups: `startLevel` removes them and MUST call `IB.Pickups.refresh` + `rebuildHooks`, or their stats leak.

## Actives (js/actives.js)

* `A` lists the 16 actives: `use(R, c)` with `c = { k, K, m, dur, size }` (see the file header). Long effects are `IB.Ents` or `R.act`.
* `RULES` holds the shared hooks (elements ride on active hits, Juggernaut, Puppet Strings, replay…). `rebuildHooks` always adds it.
* The five "Actives" upgrades (Echo Cast, Autocaster, Amplifier, Quick Charge, All In) change every active; `ctxOf`, `costOf`, `cdOf` and `use` read them. `IB.Abilities.extend(R)` adds the active cards (first draft: choose one; after a boss: one offer). `IB.Abilities.free(R, id, k)` casts without paying.
* `MIGRATE` maps actives that were replaced to their successors, so old saves keep what they bought.
* `node tests/active_power.js` compares their damage.

## Optional systems: how to switch off, change or remove them

| System | Rules | Screens and drawing | Switch |
|---|---|---|---|
| Dares, shortcuts | js/dares.js | js/dares_ui.js | `IB.Features.dares` (core.js) |
| Prestige: stars, perks, locked branches | js/prestige.js | js/prestige_ui.js | `IB.Features.prestige` (core.js) |

* **Off for everyone:** set the switch to `false` in core.js. **Off on one save:** cheat menu → Systems.
  With `dares` off the old Pressure tiers return to the menu. With `prestige` off, Workshop prices and runs are as before. Tested ("switches").
* Nothing is lost when a system is off: its data stays in the save (`save.prestige`) and works again when it is switched on.
* Where they touch the rest of the code: `IB.Meta.ext` (cost, closed, rank, post), `R.rules.dare` / `R.rules.prestige` (hooks added in
  `rebuildHooks`), and one-line calls named `IB.Dares.` or `IB.Prestige.` in sim.js and flow.js. UI slots are in `UI.UX`
  (menu, summary, chips, tooltips, cheats, screens).
* **To delete one:** remove its two files from index.html and tests/harness.js, then the lines that `grep -n "IB.Dares\|IB.Prestige\|UX.dare" js/` finds.

## Previews (js/previews.js)
`UI.UX.preview(kind, id)` returns a canvas; the scenes are in `SC.perk`, `SC.active`, `SC.dare`. One loop draws those in view at 30 fps and stops when none are left.

## Keeping scroll
`showFull(kind, fresh)` and `showOverlay(kind, data, same)` re-draw in place through `keepPlace`, which restores every scroll position and the focused button. `fresh` lists containers that show new content and start at the top.

## Actives: mastery and balance
Each active has `mastery: [rank 3, rank 6, rank 10]` texts; the code asks `ma(R, id, n)`. Strength is `1.15 ** rank` (`masteryPow`). Compare them with `node tests/active_power.js [mastery rank] [ids]`:
it prints how much faster a tough wall falls than without an active. Trade-off actives (Blood Price, Redline) should stay among the strongest.

## Screen height on phones
All layouts use `var(--vh, 100dvh)`. `fitScreen` in main.js sets `--vh` to what can really be seen: the browser's smallest reported height minus the part an IntersectionObserver says a host app covers.
Never write `100dvh` directly. The `phone paddle bar` browser tests cover it.

## Rooms (js/rooms.js)
A route card is `{ kind: group, room: id }`. Exploration unlocks open a group; `IB.Rooms.assign` picks the room you have not seen for longest. Level rooms set `R.room` until that level is cleared (`build`, `hooks`, `picks`, `x` = points multiplier); stop rooms return options in the effect vocabulary of route.js.

## Bots (IB.Enemies in levels.js)
Tinkers fly to a brick and weld (interrupted by a direct hit), each brick can be repaired 3 times only, and when few bricks are left `R.rage` starts: bots attack instead of helping. `stun`, `hack`, `e.hook` are the states the "Bot hunting" upgrades use; hooks: `repair`, `hackEnd`, `empPulse`, `rigged`, `harpoon`.
`node tests/bot_balance.js` measures time spent on the last 3 bricks and lives lost.

## Screens
`G.showCurrent()` (main.js) is the only place that decides which screen belongs on top. Back, Resume, Escape and the Build button all use it.

## No flashing
Effects must never light up a large part of the arena. `python3 tests/flash_check.py` plays every evolution and active and prints the share of the screen that changed brightness suddenly (keep it under .3).

## News (js/news.js, js/news_ui.js)
Anything that happens between levels is an entry in `R.news`, never a toast. `IB.News.during(R, entry, fn)` runs `fn` and lists every change it made (ranks, relics, lives, scrap, points, curses, evolutions that became ready), so a reward cannot be described wrongly. `lost` = what the player did not get, `roll` = a random result with its odds, `minor: true` = only a small line on the next screen. `main.js` `enterPhase()` shows the news before anything else; `G.newsDone()` moves on. Toasts are only for things in the middle of a level.

## Deals and evolutions
`ranksAfter(R, effects)` in ui.js applies ALL effects of an option at once; `unlocks()` and `bundle()` judge evolutions with that result. Never check an evolution one upgrade at a time. New screens that offer several upgrades should use `X.h.prizeList(R, effects, key)`.

## Links between actives and upgrades (js/links.js)
Each active has exactly 4 partner upgrades. Every partner rank is +6% strength, and each pair has one concrete effect (`hit`, `kill`, `feed`, `cast`, `pre`, `own`, or the active's own `twist`). `R.lk` holds the live ones (rebuilt in `rebuildHooks`, so call it after changing `R.abilities`). An upgrade should link to at most 4 actives: the point is that different builds want different actives.

## Bosses (js/bosses.js, js/bosses_art.js)
`TIERS`: 4 tiers × 3 bosses. `IB.Bosses.at(R, level)` says which one comes (never-met ones first; stored in `R.bosses` and the run snapshot). `TOUGH` evens out how long they take: tune it with `node tests/boss_balance.js 10`. A part with `shape` is drawn by bosses_art.js. Indestructible parts need `indestructible`, `noNumber` and an `onHit` that refills them.

## Stuns
Always use `S.stunPaddle(R, sec, shot)`. Hits in one chain add 60% of the one before (limit 2.5×). Protection is summed (`M.stunRes`, `mod.stunRes`, cap 80%). Hooks: `stunned` (set `ev.skip` to cancel), `stunEnd`.

## Prices and points
`Meta.LATE` bends prices above a threshold: one-time unlocks climb much more steeply than endless ranks. `save.paid` is what a prestige gives back. `node tests/economy.js 8 greedy` plays careers that always take treasure and shows how much of the Workshop is owned after each run (target: about a quarter after a level-35 run; 1M points spent on nothing but unlocks buys about 70% of them).

## Two fingers
Phones only turn the first finger into clicks. Actives fire on `pointerdown`; taps of any other finger are turned into clicks by `tapTwo` in `UI.init`; a second finger on the arena launches. Test: `two_fingers` in tests/browser.py.

# Infinite Breaker — source

`index.html` + `js/*.js` is the modular source. `python3 build.py` bundles it into `dist/index.html` (one self-contained page — that is what the artifact runs).

**Start here:** `docs/ARCHITECTURE.md` explains how a frame runs, the hook system, arena shapes, the
interaction systems, how to add content and which tests to run. `docs/CATALOG.md` lists every upgrade,
evolution, relic, pickup, ability, curse, Workshop node and event (regenerate it with `node tools/catalog.js`).

## Modules (load order)
| File | What it owns |
|---|---|
| `core.js` | Config (`IB.CFG`), utilities, big-number formatting, speed curve (`IB.Speed`), presentation event bus |
| `theme.js` | Five palettes (`IB.Theme`): CSS variables for the interface + canvas colours for the arena |
| `meta.js` | Permanent Workshop nodes: branches, scaling/capped/unlock/cross kinds, costs, `compute(ranks)` → run stats |
| `sim.js` | Run state, speed system, physics, broadphase, **damage pipeline**, hooks, lives/clear/run end. No DOM. |
| `status.js` | Heat, chill, poison, corrosion, fracture, mark, charges, reservoir; reactions |
| `upgrades.js` | Run-upgrade families, drafting |
| `evolutions.js` | All evolutions and `IB.Ents`, the engine for summoned things (black holes, blades, clouds, guns) |
| `levels.js` | Brick types, enemies, procedural level archetypes (with compatibility rules) |
| `bosses.js` | Boss machines, mutations |
| `abilities.js` | Active abilities (+ mastery), curses, temporary pickups |
| `actives.js` | The 17 actives (Q/E/R) |
| `dares.js`, `dares_ui.js` | Dares and shortcuts (optional system) |
| `prestige.js`, `prestige_ui.js` | Prestige: stars and perks (optional system) |
| `news.js`, `news_ui.js` | What happened between levels: rewards, losses, random results |
| `links.js` | How each active works together with its four partner upgrades |
| `bosses_art.js` | Drawings of boss parts and their scenery |
| `rooms.js` | Every named room on the map, grouped by Workshop unlock |
| `previews.js` | The looping pictures on perks, actives and dares |
| `relics.js` | Relics: rare whole-run pickups that stack (with caps); registered as `r_<id>` pickups |
| `cheats.js` | Passphrase-locked developer menu (only a SHA-256 hash is stored; change it with `tools/set_cheat_pass.py`) |
| `challenges.js` | Challenge runs: rule sets with the same hooks as upgrades, goal tiers (levels 8/16/28) and permanent rewards |
| `route.js` | Route stops: the give/take **effects vocabulary** (`FX`), merchant, recovery, vault, events |
| `flow.js` | Run flow (level → draft → route → stop), payouts, versioned saves, run snapshots |
| `cards.js` | Presentation data: an icon (SVG path data, also drawn on canvas), a one-line summary and `stats(rank)` lines for every upgrade, node, ability and pickup |
| `render.js`, `audio.js`, `ui.js`, `main.js` | Presentation only (`ui.js` has the build view, Workshop board, tutorial tips and How to play) |

## Adding content
- **Run upgrade**: add a `fam({ id, name, cat, tags, syn, text, desc(r), milestones, needs?, hooks })` in `upgrades.js`. Hooks: `preHit, hit, damage, kill, paddle, wall, tick, levelStart, levelClear, ballLost, absorb, absorbed, netBounce, spawnBall, ability, mods, band, lifeLost, projHit, ballOut`. Then add its icon, `SHORT` line (≤45 chars) and `S` stat lines in `cards.js` — the test suite fails if any are missing. Synergies listed in `syn` are made symmetric automatically; extra pairs go in `PAIRS`. — signature `(R, rank, ev)`.
- **Evolution**: add to `EVO` with `needs: [a, b]`; check `R.evo.<id>` inside family hooks or give it its own `hooks`.
- **Brick type / enemy / boss / curse / pickup / event / ability / Workshop node**: add an entry to the matching registry; the UI, codex and tests pick it up automatically. Pickups and abilities need a `p_<id>` / `a_<id>` icon; Workshop nodes need a line in `cards.js` `NODE` (summary, value at rank r, cap rank).
- **Tutorial tip**: add to `TIPS` in `ui.js` and call `G.tip(id)` from the triggering event in `main.js`; each tip shows once.

## Rules that keep the game balanced (please keep them)
- All damage goes through `IB.Sim.damage(R, target, raw, opts)`. `raw` is in base power units; the pipeline applies global multipliers exactly once.
- Health and damage are stored relative to each level's scale (`R.scaleLog`) so numbers never overflow.
- Anything triggered by another effect must pass **≤ 100% of its trigger** onward (`depth + 1`); transferred damage uses `final: true`. Kill-triggered propagation stops at depth 3 (+Chain Budget).
- In-run point bonuses add into `m.pointBonus`; only Workshop nodes multiply points.

## Tests (run before every publish)
```
node tests/suite.js          # 99 logic tests: speed rules, pipeline, every family/evolution/ability/curse/pickup/boss, saves, extremes
python3 build.py && python3 tests/browser.py   # 106 browser checks incl. sandboxed frames and touch
node tests/progression.js 14 .7 5400   # career simulation (balance)
```

## Progression notes
- Workshop prices are scaled by `COST` in `meta.js` (0.6). Reaching each new multiple of 5 levels for the first time pays a one-off record bonus (`Flow.finish`).
- `tests/progression.js 12 .75 1500` simulates a career (25-minute runs, cheapest-first buyer). Current tuning: 10, 14, 14, 18, 24, 29, 37, 60, 81, 112, 126, 153.
- `tests/career_dump.js 9` prints, per run, the top damage sources, biggest upgrades, evolutions, relics and keystones — use it to find what drives runaway power.
- Levers in `core.js` `CFG.scale`: `hpQuad` (late-game wall), `rewardBase` / `rewardGrowth` / `rewardQuad` (points per brick). Relics have per-relic stack caps; Momentum Core is capped at +200%.

## Publishing
See **DEPLOY.md** for GitHub Pages (serve the repository root; `.nojekyll` and `.github/workflows/tests.yml` are included).

## Clarity rules
- Every family needs a `SHORT` line (≤45 chars) and `S` stats in `cards.js`; glossary terms in any description are linked automatically (`Cards.gloss`). Add new terms to `GLOSS`.
- Synergy: each owned partner gives a family +10% damage (max +50%, `sim.rebuildHooks` → `R.synCount`). Pair-specific notes live in `SYNTEXT`; only describe interactions that really exist in code.

Design principles (creativity first): `docs/DESIGN.md`.

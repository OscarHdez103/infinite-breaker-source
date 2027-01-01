# Infinite Breaker — design principles

These come before balance, code style or speed of delivery. Check every new idea against them.

## 1. Creativity, quality and variety are the core of the game
* **Every addition must create a new moment.** The test: can a player describe what happened without a number?
  "A sniper shot every weak point" passes. "+20% critical damage" does not.
* **Never pad.** Ten ideas that play differently beat a hundred that differ by a value. If two items feel alike,
  change one of them or cut it.
* **Something must be visible.** A powerful effect that cannot be seen on the board does not count as powerful.
* **Variety between runs is a feature.** Offers remember what was shown (evolutions, research) and avoid repeats.
* When the engine cannot do an idea, extend the engine (hooks, `IB.Ents`) before watering the idea down.

## 2. What this game must always be
1. **Fast and exciting progress.** New tactics, combos, evolutions and a much stronger player, soon. Runs are long, so few runs
   must be enough to feel a jump. Never make a run longer without making it more interesting.
2. **Interconnected.** New content must touch existing systems (partners, synergies, elements, perks, dares), not stand alone.
3. **Incremental and roguelite.** Numbers explode over time, and every run is still different.
4. **Variety.**
5. **Risk and reward.** The player chooses the risk, sees the reward first, and picks a playstyle by doing so.
6. **Difficulty is never "the same bricks with bigger numbers".** Harder means a different rule, and it should make the level
   shorter or stranger, not longer. The boring, slow way must never be the best way.

Inspiration: The Binding of Isaac (stacking items, actives, endless combinations), scrap-collecting incrementals and Find the Needle
(a plain base that becomes exciting as you grow), Breakout (the base everything builds on).

**Actives** are the centre of a build: visible, aimed or timed by the player, with 4 partner upgrades and one twist each.
**Dares** always lower brick health and show the prize first (`node tests/dare_balance.js`: a dare should be quicker than a calm level).
**Perks** must be noticeable within the first level of a run. Risky ones say so.

## 3. Evolutions (js/evolutions.js)
1. A new mechanic: something neither parent does. Never "2 becomes 3", never a plain multiplier.
2. It grows out of both parents. The name and picture should make the pairing feel obvious afterwards.
3. Very strong: getting one changes how the level looks and how you play it.
4. Parents keep working, and extra parent ranks keep improving it (+5% each).
5. Every upgrade has at least 2 evolutions and the average stays at 3 or more (tested). A new upgrade ships with its evolutions.
6. A ready evolution is always offered. Both parents are always shown, with their ranks.
7. Bounded: cooldowns, caps and `IB.Ents` limits, so that all of them together still run smoothly.

`node tests/evo_power.js` measures how much each one adds. Around ×1.5 to ×8 is healthy; utility evolutions
(extra lives, time, scrap) can sit at ×1 because their value is not damage.

## 4. Clarity
* Short, concrete sentences. Say what happens, when, and for how long. Use brick widths, not pixels.
* Everything that has a name can be hovered or tapped for an explanation.
* A choice shows what you get, what you pay, how long it lasts, and what it does to your build (synergies and
  evolutions gained or lost) before you commit.

## 5. Fairness and safety
* Risk is always shown before the choice. "This level" really means this level.
* The desktop layout is settled: improve it, do not rearrange it. Phones get their own layout.
* No release without `node tests/suite.js`, `python3 build.py` and `python3 tests/browser.py` all passing.

## Clarity rules (from player feedback, 30 Dec)
* **Few systems, few words.** Before adding a currency, a meter or a new card type, try to make it a normal upgrade. (Gears, Nerve, Ingots and Hallmarks were all cut or folded away for this reason.)
* **Show, then tell.** Perks, actives and dares have a looping picture (js/previews.js) plus one short line. Perk text: 62 characters at most (tested).
* **Never force a special thing.** A normal level is always on the map. Dares come about every third level; shortcuts are a card you can ignore.
* **Never take a reward away silently.** A shortcut keeps the skipped levels' points and upgrade picks.
* **Nothing jumps.** A click never moves the player's scroll position (`keepPlace` in ui.js, tested in the browser suite).
* **No stalemates.** Anything that heals must run out. If a player is too weak they should lose a life to an attack, not to boredom.
* **No flashes.** Effects show shapes and movement, never a lit-up screen.
* **Ranks first.** Upgrade cards and Workshop tiles show the rank as the biggest number on them.
* **Between levels, show it on a screen.** Rewards, losses, returns and random results get a picture, a before ➜ after and a Continue button. No fading text.
* **Judge deals as a whole.** Two upgrades in one deal are one decision: show what they do together.
* **Links are choices.** Actives and upgrades boost each other, but each active only with its own four.
* **A boss needs one rule you can explain in a sentence** (the `hint`), something to do in the first ten seconds, and a moment where it is weak.

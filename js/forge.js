/* REFORGING — optional prestige module. Turn off with IB.Features.reforge = false (core.js): molds, hallmarks and melted branches
   simply stop applying and the Workshop works as before. Nothing else depends on this file.
     · Reach a depth goal (15, 20, 26, 33 …, counted since your last reforge) to melt the whole Workshop down.
     · You get EVERY point back, plus 1 Ingot (2 if you went 10 levels past the goal). Ingots are never lost.
     · At each reforge ALL your Ingots are poured again into Molds (cost 1–5). More Ingots = new combinations, so builds keep changing.
     · Melt a branch you rely on: closed until the next reforge, +1 Ingot for this one. (Only your 5 most-used branches, up to 3.)
     · Hallmarks: the first time you finish a cycle with a Mold it leaves +10% damage and +10% points forever. Trying new Molds pays off.
   save.forge = { times, ingots, molds, melted, marks: {moldId: 1}, since, last: [upgrade ids of the last run] }
   Hooks into the game: IB.Meta.ext (cost, closed, post), R.rules.forge (run hooks), start(R). Screens and animation: forge_ui.js. */
IB.Forge = (() => {
  const S = IB.Sim, M = IB.Meta, C = IB.CFG, on = () => IB.Features.reforge !== false;
  const cx = t => t.x + t.w / 2, cy = t => t.y + t.h / 2;
  const cheap = (br, k) => n => n.branch === br ? k : 1;
  const L = [
    // 1 Ingot
    { id: 'steelworks', name: 'Steelworks', cost: 1, icon: 'hammer', text: 'The first hit on every undamaged brick deals triple damage.', shop: 'Impact Engineering costs a third.', price: cheap('impact', 1 / 3),
      hooks: { preHit(R, r, ev) { if (ev.t.hp >= ev.t.maxHp) ev.raw *= 3; } } },
    { id: 'clockwork', name: 'Clockwork', cost: 1, icon: 'hourglass', text: 'Game speed is power: +60% damage for every extra ×1.0 of game speed.', shop: 'Time & Momentum costs a third.', price: cheap('time', 1 / 3),
      hooks: { mods(R, r, m) { m.dmg *= 1 + .6 * Math.min(6, Math.max(0, R.time.mult - 1)); } } },
    { id: 'ironclad', name: 'Ironclad', cost: 1, icon: 'shield', text: 'Every level starts with 3 extra safety nets.', shop: 'Defensive Infrastructure costs a third.', price: cheap('defense', 1 / 3),
      hooks: { mods(R, r, m) { m.netMax += 3; } } },
    { id: 'arcade', name: 'Arcade', cost: 1, icon: 'bumpers', text: 'Every level has 3 more pinball bumpers, and each bump makes the ball hit 50% harder.', shop: 'Exploration costs half.', price: cheap('exploration', .5),
      meta(X) { X.bumpers += 3; X.bumpPow += .5; } },
    { id: 'rainmaker', name: 'Rainmaker', cost: 1, icon: 'clover', text: 'Twice as many good pickups AND hazards fall. Good ones fly to your paddle.', shop: 'Scavenging costs a third.', price: cheap('pickups', 1 / 3),
      meta(X) { X.pickupMagnet += 4; }, hooks: { mods(R, r, m) { m.pickupGood *= 2; m.pickupBad *= 2; } } },
    { id: 'gearbox', name: 'Gearbox', cost: 1, icon: 'cog', text: 'Every run starts with 3 random Gears.', shop: 'Energy & Abilities costs a third.', price: cheap('energy', 1 / 3),
      start(R) { for (let i = 0; i < 3; i++) IB.Gears.add(R, IB.Gears.offer(R, 1)[0]); } },
    { id: 'library', name: 'Library', cost: 1, icon: 'cards', text: 'You see 2 more cards at every upgrade pick.', shop: 'Research costs half.', price: cheap('research', .5),
      meta(X) { X.choices += 2; } },
    // 2 Ingots
    { id: 'beekeeper', name: 'Beekeeper', cost: 2, icon: 'swarm', text: 'Every 6 bricks you break hatch a bee. Bees sting bricks until the level ends (up to 12).',
      hooks: { kill(R) { const c = R.counters; if ((c.bee = (c.bee || 0) + 1) < 6) return; c.bee = 0; IB.Ents.add(R, 'bee', { src: 'beekeeper', x: R.paddle.x, y: C.paddle.y - 30, r: 9, life: 1e9, cap: 12, every: .45, move(R, e, dt) { if (!e.t || !e.t.alive || e.t.indestructible) { const T = R.bricks.filter(t => t.alive && !t.indestructible); e.t = T[Math.floor(R.rng() * T.length)]; } if (!e.t) return; const dx = cx(e.t) + Math.sin(e.age * 5) * 22 - e.x, dy = cy(e.t) + e.t.h / 2 + 8 - e.y, d = Math.hypot(dx, dy) || 1; e.near = d < 34; const v = Math.min(330 * dt, d); e.x += dx / d * v; e.y += dy / d * v; }, pulse(R, e) { if (e.near && e.t && e.t.alive) S.damage(R, e.t, .5, { type: 'ally', src: 'beekeeper', depth: 1, proc: .3 }); } }); } } },
    { id: 'glass', name: 'Glass Heart', cost: 2, icon: 'a_pact', risk: true, text: 'You start with 1 life. Every life you give up is worth +60% damage for the whole run.',
      start(R) { R.glass = R.lives - 1; R.lives = 1; }, hooks: { mods(R, r, m) { m.dmg *= 1 + .6 * (R.glass || 0); } } },
    { id: 'arsenal', name: 'Arsenal', cost: 2, icon: 'power', text: 'One more active slot, and actives cost 40% less energy.', shop: 'Active Abilities cost half.', price: cheap('abilities', .5),
      meta(X) { X.slots = Math.min(3, X.slots + 1); X.abilityCost = .6; } },
    { id: 'reliquary', name: 'Reliquary', cost: 2, icon: 'relic', text: 'Every run starts with 3 relics. Bosses drop 2 more.', meta(X) { X.relicCache += 3; X.bossRelics += 2; } },
    { id: 'splitatom', name: 'Split Atom', cost: 2, icon: 'splitter', text: 'The first time each ball touches your paddle in a level, it splits into three.', shop: 'Ball Manufacturing costs half.', price: cheap('manufacturing', .5),
      hooks: { paddle(R, r, ev) { const b = ev.ball; if (b.split3 || b.ghost) return; b.split3 = true; for (const d of [-.5, .5]) { const g = S.spawnBall(R, b.x, b.y, { power: b.power * .8 }); if (g) { g.split3 = true; const sp = Math.hypot(b.vx, b.vy); g.vx = Math.sin(d) * sp; g.vy = -Math.cos(d) * sp; } } } } },
    { id: 'alchemist', name: 'Alchemist', cost: 2, icon: 'flask', text: 'A third of your ball hits also carry a random element, even ones you do not own.', shop: 'Elemental Research costs a third.', price: cheap('elements', 1 / 3),
      hooks: { hit(R, r, ev) { if (ev.t.alive && R.rng() < .34) IB.U.pick(IB.Abilities.ELEMS, R.rng).full(R, ev.t, 2); } } },
    { id: 'gunyard', name: 'Gun Yard', cost: 2, icon: 'turret', text: 'Two heavy guns stand on the side walls and never stop firing.', shop: 'Automation costs a third.', price: cheap('automation', 1 / 3),
      hooks: { levelStart(R) { for (const x of [26, C.W - 26]) IB.Evolutions.kit.gun(R, 'gun', 'gunyard', x, C.paddle.y - 150, 1e9, .55, .8, { col: '#c9a56a' }); } } },
    { id: 'phoenix', name: 'Phoenix', cost: 2, icon: 'reconstruct', text: 'Once per run, losing your last life brings you back with 3 lives and +100% damage for the rest of the run.',
      hooks: { lifeLost(R) { if (R.lives > 0 || R.phoenix) return; R.phoenix = true; R.lives = 3; IB.Bus.emit('wave', {}); IB.Bus.emit('eventResult', { text: 'Phoenix: 3 lives back, +100% damage for the rest of the run!' }); }, mods(R, r, m) { if (R.phoenix) m.dmg *= 2; } } },
    { id: 'express', name: 'Express Lift', cost: 2, icon: 'flag', text: 'Runs start at 40% of your deepest level, with 1 free upgrade pick for every 2 levels skipped.', express: .4 },
    { id: 'daredevil', name: 'Daredevil', cost: 2, icon: 'horns', text: 'Every Dare pays a second prize, and losing a life costs no Nerve.', needs: () => IB.Features.dares !== false,
      meta(X) { X.doublePrize = true; } },
    // 3 Ingots
    { id: 'powderhouse', name: 'Powder House', cost: 3, icon: 'charges', text: 'Every brick you break explodes.', shop: 'Demolition costs half.', price: cheap('demolition', .5),
      hooks: { kill(R, r, ev) { if (ev.deep || ev.depth > 1 || ev.t.enemy) return; const t = ev.t; S.later(R, .06, () => S.areaDamage(R, cx(t), cy(t), 105, .8, { type: 'explosion', src: 'powderhouse', depth: ev.depth + 1, proc: .2, exclude: t, max: 9 })); } } },
    { id: 'titan', name: 'Titan', cost: 3, icon: 'mass', risk: true, text: 'One giant ball: twice the size, 3× damage. Extra balls melt into it for +15% power each until the level ends.', closes: ['manufacturing'],
      hooks: { spawnBall(R, r, b) { if (b.main || b.ghost) return; b.alive = false; b.fusedAway = true; const m = R.balls.find(x => x.main); if (m) m.power = Math.min(12, m.power + .15); }, levelStart(R) { R.titan = 0; },
        tick(R) { for (const b of R.balls) { if (b.main && !b.titan) { b.titan = true; b.r = Math.min(C.ball.maxR || 60, b.r * 2); b.baseR *= 2; b.power *= 3; } } } } },
    { id: 'assembly', name: 'Assembly Line', cost: 3, icon: 'forge', text: 'After every level, a random upgrade you own gains a rank.',
      hooks: { levelClear(R) { const ids = Object.keys(R.upg).filter(id => R.upg[id] < IB.Upgrades.byId[id].max); if (ids.length) { const id = IB.U.pick(ids, R.rng); S.addUpgrade(R, id, 1, true); IB.Bus.emit('eventResult', { text: `Assembly Line: ${IB.Upgrades.byId[id].name} +1 rank.` }); } } } },
    { id: 'bloodline', name: 'Bloodline', cost: 3, icon: 'memory', text: 'Every run starts with the 3 best upgrades of your last run, at rank 2.',
      start(R) { for (const id of (R.save.forge.last || []).slice(0, 3)) if (IB.Upgrades.byId[id] && !R.upg[id]) S.addUpgrade(R, id, 2, true); } },
    // 4–5 Ingots
    { id: 'evolver', name: 'Living Metal', cost: 4, icon: 'evo', text: 'Every run starts with a random evolution already built. All evolutions need rank 2 instead of 3.',
      meta(X) { X.evoRank = Math.min(X.evoRank, 2); }, start(R) { const e = IB.U.pick(IB.Upgrades.evos, R.rng); for (const k of e.needs) S.addUpgrade(R, k, Math.max(0, 2 - (R.upg[k] || 0)), true); IB.Upgrades.take(R, { kind: 'evo', id: e.id }); } },
    { id: 'overgrowth', name: 'Overgrowth', cost: 4, icon: 'clover', risk: true, text: 'Every upgrade card gives double ranks, but you see 1 card fewer.', meta(X) { X.choices = Math.max(2, X.choices - 1); X.rankMul = 2; } },
    { id: 'echoes', name: 'Hall of Echoes', cost: 4, icon: 'recursion', text: 'Every ball hit lands a second time a moment later, at 60% strength.',
      hooks: { hit(R, r, ev) { const t = ev.t, raw = ev.raw; if (!t.alive) return; S.later(R, .16, () => { if (!t.alive) return; IB.Bus.emit('beat', { x: cx(t), y: cy(t) }); S.damage(R, t, raw * .6, { type: 'impact', src: 'echoes', depth: 1, proc: .5, canCrit: true }); }); } } },
    { id: 'masterwork', name: 'Masterwork', cost: 5, icon: 'crown', text: 'Every endless (∞) Workshop upgrade counts as having 25% more ranks.', rank: (n, r) => n.max === Infinity && n.kind === 'scale' && n.branch !== 'exploration' ? Math.floor(r * 1.25) : r },
  ];
  const byId = {}; for (const m of L) byId[m.id] = m;
  const MELTABLE = ['impact', 'manufacturing', 'paddle', 'demolition', 'elements', 'automation', 'defense', 'time', 'energy', 'economy', 'research', 'pickups', 'keystones'];
  const MARK = .1, MAX_MELT = 3;

  let save = null;   // the save whose molds are active right now
  const fresh = s => ({ times: 0, ingots: 0, molds: [], melted: [], marks: {}, since: (s.stats && s.stats.bestLevel) || 0, last: [] });
  /** Make this save's molds the active ones. Called whenever a save is loaded, a run starts, or after a reforge. */
  function bind(s) { if (!s) return; if (!s.forge || typeof s.forge !== 'object') s.forge = {}; const f = s.forge, d = fresh(s); for (const k in d) if (f[k] == null) f[k] = d[k];   // same object is kept, so callers never hold a stale copy
    f.molds = (f.molds || []).filter(id => byId[id]); f.melted = (f.melted || []).filter(b => MELTABLE.includes(b)); save = s; return f; }
  const active = () => on() && save && save.forge ? save.forge.molds.map(id => byId[id]) : [];
  const has = id => active().some(m => m.id === id);
  const closed = () => on() && save && save.forge ? save.forge.melted.concat(active().flatMap(m => m.closes || [])) : [];
  Object.assign(M.ext, {
    cost: n => active().reduce((k, m) => m.price ? k * m.price(n) : k, 1),
    closed: n => closed().includes(n.branch),
    rank: (n, r) => active().reduce((k, m) => m.rank ? m.rank(n, k) : k, r),
    post(X) { if (!on() || !save || !save.forge) return; const k = 1 + MARK * Object.keys(save.forge.marks).length; X.dmg *= k; X.dmgLog += Math.log(k); X.points *= k; for (const m of active()) if (m.meta) m.meta(X); },
  });
  const wire = R => { (R.rules ||= {}).forge = active(); };
  /** Run start effects (after the Workshop's own). */
  function start(R) { wire(R); S.rebuildHooks(R); for (const m of active()) if (m.start) m.start(R); S.rebuildHooks(R); }
  const express = () => active().reduce((a, m) => Math.max(a, m.express || 0), 0);

  /* ── reforging ── */
  const goal = f => 15 + 5 * f.times + f.times * (f.times - 1) / 2;
  const gain = f => f.since >= goal(f) + 10 ? 2 : 1;
  const ready = s => on() && (s.forge || bind(s)).since >= goal(s.forge);
  function spentBy(s) { bind(s); const out = {}; let all = 0; for (const n of M.nodes) { const r = Math.min(s.ranks[n.id] || 0, 5000); let c = 0; for (let i = 0; i < r; i++) c += M.cost(n, i); if (!Number.isFinite(c)) c = Number.MAX_VALUE / 1e10; if (c) out[n.branch] = (out[n.branch] || 0) + c; all += c; } return { by: out, all }; }
  /** The 5 branches you invested most in: the only ones hot enough to melt. */
  const meltable = s => { const { by } = spentBy(s); return MELTABLE.filter(b => by[b] > 0).sort((a, b) => by[b] - by[a]).slice(0, 5); };
  const budget = (s, melted) => s.forge.ingots + gain(s.forge) + melted.length;
  const total = ids => ids.reduce((a, id) => a + byId[id].cost, 0);
  function valid(s, plan) { const mb = meltable(s); return plan.melted.length <= MAX_MELT && plan.melted.every(b => mb.includes(b)) && new Set(plan.molds).size === plan.molds.length && plan.molds.every(id => byId[id] && (!byId[id].needs || byId[id].needs())) && total(plan.molds) <= budget(s, plan.melted); }
  /** plan = { molds: [ids], melted: [branches] }. Returns what happened, or null when it is not allowed. */
  function reforge(s, plan) {
    bind(s); if (!ready(s) || !valid(s, plan) || s.run) return null;
    const f = s.forge, back = Math.floor(spentBy(s).all), newMarks = f.molds.filter(id => !f.marks[id]); for (const id of newMarks) f.marks[id] = 1;
    s.points = Math.min(1e300, s.points + back); s.ranks = {}; s.loadout = [];
    f.ingots += gain(f); f.times++; f.molds = plan.molds.slice(); f.melted = plan.melted.slice(); f.since = 0; bind(s);
    return { back, newMarks, times: f.times, ingots: f.ingots };
  }
  /** Called when a run is banked. */
  function runEnded(s, R) { bind(s); const f = s.forge; if (!on()) return; const was = ready(s); if (!R.challenge) f.since = Math.max(f.since, R.level); f.last = Object.entries(R.upg).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]); if (!was && ready(s)) R.forgeReady = true; }
  return { list: L, byId, on, bind, active, has, closed, wire, start, express, goal, gain, ready, spentBy, meltable, budget, total, valid, reforge, runEnded, MARK, MAX_MELT, fresh };
})();

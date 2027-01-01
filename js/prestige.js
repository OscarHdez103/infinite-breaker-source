/* PRESTIGE — optional module. Turn off with IB.Features.prestige = false (core.js): perks, bonuses and locked branches simply stop
   applying and the Workshop works as before.
     · Reach the goal level (15, 20, 26, 33 …, counted since your last prestige) to prestige.
     · The Workshop resets, EVERY point comes back, and you earn 1 star (2 if you went 10 levels past the goal). Stars are never lost.
     · You then spend ALL your stars again on perks (cost 1–15). More stars = new combinations.
     · Need more stars? Lock up to 3 of your 5 most-used branches until the next prestige: +1 star each, this time.
     · Every perk you try leaves +10% damage and points forever.
   save.prestige = { times, stars, perks, locked, used: {perkId: 1}, since, last: [upgrade ids of the last run] }
   Hooks into the game: IB.Meta.ext (cost, closed, post), R.rules.prestige (run hooks), start(R). Screens: prestige_ui.js. */
IB.Prestige = (() => {
  const S = IB.Sim, M = IB.Meta, C = IB.CFG, on = () => IB.Features.prestige !== false;
  const cx = t => t.x + t.w / 2, cy = t => t.y + t.h / 2;
  /* text: at most ~60 characters. The animated picture (prestige_ui.js SCENES) does the explaining.
     sale: [branch, share of the normal price]. */
  const L = [
    { id: 'steelworks', name: 'First Strike', cost: 1, icon: 'hammer', text: 'First hit on a brick: ×3 damage', sale: ['impact', 1 / 3],
      hooks: { preHit(R, r, ev) { if (ev.t.hp >= ev.t.maxHp) ev.raw *= 3; } } },
    { id: 'clockwork', name: 'Speed Demon', cost: 1, icon: 'hourglass', text: 'The faster the game runs, the harder you hit', sale: ['time', 1 / 3],
      hooks: { mods(R, r, m) { m.dmg *= 1 + .6 * Math.min(6, Math.max(0, R.time.mult - 1)); } } },
    { id: 'ironclad', name: 'Safety First', cost: 1, icon: 'shield', text: '+3 safety nets in every level', sale: ['defense', 1 / 3],
      hooks: { mods(R, r, m) { m.netMax += 3; } } },
    { id: 'arcade', name: 'Pinball', cost: 1, icon: 'bumpers', text: '+3 bumpers. Each bump: next hit +50%', sale: ['exploration', .5],
      meta(X) { X.bumpers += 3; X.bumpPow += .5; } },
    { id: 'rainmaker', name: 'Rainmaker', cost: 1, icon: 'clover', text: 'Twice the pickups, good and bad', sale: ['pickups', 1 / 3],
      hooks: { mods(R, r, m) { m.pickupGood *= 2; m.pickupBad *= 2; } } },
    { id: 'library', name: 'More Choice', cost: 1, icon: 'cards', text: '+2 cards at every upgrade pick', sale: ['research', .5],
      meta(X) { X.choices += 2; } },
    { id: 'beekeeper', name: 'Beekeeper', cost: 2, icon: 'swarm', text: 'Every 6 broken bricks hatch a bee that stings the wall',
      hooks: { kill(R) { const c = R.counters; if ((c.bee = (c.bee || 0) + 1) < 6) return; c.bee = 0; IB.Ents.add(R, 'bee', { src: 'beekeeper', x: R.paddle.x, y: C.paddle.y - 30, r: 9, life: 1e9, cap: 12, every: .45, move(R, e, dt) { if (!e.t || !e.t.alive || e.t.indestructible) { const T = R.bricks.filter(t => t.alive && !t.indestructible); e.t = T[Math.floor(R.rng() * T.length)]; } if (!e.t) return; const dx = cx(e.t) + Math.sin(e.age * 5) * 22 - e.x, dy = cy(e.t) + e.t.h / 2 + 8 - e.y, d = Math.hypot(dx, dy) || 1; e.near = d < 34; const v = Math.min(330 * dt, d); e.x += dx / d * v; e.y += dy / d * v; }, pulse(R, e) { if (e.near && e.t && e.t.alive) S.damage(R, e.t, .5, { type: 'ally', src: 'beekeeper', depth: 1, proc: .3 }); } }); } } },
    { id: 'glass', name: 'Glass Heart', cost: 2, icon: 'a_pact', risk: true, text: 'Only 1 life. +60% damage per life you give up',
      start(R) { R.glass = R.lives - 1; R.lives = 1; }, hooks: { mods(R, r, m) { m.dmg *= 1 + .6 * (R.glass || 0); } } },
    { id: 'arsenal', name: 'Two Actives', cost: 2, icon: 'power', text: '+1 active slot, and actives cost 40% less energy', sale: ['abilities', .5],
      meta(X) { X.slots = Math.min(3, X.slots + 1); X.abilityCost = .6; } },
    { id: 'reliquary', name: 'Relic Hunter', cost: 2, icon: 'relic', text: 'Start every run with 3 relics', meta(X) { X.relicCache += 3; } },
    { id: 'splitatom', name: 'Triple Ball', cost: 2, icon: 'splitter', text: 'Balls split in 3 on their first paddle touch', sale: ['manufacturing', .5],
      hooks: { paddle(R, r, ev) { const b = ev.ball; if (b.split3 || b.ghost) return; b.split3 = true; for (const d of [-.5, .5]) { const g = S.spawnBall(R, b.x, b.y, { power: b.power * .8 }); if (g) { g.split3 = true; const sp = Math.hypot(b.vx, b.vy); g.vx = Math.sin(d) * sp; g.vy = -Math.cos(d) * sp; } } } } },
    { id: 'alchemist', name: 'Alchemist', cost: 2, icon: 'flask', text: '1 in 3 hits adds fire, ice, poison, acid or shock', sale: ['elements', 1 / 3],
      hooks: { hit(R, r, ev) { if (ev.t.alive && R.rng() < .34) IB.U.pick(IB.Abilities.ELEMS, R.rng).full(R, ev.t, 2); } } },
    { id: 'gunyard', name: 'Wall Guns', cost: 2, icon: 'turret', text: 'Two guns on the walls never stop firing', sale: ['automation', 1 / 3],
      hooks: { levelStart(R) { for (const x of [26, C.W - 26]) IB.Evolutions.kit.gun(R, 'gun', 'gunyard', x, C.paddle.y - 150, 1e9, .55, .8, { col: '#c9a56a' }); } } },
    { id: 'phoenix', name: 'Phoenix', cost: 2, icon: 'reconstruct', text: 'Once per run: die, come back with 3 lives and ×2 damage',
      hooks: { lifeLost(R) { if (R.lives > 0 || R.phoenix) return; R.phoenix = true; R.lives = 3; IB.Bus.emit('wave', {}); IB.Bus.emit('eventResult', { text: 'Phoenix: 3 lives back, ×2 damage!' }); }, mods(R, r, m) { if (R.phoenix) m.dmg *= 2; } } },
    { id: 'express', name: 'Head Start', cost: 2, icon: 'flag', text: 'Start at 40% of your best level, with the upgrades', express: .4 },
    { id: 'powderhouse', name: 'Chain Reaction', cost: 3, icon: 'charges', text: 'Every brick you break explodes', sale: ['demolition', .5],
      hooks: { kill(R, r, ev) { if (ev.deep || ev.depth > 1 || ev.t.enemy) return; const t = ev.t; S.later(R, .06, () => S.areaDamage(R, cx(t), cy(t), 105, .8, { type: 'explosion', src: 'powderhouse', depth: ev.depth + 1, proc: .2, exclude: t, max: 9 })); } } },
    { id: 'titan', name: 'Giant Ball', cost: 3, icon: 'mass', risk: true, text: 'One giant ball: ×3 damage. It absorbs extra balls', closes: ['manufacturing'],
      hooks: { spawnBall(R, r, b) { if (b.main || b.ghost) return; b.alive = false; b.fusedAway = true; const m = R.balls.find(x => x.main); if (m) m.power = Math.min(12, m.power + .15); },
        tick(R) { for (const b of R.balls) { if (b.main && !b.titan) { b.titan = true; b.r = Math.min(C.ball.maxR || 60, b.r * 2); b.baseR *= 2; b.power *= 3; } } } } },
    { id: 'assembly', name: 'Free Upgrades', cost: 3, icon: 'forge', text: 'After every level, one of your upgrades gains a rank',
      hooks: { levelClear(R) { const ids = Object.keys(R.upg).filter(id => R.upg[id] < IB.Upgrades.byId[id].max); if (ids.length) { const id = IB.U.pick(ids, R.rng); IB.News.during(R, { name: 'Free Upgrades', icon: 'forge', tone: 'good', minor: true }, () => S.addUpgrade(R, id, 1, true)); } } } },
    { id: 'bloodline', name: 'Inheritance', cost: 3, icon: 'memory', text: 'Start with the 3 best upgrades of your last run',
      start(R) { for (const id of (R.save.prestige.last || []).slice(0, 3)) if (IB.Upgrades.byId[id] && !R.upg[id]) S.addUpgrade(R, id, 2, true); } },
    { id: 'evolver', name: 'Born Evolved', cost: 4, icon: 'evo', text: 'Start every run with a random evolution',
      start(R) { const e = IB.U.pick(IB.Upgrades.evos.filter(e => e.needs.every(k => IB.Upgrades.byId[k].cat !== 'active')), R.rng), n = R.M.evoRank || 3; for (const k of e.needs) S.addUpgrade(R, k, Math.max(0, n - (R.upg[k] || 0)), true); IB.Upgrades.take(R, { kind: 'evo', id: e.id }); } },
    { id: 'overgrowth', name: 'Double Ranks', cost: 4, icon: 'copies', risk: true, text: 'Every upgrade card gives 2 ranks, but you see 1 card fewer', meta(X) { X.choices = Math.max(2, X.choices - 1); X.rankMul = 2; } },
    { id: 'echoes', name: 'Double Hit', cost: 4, icon: 'recursion', text: 'Every hit lands twice (the second at 60%)',
      hooks: { hit(R, r, ev) { const t = ev.t, raw = ev.raw; if (!t.alive) return; S.later(R, .16, () => { if (!t.alive) return; IB.Bus.emit('beat', { x: cx(t), y: cy(t) }); S.damage(R, t, raw * .6, { type: 'impact', src: 'echoes', depth: 1, proc: .5, canCrit: true }); }); } } },
    { id: 'masterwork', name: 'Masterwork', cost: 5, icon: 'crown', text: 'Every endless (∞) Workshop upgrade is 25% stronger', rank: (n, r) => n.max === Infinity && n.kind === 'scale' && n.branch !== 'exploration' ? Math.floor(r * 1.25) : r },
    /* ── 6 stars and more: for players who keep prestiging ── */
    { id: 'piper', name: 'Pied Piper', cost: 6, icon: 'robot', text: 'Every bot fights for you, in every level', sale: ['bots', .5],
      hooks: { tick(R) { for (const e of R.enemies) if (e.alive && !(e.hackT > 0)) IB.Enemies.hack(R, e, 1e6, 1.5); } } },
    { id: 'cardshark', name: 'Card Shark', cost: 6, icon: 'cards', text: 'Take 2 cards at every upgrade pick, not 1', meta(X) { X.pickTwo = true; } },
    { id: 'midasland', name: 'Golden Wall', cost: 6, icon: 'treasure', text: '1 in 4 bricks is gold and pays 6 times the points', sale: ['economy', .5],
      hooks: { levelStart(R) { for (const b of R.bricks) if (!b.boss && b.type !== 'gold' && R.rng() < .25) { b.type = 'gold'; b.reward *= 6; b.armor = 0; b.dirty = true; } } } },
    { id: 'mirrorworld', name: 'Mirror World', cost: 7, icon: 'rm_mirror', text: 'Your hits also land on the opposite side of the wall',
      hooks: { hit(R, r, ev) { const x = C.W - ev.x, L = S.near(R, x, ev.y, 130).filter(t => t !== ev.t); if (!L.length) return; const t = L[0], raw = ev.raw; S.later(R, .05, () => { if (!t.alive) return; IB.Bus.emit('beat', { x: cx(t), y: cy(t) }); S.damage(R, t, raw, { type: 'impact', src: 'mirrorworld', depth: 1, proc: .5, canCrit: true }); }); } } },
    { id: 'timelord', name: 'Time Lord', cost: 7, icon: 'hourglass', text: 'The game speeds up half as fast', sale: ['time', .5], hooks: { mods(R, r, m) { m.escal *= .5; } } },
    { id: 'wildcard', name: 'Fast Evolution', cost: 8, icon: 'evo', text: 'Evolutions need only rank 1 in both upgrades', meta(X) { X.evoRank = 1; X.evoLuck += .5; } },
    { id: 'fullhouse', name: 'Full House', cost: 8, icon: 'power', text: '3 active slots, and actives recharge twice as fast', sale: ['abilities', .5], meta(X) { X.slots = 3; X.fastActives = .5; } },
    { id: 'infinity', name: 'Infinity Engine', cost: 9, icon: 'engine', text: '+25% damage for every evolution you have', hooks: { mods(R, r, m) { m.dmg *= 1 + .25 * Object.keys(R.evo).length; } } },
    { id: 'ninelives', name: 'Nine Lives', cost: 10, icon: 'reconstruct', text: 'Start with 9 lives. Losing one cracks the whole wall in half', start(R) { R.lives = Math.max(R.lives, 9); },
      hooks: { lifeLost(R) { for (const t of R.bricks) if (t.alive && !t.boss && !t.indestructible) { t.hp = Math.max(1e-9, t.hp - t.maxHp * .5); t.dirty = true; } } } },
    { id: 'wholedeck', name: 'The Whole Deck', cost: 12, icon: 'cards', text: 'Every upgrade pick shows 10 cards', meta(X) { X.choices = Math.max(X.choices, 10); } },
    { id: 'overlord', name: 'Overlord', cost: 15, icon: 'crown', text: 'Start every run with 4 random evolutions',
      start(R) { for (let i = 0; i < 4; i++) { const E = IB.Upgrades.evos.filter(e => !R.evo[e.id] && e.needs.every(k => !['active', 'hunter'].includes(IB.Upgrades.byId[k].cat))), e = IB.U.pick(E, R.rng), n = R.M.evoRank || 3; for (const k of e.needs) S.addUpgrade(R, k, Math.max(0, n - (R.upg[k] || 0)), true); IB.Upgrades.take(R, { kind: 'evo', id: e.id }); } } },
  ];
  const byId = {}; for (const m of L) byId[m.id] = m;
  const LOCKABLE = ['impact', 'manufacturing', 'paddle', 'demolition', 'elements', 'automation', 'defense', 'time', 'energy', 'economy', 'research', 'pickups', 'keystones'];
  const MARK = .1, MAX_LOCK = 3;

  let save = null;   // the save whose perks are active right now
  const fresh = s => ({ times: 0, stars: 0, perks: [], locked: [], used: {}, since: (s.stats && s.stats.bestLevel) || 0, last: [] });
  /** Make this save's perks the active ones. Called whenever a save is loaded, a run starts, or after a prestige. */
  function bind(s) { if (!s) return; if (s.forge) { const o = s.forge; if (!s.prestige) s.prestige = { times: o.times, stars: o.ingots, perks: o.molds, locked: o.melted, used: o.marks, since: o.since, last: o.last }; delete s.forge; }   // saves from 29 Dec
    if (!s.prestige || typeof s.prestige !== 'object') s.prestige = {}; const f = s.prestige, d = fresh(s); for (const k in d) if (f[k] == null) f[k] = d[k];   // same object is kept, so callers never hold a stale copy
    f.perks = (f.perks || []).filter(id => byId[id]); f.locked = (f.locked || []).filter(b => LOCKABLE.includes(b)); save = s; return f; }
  const active = () => on() && save && save.prestige ? save.prestige.perks.map(id => byId[id]) : [];
  const has = id => active().some(m => m.id === id);
  const closed = () => on() && save && save.prestige ? save.prestige.locked.concat(active().flatMap(m => m.closes || [])) : [];
  Object.assign(M.ext, {
    cost: n => active().reduce((k, m) => m.sale && m.sale[0] === n.branch ? k * m.sale[1] : k, 1),
    closed: n => closed().includes(n.branch),
    rank: (n, r) => active().reduce((k, m) => m.rank ? m.rank(n, k) : k, r),
    post(X) { if (!on() || !save || !save.prestige) return; const k = 1 + MARK * Object.keys(save.prestige.used).length; X.dmg *= k; X.dmgLog += Math.log(k); X.points *= k; for (const m of active()) if (m.meta) m.meta(X); },
  });
  const wire = R => { (R.rules ||= {}).prestige = active(); };
  /** Run start effects (after the Workshop's own). */
  function start(R) { wire(R); S.rebuildHooks(R); for (const m of active()) if (m.start) m.start(R); S.rebuildHooks(R); }
  const express = () => active().reduce((a, m) => Math.max(a, m.express || 0), 0);

  /* ── prestige ── */
  const goal = f => 15 + 5 * f.times + f.times * (f.times - 1) / 2;
  const gain = f => f.since >= goal(f) + 10 ? 2 : 1;
  const ready = s => on() && (s.prestige || bind(s)).since >= goal(s.prestige);
  function spentBy(s) { bind(s); const out = {}; let all = 0; for (const n of M.nodes) { const r = Math.min(s.ranks[n.id] || 0, 5000); let c = 0; for (let i = 0; i < r; i++) c += M.cost(n, i); if (!Number.isFinite(c)) c = Number.MAX_VALUE / 1e10; if (c) out[n.branch] = (out[n.branch] || 0) + c; all += c; } return { by: out, all }; }
  /** The 5 branches you invested most in: the only ones you can lock. */
  const lockable = s => { const { by } = spentBy(s); return LOCKABLE.filter(b => by[b] > 0).sort((a, b) => by[b] - by[a]).slice(0, 5); };
  const budget = (s, locked) => s.prestige.stars + gain(s.prestige) + locked.length;
  const total = ids => ids.reduce((a, id) => a + byId[id].cost, 0);
  function valid(s, plan) { const mb = lockable(s); return plan.locked.length <= MAX_LOCK && plan.locked.every(b => mb.includes(b)) && new Set(plan.perks).size === plan.perks.length && plan.perks.every(id => byId[id] && (!byId[id].needs || byId[id].needs())) && total(plan.perks) <= budget(s, plan.locked); }
  /** plan = { perks: [ids], locked: [branches] }. Returns what happened, or null when it is not allowed. */
  function doPrestige(s, plan) {
    bind(s); if (!ready(s) || !valid(s, plan) || s.run) return null;
    const f = s.prestige, back = Math.floor(M.paid(s)), newUsed = f.perks.filter(id => !f.used[id]); for (const id of newUsed) f.used[id] = 1;
    s.points = Math.min(1e300, s.points + back); s.ranks = {}; s.paid = 0; s.loadout = [];
    f.stars += gain(f); f.times++; f.perks = plan.perks.slice(); f.locked = plan.locked.slice(); f.since = 0; bind(s);
    return { back, newUsed, times: f.times, stars: f.stars };
  }
  /** Called when a run is banked. */
  function runEnded(s, R) { bind(s); const f = s.prestige; if (!on()) return; const was = ready(s); if (!R.challenge) f.since = Math.max(f.since, R.level); f.last = Object.entries(R.upg).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]); if (!was && ready(s)) R.prestigeReady = true; }
  return { list: L, byId, on, bind, active, has, closed, wire, start, express, goal, gain, ready, spentBy, lockable, budget, total, valid, prestige: doPrestige, runEnded, MARK, MAX_LOCK, fresh };
})();

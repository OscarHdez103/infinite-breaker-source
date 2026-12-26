/* Active abilities (permanent unlocks with infinite mastery), curses, temporary pickups. */
IB.Abilities = (() => {
  const S = IB.Sim, C = IB.CFG, { clamp, fmt } = IB.U;
  const cx = t => t.x + t.w / 2, cy = t => t.y + t.h / 2;
  const mt = (m, list) => list.filter(([k]) => m >= k).map(([k, v]) => v).join(' ') || '';
  const pw = (R, id) => R.M.abilityPower * 1.1 ** (R.M.mastery[id] || 0) * (R.mod.ability || 1);
  const A = [
    { id: 'detonator', name: 'Detonator', energy: 40, cd: 6, cost: 300, text: 'Detonate every planted charge at once. With none planted, it plants two charges on the 8 most damaged targets and fires them.',
      masteryText: r => `Ability damage ×${fmt(1.1 ** r, 2)}.${r >= 3 ? ' Plants on 12 targets.' : ' (Rank 3: 12 targets.)'}${r >= 6 ? ' Detonations chain sequentially for +30%.' : ' (Rank 6: sequential chain +30%.)'}`,
      use(R, k) { const m = R.M.mastery.detonator || 0; let ts = R.bricks.filter(t => t.alive && t.st && t.st.charges);
        if (!ts.length) { ts = R.bricks.filter(t => t.alive).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp).slice(0, m >= 3 ? 12 : 8); for (const t of ts) IB.Status.apply(R, t, 'charge', 2, { max: 6 }); }
        ts.forEach((t, i) => S.later(R, m >= 6 ? i * .05 : .02, () => IB.Upgrades.detonate(R, t, k * 1.5 * (m >= 6 ? 1.3 : 1), 'detonator'))); return ts.length > 0; } },
    { id: 'rail', name: 'Rail Launch', energy: 35, cd: 4, cost: 400, text: 'Fire a rail beam straight up from the paddle, hitting every target in its column.',
      masteryText: r => `Beam ${(6 * 1.1 ** r).toFixed(1)}× damage.${r >= 3 ? ' Wider beam.' : ' (Rank 3: wider.)'}${r >= 6 ? ' Three beams in a fan.' : ' (Rank 6: three beams.)'}`,
      use(R, k) { const m = R.M.mastery.rail || 0, p = R.paddle, w = m >= 3 ? 46 : 28; const xs = m >= 6 ? [p.x - 120, p.x, p.x + 120] : [p.x];
        for (const x of xs) { for (const t of S.query(R, x - w / 2, 0, x + w / 2, p.y, [])) S.damage(R, t, 6 * k, { type: 'ability', src: 'rail', depth: 1, proc: .5, canCrit: true }); R.zones.push({ kind: 'rail', x, w, t: .3 }); } return true; } },
    { id: 'singularity', name: 'Singularity', energy: 60, cd: 10, cost: 900, text: 'Open a gravity well over the densest cluster: it drags balls and debris inward, grinds nearby targets, then collapses in a blast.',
      masteryText: r => `Ability damage ×${fmt(1.1 ** r, 2)}.${r >= 3 ? ' Absorbs hostile shots.' : ' (Rank 3: absorbs hostile shots.)'}${r >= 6 ? ' Larger radius.' : ' (Rank 6: larger.)'}`,
      use(R, k) { const m = R.M.mastery.singularity || 0, alive = R.bricks.filter(t => t.alive); if (!alive.length) return false;
        let best = alive[0], bn = 0; for (let i = 0; i < 20; i++) { const t = IB.U.pick(alive, R.rng); const n = S.near(R, cx(t), cy(t), 110).length; if (n > bn) { bn = n; best = t; } }
        const x = cx(best), y = cy(best) + 30, rad = m >= 6 ? 170 : 120;
        R.zones.push({ kind: 'well', x, y, rad: rad + 80, f: 700, t: 3, ability: true, grind: .8 * k, gr: rad, absorb: m >= 3 });
        S.later(R, 3, () => S.areaDamage(R, x, y, rad, 4 * k, { type: 'ability', src: 'singularity', depth: 1, proc: .5, max: 40 })); return true; } },
    { id: 'recall', name: 'Recall', energy: 25, cd: 8, cost: 250, text: 'Snap every ball back to the paddle and relaunch it upward with a stored-momentum bonus.',
      masteryText: r => `Relaunched balls hit ×${(1.5 + .2 * r).toFixed(1)}.${r >= 3 ? ' Balls fan out.' : ' (Rank 3: fan out.)'}${r >= 6 ? ' Relaunch releases a shockwave.' : ' (Rank 6: shockwave.)'}`,
      use(R) { const m = R.M.mastery.recall || 0, p = R.paddle, sp = S.ballSpeed(R); const bs = R.balls.filter(b => !b.stuck);
        bs.forEach((b, i) => { b.held = false; b.grabbed = false; b.x = p.x; b.y = p.y - b.r - 2; const a = m >= 3 ? (i - (bs.length - 1) / 2) * .25 : (R.rng() - .5) * .3; b.vx = Math.sin(a) * sp; b.vy = -Math.cos(a) * sp; b.next *= 1.5 + .2 * m; });
        if (m >= 6) S.areaDamage(R, p.x, p.y - 80, 220, 1.5 * pw(R, 'recall'), { type: 'ability', src: 'recall', depth: 1, proc: .4, max: 20 }); return bs.length > 0; } },
    { id: 'floor', name: 'Emergency Floor', energy: 45, cd: 18, cost: 350, text: 'A full-width platform catches every ball for a few real seconds.',
      masteryText: r => `Lasts ${(5 + r * .5).toFixed(1)}s.${r >= 6 ? ' Bounces strike the wall.' : ' (Rank 6: bounces strike the wall.)'}`,
      use(R) { R.floorT = 5 + (R.M.mastery.floor || 0) * .5; return true; } },
    { id: 'release', name: 'Pressure Release', energy: 50, cd: 25, cost: 600, text: 'Wind the level timer back, dropping game speed. It can never take the timer below zero.',
      masteryText: r => `Rewinds ${12 + r * 2}s.${r >= 6 ? ' Also grants 20 energy back.' : ''}`,
      use(R) { S.relieve(R, 12 + (R.M.mastery.release || 0) * 2); if ((R.M.mastery.release || 0) >= 6) R.energy += 20; IB.Bus.emit('relief', {}); return true; } },
    { id: 'fragstorm', name: 'Fragment Release', energy: 30, cd: 5, cost: 450, text: 'Every ball bursts into a ring of fragments.',
      masteryText: r => `${10 + Math.floor(r / 2)} fragments per ball at ${(.5 * 1.1 ** r).toFixed(2)}×.`,
      use(R, k) { for (const b of R.balls) if (!b.stuck) S.burstFragments(R, b.x, b.y, 10 + Math.floor((R.M.mastery.fragstorm || 0) / 2), .5 * k * b.power, 'fragstorm'); return true; } },
    { id: 'shockfront', name: 'Shock Front', energy: 55, cd: 9, cost: 700, text: 'A wave sweeps up the arena from the paddle, hitting every target once and tearing off an armor plate.',
      masteryText: r => `Wave ${(1.5 * 1.1 ** r).toFixed(1)}×.${r >= 6 ? ' Leaves fractures.' : ' (Rank 6: leaves fractures.)'}`,
      use(R, k) { const m = R.M.mastery.shockfront || 0; R.zones.push({ kind: 'front', y: R.paddle.y, t: 1.2 });
        const ts = R.bricks.filter(t => t.alive).concat(R.enemies.filter(e => e.alive)).sort((a, b) => b.y - a.y);
        ts.forEach(t => S.later(R, (C.paddle.y - t.y) / 700, () => { if (!t.alive) return; if (t.armor) t.armor--; S.damage(R, t, 1.5 * k, { type: 'ability', src: 'shockfront', depth: 1, proc: .3 }); if (m >= 6) IB.Status.apply(R, t, 'fract', 1); })); return true; } },
    { id: 'counter', name: 'Counterpulse', energy: 30, cd: 7, cost: 500, text: 'Every hostile projectile turns into a homing bolt; enemies are stunned for 2 seconds.',
      masteryText: r => `Bolts deal ${(2 * 1.1 ** r).toFixed(1)}×.${r >= 3 ? ' Stun lasts 3.5s.' : ''}`,
      use(R, k) { for (const h of R.hostile) { h.alive = false; S.shoot(R, { x: h.x, y: h.y, vx: 0, vy: -600, raw: 2 * k, type: 'ability', src: 'counter', r: 6, life: 3, home: 7, depth: 1, proc: .4, kind: 'bolt' }); }
        for (const e of R.enemies) e.stunT = (R.M.mastery.counter || 0) >= 3 ? 3.5 : 2; R.hostile = []; return true; } },
    { id: 'overclock', name: 'Weapon Overclock', energy: 40, cd: 14, cost: 650, text: 'Automated weapons fire three times as fast for 5 real seconds. With none owned, deploys a field turret for 8 seconds.',
      masteryText: r => `Overclocked weapons also deal ×${fmt(1.1 ** r, 2)}.`,
      use(R) { R.overclockT = 5; if (!R.upg.turret && !R.upg.drone && !R.upg.artillery && !R.upg.forge) IB.Pickups.addTemp(R, 'turretT', 8); return true; } },
    { id: 'transmute', name: 'Elemental Transmutation', energy: 60, cd: 12, cost: 900, text: 'Consume every status in the arena at once: heat flares, chill shatters, poison resolves instantly, corrosion strips all plates.',
      masteryText: r => `Consumed statuses resolve at ×${fmt(1.5 * 1.1 ** r, 2)}.`,
      use(R, k) { for (const t of IB.Status.set) { if (!t.alive) continue; const st = t.st;
        if (st.heat > 20 || st.burn > 0) { st.burn = .01; st.heat = 100; }
        if (st.chill > 20 || st.frozen > 0) { st.chill = 0; st.frozen = 0; S.damage(R, t, 2 * k, { type: 'frost', src: 'transmute', depth: 1, proc: .3 }); }
        if (st.poison > 0) { S.damage(R, t, st.poison * 3 * 1.5 * 1.1 ** (R.M.mastery.transmute || 0), { type: 'poison', src: 'transmute', depth: 1, proc: .3 }); }
        if (st.corro > 0) t.armor = 0; } return true; } },
    { id: 'bountymark', name: 'Bounty Mark', energy: 20, cd: 15, cost: 400, text: 'Mark the three toughest targets as bounties (×5 points) with exposed weak points.',
      masteryText: r => `Bounties worth ×${Math.min(12, 5 + Math.floor(Math.sqrt(r) * 1.5))} (cap ×12).`,
      use(R) { const ts = R.bricks.filter(t => t.alive).sort((a, b) => b.hp - a.hp).slice(0, 3); for (const t of ts) { t.bounty = Math.min(12, 5 + Math.floor(Math.sqrt(R.M.mastery.bountymark || 0) * 1.5)); t.weak = 1; t.weakMult = 3; t.dirty = true; } return ts.length > 0; } },
    { id: 'timefield', name: 'Local Time Field', energy: 30, cd: 12, cost: 550, text: 'Slow the lower third of the arena to 40% for 4 real seconds — only there, so the wall keeps its speed.',
      masteryText: r => `Lasts ${(4 + r * .4).toFixed(1)}s.`,
      use(R) { R.zones.push({ kind: 'field', x: C.W / 2, y: C.H - 120, rad: 0, rect: { y: C.H * .62 }, f: .4, t: 4 + (R.M.mastery.timefield || 0) * .4, real: true, field: 'slow' }); return true; } },
    { id: 'storm', name: 'Lightning Storm', energy: 45, cd: 9, cost: 750, text: 'Twelve lightning bolts strike random targets across the wall.',
      masteryText: r => `${12 + (r >> 1)} bolts at ${(1.2 * 1.1 ** r).toFixed(1)}× each.`,
      use(R, k) { const ts = R.bricks.filter(t => t.alive).concat(R.enemies.filter(e => e.alive)); if (!ts.length) return false; const n = 12 + ((R.M.mastery.storm || 0) >> 1);
        for (let i = 0; i < n; i++) { const t = IB.U.pick(ts, R.rng); S.later(R, i * .04, () => { if (!t.alive) return; S.damage(R, t, 1.2 * k, { type: 'ability', src: 'storm', depth: 1, proc: .4, element: 'shock' }); R.zones.push({ kind: 'bolt', x: cx(t), w: 26, t: .12 }); }); } return true; } },
    { id: 'overstrike', name: 'Overcharge Strike', energy: 30, cd: 8, cost: 500, text: 'Your next 4 direct hits deal six times the damage.',
      masteryText: r => `${4 + Math.floor(r / 4)} hits at ×6.`,
      use(R) { R.overcharge = (R.overcharge || 0) + 4 + Math.floor((R.M.mastery.overstrike || 0) / 4); R.overMult = 2; return true; } },
    { id: 'fusionproto', name: 'Fusion Protocol', energy: 35, cd: 10, cost: 600, text: 'Merge every secondary ball into the main ball, which keeps 60% of their combined power for the level.',
      masteryText: r => `Keeps ${60 + r * 4}% of merged power.`,
      use(R) { const m = R.balls.find(b => b.main) || R.balls[0]; if (!m) return false; let any = false;
        for (const b of R.balls) if (b !== m && !b.stuck) { m.power += b.power * (.6 + (R.M.mastery.fusionproto || 0) * .04); b.alive = false; b.fusedAway = true; any = true; }
        if (any) { m.r = Math.min(C.ball.maxR, m.r + 3); IB.Bus.emit('fuse', { x: m.x, y: m.y }); } return any; } },
  ];
  const byId = {}; for (const a of A) byId[a.id] = a;
  IB.Meta.addAbilityNodes(A); IB.Meta.index();
  const make = (R, id) => ({ id, cd: 0 });
  function use(R, slot) {
    const a = R.abilities[slot]; if (!a || R.state !== 'play') return false;
    const d = byId[a.id], cost = d.energy * (R.M.overload ? .75 : 1);
    if (a.cd > 0 || R.energy < cost) { IB.Bus.emit('abilityDenied', { slot }); return false; }
    const k = pw(R, a.id);
    const ok = d.use(R, k);
    if (ok === false) return false;
    R.energy -= cost; a.cd = Math.max(1, d.cd * (1 - Math.min(.4, R.M.cdr)));
    R.stats.abilities = (R.stats.abilities || 0) + 1;
    if (R.M.cross.echoAbil) S.later(R, 1, () => { const k0 = R.M.abilityPower; R.mod.ability = .35; d.use(R, k * .35); R.mod.ability = 1; });
    S.run(R, 'ability', { id: a.id });
    IB.Bus.emit('ability', { id: a.id, slot });
    return true;
  }
  return { list: A, byId, make, use, power: pw };
})();

IB.Curses = (() => {
  const S = IB.Sim;
  const L = [
    { id: 'accel', name: 'Accelerated Pressure', text: 'Level speed escalates 30% faster.', pts: .35, hooks: { mods(R, r, m) { m.escal *= 1.3; } } },
    { id: 'unstable', name: 'Unstable Floor', text: 'Two fewer safety-net charges per level.', pts: .15, hooks: { mods(R, r, m) { m.netMax -= 2; } } },
    { id: 'fragile', name: 'Fragile Arsenal', text: 'Secondary balls dissolve after 20 game-seconds.', pts: .2, hooks: { spawnBall(R, r, b) { if (!b.main) b.life = 20; } } },
    { id: 'adapt', name: 'Enemy Adaptation', text: 'Hitting a target repeatedly with the same damage type builds its resistance (down to 40%). Mixing types resets it.', pts: .25,
      acquire: R => { R.curseAdapt = true; } },
    { id: 'overload', name: 'Overload', text: 'Energy gain +30%, but sitting at full energy shocks the paddle every 5 seconds.', pts: .2,
      hooks: { mods(R, r, m) { m.energy *= 1.3; }, tick(R, r, dt) { if (R.energy >= R.M.energyCap - .5) { R.counters.ovl = (R.counters.ovl || 0) + dt; if (R.counters.ovl > 5) { R.counters.ovl = 0; R.paddle.stun = .35; IB.Bus.emit('stun', {}); } } else R.counters.ovl = 0; } } },
    { id: 'greed', name: "Greed's Weight", text: 'Bricks have 20% more health and elite routes appear more often.', pts: .5 },
    { id: 'blood', name: 'Blood Debt', text: '+40% damage, but lives can never be restored this run.', pts: .1, hooks: { mods(R, r, m) { m.dmg *= 1.4; } } },
    { id: 'magnetic', name: 'Magnetic Interference', text: 'A shifting sideways force pulls on every ball.', pts: .25,
      hooks: { tick(R, r, dt) { const f = Math.sin(R.realT * .7) * 140 * dt; for (const b of R.balls) { if (b.stuck || b.held) continue; const sp = Math.hypot(b.vx, b.vy); b.vx += f; const n = Math.hypot(b.vx, b.vy); b.vx *= sp / n; b.vy *= sp / n; } } } },
    { id: 'exposed', name: 'Exposed Core', text: 'Half the safety-net and absorption charges, +25% damage.', pts: .15, hooks: { mods(R, r, m) { m.dmg *= 1.25; m.netMax -= Math.ceil(R.M.netStart / 2); m.shieldMax -= Math.ceil(R.M.shield / 2); } } },
    { id: 'hunger', name: 'Hunger', text: 'Energy drains 2 per real second while a ball is in play.', pts: .2, hooks: { tick(R) { R.energy = Math.max(0, R.energy - 2 * (R.rdt || 0)); } } },
    { id: 'echoc', name: 'Echo Curse', text: 'Destroyed bricks sometimes fire a telegraphed shell back at you.', pts: .25, hooks: { kill(R, r, ev) { if (!ev.t.enemy && R.rng() < .06) IB.Bricks.fireShell(R, ev.x, ev.y, R.paddle.x); } } },
    { id: 'rot', name: 'Rotting Fortune', text: 'Scrap decays by 1% per game-second during levels.', pts: .2, hooks: { tick(R, r, dt) { R.scrap *= Math.pow(.99, dt); } } },
    { id: 'geometry', name: 'Unstable Geometry', text: 'Three rows of every level slide back and forth.', pts: .2 },
  ];
  const byId = {}; for (const c of L) byId[c.id] = c;
  // a curse is only offered when it would actually bite: no "lose safety nets" when you have none
  const multi = R => ['replication', 'swarm', 'splitter', 'orbitals', 'fusion'].some(k => R.upg[k]) || R.M.startBalls > 1;
  const nets = R => (R.M.netStart || 0) + ((R.mod && R.mod.netMax) || 0) + (R.upg.net ? 1 : 0);
  const RELEVANT = { unstable: R => nets(R) >= 1, exposed: R => nets(R) >= 1 || (R.M.shield || 0) + ((R.mod && R.mod.shieldMax) || 0) >= 1, fragile: multi, hunger: R => R.abilities.length > 0, overload: R => R.abilities.length > 0, rot: R => R.scrap >= 5 || R.M.routes.merchant };
  const offerable = R => L.filter(c => !R.curses.includes(c.id) && (!RELEVANT[c.id] || RELEVANT[c.id](R)));
  function add(R, id) { if (R.curses.includes(id)) return; R.curses.push(id); S.mark(R, 'curse', id); const c = byId[id]; if (c.acquire) c.acquire(R); S.rebuildHooks(R); if (R.save) (R.save.discovered ||= {})['curse:' + id] = true; IB.Bus.emit('curse', { id }); }
  function remove(R, id) { R.curses = R.curses.filter(c => c !== id); if (id === 'adapt') R.curseAdapt = false; S.rebuildHooks(R); }
  const pointBonus = R => R.curses.reduce((s, id) => s + byId[id].pts, 0) * (1 + R.M.risk);
  function adapt(R, t, type) { const a = t._adapt ||= { type: null, n: 0 }; if (a.type === type) a.n++; else { a.type = type; a.n = 0; } return Math.max(.4, 1 - a.n * .08); }
  return { list: L, byId, add, remove, pointBonus, adapt, offerable };
})();

IB.Pickups = (() => {
  const S = IB.Sim;
  const eff = (R, b) => b.power * Math.exp(R.M.dmgLog - R.scaleLog) * R.mod.dmg;
  const L = [
    { id: 'multi', good: true, name: 'Replicator', text: 'Two extra balls.', apply: R => { const b = R.balls[0]; if (b) { S.spawnBall(R, b.x, b.y); S.spawnBall(R, b.x, b.y); } } },
    { id: 'pierceT', good: true, name: 'Piercing Rounds', dur: 8, text: 'Each rebound gives a 3× pierce budget.', hooks: { paddle(R, r, ev) { ev.ball.pierce += 3 * eff(R, ev.ball); } } },
    { id: 'coolant', good: true, name: 'Coolant', text: 'Rewinds the level timer by 10s.', apply: R => S.relieve(R, 10) },
    { id: 'patch', good: true, name: 'Barrier Patch', text: '+1 safety-net charge.', apply: R => { R.net.charges = Math.min(Math.max(R.net.max, 1) + 1, R.net.charges + 1); } },
    { id: 'cell', good: true, name: 'Energy Cell', text: '+50 energy.', apply: R => S.gainEnergy(R, 50 / (R.M.energyGain * R.mod.energy)) },
    { id: 'recharge', good: true, name: 'Ability Recharge', text: 'All ability cooldowns end.', apply: R => { for (const a of R.abilities) a.cd = 0; } },
    { id: 'wide', good: true, name: 'Wide Paddle', dur: 10, stack: 3, text: 'Paddle 40% wider. Catching another adds +40% more (up to 3 stacks) and refreshes the time.', mod: { paddleW: 1.4 } },
    { id: 'seeker', good: true, name: 'Seeker', dur: 8, text: 'Balls home onto targets.', hooks: { tick(R, r, dt) { for (const b of R.balls) { if (b.stuck || b.held || b.vy > 0) continue; const t = S.nearest(R, b.x, b.y); if (t) S.steerBall(b, t.x + t.w / 2, t.y + t.h / 2, 2.5 * dt); } } } },
    { id: 'incend', good: true, name: 'Incendiary', dur: 8, text: 'Hits apply heavy heat.', hooks: { hit(R, r, ev) { IB.Status.apply(R, ev.t, 'heat', 60); } } },
    { id: 'turretT', good: true, name: 'Field Turret', dur: 10, text: 'A temporary turret fires twice a second.',
      hooks: { tick(R, r, dt) { R.counters.ftur = (R.counters.ftur || 0) + dt; if (R.counters.ftur < .5) return; R.counters.ftur = 0; const p = R.paddle, t = S.nearest(R, p.x, p.y - 200); if (!t) return;
        const a = Math.atan2(t.y + t.h / 2 - p.y, t.x + t.w / 2 - p.x); S.shoot(R, { x: p.x, y: p.y - 6, vx: Math.cos(a) * 900, vy: Math.sin(a) * 900, raw: .6, type: 'turret', src: 'fieldturret', r: 4, life: 2, depth: 1, proc: .3, kind: 'bolt' }); } } },
    { id: 'cache', good: true, name: 'Scrap Cache', text: '+5 scrap.', apply: R => { R.scrap += 5; } },
    { id: 'golden', good: true, name: 'Golden Hour', dur: 10, stack: 2, text: '+100% points. A second one stacks to +200% and refreshes the time.', mod: { points: 2 } },
    { id: 'disrupt', good: true, name: 'Disruptor', text: 'Clears hostile shots, stuns enemies.', apply: R => { R.hostile = []; for (const e of R.enemies) e.stunT = 3; } },
    { id: 'accelB', good: false, name: 'Accelerant', text: 'Level timer +10s: game speed jumps.', apply: R => { R.time.t += 10; } },
    { id: 'sluggish', good: false, name: 'Sluggish Paddle', dur: 6, text: 'Paddle moves at half speed.', apply: R => { R.paddle.sluggish = 6; } },
    { id: 'gremlin', good: false, name: 'Gremlin', dur: 6, text: 'Balls jitter off course.', hooks: { tick(R, r, dt) { R.counters.grem = (R.counters.grem || 0) + dt; if (R.counters.grem < .5) return; R.counters.grem = 0;
      for (const b of R.balls) { if (b.stuck || b.held) continue; const sp = Math.hypot(b.vx, b.vy), a = Math.atan2(b.vy, b.vx) + (R.rng() - .5) * .5; b.vx = Math.cos(a) * sp; b.vy = Math.sin(a) * sp; } } } },
    { id: 'ambush', good: false, name: 'Ambush', text: 'Four telegraphed shells rain down.', apply: R => { for (let i = 0; i < 4; i++) S.hostile(R, { x: 120 + R.rng() * (IB.CFG.W - 240), y: 60, vx: 0, vy: 280, warn: .9 + i * .25, kind: 'shell' }); } },
    { id: 'shrink', good: false, name: 'Shrinker', dur: 8, text: 'Paddle 30% narrower.', mod: { paddleW: .7 } },
    { id: 'drain', good: false, name: 'Drain', text: '−40 energy.', apply: R => { R.energy = Math.max(0, R.energy - 40); } },
    { id: 'magnetize', good: true, name: 'Magnetize', dur: 10, text: 'Good pickups drift to your paddle.' },
    { id: 'overcharge', good: true, name: 'Overcharge', text: 'Next 5 direct hits ×3.', apply: R => { R.overcharge = 5; }, hooks: null },
    { id: 'frostbite', good: true, name: 'Frostbite', dur: 8, text: 'Hits chill heavily.', hooks: { hit(R, r, ev) { IB.Status.apply(R, ev.t, 'chill', 60); } } },
    { id: 'splitP', good: true, name: 'Splitter', text: 'Two ghost balls split off.', apply: R => { const b = R.balls.find(x => x.main && !x.stuck) || R.balls[0]; if (!b) return; for (const d of [-.5, .5]) { const g = S.spawnBall(R, b.x, b.y, { power: b.power * .7, src: 'splitter', ghost: true, life: 5 }); if (g) { const sp = Math.hypot(g.vx, g.vy); g.vx = Math.sin(d) * sp; g.vy = -Math.cos(d) * sp; } } } },
    { id: 'timestop', good: true, name: 'Time Stop', dur: 8, noVault: true, text: 'The level timer stops, so game speed stops rising. Pickup Vault doubles it instead of lasting all level.', hooks: { tick(R) { R.time.t = Math.max(0, R.time.t - (R.rdt || 0)); } } },
    { id: 'mend', good: true, name: 'Mend', text: '+1 net and +1 absorption.', apply: R => { R.net.charges = Math.min(8, R.net.charges + 1); R.shield.charges = Math.min(8, R.shield.charges + 1); R.shield.max = Math.max(R.shield.max, R.shield.charges); } },
    { id: 'fury', good: true, name: 'Fury', dur: 6, text: 'Every direct hit is a critical.', hooks: { mods(R, r, m) { m.crit += 1; } } },
    { id: 'deck', good: true, name: 'Fresh Deck', text: '+1 draft reroll.', apply: R => { R.rerolls++; } },
    { id: 'secondwind', good: true, name: 'Second Wind', text: 'Game speed winds back 12 seconds.', apply: R => { S.relieve(R, 12); } },
    { id: 'tremor', good: false, name: 'Tremor', text: 'All bricks regain 15% health.', apply: R => { for (const b of R.bricks) if (b.alive && !b.boss) { b.hp = Math.min(b.maxHp, b.hp + b.maxHp * .15); b.dirty = true; } } },
    { id: 'blackout', good: false, name: 'Blackout', dur: 6, text: 'Brick health numbers are hidden.' },
    { id: 'repel', good: false, name: 'Repel', dur: 7, text: 'Good pickups drift away from your paddle.', mod: { repel: 2 } },
    { id: 'heavy', good: false, name: 'Heavy Ball', dur: 6, text: 'Balls move 30% faster.', mod: { ballSpeed: 1.3 } },
    { id: 'inverted', good: false, name: 'Inverted', dur: 5, text: 'Paddle controls are reversed.' },
    { id: 'jinx', good: false, name: 'Jinx', text: 'Next 3 rebounds go at random angles.', apply: R => { R.jinx = 3; } },
  ];
  const byId = {}; for (const p of L) byId[p.id] = p;
  function roll(R, good) { const c = L.filter(p => p.good === good && !p.relic); return IB.U.pick(c, R.rng).id; }
  function addTemp(R, id, dur) { const ex = R.temp.find(e => e.id === id), p = byId[id];
    if (ex) { ex.t = Math.max(ex.t, dur); ex.dur = Math.max(ex.dur, dur); if (p && p.stack) ex.n = Math.min(p.stack, (ex.n || 1) + 1); }   // stackable pickups grow; others just refresh
    else R.temp.push({ id, t: dur, dur, n: 1 }); refresh(R); S.rebuildHooks(R); }
  function collect(R, id) {
    const p = byId[id]; if (!p) return;
    if (p.apply) p.apply(R);
    S.run(R, 'pickup', { id, good: p.good });
    if (p.dur) addTemp(R, id, p.good && R.M.pickupVault && !p.noVault ? 1e6 : p.dur * (p.good ? 1.5 * (1 + R.M.pickupDur) * (R.M.pickupVault && p.noVault ? 2 : 1) : 1 - R.M.hazardDur));   // good pickups last 50% longer than listed base
    R.pickLog.unshift({ id, lvl: R.level }); if (R.pickLog.length > 14) R.pickLog.length = 14;
    if (p.good && R.M.cross.pickupBlast) S.areaDamage(R, R.paddle.x, R.paddle.y - 120, 220, 2, { type: 'shock', src: 'pickup', depth: 1, proc: .3, max: 16 });
    if (!p.good && R.M.hazardEnergy) S.gainEnergy(R, R.M.hazardEnergy);
    R.stats.pickups = (R.stats.pickups || 0) + 1;
    IB.Bus.emit('pickup', { id, good: p.good });
    IB.Bus.emit('pickupText', { x: R.paddle.x, y: R.paddle.y - 80, text: (p.relic ? '★ ' : p.good ? '+ ' : '− ') + p.name + (p.relic ? ' (relic)' : ''), good: p.good });
  }
  function refresh(R) { const m = { paddleW: 1, paddleSpeed: 1, points: 1, ballSpeed: 1, repel: 1 }; for (const e of R.temp) { const p = byId[e.id]; if (p && p.mod) for (const k in p.mod) m[k] *= 1 + (p.mod[k] - 1) * (e.n || 1); } R.tempMod = m; }
  return { list: L, byId, roll, collect, refresh, addTemp };
})();

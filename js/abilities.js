/* Curses and temporary pickups. (Actives moved to actives.js.) */
IB.Curses = (() => {
  const S = IB.Sim;
  const L = [
    { id: 'accel', name: 'Accelerated Pressure', text: 'Level speed escalates 30% faster.', pts: .35, hooks: { mods(R, r, m) { m.escal *= 1.3; } } },
    { id: 'unstable', name: 'Unstable Floor', text: 'Two fewer safety-net charges per level.', pts: .15, hooks: { mods(R, r, m) { m.netMax -= 2; } } },
    { id: 'fragile', name: 'Fragile Arsenal', text: 'Secondary balls dissolve after 20 game-seconds.', pts: .2, hooks: { spawnBall(R, r, b) { if (!b.main) b.life = 20; } } },
    { id: 'adapt', name: 'Enemy Adaptation', text: 'Hitting a target repeatedly with the same damage type builds its resistance (down to 40%). Mixing types resets it.', pts: .25,
      acquire: R => { R.curseAdapt = true; } },
    { id: 'overload', name: 'Overload', text: 'Energy gain +30%, but sitting at full energy shocks the paddle every 5 seconds.', pts: .2,
      hooks: { mods(R, r, m) { m.energy *= 1.3; }, tick(R, r, dt) { if (R.energy >= R.M.energyCap - .5) { R.counters.ovl = (R.counters.ovl || 0) + dt; if (R.counters.ovl > 5) { R.counters.ovl = 0; S.stunPaddle(R, .35); } } else R.counters.ovl = 0; } } },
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
    { id: 'coin', special: true, good: true, name: 'Coin', text: 'Points! Only falls in the Coin Rain room.', apply: (R, k) => { const p = (k && k.pts) || 0; R.points += p; R.levelPoints += p; if (R.roomWin) { R.roomWin.n++; R.roomWin.pts += p; } } },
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
  function roll(R, good) { const c = L.filter(p => p.good === good && !p.relic && !p.special); return IB.U.pick(c, R.rng).id; }
  function addTemp(R, id, dur) { const ex = R.temp.find(e => e.id === id), p = byId[id];
    if (ex) { ex.t = Math.max(ex.t, dur); ex.dur = Math.max(ex.dur, dur); if (p && p.stack) ex.n = Math.min(p.stack, (ex.n || 1) + 1); }   // stackable pickups grow; others just refresh
    else R.temp.push({ id, t: dur, dur, n: 1 }); refresh(R); S.rebuildHooks(R); }
  function collect(R, id, k) {
    const p = byId[id]; if (!p) return;
    if (p.apply) p.apply(R, k); if (p.special) return;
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

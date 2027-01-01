/* LINKS — how upgrades and actives work TOGETHER. Every active has exactly four partner upgrades. Each partner rank makes the active 6% stronger,
   and each partner also has its own link: something concrete that only happens with this pair. The other upgrades do not link to it, on purpose:
   which active fits you depends on what you have built, and the other way round.
     tw     the active's `twist` (written inside the active itself, actives.js)
     hit    the active's hits count as ball hits for that upgrade
     kill   bricks the active breaks count n times for that upgrade
     feed   every hit of that upgrade shortens the active's recharge by `sec`
     cast   something happens when you fire the active                       pre   changes the cast before it happens (return value ignored)
     own    a small rule of its own (hooks, only run while you own both)
   Text: one short line, starting with what happens. Shown on the active, on the upgrade's card, in the build and in the Workshop. */
IB.Links = (() => {
  const S = IB.Sim, C = IB.CFG, A = IB.Abilities, U = IB.Upgrades, kit = IB.Evolutions.kit, St = IB.Status, add = IB.Ents.add;
  const cx = t => t.x + t.w / 2, cy = t => t.y + t.h / 2, fly = R => R.balls.filter(b => b.alive && !b.stuck && !b.held && !b.grabbed), main = R => R.balls.find(b => b.main && b.alive) || R.balls.find(b => b.alive);
  const live = R => R.bricks.filter(t => t.alive && !t.indestructible), some = (R, n) => IB.U.shuffle(live(R), R.rng).slice(0, n), num = (R, b) => b.power * Math.exp(R.M.dmgLog - R.scaleLog) * R.mod.dmg;
  const T = {
    rail: { prism: 'tw', combustion: { hit: 1, text: 'the beam heats bricks like a ball hit' }, lance: { text: 'firing it also throws a full Brace Lance', cast(R, r) { R.braced = true; const b = main(R); if (b) run(R, 'lance', 'paddle', { ball: b, off: 0, perfect: true, edge: false, pvx: 0, dash: false }); } },
      charge: { text: 'uses up your charge: up to 60% longer beam', pre(R, r, c) { c.dur *= 1 + Math.min(.6, R.paddle.charge * .4); R.paddle.charge = 0; } } },
    singularity: { gravity: 'tw', infection: { hit: 1, text: 'infects everything it pulls in' }, collapse: { kill: 2, text: 'each brick it eats crushes the ones above twice' }, resonance: { feed: .06, text: 'every Resonance pulse recharges it' } },
    recall: { magnet: 'tw', charge: { text: 'balls fire off charged: first hit much harder', cast(R, r) { for (const b of fly(R).concat(R.balls.filter(b => b.slung))) b.next = Math.max(b.next, 1.6 + r * .3); } },
      swarm: { text: '+12% damage for every ball it catches', pre(R, r, c) { c.m *= 1 + .12 * Math.max(0, fly(R).length - 1); } }, echo: { text: 'refills your Echo Paddle', cast(R, r) { R.echoCharges = 1 + r; } } },
    floor: { net: 'tw', bumpers: { text: 'every bounce makes all your bumpers explode', own: { floor(R, r) { for (const k of R.bumpers || []) { k.lit = .3; S.areaDamage(R, k.x, k.y - 40, 210, .7 + r * .15, { type: 'shock', src: 'bumpers', depth: 1, proc: .3, max: 8 }); } } } },
      emergency: { text: 'gives back one Emergency Slowdown', cast(R) { R.emg = (R.emg || 0) + 1; } }, kinetic: { text: 'every bounce has full Kinetic power', own: { floor(R, r, ev) { ev.ball.next *= 1.35 + r * .15; } } } },
    fragstorm: { swarm: 'tw', splitter: { text: 'your ghost balls shatter too', pre(R, r, c) { c.ghosts = true; } }, replication: { kill: 3, text: 'bricks they break count three times' }, chain: { hit: 1, text: 'every mirror ball hit can arc lightning' } },
    shockfront: { tidal: 'tw', frost: { hit: 1, text: 'the wave chills like a ball hit' }, shockwave: { hit: 1, text: 'sets off Shockwave rings along the wall' }, fracture: { text: 'hits cracked bricks twice', own: { damage(R, r, ev) { if (ev.src !== 'shockfront' || !ev.t.alive || !ev.t.st || !ev.t.st.fract || ev.again) return; S.later(R, .12, () => { if (ev.t.alive) S.damage(R, ev.t, ev.raw * (.6 + .08 * Math.min(5, r)), { type: 'ability', src: 'fracture', depth: 2, proc: .2 }); }); } } } },
    juggernaut: { mass: 'tw', swarm: { text: 'ALL your balls plough through, not only the main one', cast(R, r) { const j = R.act && R.act.jug; if (!j) return; for (const b of fly(R)) if (b !== j.b && !(b.volley > 0)) { if (b.wreck) b.wreck0 = b.wreck; b.wreck = new Set(); b.volley = j.t; b.volleyM = .45 * j.m; } } },
      pierce: { text: 'afterwards the ball keeps piercing', own: { tick(R, r) { const j = R.act && R.act.jug; if (j && j.t < .1 && !j.pd) { j.pd = true; j.b.pierce += 4 * (.6 + r * .6) * num(R, j.b); } } } }, comet: { feed: .05, text: 'every Comet Trail burn recharges it' } },
    strings: { homing: 'tw', timing: { text: 'every rebound is Perfect while it lasts', own: { mods(R, r, m) { if (R.act && R.act.strings) m.perfectZone = 2; } } }, steering: { text: 'fills your steering completely', cast(R, r) { R.steer = 1.5 + r * .4; } }, memory: { text: 'the ball paints its path: every kill leaves an echo', own: { tick(R) { if (R.act && R.act.strings) R.counters.memT = Math.min(R.counters.memT || 0, R.realT + .25); } } } },
    wrecker: { tether: 'tw', chain: { hit: 1, text: 'the iron ball conducts: its hits arc lightning' }, kinetic: { text: 'swings hit 8% harder per rank', pre(R, r, c) { c.k *= 1 + .08 * r; } }, orbitals: { text: 'satellites circle the iron ball too', own: { damage(R, r, ev) { if (ev.src !== 'wrecker' || !tick(R, 'orbw', .1)) return; const t = S.near(R, ev.x, ev.y, 170, ev.t).filter(t => t !== ev.t); if (t.length) S.damage(R, IB.U.pick(t, R.rng), .5 + r * .15, { type: 'impact', src: 'orbitals', depth: 2, proc: .2 }); } } } },
    fusionproto: { fusion: 'tw', replication: { text: 'spawns 2 fresh balls first and fuses them in', pre(R) { const b = main(R); if (b && !b.stuck) for (let i = 0; i < 2; i++) S.spawnBall(R, b.x, b.y, { power: R.M.secondaryDmg }); } }, mass: { text: 'the fused ball starts at full weight', cast(R) { const b = main(R); if (b) b.mass = 10; } },
      gravity: { text: 'a black hole opens where the balls meet', cast(R, r, c) { const b = main(R); if (b) kit.hole(R, 'gravity', b.x, Math.min(b.y, 430), 2.5, 190, (.5 + r * .15) * c.m); } } },
    detonator: { charges: 'tw', chain: { hit: 1, text: 'blasts arc lightning to more bricks' }, mines: { kill: 2, text: 'bricks they blow up leave two mines' }, delayed: { text: 'delayed hits plant bombs too', own: { damage(R, r, ev) { const s = R.act && R.act.sticky; if (!s || ev.src !== 'delayed' || !ev.t.alive || R.ents.filter(e => e.look === 'sticky').length >= 28) return; const t = ev.t; add(R, 'sticky', { src: 'detonator', x: cx(t), y: cy(t), r: 9, life: 1e9, cap: 28, move(R, e) { if (t.alive) { e.x = cx(t); e.y = cy(t); } } }); } } } },
    hijack: { infection: 'tw', turret: { feed: .1, text: 'every Sentry Turret hit recharges it' }, conversion: { text: 'every brick that switches sides also sends out an ally', cast(R, r) { for (const t of R.bricks.filter(t => t.traitor).slice(0, 5)) (R.allies ||= []).push({ x: cx(t), y: cy(t), t: 5 + r, cd: 0 }); } },
      artillery: { text: 'calls in 6 shells on the wall', cast(R, r, c) { some(R, 6).forEach((t, i) => S.later(R, .3 + i * .15, () => S.areaDamage(R, cx(t), cy(t), 95, (.7 + r * .2) * c.m, { type: 'artillery', src: 'artillery', depth: 1, proc: .3, max: 9 }))); } } },
    quarry: { magma: 'tw', rowbreak: { hit: 1, text: 'every boulder hit shakes the whole row' }, debris: { kill: 2, text: 'bricks they smash fling twice the debris' }, overkill: { feed: .08, text: 'every Overkill jump recharges it' } },
    transmute: { catalyst: 'tw', chaos: { text: 'throws a flask of all five elements', pre(R, r, c) { c.all = true; } }, infection: { hit: 1, text: 'flasks infect everything they soak' }, poison: { text: 'already poisoned bricks are hit twice', own: { damage(R, r, ev) { if (ev.src !== 'transmute' || !ev.t.alive || !ev.t.st || !(ev.t.st.poison > .6 + r * .05)) return; S.later(R, .15, () => { if (ev.t.alive) S.damage(R, ev.t, ev.raw * .7, { type: 'poison', src: 'poison', depth: 2, proc: 0 }); }); } } } },
    replay: { recursion: 'tw', delayed: { text: 'delayed hits are recorded twice', own: { damage(R, r, ev) { const a = R.act && R.act.rec; if (a && ev.src === 'delayed' && ev.dealt > 0 && a.hits.length < 160) a.hits.push([ev.x, ev.y, ev.dealt]); } } }, combo: { text: 'every replayed hit adds 1 to your combo', own: { damage(R, r, ev) { if (ev.src === 'replay') { R.combo++; R.comboT = Math.max(R.comboT || 0, 3.5 + R.M.comboTime); R.bestCombo = Math.max(R.bestCombo, R.combo); } } } },
      timebank: { text: 'banks 4 seconds', cast(R) { R.bank = (R.bank || 0) + 4; } } },
    redline: { overdrive: 'tw', overpressure: { feed: .04, text: 'every Overpressure ring recharges it' }, combo: { text: 'your combo cannot break', own: { tick(R) { if (R.act && R.act.red && R.combo) R.comboT = Math.max(R.comboT, 1); } } }, race: { text: 'clear a level during it: +50% points', own: { levelClear(R) { if (!R.act || !R.act.red) return; const b = R.levelPoints * .5; R.points += b; R.levelPoints += b; } } } },
    pact: { reconstruct: 'tw', bloodpact: { text: '+10% damage per rank while it lasts', own: { mods(R, r, m) { if (R.act && R.act.pact) m.dmg *= 1 + .1 * r; } } }, streak: { text: 'counts as 3 more levels of Survival Streak', cast(R) { R.streak = Math.min(10, (R.streak || 0) + 3); S.recomputeMods(R); } }, executioner: { text: 'Execution also works at 30% health', own: { hit(R, r, ev) { const t = ev.t; if (R.act && R.act.pact && !ev.killed && t.alive && !t.boss && t.hp <= t.maxHp * .3) { S.damage(R, t, t.hp + 1e-9, { type: 'impact', src: 'executioner', final: true, depth: 1, proc: .5 }); IB.Bus.emit('execute', t); } } } } },
  };
  /** At most once every `sec` (real) seconds. */
  const tick = (R, k, sec) => { const c = R.counters; k = 'lk_' + k; if ((c[k] || -1) > R.realT) return false; c[k] = R.realT + sec; return true; };
  const run = (R, fam, hook, ev) => { const h = U.byId[fam].hooks && U.byId[fam].hooks[hook]; if (h) h(R, R.upg[fam] + ((R.reso && R.reso[fam]) || 0), ev); };
  for (const a of A.list) { const t = T[a.id]; a.links = Object.keys(t).map(up => t[up] === 'tw' ? { up, tw: true, text: a.twist[1] } : Object.assign({ up }, t[up])); a.partners = a.links.map(l => l.up); }

  /** Links that are live right now: [{ a: active id, l: link }]. Only actives you have equipped count. */
  function on(R) { const out = []; for (const s of R.abilities) for (const l of (A.byId[s.id] || { links: [] }).links) if (R.upg[l.up]) out.push({ a: s.id, l, s }); return out; }
  /** Links between one upgrade and the actives of this run (owned or not): for upgrade cards. */
  const forUpgrade = (R, up) => R ? R.abilities.filter(s => A.byId[s.id]).flatMap(s => A.byId[s.id].links.filter(l => l.up === up).map(l => ({ a: s.id, l }))) : [];
  const allFor = up => A.list.flatMap(a => a.links.filter(l => l.up === up).map(l => ({ a: a.id, l })));

  const own = hook => (R, r, ev) => { for (const x of R.lk || []) if (x.l.own && x.l.own[hook]) x.l.own[hook](R, R.upg[x.l.up] || 1, ev); };
  const RULES = { id: 'links', hooks: {
    damage(R, r, ev) { for (const x of R.lk || []) { const l = x.l;
      if (l.hit && ev.src === x.a && ev.t.alive && !ev.t.enemy && main(R) && tick(R, x.a + l.up, .07)) run(R, l.up, 'hit', Object.assign({}, ev, { ball: main(R), direct: true, depth: Math.max(0, ev.depth - 1), proc: Math.max(.6, ev.proc) }));
      if (l.feed && ev.src === l.up && x.s.cd > 0) x.s.cd = Math.max(0, x.s.cd - l.feed);
      if (l.own && l.own.damage) l.own.damage(R, R.upg[l.up] || 1, ev); } },
    kill(R, r, ev) { for (const x of R.lk || []) if (x.l.kill && ev.src === x.a && !ev.deep) for (let i = 1; i < x.l.kill; i++) run(R, x.l.up, 'kill', ev); },
    hit: own('hit'), mods: own('mods'), floor: own('floor'), levelClear: own('levelClear'), tick: own('tick'),
  } };
  /** Called by actives.js around every cast. */
  const pre = (R, id, c) => { for (const x of R.lk || []) if (x.a === id && x.l.pre) x.l.pre(R, R.upg[x.l.up], c); }, cast = (R, id, c) => { for (const x of R.lk || []) if (x.a === id && x.l.cast) x.l.cast(R, R.upg[x.l.up], c); };
  return { T, on, forUpgrade, allFor, RULES, pre, cast };
})();

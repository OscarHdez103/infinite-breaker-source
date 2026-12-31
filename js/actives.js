/* ACTIVES (Q / E / R).
   An active is a big, visible move you aim or time yourself. It is meant to be the centre of a build:
     · power scales with your main ball's power, Ability Power, mastery and every rank of its PARTNER upgrades (+6% each)
     · every hit carries the elements you own (fire, frost, poison, shock, corrosion)
     · owning one named upgrade adds a twist (`twist: [upgrade id, text]`)
     · each Mastery rank is +15% strength; ranks 3, 6 and 10 change what the active does (`mastery: [3, 6, 10]`)
     · the "Actives" upgrade family (upgrades.js: Echo Cast, Autocaster, Amplifier, Quick Charge, All In) changes how all of them work
   Definition: { id, name, energy, cd, cost, text, partners, twist, use(R, c), again?(R) }
     c = { k: raw damage unit, K: the same with Ability Power already in (for non-"ability" damage), m: strength without ball power, dur, size }
   Ongoing effects live in IB.Ents (cleared each level) or R.act (also cleared each level); RULES below are the shared hooks. */
IB.Abilities = (() => {
  const S = IB.Sim, C = IB.CFG, St = IB.Status, { clamp, fmt } = IB.U, add = IB.Ents.add, kit = IB.Evolutions.kit;
  const cx = t => t.x + t.w / 2, cy = t => t.y + t.h / 2, has = (R, f) => (R.upg[f] || 0) > 0;
  const wall = R => R.bricks.filter(t => t.alive && !t.indestructible);
  const live = R => R.enemies.length ? wall(R).concat(R.enemies.filter(e => e.alive)) : wall(R);   // bots included
  const hit = (R, id, t, raw, o) => S.damage(R, t, raw, Object.assign({ type: 'ability', src: id, depth: 1, proc: .5, canCrit: true }, o));
  const area = (R, id, x, y, rad, raw, max = 24) => S.areaDamage(R, x, y, rad, raw, { type: 'ability', src: id, depth: 1, proc: .4, max });
  const fly = R => R.balls.filter(b => b.alive && !b.stuck && !b.held && !b.grabbed);
  const act = R => R.act ||= {};
  /** Mastery milestone reached? Each active has its own at ranks 3, 6 and 10 (the `mastery` texts). */
  const ma = (R, id, n) => (R.M.mastery[id] || 0) >= n;

  const A = [
    { id: 'rail', name: 'Sun Lance', energy: 35, cd: 8, cost: 1800, partners: ['lance', 'charge', 'combustion', 'prism'],
      text: 'A beam of light burns upward from your paddle. Move to sweep it across the wall.', stat: c => `${(2.6 * c.dur).toFixed(1)}s beam`,
      twist: ['prism', 'splits into three beams'],
      mastery: ['the beam is 60% wider', 'the beam sets bricks on fire', 'a second beam mirrors the first'],
      use(R, c) { const w = 46 * c.size * (ma(R, 'rail', 3) ? 1.6 : 1), hot = ma(R, 'rail', 6), two = ma(R, 'rail', 10); add(R, 'lance', { src: 'rail', x: R.paddle.x, y: C.paddle.y, r: w, two, n: has(R, 'prism') ? 3 : 1, life: 2.6 * c.dur, every: .1, cap: 3,
        move(R, e) { e.x = R.paddle.x; }, pulse(R, e) { for (let m = 0; m < (two ? 2 : 1); m++) for (let i = 0; i < e.n; i++) { const x = (m ? C.W - e.x : e.x) + (i === 0 ? 0 : i === 1 ? -150 : 150), ww = (i ? .6 : 1) * e.r; for (const t of S.query(R, x - ww / 2, 0, x + ww / 2, e.y, [])) { hit(R, 'rail', t, .24 * c.k * (i ? .6 : 1), { proc: .15 }); if (hot && t.alive) St.apply(R, t, 'heat', 12); } } } }); } },
    { id: 'singularity', name: 'Black Hole', energy: 60, cd: 11, cost: 4500, partners: ['gravity', 'resonance', 'collapse', 'infection'],
      text: 'Opens in the thickest part of the wall and pulls your balls in. Every brick it eats makes it bigger, then it collapses in a blast.', stat: c => `${(3.5 * c.dur).toFixed(1)}s`,
      twist: ['gravity', 'opens two holes'],
      mastery: ['pulls from 40% further', 'the final blast is twice as strong', 'opens one more hole'],
      use(R, c) { const L = live(R); if (!L.length) return false; const spots = [];
        for (let h = 0; h < (has(R, 'gravity') ? 2 : 1) + (ma(R, 'singularity', 10) ? 1 : 0); h++) { let best = null, bn = -1; for (let i = 0; i < 18; i++) { const t = IB.U.pick(L, R.rng), n = S.near(R, cx(t), cy(t), 130).length - (spots.some(s => Math.hypot(s.x - cx(t), s.y - cy(t)) < 260) ? 99 : 0); if (n > bn || !best) { bn = n; best = t; } } spots.push({ x: cx(best), y: cy(best) }); }
        const far = ma(R, 'singularity', 3) ? 1.4 : 1, end = ma(R, 'singularity', 6) ? 2 : 1;
        for (const s of spots) add(R, 'hole', { src: 'singularity', x: s.x, y: s.y, r: 50 * c.size * far, rad: 135 * c.size * far, eaten: 0, life: 3.5 * c.dur, every: .25, cap: 4,
          move(R, e, dt) { for (const b of fly(R)) if (b.vy < 0 && IB.U.dist2(b.x, b.y, e.x, e.y) < (e.rad + 90) ** 2) S.steerBall(b, e.x, e.y, 3 * dt); },
          pulse(R, e) { for (const t of S.near(R, e.x, e.y, e.rad).slice(0, 26)) { hit(R, 'singularity', t, .3 * c.k, { proc: .15 }); if (!t.alive) { e.eaten++; e.rad = Math.min(300, e.rad + 7); e.r = e.rad * .36; } } },
          end(R, e) { area(R, 'singularity', e.x, e.y, e.rad + 40, (2 + .3 * Math.min(20, e.eaten)) * c.k * end, 40); } }); } },
    { id: 'recall', name: 'Slingshot', energy: 25, cd: 8, cost: 1200, partners: ['magnet', 'charge', 'swarm', 'echo'],
      text: 'Time slows and every ball flies to your paddle. A second later they fire in a fan, straight through bricks.', stat: (c, r = 0) => `pierces ${((r >= 3 ? 2.4 : 1.2) * c.dur).toFixed(1)}s, ×3.6 damage`,
      twist: ['magnet', 'also grabs all falling good pickups'],
      mastery: ['balls pierce for twice as long', 'fires 3 extra ghost balls', 'fires a second volley'],
      use(R, c) { const bs = fly(R); if (!bs.length) return false; act(R).sling = { t: .9, m: c.m, dur: c.dur * (ma(R, 'recall', 3) ? 2 : 1), bs, again: ma(R, 'recall', 10) }; for (const b of bs) { b.slung = true; b.serve = false; } R.time.slow = .3; R.time.slowT = .9;
        if (has(R, 'magnet')) for (const p of R.pickups) if (IB.Pickups.byId[p.id].good) { p.x = R.paddle.x; p.y = Math.max(p.y, R.paddle.y - 40); } } },
    { id: 'floor', name: 'Trampoline', energy: 45, cd: 16, cost: 1600, partners: ['net', 'emergency', 'kinetic', 'bumpers'],
      text: 'The floor becomes a trampoline: no ball can fall, and geysers shoot up into the wall. Every bounce fires another.', stat: (c, r = 0) => `${(5 * c.dur * (r >= 10 ? 2 : 1)).toFixed(1)}s`,
      twist: ['net', 'geysers are three times as wide'],
      mastery: ['two geysers at a time', 'balls hit three times as hard after a bounce', 'lasts twice as long'],
      use(R, c) { if (ma(R, 'floor', 10)) c.dur *= 2; R.floorT = 5 * c.dur; act(R).floor = c; add(R, 'tramp', { src: 'floor', x: C.W / 2, y: C.H - 8, life: 5 * c.dur, every: .55, cap: 1, pulse(R) { const L = live(R); if (L.length) for (let i = 0; i < (ma(R, 'floor', 3) ? 2 : 1); i++) geyser(R, c, cx(IB.U.pick(L, R.rng))); } }); } },
    { id: 'fragstorm', name: 'Mirror Shards', energy: 40, cd: 10, cost: 2200, partners: ['replication', 'splitter', 'fragmentation', 'swarm'],
      text: 'Every ball shatters into five mirror balls that carry all your ball effects.', stat: (c, r = 0) => `${(5 * c.dur * (r >= 10 ? 2 : 1)).toFixed(1)}s, ${Math.round(140 * c.m)}% power each`,
      twist: ['swarm', 'mirror balls last twice as long'],
      mastery: ['7 mirror balls each instead of 5', 'mirror balls fly straight through bricks', 'mirror balls last twice as long'],
      use(R, c) { const bs = fly(R).filter(b => !b.ghost).slice(0, 4); if (!bs.length) return false; const life = 5 * c.dur * (has(R, 'swarm') ? 2 : 1) * (ma(R, 'fragstorm', 10) ? 2 : 1), sp = S.ballSpeed(R), n = ma(R, 'fragstorm', 3) ? 7 : 5, thru = ma(R, 'fragstorm', 6);
        for (const b of bs) for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (i - (n - 1) / 2) * (1.6 / (n - 1)); const g = S.spawnBall(R, b.x, b.y, { power: b.power * 1.4 * c.m, ghost: true, life, src: 'fragstorm' }); if (g) { g.r *= Math.min(1.8, c.size); if (thru) { g.wreck = new Set(); g.thru = true; } g.vx = Math.cos(a) * sp; g.vy = Math.sin(a) * sp; } } } },
    { id: 'shockfront', name: 'Riptide', energy: 50, cd: 9, cost: 3500, partners: ['tidal', 'shockwave', 'frost', 'fracture'],
      text: 'A wave rolls up the arena. It tears off armor, hits every brick once, and carries falling balls back up with double damage.', stat: () => 'whole arena',
      twist: ['tidal', 'a second wave follows'],
      mastery: ['the wave freezes what it touches', 'one more wave follows', 'two more waves follow'],
      use(R, c) { const n = (has(R, 'tidal') ? 2 : 1) + (ma(R, 'shockfront', 6) ? 1 : 0) + (ma(R, 'shockfront', 10) ? 2 : 0), ice = ma(R, 'shockfront', 3); for (let i = 0; i < n; i++) add(R, 'tide', { src: 'shockfront', x: C.W / 2, y: C.paddle.y + i * 190, r: 30 * c.size, life: 4 + i, cap: 6, hit: new Set(),
        move(R, e, dt) { e.y -= 330 * dt; if (e.y < -30) e.life = 0;
          for (const b of fly(R)) if (b.vy > 0 && Math.abs(b.y - e.y) < 26) { b.vy = -Math.abs(b.vy); b.next *= 2; }
          for (const t of R.bricks.concat(R.enemies)) if (t.alive && !e.hit.has(t) && cy(t) > e.y) { e.hit.add(t); if (t.armor) t.armor = 0; hit(R, 'shockfront', t, 1.1 * c.k, { proc: .3 }); if (ice && t.alive) St.apply(R, t, 'chill', 150); } } }); } },
    { id: 'juggernaut', name: 'Juggernaut', energy: 40, cd: 13, cost: 2500, partners: ['mass', 'pierce', 'monolith', 'comet'],
      text: 'Your main ball triples in size and ploughs through everything, hitting each brick again and again.', stat: (c, r = 0) => `${((r >= 3 ? 8 : 5) * c.dur).toFixed(1)}s`,
      twist: ['mass', 'each paddle rebound shakes the 8 nearest bricks'],
      mastery: ['lasts 3 seconds longer', 'every brick it hits shakes the ones around it', 'ends in a huge blast'],
      use(R, c) { const b = R.balls.find(b => b.main && !b.stuck) || fly(R)[0]; if (!b) return false; const s = act(R).jug, T = (ma(R, 'juggernaut', 3) ? 8 : 5) * c.dur; if (s && s.b === b) s.t += T; else { act(R).jug = { t: T, b, m: c.m, k: c.k, r0: b.r, had: b.wreck, h: 0 }; b.r = Math.min(56, b.r * 3 * c.size); b.wreck = new Set(); } } },
    { id: 'strings', name: 'Puppet Strings', energy: 40, cd: 12, cost: 2600, partners: ['steering', 'homing', 'timing', 'memory'],
      text: 'Your main ball follows your paddle left and right while it cuts through bricks. You steer it directly.', stat: (c, r = 0) => `${((r >= 3 ? 9 : 6) * c.dur).toFixed(1)}s`,
      twist: ['homing', 'all your balls are on strings'],
      mastery: ['lasts 3 seconds longer', 'every paddle rebound fires 6 homing bolts', 'the ball hits twice as hard'],
      use(R, c) { act(R).strings = { t: (ma(R, 'strings', 3) ? 9 : 6) * c.dur, m: c.m, k: c.K }; add(R, 'strings', { src: 'strings', x: 0, y: 0, life: 1e9, cap: 1, move(R, e) { if (!act(R).strings) e.life = 0; } }); } },
    { id: 'wrecker', name: 'Wrecking Ball', energy: 45, cd: 14, cost: 3000, partners: ['fusion', 'tether', 'kinetic', 'orbitals'],
      text: 'A huge iron ball hangs in the wall on a chain from your paddle. Swing it: the faster it moves, the harder it hits.', stat: c => `${(7 * c.dur).toFixed(1)}s`,
      twist: ['tether', 'the chain cuts bricks too'],
      mastery: ['the iron ball is 40% bigger', 'fast swings shake the whole area', 'a second iron ball swings the other way'],
      use(R, c) { const L = live(R); const y0 = L.length ? L.reduce((a, t) => a + cy(t), 0) / L.length : 240; const chain = has(R, 'tether'), big = ma(R, 'wrecker', 3) ? 1.4 : 1, quake = ma(R, 'wrecker', 6);
        for (const side of ma(R, 'wrecker', 10) ? [1, -1] : [1]) add(R, 'wrecker', { src: 'wrecker', x: R.paddle.x, y: C.paddle.y - 60, vx: 0, r: 40 * c.size * big, life: 7 * c.dur, every: .16, cap: side < 0 ? 4 : 3,
          move(R, e, dt) { const p = R.paddle; e.vx += (((side > 0 ? p.x : C.W - p.x) - e.x) * 16 - e.vx * 1.1) * dt; e.x += e.vx * dt; if (e.x < e.r) { e.x = e.r; e.vx = Math.abs(e.vx); } if (e.x > C.W - e.r) { e.x = C.W - e.r; e.vx = -Math.abs(e.vx); } e.y += (y0 + Math.sin(e.age * 1.7) * 90 - e.y) * Math.min(1, dt * 3); },
          pulse(R, e) { const v = .5 + Math.min(1.6, Math.abs(e.vx) / 700); for (const t of S.near(R, e.x, e.y, e.r + 46).slice(0, 9)) hit(R, 'wrecker', t, .75 * c.k * v, { proc: .25 }); if (quake && Math.abs(e.vx) > 500) area(R, 'wrecker', e.x, e.y, 190 * c.size, .3 * c.k * v, 14);
            if (chain) for (const t of live(R)) if (segRect(R.paddle.x, R.paddle.y, e.x, e.y, t)) hit(R, 'wrecker', t, .25 * c.k, { proc: .1 }); } }); } },
    { id: 'fusionproto', name: 'Fusion', energy: 35, cd: 8, cost: 3000, partners: ['fusion', 'replication', 'mass', 'gravity'],
      text: 'Fuses all your balls into one big ball that keeps their power this level. On its way up it bursts straight through bricks. With one ball, it splits into 4 first.', stat: (c, r = 0) => `keeps ${r >= 3 ? 100 : 80}% of each ball, ×3.6 burst`,
      twist: ['fusion', 'the fused ball gets its power twice'],
      mastery: ['keeps all the power of every ball', 'splits into 7 balls instead of 4', 'the burst through the wall lasts three times as long'],
      use(R, c) { const m = R.balls.find(b => b.main && b.alive) || R.balls[0]; if (!m || m.stuck) return false; const L = R.balls.filter(b => b !== m && b.alive && !b.stuck);
        if (!L.length) { const sp = S.ballSpeed(R); for (const a of ma(R, 'fusionproto', 6) ? [-.8, -.5, -.2, .2, .5, .8] : [-.7, .35, .7]) { const g = S.spawnBall(R, m.x, m.y, { power: R.M.secondaryDmg }); if (g) { g.vx = Math.sin(a) * sp; g.vy = -Math.cos(a) * sp; } } IB.Bus.emit('volley', { x: m.x, y: m.y }); return true; }
        const k = (ma(R, 'fusionproto', 3) ? 1 : .8) * c.m ** .75 * (has(R, 'fusion') ? 2 : 1); for (const b of L) { add(R, 'fuseline', { src: 'fusionproto', x: b.x, y: b.y, r: b.r, life: .35, cap: 20, m }); m.power += b.power * k; b.alive = false; b.fusedAway = true; }
        m.r = Math.min(44, m.r + 2 + L.length); { /* keeps flying exactly where it was going */ if (m.wreck) m.wreck0 = m.wreck; m.wreck = new Set(); m.volley = 1.4 * (ma(R, 'fusionproto', 10) ? 3 : 1); m.volleyM = c.m; m.volleyUp = true; }
        area(R, 'fusionproto', m.x, m.y, 150 * c.size, (2 + L.length * .6) * c.k, 24); IB.Bus.emit('fuse', { x: m.x, y: m.y }); IB.Bus.emit('blast', { x: m.x, y: m.y, rad: 150, type: 'shock' }); } },
    { id: 'detonator', name: 'Sticky Bombs', energy: 40, cd: 10, cost: 1500, partners: ['charges', 'delayed', 'mines', 'chain'],
      text: 'For 5 seconds every ball hit leaves a bomb. Press again to blow them all up at once: the more bombs, the bigger each blast.', stat: (c, r = 0) => `blast ${Math.round(280 * c.m)}%, +${r >= 6 ? 10 : 5}% per bomb`,
      twist: ['charges', 'sets off all your planted charges too'],
      mastery: ['blasts are 35% wider', '+10% blast per bomb instead of +5%', 'after the blast, bombs stick for 3 more seconds'],
      again(R) { const s = act(R).sticky; if (!s) return false; boom(R); return true; },
      use(R, c) { act(R).sticky = { t: 5 * c.dur, c }; } },
    { id: 'hijack', name: 'Turncoats', energy: 45, cd: 13, cost: 2800, partners: ['conversion', 'turret', 'artillery', 'infection'],
      text: 'The 4 toughest bricks switch sides. They shoot their neighbours, then blow themselves up.', stat: c => `${(5 * c.dur).toFixed(1)}s of fire`,
      twist: ['infection', 'each explosion turns one more brick'],
      mastery: ['turns 6 bricks instead of 4', 'they shoot twice as fast', 'their final explosions are three times as strong'],
      use(R, c) { const ts = wall(R).filter(t => !t.boss && !t.traitor).sort((a, b) => b.hp - a.hp).slice(0, Math.round((ma(R, 'hijack', 3) ? 6 : 4) * c.size)); for (const t of ts) turn(R, c, t, 0); return ts.length > 0; } },
    { id: 'quarry', name: 'Brickthrower', energy: 40, cd: 9, cost: 2400, partners: ['debris', 'collapse', 'magma', 'overkill'],
      text: 'Rips bricks out of the back row, where your ball rarely gets, and hurls them down through the wall.', stat: (c, r = 0) => `${Math.round((r >= 3 ? 8 : 5) * c.size)} boulders`,
      twist: ['magma', 'boulders leave burning pools'],
      mastery: ['throws 8 boulders instead of 5', 'torn-out bricks are destroyed', 'a second rain of boulders follows'],
      use(R, c) { const L = wall(R).filter(t => !t.boss); if (!L.length) return kit.boulder(R, 'quarry', C.W / 2, 60, 2 * c.K), true; const ts = L.sort((a, b) => a.y - b.y || R.rng() - .5).slice(0, 14);
        const n = Math.round((ma(R, 'quarry', 3) ? 8 : 5) * c.size), rip = ma(R, 'quarry', 6) ? 1.01 : .5, throwAll = (list, d0) => list.forEach((t, i) => S.later(R, d0 + i * .12, () => { if (t.alive) S.damage(R, t, t.hp * rip, { type: 'ability', src: 'quarry', final: true, depth: 2 }); kit.boulder(R, 'quarry', cx(t), cy(t), 1.3 * c.K, { cap: 16 }); if (has(R, 'magma')) kit.pool(R, 'quarry', cx(t), cy(t) + 60, 3, 70, .5 * c.K, 'fire'); }));
        IB.U.shuffle(ts, R.rng); throwAll(ts.slice(0, n), 0); if (ma(R, 'quarry', 10)) throwAll(ts.slice(0, n), 1.4); } },
    { id: 'transmute', name: 'Alchemy', energy: 55, cd: 11, cost: 4500, partners: ['catalyst', 'chaos', 'poison', 'corrosion'],
      text: 'Throws one flask for every element you own. Each one soaks a big area at full strength. With no elements, it throws a random one.', stat: (c, r = 0) => `radius ${IB.U.bw(120 * c.size * (r >= 3 ? 1.35 : 1))}`,
      twist: ['catalyst', 'throws two flasks per element'],
      mastery: ['flasks soak a 35% larger area', 'throws one extra random flask', 'throws everything twice'],
      use(R, c) { const own = ELEMS.filter(e => has(R, e.fam)), list = own.length ? own.slice() : [IB.U.pick(ELEMS, R.rng)], L = live(R), rad = 120 * c.size * (ma(R, 'transmute', 3) ? 1.35 : 1); if (!L.length) return false; let n = 0; if (ma(R, 'transmute', 6)) list.push(IB.U.pick(ELEMS, R.rng));
        for (const el of list) for (let j = 0; j < (has(R, 'catalyst') ? 2 : 1) * (ma(R, 'transmute', 10) ? 2 : 1); j++) { const t = IB.U.pick(L, R.rng); add(R, 'flask', { src: 'transmute', x: R.paddle.x, y: C.paddle.y - 20, x0: R.paddle.x, tx: cx(t), ty: cy(t), col: el.col, r: 12, life: .55 + n++ * .1, cap: 24,
          move(R, e) { const k = 1 - e.life / e.max; e.x = e.x0 + (e.tx - e.x0) * k; e.y = C.paddle.y - 20 + (e.ty - C.paddle.y + 20) * k - Math.sin(k * 3.14) * 90; },
          end(R, e) { for (const b of S.near(R, e.tx, e.ty, rad)) { el.full(R, b); hit(R, 'transmute', b, 4 * c.k, { proc: .3, element: el.el }); } IB.Bus.emit('blast', { x: e.tx, y: e.ty, rad, type: 'explosion' }); if (el.pool) kit.pool(R, 'transmute', e.tx, e.ty, 3 * c.dur, rad * .7, .5 * c.K, el.pool); } }); } } },
    { id: 'replay', name: 'Instant Replay', energy: 50, cd: 12, cost: 3000, partners: ['recursion', 'delayed', 'echo', 'timebank'],
      text: 'Records all your damage for 6 seconds, then plays it back all at once on whatever is still standing.', stat: (c, r = 0) => `replays ${Math.round(900 * c.m * (r >= 6 ? 1.5 : 1))}%`,
      twist: ['recursion', 'plays back twice (second time at half strength)'],
      mastery: ['records for 3 seconds longer', 'replays half as much again', 'plays back one more time'],
      use(R, c) { if (act(R).rec) return false; const T = (ma(R, 'replay', 3) ? 9 : 6) * c.dur; act(R).rec = { t: T, max: T, m: c.m * (ma(R, 'replay', 6) ? 1.5 : 1), hits: [], n: 0 }; add(R, 'reel', { src: 'replay', x: C.W / 2, y: 60, life: T, cap: 1 }); } },
    { id: 'redline', name: 'Redline', energy: 35, cd: 14, cost: 3500, partners: ['overdrive', 'overpressure', 'race', 'borrowed'],
      text: 'Game speed jumps up and all your damage is ×5 until it ends. Can you keep up?', stat: (c, r = 0) => `${((r >= 3 ? 12 : 8) * c.dur).toFixed(1)}s`,
      twist: ['overdrive', 'every kill adds 0.15s'],
      mastery: ['lasts 4 seconds longer', 'damage ×8 instead of ×5', 'the game no longer speeds up'],
      use(R, c) { const s = act(R).red, T = (ma(R, 'redline', 3) ? 12 : 8) * c.dur, up = ma(R, 'redline', 10) ? 0 : 38; if (s) s.t += T; else { act(R).red = { t: T, back: up, m: c.m, ext: 6, x: ma(R, 'redline', 6) ? 7 : 4 }; R.time.t += up; } } },
    { id: 'pact', name: 'Blood Price', energy: 0, cd: 30, cost: 4000, partners: ['bloodpact', 'lastball', 'streak', 'reconstruct'],
      text: 'Costs 1 life. Every brick loses half its health, and you deal triple damage for the rest of the level. Once per level, never your last life.', stat: () => 'costs 1 life',
      twist: ['reconstruct', '30 kills this level win the life back'],
      mastery: ['bricks lose 75% of their health', 'damage ×4 instead of ×3', 'clearing the level gives the life back'],
      use(R, c) { if (R.lives < 2 || act(R).pact) return false; R.lives--; act(R).pact = { kills: 0, x: (ma(R, 'pact', 6) ? 4 : 3) * c.m ** .3 }; IB.Bus.emit('wave', {}); IB.Bus.emit('bloodPrice', {});
        for (const t of live(R)) S.damage(R, t, t.hp * (t.boss ? .15 : ma(R, 'pact', 3) ? .75 : .5), { type: 'ability', src: 'pact', final: true, depth: 2 }); } },
  ];
  const byId = {}; for (const a of A) byId[a.id] = a;
  /* Actives that were replaced on 2026-12-29: old saves keep what they paid for as the new one in the same spot. */
  const MIGRATE = { release: 'strings', counter: 'quarry', overclock: 'redline', bountymark: 'hijack', timefield: 'replay', storm: 'pact', overstrike: 'juggernaut' };

  const ELEMS = [
    { fam: 'combustion', el: 'fire', col: '#d9622a', pool: 'fire', on: (R, t) => St.apply(R, t, 'heat', 30), full: (R, t) => St.apply(R, t, 'heat', 150) },
    { fam: 'frost', el: 'frost', col: '#9cc4d8', pool: 'frost', on: (R, t) => St.apply(R, t, 'chill', 30), full: (R, t) => St.apply(R, t, 'chill', 150) },
    { fam: 'poison', el: 'poison', col: '#8fa344', on: (R, t, r) => St.apply(R, t, 'poison', .15 + .05 * r), full: (R, t, r) => St.apply(R, t, 'poison', 1 + .2 * (r || 1)) },
    { fam: 'corrosion', el: 'corrode', col: '#b07a3c', on: (R, t) => St.apply(R, t, 'corrode', 1), full: (R, t) => St.apply(R, t, 'corrode', 3, { strip: 9 }) },
    { fam: 'chain', el: 'shock', col: '#e8dca0', on: (R, t) => { const n = S.near(R, cx(t), cy(t), 170, t)[0]; if (n) IB.Bus.emit('arc', { x1: cx(t), y1: cy(t), x2: cx(n), y2: cy(n) }), S.damage(R, n, .3, { type: 'shock', src: 'chain', depth: 3, proc: 0, element: 'shock', noProc: true }); }, full: (R, t) => { ELEMS[4].on(R, t); } },
  ];
  function turn(R, c, t, gen) { t.traitor = true; add(R, 'traitor', { src: 'hijack', t, x: cx(t), y: cy(t), w: t.w, h: t.h, life: 5 * c.dur * (gen ? .5 : 1) + R.rng() * .5, every: ma(R, 'hijack', 6) ? .25 : .5, cap: 14,
    move(R, e) { e.x = cx(t); e.y = cy(t); if (!t.alive) e.life = Math.min(e.life, .01); },
    pulse(R, e) { const n = S.near(R, e.x, e.y, 330, t).find(x => !x.traitor); if (!n) return; IB.Bus.emit('intercept', { x1: e.x, y1: e.y, x2: cx(n), y2: cy(n) }); hit(R, 'hijack', n, .55 * c.k, { proc: .25 }); },
    end(R, e) { t.traitor = false; if (t.alive) S.damage(R, t, t.hp * .7, { type: 'ability', src: 'hijack', final: true, depth: 2 }); area(R, 'hijack', e.x, e.y, 135 * c.size, 1.8 * c.k * (ma(R, 'hijack', 10) ? 3 : 1), 12); if (gen < 1 && has(R, 'infection')) { const n = S.near(R, e.x, e.y, 260, t).find(x => !x.traitor && !x.boss && !x.enemy); if (n) turn(R, c, n, 1); } } }); }
  function boom(R) { const s = act(R).sticky; if (!s) return; act(R).sticky = null; const L = R.ents.filter(e => e.look === 'sticky'), k = (1 + (ma(R, 'detonator', 6) ? .1 : .05) * L.length) * s.c.k, wide = ma(R, 'detonator', 3) ? 1.35 : 1; if (ma(R, 'detonator', 10) && !s.last) S.later(R, 1.1, () => { if (!act(R).sticky) act(R).sticky = { t: 3 * s.c.dur, c: s.c, last: true }; });
    L.forEach((e, i) => { e.life = 1e9; S.later(R, i * .035, () => { e.life = 0; area(R, 'detonator', e.x, e.y, 92 * s.c.size * wide, 2.8 * k, 10); }); });
    if (has(R, 'charges')) for (const t of R.bricks) if (t.alive && t.st && t.st.charges) S.later(R, .1, () => IB.Upgrades.detonate(R, t, s.c.K, 'detonator')); }
  function geyser(R, c, x) { const w = 60 * c.size * (has(R, 'net') ? 3 : 1); add(R, 'geyser', { src: 'floor', x, y: C.H, r: w / 2, life: .5, cap: 8 }); for (const t of S.query(R, x - w / 2, 0, x + w / 2, C.H, [])) hit(R, 'floor', t, c.k); }
  function endJug(R) { const s = act(R).jug; if (!s) return; if (s.b.alive && ma(R, 'juggernaut', 10)) { area(R, 'juggernaut', s.b.x, s.b.y, 260, 8 * s.k, 40); IB.Bus.emit('blast', { x: s.b.x, y: s.b.y, rad: 260, type: 'explosion' }); } s.b.r = s.r0; s.b.wreck = s.had; R.act.jug = null; }

  /* ── shared rules: one definition with hooks, added to every run by sim.js rebuildHooks ── */
  const RULES = { id: 'actives', hooks: {
    levelStart(R) { R.act = {}; },
    levelClear(R) { if (R.act && R.act.pact && ma(R, 'pact', 10)) { R.lives = Math.min(C.maxLives, R.lives + 1); IB.Bus.emit('lifeGained', {}); } },
    lifeLost(R) { const a = act(R); a.jug = a.strings = a.sling = null; if (a.red) { R.act.red = null; } },
    mods(R, r, m) { const a = R.act; if (!a) return; if (a.red) m.dmg *= 1 + a.red.x * Math.min(4, a.red.m ** .5); if (a.pact) m.dmg *= a.pact.x; },
    preHit(R, r, ev) { const a = R.act; if (!a) return; const b = ev.ball; if (a.jug && b === a.jug.b) ev.raw *= 2.6 * a.jug.m; else if (b.volley > 0) ev.raw *= 3.6 * b.volleyM; else if (a.strings && b.strung) ev.raw *= 3.2 * a.strings.m * (ma(R, 'strings', 10) ? 2 : 1); },
    hit(R, r, ev) { const a = R.act; if (!a || !ev.ball) return; if (a.jug && a.jug.b === ev.ball && ma(R, 'juggernaut', 6)) area(R, 'juggernaut', ev.x, ev.y, 100, .9 * a.jug.k, 7);
      if (!a.sticky) return; if (R.ents.filter(e => e.look === 'sticky').length < 28) { const t = ev.t, dx = ev.x - t.x, dy = ev.y - t.y; add(R, 'sticky', { src: 'detonator', x: ev.x, y: ev.y, r: 9, life: 1e9, cap: 28, move(R, e) { if (t.alive) { e.x = t.x + dx; e.y = t.y + dy; } } }); } },
    damage(R, r, ev) { const a = R.act; if (!a) return;
      if (byId[ev.src]) {   // a hit made by an active: carries your elements
        if (R.rng() < .3 * Math.min(1, ev.proc * 2 + .3)) for (const e of ELEMS) if (R.upg[e.fam]) e.on(R, ev.t, R.upg[e.fam]);
      }
      const rec = a.rec; if (rec && ev.src !== 'replay' && ev.dealt > 0) { if (rec.hits.length < 160) rec.hits.push([ev.x, ev.y, ev.dealt]); else rec.hits[rec.n++ % 160][2] += ev.dealt; } },
    kill(R, r, ev) { const a = R.act; if (!a) return; if (a.red && has(R, 'overdrive') && a.red.ext > 0) { a.red.t += .15; a.red.ext -= .15; }
      if (a.pact && has(R, 'reconstruct') && ++a.pact.kills === 30) { R.lives = Math.min(C.maxLives, R.lives + 1); IB.Bus.emit('lifeGained', {}); } },
    floor(R, r, ev) { const c = act(R).floor; if (!c) return; ev.ball.next *= ma(R, 'floor', 6) ? 3 : 1.6; geyser(R, c, ev.ball.x); },
    paddle(R, r, ev) { const a = R.act; if (!a) return; if (ev.ball.wreck && (ev.ball.thru || ev.ball.volley > 0)) ev.ball.wreck = new Set(); if (a.strings && ev.ball.strung && ma(R, 'strings', 6)) for (let i = 0; i < 6; i++) S.later(R, i * .05, () => kit.bolt(R, R.paddle.x + (i - 2.5) * 16, R.paddle.y - 14, .8 * a.strings?.k || 1, 'strings')); if (a.jug && a.jug.b === ev.ball && has(R, 'mass')) for (const t of S.near(R, ev.ball.x, ev.ball.y, 900).slice(0, 8)) hit(R, 'juggernaut', t, 1.2 * a.jug.k); },
    tick(R, r, dt) { const a = R.act; if (!a) return; const rdt = R.rdt || dt;
      for (const b of R.balls) if (b.volley > 0) { if (!b.volleyUp || b.vy < 0) b.volley -= dt; if (b.volley <= 0) { b.wreck = b.wreck0 || null; b.wreck0 = null; b.volleyUp = false; } }
      if (a.sling) { const s = a.sling, p = R.paddle, bs = s.bs.filter(b => b.alive); s.t -= rdt; const n = bs.length;
        bs.forEach((b, i) => { const an = -Math.PI / 2 + (i - (n - 1) / 2) * Math.min(.35, 2 / Math.max(1, n)); const tx = p.x + Math.cos(an) * 60, ty = p.y + Math.sin(an) * 44 - 8, k = Math.min(1, rdt * 14); b.x += (tx - b.x) * k; b.y += (ty - b.y) * k; b.x = clamp(b.x, b.r, C.W - b.r); });
        if (s.t <= 0) { const sp = S.ballSpeed(R) * 1.15; bs.forEach((b, i) => { b.slung = false; const an = -Math.PI / 2 + (i - (n - 1) / 2) * Math.min(.3, 1.8 / Math.max(1, n)) + (n === 1 ? (R.rng() - .5) * .3 : 0); b.vx = Math.cos(an) * sp; b.vy = Math.sin(an) * sp; if (b.wreck) b.wreck0 = b.wreck; b.wreck = new Set(); b.volley = 1.2 * s.dur; b.volleyM = s.m; }); a.sling = null; IB.Bus.emit('volley', { x: p.x, y: p.y });
          if (ma(R, 'recall', 6)) for (const an of [-.5, 0, .5]) kit.ghost(R, p.x, p.y - 30, 4, 1.2 * s.m, 'recall', -Math.PI / 2 + an);
          if (s.again) S.later(R, 1.3 * s.dur, () => { const bs = fly(R); if (!bs.length || act(R).sling) return; act(R).sling = { ...s, t: .6, bs, again: false }; for (const b of bs) b.slung = true; R.time.slow = .3; R.time.slowT = .6; }); } }
      if (a.jug) { const s = a.jug; s.t -= dt; s.h += dt; if (s.h > .3) { s.h = 0; s.b.wreck = new Set(); } if (s.t <= 0 || !s.b.alive) endJug(R); }
      if (a.strings) { const s = a.strings; s.t -= dt; const all = has(R, 'homing'), sp = S.ballSpeed(R); let any = false;
        for (const b of R.balls) { const on = s.t > 0 && b.alive && !b.stuck && !b.held && !b.slung && (all || b.main); if (on) { any = true; if (!b.strung) { b.strung = true; b.wreck1 = b.wreck; b.wreck = new Set(); b.swY = b.vy; } if (b.swY * b.vy < 0) { b.swY = b.vy; b.wreck = new Set(); }
            const vx = clamp((R.paddle.x - b.x) * 7, -sp * .85, sp * .85); b.vx += (vx - b.vx) * Math.min(1, dt * 10); b.vy = Math.sign(b.vy || -1) * Math.sqrt(Math.max(sp * sp * .2, sp * sp - b.vx * b.vx)); }
          else if (b.strung) { b.strung = false; b.wreck = b.wreck1 || null; } }
        if (s.t <= 0) a.strings = null; }
      if (a.sticky) { a.sticky.t -= dt; if (a.sticky.t <= 0) boom(R); }
      if (a.red) { a.red.t -= rdt; if (a.red.t <= 0) { S.relieve(R, a.red.back); a.red = null; } }
      if (a.rec) { a.rec.t -= dt; if (a.rec.t <= 0) { const rec = a.rec; a.rec = null; for (let p = 0; p < (has(R, 'recursion') ? 2 : 1) + (ma(R, 'replay', 10) ? 1 : 0); p++) rec.hits.forEach(([x, y, d], i) => S.later(R, p * 1.1 + i / rec.hits.length * .8, () => { const t = S.near(R, x, y, 190)[0] || S.nearest(R, x, y); if (!t) return; if (i % 3 === 0) IB.Bus.emit('beat', { x: cx(t), y: cy(t) }); S.damage(R, t, d * 9 * rec.m * (p ? .5 : 1), { type: 'ability', src: 'replay', final: true, depth: 2 }); })); } }
    },
  } };

  /* ── power, cost, casting ── */
  const partnerRanks = (R, id) => byId[id].partners.reduce((a, f) => a + (R.upg[f] || 0), 0);
  function ctxOf(R, id, k = 1) {
    const ms = R.M.mastery[id] || 0, amp = R.upg.amplifier || 0, ball = R.balls.find(b => b.main && b.alive), pow = Math.max(1, ball ? ball.power : 1);
    const m = k * masteryPow(ms) * (1 + Math.min(3, .06 * partnerRanks(R, id))) * (R.mod.ability || 1);
    return { k: m * pow, K: m * pow * R.M.abilityPower, m, dur: 1 + .15 * amp, size: Math.min(3, 1 + .1 * amp) };
  }
  const make = (R, id) => ({ id, cd: 0 });
  const quick = R => { const q = R.upg.quickcharge || 0; return { cost: Math.max(.35, .94 ** q), cd: Math.max(.3, .91 ** q) * (R.M.fastActives || 1) }; };
  const costOf = (R, id) => Math.round(byId[id].energy * (R.M.overload ? .75 : 1) * quick(R).cost * (R.M.abilityCost || 1));
  const cdOf = (R, id) => Math.max(1, byId[id].cd * (1 - Math.min(.4, R.M.cdr)) * quick(R).cd);
  const usable = (R, a) => { const d = byId[a.id]; if (d.again && R.act && R.act.sticky) return true; return a.cd <= 0 && R.energy >= costOf(R, a.id) && !(a.id === 'pact' && (R.lives < 2 || (R.act && R.act.pact))); };
  function use(R, slot) {
    const a = R.abilities[slot]; if (!a || R.state !== 'play') return false;
    const d = byId[a.id]; if (!d) return false;
    if (d.again && d.again(R)) { IB.Bus.emit('ability', { id: a.id, slot }); return true; }
    const cost = costOf(R, a.id);
    if (!usable(R, a)) { IB.Bus.emit('abilityDenied', { slot }); return false; }
    const c = ctxOf(R, a.id); let spend = cost;
    if (R.upg.allin && R.energy > cost) { const x = 1 + allIn(R.upg.allin) * (R.energy - cost); c.k *= x; c.K *= x; c.m *= x; spend = R.energy; }
    if (d.use(R, c) === false) { IB.Bus.emit('abilityDenied', { slot }); return false; }
    R.energy = Math.max(0, R.energy - spend); a.cd = cdOf(R, a.id); R.lastCast = { id: a.id, t: R.realT };
    R.stats.abilities = (R.stats.abilities || 0) + 1;
    const er = R.upg.echocast || 0, reps = (er ? er >= 5 ? 2 : 1 : 0) + (R.M.cross.echoAbil ? 1 : 0);
    if (a.id !== 'pact') for (let i = 1; i <= reps; i++) S.later(R, 1.2 * i, () => free(R, a.id, er ? echoPow(er) : .5));
    S.run(R, 'ability', { id: a.id, spend });
    IB.Bus.emit('ability', { id: a.id, slot });
    return true;
  }
  /** Cast without paying: echoes, autocasts and evolutions. `id` null = a random one you own. */
  function free(R, id, k) { if (R.state !== 'play') return false; if (!id) { const own = R.abilities.filter(a => a.id !== 'pact'); if (!own.length) return false; id = own[Math.floor(R.rng() * own.length)].id; } const c = ctxOf(R, id, k); if (byId[id].use(R, c) === false) return false; IB.Bus.emit('ability', { id, auto: true }); return true; }
  const echoPow = r => Math.min(1.5, .25 + .08 * r), allIn = r => .006 + .006 * r;
  const masteryPow = r => 1.15 ** r, STEPS = [3, 6, 10];
  /** What mastery rank r gives: strength, then the milestones reached and the next one. */
  for (const a of A) a.masteryText = r => { const got = a.mastery.filter((_, i) => r >= STEPS[i]), n = STEPS.findIndex(x => r < x); return `Strength ×${fmt(masteryPow(r), 2)}.${got.map(x => ` ${x[0].toUpperCase() + x.slice(1)}.`).join('')}${n >= 0 ? ` (Rank ${STEPS[n]}: ${a.mastery[n]}.)` : ''}`; };
  IB.Meta.addAbilityNodes(A); IB.Meta.index();
  /** Give an active: into a free slot, or in place of the last one. It joins this run's collection, so it can be swapped in the Build screen. */
  function give(R, id) { if (!R.M.abilities.includes(id)) R.M.abilities.push(id); if (R.abilities.some(a => a.id === id)) return; if (R.abilities.length < R.M.slots) R.abilities.push(make(R, id)); else R.abilities[R.abilities.length - 1] = make(R, id); IB.Bus.emit('newActive', { id }); }
  /** Special cards added to a normal draft: choose your active after the first level, and one more offer after each boss. */
  function extend(R, o = {}) {
    if (!R.cards) return;
    if (R.abilities.length < R.M.slots && !R.activeOffered) { R.activeOffered = true; R.normalCards = R.cards; const own = R.M.abilities.filter(id => !R.abilities.some(a => a.id === id)), p = IB.U.shuffle(pool(R), R.rng); const ids = [...new Set([...IB.U.shuffle(own.slice(), R.rng).slice(0, 1), ...p])].slice(0, 3); R.cards = ids.map(id => ({ kind: 'active', id })); R.draftsLeft++; return; }
    if (o.boss && R.abilities.length) { const id = IB.U.pick(pool(R), R.rng); if (id) R.cards.push({ kind: 'active', id }); }
  }
  const pool = R => A.map(a => a.id).filter(id => !R.abilities.some(a => a.id === id));
  return { list: A, byId, make, use, usable, costOf, cdOf, ctxOf, partnerRanks, free, echoPow, allIn, extend, RULES, MIGRATE, ELEMS, give, pool, masteryPow, STEPS };
})();


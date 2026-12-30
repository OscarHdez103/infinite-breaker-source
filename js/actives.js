/* ACTIVES (Q / E / R) and GEARS.
   An active is a big, visible move you aim or time yourself. It is meant to be the centre of a build:
     · power scales with your main ball's power, Ability Power, mastery and every rank of its PARTNER upgrades (+6% each)
     · every hit carries the elements you own (fire, frost, poison, shock, corrosion)
     · owning one named upgrade adds a twist (`twist: [upgrade id, text]`)
     · Gears found in runs change HOW it works, and stack without limit
   Definition: { id, name, energy, cd, cost, text, partners, twist, use(R, c), again?(R) }
     c = { k: raw damage unit, K: the same with Ability Power already in (for non-"ability" damage), m: strength without ball power, dur, size }
   Ongoing effects live in IB.Ents (cleared each level) or R.act (also cleared each level); RULES below are the shared hooks. */
IB.Abilities = (() => {
  const S = IB.Sim, C = IB.CFG, St = IB.Status, { clamp, fmt } = IB.U, add = IB.Ents.add, kit = IB.Evolutions.kit;
  const cx = t => t.x + t.w / 2, cy = t => t.y + t.h / 2, has = (R, f) => (R.upg[f] || 0) > 0;
  const live = R => R.bricks.filter(t => t.alive && !t.indestructible);
  const hit = (R, id, t, raw, o) => S.damage(R, t, raw, Object.assign({ type: 'ability', src: id, depth: 1, proc: .5, canCrit: true }, o));
  const area = (R, id, x, y, rad, raw, max = 24) => S.areaDamage(R, x, y, rad, raw, { type: 'ability', src: id, depth: 1, proc: .4, max });
  const fly = R => R.balls.filter(b => b.alive && !b.stuck && !b.held && !b.grabbed);
  const act = R => R.act ||= {};

  const A = [
    { id: 'rail', name: 'Sun Lance', energy: 35, cd: 8, cost: 400, partners: ['lance', 'charge', 'combustion', 'prism'],
      text: 'A beam of light burns upward from your paddle. Move to sweep it across the wall.', stat: c => `${(2.6 * c.dur).toFixed(1)}s beam`,
      twist: ['prism', 'splits into three beams'],
      use(R, c) { const w = 46 * c.size; add(R, 'lance', { src: 'rail', x: R.paddle.x, y: C.paddle.y, r: w, n: has(R, 'prism') ? 3 : 1, life: 2.6 * c.dur, every: .1, cap: 3,
        move(R, e) { e.x = R.paddle.x; }, pulse(R, e) { for (let i = 0; i < e.n; i++) { const x = e.x + (i === 0 ? 0 : i === 1 ? -150 : 150), ww = (i ? .6 : 1) * e.r; for (const t of S.query(R, x - ww / 2, 0, x + ww / 2, e.y, [])) hit(R, 'rail', t, .24 * c.k * (i ? .6 : 1), { proc: .15 }); } } }); } },
    { id: 'singularity', name: 'Black Hole', energy: 60, cd: 11, cost: 900, partners: ['gravity', 'resonance', 'collapse', 'infection'],
      text: 'Opens in the thickest part of the wall and pulls your balls in. Every brick it eats makes it bigger, then it collapses in a blast.', stat: c => `${(3.5 * c.dur).toFixed(1)}s`,
      twist: ['gravity', 'opens two holes'],
      use(R, c) { const L = live(R); if (!L.length) return false; const spots = [];
        for (let h = 0; h < (has(R, 'gravity') ? 2 : 1); h++) { let best = null, bn = -1; for (let i = 0; i < 18; i++) { const t = IB.U.pick(L, R.rng), n = S.near(R, cx(t), cy(t), 130).length - (spots.some(s => Math.hypot(s.x - cx(t), s.y - cy(t)) < 260) ? 99 : 0); if (n > bn || !best) { bn = n; best = t; } } spots.push({ x: cx(best), y: cy(best) }); }
        for (const s of spots) add(R, 'hole', { src: 'singularity', x: s.x, y: s.y, r: 50 * c.size, rad: 135 * c.size, eaten: 0, life: 3.5 * c.dur, every: .25, cap: 4,
          move(R, e, dt) { for (const b of fly(R)) if (b.vy < 0 && IB.U.dist2(b.x, b.y, e.x, e.y) < (e.rad + 90) ** 2) S.steerBall(b, e.x, e.y, 3 * dt); },
          pulse(R, e) { for (const t of S.near(R, e.x, e.y, e.rad).slice(0, 26)) { hit(R, 'singularity', t, .3 * c.k, { proc: .15 }); if (!t.alive) { e.eaten++; e.rad = Math.min(300, e.rad + 7); e.r = e.rad * .36; } } },
          end(R, e) { area(R, 'singularity', e.x, e.y, e.rad + 40, (2 + .3 * Math.min(20, e.eaten)) * c.k, 40); } }); } },
    { id: 'recall', name: 'Slingshot', energy: 25, cd: 8, cost: 250, partners: ['magnet', 'charge', 'swarm', 'echo'],
      text: 'Time slows and every ball flies to your paddle. A second later they fire in a fan, straight through bricks.', stat: () => 'pierces for 1.2s',
      twist: ['magnet', 'also grabs all falling good pickups'],
      use(R, c) { const bs = fly(R); if (!bs.length) return false; act(R).sling = { t: .9, m: c.m, dur: c.dur, bs }; for (const b of bs) { b.slung = true; b.serve = false; } R.time.slow = .3; R.time.slowT = .9;
        if (has(R, 'magnet')) for (const p of R.pickups) if (IB.Pickups.byId[p.id].good) { p.x = R.paddle.x; p.y = Math.max(p.y, R.paddle.y - 40); } } },
    { id: 'floor', name: 'Trampoline', energy: 45, cd: 16, cost: 350, partners: ['net', 'emergency', 'kinetic', 'bumpers'],
      text: 'The floor becomes a trampoline: no ball can fall, and geysers shoot up into the wall. Every bounce fires another.', stat: c => `${(5 * c.dur).toFixed(1)}s`,
      twist: ['net', 'geysers are three times as wide'],
      use(R, c) { R.floorT = 5 * c.dur; act(R).floor = c; add(R, 'tramp', { src: 'floor', x: C.W / 2, y: C.H - 8, life: 5 * c.dur, every: .55, cap: 1, pulse(R) { const L = live(R); if (L.length) geyser(R, c, cx(IB.U.pick(L, R.rng))); } }); } },
    { id: 'fragstorm', name: 'Mirror Shards', energy: 40, cd: 10, cost: 450, partners: ['replication', 'splitter', 'fragmentation', 'swarm'],
      text: 'Every ball shatters into five mirror balls that carry all your ball effects.', stat: c => `${(5 * c.dur).toFixed(1)}s, ${Math.round(80 * c.m)}% power each`,
      twist: ['swarm', 'mirror balls last twice as long'],
      use(R, c) { const bs = fly(R).filter(b => !b.ghost).slice(0, 4); if (!bs.length) return false; const life = 5 * c.dur * (has(R, 'swarm') ? 2 : 1), sp = S.ballSpeed(R);
        for (const b of bs) for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * .38; const g = S.spawnBall(R, b.x, b.y, { power: b.power * .8 * c.m, ghost: true, life, src: 'fragstorm' }); if (g) { g.r *= Math.min(1.8, c.size); g.vx = Math.cos(a) * sp; g.vy = Math.sin(a) * sp; } } } },
    { id: 'shockfront', name: 'Riptide', energy: 50, cd: 9, cost: 700, partners: ['tidal', 'shockwave', 'frost', 'fracture'],
      text: 'A wave rolls up the arena. It tears off armor, hits every brick once, and carries falling balls back up with double damage.', stat: () => 'whole arena',
      twist: ['tidal', 'a second wave follows'],
      use(R, c) { const n = has(R, 'tidal') ? 2 : 1; for (let i = 0; i < n; i++) add(R, 'tide', { src: 'shockfront', x: C.W / 2, y: C.paddle.y + i * 190, r: 30 * c.size, life: 4, cap: 4, hit: new Set(),
        move(R, e, dt) { e.y -= 330 * dt; if (e.y < -30) e.life = 0;
          for (const b of fly(R)) if (b.vy > 0 && Math.abs(b.y - e.y) < 26) { b.vy = -Math.abs(b.vy); b.next *= 2; }
          for (const t of R.bricks.concat(R.enemies)) if (t.alive && !e.hit.has(t) && cy(t) > e.y) { e.hit.add(t); if (t.armor) t.armor = 0; hit(R, 'shockfront', t, 1.7 * c.k, { proc: .3 }); } } }); } },
    { id: 'juggernaut', name: 'Juggernaut', energy: 40, cd: 13, cost: 500, partners: ['mass', 'pierce', 'monolith', 'comet'],
      text: 'Your main ball triples in size and ploughs through everything, hitting each brick again and again.', stat: c => `${(5 * c.dur).toFixed(1)}s`,
      twist: ['mass', 'each paddle rebound shakes the 8 nearest bricks'],
      use(R, c) { const b = R.balls.find(b => b.main && !b.stuck) || fly(R)[0]; if (!b) return false; const s = act(R).jug; if (s && s.b === b) s.t += 5 * c.dur; else { act(R).jug = { t: 5 * c.dur, b, m: c.m, k: c.k, r0: b.r, had: b.wreck, h: 0 }; b.r = Math.min(56, b.r * 3 * c.size); b.wreck = new Set(); } } },
    { id: 'strings', name: 'Puppet Strings', energy: 40, cd: 12, cost: 600, partners: ['steering', 'homing', 'timing', 'memory'],
      text: 'Your main ball follows your paddle left and right while it cuts through bricks. You steer it directly.', stat: c => `${(6 * c.dur).toFixed(1)}s`,
      twist: ['homing', 'all your balls are on strings'],
      use(R, c) { act(R).strings = { t: 6 * c.dur, m: c.m }; add(R, 'strings', { src: 'strings', x: 0, y: 0, life: 1e9, cap: 1, move(R, e) { if (!act(R).strings) e.life = 0; } }); } },
    { id: 'wrecker', name: 'Wrecking Ball', energy: 45, cd: 14, cost: 600, partners: ['fusion', 'tether', 'kinetic', 'orbitals'],
      text: 'A huge iron ball hangs in the wall on a chain from your paddle. Swing it: the faster it moves, the harder it hits.', stat: c => `${(7 * c.dur).toFixed(1)}s`,
      twist: ['tether', 'the chain cuts bricks too'],
      use(R, c) { const L = live(R); const y0 = L.length ? L.reduce((a, t) => a + cy(t), 0) / L.length : 240; const chain = has(R, 'tether');
        add(R, 'wrecker', { src: 'wrecker', x: R.paddle.x, y: C.paddle.y - 60, vx: 0, r: 40 * c.size, life: 7 * c.dur, every: .16, cap: 2,
          move(R, e, dt) { const p = R.paddle; e.vx += ((p.x - e.x) * 16 - e.vx * 1.1) * dt; e.x += e.vx * dt; if (e.x < e.r) { e.x = e.r; e.vx = Math.abs(e.vx); } if (e.x > C.W - e.r) { e.x = C.W - e.r; e.vx = -Math.abs(e.vx); } e.y += (y0 + Math.sin(e.age * 1.7) * 90 - e.y) * Math.min(1, dt * 3); },
          pulse(R, e) { const v = .5 + Math.min(1.6, Math.abs(e.vx) / 700); for (const t of S.near(R, e.x, e.y, e.r + 46).slice(0, 9)) hit(R, 'wrecker', t, .5 * c.k * v, { proc: .25 });
            if (chain) for (const t of live(R)) if (segRect(R.paddle.x, R.paddle.y, e.x, e.y, t)) hit(R, 'wrecker', t, .25 * c.k, { proc: .1 }); } }); } },
    { id: 'detonator', name: 'Sticky Bombs', energy: 40, cd: 10, cost: 300, partners: ['charges', 'delayed', 'mines', 'chain'],
      text: 'For 5 seconds every ball hit leaves a bomb. Press again to blow them all up at once: the more bombs, the bigger each blast.', stat: () => '+5% blast per bomb',
      twist: ['charges', 'sets off all your planted charges too'],
      again(R) { const s = act(R).sticky; if (!s) return false; boom(R); return true; },
      use(R, c) { act(R).sticky = { t: 5 * c.dur, c }; } },
    { id: 'hijack', name: 'Turncoats', energy: 45, cd: 13, cost: 550, partners: ['conversion', 'turret', 'artillery', 'infection'],
      text: 'The 4 toughest bricks switch sides. They shoot their neighbours, then blow themselves up.', stat: c => `${(5 * c.dur).toFixed(1)}s of fire`,
      twist: ['infection', 'each explosion turns one more brick'],
      use(R, c) { const ts = live(R).filter(t => !t.boss && !t.traitor).sort((a, b) => b.hp - a.hp).slice(0, Math.round(4 * c.size)); for (const t of ts) turn(R, c, t, 0); return ts.length > 0; } },
    { id: 'quarry', name: 'Brickthrower', energy: 40, cd: 9, cost: 500, partners: ['debris', 'collapse', 'magma', 'overkill'],
      text: 'Rips bricks out of the back row, where your ball rarely gets, and hurls them down through the wall.', stat: c => `${Math.round(5 * c.size)} boulders`,
      twist: ['magma', 'boulders leave burning pools'],
      use(R, c) { const L = live(R).filter(t => !t.boss); if (!L.length) return kit.boulder(R, 'quarry', C.W / 2, 60, 2 * c.K), true; const ts = L.sort((a, b) => a.y - b.y || R.rng() - .5).slice(0, 10);
        IB.U.shuffle(ts, R.rng).slice(0, Math.round(5 * c.size)).forEach((t, i) => S.later(R, i * .12, () => { if (t.alive) S.damage(R, t, t.hp * .5, { type: 'ability', src: 'quarry', final: true, depth: 2 }); kit.boulder(R, 'quarry', cx(t), cy(t), 1.5 * c.K, { cap: 14 }); if (has(R, 'magma')) kit.pool(R, 'quarry', cx(t), cy(t) + 60, 3, 70, .5 * c.K, 'fire'); })); } },
    { id: 'transmute', name: 'Alchemy', energy: 55, cd: 11, cost: 900, partners: ['catalyst', 'chaos', 'poison', 'corrosion'],
      text: 'Throws one flask for every element you own. Each one soaks a big area at full strength. With no elements, it throws a random one.', stat: c => `radius ${IB.U.bw(120 * c.size)}`,
      twist: ['catalyst', 'throws two flasks per element'],
      use(R, c) { const own = ELEMS.filter(e => has(R, e.fam)), list = own.length ? own : [IB.U.pick(ELEMS, R.rng)], L = live(R); if (!L.length) return false; let n = 0;
        for (const el of list) for (let j = 0; j < (has(R, 'catalyst') ? 2 : 1); j++) { const t = IB.U.pick(L, R.rng); add(R, 'flask', { src: 'transmute', x: R.paddle.x, y: C.paddle.y - 20, x0: R.paddle.x, tx: cx(t), ty: cy(t), col: el.col, r: 12, life: .55 + n++ * .14, cap: 14,
          move(R, e) { const k = 1 - e.life / e.max; e.x = e.x0 + (e.tx - e.x0) * k; e.y = C.paddle.y - 20 + (e.ty - C.paddle.y + 20) * k - Math.sin(k * 3.14) * 90; },
          end(R, e) { const rad = 120 * c.size; for (const b of S.near(R, e.tx, e.ty, rad)) { el.full(R, b); hit(R, 'transmute', b, 2.6 * c.k, { proc: .3, element: el.el }); } IB.Bus.emit('blast', { x: e.tx, y: e.ty, rad, type: 'explosion' }); if (el.pool) kit.pool(R, 'transmute', e.tx, e.ty, 3 * c.dur, rad * .7, .5 * c.K, el.pool); } }); } } },
    { id: 'replay', name: 'Instant Replay', energy: 50, cd: 16, cost: 550, partners: ['recursion', 'delayed', 'echo', 'timebank'],
      text: 'Records all your damage for 6 seconds, then plays it back all at once on whatever is still standing.', stat: c => `replays ${Math.round(150 * c.m)}%`,
      twist: ['recursion', 'plays back twice (second time at half strength)'],
      use(R, c) { if (act(R).rec) return false; act(R).rec = { t: 6 * c.dur, max: 6 * c.dur, m: c.m, hits: [], n: 0 }; add(R, 'reel', { src: 'replay', x: C.W / 2, y: 60, life: 6 * c.dur, cap: 1 }); } },
    { id: 'redline', name: 'Redline', energy: 35, cd: 15, cost: 650, partners: ['overdrive', 'overpressure', 'race', 'borrowed'],
      text: 'Game speed jumps up and all your damage is ×2.2 until it ends. Can you keep up?', stat: c => `${(8 * c.dur).toFixed(1)}s`,
      twist: ['overdrive', 'every kill adds 0.15s'],
      use(R, c) { const s = act(R).red; if (s) s.t += 8 * c.dur; else { act(R).red = { t: 8 * c.dur, back: 38, m: c.m, ext: 6 }; R.time.t += 38; } } },
    { id: 'pact', name: 'Blood Price', energy: 0, cd: 30, cost: 750, partners: ['bloodpact', 'lastball', 'streak', 'reconstruct'],
      text: 'Costs 1 life. Every brick loses 40% of its health, and you deal double damage for the rest of the level. Once per level, never your last life.', stat: () => 'costs 1 life',
      twist: ['reconstruct', '30 kills this level win the life back'],
      use(R, c) { if (R.lives < 2 || act(R).pact) return false; R.lives--; act(R).pact = { kills: 0 }; IB.Bus.emit('wave', {}); IB.Bus.emit('bloodPrice', {});
        for (const t of live(R)) S.damage(R, t, t.hp * (t.boss ? .12 : Math.min(.7, .4 * c.m ** .5)), { type: 'ability', src: 'pact', final: true, depth: 2 }); } },
  ];
  const byId = {}; for (const a of A) byId[a.id] = a;
  /* Actives that were replaced on 2026-12-29: old saves keep what they paid for as the new one in the same spot. */
  const MIGRATE = { release: 'strings', counter: 'quarry', overclock: 'redline', bountymark: 'hijack', timefield: 'replay', storm: 'pact', overstrike: 'juggernaut', fusionproto: 'wrecker' };

  const ELEMS = [
    { fam: 'combustion', el: 'fire', col: '#d9622a', pool: 'fire', on: (R, t) => St.apply(R, t, 'heat', 30), full: (R, t) => St.apply(R, t, 'heat', 150) },
    { fam: 'frost', el: 'frost', col: '#9cc4d8', pool: 'frost', on: (R, t) => St.apply(R, t, 'chill', 30), full: (R, t) => St.apply(R, t, 'chill', 150) },
    { fam: 'poison', el: 'poison', col: '#8fa344', on: (R, t, r) => St.apply(R, t, 'poison', .15 + .05 * r), full: (R, t, r) => St.apply(R, t, 'poison', 1 + .2 * (r || 1)) },
    { fam: 'corrosion', el: 'corrode', col: '#b07a3c', on: (R, t) => St.apply(R, t, 'corrode', 1), full: (R, t) => St.apply(R, t, 'corrode', 3, { strip: 9 }) },
    { fam: 'chain', el: 'shock', col: '#e8dca0', on: (R, t) => { const n = S.near(R, cx(t), cy(t), 170, t)[0]; if (n) IB.Bus.emit('arc', { x1: cx(t), y1: cy(t), x2: cx(n), y2: cy(n) }), S.damage(R, n, .3, { type: 'shock', src: 'chain', depth: 3, proc: 0, element: 'shock', noProc: true }); }, full: (R, t) => { ELEMS[4].on(R, t); } },
  ];
  function turn(R, c, t, gen) { t.traitor = true; add(R, 'traitor', { src: 'hijack', t, x: cx(t), y: cy(t), w: t.w, h: t.h, life: 5 * c.dur * (gen ? .5 : 1) + R.rng() * .5, every: .5, cap: 14,
    move(R, e) { e.x = cx(t); e.y = cy(t); if (!t.alive) e.life = Math.min(e.life, .01); },
    pulse(R, e) { const n = S.near(R, e.x, e.y, 330, t).find(x => !x.traitor); if (!n) return; IB.Bus.emit('intercept', { x1: e.x, y1: e.y, x2: cx(n), y2: cy(n) }); hit(R, 'hijack', n, .55 * c.k, { proc: .25 }); },
    end(R, e) { t.traitor = false; if (t.alive) S.damage(R, t, t.hp * .7, { type: 'ability', src: 'hijack', final: true, depth: 2 }); area(R, 'hijack', e.x, e.y, 135 * c.size, 1.8 * c.k, 12); if (gen < 1 && has(R, 'infection')) { const n = S.near(R, e.x, e.y, 260, t).find(x => !x.traitor && !x.boss && !x.enemy); if (n) turn(R, c, n, 1); } } }); }
  function boom(R) { const s = act(R).sticky; if (!s) return; act(R).sticky = null; const L = R.ents.filter(e => e.look === 'sticky'), k = (1 + .05 * L.length) * s.c.k;
    L.forEach((e, i) => { e.life = 1e9; S.later(R, i * .035, () => { e.life = 0; area(R, 'detonator', e.x, e.y, 92 * s.c.size, 1.5 * k, 10); }); });
    if (has(R, 'charges')) for (const t of R.bricks) if (t.alive && t.st && t.st.charges) S.later(R, .1, () => IB.Upgrades.detonate(R, t, s.c.K, 'detonator')); }
  function geyser(R, c, x) { const w = 60 * c.size * (has(R, 'net') ? 3 : 1); add(R, 'geyser', { src: 'floor', x, y: C.H, r: w / 2, life: .5, cap: 8 }); for (const t of S.query(R, x - w / 2, 0, x + w / 2, C.H, [])) hit(R, 'floor', t, 1.2 * c.k); }
  function endJug(R) { const s = act(R).jug; if (!s) return; s.b.r = s.r0; s.b.wreck = s.had; R.act.jug = null; }

  /* ── shared rules: one definition with hooks, added to every run by sim.js rebuildHooks ── */
  const RULES = { id: 'actives', hooks: {
    levelStart(R) { R.act = {}; },
    lifeLost(R) { const a = act(R); a.jug = a.strings = a.sling = null; if (a.red) { R.act.red = null; } },
    mods(R, r, m) { const a = R.act; if (!a) return; if (a.red) m.dmg *= 1 + 1.2 * Math.min(3, a.red.m ** .5); if (a.pact) m.dmg *= 2; },
    preHit(R, r, ev) { const a = R.act; if (!a) return; const b = ev.ball; if (a.jug && b === a.jug.b) ev.raw *= .8 * a.jug.m; else if (b.volley > 0) ev.raw *= 2 * b.volleyM; else if (a.strings && b.strung) ev.raw *= 1.3 * a.strings.m; },
    hit(R, r, ev) { const a = R.act; if (!a || !a.sticky || !ev.ball) return; if (R.ents.filter(e => e.look === 'sticky').length < 28) { const t = ev.t, dx = ev.x - t.x, dy = ev.y - t.y; add(R, 'sticky', { src: 'detonator', x: ev.x, y: ev.y, r: 9, life: 1e9, cap: 28, move(R, e) { if (t.alive) { e.x = t.x + dx; e.y = t.y + dy; } } }); } },
    damage(R, r, ev) { const a = R.act; if (!a) return;
      if (byId[ev.src]) {   // a hit made by an active: carries your elements, feeds Harvest Gear
        if (R.rng() < .3 * Math.min(1, ev.proc * 2 + .3)) for (const e of ELEMS) if (R.upg[e.fam]) e.on(R, ev.t, R.upg[e.fam]);
        if (ev.t.hp <= 0 && R.gears && R.gears.harvest && (R.harvest = (R.harvest || 0) + 1) <= 12) S.gainEnergy(R, 1.5 * R.gears.harvest);
      }
      const rec = a.rec; if (rec && ev.src !== 'replay' && ev.dealt > 0) { if (rec.hits.length < 160) rec.hits.push([ev.x, ev.y, ev.dealt]); else rec.hits[rec.n++ % 160][2] += ev.dealt; } },
    kill(R, r, ev) { const a = R.act; if (!a) return; if (a.red && has(R, 'overdrive') && a.red.ext > 0) { a.red.t += .15; a.red.ext -= .15; }
      if (a.pact && has(R, 'reconstruct') && ++a.pact.kills === 30) { R.lives = Math.min(C.maxLives, R.lives + 1); IB.Bus.emit('lifeGained', {}); } },
    floor(R, r, ev) { const c = act(R).floor; if (!c) return; ev.ball.next *= 1.6; geyser(R, c, ev.ball.x); },
    paddle(R, r, ev) { const a = R.act; if (!a) return; if (a.jug && a.jug.b === ev.ball && has(R, 'mass')) for (const t of S.near(R, ev.ball.x, ev.ball.y, 900).slice(0, 8)) hit(R, 'juggernaut', t, 1.2 * a.jug.k);
      if (R.gears && R.gears.autoloader) { const need = Math.max(4, 16 - 3 * R.gears.autoloader); R.autoN = (R.autoN || 0) + 1; if (R.autoN >= need && R.abilities.length) { R.autoN = 0; const id = R.abilities[(R.autoI = (R.autoI || 0) + 1) % R.abilities.length].id; if (id !== 'pact') { byId[id].use(R, ctxOf(R, id, .6)); IB.Bus.emit('ability', { id, auto: true }); } } } },
    tick(R, r, dt) { const a = R.act; if (!a) return; const rdt = R.rdt || dt;
      for (const b of R.balls) if (b.volley > 0) { b.volley -= dt; if (b.volley <= 0) { b.wreck = b.wreck0 || null; b.wreck0 = null; } }
      if (a.sling) { const s = a.sling, p = R.paddle, bs = s.bs.filter(b => b.alive); s.t -= rdt; const n = bs.length;
        bs.forEach((b, i) => { const an = -Math.PI / 2 + (i - (n - 1) / 2) * Math.min(.35, 2 / Math.max(1, n)); const tx = p.x + Math.cos(an) * 60, ty = p.y + Math.sin(an) * 44 - 8, k = Math.min(1, rdt * 14); b.x += (tx - b.x) * k; b.y += (ty - b.y) * k; b.x = clamp(b.x, b.r, C.W - b.r); });
        if (s.t <= 0) { const sp = S.ballSpeed(R) * 1.15; bs.forEach((b, i) => { b.slung = false; const an = -Math.PI / 2 + (i - (n - 1) / 2) * Math.min(.3, 1.8 / Math.max(1, n)) + (n === 1 ? (R.rng() - .5) * .3 : 0); b.vx = Math.cos(an) * sp; b.vy = Math.sin(an) * sp; if (b.wreck) b.wreck0 = b.wreck; b.wreck = new Set(); b.volley = 1.2 * s.dur; b.volleyM = s.m; }); a.sling = null; IB.Bus.emit('volley', { x: p.x, y: p.y }); } }
      if (a.jug) { const s = a.jug; s.t -= dt; s.h += dt; if (s.h > .3) { s.h = 0; s.b.wreck = new Set(); } if (s.t <= 0 || !s.b.alive) endJug(R); }
      if (a.strings) { const s = a.strings; s.t -= dt; const all = has(R, 'homing'), sp = S.ballSpeed(R); let any = false;
        for (const b of R.balls) { const on = s.t > 0 && b.alive && !b.stuck && !b.held && !b.slung && (all || b.main); if (on) { any = true; if (!b.strung) { b.strung = true; b.wreck1 = b.wreck; b.wreck = new Set(); b.swY = b.vy; } if (b.swY * b.vy < 0) { b.swY = b.vy; b.wreck = new Set(); }
            const vx = clamp((R.paddle.x - b.x) * 7, -sp * .85, sp * .85); b.vx += (vx - b.vx) * Math.min(1, dt * 10); b.vy = Math.sign(b.vy || -1) * Math.sqrt(Math.max(sp * sp * .2, sp * sp - b.vx * b.vx)); }
          else if (b.strung) { b.strung = false; b.wreck = b.wreck1 || null; } }
        if (s.t <= 0) a.strings = null; }
      if (a.sticky) { a.sticky.t -= dt; if (a.sticky.t <= 0) boom(R); }
      if (a.red) { a.red.t -= rdt; if (a.red.t <= 0) { S.relieve(R, a.red.back); a.red = null; } }
      if (a.rec) { a.rec.t -= dt; if (a.rec.t <= 0) { const rec = a.rec; a.rec = null; for (let p = 0; p < (has(R, 'recursion') ? 2 : 1); p++) rec.hits.forEach(([x, y, d], i) => S.later(R, p * 1.1 + i / rec.hits.length * .8, () => { const t = S.near(R, x, y, 190)[0] || S.nearest(R, x, y); if (!t) return; if (i % 3 === 0) IB.Bus.emit('beat', { x: cx(t), y: cy(t) }); S.damage(R, t, d * 1.5 * rec.m * (p ? .5 : 1), { type: 'ability', src: 'replay', final: true, depth: 2 }); })); } }
    },
  } };

  /* ── power, cost, casting ── */
  const partnerRanks = (R, id) => byId[id].partners.reduce((a, f) => a + (R.upg[f] || 0), 0);
  function ctxOf(R, id, k = 1) {
    const g = R.gears || {}, ms = R.M.mastery[id] || 0, ball = R.balls.find(b => b.main && b.alive), pow = Math.max(1, ball ? ball.power : 1);
    const m = k * 1.1 ** ms * (1 + Math.min(3, .06 * partnerRanks(R, id))) * (R.mod.ability || 1) * (g.cursed ? 1 + g.cursed : 1) * (g.combo ? 1 + Math.min(2, .01 * R.combo) * g.combo : 1);
    return { k: m * pow, K: m * pow * R.M.abilityPower, m, dur: (1 + .4 * (g.fuse || 0)) * (ms >= 3 ? 1.25 : 1), size: (1 + .3 * (g.bore || 0)) * (ms >= 6 ? 1.25 : 1) };
  }
  const make = (R, id) => ({ id, cd: 0 });
  const costOf = (R, id) => Math.round(byId[id].energy * (R.M.overload ? .75 : 1) * .8 ** ((R.gears || {}).trigger || 0) * (R.M.mastery[id] >= 10 ? .75 : 1) * (R.M.abilityCost || 1));
  const cdOf = (R, id) => Math.max(1, byId[id].cd * (1 - Math.min(.4, R.M.cdr)) * .75 ** ((R.gears || {}).trigger || 0));
  const usable = (R, a) => { const d = byId[a.id]; if (d.again && R.act && R.act.sticky) return true; return a.cd <= 0 && (R.energy >= costOf(R, a.id) || ((R.gears || {}).valve > 0 && R.state === 'play')) && !(a.id === 'pact' && (R.lives < 2 || (R.act && R.act.pact))); };
  function use(R, slot) {
    const a = R.abilities[slot]; if (!a || R.state !== 'play') return false;
    const d = byId[a.id], g = R.gears || {}; if (!d) return false;
    if (d.again && d.again(R)) { IB.Bus.emit('ability', { id: a.id, slot }); return true; }
    const cost = costOf(R, a.id);
    if (!usable(R, a)) { IB.Bus.emit('abilityDenied', { slot }); return false; }
    const c = ctxOf(R, a.id); let spend = cost;
    if (g.allin && R.energy > cost) { const x = 1 + .015 * g.allin * (R.energy - cost); c.k *= x; c.K *= x; c.m *= x; spend = R.energy; }
    if (g.relay && R.lastCast && R.lastCast.id !== a.id && R.realT - R.lastCast.t < 5) { const x = 1 + g.relay; c.k *= x; c.K *= x; c.m *= x; }
    if (d.use(R, c) === false) { IB.Bus.emit('abilityDenied', { slot }); return false; }
    if (R.energy < spend) R.time.t += (spend - R.energy) * .3;   // Blood Valve: missing energy speeds the level up
    R.energy = Math.max(0, R.energy - spend); a.cd = cdOf(R, a.id); R.harvest = 0; R.lastCast = { id: a.id, t: R.realT };
    R.stats.abilities = (R.stats.abilities || 0) + 1;
    const reps = (g.echo || 0) + (R.M.cross.echoAbil ? 1 : 0);
    if (a.id !== 'pact') for (let i = 1; i <= Math.min(6, reps); i++) S.later(R, 1.2 * i, () => { if (R.state === 'play') { const e = ctxOf(R, a.id, .5); d.use(R, e); IB.Bus.emit('ability', { id: a.id, auto: true }); } });
    if (g.bearing) for (let i = 0; i < Math.min(6, 2 * g.bearing); i++) S.spawnBall(R, R.paddle.x + (i - 1) * 20, R.paddle.y - 30, { life: 10, src: 'secondary' });
    if (g.plate) { R.hostile = []; IB.Bus.emit('blast', { x: R.paddle.x, y: R.paddle.y - 60, rad: 260, type: 'shock' }); S.areaDamage(R, R.paddle.x, R.paddle.y - 200, 420, .8 * g.plate * c.k, { type: 'shock', src: a.id, depth: 1, proc: .3, max: 14 }); }
    if (g.cursed) S.dropPickup(R, 80 + R.rng() * (C.W - 160), 60, IB.Pickups.roll(R, false));
    S.run(R, 'ability', { id: a.id });
    IB.Bus.emit('ability', { id: a.id, slot });
    return true;
  }
  const masteryText = r => `Strength ×${fmt(1.1 ** r, 2)}. ${r >= 3 ? 'Lasts 25% longer.' : '(Rank 3: lasts 25% longer.)'} ${r >= 6 ? '25% bigger.' : '(Rank 6: 25% bigger.)'} ${r >= 10 ? 'Costs 25% less energy.' : '(Rank 10: costs 25% less energy.)'}`;
  for (const a of A) a.masteryText = masteryText;
  IB.Meta.addAbilityNodes(A); IB.Meta.index();
  /** Give an active: into a free slot, or in place of the last one. It joins this run's collection, so it can be swapped in the Build screen. */
  function give(R, id) { if (!R.M.abilities.includes(id)) R.M.abilities.push(id); if (R.abilities.some(a => a.id === id)) return; if (R.abilities.length < R.M.slots) R.abilities.push(make(R, id)); else R.abilities[R.abilities.length - 1] = make(R, id); IB.Bus.emit('newActive', { id }); }
  const pool = R => A.map(a => a.id).filter(id => !R.abilities.some(a => a.id === id));
  return { list: A, byId, make, use, usable, costOf, cdOf, ctxOf, partnerRanks, RULES, MIGRATE, ELEMS, give, pool, masteryText };
})();

/* GEARS: found in runs (an extra card every 3rd draft, merchants). They change how EVERY active you own works and stack without limit. */
IB.Gears = (() => {
  const S = IB.Sim;
  const L = [
    { id: 'echo', name: 'Echo Gear', icon: 'echo', text: 'Actives cast themselves again 1.2s later at half strength.', more: 'One more repeat per copy (max 6).' },
    { id: 'autoloader', name: 'Autoloader', icon: 'cdr', text: 'Every 13 paddle rebounds, one of your actives fires by itself for free at 60% strength.', more: '3 fewer rebounds per copy (min 4).' },
    { id: 'valve', name: 'Blood Valve', icon: 'a_pact', risk: true, text: 'You can cast without enough energy. Every missing point pushes game speed up a little.', more: 'One is enough.' },
    { id: 'harvest', name: 'Harvest Gear', icon: 'engine', text: 'Bricks destroyed by your actives give energy back (first 12 per cast).', more: '+1.5 energy per brick per copy.' },
    { id: 'fuse', name: 'Long Fuse', icon: 'delayed', text: 'Actives last 40% longer.', more: '+40% per copy.' },
    { id: 'bore', name: 'Big Bore', icon: 'mass', text: 'Everything your actives make is 30% bigger.', more: '+30% per copy.' },
    { id: 'trigger', name: 'Hair Trigger', icon: 'overdrive', text: 'Actives cost 20% less energy and recharge 25% faster.', more: 'Multiplies per copy.' },
    { id: 'allin', name: 'All-In Gear', icon: 'power', risk: true, text: 'Casting spends ALL your energy. Each point above the cost adds +1.5% strength.', more: '+1.5% per point per copy.' },
    { id: 'plate', name: 'Shock Plate', icon: 'shockwave', text: 'Casting destroys every enemy shot and hits the bricks nearest your paddle.', more: 'Stronger blast per copy.' },
    { id: 'combo', name: 'Combo Cam', icon: 'combo', text: 'Actives gain +1% strength per combo (up to +200%).', more: 'Doubles per copy.' },
    { id: 'bearing', name: 'Ball Bearing', icon: 'replication', text: 'Each cast also launches 2 extra balls that last 10 seconds.', more: '+2 balls per copy (max 6).' },
    { id: 'relay', name: 'Relay Gear', icon: 'chainb', text: 'Casting a different active within 5 seconds of the last one doubles its strength.', more: '+100% per copy.', needs: R => R.abilities.length > 1 },
    { id: 'cursed', name: 'Cursed Core', icon: 'skull', risk: true, text: 'Actives are twice as strong, but each cast drops a hazard you must dodge.', more: '+100% per copy.' },
  ];
  const byId = {}; for (const g of L) byId[g.id] = g;
  const offer = (R, n) => IB.U.shuffle(L.filter(g => (!g.needs || g.needs(R)) && !(g.id === 'valve' && R.gears && R.gears.valve)), R.rng).slice(0, n).map(g => g.id);
  function add(R, id, n = 1) { (R.gears ||= {})[id] = (R.gears[id] || 0) + n; S.mark(R, 'gear', id); IB.Bus.emit('gear', { id }); }
  /** Adds the special cards to a normal draft. First draft with an empty slot = choose your active. */
  function extend(R, o = {}) {
    if (!R.cards) return;
    if (R.abilities.length < R.M.slots && !R.activeOffered && !R.noActives) { R.activeOffered = true; R.normalCards = R.cards; const own = R.M.abilities.filter(id => !R.abilities.some(a => a.id === id)), p = IB.U.shuffle(IB.Abilities.pool(R), R.rng); const ids = [...new Set([...IB.U.shuffle(own.slice(), R.rng).slice(0, 1), ...p])].slice(0, 3); R.cards = ids.map(id => ({ kind: 'active', id })); R.draftsLeft++; return; }
    if (!R.abilities.length) return;
    R.gearN = (R.gearN || 0) + 1;
    if (o.boss) { const id = IB.U.pick(IB.Abilities.pool(R), R.rng); if (id) R.cards.push({ kind: 'active', id }); }
    else if (R.gearN % 3 === 2) { const id = offer(R, 1)[0]; if (id) R.cards.push({ kind: 'gear', id }); }
  }
  return { list: L, byId, add, offer, extend };
})();

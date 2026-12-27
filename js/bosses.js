/* Bosses: multi-part machines with telegraphed attacks, weak points and phases.
   Every boss is assembled from ordinary targets (so every upgrade works on it) plus behaviour.
   Endless scaling: boss family cycles every 10 levels; deeper cycles add mutations, not just health. */
IB.Bosses = (() => {
  const S = IB.Sim, C = IB.CFG, { clamp } = IB.U;
  const cx = t => t.x + t.w / 2, cy = t => t.y + t.h / 2;
  const MUTS = {
    armored: { name: 'Armored', text: 'Core carries 4 armor plates.' },
    escort: { name: 'Escorted', text: 'Arrives with a wall of escort bricks.' },
    frenzy: { name: 'Frenzied', text: 'Attacks 35% more often.' },
    regen: { name: 'Regenerating', text: 'Core regrows 0.6% health per game-second.' },
    shielded: { name: 'Shielded', text: 'An extra shield coil protects the core.' },
  };
  let pid = 1000;
  function part(o, u, rew) {
    const hp = u * (o.hp || 6);
    return Object.assign({ id: pid++, type: 'boss', alive: true, armor: 0, boss: true, reward: rew * (o.rw || 4), scrapVal: 1, hp, maxHp: hp, noDrop: true }, o, { hp, maxHp: hp });
  }
  const DEFS = {
    foundry: { name: 'The Foundry', text: 'Manufactures armor around its core, powered by two generators. Furnaces fire at the paddle.',
      weak: 'Destroy the generators to drop the core shield; furnaces stop when destroyed.',
      build(R, B, u, rew) {
        const core = part({ role: 'core', x: C.W / 2 - 120, y: 110, w: 240, h: 64, hp: 18, rw: 80, label: 'Core' }, u, rew);
        const gens = [part({ role: 'gen', type: 'coil', x: C.W / 2 - 330, y: 130, w: 100, h: 44, hp: 5, label: 'Generator' }, u, rew), part({ role: 'gen', type: 'coil', x: C.W / 2 + 230, y: 130, w: 100, h: 44, hp: 5, label: 'Generator' }, u, rew)];
        const furn = [part({ role: 'furnace', x: C.W / 2 - 200, y: 200, w: 70, h: 34, hp: 6, label: 'Furnace' }, u, rew), part({ role: 'furnace', x: C.W / 2 + 130, y: 200, w: 70, h: 34, hp: 6, label: 'Furnace' }, u, rew)];
        B.parts.push(core, ...gens, ...furn); B.core = core; B.gens = gens; B.furn = furn; B.slots = [];
        for (let i = 0; i < 8; i++) B.slots.push({ x: C.W / 2 - 160 + (i % 4) * 82, y: i < 4 ? 70 : 182 });
      },
      tick(R, B, dt) {
        B.core.shieldedBy = B.gens.find(g => g.alive) || null;
        B.t.fire = (B.t.fire || 0) + dt * B.rate; B.t.make = (B.t.make || 0) + dt * B.rate;
        const p2 = B.core.hp < B.core.maxHp * .5;
        if (B.t.fire > (p2 ? 2.6 : 3.6)) { B.t.fire = 0; for (const f of B.furn) if (f.alive) IB.Bricks.fireShell(R, cx(f), f.y + f.h, R.paddle.x + (R.rng() - .5) * 120); }
        if (B.t.make > (p2 ? 5.5 : 8)) { B.t.make = 0; const s = B.slots.find(s => !R.bricks.some(b => b.alive && b.slot === s));
          if (s) { const b = part({ type: 'iron', role: 'armor', slot: s, x: s.x, y: s.y, w: IB.World.sx(76), h: 26, hp: 2.5, rw: 1, armor: 2, label: '' }, B.u, B.rew); b.armor = 2; b.boss = false; R.bricks.push(b); IB.Bus.emit('build', b); } }
      } },
    capacitor: { name: 'The Capacitor', text: 'Absorbs damage into a charge reserve. When full it discharges three telegraphed lightning columns, then lies open.',
      weak: 'After a discharge the core takes ×2.5 damage for 4 seconds. Shock damage charges it twice as fast.',
      build(R, B, u, rew) {
        const core = part({ role: 'core', x: C.W / 2 - 110, y: 120, w: 220, h: 80, hp: 24, rw: 80, label: 'Capacitor' }, u, rew);
        const rods = [0, 1, 2, 3].map(i => part({ role: 'rod', type: 'relay', x: 150 + i * 300, y: 260, w: 80, h: 26, hp: 4, label: 'Rod' }, u, rew));
        B.parts.push(core, ...rods); B.core = core; B.charge = 0; B.cap = core.maxHp * .18;
        core.onHit = (R2, t, ev) => { if (B.open > 0) return; B.charge += ev.dealt * (ev.type === 'shock' ? 2 : 1); };
      },
      tick(R, B, dt) {
        const c = B.core;
        if (B.open > 0) { B.open -= dt; c.dmgMult = 2.5; if (B.open <= 0) c.dmgMult = 1; }
        const rodsAlive = R.bricks.filter(b => b.alive && b.role === 'rod').length;
        c.dmgMult = B.open > 0 ? 2.5 : .55 + (4 - rodsAlive) * .12;
        if (B.charge >= B.cap && !B.dis) { B.charge = 0; B.dis = 1.3 / B.rate;
          B.cols = [R.paddle.x, R.paddle.x + (R.rng() < .5 ? -1 : 1) * IB.World.sx(180 + R.rng() * 120), 120 + R.rng() * (C.W - 240)];
          for (const x of B.cols) R.zones.push({ kind: 'warnCol', x, w: Math.max(60, IB.World.sx(90)), t: B.dis }); }
        if (B.dis > 0) { B.dis -= dt; if (B.dis <= 0) { B.dis = 0;
          for (const x of B.cols) { const bw = Math.max(60, IB.World.sx(90)); R.zones.push({ kind: 'bolt', x, w: bw, t: .25 }); if (Math.abs(R.paddle.x - x) < bw / 2 + R.paddle.w / 2) { if (R.shield.charges > 0) R.shield.charges--; else R.paddle.stun = Math.max(R.paddle.stun, 1); } }
          B.open = 4; IB.Bus.emit('discharge', { boss: true }); } }
        B.t.zap = (B.t.zap || 0) + dt * B.rate; if (B.t.zap > 5) { B.t.zap = 0; S.hostile(R, { x: cx(c), y: c.y + c.h, vx: (R.paddle.x - cx(c)) * .35, vy: 300, warn: .6, tx: R.paddle.x, kind: 'spark' }); }
      } },
    siege: { name: 'The Siege Engine', text: 'Rolls back and forth, building defensive walls and firing aimed bombardments.',
      weak: 'Armor plates on both flanks shield the core; strip them to expose it. It grows more aggressive as plates fall.',
      build(R, B, u, rew) {
        const core = part({ role: 'core', x: C.W / 2 - 100, y: 90, w: 200, h: 70, hp: 20, rw: 80, label: 'Engine' }, u, rew);
        const pl = [part({ role: 'plate', type: 'iron', x: core.x - 70, y: 95, w: 64, h: 60, hp: 9, armor: 3, label: 'Plate' }, u, rew), part({ role: 'plate', type: 'iron', x: core.x + core.w + 6, y: 95, w: 64, h: 60, hp: 9, armor: 3, label: 'Plate' }, u, rew)];
        for (const p of pl) p.armor = 3;
        B.parts.push(core, ...pl); B.core = core; B.plates = pl; B.dir = 1;
      },
      tick(R, B, dt) {
        const c = B.core, alivePl = B.plates.filter(p => p.alive);
        c.shieldedBy = alivePl[0] || null;
        const sp = (60 + (2 - alivePl.length) * 40) * B.rate; let dx = B.dir * sp * dt;
        const left = Math.min(c.x, ...alivePl.map(p => p.x)), right = Math.max(c.x + c.w, ...alivePl.map(p => p.x + p.w));
        if (left + dx < 40 || right + dx > C.W - 40) { B.dir *= -1; dx = -dx; }
        c.x += dx; for (const p of B.plates) p.x += dx;
        B.t.fire = (B.t.fire || 0) + dt * B.rate * (1 + (2 - alivePl.length) * .35);
        if (B.t.fire > 3) { B.t.fire = 0; IB.Bricks.fireShell(R, cx(c), c.y + c.h, R.paddle.x); if (!alivePl.length) IB.Bricks.fireShell(R, cx(c), c.y + c.h, R.paddle.x + (R.rng() < .5 ? -160 : 160)); }
        B.t.wall = (B.t.wall || 0) + dt * B.rate;
        if (B.t.wall > 9) { B.t.wall = 0; const n = R.bricks.filter(b => b.alive && b.role === 'wall').length; if (n <= 9) for (let i = 0; i < 3; i++) {
          const b = part({ type: 'stone', role: 'wall', x: clamp(cx(c) + IB.World.sx(-130 + i * 90), 30, C.W - 30 - IB.World.sx(80)), y: 250 + (R.rng() * 3 | 0) * 32, w: IB.World.sx(80), h: 26, hp: 1.2, rw: 1, label: '' }, B.u, B.rew); b.boss = false; R.bricks.push(b); } IB.Bus.emit('build', c); }
      } },
    fractal: { name: 'The Fractal', text: 'A crystal that splits into independent shards when broken. Small shards fight back.',
      weak: 'Each shard splits until the third generation. Breaking big shards first floods the arena; picking off small ones first keeps the fight calm.',
      build(R, B, u, rew) {
        const core = part({ role: 'shard', gen: 0, type: 'crystal', x: C.W / 2 - 90, y: 130, w: 180, h: 90, hp: 16, rw: 30, label: 'Fractal', reflect: true }, u, rew);
        B.parts.push(core); B.core = { get alive() { return R.bricks.some(b => b.alive && b.role === 'shard'); }, get hp() { return R.bricks.filter(b => b.alive && b.role === 'shard').reduce((s, b) => s + b.hp, 0); }, maxHp: core.maxHp * 2.2, x: 0, y: 0, w: 0, h: 0 };
        core.onDeath = split;
      },
      tick(R, B, dt) {
        for (const s of R.bricks) { if (!s.alive || s.role !== 'shard' || !s.gen) continue;
          s.vx ??= (R.rng() - .5) * 140; s.vy ??= (R.rng() - .5) * 60; s.x += s.vx * dt * B.rate; s.y += s.vy * dt * B.rate;
          if (s.x < 30 || s.x + s.w > C.W - 30) s.vx *= -1; if (s.y < 40 || s.y + s.h > 420) s.vy *= -1;
          if (s.gen >= 3) { s.cd = (s.cd ?? 3 + R.rng() * 3) - dt * B.rate; if (s.cd <= 0) { s.cd = 4.5; IB.Bricks.fireShell(R, cx(s), s.y + s.h, R.paddle.x); } } }
      } },
    timekeeper: { name: 'The Timekeeper', text: 'Bends local time: slow and fast fields drift across the arena, and its clock face opens on a rhythm.',
      weak: 'Every 6 seconds the clock face opens for 2 seconds: direct hits there are ×4 criticals. Destroying a pendulum removes a field.',
      build(R, B, u, rew) {
        const core = part({ role: 'core', x: C.W / 2 - 80, y: 100, w: 160, h: 110, hp: 22, rw: 80, label: 'Clock' }, u, rew);
        const pend = [part({ role: 'pend', x: 200, y: 170, w: 70, h: 36, hp: 6, label: 'Pendulum' }, u, rew), part({ role: 'pend', x: C.W - 270, y: 170, w: 70, h: 36, hp: 6, label: 'Pendulum' }, u, rew)];
        B.parts.push(core, ...pend); B.core = core; B.pend = pend;
        B.fields = [{ kind: 'slow', x: 400, y: 420, rad: 120, f: .5, owner: pend[0] }, { kind: 'fast', x: 880, y: 420, rad: 120, f: 1.6, owner: pend[1] }];
      },
      tick(R, B, dt) {
        B.t.c = (B.t.c || 0) + dt * B.rate; const ph = B.t.c % 6;
        B.core.weak = ph > 4 ? 1 : 0; B.core.weakMult = 4;
        for (const f of B.fields) { f.on = f.owner.alive; f.x = C.W / 2 + Math.sin(B.t.c * .4 + (f.kind === 'slow' ? 0 : Math.PI)) * C.W * .3; f.y = 380 + Math.cos(B.t.c * .7) * 80; }
        R.zones = R.zones.filter(z => z.kind !== 'field').concat(B.fields.filter(f => f.on).map(f => ({ kind: 'field', x: f.x, y: f.y, rad: f.rad, f: f.f, t: 1, field: f.kind })));
        B.t.bomb = (B.t.bomb || 0) + dt * B.rate; if (B.t.bomb > 4) { B.t.bomb = 0; S.hostile(R, { x: R.paddle.x + (R.rng() - .5) * 200, y: 230, vx: 0, vy: 240, warn: 1.2, tx: R.paddle.x, kind: 'bomb', r: 10 }); }
      } },
    collector: { name: 'The Collector', text: 'Two claws lock tractor beams onto the ball, hold it, then hurl it at the paddle.',
      weak: 'Beams are telegraphed for a second. Destroying a claw releases its catch and staggers the core (×2 damage for 5s).',
      build(R, B, u, rew) {
        const core = part({ role: 'core', x: C.W / 2 - 100, y: 90, w: 200, h: 70, hp: 20, rw: 80, label: 'Collector' }, u, rew);
        const claws = [part({ role: 'claw', x: 260, y: 150, w: 80, h: 40, hp: 8, label: 'Claw' }, u, rew), part({ role: 'claw', x: C.W - 340, y: 150, w: 80, h: 40, hp: 8, label: 'Claw' }, u, rew)];
        for (const c of claws) c.onDeath = (R2, t) => { if (B.held && B.held.claw === t) { B.held.ball.grabbed = false; B.held.ball.vy = Math.abs(B.held.ball.vy) || 300; B.held = null; } B.stagger = 5; };
        B.parts.push(core, ...claws); B.core = core; B.claws = claws;
      },
      tick(R, B, dt) {
        const c = B.core; if (B.stagger > 0) B.stagger -= dt;
        c.dmgMult = B.stagger > 0 ? 2 : B.claws.some(k => k.alive) ? .6 : 1.2;
        if (B.held) { const h = B.held; h.t -= dt; h.ball.x = cx(h.claw); h.ball.y = h.claw.y + h.claw.h + 12;
          if (h.t <= 0 || !h.claw.alive) { h.ball.grabbed = false; const a = Math.atan2(C.paddle.y - h.ball.y, R.paddle.x - h.ball.x); const sp = S.ballSpeed(R) * 1.25; h.ball.vx = Math.cos(a) * sp; h.ball.vy = Math.sin(a) * sp; B.held = null; } return; }
        B.t.beam = (B.t.beam || 0) + dt * B.rate;
        if (!B.beam && B.t.beam > 6) { const k = B.claws.filter(x => x.alive); if (k.length) { const cl = IB.U.pick(k, R.rng); B.beam = { claw: cl, t: 1.1 / B.rate, x: cx(cl) }; R.zones.push({ kind: 'beam', x: cx(cl), w: 70, y0: cl.y + cl.h, t: B.beam.t }); } B.t.beam = 0; }
        if (B.beam) { B.beam.t -= dt; if (B.beam.t <= 0) { const bm = B.beam; B.beam = null;
          const ball = R.balls.find(b => !b.stuck && !b.held && !b.grabbed && Math.abs(b.x - bm.x) < 35 && b.y > bm.claw.y);
          if (ball && bm.claw.alive) { ball.grabbed = true; B.held = { ball, claw: bm.claw, t: 2.2 }; IB.Bus.emit('grab', ball); } } }
        B.t.fire = (B.t.fire || 0) + dt * B.rate; if (B.t.fire > 4.5) { B.t.fire = 0; IB.Bricks.fireShell(R, cx(c), c.y + c.h, R.paddle.x); }
      } },
    gravity: { name: 'The Gravity Architect', text: 'Three generators anchor gravity wells that bend every trajectory toward them.',
      weak: 'Generators take turns being shielded. Each destroyed generator removes its well; use the wells to slingshot the ball into the core.',
      build(R, B, u, rew) {
        const core = part({ role: 'core', x: C.W / 2 - 90, y: 100, w: 180, h: 70, hp: 20, rw: 80, label: 'Architect' }, u, rew);
        const gens = [0, 1, 2].map(i => part({ role: 'gen', type: 'coil', x: 220 + i * 380, y: 240, w: 80, h: 36, hp: 7, label: 'Well' }, u, rew));
        B.parts.push(core, ...gens); B.core = core; B.gens = gens;
      },
      tick(R, B, dt) {
        B.t.c = (B.t.c || 0) + dt * B.rate; const on = Math.floor(B.t.c / 5) % 3;
        B.gens.forEach((g, i) => { g.dmgMult = i === on ? .1 : 1; g.shieldGlow = i === on; });
        B.core.shieldedBy = B.gens.filter(g => g.alive).length >= 2 ? B.gens.find(g => g.alive) : null;
        R.zones = R.zones.filter(z => z.kind !== 'well').concat(B.gens.filter(g => g.alive).map(g => ({ kind: 'well', x: cx(g), y: cy(g) + 40, rad: 230, f: 420, t: 1 })));
        B.t.fire = (B.t.fire || 0) + dt * B.rate; if (B.t.fire > 3.5) { B.t.fire = 0; const g = B.gens.filter(x => x.alive); const s = g.length ? IB.U.pick(g, R.rng) : B.core; IB.Bricks.fireShell(R, cx(s), s.y + s.h, R.paddle.x); }
      } },
  };
  function split(R, t) {
    if (t.gen >= 3) return;
    const B = R.boss, n = 2, g = t.gen + 1;
    for (let i = 0; i < n; i++) {
      const w = t.w * .62, h = t.h * .62;
      const s = part({ role: 'shard', gen: g, type: 'crystal', x: clamp(t.x + (i ? t.w - w : 0), 30, C.W - 30 - w), y: t.y + (R.rng() * 20), w, h, hp: 16 * (.5 ** g) * 1.1, rw: 12, label: '', reflect: true }, B.u, B.rew);
      s.onDeath = split; R.bricks.push(s);
    }
    IB.Bus.emit('split', t);
  }
  const ORDER = ['foundry', 'capacitor', 'siege', 'fractal', 'timekeeper', 'collector', 'gravity'];
  function build(R, n, rng) {
    const idx = Math.floor(n / C.scale.bossEvery) - 1, key = ORDER[((idx % ORDER.length) + ORDER.length) % ORDER.length];
    const cycle = Math.floor(idx / ORDER.length);
    const u = 1, rew = IB.Levels.reward(n) * (R.M.mutations ? 1.6 : 1);
    const B = { key, def: DEFS[key], parts: [], t: {}, u, rew, rate: 1, muts: [] };
    // Bosses are laid out in wide-arena coordinates; in the tall arena they are squeezed sideways afterwards.
    const realW = C.W; C.W = IB.World.SHAPES.wide.W;
    try { DEFS[key].build(R, B, u, rew); } finally { C.W = realW; }
    const nm = cycle + (R.M.mutations ? 1 : 0);
    const pool = IB.U.shuffle(Object.keys(MUTS), rng);
    for (let i = 0; i < Math.min(nm, pool.length); i++) B.muts.push(pool[i]);
    const bricks = B.parts.slice();
    for (const m of B.muts) {
      if (m === 'armored' && B.core.armor !== undefined && B.core.role) B.core.armor = 4;
      if (m === 'frenzy') B.rate = 1.35;
      if (m === 'escort') for (let i = 0; i < 14; i++) bricks.push(part({ type: 'iron', role: 'escort', x: 60 + (i % 7) * 168, y: 320 + Math.floor(i / 7) * 34, w: 150, h: 26, hp: 2, rw: 1, armor: 2, label: '' }, u, rew));
      if (m === 'shielded' && B.core.role) { const g = part({ role: 'gen2', type: 'coil', x: 40, y: 60, w: 80, h: 34, hp: 10, label: 'Coil' }, u, rew); bricks.push(g); B.extraGen = g; }
    }
    for (const b of bricks) { if (b.role === 'escort' || b.role === 'wall') b.boss = false; }
    const k = C.W / IB.World.SHAPES.wide.W;
    if (k !== 1) {
      for (const b of bricks) { const c = b.x + b.w / 2; b.w *= k; b.x = c * k - b.w / 2; if (b.mover) b.mover.x0 = b.x; }
      for (const s of B.slots || []) s.x *= k;
      for (const f of B.fields || []) { f.x *= k; f.rad *= Math.max(.75, k); }
    }
    if (B.core.role) B.core.boss = true;
    B.name = DEFS[key].name;
    if (R.save) (R.save.discovered ||= {})['boss:' + key] = true;
    return { n, kind: 'boss', boss: B, bricks, enemies: [], escal: .6, scaleLog: IB.Levels.unitLog(n), archName: B.name + (B.muts.length ? ' — ' + B.muts.map(m => MUTS[m].name).join(', ') : ''), arch: ['boss'] };
  }
  function tick(R, dt, pdt) {
    const B = R.boss;
    if (B.extraGen && B.extraGen.alive && B.core.role) B.core.shieldedBy = B.core.shieldedBy || B.extraGen;
    if (B.muts.includes('regen') && B.core.alive && B.core.hp < B.core.maxHp) B.core.hp = Math.min(B.core.maxHp, B.core.hp + B.core.maxHp * .006 * dt);
    B.def.tick(R, B, dt, pdt);
  }
  return { DEFS, MUTS, ORDER, build, tick };
})();

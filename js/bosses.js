/* Bosses: multi-part machines with telegraphed attacks, weak points and phases.
   Every boss is assembled from ordinary targets (so every upgrade works on it) plus behaviour.
   A boss every 10 levels (see TIERS); deeper ones add mutations, not just health.
   To add one: an entry in DEFS { name, hint, text, weak, build, tick, hooks? }, a place in TIERS, and optionally a drawing in render.js (BOSS_ART, SHAPE). */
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
    foundry: { name: 'The Foundry', hint: 'Destroy the two generators first', text: 'Manufactures armor around its core, powered by two generators. Furnaces fire at the paddle.',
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
    capacitor: { name: 'The Capacitor', hint: 'After its lightning it takes ×2.5', text: 'Absorbs damage into a charge reserve. When full it discharges three telegraphed lightning columns, then lies open.',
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
          for (const x of B.cols) { const bw = Math.max(60, IB.World.sx(90)); R.zones.push({ kind: 'bolt', x, w: bw, t: .25 }); if (Math.abs(R.paddle.x - x) < bw / 2 + R.paddle.w / 2) { if (R.shield.charges > 0) R.shield.charges--; else S.stunPaddle(R, 1, {}); } }
          B.open = 4; IB.Bus.emit('discharge', { boss: true }); } }
        B.t.zap = (B.t.zap || 0) + dt * B.rate; if (B.t.zap > 5) { B.t.zap = 0; S.hostile(R, { x: cx(c), y: c.y + c.h, vx: (R.paddle.x - cx(c)) * .35, vy: 300, warn: .6, tx: R.paddle.x, kind: 'spark' }); }
      } },
    siege: { name: 'The Siege Engine', hint: 'Break both flank plates first', text: 'Rolls back and forth, building defensive walls and firing aimed bombardments.',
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
    fractal: { name: 'The Fractal', hint: 'It opens every few seconds: hit the heart then', text: 'A crystal heart inside a ring of petals. Every few seconds the ring unfolds into a snowflake and fires a mirrored pattern. Break the heart and two smaller ones grow, each with its own petals.',
      weak: 'Closed, the petals block two thirds of the damage. Unfolded, the heart is bare and takes ×2. The third generation does not split any more.',
      build(R, B, u, rew) {
        const heart = bloom(R, B, 0, C.W / 2, 215, u, rew, []); B.parts.push(heart, ...heart.petals);
        const hearts = () => R.bricks.filter(b => b.alive && b.role === 'heart');
        B.core = { get alive() { return hearts().length > 0; }, get hp() { return hearts().reduce((a, b) => a + b.hp + LATER[b.gen] * b.unit, 0); }, maxHp: heart.maxHp + LATER[0] * heart.unit, x: 0, y: 0, w: 0, h: 0 };
      },
      tick(R, B, dt) {
        const H = R.bricks.filter(b => b.alive && b.role === 'heart'), CY = 7.5; B.t.c = (B.t.c || 0) + dt * B.rate;
        const ph = B.t.c % CY, open = ph > 4.3; if (open && !B.open) { B.open = true; IB.Bus.emit('unfold', {}); for (const h of H) kaleido(R, h, H.length); } else if (!open) B.open = false;
        B.grow = (B.grow || 0) + ((open ? 1 : 0) - (B.grow || 0)) * Math.min(1, dt * 5);
        for (const h of H) { const L = h.petals.filter(p => p.alive);
          h.dmgMult = open ? 2 : L.length ? .34 : 1; h.bare = open;
          h.vx ??= (R.rng() < .5 ? -1 : 1) * (h.gen ? 55 : 18); h.x += h.vx * dt * B.rate; const m = IB.World.sx(150 - h.gen * 25); if (h.x < m) h.vx = Math.abs(h.vx); if (h.x + h.w > C.W - m) h.vx = -Math.abs(h.vx);
          h.y = h.y0 + Math.sin(B.t.c * .8 + h.id) * 16;
          const r = h.ring * (1 + 1.05 * B.grow), a0 = B.t.c * (h.gen % 2 ? -.75 : .75); L.forEach(p => { const a = a0 + p.k * Math.PI * 2 / h.petals.length; p.x = clamp(cx(h) + Math.cos(a) * r * Math.min(1.25, C.W / 1000) - p.w / 2, 6, C.W - 6 - p.w); p.y = clamp(cy(h) + Math.sin(a) * r * .8 - p.h / 2, 54, 470); }); }
        for (const s of R.bricks) { if (!s.alive || s.role !== 'shard') continue; s.x += s.vx * dt * B.rate; s.y += s.vy * dt * B.rate; if (s.x < 16 || s.x + s.w > C.W - 16) s.vx *= -1; if (s.y < 40 || s.y + s.h > 470) s.vy *= -1; s.x = clamp(s.x, 10, C.W - 10 - s.w);
          s.cd -= dt * B.rate; if (s.cd <= 0) { s.cd = 6; IB.Bricks.fireShell(R, cx(s), s.y + s.h, R.paddle.x); } }
      } },
    rival: { name: 'The Rival', hint: 'Return its golden balls with your paddle!', text: 'It has a paddle too. It blocks your balls and serves golden ones at you. Every golden ball you return hurts it and scores a point; every one you miss scores for the Rival.',
      weak: 'At 3 points you win the game: its paddle drops and the core behind it takes ×2.5 for 7 seconds. If it gets 3 points first, it fires a big volley.',
      build(R, B, u, rew) {
        const core = part({ role: 'core', x: C.W / 2 - 150, y: 78, w: 300, h: 56, hp: 21, rw: 80, label: 'Rival' }, u, rew);
        const pad = part({ role: 'rpad', shape: 'rpad', x: C.W / 2 - 95, y: 250, w: 190, h: 20, hp: 1e6, rw: 0, label: '', scrapVal: 0 }, u, rew);
        pad.onHit = (R2, t, ev) => { t.hp = t.maxHp; if (ev.direct) t.lit = .2; }; pad.dmgMult = .001; pad.noNumber = true; pad.indestructible = true;
        B.parts.push(core, pad); B.core = core; B.pad = pad; B.you = 0; B.it = 0;
      },
      tick(R, B, dt) {
        const p = B.pad, W = p.w; if (p.lit > 0) p.lit -= dt;
        if (B.down > 0) { B.down -= dt; B.core.dmgMult = 2.5; p.ghost = true; if (B.down <= 0) { p.ghost = false; B.you = B.it = 0; } return; }
        B.core.dmgMult = .85; const b = R.balls.filter(b => b.vy < 0 && b.y > p.y).sort((a, c) => a.y - c.y)[0], want = (b ? b.x : R.paddle.x) - W / 2;
        p.x = clamp(p.x + clamp(want - p.x, -1, 1) * Math.min(Math.abs(want - p.x), IB.World.sx(430) * dt * B.rate * (B.core.hp < B.core.maxHp * .5 ? 1.25 : 1)), 20, C.W - 20 - W);
        B.t.serve = (B.t.serve || 2.5) + dt * B.rate; if (B.t.serve > 5) { B.t.serve = 0; p.lit = .3;
          const tx = clamp(R.paddle.x + (R.rng() - .5) * IB.World.sx(620), 80, C.W - 80), a = Math.atan2(C.paddle.y - p.y, tx - cx(p));
          S.hostile(R, { x: cx(p), y: p.y + 26, vx: Math.cos(a) * 330, vy: Math.sin(a) * 330, warn: .6, tx, kind: 'serve', r: 12, onPaddle: (R2, h) => { B.you++; IB.Bus.emit('serveBack', { x1: h.x, y1: h.y, x2: cx(p), y2: p.y }); S.damage(R2, B.core, B.core.maxHp * .035, { type: 'impact', src: 'serve', final: true, depth: 2 }); if (B.you >= 3) { B.down = 7; IB.Bus.emit('pickupText', { x: cx(p), y: p.y, text: 'You win this one!', good: true }); } },
            onMiss: R2 => { B.it++; if (B.it >= 3) { B.it = 0; B.you = 0; for (let i = -3; i <= 3; i++) S.hostile(R2, { x: cx(p) + i * 24, y: p.y + 24, vx: i * 62, vy: 300, warn: .7 + Math.abs(i) * .08, kind: 'shell' }); } } }); }
        if (B.core.hp < B.core.maxHp * .5) { B.t.fire = (B.t.fire || 0) + dt * B.rate; if (B.t.fire > 3.6) { B.t.fire = 0; IB.Bricks.fireShell(R, cx(p), p.y + p.h, R.paddle.x); } }
      } },
    burrower: { name: 'The Burrower', hint: 'Shoot the tail. Cutting it in half makes two', text: 'A long armored worm that winds through the arena. Every head spits at you.',
      weak: 'The glowing tail takes ×2.5 damage. Destroy a piece in the middle and the back half grows its own head: quicker, but twice the trouble.',
      build(R, B, u, rew) {
        const segs = Array.from({ length: 10 }, (_, i) => part({ role: 'seg', shape: 'seg', x: 700 - i * 50, y: 120, w: 54, h: 42, hp: 2.3, armor: 1, rw: 9, label: '' }, u, rew)); for (const s of segs) { s.armor = 1; s.onDeath = cut; }
        B.parts.push(...segs); B.worms = [{ segs, x: 727, y: 141, a: 0, trail: Array.from({ length: 130 }, (_, i) => [727 - i * 4, 141]), cd: 2.5, goal: null }];
        const al = () => segs.filter(s => s.alive); B.core = { get alive() { return al().length > 0; }, get hp() { return al().reduce((a, s) => a + s.hp, 0); }, maxHp: segs.reduce((a, s) => a + s.maxHp, 0), x: 0, y: 0, w: 0, h: 0 }; tag(B);
      },
      tick(R, B, dt) {
        const L = worms(B); B.worms = L; tag(B); const all = L.reduce((a, w) => a + w.segs.length, 0), gap = IB.World.sx(50) ** .5 * 7;
        for (const w of L) {
          if (!w.goal || Math.hypot(w.goal[0] - w.x, w.goal[1] - w.y) < 60 || (w.gt -= dt) < 0) { w.goal = [70 + R.rng() * (C.W - 140), 90 + R.rng() * 340]; w.gt = 5; }
          let d = Math.atan2(w.goal[1] - w.y, w.goal[0] - w.x) - w.a; d = Math.atan2(Math.sin(d), Math.cos(d)); const sp = (118 + (10 - all) * 11) * B.rate; w.a += clamp(d, -2.3 * dt, 2.3 * dt); w.x = clamp(w.x + Math.cos(w.a) * sp * dt, 34, C.W - 34); w.y = clamp(w.y + Math.sin(w.a) * sp * dt, 60, 470);
          const T = w.trail; if (!T.length || Math.hypot(T[0][0] - w.x, T[0][1] - w.y) > 4) { T.unshift([w.x, w.y]); if (T.length > 260) T.pop(); }
          w.segAt = []; let k = 0, acc = 0, px = w.x, py = w.y; w.segs.forEach((s, i) => { const need = i * gap; while (k < T.length && acc < need) { acc += Math.hypot(T[k][0] - px, T[k][1] - py); px = T[k][0]; py = T[k][1]; k++; } w.segAt[i] = k; const e = Math.max(0, need - acc) * (T.length ? 1 : 1); s.x = clamp(px - s.w / 2 - (e ? Math.cos(w.a) * e : 0), 4, C.W - 4 - s.w); s.y = clamp(py - s.h / 2 - (e ? Math.sin(w.a) * e : 0), 30, 500); });
          w.cd -= dt * B.rate; if (w.cd <= 0) { w.cd = 3.4 + R.rng() * .8; IB.Bricks.fireShell(R, w.x, w.y + 20, R.paddle.x); } }
      } },
    hive: { name: 'The Hive', hint: 'Break the honeycomb, then the queen', text: 'A queen inside a honeycomb. Every cell hatches bees that dive at your paddle.',
      weak: 'Each living cell protects the queen from 13% of the damage. A cell grows back after 15 seconds, and half of them hold a good pickup.',
      build(R, B, u, rew) {
        const core = part({ role: 'core', shape: 'queen', x: C.W / 2 - 60, y: 150, w: 120, h: 84, hp: 18, rw: 80, label: '' }, u, rew);
        const cells = Array.from({ length: 6 }, (_, i) => { const a = i * Math.PI / 3 + Math.PI / 6; return part({ role: 'cell', shape: 'cell', x: C.W / 2 + Math.cos(a) * 170 - 41, y: 192 + Math.sin(a) * 94 - 32, w: 82, h: 64, hp: 2.6, rw: 7, label: '' }, u, rew); });
        cells.forEach((c, i) => { c.cd = 1.5 + i * .9; c.onDeath = (R2, t) => { t.grow = 15; if (R2.rng() < .5) S.dropPickup(R2, cx(t), cy(t), IB.Pickups.roll(R2, true)); }; });
        B.parts.push(core, ...cells); B.core = core; B.cells = cells;
      },
      tick(R, B, dt) {
        const on = B.cells.filter(c => c.alive), bees = R.enemies.filter(e => e.alive && e.kind === 'bee').length; B.core.dmgMult = 1 - .13 * on.length; let n = bees;
        for (const c of B.cells) { if (!c.alive) { c.grow -= dt * B.rate; if (c.grow <= 0) { c.alive = true; c.hp = c.maxHp * .7; c.st = null; c.cd = 3; R.hashDirty = true; IB.Bus.emit('build', c); } continue; }
          c.cd -= dt * B.rate; if (c.cd > 0 || n >= 5) continue; c.cd = 8; n++; const e = IB.Enemies.make(R, 'bee', 1, B.rew); e.x = cx(c) - e.w / 2; e.y = cy(c); e.home = c; e.cd = 1.5 + R.rng() * 2; R.enemies.push(e); }
        if (R.enemies.length > 24) R.enemies = R.enemies.filter(e => e.alive);
        if (B.core.hp < B.core.maxHp * .5) { B.t.fire = (B.t.fire || 0) + dt * B.rate; if (B.t.fire > 4) { B.t.fire = 0; for (const d of [-90, 90]) IB.Bricks.fireShell(R, cx(B.core), B.core.y + B.core.h, R.paddle.x + d); } }
      } },
    locksmith: { name: 'The Locksmith', hint: 'Hit the glowing dial. 3 clicks open the safe', text: 'A walking safe with four dials. One of them glows.',
      weak: 'Hit the glowing dial and the next one lights up. After 3 clicks the door swings open for 6 seconds: ×4 damage to what is inside. A wrong dial sets off the alarm.',
      build(R, B, u, rew) {
        const core = part({ role: 'core', shape: 'safe', x: C.W / 2 - 115, y: 130, w: 230, h: 120, hp: 17, rw: 100, label: '' }, u, rew);
        const dials = [[-330, 100], [-300, 270], [230, 270], [260, 100]].map(([x, y], i) => { const d = part({ role: 'dial', shape: 'dial', x: C.W / 2 + x, y, w: 72, h: 60, hp: 1e6, rw: 0, scrapVal: 0, label: '' }, u, rew); d.k = i; d.noNumber = true; d.indestructible = true;
          d.onHit = (R2, t, ev) => { t.hp = t.maxHp; t.heatIn = (t.heatIn || 0) + (ev.direct ? 1 : .12); if (t.heatIn < 1 || t.wait > 0 || B.open > 0) return; t.heatIn = 0; t.wait = .5; t.lit = .3;
            if (B.now === i) { B.clicks++; IB.Bus.emit('click', { x: cx(t), y: cy(t), n: B.clicks }); if (B.clicks >= 3) { B.open = 6; B.clicks = 0; B.now = -1; IB.Bus.emit('unfold', {}); } else B.now = IB.U.pick([0, 1, 2, 3].filter(k => k !== i), R2.rng); }
            else if (ev.direct && !(B.alarm > 0)) { B.alarm = 4; for (const dx of [-80, 80]) IB.Bricks.fireShell(R2, cx(t), t.y + t.h, R2.paddle.x + dx); } }; return d; });
        B.parts.push(core, ...dials); B.core = core; B.dials = dials; B.now = 1; B.clicks = 0;
      },
      tick(R, B, dt) {
        for (const d of B.dials) { if (d.wait > 0) d.wait -= dt; if (d.lit > 0) d.lit -= dt; d.x0 ??= d.x; d.glow = B.now === d.k; const want = d.x0 + Math.sin((B.t.c || 0) * .5 + d.k) * IB.World.sx(26) + (d.glow ? (C.W / 2 - d.w / 2 - d.x0) * .4 : 0); d.x = clamp(d.x + clamp(want - d.x, -90 * dt, 90 * dt), 4, C.W - 4 - d.w); } B.t.c = (B.t.c || 0) + dt * B.rate; if (B.alarm > 0) B.alarm -= dt;
        if (B.open > 0) { B.open -= dt; if (B.open <= 0) B.now = Math.floor(R.rng() * 4); } B.core.dmgMult = B.open > 0 ? 4 : .3;
        B.t.fire = (B.t.fire || 0) + dt * B.rate; if (B.t.fire > 3.4 && !(B.open > 0)) { B.t.fire = 0; IB.Bricks.fireShell(R, cx(B.core), B.core.y + B.core.h, R.paddle.x + (R.rng() - .5) * 140); }
      } },
    lighthouse: { name: 'The Lighthouse', hint: 'Balls in the light hit ×3. Get your paddle out of it', text: 'Its light follows your paddle. If it catches you for a second it turns red and burns.',
      weak: 'Balls that fly through the light glow and hit ×3 for a moment, so lead the light to where your balls are. Breaking a lens puts the light out for 5 seconds.',
      build(R, B, u, rew) {
        const core = part({ role: 'core', shape: 'lamp', x: C.W / 2 - 58, y: 70, w: 116, h: 104, hp: 19, rw: 80, label: '' }, u, rew);
        const lens = [-1, 1, -2, 2].map(k => part({ role: 'lens', shape: 'gem', type: 'crystal', x: C.W / 2 + k * 190 - 40, y: Math.abs(k) === 1 ? 210 : 130, w: 80, h: 46, hp: 4.5, rw: 10, label: '' }, u, rew));
        for (const l of lens) l.onDeath = () => { B.dark = 5; B.lock = 0; }; const wall = []; for (let i = 0; i < 12; i++) wall.push(part({ type: i % 3 ? 'stone' : 'iron', role: 'escort', x: 90 + i * 92, y: 320, w: 84, h: 28, hp: 1.3, rw: 1, label: '' }, u, rew));
        B.parts.push(core, ...lens, ...wall); B.core = core; B.lens = lens; B.a = Math.PI / 2; B.wide = .13;
      },
      tick(R, B, dt) {
        const c = B.core, x0 = cx(c), y0 = cy(c), p = R.paddle, d = dt * B.rate; if (B.dark > 0) { B.dark -= dt; c.dmgMult = 1.6; return; } c.dmgMult = .75;
        const want = Math.atan2(p.y - y0, p.x - x0), sp = (.38 + (4 - B.lens.filter(l => l.alive).length) * .06) * (B.burn > 0 ? 0 : 1) * (C.W / 1280) ** .8; B.a += clamp(want - B.a, -sp * d, sp * d);
        const off = Math.abs(want - B.a) * Math.hypot(p.x - x0, p.y - y0), half = B.wide * Math.hypot(p.x - x0, p.y - y0) * .5 + p.w * .3, inL = off < half;
        if (B.burn > 0) { B.burn -= d; if (B.burn <= 0) { IB.Bus.emit('burn', {}); if (inL) { for (let i = 0; i < 2; i++) { if (R.shield.charges > 0) R.shield.charges--; else S.stunPaddle(R, S.STUN.base, {}); } } B.lock = -2.5; B.burn = 0; } }
        else { B.lock = clamp((B.lock || 0) + (inL ? d : -d * 1.5), -2.5, 1.1); if (B.lock >= 1.1) B.burn = .75; }
        for (const b of R.balls) { if (b.stuck) continue; const a = Math.atan2(b.y - y0, b.x - x0); if (Math.abs(a - B.a) < B.wide * .75 && b.y > y0) b.sunlit = .9; }
      },
      hooks: { tick(R, r, dt) { for (const b of R.balls) if (b.sunlit > 0) b.sunlit -= dt; }, preHit(R, r, ev) { if (ev.ball && ev.ball.sunlit > 0) ev.raw *= 3; } } },
    timekeeper: { name: 'The Timekeeper', hint: 'Hit the clock while its face is open: ×4', text: 'Bends local time: slow and fast fields drift across the arena, and its clock face opens on a rhythm.',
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
    collector: { name: 'The Collector', hint: 'Destroy a claw to stagger it', text: 'Two claws lock tractor beams onto the ball, hold it, then hurl it at the paddle.',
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
    gravity: { name: 'The Gravity Architect', hint: 'Destroy the generators, one is always shielded', text: 'Three generators anchor gravity wells that bend every trajectory toward them.',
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
  /* ── The Fractal ── */
  const LATER = [2 * 5 + 4 * 2.4, 2 * 2.4, 0];   // health still hidden inside a heart of generation 0, 1, 2
  /** A heart of generation g with its ring of petals. */
  function bloom(R, B, g, x, y, u, rew, into) {
    const k = [1, .78, .6][g], sx = C.W / IB.World.SHAPES.wide.W, w = 104 * k * (into === R.bricks ? sx ** .5 : 1), h = 78 * k, n = [6, 4, 3][g], hp = [10, 5, 2.4][g];
    const heart = part({ role: 'heart', shape: 'gem', gen: g, type: 'crystal', x: x - w / 2, y: y - h / 2, w, h, hp, rw: [30, 14, 8][g], label: '', reflect: false }, u, rew);
    Object.assign(heart, { y0: y - h / 2, unit: u, ring: [128, 96, 70][g], onDeath: shatter });
    heart.petals = Array.from({ length: n }, (_, i) => { const pw = 50 * k * (into === R.bricks ? sx ** .5 : 1), p = part({ role: 'petal', shape: 'petal', type: 'crystal', x: x - pw / 2, y, w: pw, h: 30 * k, hp: [1.7, 1, .6][g], rw: 2, label: '', reflect: true }, u, rew); p.k = i; p.heart = heart; p.onDeath = chip; return p; });
    return heart;
  }
  /** A broken heart takes its petals with it and leaves two smaller hearts behind. */
  function shatter(R, t) {
    const B = R.boss; t.petals.forEach((p, i) => S.later(R, .05 + i * .05, () => { p.onDeath = null; if (p.alive) S.kill(R, p, { src: 'fractal', depth: 9 }); }));
    if (t.gen < 2) for (const d of [-1, 1]) { const h = bloom(R, B, t.gen + 1, clamp(cx(t) + d * IB.World.sx(150), 90, C.W - 90), clamp(t.y0 + t.h / 2 + (d > 0 ? 34 : -22), 120, 300), B.u, B.rew, R.bricks); h.vx = d * 55; R.bricks.push(h, ...h.petals); }
    IB.Bus.emit('split', t);
  }
  /** A broken petal leaves one small shard that flies on its own (it does not have to be destroyed to win). */
  function chip(R, t) { if (R.bricks.filter(b => b.alive && b.role === 'shard').length >= 6) return; const B = R.boss, a = R.rng() * 6.3, q = part({ role: 'shard', shape: 'petal', type: 'crystal', x: cx(t) - 14, y: cy(t) - 10, w: 28, h: 20, hp: .5, rw: 1, label: '', reflect: true }, B.u, B.rew); Object.assign(q, { vx: Math.cos(a) * 120, vy: Math.sin(a) * 80, cd: 3 + R.rng() * 3 }); R.bricks.push(q); }
  /** Mirrored shot pattern: one shot at you, the rest left and right of it at equal distances. Stand in a gap. */
  function kaleido(R, h, hearts) { const n = hearts > 2 ? 1 : 2, y = h.y + h.h, sp = 270; for (let i = -n; i <= n; i++) { const tx = R.paddle.x + i * Math.max(150, R.paddle.w * 1.15), a = Math.atan2(C.paddle.y - y, tx - cx(h)); S.hostile(R, { x: cx(h), y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, warn: .8, tx, kind: 'spark' }); } }

  /* ── The Burrower: worms are chains of segments that follow their head's trail ── */
  const worms = B => B.worms.filter(w => (w.segs = w.segs.filter(s => s.alive)).length);
  function cut(R, t) { const B = R.boss, w = B.worms.find(w => w.segs.includes(t)); if (!w) return; const i = w.segs.indexOf(t), back = w.segs.slice(i + 1), front = w.segs.slice(0, i); w.segs = front;
    if (back.length) { const h = back[0]; B.worms.push({ segs: back, x: cx(h), y: cy(h), a: Math.atan2(h.y - t.y, h.x - t.x), trail: w.trail.slice(w.segAt ? w.segAt[i + 1] || 0 : 0), cd: 1.5 + R.rng() * 1.5, goal: null }); IB.Bus.emit('split', t); } }
  /** Which segment is a head, which one is the soft tail. */
  const tag = B => { for (const w of worms(B)) w.segs.forEach((s, i) => { s.head = i === 0; s.tail = i === w.segs.length - 1; s.armor = s.tail ? 0 : s.armor; s.dmgMult = s.tail ? 2.5 : .8; }); };

  /* WHICH BOSS WHEN. Four tiers, one boss of each per 40 levels. Within a tier, a boss you have never met comes first, then a random one,
     so two runs rarely show the same machines. The order is fixed when a run meets its first boss and saved with it (R.bosses). */
  const TIERS = [['foundry', 'siege', 'rival'], ['capacitor', 'hive', 'collector'], ['burrower', 'locksmith', 'timekeeper'], ['fractal', 'lighthouse', 'gravity']];
  const ORDER = TIERS.flat(), LEGACY = ['foundry', 'capacitor', 'siege', 'fractal', 'timekeeper', 'collector', 'gravity'];
  function plan(R) { const rng = IB.U.mulberry32((R.seed ^ 0x5eed) >>> 0), seen = (R.save && R.save.discovered) || {}, T = TIERS.map(t => IB.U.shuffle(t.slice(), rng).sort((a, b) => !!seen['boss:' + a] - !!seen['boss:' + b])), out = []; for (let k = 0; k < 3; k++) for (const t of T) out.push(t[k]); return out; }
  const TOUGH = { foundry: .27, siege: .3, rival: 1.25, capacitor: .65, hive: .38, collector: .5, burrower: 1.9, locksmith: .25, timekeeper: 1.05, fractal: .65, lighthouse: .95, gravity: .6 };
  /** The boss of level n in this run (used by the map, so you can prepare for it). */
  const at = (R, n) => { const L = R.bosses ||= plan(R), i = Math.floor(n / C.scale.bossEvery) - 1; return L[((i % L.length) + L.length) % L.length]; };
  function build(R, n, rng) {
    const idx = Math.floor(n / C.scale.bossEvery) - 1, key = at(R, n);
    const cycle = Math.floor(idx / 6);
    const u = 1, rew = IB.Levels.reward(n) * (R.M.mutations ? 1.6 : 1);
    const B = { key, def: DEFS[key], parts: [], t: {}, u, rew, rate: 1, muts: [] };
    // Bosses are laid out in wide-arena coordinates; in the tall arena they are squeezed sideways afterwards.
    const realW = C.W; C.W = IB.World.SHAPES.wide.W;
    try { DEFS[key].build(R, B, u, rew); } finally { C.W = realW; }
    const nm = cycle + (R.M.mutations ? 1 : 0);
    const pool = IB.U.shuffle(Object.keys(MUTS), rng);
    for (let i = 0; i < Math.min(nm, pool.length); i++) B.muts.push(pool[i]);
    // TOUGH evens the bosses out: each should take about as long as the others with the same build (tests/boss_balance.js)
    const tf = TOUGH[key] || 1; for (const b of B.parts) if (b.hp < 1e5) { b.hp *= tf; b.maxHp *= tf; } B.u = u * tf; for (const h of B.parts) if (h.unit) h.unit = B.u; if (B.cap) B.cap *= tf; if (key === 'fractal') { const h = B.parts[0]; Object.defineProperty(B.core, 'maxHp', { value: h.maxHp + LATER[0] * h.unit }); } else if (key === 'burrower') B.core.maxHp *= tf;
    const bricks = B.parts.slice();
    for (const m of B.muts) {
      if (m === 'armored' && B.core.armor !== undefined && B.core.role) B.core.armor = 4;
      if (m === 'frenzy') B.rate = 1.35;
      if (m === 'escort') for (let i = 0; i < 14; i++) bricks.push(part({ type: 'iron', role: 'escort', x: 60 + (i % 7) * 168, y: 320 + Math.floor(i / 7) * 34, w: 150, h: 26, hp: 2, rw: 1, armor: 2, label: '' }, u, rew));
      if (m === 'shielded' && B.core.role) { const g = part({ role: 'gen2', type: 'coil', x: 40, y: 60, w: 80, h: 34, hp: 10, label: 'Coil' }, u, rew); bricks.push(g); B.extraGen = g; }
    }
    for (const b of bricks) { if (b.role === 'escort' || b.role === 'wall') b.boss = false; if (b.y0 != null) b.y0 = b.y; }
    const k = C.W / IB.World.SHAPES.wide.W;
    if (k !== 1) {
      for (const b of bricks) { const c = b.x + b.w / 2; b.w *= k; b.x = c * k - b.w / 2; if (b.mover) b.mover.x0 = b.x; }
      for (const s of B.slots || []) s.x *= k;
      for (const w of B.worms || []) { w.x *= k; for (const p of w.trail) p[0] *= k; }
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
  return { DEFS, MUTS, ORDER, TIERS, LEGACY, at, plan, build, tick };
})();

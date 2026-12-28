/* Brick types, moving enemies and the endless procedural level generator. */
IB.Bricks = (() => {
  const S = IB.Sim, { clamp } = IB.U;
  const cx = t => t.x + t.w / 2, cy = t => t.y + t.h / 2;
  const types = {
    stone: { name: 'Stone block', mat: 'stone', hp: 1, reward: 1, text: 'Plain masonry.' },
    iron: { name: 'Iron plate', mat: 'iron', hp: 1.3, reward: 1.4, text: 'Armor plates absorb most of each impact; every direct hit tears one off.' },
    pillar: { name: 'Support pillar', mat: 'brass', hp: 1.5, reward: 1.3, text: 'Holds up the bricks above it. Destroy it and the weight comes down on them (1.5× ball damage).',
      onDeath(R, t) { const above = S.query(R, t.x + 4, t.y - 12, t.x + t.w - 4, t.y - 2, []).filter(n => n !== t && n.y < t.y);
        for (const n of above) S.later(R, .1, () => S.damage(R, n, 1.5, { type: 'collapse', src: 'support', depth: 1, proc: .3 })); } },
    powder: { name: 'Powder keg', mat: 'keg', hp: .8, reward: 1.2, text: 'Explodes when destroyed: 2.5× ball damage to everything nearby.',
      onDeath(R, t) { const k = R.M.volatile ? 2 : 1; S.later(R, .08, () => S.areaDamage(R, cx(t), cy(t), 90, 2.5 * k, { type: 'explosion', src: 'keg', depth: 1, proc: .3, exclude: t, max: 14 })); } },
    coil: { name: 'Shield coil', mat: 'copper', hp: 1.4, reward: 1.8, text: 'Projects a field: bricks it covers take only 15% damage until the coil falls.' },
    moss: { name: 'Living stone', mat: 'moss', hp: 1.1, reward: 1.3, text: 'Regrows 5% of its health per game-second when left alone for 2 seconds.' },
    cannon: { name: 'Bombard', mat: 'cannon', hp: 1.2, reward: 2, text: 'Fires telegraphed shells at the paddle. A hit stuns the paddle briefly.' },
    gold: { name: 'Gold ingot', mat: 'gold', hp: 1, reward: 6, scrap: 1.5, text: 'Worth six times the points and extra scrap.' },
    crystal: { name: 'Refractor', mat: 'crystal', hp: .9, reward: 1.3, reflect: true, text: 'Bends balls off at unpredictable angles half the time.' },
    phase: { name: 'Phase block', mat: 'phase', hp: 1, reward: 1.5, text: 'Flickers between solid and intangible every 2.5 game-seconds.' },
    relay: { name: 'Linked relay', mat: 'relay', hp: 1.2, reward: 1.5, text: 'Paired relays share half of all damage either one takes.' },
    strongbox: { name: 'Strongbox', mat: 'box', hp: 2.2, reward: 3, scrap: 3, text: 'Tough, but always drops a good pickup and lots of scrap.',
      onDeath(R, t) { S.dropPickup(R, cx(t), cy(t), IB.Pickups.roll(R, true)); } },
    fuse: { name: 'Fuse bomb', mat: 'fuse', hp: .9, reward: 2, text: 'Once damaged, explodes 3 s later: 4× ball damage nearby — and two shells at your paddle.',
      onDeath(R, t) { S.later(R, .05, () => S.areaDamage(R, cx(t), cy(t), 115, 4, { type: 'explosion', src: 'fuse', depth: 1, proc: .3, exclude: t, max: 18 }));
        for (let i = 0; i < 2; i++) fireShell(R, cx(t), t.y + t.h, R.paddle.x + (i ? 70 : -70)); } },
    boss: { name: 'Boss component', mat: 'boss', hp: 1, reward: 1 },
  };
  function tick(R, dt) {
    for (const t of R.bricks) {
      if (!t.alive) continue;
      if (t.hitT > 0) t.hitT -= dt;
      if (t.mover) { t.mover.p += dt * t.mover.s; t.x = t.mover.x0 + Math.sin(t.mover.p) * t.mover.a; }
      switch (t.type) {
        case 'moss': t.idle = (t.idle || 0) + dt; if (t.hitT > 0) t.idle = 0; if (t.idle > 2 && t.hp < t.maxHp) { t.hp = Math.min(t.maxHp, t.hp + t.maxHp * .05 * dt); t.dirty = true; } break;
        case 'cannon': t.cd = (t.cd ?? 3 + R.rng() * 3) - dt; if (t.cd <= 0) { t.cd = Math.max(3, 6.5 - R.level * .03) + R.rng() * 2; fireShell(R, cx(t), t.y + t.h, R.paddle.x); } break;
        case 'phase': t.ph = (t.ph || 0) + dt; t.phaseOff = (t.ph % 5) > 2.5; t.phase = true; break;
        case 'fuse': if (!t.lit && t.hp < t.maxHp) { t.lit = true; t.fuse = 3; } if (t.lit) { t.fuse -= dt; if (t.fuse <= 0) S.damage(R, t, t.hp + 1, { type: 'explosion', src: 'fuse', final: true, depth: 2, noProc: true }); } break;
      }
    }
  }
  /** Telegraphed shell: shows a warning marker at the target for 0.7s before falling. */
  function fireShell(R, x, y, tx) {
    const ang = Math.atan2(IB.CFG.paddle.y - y, tx - x), sp = 300 + Math.min(200, R.level * 2);
    S.hostile(R, { x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, warn: .7, tx, kind: 'shell' });
  }
  function link(R, bricks) {
    const coils = bricks.filter(t => t.type === 'coil');
    for (const t of bricks) { if (t.type === 'coil') continue; const c = coils.find(c => Math.hypot(cx(c) - cx(t), cy(c) - cy(t)) < 140); if (c) t.shieldedBy = c; }
    const relays = bricks.filter(t => t.type === 'relay');
    for (let i = 0; i + 1 < relays.length; i += 2) { relays[i].partner = relays[i + 1]; relays[i + 1].partner = relays[i]; }
  }
  return { types, tick, fireShell, link };
})();

IB.Enemies = (() => {
  const S = IB.Sim, C = IB.CFG;
  const cx = t => t.x + t.w / 2, cy = t => t.y + t.h / 2;
  const kinds = {
    tinker: { name: 'Tinker drone', text: 'Repairs the most damaged brick every few seconds.', hp: 3, w: 34, h: 22 },
    warden: { name: 'Warden drone', text: 'Projects a shield onto a brick; destroy the warden to drop it.', hp: 4, w: 36, h: 24 },
    bomber: { name: 'Bomber', text: 'Crosses the arena dropping telegraphed bombs.', hp: 3.5, w: 44, h: 22 },
  };
  function make(R, kind, u, reward) {
    const k = kinds[kind];
    return { id: 'e' + Math.random().toString(36).slice(2, 8), enemy: true, kind, type: null, x: 100 + R.rng() * (C.W - 200), y: 30 + R.rng() * 40, w: k.w, h: k.h,
      hp: u * k.hp, maxHp: u * k.hp, alive: true, armor: 0, reward: reward * 3, scrapVal: 1, vx: (R.rng() < .5 ? -1 : 1) * (70 + R.rng() * 50), t: 0, cd: 2 + R.rng() * 2 };
  }
  function tick(R, dt) {
    for (const e of R.enemies) {
      if (!e.alive) continue;
      const f = e.st && e.st.frozen > 0 ? .5 : 1, d = dt * f;
      e.t += d; e.cd -= d; if (e.stunT > 0) { e.stunT -= d; continue; }
      e.x += e.vx * d; if (e.x < 20 || e.x + e.w > C.W - 20) e.vx *= -1;
      e.y = (e.baseY ??= e.y) + Math.sin(e.t * 1.7) * 12;
      if (e.cd > 0) continue;
      if (e.kind === 'tinker') { e.cd = 3.2; const t = R.bricks.filter(b => b.alive && b.hp < b.maxHp).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
        if (t) { t.hp = Math.min(t.maxHp, t.hp + t.maxHp * .12); t.dirty = true; IB.Bus.emit('repair', { x1: cx(e), y1: cy(e), x2: cx(t), y2: cy(t) }); } }
      else if (e.kind === 'warden') { e.cd = 5; if (e.shielding) e.shielding.shieldedBy = null; const c = R.bricks.filter(b => b.alive && !b.shieldedBy && !b.boss); if (c.length) { e.shielding = IB.U.pick(c, R.rng); e.shielding.shieldedBy = e; } }
      else if (e.kind === 'bomber') { e.cd = Math.max(3, 5.5 - R.level * .02); S.hostile(R, { x: cx(e), y: e.y + e.h, vx: 0, vy: 260, warn: .6, tx: cx(e), kind: 'bomb', r: 9 }); }
    }
  }
  function onDeath(R, e) { if (e.shielding) e.shielding.shieldedBy = null; IB.Bus.emit('enemyDown', e); }
  return { kinds, make, tick, onDeath };
})();

IB.Levels = (() => {
  const C = IB.CFG, { clamp, mulberry32, shuffle } = IB.U;
  // health exponent grows slightly faster with depth (quadratic term): it always overtakes a build's polynomial growth eventually
  // evoHp: bricks toughen by +80% between levels 6 and 20, the stretch where builds start to evolve
  const evoGate = n => { const k = Math.max(0, Math.min(1, (n - 6) / 14)); return Math.log(1 + C.scale.evoHp * k * k * (3 - 2 * k)); };
  const unitLog = n => evoGate(n) + (n - 1) * Math.log(C.scale.hpGrowth) + C.scale.hpQuad * (n - 1) ** 2 + Math.log(1 + C.scale.hpLinear * (n - 1));
  const unit = n => Math.exp(unitLog(n));   // brick health unit (real size); combat stores health relative to it
  const reward = n => C.scale.rewardBase * Math.exp(Math.min(667, (n - 1) * Math.log(C.scale.rewardGrowth) + C.scale.rewardQuad * (n - 1) ** 2));   // points per ordinary brick
  const brickCount = n => 20 + 4 * (n - 1);
  const cols = n => Math.min(C.grid.maxCols, C.grid.minCols + Math.floor((n - 1) / 3));
  const PATTERNS = {
    wall: (c, r) => -r, pyramid: (c, r, Cn, Rn) => -Math.abs(c - (Cn - 1) / 2) / (Cn / 2) + r / Rn,
    diamond: (c, r, Cn, Rn) => -(Math.abs(c - (Cn - 1) / 2) / (Cn / 2) + Math.abs(r - (Rn - 1) / 2) / (Rn / 2)),
    checker: (c, r, Cn, Rn) => ((c + r) % 2 === 0 ? 2 : 0) - r / Rn, columns: (c, r, Cn, Rn) => (c % 3 !== 2 ? 2 : 0) - r / Rn,
    towers: (c, r, Cn, Rn) => (Math.abs(c - Cn * .25) < Cn * .14 || Math.abs(c - Cn * .75) < Cn * .14 ? 2 : 0) - r / Rn,
    arch: (c, r, Cn, Rn) => { const dx = (c - (Cn - 1) / 2) / (Cn / 2), dy = r / Rn; const d = Math.abs(Math.hypot(dx, dy * 1.4) - .75); return -d; },
    scatter: (c, r, Cn, Rn, rng) => rng(),
  };
  /* Archetypes. `min` = first level it can appear. `bad` = archetypes it must never be combined with. */
  const ARCH = {
    masonry: { name: 'Masonry wall', min: 1, w: 3, escal: 1 },
    fortress: { name: 'Layered fortress', min: 3, w: 2, escal: .85, bad: ['phase'] },
    lattice: { name: 'Fragile lattice', min: 4, w: 2, escal: 1, bad: [] },
    powderworks: { name: 'Powder works', min: 5, w: 1.5, escal: 1.1 },
    sliding: { name: 'Shifting rows', min: 6, w: 1.5, escal: .95, bad: ['phase', 'relaynet'] },
    battery: { name: 'Gun battery', min: 6, w: 1.5, escal: .95, bad: ['shieldnet'] },
    shieldnet: { name: 'Shield network', min: 7, w: 1.5, escal: .9, bad: ['battery'] },
    garden: { name: 'Overgrown ruin', min: 8, w: 1, escal: .95, bad: ['fortress'] },
    prism: { name: 'Prism hall', min: 9, w: 1, escal: 1 },
    phase: { name: 'Phase gallery', min: 11, w: 1, escal: 1, bad: ['sliding', 'fortress'] },
    relaynet: { name: 'Relay network', min: 12, w: 1, escal: .95, bad: ['sliding'] },
    strongroom: { name: 'Strongroom', min: 9, w: .8, escal: 1, bad: ['phase'] },
    minefield: { name: 'Minefield', min: 7, w: 1, escal: 1.05 },
  };
  function pickArch(R, n, rng) {
    const avail = Object.entries(ARCH).filter(([k, a]) => n >= a.min);
    const main = IB.U.weightedPick(avail, ([k, a]) => a.w, rng)[0];
    const res = [main];
    if (n >= 10 && rng() < Math.min(.7, .2 + n * .01)) {           // combination levels, respecting compatibility
      const ok = avail.filter(([k, a]) => k !== main && !(ARCH[main].bad || []).includes(k) && !(a.bad || []).includes(main) && k !== 'masonry');
      if (ok.length) res.push(IB.U.pick(ok, rng)[0]);
    }
    return res;
  }
  function build(R, n, kind) {
    const rng = mulberry32((R.seed ^ (n * 2654435761)) >>> 0);
    if (kind === 'boss' || (n % C.scale.bossEvery === 0 && kind !== 'treasure')) return IB.Bosses.build(R, n, rng);
    const f = C.field, g = C.grid, curses = R.curses || [];
    const elite = kind === 'elite' || kind === 'siege', treasure = kind === 'treasure';
    const arch = treasure ? ['masonry'] : pickArch(R, n, rng);
    const Cn = cols(n), count = Math.round(brickCount(n) * (kind === 'siege' ? 1.2 : 1));
    const Rn = clamp(Math.ceil(count / Cn) + 1, g.minRows, g.maxRows);
    const patKeys = n === 1 ? ['wall'] : Object.keys(PATTERNS).filter(k => n >= 2 || k === 'wall');
    const pat = treasure ? 'diamond' : patKeys[Math.floor(rng() * patKeys.length)];
    const cells = [];
    for (let r = 0; r < Rn; r++) for (let c = 0; c < Cn; c++) cells.push({ c, r, p: PATTERNS[pat](c, r, Cn, Rn, rng) + rng() * 1e-3 });
    cells.sort((a, b) => b.p - a.p);
    const placed = Math.min(count, cells.length), surplus = count - placed;
    const bw = (C.W - 2 * f.side - f.gap * (Cn - 1)) / Cn;
    const top = f.top + Math.max(0, 8 - Rn) * 20;   // small formations sit lower: shorter trips, faster early levels
    const u = (elite ? 1.8 : 1) * (treasure ? .8 : 1) * (curses.includes('greed') ? 1.2 : 1) * (1 + surplus / Math.max(1, placed));
    const rew = reward(n) * (elite ? 2.5 : 1);
    const bricks = [];
    let id = 1;
    for (const cell of cells.slice(0, placed)) {
      const row = cell.r, t = Rn > 1 ? 1 - row / (Rn - 1) : 1;
      const typ = chooseType(R, n, arch, cell, Cn, Rn, rng, treasure);
      const T = IB.Bricks.types[typ];
      const hp = u * (.65 + .7 * t) * T.hp;
      const b = { id: id++, type: typ, x: f.side + cell.c * (bw + f.gap), y: top + row * (f.brickH + f.gap), w: bw, h: f.brickH, hp, maxHp: hp, alive: true,
        armor: typ === 'iron' ? 2 + Math.min(4, Math.floor(n / 12)) + (elite ? 1 : 0) : 0, reward: rew * T.reward, scrapVal: T.scrap ?? .18, elite, row, col: cell.c, reflect: !!T.reflect };
      if (typ === 'phase') b.ph = rng() * 5;
      b.shade = Math.min(3, Math.floor(t * 4 * .999));          // tougher rows use darker stone
      bricks.push(b);
    }
    if (arch.includes('sliding') || curses.includes('geometry')) {
      const rows = shuffle([...new Set(bricks.map(b => b.row))], rng).slice(0, curses.includes('geometry') ? 3 : 2);
      for (const b of bricks) if (rows.includes(b.row)) b.mover = { x0: b.x, a: Math.min(60, b.w * .9), s: .8 + rng() * .5, p: b.row };
    }
    const maxCannons = Math.min(6, 2 + Math.floor(n / 10)); let nc = 0;
    for (const b of bricks) if (b.type === 'cannon' && ++nc > maxCannons) { b.type = 'iron'; b.armor = 2; }
    IB.Bricks.link(R, bricks);
    // enemies
    const enemies = [];
    if (n >= 8 && !treasure) {
      const ne = Math.min(4, 1 + Math.floor((n - 8) / 12) + (elite ? 1 : 0));
      const ks = n >= 14 ? ['tinker', 'warden', 'bomber'] : n >= 10 ? ['tinker', 'bomber'] : ['tinker'];
      for (let i = 0; i < ne; i++) enemies.push(IB.Enemies.make(R, ks[Math.floor(rng() * ks.length)], 1.5, rew));
    }
    const escal = Math.min(...arch.map(a => ARCH[a].escal)) * (curses.includes('accel') ? 1.3 : 1);
    return { n, kind, elite, treasure, scaleLog: unitLog(n), arch, archName: arch.map(a => ARCH[a].name).join(' + '), pattern: pat, bricks, enemies, escal,
      total: bricks.reduce((s, b) => s + b.maxHp, 0) };
  }
  function chooseType(R, n, arch, cell, Cn, Rn, rng, treasure) {
    if (treasure) return rng() < .35 ? 'gold' : 'stone';
    const has = k => arch.includes(k), r = rng(), front = cell.r >= Rn - 2, back = cell.r === 0;
    if (has('fortress')) { if (front) return 'iron'; if (cell.c % 4 === 1 && cell.r > 0) return 'pillar'; }
    if (has('lattice') && cell.c % 3 === 1) return 'pillar';
    if (has('powderworks') && r < .18) return 'powder';
    if (has('battery') && back && cell.c % 3 === 1 && rng() < .7) return 'cannon';
    if (has('battery') && front) return 'iron';
    if (has('shieldnet') && cell.c % 5 === 2 && cell.r % 3 === 1) return 'coil';
    if (has('garden') && r < .45) return 'moss';
    if (has('prism') && r < .4) return 'crystal';
    if (has('phase') && r < .45) return 'phase';
    if (has('relaynet') && r < .3) return 'relay';
    if (has('strongroom')) { if (cell.r >= 1 && cell.r <= 2 && cell.c % 3 === 1) return 'strongbox'; if (front || back) return 'iron'; }
    if (has('minefield') && r < .14) return 'fuse';
    // background sprinkling once unlocked
    const r2 = rng();
    if (n >= 3 && r2 < .08 + Math.min(.12, n * .002)) return 'iron';
    if (n >= 5 && r2 < .12 + (R.M.volatile ? .06 : 0)) return 'powder';
    if (n >= 6 && back && r2 < .16 && Math.min(6, 2 + Math.floor(n / 10)) > 0) return 'cannon';
    if (n >= 4 && r2 < .2) return 'pillar';
    if (n >= 7 && r2 > .96) return 'fuse';
    if (n >= 4 && rng() < .015) return 'strongbox';
    if (rng() < .012) return 'gold';
    return 'stone';
  }
  return { build, unit, unitLog, reward, brickCount, cols, ARCH, PATTERNS };
})();

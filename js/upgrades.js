/* Run-long upgrade families. One family = one mechanic; ranks scale it, milestones add behaviour,
   evolutions combine two families into something new. Hooks: (R, rank, ev). See sim.js HOOKS. */
IB.Upgrades = (() => {
  const S = IB.Sim, St = IB.Status, { clamp, fmt, pct, dist2 } = IB.U;
  const C = IB.CFG;
  const cx = t => t.x + t.w / 2, cy = t => t.y + t.h / 2;
  const L = [];
  const fam = (o) => { L.push(Object.assign({ max: Infinity, tags: [], syn: [], milestones: {}, weight: 1 }, o)); };
  const eff = (R, b) => (b ? b.power : 1) * Math.exp(R.M.dmgLog - R.scaleLog) * R.mod.dmg;           // effective damage of a ball, for hp budgets
  const ballsAlive = R => R.balls.filter(b => b.alive && !b.stuck).length;
  const multiSource = R => R.upg.replication || R.upg.swarm || R.M.startBalls > 1 || R.upg.fusion;

  /* ============ BALL PHYSICS ============ */
  fam({ id: 'replication', name: 'Ball Replication', cat: 'ball', tags: ['multiball'], syn: ['fusion', 'tether', 'orbitals', 'compensation'],
    text: 'Destruction milestones generate secondary balls.',
    desc: r => `Every ${Math.max(4, 14 - r)} destroyed targets spawn a secondary ball with ${pct(R0().M?.secondaryDmg ?? .5)} power${r >= 10 ? ' (+25%)' : ''}. Past ${C.maxBalls} balls a spawn becomes a fragment burst instead.`,
    milestones: { 5: 'Kills by secondary balls count double.', 10: 'Spawned balls carry +25% power.' },
    hooks: { kill(R, r, ev) {
      const n = ev.ball && !ev.ball.main && r >= 5 ? 2 : 1;
      R.counters.repl = (R.counters.repl || 0) + n;
      const need = Math.max(4, 14 - r);
      if (R.counters.repl >= need) { R.counters.repl -= need; S.spawnBall(R, ev.x, ev.y, { power: R.M.secondaryDmg * (r >= 10 ? 1.25 : 1) * (1 + r * .03) }); }
    } } });
  fam({ id: 'pierce', name: 'Penetrating Momentum', cat: 'ball', tags: ['impact'], syn: ['cleave', 'charge', 'magnet'],
    text: 'Balls punch through bricks they destroy, spending a durability budget that refills at the paddle.',
    desc: r => `After each paddle rebound a ball can pass through destroyed bricks worth ${(0.6 + r * .6).toFixed(1)}× its own damage.`,
    milestones: { 5: 'Each pierce sends out a small shock pulse.' },
    hooks: { paddle(R, r, ev) { ev.ball.pierce = (0.6 + r * .6) * eff(R, ev.ball); },
      spawnBall(R, r, b) { b.pierce = (0.6 + r * .6) * eff(R, b); },
      levelStart(R, r) { R._pierceInit = true; },
      hit(R, r, ev) { if (r >= 5 && ev.killed && ev.ball && ev.ball.pierce > 0) S.areaDamage(R, ev.x, ev.y, 50, ev.raw * .3, { type: 'shock', src: 'pierce', depth: 1, proc: .3, exclude: ev.t, max: 4 }); } } });
  fam({ id: 'elastic', name: 'Elasticity Engine', cat: 'ball', tags: ['impact', 'precision'], syn: ['shockwave', 'homing'],
    text: 'Wall ricochets store energy that the next brick impact spends.',
    desc: r => `Each wall bounce stores a stack (max ${4 + 2 * r}); the next brick hit deals +${pct(.12 + r * .03)} per stack.`,
    milestones: { 5: 'Hitting with a full store releases a shockwave.' },
    hooks: { wall(R, r, ev) { ev.ball.elastic = Math.min(4 + 2 * r, (ev.ball.elastic || 0) + 1); },
      preHit(R, r, ev) { const b = ev.ball; if (!b.elastic) return; const full = b.elastic >= 4 + 2 * r; ev.raw *= 1 + b.elastic * (.12 + r * .03); b.elastic = 0;
        if (full && r >= 5) S.later(R, 0, () => S.areaDamage(R, ev.x, ev.y, 110, ev.raw * .4, { type: 'shock', src: 'elastic', depth: 1, proc: .4, max: 12 })); } } });
  fam({ id: 'homing', name: 'Homing Core', cat: 'ball', tags: ['precision'], syn: ['bounty', 'weakpoint', 'elastic'],
    text: 'Balls bend toward bounties, weak points, then the nearest target.',
    desc: r => `Main ball turns up to ${Math.min(4, .5 + r * .35).toFixed(2)} rad/s toward targets${r > 10 ? `; extra ranks +${(r - 10) * 4}% damage` : ''}.`,
    milestones: { 5: 'Secondary balls home too.' },
    hooks: { tick(R, r, dt) {
      const rate = Math.min(4, .5 + r * .35) * dt;
      for (const b of R.balls) { if (b.stuck || b.held || (!b.main && r < 5)) continue;
        if (b.vy > 0 && b.y > C.H * .55) continue;
        const t = S.nearest(R, b.x, b.y, null, x => x.bounty || x.weak) || S.nearest(R, b.x, b.y);
        if (t) S.steerBall(b, cx(t), cy(t), rate); }
    }, preHit(R, r, ev) { if (r > 10) ev.raw *= 1 + (r - 10) * .04; } } });
  fam({ id: 'orbitals', name: 'Orbital Satellites', cat: 'ball', tags: ['multiball', 'impact'], syn: ['replication', 'fusion'],
    text: 'Satellites orbit the ball and grind bricks independently.',
    desc: r => `${Math.min(6, 1 + (r >> 1))} satellite${r > 1 ? 's' : ''} orbit the main ball, each dealing ${pct(.3 + r * .12)} ball damage on contact${r > 10 ? `, ×${(1 + (r - 10) * .15).toFixed(2)} past the 6-satellite cap` : ''}.`,
    milestones: { 5: 'Secondary balls get one satellite each.' },
    hooks: { tick(R, r, dt) {
      R.orbA = (R.orbA || 0) + dt * 4;
      const n = Math.min(6, 1 + (r >> 1)), k = (.3 + r * .12) * (r > 10 ? 1 + (r - 10) * .15 : 1);
      for (const b of R.balls) { if (b.stuck) continue; const cnt = b.main ? n : r >= 5 ? 1 : 0; b.orb = cnt;
        for (let i = 0; i < cnt; i++) { const a = R.orbA + i * Math.PI * 2 / cnt, ox = b.x + Math.cos(a) * (b.r + 26), oy = b.y + Math.sin(a) * (b.r + 26);
          for (const t of S.query(R, ox - 5, oy - 5, ox + 5, oy + 5, [])) { if ((t._orb || 0) > R.realT) continue; t._orb = R.realT + .2; S.damage(R, t, b.power * k, { type: 'impact', src: 'orbitals', depth: 1, proc: .3, x: ox, y: oy }); } } }
    } } });
  /* Ball Fusion: secondary balls near each other are drawn together, so fusing actually happens. */
  const fuseRange = r => Math.min(360, 190 + r * 20), fusePull = r => 3.2 + r * .3;
  fam({ id: 'fusion', name: 'Ball Fusion', cat: 'ball', tags: ['multiball'], syn: ['replication', 'orbitals', 'monolith'],
    text: 'Secondary balls attract each other and merge into larger, stronger balls.',
    desc: r => `Secondary balls within ${IB.U.bw(fuseRange(r))} curve toward each other and fuse on contact: the survivor gains ${pct(1.15 + r * .05)} of the other's power and grows.`,
    milestones: { 5: 'Secondary balls are also drawn into the main ball and fuse into it, adding half their power.' },
    needs: R => multiSource(R),
    hooks: { tick(R, r, dt) {
      const bs = R.balls.filter(b => b.alive !== false && !b.stuck && !b.held && !b.ghost); if (bs.length < 2) return;
      const rng2 = fuseRange(r) ** 2;
      for (const a of bs) {   // steer each secondary ball toward its nearest fusion partner
        if (a.main) continue; let best = null, bd = rng2;
        for (const o of bs) { if (o === a || (o.main && r < 5)) continue; const d = dist2(a.x, a.y, o.x, o.y); if (d < bd) { bd = d; best = o; } }
        if (best) S.steerBall(a, best.x, best.y, fusePull(r) * dt);
      }
      for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
        const a = bs[i], b = bs[j]; if (!a.alive || !b.alive) continue;
        if (a.main && b.main) continue; if ((a.main || b.main) && r < 5) continue;
        if (dist2(a.x, a.y, b.x, b.y) > (a.r + b.r + 10) ** 2) continue;
        const keep = a.main ? a : b.main ? b : a.power >= b.power ? a : b, gone = keep === a ? b : a;
        keep.power += gone.power * (keep.main ? .5 : 1.15 + r * .05);   // additive: fusing never compounds
        keep.r = Math.min(C.ball.maxR, Math.hypot(keep.r, gone.r * .7)); keep.baseR = Math.max(keep.baseR, keep.r); keep.fused++;
        gone.alive = false; gone.fusedAway = true; R.stats.fusions = (R.stats.fusions || 0) + 1; IB.Bus.emit('fuse', { x: keep.x, y: keep.y });
        if (R.evo.swarmfusion) keep.spawner = true;
      }
    } } });
  fam({ id: 'fragmentation', name: 'Fragmentation', cat: 'ball', tags: ['impact', 'blast'], syn: ['frost', 'chain', 'crystal'],
    text: 'Powerful impacts shed damaging fragments.',
    desc: r => `Direct hits that destroy a target or deal 40% of its health shed ${Math.min(8, 2 + (r >> 1))} fragments of ${pct(.3 + r * .06)} hit damage.`,
    hooks: { hit(R, r, ev) { if (!(ev.killed || ev.dealt >= ev.t.maxHp * .4)) return;
      const n = Math.min(8, 2 + (r >> 1)), over = Math.max(0, 2 + (r >> 1) - 8);
      S.burstFragments(R, ev.x, ev.y, n, ev.raw * (.3 + r * .06) * (1 + over * .12), 'fragmentation'); } } });
  fam({ id: 'phase', name: 'Phase Shift', cat: 'ball', tags: ['impact'], syn: ['charges', 'mark', 'poison'],
    text: 'The ball periodically turns intangible and tears through everything it passes.',
    desc: r => `Every 5s of game time the ball phases for ${Math.min(2.5, .6 + r * .15).toFixed(2)}s: it passes through bricks, hitting each for 80%${r > 13 ? ` (×${(1 + (r - 13) * .1).toFixed(1)})` : ''}.`,
    hooks: { tick(R, r, dt) { const dur = Math.min(2.5, .6 + r * .15);
      for (const b of R.balls) { if (!b.main || b.stuck) continue; b.phaseT = (b.phaseT || 0) + dt;
        const cyc = b.phaseT % 5, on = cyc > 5 - dur;
        if (on && !b.phased) { b.phased = true; b.phaseHits = new Set(); IB.Bus.emit('phase', b); } else if (!on && b.phased) b.phased = false; } },
      preHit(R, r, ev) { if (ev.ball.phased && r > 13) ev.raw *= 1 + (r - 13) * .1; } } });
  fam({ id: 'mass', name: 'Variable Mass', cat: 'ball', tags: ['impact'], syn: ['pierce', 'adaptive'],
    text: 'Consecutive brick hits without touching the paddle grow the ball.',
    desc: r => `Each brick hit before the next paddle rebound adds mass (max 10): +${pct(.05 + r * .02)} damage and +0.9 radius per stack.`,
    hooks: { preHit(R, r, ev) { const b = ev.ball; ev.raw *= 1 + (b.mass || 0) * (.05 + r * .02); },
      hit(R, r, ev) { const b = ev.ball; if (!b) return; b.mass = Math.min(10, (b.mass || 0) + 1); b.r = Math.min(C.ball.maxR, b.baseR + b.mass * .9 + (b.fused ? 3 : 0)); },
      paddle(R, r, ev) { ev.ball.mass = 0; ev.ball.r = ev.ball.baseR + (ev.ball.fused ? 3 : 0); } } });
  fam({ id: 'memory', name: 'Trajectory Memory', cat: 'ball', tags: ['impact'], syn: ['delayed', 'elastic'],
    text: 'After a kill, a spectral echo retraces the ball\'s recent path.',
    desc: r => `Kills (1.5s cooldown) release an echo that replays the last half-second of flight, hitting bricks it crosses for ${pct(.4 + r * .1)} ball damage.`,
    hooks: { kill(R, r, ev) { const b = ev.ball; if (!b || !ev.direct || (R.counters.memT || 0) > R.realT) return; R.counters.memT = R.realT + 1.5;
      const path = b.path.slice(-120); if (path.length < 8) return;
      S.shoot(R, { x: path[0], y: path[1], vx: 0, vy: 0, path, pi: 0, raw: b.power * (.4 + r * .1), type: 'impact', src: 'memory', r: b.r + 10, life: 1.2, pierce: 99, depth: 1, proc: .5, kind: 'echo' }); } } });
  fam({ id: 'steering', name: 'Impact Steering', cat: 'ball', tags: ['precision', 'paddle'], syn: ['homing', 'pierce'],
    text: 'Hold F or the right mouse button to bend the main ball toward your paddle\'s column.',
    desc: r => `Steering reserve ${(1.5 + r * .4).toFixed(1)}s, turn rate ${(2.4 + r * .3).toFixed(1)} rad/s, refilled ${(.5 + r * .1).toFixed(1)}s per paddle rebound.`,
    acquire(R, r) { R.steer = 1.5 + r * .4; },
    hooks: { tick(R, r, dt) { const inp = R.inp; if (!inp || !inp.steer || R.steer <= 0) return; const b = R.balls.find(x => x.main && !x.stuck && !x.held); if (!b) return;
      R.steer = Math.max(0, R.steer - (R.rdt || dt)); S.steerBall(b, R.paddle.x, b.vy < 0 ? b.y - 260 : b.y + 260, (2.4 + r * .3) * dt); R.steering = true; },
      paddle(R, r) { R.steer = Math.min(1.5 + r * .4, (R.steer || 0) + .5 + r * .1); } } });
  fam({ id: 'tether', name: 'Ball Tether', cat: 'ball', tags: ['multiball', 'status'], syn: ['replication', 'chain'],
    text: 'Balls are linked by a damaging elastic energy line.',
    desc: r => `Consecutive balls are tethered; bricks crossing a tether take ${pct(.5 + r * .25)} ball damage per game-second.`,
    needs: R => multiSource(R),
    hooks: { tick(R, r, dt) { R.tetherT = (R.tetherT || 0) + dt; if (R.tetherT < .2) return; R.tetherT = 0;
      const bs = R.balls.filter(b => !b.stuck); for (let i = 0; i + 1 < bs.length; i++) { const a = bs[i], b = bs[i + 1];
        const ts = S.query(R, Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(a.x, b.x), Math.max(a.y, b.y), []);
        for (const t of ts) if (segRect(a.x, a.y, b.x, b.y, t)) S.damage(R, t, (a.power + b.power) / 2 * (.5 + r * .25) * .2, { type: 'shock', src: 'tether', depth: 1, proc: .2, element: 'shock' });
        if (R.evo.grid && R.rng() < .25) { const t = S.nearest(R, (a.x + b.x) / 2, (a.y + b.y) / 2); if (t) arc(R, (a.x + b.x) / 2, (a.y + b.y) / 2, t, a.power * .5, 2, 'grid', { depth: 1, proc: .3 }); } } } } });

  /* ============ DESTRUCTION PROPAGATION ============ */
  function arc(R, x, y, first, raw, jumps, src, o) {
    let cur = first, px = x, py = y; const hit = new Set();
    for (let i = 0; i < jumps && cur; i++) {
      const t = cur, k = i, fx = px, fy = py; hit.add(t);
      S.later(R, .04 * (k + 1), () => {
        if (!t.alive) return;
        const frozen = t.st && t.st.frozen > 0;
        S.damage(R, t, raw * (frozen ? 2 : 1) * R.M.element.shock, { type: 'shock', src, depth: (o.depth || 1) + 1, proc: o.proc, element: 'shock' });
        IB.Bus.emit('arc', { x1: fx, y1: fy, x2: cx(t), y2: cy(t) });
      });
      px = cx(t); py = cy(t);
      cur = S.near(R, px, py, o.range || 150, t).find(n => !hit.has(n));
    }
  }
  fam({ id: 'chain', name: 'Chain Conduction', cat: 'destruction', tags: ['status', 'shock'], syn: ['tether', 'frost', 'fragmentation'],
    text: 'Hits arc electricity through nearby targets on a limited chain budget.',
    desc: r => `${pct(Math.min(1, .25 + r * .06))} of direct hits arc through ${Math.min(6, 1 + (r >> 1))} targets within ${IB.U.bw(Math.min(240, 140 + r * 8))} for ${pct(.4 + r * .06)} of the hit. Frozen targets take double.`,
    milestones: { 5: 'Arcs also leap from every other ball to its nearest brick.', 10: 'Past the 6-jump cap, extra ranks add arc damage.' },
    hooks: { hit(R, r, ev) {
      if (R.rng() > Math.min(1, .25 + r * .06) * ev.proc) return;
      const jumps = Math.min(6, 1 + (r >> 1)), k = (.4 + r * .06) * (r > 10 ? 1 + (r - 10) * .08 : 1), range = Math.min(240, 140 + r * 8);
      const first = S.near(R, ev.x, ev.y, range, ev.t)[0];
      if (first) arc(R, ev.x, ev.y, first, ev.raw * k, jumps, 'chain', { depth: 0, proc: S.childProc(R, ev), range });
      if (r >= 5 || R.evo.grid) for (const b of R.balls) { if (b === ev.ball || b.stuck) continue; const t = S.near(R, b.x, b.y, 220)[0]; if (t) arc(R, b.x, b.y, t, ev.raw * k * .6, 1, 'chain', { depth: 1, proc: .3, range }); }
    } } });
  fam({ id: 'collapse', name: 'Structural Collapse', cat: 'destruction', tags: ['blast', 'structure'], syn: ['fracture', 'debris', 'support'],
    text: 'Destroying a brick drops the weight of the structure above onto it.',
    desc: r => `When a brick is destroyed, the brick resting above takes ${pct(Math.min(.9, .6 + r * .2))} of the destroying blow, each storey passing 70% on, up to ${Math.min(6, 1 + Math.floor(r / 3))} storeys.`,
    milestones: { 5: 'Collapsing bricks shed debris.' },
    hooks: { kill(R, r, ev) { const t = ev.t, hop = ev.src === 'collapse' ? (ev.hop || 0) : 0; if (ev.deep || t.enemy || hop >= Math.min(6, 1 + Math.floor(r / 3))) return;
      const above = S.query(R, t.x + 4, t.y - 12, t.x + t.w - 4, t.y - 2, []).filter(n => n !== t && n.y < t.y);
      const side = R.evo.avalanche ? S.query(R, t.x - 10, t.y + 4, t.x + t.w + 10, t.y + t.h - 4, []).filter(n => n !== t) : [];
      // the first collapse carries the destroying blow; each further storey only passes on 70% (never amplifies)
      const amt0 = ev.src === 'collapse' ? ev.raw * .7 : Math.max(ev.raw, .5) * Math.min(.9, .6 + r * .2);
      for (const n of above.concat(side)) S.later(R, .08, () => { const amt = amt0 * (R.evo.avalanche && n.st && n.st.fract ? 1.5 : 1);
        S.damage(R, n, amt, { type: 'collapse', src: 'collapse', depth: ev.depth + 1, proc: .4, hop: hop + 1 });
        if (r >= 5) debris(R, cx(n), cy(n), 1, .3 + r * .05); });
    } } });
  fam({ id: 'overkill', name: 'Overkill Transfer', cat: 'destruction', tags: ['impact'], syn: ['treasure', 'monolith', 'charge'],
    text: 'Damage beyond a target\'s remaining health carries into the next target.',
    desc: r => `${pct(Math.min(.9, .4 + r * .1))} of overkill damage jumps to the nearest target${r > 5 ? `, splitting between ${Math.min(4, 1 + Math.floor((r - 5) / 3))} targets` : ''}. Transfers never grow along a chain.`,
    hooks: { kill(R, r, ev) { if (ev.deep || !(ev.overkill > 0) || (ev.src === 'overkill' && (ev.hop || 0) >= 4)) return; const k = Math.min(4, r > 5 ? 1 + Math.floor((r - 5) / 3) : 1);
      for (const n of S.near(R, ev.x, ev.y, 260, ev.t).slice(0, k)) { const amt = ev.overkill * Math.min(.9, .4 + r * .1) / k;
      S.later(R, .03, () => { S.damage(R, n, amt, { type: 'impact', src: 'overkill', depth: ev.depth + 1, proc: .6, final: true, hop: (ev.hop || 0) + 1 }); IB.Bus.emit('arc', { x1: ev.x, y1: ev.y, x2: cx(n), y2: cy(n), kind: 'overkill' }); }); }
    } } });
  fam({ id: 'fracture', name: 'Fracture Network', cat: 'destruction', tags: ['structure'], syn: ['collapse', 'shockwave', 'resonance'],
    text: 'Impacts crack bricks; cracks spread through connected structure.',
    desc: r => `Direct hits add a fracture (max 5, +${pct(.04 + r * .01)} damage taken each) and spread one to a neighbour ${pct(Math.min(1, .3 + r * .05))} of the time.`,
    milestones: { 5: 'Hitting a fully fractured brick cracks all its neighbours twice.' },
    hooks: { hit(R, r, ev) { const t = ev.t; if (!t.alive) return; const full = t.st && t.st.fract >= 5;
      St.apply(R, t, 'fract', 1, { max: 5 });
      if (R.rng() < Math.min(1, .3 + r * .05)) { const n = S.near(R, cx(t), cy(t), 60, t)[0]; if (n) St.apply(R, n, 'fract', 1, { max: 5 }); }
      if (full && r >= 5) for (const n of S.near(R, cx(t), cy(t), 60, t)) St.apply(R, n, 'fract', 2, { max: 5 }); } } });
  function detonate(R, t, k = 1, src = 'charges') {
    const st = t.st; if (!st || !st.charges) return;
    const r = R.upg.charges || 1, n = st.charges; st.charges = 0;
    const x = cx(t), y = cy(t), rad = Math.min(160, 60 + r * 5);
    S.later(R, .06, () => {
      S.areaDamage(R, x, y, rad, n * (.5 + r * .15) * k, { type: 'explosion', src, depth: 2, proc: .35, falloff: true, max: 24 });
      if (R.evo.demolition) { S.areaDamage(R, x, y, rad + 50, n * .25 * k, { type: 'shock', src: 'demolition', depth: 3, proc: .2, max: 24 });
        if (k >= 1) for (const s of S.near(R, x, y, rad, t).slice(0, 3)) St.apply(R, s, 'charge', 1, { max: 3 + Math.floor(r / 3) }); }
    });
  }
  fam({ id: 'charges', name: 'Detonation Charges', cat: 'destruction', tags: ['blast'], syn: ['shockwave', 'phase', 'detonator'],
    text: 'Hits plant explosive charges; full charges or kills detonate them.',
    desc: r => `Direct hits plant a charge (max ${3 + Math.floor(r / 3)} per brick). A fully charged brick, or one destroyed while carrying charges, explodes: ${(.5 + r * .15).toFixed(2)}× per charge within ${IB.U.bw(Math.min(160, 60 + r * 5))}. The Detonator ability fires them all.`,
    hooks: { hit(R, r, ev) { const t = ev.t; if (!t.alive) return; St.apply(R, t, 'charge', 1, { max: 3 + Math.floor(r / 3) }); if (t.st.charges >= 3 + Math.floor(r / 3)) detonate(R, t); },
      kill(R, r, ev) { if (ev.t.st && ev.t.st.charges) detonate(R, ev.t, ev.deep ? .5 : 1); } } });
  fam({ id: 'shockwave', name: 'Shockwave', cat: 'destruction', tags: ['blast'], syn: ['elastic', 'fracture', 'charges'],
    text: 'Every few heavy impacts send out a ring of force.',
    desc: r => `Every ${Math.max(2, 5 - Math.floor(r / 3))} direct hits release a shockwave (radius ${IB.U.bw(Math.min(260, 90 + r * 12))}) dealing ${pct(.4 + r * .1)} of the hit${r > 14 ? '; extra ranks +8% damage each' : ''}.`,
    hooks: { hit(R, r, ev) { R.counters.shock = (R.counters.shock || 0) + 1; if (R.counters.shock < Math.max(2, 5 - Math.floor(r / 3))) return; R.counters.shock = 0;
      const k = (.4 + r * .1) * (r > 14 ? 1 + (r - 14) * .08 : 1);
      S.later(R, 0, () => S.areaDamage(R, ev.x, ev.y, Math.min(260, 90 + r * 12), ev.raw * k, { type: 'shock', src: 'shockwave', depth: 1, proc: S.childProc(R, ev), exclude: ev.t, max: 30 })); } } });
  function debris(R, x, y, n, raw) {
    for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (R.rng() - .5) * 2.6, sp = 260 + R.rng() * 220;
      S.shoot(R, { x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, grav: 900, raw, type: 'debris', src: 'debris', r: 5, life: 1.6, depth: 2, proc: .3, kind: 'debris',
        onHit: R.evo.foundry ? (R2) => { R2.counters.material = (R2.counters.material || 0) + 1; } : null }); }
  }
  fam({ id: 'debris', name: 'Debris Weaponization', cat: 'destruction', tags: ['blast', 'structure'], syn: ['collapse', 'forge', 'gravity'],
    text: 'Destroyed bricks burst into heavy chunks that fall and strike other bricks.',
    desc: r => `Destroyed bricks throw ${Math.min(5, 2 + Math.floor(r / 3))} debris chunks of ${pct(.3 + r * .1)} ball damage each.`,
    hooks: { kill(R, r, ev) { if (ev.deep || (ev.src === 'debris' && R.rng() < .5)) return; debris(R, ev.x, ev.y, Math.min(5, 2 + Math.floor(r / 3)), .3 + r * .1); } } });
  fam({ id: 'reservoir', name: 'Damage Reservoir', cat: 'destruction', tags: ['structure'], syn: ['poison', 'resonance'],
    text: 'Bricks bank part of the damage they take and release it into neighbours when destroyed.',
    desc: r => `Bricks store ${pct(Math.min(.8, .2 + r * .05))} of damage received (up to their own health) and release it split between 3 neighbours on death${r > 12 ? `; extra ranks widen the release to ${Math.min(6, 3 + Math.floor((r - 12) / 4))} neighbours` : ''}.`,
    hooks: { damage(R, r, ev) { if (ev.killed || ev.src === 'reservoir' || ev.src === 'overkill') return; const st = St.ensure(ev.t); const k = Math.min(.8, (.2 + r * .05) * (R.evo.toxic && ev.type === 'poison' ? 2 : 1)); st.stored = Math.min(ev.t.maxHp, st.stored + ev.dealt * k); },
      kill(R, r, ev) { const st = ev.t.st; if (!st || !st.stored) return; const nn = Math.min(6, 3 + Math.max(0, Math.floor((r - 12) / 4))), amt = st.stored / nn; st.stored = 0;
        for (const n of S.near(R, ev.x, ev.y, 120, ev.t).slice(0, nn)) S.later(R, .05, () => S.damage(R, n, amt, { type: 'shock', src: 'reservoir', depth: ev.depth + 1, proc: .3, final: true })); } } });
  fam({ id: 'cleave', name: 'Directional Cleave', cat: 'destruction', tags: ['impact'], syn: ['pierce', 'magnet'],
    text: 'Impacts carry through into the brick behind the target.',
    desc: r => `Direct hits also strike the brick behind (along the ball's path) for ${pct(.3 + r * .1)}${r >= 5 ? ', and the one behind that' : ''}.`,
    milestones: { 5: 'Cleaves two bricks deep.' },
    hooks: { hit(R, r, ev) { const b = ev.ball; if (!b) return; const sp = Math.hypot(b.vx, b.vy) || 1, dx = b.vx / sp, dy = b.vy / sp;
      let x = ev.x, y = ev.y, prev = ev.t;
      for (let d = 0; d < (r >= 5 ? 2 : 1); d++) { x += dx * 40; y += dy * 40; const n = S.query(R, x - 6, y - 6, x + 6, y + 6, []).find(q => q !== prev && q !== ev.t); if (!n) break;
        S.damage(R, n, ev.raw * (.3 + r * .1) * (d ? .6 : 1), { type: 'impact', src: 'cleave', depth: 1, proc: .5 }); prev = n; } } } });
  fam({ id: 'resonance', name: 'Destruction Resonance', cat: 'destruction', tags: ['structure'], syn: ['fracture', 'reservoir', 'chain'],
    text: 'Each destruction makes already-damaged bricks nearby resonate.',
    desc: r => `On every destruction, up to ${Math.min(16, 6 + (r >> 1))} damaged bricks within ${IB.U.bw(Math.min(320, 160 + r * 10))} share a pulse of ${pct(Math.min(1.5, .5 + r * .1))} of the destroying blow (divided by √targets). Resonance kills don't resonate again.`,
    hooks: { kill(R, r, ev) { if (ev.deep || ev.src === 'resonance') return;
      const ts = S.near(R, ev.x, ev.y, Math.min(320, 160 + r * 10), ev.t).filter(n => n.hp < n.maxHp).slice(0, Math.min(16, 6 + (r >> 1))); if (!ts.length) return;
      const k = Math.min(1.5, .5 + r * .1) * Math.max(ev.raw, .5) / Math.sqrt(ts.length);   // the pulse is shared out, so resonance alone can never run away
      for (const n of ts) S.damage(R, n, k, { type: 'shock', src: 'resonance', depth: ev.depth + 1, proc: .2 }); } } });
  fam({ id: 'mark', name: 'Contagious Mark', cat: 'destruction', tags: ['status', 'precision'], syn: ['phase', 'homing'],
    text: 'Marked bricks take more damage and pass the mark on when destroyed.',
    desc: r => `Direct hits mark a brick (+${pct(.25 + r * .05)} damage taken). Destroyed marked bricks mark ${1 + Math.floor(r / 3)} neighbour${r >= 3 ? 's' : ''}.`,
    hooks: { hit(R, r, ev) { if (ev.t.alive) St.apply(R, ev.t, 'mark', .25 + r * .05); },
      kill(R, r, ev) { if (!ev.t.st || !ev.t.st.mark) return; for (const n of S.near(R, ev.x, ev.y, 90, ev.t).slice(0, 1 + Math.floor(r / 3))) St.apply(R, n, 'mark', .25 + r * .05); } } });

  /* ============ STATUS EFFECTS ============ */
  fam({ id: 'combustion', name: 'Combustion', cat: 'status', element: 'heat', tags: ['status', 'fire'], syn: ['overdrive', 'catalyst', 'chain'],
    text: 'Hits build heat; at the ignition threshold bricks burn, then flare-explode and spread heat.',
    desc: r => `Direct hits add ${22 + r * 6} heat (ignites at 100). Burning deals ${pct(.5 + r * .15)} ball damage per game-second for 3s, then flares for ${(.8 + r * .25).toFixed(2)}× within ${IB.U.bw(60 + r * 4)}.`,
    hooks: { hit(R, r, ev) { St.apply(R, ev.t, 'heat', (22 + r * 6) * ev.proc * (R.evo.inferno ? Math.min(R.time.mult, 6) : 1), { src: 'combustion' }); } } });
  fam({ id: 'frost', name: 'Frost', cat: 'status', element: 'chill', tags: ['status', 'frost'], syn: ['fragmentation', 'chain', 'catalyst'],
    text: 'Chill freezes targets; frozen targets are brittle and shatter on impact. Frozen enemies move at half speed.',
    desc: r => `Direct hits add ${25 + r * 6} chill (freezes at 100 for 3s). The next impact on a frozen target deals ×${(1.6 + r * .3).toFixed(1)} and splinters 30% into neighbours.`,
    hooks: { preHit(R, r, ev) { const st = ev.t.st; if (!st || !(st.frozen > 0)) return; ev.raw *= 1.6 + r * .3; st.frozen = 0; ev.shatter = true; IB.Bus.emit('shatter', ev.t);
        const raw = ev.raw * .3, t = ev.t; S.later(R, .02, () => { for (const n of S.near(R, cx(t), cy(t), 70, t).slice(0, 3)) S.damage(R, n, raw, { type: 'frost', src: 'frost', depth: 1, proc: .3 }); });
        if (R.evo.glacier) S.burstFragments(R, ev.x, ev.y, 6, ev.raw * .25, 'glacier'); },
      hit(R, r, ev) { if (ev.t.alive && !ev.shatter) St.apply(R, ev.t, 'chill', (25 + r * 6) * ev.proc); } } });
  fam({ id: 'poison', name: 'Poison', cat: 'status', element: 'poison', tags: ['status', 'poison'], syn: ['reservoir', 'catalyst', 'phase'],
    text: 'Poison accumulates without limit and moves to a neighbour when its host dies.',
    desc: r => `Direct hits add poison worth ${pct(.12 + r * .05)} of the hit per game-second, stacking indefinitely. 75% transfers on death.`,
    hooks: { hit(R, r, ev) { if (ev.t.alive) St.apply(R, ev.t, 'poison', ev.raw * (.12 + r * .05) * ev.proc); } } });
  fam({ id: 'corrosion', name: 'Corrosion', cat: 'status', element: 'corrode', tags: ['status', 'armor'], syn: ['catalyst', 'fortress'],
    text: 'Strips armor plates and leaves lasting vulnerability that spreads on death.',
    desc: r => `Direct hits strip ${1 + Math.floor(r / 4)} armor plate${r >= 4 ? 's' : ''} and add corrosion (max ${5 + (r >> 1)}, +${pct(.06 * (1 + r * .25))} damage taken each). Corroded bricks spread it when destroyed.`,
    hooks: { hit(R, r, ev) { if (ev.t.alive) St.apply(R, ev.t, 'corrode', 1, { max: 5 + (r >> 1), strip: 1 + Math.floor(r / 4) }); } } });
  fam({ id: 'weakpoint', name: 'Vulnerability', cat: 'status', tags: ['precision'], syn: ['homing', 'steering', 'magnet'],
    text: 'Weak points appear on bricks; hitting one is a guaranteed heavy critical.',
    desc: r => `Every ${Math.max(2.5, 7 - r * .4).toFixed(1)}s a weak point opens (up to ${1 + Math.floor(r / 5)} at once). Direct hits on it deal ×${(3 + r * .5).toFixed(1)} and give 6 energy.`,
    hooks: { tick(R, r, dt) { R.counters.weakT = (R.counters.weakT || 0) + dt; if (R.counters.weakT < Math.max(2.5, 7 - r * .4)) return; R.counters.weakT = 0;
      const cur = R.bricks.filter(t => t.alive && t.weak).length; if (cur >= 1 + Math.floor(r / 5)) return;
      const c = R.bricks.filter(t => t.alive && !t.weak && !t.indestructible); if (!c.length) return; const t = IB.U.pick(c, R.rng); t.weak = 1; t.weakMult = 3 + r * .5; t.dirty = true; },
      hit(R, r, ev) { if (ev.crit && ev.weakHit) S.gainEnergy(R, 6); } } });
  fam({ id: 'catalyst', name: 'Reaction Catalyst', cat: 'status', tags: ['status'], syn: ['combustion', 'frost', 'poison', 'corrosion'],
    text: 'Different statuses on one target react with each other.',
    desc: r => `Heat + chill → thermal shock (${(3 * (1 + r * .3)).toFixed(1)}×, strips 2 plates). Poison + burning → toxic flare consuming the poison. Corrosion ≥3 doubles poison.`,
    needs: R => ['combustion', 'frost', 'poison', 'corrosion', 'chaos'].filter(k => R.upg[k]).length >= 2 });
  fam({ id: 'chaos', name: 'Chaos Engine', cat: 'status', tags: ['status'], syn: ['catalyst'],
    text: 'The ball cycles through elements every few seconds, applying each even if you don\'t own it.',
    desc: r => `Every 6s the ball switches between heat, chill, poison, corrosion and fracture, applying it at strength ${15 + r * 5}.`,
    hooks: { tick(R, r, dt) { R.counters.chaosT = (R.counters.chaosT || 0) + dt; if (R.counters.chaosT > 6) { R.counters.chaosT = 0; R.chaosEl = ((R.chaosEl || 0) + 1) % 5; } },
      hit(R, r, ev) { const t = ev.t; if (!t.alive) return; const e = R.chaosEl || 0, s = 15 + r * 5;
        const apply = (k) => k === 0 ? St.apply(R, t, 'heat', s) : k === 1 ? St.apply(R, t, 'chill', s) : k === 2 ? St.apply(R, t, 'poison', ev.raw * s / 100) : k === 3 ? St.apply(R, t, 'corrode', 1) : St.apply(R, t, 'fract', 1);
        apply(e); if (R.evo.tempest) apply((e + 1) % 5); } } });

  /* ============ PADDLE CONTROL ============ */
  fam({ id: 'charge', name: 'Charged Rebound', cat: 'paddle', tags: ['paddle', 'precision', 'impact'], syn: ['magnet', 'pierce', 'kinetic'],
    text: 'Hold Space or the left mouse button to charge the paddle; the next rebound carries the charge.',
    desc: r => `Charge up to 1.5s; the next rebound's first hit deals +${pct(.6 + r * .3)} per second charged.`,
    hooks: { tick(R, r) { const p = R.paddle; if (R.inp && R.inp.hold && R.balls.some(b => !b.stuck)) p.charge = Math.min(1.5, p.charge + (R.rdt || 0)); },
      paddle(R, r, ev) { const p = R.paddle; if (p.charge > .1) { ev.ball.charge = p.charge * (.6 + r * .3) * (R.evo.railgun && ev.ball.held ? 2 : 1); IB.Bus.emit('chargeRelease', { x: ev.ball.x, y: ev.ball.y, c: p.charge }); } p.charge = 0; } } });
  fam({ id: 'timing', name: 'Perfect Timing', cat: 'paddle', tags: ['paddle', 'precision', 'energy'], syn: ['ascension', 'turret'],
    text: 'Perfect (centre) rebounds load the ball with an explosive strike and energy.',
    desc: r => `Perfect rebounds give ${4 + r} energy and make the next hit explode for ${(.6 + r * .2).toFixed(1)}× within 0.6 brick widths.`,
    hooks: { paddle(R, r, ev) { if (!ev.perfect) return; S.gainEnergy(R, 4 + r); ev.ball.perfectStrike = .6 + r * .2; },
      hit(R, r, ev) { const b = ev.ball; if (!b || !b.perfectStrike) return; const k = b.perfectStrike; b.perfectStrike = 0;
        S.later(R, 0, () => S.areaDamage(R, ev.x, ev.y, 70, ev.raw * k, { type: 'explosion', src: 'timing', depth: 1, proc: .4, max: 10 })); } } });
  fam({ id: 'magnet', name: 'Magnetic Capture', cat: 'paddle', tags: ['paddle', 'precision'], syn: ['charge', 'pierce', 'cleave'],
    text: 'The paddle catches the ball; steer the aim by moving, release with Space or a click.',
    desc: r => `Catch ${1 + Math.floor(r / 4)} ball${r >= 4 ? 's' : ''} per charge cycle (recharge ${Math.max(2.5, 7 - r * .4).toFixed(1)}s). A held ball gains up to +${pct(2 * (.4 + r * .2))} power over 2s; auto-release after 3s.`,
    milestones: { 5: 'Captured balls keep stored kinetic energy as extra pierce.' },
    acquire(R, r) { R.mag = R.mag || { charges: 1, t: 0 }; },
    hooks: { tick(R, r, dt) { const m = R.mag ||= { charges: 1, t: 0 }, max = 1 + Math.floor(r / 4);
      if (m.charges < max) { m.t += dt; if (m.t >= Math.max(2.5, 7 - r * .4)) { m.t = 0; m.charges++; } }
      for (const b of R.balls) if (b.held) { b.heldT += R.rdt || 0; b.aim = clamp((b.aim || 0) + R.paddle.vx * (R.rdt || 0) * .0012, -1.05, 1.05);
        b.x = R.paddle.x + b.heldOff; b.y = R.paddle.y - b.r - 1; if (b.heldT > 3) releaseBall(R, b); } },
      paddle(R, r, ev) { const m = R.mag; const b = ev.ball; if (!m || m.charges <= 0 || b.held || R.balls.some(x => x.held)) return; m.charges--;
        b.held = true; b.heldT = 0; b.heldOff = b.x - R.paddle.x; b.aim = ev.off * .9; IB.Bus.emit('capture', b); } } });
  function releaseBall(R, b) {
    const r = R.upg.magnet || 1, sp = S.ballSpeed(R) * b.spdMult;
    b.held = false; b.vx = Math.sin(b.aim) * sp; b.vy = -Math.cos(b.aim) * sp;
    b.next *= 1 + Math.min(2, b.heldT) * (.4 + r * .2);
    if (r >= 5) b.pierce += Math.min(2, b.heldT) * eff(R, b);
    if (R.evo.railgun) { b.pierce += 40 * eff(R, b); b.rail = true; }
    if (R.upg.charge && R.paddle.charge > .1) { b.charge = R.paddle.charge * (.6 + R.upg.charge * .3) * (R.evo.railgun ? 2 : 1); R.paddle.charge = 0; }
    IB.Bus.emit('release', b);
  }
  function release(R) { let any = false; for (const b of R.balls) if (b.held) { releaseBall(R, b); any = true; } return any; }
  fam({ id: 'kinetic', name: 'Kinetic Transfer', cat: 'paddle', tags: ['paddle', 'impact'], syn: ['dash', 'charge'],
    text: 'Paddle movement at the moment of contact adds spin and impact strength.',
    desc: r => `Up to +${pct(.35 + r * .15)} next-hit damage from paddle speed, plus horizontal spin.`,
    hooks: { paddle(R, r, ev) { const b = ev.ball, s = Math.min(1, Math.abs(ev.pvx) / 1400); b.next *= 1 + s * (.35 + r * .15);
      const sp = Math.hypot(b.vx, b.vy); b.vx += ev.pvx * .18; const n = Math.hypot(b.vx, b.vy); b.vx *= sp / n; b.vy *= sp / n; if (b.vy > -sp * .35) { b.vy = -sp * .35; b.vx = Math.sign(b.vx) * Math.sqrt(sp * sp - b.vy * b.vy); } } } });
  fam({ id: 'dash', name: 'Dash Impact', cat: 'paddle', tags: ['paddle'], syn: ['kinetic', 'parry'],
    text: 'Shift (or double-tap a direction) dashes the paddle; dashing into the ball energizes it.',
    desc: r => `Dash cooldown ${Math.max(.8, 2.6 - r * .15).toFixed(2)}s. Dash rebounds energize the ball for ${1 + Math.floor(r / 3)} hit${r >= 3 ? 's' : ''} at ×${(1.5 + r * .25).toFixed(2)} that pierce one destroyed brick.`,
    hooks: { paddle(R, r, ev) { if (!ev.dash) return; ev.ball.energized = 1 + Math.floor(r / 3); ev.ball.pierce += eff(R, ev.ball); IB.Bus.emit('energize', ev.ball); } } });
  fam({ id: 'echo', name: 'Echo Paddle', cat: 'paddle', tags: ['paddle', 'defense'], syn: ['net', 'dash'],
    text: 'A spectral paddle replays your movement from 0.4s ago just below the real one.',
    desc: r => `The echo paddle can rebound ${1 + r} ball${r ? 's' : ''} per level.`,
    hooks: { levelStart(R, r) { R.echoCharges = 1 + r; },
      tick(R, r) { if (!(R.echoCharges > 0)) return; const p = R.paddle, h = p.hist, gx = h.length > 48 ? h[h.length - 48] : p.x, gy = p.y + 24; R.echoX = gx;
        for (const b of R.balls) { if (b.vy <= 0 || b.stuck) continue; if (b.y + b.r >= gy && b.y - b.r <= gy + 8 && Math.abs(b.x - gx) <= p.w / 2) {
          const off = clamp((b.x - gx) / (p.w / 2), -1, 1), sp = Math.hypot(b.vx, b.vy), a = off * Math.PI / 3; b.vx = sp * Math.sin(a); b.vy = -sp * Math.cos(a); b.y = gy - b.r; R.echoCharges--; IB.Bus.emit('echo', { x: b.x, y: gy }); if (R.echoCharges <= 0) break; } } } } });
  fam({ id: 'parry', name: 'Parry', cat: 'paddle', tags: ['paddle', 'defense', 'precision'], syn: ['dash', 'reflect'],
    text: 'Meet hostile shots with a fast-moving or dashing paddle to bat them back.',
    desc: r => `Shots that hit the paddle while it moves faster than ${IB.U.bw(Math.max(300, 700 - r * 40))} per second (or dashes) return as homing bolts of ${(2 + r).toFixed(0)}× ball damage.`,
    hooks: { absorb(R, r, ev) { const p = R.paddle; if (!(Math.abs(p.vx) > Math.max(300, 700 - r * 40) || p.dashT > 0)) return; ev.parried = true;
      S.shoot(R, { x: ev.h.x, y: p.y - 10, vx: 0, vy: -700, raw: 2 + r, type: 'impact', src: 'parry', r: 7, life: 2.5, home: 6, depth: 1, proc: .5, kind: 'bolt' }); } } });

  /* ============ RESOURCES ============ */
  fam({ id: 'battery', name: 'Kinetic Battery', cat: 'resource', tags: ['energy', 'blast'], syn: ['overdrive', 'elastic'],
    text: 'Ball travel fills a kinetic battery; when full, the next hit discharges it as a blast.',
    desc: r => `Battery fills ${pct(1 + r * .15)} faster per rank; discharge deals ${(2 + r * .8).toFixed(1)}× within 0.8 brick widths. Faster balls charge faster.`,
    hooks: { tick(R, r, dt) { if (R.kinetic >= 100) return; let d = 0; for (const b of R.balls) if (!b.stuck && !b.held) d += Math.hypot(b.vx, b.vy) * dt; R.kinetic = Math.min(100, R.kinetic + d * .012 * (1 + r * .15)); },
      hit(R, r, ev) { if (R.kinetic < 100) return; R.kinetic = 0; S.later(R, 0, () => S.areaDamage(R, ev.x, ev.y, 90, (2 + r * .8) * (ev.ball ? ev.ball.power : 1), { type: 'kinetic', src: 'battery', depth: 1, proc: .4, max: 16 })); IB.Bus.emit('discharge', ev); } } });
  fam({ id: 'engine', name: 'Destruction Engine', cat: 'resource', tags: ['energy'], syn: ['excess', 'abilities'],
    text: 'Destruction feeds ability energy and shortens cooldowns.',
    desc: r => `Each destroyed target gives +${(.5 * r).toFixed(1)} energy; every 15 kills cut ability cooldowns by ${(.5 + r * .1).toFixed(1)}s.`,
    hooks: { kill(R, r) { S.gainEnergy(R, .5 * r); R.counters.eng = (R.counters.eng || 0) + 1; if (R.counters.eng >= 15) { R.counters.eng = 0; for (const a of R.abilities) a.cd = Math.max(0, a.cd - (.5 + r * .1)); } } } });
  fam({ id: 'excess', name: 'Excess Energy', cat: 'resource', tags: ['energy'], syn: ['engine', 'overcharge'],
    text: 'Energy gained beyond capacity becomes homing bolts.',
    desc: r => `Every 8 overflowing energy fires a homing bolt of ${(1 + r * .4).toFixed(1)}× ball damage.`,
    hooks: { tick(R, r) { while ((R.energyOver || 0) >= 8) { R.energyOver -= 8; const p = R.paddle;
      S.shoot(R, { x: p.x, y: p.y - 12, vx: (R.rng() - .5) * 300, vy: -650, raw: 1 + r * .4, type: 'impact', src: 'excess', r: 5, life: 2.5, home: 7, depth: 1, proc: .4, kind: 'bolt' }); } } } });
  fam({ id: 'combo', name: 'Combo Investment', cat: 'resource', tags: ['blast', 'economy'], syn: ['replication', 'chain'],
    text: 'Combo streaks pay out in bursts of force and scrap.',
    desc: r => `Every ${Math.max(4, 12 - r)} combo releases a burst (${(.5 + r * .15).toFixed(2)}× × √combo, radius 1 brick width) and +0.5 scrap. Combo's point bonus doubles (to +2% per step, up to +100%).`,
    hooks: { kill(R, r, ev) { if (ev.deep || R.combo % Math.max(4, 12 - r)) return; R.scrap += .5; const k = (.5 + r * .15) * Math.sqrt(R.combo);
      S.later(R, 0, () => S.areaDamage(R, ev.x, ev.y, 120, k, { type: 'shock', src: 'combo', depth: ev.depth + 1, proc: .3, max: 14 })); IB.Bus.emit('comboBurst', ev); } } });

  /* ============ AUTOMATION ============ */
  const turretFire = (R, r, n = 1) => { const p = R.paddle; for (let i = 0; i < n; i++) { const t = S.nearest(R, p.x, p.y - 200); if (!t) return;
    const a = Math.atan2(cy(t) - p.y, cx(t) - p.x) + (i - (n - 1) / 2) * .08;
    S.shoot(R, { x: p.x, y: p.y - 6, vx: Math.cos(a) * 900, vy: Math.sin(a) * 900, raw: (.45 + r * .15) * (r > 15 ? 1 + (r - 15) * .1 : 1), type: 'turret', src: 'turret', r: 4, life: 2, pierce: r >= 10 ? 1 : 0, depth: 1, proc: .35, kind: 'bolt',
      onHit: R.evo.siegeworks ? (R2, pr, tt) => { tt.siegeMark = 1; } : null }); } };
  fam({ id: 'turret', name: 'Sentry Turret', cat: 'automation', tags: ['summon'], syn: ['timing', 'artillery', 'chain'],
    text: 'A paddle-mounted turret fires at the nearest target.',
    desc: r => `Fires every ${Math.max(.3, 1.5 - r * .08).toFixed(2)}s for ${pct(.45 + r * .15)} ball damage${r >= 5 ? ', twin barrels' : ''}${r >= 10 ? ', bolts pierce one target' : ''}.`,
    milestones: { 5: 'Twin barrels.', 10: 'Bolts pierce one target.' },
    hooks: { tick(R, r, dt) { R.counters.tur = (R.counters.tur || 0) + dt * (R.ocf || 1); if (R.counters.tur < Math.max(.3, 1.5 - r * .08)) return; R.counters.tur = 0; turretFire(R, r, r >= 5 ? 2 : 1); },
      paddle(R, r, ev) { if (ev.perfect && R.M.cross.perfTurret) turretFire(R, r, 3); } } });
  fam({ id: 'drone', name: 'Interceptor Drone', cat: 'automation', tags: ['summon', 'defense'], syn: ['net', 'turret'],
    text: 'A drone shoots down hostile projectiles and strikes bricks between interceptions.',
    desc: r => `Intercepts a projectile every ${Math.max(.35, 1.2 - r * .08).toFixed(2)}s withwithin 2.5 brick widths; otherwise strikes a brick for ${(.8 + r * .25).toFixed(2)}× every 2.5s.${r >= 3 ? ' Rebuilds a safety-net charge every 30 real seconds.' : ''}`,
    milestones: { 3: 'Rebuilds a safety-net charge every 30 real seconds.' },
    hooks: { tick(R, r, dt) { const d = R.droneS ||= { cd: 0, atk: 0, net: 0 }; const odt = dt * (R.ocf || 1); d.cd -= odt; d.atk += odt; d.net += R.rdt || 0;
      const p = R.paddle, dx = p.x + Math.cos(R.realT * 2) * 80, dy = p.y - 90; R.droneXY = [dx, dy];
      if (d.cd <= 0) { const h = R.hostile.filter(h => h.alive && h.warn <= 0 && dist2(h.x, h.y, dx, dy) < 300 * 300)[0]; if (h) { h.alive = false; d.cd = Math.max(.35, 1.2 - r * .08); IB.Bus.emit('intercept', { x1: dx, y1: dy, x2: h.x, y2: h.y }); } }
      if (d.atk > 2.5) { d.atk = 0; const t = S.nearest(R, dx, dy - 200); if (t) { S.damage(R, t, .8 + r * .25, { type: 'drone', src: 'drone', depth: 1, proc: .4 }); IB.Bus.emit('arc', { x1: dx, y1: dy, x2: cx(t), y2: cy(t), kind: 'laser' }); } }
      if (r >= 3 && d.net > 30 && R.net.max > 0) { d.net = 0; R.net.charges = Math.min(R.net.max, R.net.charges + 1); } } } });
  fam({ id: 'artillery', name: 'Artillery Network', cat: 'automation', tags: ['summon', 'blast'], syn: ['turret', 'charges'],
    text: 'Periodic shells target the densest cluster after a short telegraph.',
    desc: r => `Every ${Math.max(2.5, 8 - r * .45).toFixed(1)}s a shell lands on the densest cluster: ${(1 + r * .4).toFixed(1)}× within ${IB.U.bw(85 + r * 4)}.`,
    hooks: { tick(R, r, dt) { R.counters.art = (R.counters.art || 0) + dt * (R.evo.siegeworks ? 1.4 : 1) * (R.ocf || 1); if (R.counters.art < Math.max(2.5, 8 - r * .45)) return; R.counters.art = 0;
      const alive = R.bricks.filter(t => t.alive); if (!alive.length) return; let best = null, bn = -1;
      const marked = alive.filter(t => t.siegeMark);
      for (let i = 0; i < 16; i++) { const t = marked.length && i < 4 ? IB.U.pick(marked, R.rng) : IB.U.pick(alive, R.rng); const n = S.near(R, cx(t), cy(t), 80).length; if (n > bn) { bn = n; best = t; } }
      const x = cx(best), y = cy(best); R.zones.push({ kind: 'target', x, y, rad: 85 + r * 4, t: .6 });
      S.later(R, .6, () => S.areaDamage(R, x, y, 85 + r * 4, 1 + r * .4, { type: 'artillery', src: 'artillery', depth: 1, proc: .4, falloff: true, max: 30 })); } } });
  fam({ id: 'mines', name: 'Automated Minefield', cat: 'automation', tags: ['summon', 'blast'], syn: ['multiball', 'debris'],
    text: 'Destroyed bricks leave mines that explode when a ball or enemy passes.',
    desc: r => `Up to ${6 + r} mines; each blast deals ${(.8 + r * .3).toFixed(1)}× within 0.6 brick widths.`,
    hooks: { kill(R, r, ev) { if (R.mines.length < 6 + r && !ev.t.enemy) R.mines.push({ x: ev.x, y: ev.y, alive: true }); },
      tick(R, r) { for (const m of R.mines) { if (!m.alive) continue; const trig = R.balls.some(b => dist2(b.x, b.y, m.x, m.y) < 24 * 24) || R.enemies.some(e => e.alive && dist2(cx(e), cy(e), m.x, m.y) < 30 * 30);
        if (trig) { m.alive = false; S.areaDamage(R, m.x, m.y, 70, .8 + r * .3, { type: 'mine', src: 'mines', depth: 1, proc: .4, max: 12 }); } } R.mines = R.mines.filter(m => m.alive); } } });
  fam({ id: 'forge', name: 'Projectile Forge', cat: 'automation', tags: ['summon'], syn: ['debris', 'collapse'],
    text: 'Destroyed bricks supply material; the forge turns it into homing missiles.',
    desc: r => `Every ${Math.max(4, 10 - (r >> 1))} material forges a homing missile (${(1.2 + r * .45).toFixed(2)}×, small blast). Each kill gives 1 material.`,
    hooks: { kill(R, r) { R.counters.material = (R.counters.material || 0) + 1; },
      tick(R, r) { const need = Math.max(4, 10 - (r >> 1)); while ((R.counters.material || 0) >= need) { R.counters.material -= need; const p = R.paddle;
        S.shoot(R, { x: p.x, y: p.y - 10, vx: (R.rng() - .5) * 400, vy: -500, raw: 1.2 + r * .45, type: 'missile', src: 'forge', r: 6, life: 3, home: 5, depth: 1, proc: .4, kind: 'missile',
          onHit: (R2, pr) => { S.areaDamage(R2, pr.x, pr.y, 50, pr.raw * .4, { type: 'missile', src: 'forge', depth: 2, proc: .2, max: 6 }); if (R2.evo.foundry && R2.upg.debris) debris(R2, pr.x, pr.y, 2, .3); } }); } } } });
  fam({ id: 'conversion', name: 'Friendly Conversion', cat: 'automation', tags: ['summon'], syn: ['enemies'],
    text: 'Destroyed enemies return as temporary allied gunships.',
    desc: r => `Destroyed enemies become allies for ${8 + r * 2}s, firing every 0.6s for ${pct(.4 + r * .15)} ball damage.`,
    needs: R => R.level >= 5,
    hooks: { kill(R, r, ev) { if (!ev.t.enemy) return; (R.allies ||= []).push({ x: ev.x, y: ev.y, t: 8 + r * 2, cd: 0 }); },
      tick(R, r, dt) { if (!R.allies) return; for (const a of R.allies) { a.t -= dt; a.cd -= dt; a.x += Math.sin(R.realT * 2 + a.y) * 40 * dt;
        if (a.cd <= 0) { a.cd = .6; const t = S.nearest(R, a.x, a.y); if (t) { const an = Math.atan2(cy(t) - a.y, cx(t) - a.x); S.shoot(R, { x: a.x, y: a.y, vx: Math.cos(an) * 800, vy: Math.sin(an) * 800, raw: .4 + r * .15, type: 'ally', src: 'conversion', r: 4, life: 2, depth: 1, proc: .3, kind: 'bolt' }); } } }
        R.allies = R.allies.filter(a => a.t > 0); } } });

  /* ============ TIME & LEVEL SPEED ============ */
  fam({ id: 'timebank', name: 'Time Bank', cat: 'time', tags: ['time'], syn: ['delayed', 'race'],
    text: 'Rapid destruction banks time; press T to spend a charge and wind the level timer back.',
    desc: r => `3 kills within 1.2s bank a charge (max ${2 + (r >> 1)}). Spending one rewinds the level timer ${6 + r * 2}s, lowering game speed.`,
    hooks: { kill(R, r, ev) { const k = R.tb ||= { times: [], cd: 0 }; k.times.push(R.realT); if (k.times.length > 6) k.times.splice(0, k.times.length - 6); k.times = k.times.filter(x => R.realT - x < 1.2 / Math.max(1, R.time.mult));
      if (k.times.length >= 3 && R.realT > k.cd) { k.times = []; k.cd = R.realT + 2; R.bank = Math.min(2 + (r >> 1), (R.bank || 0) + 1); IB.Bus.emit('bank', R.bank); } } } });
  function useBank(R) { const r = R.upg.timebank; if (!r || !(R.bank > 0) || R.state !== 'play') return false; R.bank--; S.relieve(R, 6 + r * 2); IB.Bus.emit('relief', { s: 6 + r * 2 }); return true; }
  fam({ id: 'overdrive', name: 'Overdrive Reactor', cat: 'time', tags: ['time', 'impact'], syn: ['combustion', 'battery', 'accelerated'],
    text: 'Converts high game speed into raw damage.',
    desc: r => `+${pct(.25 + r * .12)} damage per +1.0× game speed above ×1.`,
    milestones: { 5: 'Entering a higher speed band releases a shock pulse from every ball.' },
    hooks: { mods(R, r, m) { m.dmg *= 1 + (Math.min(R.time.mult, 20) - 1) * (.25 + r * .12) + (R.M.overdrive ? (R.time.mult - 1) * R.M.overdrive : 0); },
      band(R, r, bi) { if (r < 5) return; for (const b of R.balls) S.areaDamage(R, b.x, b.y, 140, 1 + bi * .5, { type: 'shock', src: 'overdrive', depth: 1, proc: .3, max: 20 }); } } });
  /* Emergency Slowdown: a few per level, it fires only when your LAST ball is about to be missed for real
     (it will reach the paddle very soon and the paddle can't get there in time). Saving the ball during
     the slow-motion makes that rebound hit much harder. */
  const emgCharges = r => Math.min(3, 1 + Math.floor(r / 4)), emgDur = r => Math.min(2, 1 + r * .1), emgPow = r => 2 + r * .2;
  function landing(b, p) {   // where and when (in game time) the ball reaches the paddle line, with wall bounces
    const t = (p.y - b.r - b.y) / b.vy, W = C.W - 2 * b.r; let x = b.x - b.r + b.vx * t;
    x = ((x % (2 * W)) + 2 * W) % (2 * W); if (x > W) x = 2 * W - x; return { x: x + b.r, t };
  }
  fam({ id: 'emergency', name: 'Emergency Slowdown', cat: 'time', tags: ['time', 'defense'], syn: ['net', 'echo'],
    text: 'When your last ball is about to be missed, time slows down so you can still reach it. Saves hit harder.',
    desc: r => `${emgCharges(r)} per level. Fires only when your last ball would really be missed (it lands within 0.4 real seconds, out of the paddle's reach, and no safety net is ready): the game runs at 25% for ${emgDur(r).toFixed(1)} real seconds while your paddle keeps full speed. Catch it and that rebound's first hit deals ×${emgPow(r).toFixed(1)}.`,
    milestones: { 5: 'A save also releases a shockwave ring from the paddle.' },
    hooks: { levelStart(R, r) { R.emg = emgCharges(r); R.emgSave = 0; },
      tick(R, r) {
        if (R.time.slowT > 0 || !(R.emg > 0) || R.net.charges > 0 || R.floorT > 0) return;
        const bs = R.balls.filter(b => b.alive !== false && !b.stuck && !b.held); if (bs.length !== 1) return;
        const b = bs[0], p = R.paddle; if (b.vy <= 0 || b.y > p.y) return;
        const L = landing(b, p), m = Math.max(.2, Math.min(R.time.mult, C.speed.simCap)), tReal = L.t / m;
        if (tReal > .4 || tReal < .05) return;
        const reach = p.w / 2 + b.r + 1300 * tReal;   // ~what a quick player can still cover
        if (Math.abs(L.x - p.x) <= reach) return;
        R.emg--; R.time.slow = .25; R.time.slowT = emgDur(r); R.emgSave = R.realT + emgDur(r) + .6; R.emgX = L.x;
        S.run(R, 'slowdown', {}); IB.Bus.emit('slowdown', { x: L.x });
      },
      paddle(R, r, ev) { if (!(R.emgSave > R.realT)) return; R.emgSave = 0; R.time.slowT = Math.min(R.time.slowT, .15); ev.ball.next = (ev.ball.next || 1) * emgPow(r); S.run(R, 'save', { ball: ev.ball }); IB.Bus.emit('energize', ev.ball);
        if (r >= 5) S.areaDamage(R, R.paddle.x, R.paddle.y - 40, 260, 1.5 + r * .1, { type: 'shock', src: 'emergency', depth: 1, proc: .3, max: 16 }); } } });
  fam({ id: 'delayed', name: 'Delayed Impact', cat: 'time', tags: ['time', 'impact'], syn: ['memory', 'timebank'],
    text: 'Each direct impact echoes onto the same spot a second later.',
    desc: r => `Direct hits repeat for ${pct(Math.min(1, .25 + r * .08))} after 1s of game time${r > 9 ? ' (and again at 2s)' : ''}${R0().evo?.chrono ? '; twice with Chrono Echo' : ''}.`,
    hooks: { hit(R, r, ev) { const t = ev.t, raw = ev.raw * Math.min(1, .25 + r * .08), reps = (r > 9 ? 2 : 1) + (R.evo.chrono ? 1 : 0);
      for (let i = 1; i <= reps; i++) S.later(R, i, () => { const tg = t.alive ? t : S.nearest(R, ev.x, ev.y); if (!tg) return; const e2 = S.damage(R, tg, raw * (i === 1 ? 1 : .6), { type: 'impact', src: 'delayed', depth: 1, proc: .5, x: ev.x, y: ev.y });
        IB.Bus.emit('delayed', { x: ev.x, y: ev.y }); if (e2 && e2.killed && R.evo.chrono && R.upg.timebank) R.bank = Math.min(2 + (R.upg.timebank >> 1), (R.bank || 0) + .25); }); } } });
  fam({ id: 'plating', name: 'Pressure Plating', cat: 'time', tags: ['time', 'defense'], syn: ['net', 'absorption', 'overdrive'],
    text: 'Entering a more dangerous speed band deploys protection.',
    desc: r => `Each time game speed enters a higher band (Accelerated and above), gain ${Math.min(3, 1 + Math.floor(r / 3))} safety-net charge${r >= 2 ? 's' : ''} and ${Math.min(4, 1 + (r >> 1))} absorption charge${r >= 2 ? 's' : ''}${r > 6 ? `; extra ranks also release a ${(1 + (r - 6) * .3).toFixed(1)}× shock pulse` : ''}.`,
    hooks: { band(R, r, bi) { R.net.charges = Math.min(8, R.net.charges + Math.min(3, 1 + Math.floor(r / 3))); R.shield.charges = Math.min(8, R.shield.charges + Math.min(4, 1 + (r >> 1))); R.shield.max = Math.max(R.shield.max, R.shield.charges);
      if (r > 6) for (const b of R.balls) S.areaDamage(R, b.x, b.y, 160, 1 + (r - 6) * .3, { type: 'shock', src: 'plating', depth: 1, proc: .3, max: 16 }); IB.Bus.emit('plating', {}); } } });
  fam({ id: 'borrowed', name: 'Borrowed Time', cat: 'time', tags: ['time'], syn: ['race', 'overdrive'],
    text: 'Speed holds still at the start of each level, then escalates faster to repay it.',
    desc: r => `No escalation for the first ${Math.min(40, 10 + r * 4)}s of a level; afterwards escalation is 25% faster.${r > 7 ? ` Extra ranks: +${(r - 7) * 3}% damage.` : ''}`,
    hooks: { mods(R, r, m) { m.grace = (m.grace || 0) + Math.min(40, 10 + r * 4); m.escal *= 1.25; if (r > 7) m.dmg *= 1 + (r - 7) * .03; } } });
  fam({ id: 'race', name: 'Race Against Time', cat: 'time', tags: ['time', 'economy'], syn: ['borrowed', 'timebank'],
    text: 'Fast clears pay out scrap and points.',
    desc: r => `Clearing in the Normal band pays +${pct(2 * Math.min(.8, .1 + .08 * Math.sqrt(r)))} of the level's points and ${2 * (4 + 2 * r)} scrap; Accelerated pays half.`,
    hooks: { levelClear(R, r, c) { if (c.band > 1) return; const k = c.band === 0 ? 2 : 1; R.scrap += (4 + 2 * r) * k; const b = R.levelPoints * Math.min(.8, .1 + .08 * Math.sqrt(r)) * k; R.points += b; R.levelPoints += b; } } });

  /* ============ DEFENSE ============ */
  fam({ id: 'net', name: 'Regenerating Safety Net', cat: 'defense', tags: ['defense'], syn: ['drone', 'fortress', 'echo'],
    text: 'A floor barrier catches falling balls and slowly regrows.',
    desc: r => `+${Math.min(6, r)} safety-net charge${r > 1 ? 's' : ''} (total cap 8), one regrows every ${Math.max(12, 32 - 2 * r)} real seconds.${r > 6 ? ` Extra ranks: net bounces strike for ${(1 + (r - 6) * .5).toFixed(1)}×.` : ''}`,
    acquire(R, r, before) { const d = Math.min(6, r) - Math.min(6, before || 0); if (d > 0 && R.state !== 'between') { R.net.max = Math.min(8, R.net.max + d); R.net.charges = Math.min(R.net.max, R.net.charges + d); } },
    hooks: { mods(R, r, m) { m.netMax += Math.min(6, r); },
      tick(R, r, dt) { if (R.net.charges >= R.net.max) return; R.counters.netT = (R.counters.netT || 0) + (R.rdt || 0); if (R.counters.netT > Math.max(12, 32 - 2 * r) * (1 - R.M.netRegen)) { R.counters.netT = 0; R.net.charges++; } },
      netBounce(R, r, ev) { if (r > 6) S.areaDamage(R, ev.ball.x, C.H - 80, 9999, 1 + (r - 6) * .5, { type: 'shock', src: 'net', depth: 1, proc: .3, max: 6 }); if (R.evo.fortress) R.shield.charges = Math.min(R.shield.max, R.shield.charges + 1); } } });
  fam({ id: 'lastball', name: 'Last Ball Empowerment', cat: 'defense', tags: ['impact', 'defense'], syn: ['monolith', 'compensation'],
    text: 'When only one ball remains it hits much harder.',
    desc: r => `With one ball in play, damage ×${(1.3 + r * .15).toFixed(2)}.${r >= 5 ? ' It also grows larger.' : ''}`,
    hooks: { mods(R, r, m) { if (R.balls.filter(b => b.alive).length === 1) m.dmg *= 1.3 + r * .15; },
      ballLost(R, r, ev) { if (R.balls.length === 1 && r >= 5) R.balls[0].r = Math.min(C.ball.maxR, R.balls[0].r + 3); if (R.balls.length === 1 && R.evo.laststand && !R.counters.lsNet) { R.counters.lsNet = 1; R.net.charges++; } } } });
  fam({ id: 'compensation', name: 'Impact Compensation', cat: 'defense', tags: ['multiball'], syn: ['replication', 'lastball'],
    text: 'Losing a secondary ball pours its power into the survivors.',
    desc: r => `Each lost secondary ball adds +${pct(.04 + r * .015)} damage for the rest of the level (max 25 stacks).`,
    needs: R => multiSource(R),
    hooks: { levelStart(R) { R.comp = 0; }, ballLost(R, r, ev) { if (!ev.ball.main && !ev.ball.fusedAway && !ev.last) R.comp = Math.min(25, (R.comp || 0) + (R.evo.laststand && R.balls.length === 1 ? 2 : 1)); },
      mods(R, r, m) { m.dmg *= 1 + (R.comp || 0) * (.04 + r * .015); } } });
  fam({ id: 'streak', name: 'Survival Streak', cat: 'defense', tags: ['defense'], syn: ['flawless', 'reconstruct'],
    text: 'Levels cleared without losing a life build lasting strength; failure halves it.',
    desc: r => `+${pct(.03 + r * .01)} damage per streak (max 10). At 5 streak, +1 safety-net charge. Losing a life halves the streak.`,
    hooks: { levelClear(R) { if (!R.lifeLostThisLevel) R.streak = Math.min(10, (R.streak || 0) + 1); }, lifeLost(R) { R.streak = Math.floor((R.streak || 0) / 2); },
      mods(R, r, m) { m.dmg *= 1 + (R.streak || 0) * (.03 + r * .01); if ((R.streak || 0) >= 5) m.netMax += 1; } } });
  fam({ id: 'reconstruct', name: 'Life Reconstruction', cat: 'defense', tags: ['defense'], syn: ['streak', 'race'],
    text: 'Difficult clears earn fragments that rebuild a lost life.',
    desc: r => `Earn life fragments from difficult clears: Normal-band clear 1, elite 1, boss 3. ${Math.max(4, 10 - r)} fragments restore a life (max ${C.maxLives}).`,
    hooks: { levelClear(R, r, c) { if (R.curses.includes('blood')) return; R.fragments += (c.band === 0 ? 1 : 0) + (R.boss ? 3 : 0) + (R.levelInfo.elite ? 1 : 0);
      const need = Math.max(4, 10 - r); while (R.fragments >= need && R.lives < C.maxLives) { R.fragments -= need; R.lives++; IB.Bus.emit('lifeGained', {}); } } } });
  fam({ id: 'absorption', name: 'Damage Absorption', cat: 'defense', tags: ['defense', 'energy'], syn: ['reflect', 'fortress'],
    text: 'Rechargeable plating absorbs hostile projectiles that reach the paddle.',
    desc: r => `+${Math.min(6, 1 + r)} absorption charges (cap 8 total), recharging every ${Math.max(6, 16 - r * .8).toFixed(1)} real seconds. Each absorbed shot gives energy.`,
    acquire(R, r, before) { const d = Math.min(6, 1 + r) - (before ? Math.min(6, 1 + before) : 0); if (d > 0 && R.state !== 'between') { R.shield.max = Math.min(8, R.shield.max + d); R.shield.charges = Math.min(R.shield.max, R.shield.charges + d); } },
    hooks: { mods(R, r, m) { m.shieldMax += Math.min(6, 1 + r); },
      tick(R, r, dt) { if (R.shield.charges >= R.shield.max) return; R.counters.shT = (R.counters.shT || 0) + (R.rdt || 0); if (R.counters.shT > Math.max(6, 16 - r * .8)) { R.counters.shT = 0; R.shield.charges++; } },
      absorbed(R, r) { if (R.evo.fortress) { R.counters.fort = (R.counters.fort || 0) + 1; if (R.counters.fort >= 3) { R.counters.fort = 0; R.net.charges = Math.min(R.net.max + 1, R.net.charges + 1); } } } } });
  fam({ id: 'reflect', name: 'Reflective Barrier', cat: 'defense', tags: ['defense'], syn: ['absorption', 'parry'],
    text: 'Absorbed hostile projectiles fire back as homing bolts.',
    desc: r => `Each absorbed projectile returns as a homing bolt of ${(1.5 + r * .6).toFixed(1)}× ball damage.`,
    needs: R => R.upg.absorption || R.M.shield > 0,
    hooks: { absorbed(R, r, ev) { const p = R.paddle; S.shoot(R, { x: p.x, y: p.y - 10, vx: 0, vy: -700, raw: 1.5 + r * .6, type: 'impact', src: 'reflect', r: 6, life: 2.5, home: 6, depth: 1, proc: .4, kind: 'bolt' }); } } });

  /* ============ ECONOMY ============ */
  function markBounties(R, r) { const c = IB.U.shuffle(R.bricks.filter(t => t.alive && !t.indestructible && !t.boss), R.rng).slice(0, Math.min(6, 1 + (r >> 1))); for (const t of c) { t.bounty = Math.min(12, 4 + Math.round(2 * Math.sqrt(r))); t.scrapVal = 3; } }
  fam({ id: 'bounty', name: 'Marked Bounty', cat: 'economy', tags: ['economy', 'precision'], syn: ['homing', 'treasure'],
    text: 'Gilded bounty bricks pay many times their worth.',
    desc: r => `${Math.min(6, 1 + (r >> 1))} brick${r >= 2 ? 's' : ''} per level become bounties worth ×${Math.min(12, 4 + Math.round(2 * Math.sqrt(r)))} points and 3 scrap.`,
    acquire(R, r) { if (R.bricks.length && !R.bricks.some(t => t.bounty)) markBounties(R, r); },
    hooks: { levelStart(R, r) { markBounties(R, r); },
      kill(R, r, ev) { if (ev.t.bounty && R.M.cross.bountyBlast && !ev.deep) S.areaDamage(R, ev.x, ev.y, 110, 2 + r * .5, { type: 'explosion', src: 'bounty', depth: 1, proc: .4, max: 16 }); } } });
  fam({ id: 'flawless', name: 'Flawless Dividend', cat: 'economy', tags: ['economy'], syn: ['streak', 'net'],
    text: 'Consecutive levels without losing a life multiply the points you earn.',
    desc: r => `+${pct(.05 + .05 * Math.sqrt(r))} points per consecutive flawless level (max 10 levels).`,
    hooks: { mods(R, r, m) { m.pointBonus += Math.min(R.flawless, 10) * (.05 + .05 * Math.sqrt(r)); } } });
  fam({ id: 'treasure', name: 'Treasure Conversion', cat: 'economy', tags: ['economy'], syn: ['overkill', 'monolith'],
    text: 'Overkill damage converts into bonus points.',
    desc: r => `Overkill pays up to ${pct(Math.min(1.5, .2 + .15 * Math.sqrt(r)))} extra of the brick's points (at 100% overkill).`,
    hooks: { kill(R, r, ev) { if (!(ev.overkill > 0)) return; const b = (ev.t.reward || 0) * R.M.points * Math.min(1, ev.overkill / ev.t.maxHp) * Math.min(1.5, .2 + .15 * Math.sqrt(r)); R.points += b; R.levelPoints += b; } } });

  /* ============ BUILD-DEFINING ============ */
  fam({ id: 'monolith', name: 'Monolith', cat: 'build', tags: ['impact'], syn: ['lastball', 'overkill', 'pierce'],
    text: 'All ball generation is absorbed into one enormous main ball.',
    desc: r => `Main ball damage ×${(1.5 + r * .3).toFixed(1)} and larger. Any new ball is absorbed, adding 35% of its power to the main ball.`,
    needs: R => !R.upg.swarm,
    acquire(R) { for (const b of R.balls) if (b.main) { b.baseR = C.ball.r + 4; b.r = Math.max(b.r, b.baseR); } },
    hooks: { spawnBall(R, r, b) { const m = R.balls.find(x => x.main); if (!m || b === m) return; m.power += b.power * .35; b.alive = false; b.fusedAway = true; },
      preHit(R, r, ev) { if (ev.ball.main) ev.raw *= 1.5 + r * .3; },
      levelStart(R) { R._mono = true; } },
    mods(R, r, m) { } });
  fam({ id: 'swarm', name: 'Distributed Swarm', cat: 'build', tags: ['multiball'], syn: ['replication', 'tether', 'mines'],
    text: 'Serve extra balls that each grow stronger with their own kills.',
    desc: r => `Serve +${Math.min(6, 1 + (r >> 1))} ball${r >= 2 ? 's' : ''}. All balls deal 60% but gain +${pct(.01 * r, 0)} power per kill, for the rest of the level.`,
    needs: R => !R.upg.monolith,
    hooks: { mods(R, r, m) { m.extraBalls = Math.min(6, 1 + (r >> 1)); }, preHit(R, r, ev) { ev.raw *= .6 * (1 + (ev.ball.growth || 0)); },
      kill(R, r, ev) { if (ev.ball) ev.ball.growth = (ev.ball.growth || 0) + .01 * r; } } });
  fam({ id: 'ascension', name: 'Precision Ascension', cat: 'build', tags: ['precision', 'paddle'], syn: ['timing', 'steering'],
    text: 'Perfect rebounds raise a run-long multiplier; sloppy edge hits lower it.',
    desc: r => `Each Perfect rebound adds a stack (max 30): +${pct(.03 + r * .01)} damage each. Edge rebounds remove 3.`,
    hooks: { paddle(R, r, ev) { if (ev.perfect) R.asc = Math.min(30, (R.asc || 0) + 1); else if (ev.edge) R.asc = Math.max(0, (R.asc || 0) - 3); },
      mods(R, r, m) { m.dmg *= 1 + (R.asc || 0) * (.03 + r * .01); } } });
  fam({ id: 'recursion', name: 'Recursive Echo', cat: 'build', tags: ['blast'], syn: ['chain', 'shockwave', 'charges'],
    text: 'Secondary damage sometimes echoes again at half strength, decaying safely.',
    desc: r => `${pct(Math.min(.5, .1 + r * .03))} of secondary damage events echo for 50% after 0.3s${r > 13 ? `; extra ranks +${(r - 13) * 5}% echo damage` : ''}. Echoes decay with depth.`,
    hooks: { damage(R, r, ev) { if (ev.direct || ev.src === 'recursion' || ev.depth >= 4 || R.rng() > Math.min(.5, .1 + r * .03) * ev.proc) return;
      const raw = ev.raw * .5 * (r > 13 ? 1 + (r - 13) * .05 : 1), t = ev.t, d = ev.depth + 1, x = ev.x, y = ev.y;
      S.later(R, .3, () => { const tg = t.alive ? t : S.nearest(R, x, y); if (tg) S.damage(R, tg, raw, { type: ev.type, src: 'recursion', depth: d, proc: ev.proc * .5 }); }); } } });
  fam({ id: 'adaptive', name: 'Adaptive Weapon', cat: 'build', tags: ['impact'], syn: ['mass', 'magnet'],
    text: 'Repeatedly striking the same target ramps the ball\'s damage against it.',
    desc: r => `Consecutive hits on the same target stack (max 5): +${pct(.2 + r * .1)} each.`,
    hooks: { preHit(R, r, ev) { const b = ev.ball; if (b.lastHit === ev.t.id) b.sameHits = Math.min(5, b.sameHits + 1); else b.sameHits = 0; b.lastHit = ev.t.id; ev.raw *= 1 + b.sameHits * (.2 + r * .1); } } });


  /* ============ SYNERGY FAMILIES (round 2) ============ */
  const shard = p => p.type === 'debris' || p.type === 'fragment' || p.kind === 'missile' || p.kind === 'spore';
  fam({ id: 'gravity', name: 'Gravitational Mass', cat: 'ball', tags: ['blast', 'multiball'], syn: ['debris', 'fragmentation', 'forge', 'mines', 'orbitals'],
    text: 'Balls drag nearby shards along, aiming them and making them hit harder.',
    desc: r => `Debris, fragments and missiles within ${IB.U.bw(Math.min(320, 160 + r * 15))} of a ball home in and deal +${pct(.25 + r * .1)}.`,
    hooks: { tick(R, r) { const rad2 = Math.min(320, 160 + r * 15) ** 2;
      for (const p of R.proj) { if (p.gboost || !shard(p)) continue; if (R.balls.some(b => dist2(b.x, b.y, p.x, p.y) < rad2)) { p.gboost = true; p.raw *= 1.25 + r * .1; p.home = Math.max(p.home || 0, 5); p.grav = 0; p.life += .8; if (R.evo.orbitfield) p.raw *= 1.5; } } } } });
  fam({ id: 'prism', name: 'Crystallization', cat: 'status', tags: ['status', 'summon'], syn: ['turret', 'fragmentation', 'barrage', 'excess'],
    text: 'Ball hits crystallise bricks; your projectiles that strike crystal split in two.',
    desc: r => `Hits crystallise the brick. Your bolts, shards and missiles hitting crystal split into ${R0().evo?.prismcannon ? 3 : 2} copies at ${pct(Math.min(.9, .5 + r * .08))} power.`,
    hooks: { hit(R, r, ev) { if (ev.t.alive && !ev.t.boss) { ev.t.crystal = true; ev.t.dirty = true; } },
      projHit(R, r, e) { const p = e.p, t = e.t; if (!t.crystal || p.refracted || (R.counters.refr || 0) > 300) return; R.counters.refr = (R.counters.refr || 0) + 1;
        const n = R.evo.prismcannon ? 3 : 2;
        for (let i = 0; i < n; i++) { const tg = S.near(R, p.x, p.y, 400, t)[i]; if (!tg) break; const a = Math.atan2(cy(tg) - p.y, cx(tg) - p.x);
          S.shoot(R, { x: p.x, y: p.y, vx: Math.cos(a) * 750, vy: Math.sin(a) * 750, raw: p.raw * Math.min(.9, .5 + r * .08), type: p.type, src: 'prism', r: 4, life: 1.2, depth: (p.depth || 1) + 1, proc: .3, refracted: true, kind: 'bolt', hit: new Set([t]) }); }
        IB.Bus.emit('refract', { x: p.x, y: p.y }); } } });
  fam({ id: 'infection', name: 'Infection', cat: 'status', tags: ['status', 'poison'], syn: ['poison', 'mark', 'recursion', 'conversion'],
    text: 'Infected bricks burst into homing spores that spread the infection.',
    desc: r => `Hits infect. An infected brick releases ${Math.min(5, 1 + (r >> 2))} spore${r >= 4 ? 's' : ''} on death (${(.5 + r * .15).toFixed(2)}× each) that infect what they hit.`,
    hooks: { hit(R, r, ev) { if (ev.t.alive) { ev.t.infected = true; ev.t.dirty = true; } },
      kill(R, r, ev) { if (!ev.t.infected || ev.deep) return; const n = Math.min(5, 1 + (r >> 2));
        for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2; S.shoot(R, { x: ev.x, y: ev.y, vx: Math.cos(a) * 300, vy: Math.sin(a) * 300, raw: .5 + r * .15, type: 'poison', src: 'infection', r: 5, life: 2.4, home: 4, depth: ev.depth + 1, proc: .3, kind: 'spore',
          onHit: (R2, p, t) => { t.infected = true; if (R2.evo.plague) St.apply(R2, t, 'poison', p.raw * .5); } }); } } } });
  fam({ id: 'overpressure', name: 'Overpressure', cat: 'time', tags: ['time', 'blast'], syn: ['overdrive', 'borrowed', 'combustion', 'accel'],
    text: 'Above ×1.25 game speed, impacts burst with force that grows with the speed.',
    desc: r => `At ×1.25+ speed, direct hits release a ring: ${pct(.15 + r * .05)} of the hit per +1.0× speed, radius grows with speed.`,
    hooks: { hit(R, r, ev) { const m = Math.min(R.time.mult, 10); if (m < 1.25) return; const k = (.15 + r * .05) * (m - 1), rad = 60 + 30 * (m - 1);
      S.later(R, 0, () => { S.areaDamage(R, ev.x, ev.y, rad, ev.raw * k, { type: 'shock', src: 'overpressure', depth: 1, proc: .3, exclude: ev.t, max: 14 });
        if (R.evo.pressurecooker) for (const t of S.near(R, ev.x, ev.y, rad).slice(0, 6)) St.apply(R, t, 'heat', 40); }); } } });
  fam({ id: 'splitter', name: 'Quantum Branching', cat: 'ball', tags: ['multiball'], syn: ['tether', 'compensation', 'barrage', 'fusion'],
    text: 'Every few rebounds the ball branches into two short-lived ghost balls.',
    desc: r => `Every ${Math.max(3, 8 - (r >> 1))} paddle rebounds, 2 ghost balls split off at ±25° (${pct(.5 + r * .05)} power, last ${(2.5 + r * .2).toFixed(1)} game-s, cost no lives).`,
    hooks: { paddle(R, r, ev) { if (!ev.ball.main) return; R.counters.split = (R.counters.split || 0) + 1; if (R.counters.split < Math.max(3, 8 - (r >> 1))) return; R.counters.split = 0;
      const b = ev.ball, sp = Math.hypot(b.vx, b.vy), a0 = Math.atan2(b.vx, -b.vy);
      for (const d of [-.44, .44]) { const g = S.spawnBall(R, b.x, b.y, { power: b.power * (.5 + r * .05), src: 'splitter', ghost: true, life: 2.5 + r * .2 }); if (g) { g.vx = Math.sin(a0 + d) * sp; g.vy = -Math.cos(a0 + d) * sp; } } } } });
  fam({ id: 'anchor', name: 'Temporal Anchor', cat: 'time', tags: ['time', 'defense'], syn: ['emergency', 'lastball', 'timebank'],
    text: 'When your last ball falls, rewind it two seconds instead of losing a life.',
    desc: r => `${Math.min(4, 1 + Math.floor(r / 3))} rewind${r >= 3 ? 's' : ''} per level: the last ball returns to where it was 2 game-seconds ago.${r > 9 ? ` Rewinds also strike for ${(1 + (r - 9) * .4).toFixed(1)}×.` : ''}`,
    hooks: { levelStart(R, r) { R.anchor = Math.min(4, 1 + Math.floor(r / 3)); },
      ballOut(R, r, ev) { const b = ev.ball; if (ev.saved || !(R.anchor > 0) || R.balls.filter(x => x.alive && x !== b).length) return; const h = b.anchorHist; if (!h || h.length < 2) return;
        const [x, y] = h[0]; R.anchor--; b.x = x; b.y = Math.min(y, C.H * .6); const sp = Math.hypot(b.vx, b.vy); b.vx = (R.rng() - .5) * sp * .6; b.vy = -Math.sqrt(sp * sp - b.vx * b.vx); ev.saved = true;
        if (R.M.cross.anchorTime) S.relieve(R, 5); if (r > 9) S.areaDamage(R, x, y, 150, 1 + (r - 9) * .4, { type: 'shock', src: 'anchor', depth: 1, proc: .3, max: 12 }); IB.Bus.emit('rewind', { x, y }); } } });
  fam({ id: 'capnet', name: 'Capacitor Network', cat: 'destruction', tags: ['shock', 'status'], syn: ['chain', 'tether', 'conductor', 'catalyst'],
    text: 'Electric damage charges bricks; a fully charged brick discharges into its neighbours.',
    desc: r => `Shock damage adds charge. At ${Math.max(2, 5 - (r >> 2))} charge a brick discharges: arcs to ${R0().evo?.tesla ? 6 : 3} neighbours for ${(.6 + r * .2).toFixed(1)}× each.`,
    hooks: { damage(R, r, ev) { if (ev.type !== 'shock' || ev.src === 'capnet' || !ev.t.alive) return; const st = St.ensure(ev.t); st.cap = (st.cap || 0) + 1;
      if (st.cap < Math.max(2, 5 - (r >> 2))) return; st.cap = 0; const t = ev.t, n = R.evo.tesla ? 6 : 3;
      for (const nb of S.near(R, cx(t), cy(t), R.evo.tesla ? 260 : 150, t).slice(0, n)) S.later(R, .05, () => { S.damage(R, nb, .6 + r * .2, { type: 'shock', src: 'capnet', depth: ev.depth + 1, proc: .3, element: 'shock' }); IB.Bus.emit('arc', { x1: cx(t), y1: cy(t), x2: cx(nb), y2: cy(nb) }); }); } } });
  fam({ id: 'heatsink', name: 'Heat Reservoir', cat: 'resource', tags: ['fire', 'energy'], syn: ['combustion', 'chaos', 'overpressure', 'inferno'],
    text: 'Heat you apply fills a reservoir that erupts as a firestorm over every hot brick.',
    desc: r => `Every point of heat applied fills the reservoir; at 300 it erupts: each heated brick takes ${(1 + r * .4).toFixed(1)}× fire and ignites.`,
    hooks: { tick(R, r) { if ((R.heat || 0) < 300) return; R.heat = 0; let n = 0;
      for (const t of IB.Status.set) { if (!t.alive || !t.st || !(t.st.heat > 5 || t.st.burn > 0)) continue; S.damage(R, t, 1 + r * .4, { type: 'fire', src: 'heatsink', depth: 1, proc: .3, element: 'fire' }); if (t.alive) { t.st.heat = 100; t.st.burn = Math.max(t.st.burn, 1); } if (++n > 80) break; }
      IB.Bus.emit('firestorm', { n }); } } });
  fam({ id: 'bulwark', name: 'Paddle Plating', cat: 'paddle', tags: ['paddle', 'defense'], syn: ['parry', 'absorption', 'reflect', 'kinetic'],
    text: 'Armoured paddle ends shrug off shots and turn edge rebounds into power.',
    desc: r => `Shots hitting the outer 25% of the paddle are deflected and give +1 absorption. Edge rebounds empower the next hit by +${pct(.3 + r * .1)}.`,
    hooks: { absorb(R, r, ev) { const p = R.paddle; if (ev.parried || Math.abs(ev.h.x - p.x) < p.w * .25) return; ev.parried = true; R.shield.charges = Math.min(8, R.shield.charges + 1); R.shield.max = Math.max(R.shield.max, R.shield.charges);
        if (R.evo.sentinel) S.shoot(R, { x: ev.h.x, y: p.y - 10, vx: 0, vy: -700, raw: 2 + r, type: 'impact', src: 'bulwark', r: 6, life: 2.5, home: 6, depth: 1, proc: .4, kind: 'bolt' }); IB.Bus.emit('deflect', ev.h); },
      paddle(R, r, ev) { if (ev.edge) ev.ball.next *= 1.3 + r * .1; } } });
  fam({ id: 'dividend', name: 'Salvage Dividend', cat: 'economy', tags: ['economy'], syn: ['bounty', 'race', 'combo'],
    text: 'More scrap, and the scrap you hold makes you stronger.',
    desc: r => `Scrap gain +${r * 10}%. Every 5 scrap held gives +1% damage (cap +${Math.round((.25 + r * .05) * 100)}%).`,
    hooks: { mods(R, r, m) { m.scrap *= 1 + r * .1; m.dmg *= 1 + Math.min(.25 + r * .05, Math.floor(R.scrap / 5) * .01); } } });
  fam({ id: 'conductor', name: 'Lightning Rod', cat: 'destruction', tags: ['shock'], syn: ['elastic', 'chain', 'capnet', 'steering'],
    text: 'Whenever a ball hits the ceiling, lightning strikes down its column.',
    desc: r => `Top-wall bounces call lightning: the first ${2 + Math.floor(r / 3)} targets in the column take ${(.8 + r * .3).toFixed(1)}× shock.`,
    hooks: { wall(R, r, ev) { if (ev.side !== 'top') return; const b = ev.ball, w = R.evo.storm ? 70 : 34;
      const ts = S.query(R, b.x - w / 2, 0, b.x + w / 2, C.paddle.y, []).sort((a, c) => c.y - a.y).slice(0, 2 + Math.floor(r / 3));
      for (const t of ts) { S.damage(R, t, (.8 + r * .3) * b.power, { type: 'shock', src: 'conductor', depth: 1, proc: .4, element: 'shock' }); if (R.evo.storm) arc(R, cx(t), cy(t), S.near(R, cx(t), cy(t), 160, t)[0], (.4 + r * .1) * b.power, 3, 'storm', { depth: 1, proc: .2 }); }
      R.zones.push({ kind: 'bolt', x: b.x, w, t: .15 }); } } });
  fam({ id: 'barrage', name: 'Rebound Barrage', cat: 'paddle', tags: ['paddle', 'summon', 'multiball'], syn: ['prism', 'timing', 'replication', 'splitter'],
    text: 'Every paddle rebound fires a fan of bolts upward. More balls, more bolts.',
    desc: r => `Each rebound fires ${Math.min(7, 2 + Math.floor(r / 3))} bolts of ${pct(.25 + r * .08)} ball damage${r > 15 ? `; extra ranks +${(r - 15) * 5}%` : ''}.`,
    hooks: { paddle(R, r, ev) { const n = Math.min(7, 2 + Math.floor(r / 3)), k = (.25 + r * .08) * (r > 15 ? 1 + (r - 15) * .05 : 1), b = ev.ball;
      for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (i - (n - 1) / 2) * .16; S.shoot(R, { x: b.x, y: b.y - 6, vx: Math.cos(a) * 820, vy: Math.sin(a) * 820, raw: b.power * k, type: 'impact', src: 'barrage', r: 3, life: 1.5, depth: 1, proc: .3, kind: 'bolt' }); } } } });
  fam({ id: 'executioner', name: 'Execution', cat: 'destruction', tags: ['impact', 'precision'], syn: ['poison', 'resonance', 'fracture', 'combo'],
    text: 'Direct hits finish off badly damaged targets outright.',
    desc: r => `Direct hits destroy targets below ${Math.round(Math.min(.3, .06 + .03 * Math.sqrt(r)) * 100)}% health (bosses instead take ×2 from such hits).`,
    hooks: { preHit(R, r, ev) { const t = ev.t, th = Math.min(.3, .06 + .03 * Math.sqrt(r)); if (t.hp > t.maxHp * th) return; if (t.boss) { ev.raw *= 2; return; } ev.execute = true; },
      hit(R, r, ev) { if (!ev.killed && ev.t.alive && ev.t.hp <= ev.t.maxHp * Math.min(.3, .06 + .03 * Math.sqrt(r)) && !ev.t.boss) { S.damage(R, ev.t, ev.t.hp + 1e-9, { type: 'impact', src: 'executioner', final: true, depth: 1, proc: .5 }); IB.Bus.emit('execute', ev.t);
        if (R.evo.harvest) { R.combo += 2; S.burstFragments(R, ev.x, ev.y, 4, ev.raw * .3, 'harvest'); } } } } });

  /* ---- added in the depth update ---- */
  fam({ id: 'rowbreak', name: 'Fault Line', cat: 'destruction', tags: ['structure', 'impact'], syn: ['collapse', 'cleave', 'shockwave'],
    text: 'Direct hits send a tremor along the brick row.',
    desc: r => `Direct hits shake up to ${Math.min(8, 2 + (r >> 1))} bricks in the same row for ${pct(.2 + r * .06)} of the hit${r >= 6 ? ', and half as many down the column' : ''}.`,
    milestones: { 6: 'Tremors also run down the column.' },
    hooks: { hit(R, r, ev) { if (!ev.direct || ev.depth > 0) return; const t = ev.t, n = Math.min(8, 2 + (r >> 1)), k = (.2 + r * .06) * (R.evo.faultquake ? 2 : 1), raw = ev.raw * k;
      const row = R.bricks.filter(b => b.alive && b !== t && !b.boss && Math.abs(b.y - t.y) < 4).sort((a, b) => Math.abs(cx(a) - cx(t)) - Math.abs(cx(b) - cx(t))).slice(0, n);
      const col = r >= 6 ? R.bricks.filter(b => b.alive && b !== t && !b.boss && Math.abs(b.x - t.x) < 4).sort((a, b) => Math.abs(b.y - t.y) - Math.abs(a.y - t.y)).slice(0, n >> 1) : [];
      if (!row.length && !col.length) return; IB.Bus.emit('tremor', { x: cx(t), y: cy(t), row: row.map(b => [cx(b), cy(b)]).concat(col.map(b => [cx(b), cy(b)])) });
      S.later(R, .07, () => { for (const b of row.concat(col)) S.damage(R, b, raw, { type: 'collapse', src: 'rowbreak', depth: 1, proc: .3 }); }); } } });
  fam({ id: 'charm', name: 'Lucky Charm', cat: 'economy', tags: ['pickup'], syn: ['bounty', 'treasure', 'combo'],
    text: 'More good pickups; catching one fires a burst of shards.',
    desc: r => `+${15 + r * 5}% good pickups. Catching one fires ${3 + Math.floor(r / 3)} shards of ${pct(.4 + r * .1)} ball damage and adds +${r * 2}% points this level.`,
    hooks: { mods(R, r, m) { m.pickupGood *= 1.15 + r * .05; m.pointBonus += (R.charmPts || 0); },
      pickup(R, r, ev) { if (!ev.good) return; S.burstFragments(R, R.paddle.x, R.paddle.y - 30, 3 + Math.floor(r / 3), .4 + r * .1, 'charm'); R.charmPts = Math.min(1, (R.charmPts || 0) + r * .02); S.recomputeMods(R); },
      levelStart(R) { R.charmPts = 0; } } });
  fam({ id: 'sentry', name: 'Wall Sentries', cat: 'automation', tags: ['summon'], syn: ['turret', 'drone', 'homing'],
    text: 'Two guns on the side walls shoot the nearest brick.',
    desc: r => `Each wall gun fires every ${Math.max(.5, 2.2 - r * .1).toFixed(1)}s for ${pct(.5 + r * .15)} ball damage.`,
    hooks: { tick(R, r, dt) { R.counters.sen = (R.counters.sen || 0) + dt * (R.ocf || 1); if (R.counters.sen < Math.max(.5, 2.2 - r * .1)) return; R.counters.sen = 0; R.counters.senN = (R.counters.senN || 0) + 1;
      const vol = R.evo.crossfire && R.counters.senN % 4 === 0 ? 3 : 1;
      for (const side of [0, 1]) { const x = side ? IB.CFG.W - 14 : 14, y = IB.CFG.paddle.y - 230, t = S.nearest(R, x, y); if (!t) return;
        const a = Math.atan2(cy(t) - y, cx(t) - x); for (let v = 0; v < vol; v++) { const aa = a + (v - (vol - 1) / 2) * .12;
          S.shoot(R, { x, y, vx: Math.cos(aa) * 900, vy: Math.sin(aa) * 900, raw: .5 + r * .15, type: 'impact', src: 'sentry', r: 4, life: 2, home: 3, pierce: R.evo.crossfire ? 1 : 0, depth: 1, proc: .4, kind: 'bolt' }); } } } } });
  fam({ id: 'magma', name: 'Molten Core', cat: 'status', tags: ['status', 'fire'], syn: ['combustion', 'collapse', 'debris'], needs: R => !!R.upg.combustion,
    text: 'Burning bricks drip lava onto the bricks below.',
    desc: r => `Every 0.5s each burning brick drips lava for ${pct(.3 + r * .1)} ball damage and +10 heat on the brick below. Needs Combustion.`,
    hooks: { tick(R, r, dt) { R.counters.mag = (R.counters.mag || 0) + dt; if (R.counters.mag < .5) return; R.counters.mag = 0; let n = 0;
      for (const t of R.bricks) { if (!t.alive || !t.st || !(t.st.burn > 0)) continue; if (++n > 14) break;
        const below = S.query(R, t.x + 4, t.y + t.h + 2, t.x + t.w - 4, t.y + t.h + 40, []).filter(b => b !== t && b.alive && b.y > t.y).slice(0, R.evo.eruption ? 2 : 1);
        for (const b of below) { S.damage(R, b, (.3 + r * .1) * (R.evo.eruption ? 2 : 1), { type: 'fire', src: 'magma', depth: 1, proc: .3 }); St.apply(R, b, 'heat', 10, { src: 'magma' }); IB.Bus.emit('lava', { x: cx(t), y: t.y + t.h, y2: b.y }); } } } } });
  fam({ id: 'permafrost', name: 'Permafrost', cat: 'status', tags: ['status', 'frost'], syn: ['frost', 'shockwave', 'fracture'], needs: R => !!R.upg.frost,
    text: 'Frozen bricks are weaker, and their deaths chill neighbours.',
    desc: r => `Frozen bricks take +${Math.round(Math.min(1, .1 + r * .04) * 100)}% damage. When one dies, up to 4 neighbours gain ${40 + r * 5} chill. Needs Frost.`,
    hooks: { kill(R, r, ev) { if (ev.deep || !ev.t.st || !(ev.t.st.frozen > 0)) return; for (const n of S.near(R, ev.x, ev.y, R.evo.icecap ? 110 : 75, ev.t).slice(0, 4)) St.apply(R, n, 'chill', 40 + r * 5, { src: 'permafrost' }); } } });
  fam({ id: 'keen', name: 'Keen Edge', cat: 'destruction', tags: ['precision', 'impact'], syn: ['weakpoint', 'executioner', 'mark'],
    text: 'More crits; crits slash the next brick too.',
    desc: r => `+${Math.round(Math.min(.4, .05 + r * .015) * 100)}% crit chance, +${r * 8}% crit damage. Direct crits slash the nearest other brick for ${pct(.4 + r * .05)}.`,
    hooks: { mods(R, r, m) { m.crit += Math.min(.4, .05 + r * .015); m.critMult = (m.critMult || 1) * (1 + r * .08); },
      hit(R, r, ev) { if (!ev.crit || !ev.direct || ev.depth > 0) return; const n = S.nearest(R, ev.x, ev.y, ev.t); if (n && Math.hypot(cx(n) - ev.x, cy(n) - ev.y) < 120) S.later(R, .04, () => S.damage(R, n, ev.raw * (.4 + r * .05), { type: 'impact', src: 'keen', depth: 1, proc: .3 })); } } });
  fam({ id: 'livewire', name: 'Live Wire', cat: 'resource', tags: ['energy'], syn: ['battery', 'engine', 'excess'],
    text: 'Direct hits deal more the fuller your energy bar.',
    desc: r => `Direct hits deal up to +${Math.round((.3 + r * .12) * 100)}% damage, scaling with how full your energy is.`,
    hooks: { preHit(R, r, ev) { const cap = R.M.energyCap + (R.mod.energyCap || 0); ev.raw *= 1 + Math.min(1, R.energy / cap) * (.3 + r * .12) * (R.evo.arcflash ? 2 : 1); } } });
  fam({ id: 'comet', name: 'Comet Trail', cat: 'ball', tags: ['fire', 'speed'], syn: ['overdrive', 'combustion', 'homing'],
    text: 'Your main ball scorches bricks it flies past — more at high speed.',
    desc: r => `Every 0.2s the main ball burns bricks within ${IB.U.bw(24 + r * 2)} for ${pct(.15 + r * .05)} ball damage × game speed (max ×3).`,
    hooks: { tick(R, r, dt) { R.counters.com = (R.counters.com || 0) + dt; if (R.counters.com < .2) return; R.counters.com = 0;
      const k = (.15 + r * .05) * Math.min(3, R.time.mult) * (R.evo.supernova ? 1.5 : 1), rad = (24 + r * 2) * (R.evo.supernova ? 2 : 1);
      for (const b of R.balls) { if (!b.main || b.stuck || b.held) continue; for (const t of S.near(R, b.x, b.y, b.r + rad).slice(0, 4)) { S.damage(R, t, b.power * k, { type: 'fire', src: 'comet', depth: 1, proc: .25 }); if (R.upg.combustion) St.apply(R, t, 'heat', 6, { src: 'comet' }); } } },
      kill(R, r, ev) { if (R.evo.supernova && ev.src === 'comet' && !ev.deep) S.areaDamage(R, ev.x, ev.y, 70, .5 + r * .1, { type: 'explosion', src: 'comet', depth: ev.depth + 1, proc: .2, exclude: ev.t, max: 6 }); } } });

  fam({ id: 'thunderhead', name: 'Thunderhead', cat: 'status', tags: ['shock', 'status'], syn: ['chain', 'capnet', 'conductor'],
    text: 'Every few kills, a storm cloud strikes random bricks.',
    desc: r => `Every ${Math.max(5, 12 - (r >> 1))} kills a storm cloud strikes ${3 + Math.floor(r / 2)} random bricks for ${pct(.6 + r * .15)} ball damage each.`,
    hooks: { kill(R, r, ev) { if (ev.deep) return; R.counters.storm = (R.counters.storm || 0) + 1; if (R.counters.storm < Math.max(5, 12 - (r >> 1))) return; R.counters.storm = 0;
      const n = 3 + Math.floor(r / 2), live = R.bricks.filter(b => b.alive && !b.phaseOff); IB.Bus.emit('cloud', {});
      for (let i = 0; i < n; i++) S.later(R, .08 * i, () => { const t = IB.U.pick(live.filter(b => b.alive), R.rng); if (!t) return; IB.Bus.emit('arc', { x1: cx(t) + (R.rng() - .5) * 60, y1: 0, x2: cx(t), y2: cy(t), col: 'rgba(225,230,255,.95)' });
        S.damage(R, t, .6 + r * .15, { type: 'shock', src: 'thunderhead', depth: 1, proc: .4 });
        if (R.evo.stormfront) for (const n2 of S.near(R, cx(t), cy(t), 90, t).slice(0, 2)) { IB.Bus.emit('arc', { x1: cx(t), y1: cy(t), x2: cx(n2), y2: cy(n2) }); S.damage(R, n2, (.6 + r * .15) * .6, { type: 'shock', src: 'tempest', depth: 2, proc: .2 }); } }); } } });
  fam({ id: 'bloodpact', name: 'Blood Pact', cat: 'build', tags: ['risk'], syn: ['lastball', 'compensation', 'reconstruct'],
    text: 'Each missing life makes you hit harder.',
    desc: r => `Direct hits deal +${Math.round((.2 + r * .06) * 100)}% damage for every life below your starting lives.`,
    hooks: { preHit(R, r, ev) { const miss = Math.max(0, R.M.lives - R.lives); if (miss) ev.raw *= 1 + miss * (.2 + r * .06) * (R.evo.martyr && R.lives <= 1 ? 2 : 1); } } });
  fam({ id: 'tidal', name: 'Tidal Wave', cat: 'destruction', tags: ['area'], syn: ['shockwave', 'combo', 'resonance'],
    text: 'Every 25 kills, a wave washes up the arena.',
    desc: r => `Every ${Math.max(12, 25 - r)} kills a wave rises from the floor and hits up to 30 bricks for ${pct(.4 + r * .1)} ball damage each.`,
    hooks: { kill(R, r, ev) { if (ev.deep) return; R.counters.tide = (R.counters.tide || 0) + 1; const need = Math.max(12, 25 - r) / (R.evo.tsunami ? 2 : 1); if (R.counters.tide < need) return; R.counters.tide = 0;
      S.run(R, 'wave', {}); IB.Bus.emit('wave', {}); const hit = R.bricks.filter(b => b.alive).sort((a, b) => b.y - a.y).slice(0, 30);
      hit.forEach((b, i) => S.later(R, .02 * i, () => { if (b.alive) S.damage(R, b, (.4 + r * .1) * (R.evo.tsunami ? 1.5 : 1), { type: 'impact', src: 'tidal', depth: 1, proc: .25 }); })); } } });

  /* ============ NEW MECHANICS (each one is visible in the arena) ============ */
  // Pinball Bumpers: round posts in the open space above the paddle. Physics lives in sim.js (R.bumpers); this adds the payoff.
  const bumpN = r => Math.min(4, 1 + Math.floor(r / 3)), bumpPow = r => .25 + r * .05, bumpZap = r => .5 + r * .15;
  fam({ id: 'bumpers', name: 'Pinball Bumpers', cat: 'ball', tags: ['bounce'], syn: ['elastic', 'kinetic', 'portals'],
    text: 'Pinball bumpers stand above your paddle. Every bump powers up the ball and zaps a brick.',
    desc: r => `${bumpN(r)} bumper${bumpN(r) > 1 ? 's' : ''} (more at ranks 3, 6, 9) stand in the open space above your paddle. A ball that bumps one bounces off, its next hit deals +${pct(bumpPow(r))}, and the bumper zaps the nearest brick for ${pct(bumpZap(r))} ball damage.`,
    milestones: { 5: 'Each bump zaps 2 bricks.', 10: 'Bumpers are 30% bigger.' },
    hooks: { levelStart(R, r) { R.bumpTarget = Math.max(R.bumpTarget || 0, bumpN(r) + (R.evo.pinball ? 1 : 0)); R.bumpBig = r >= 10 ? 1.3 : 1; },
      bumper(R, r, ev) { const b = ev.ball; b.next *= 1 + bumpPow(r);
        const ts = S.near(R, ev.bumper.x, ev.bumper.y, 320).sort((a, c) => dist2(ev.bumper.x, ev.bumper.y, cx(a), cy(a)) - dist2(ev.bumper.x, ev.bumper.y, cx(c), cy(c))).slice(0, (r >= 5 ? 2 : 1) + (R.evo.pinball ? 1 : 0));
        for (const t of ts) { IB.Bus.emit('arc', { x1: ev.bumper.x, y1: ev.bumper.y, x2: cx(t), y2: cy(t), col: 'rgba(240,200,120,.9)' }); S.damage(R, t, bumpZap(r) * b.power, { type: 'shock', src: 'bumpers', depth: 1, proc: .4 }); }
        if (R.evo.pinball) S.run(R, 'wall', { ball: b, side: 'bumper' }); } } });

  // Polarity: bricks are amber or blue; the ball flips colour at every paddle rebound. Same colour = big hit.
  const polMul = r => Math.min(3, 1.5 + r * .1);
  fam({ id: 'polarity', name: 'Polarity', cat: 'paddle', tags: ['timing'], syn: ['timing', 'mark', 'chaos'],
    text: 'Bricks turn amber or blue. Your ball flips colour at each rebound: hit the matching colour for big damage.',
    desc: r => `Every brick is amber or blue (a coloured stripe), and so is your ball (its ring). Each paddle rebound flips the ball's colour. Hitting a brick of the same colour deals ×${polMul(r).toFixed(1)}; the other colour deals ×0.85.`,
    milestones: { 5: 'A matching kill turns a nearby brick to your colour.', 10: 'Perfect rebounds let the ball keep its colour.' },
    hooks: { levelStart(R) { for (const t of R.bricks) t.pol = R.rng() < .5 ? 0 : 1; R.polOn = true; },
      paddle(R, r, ev) { if (r >= 10 && ev.perfect) return; ev.ball.pol = (ev.ball.pol || 0) ? 0 : 1; },
      spawnBall(R, r, b) { b.pol = R.rng() < .5 ? 0 : 1; },
      preHit(R, r, ev) { const t = ev.t; if (t.pol == null) t.pol = R.rng() < .5 ? 0 : 1; const same = (ev.ball.pol || 0) === t.pol;
        ev.raw *= same ? polMul(r) * (R.evo.dipole ? 1.2 : 1) : .85; ev.polMatch = same;
        if (same && R.evo.dipole) { const ns = S.near(R, cx(t), cy(t), 300, t).filter(n => n.pol === t.pol).slice(0, 2); for (const n of ns) arc(R, cx(t), cy(t), n, ev.raw * .35, 1, 'dipole', { depth: 1, proc: .3 }); } },
      kill(R, r, ev) { if (r < 5 || ev.deep || !ev.ball || ev.ball.pol == null || ev.t.pol !== ev.ball.pol) return; const n = S.nearest(R, ev.x, ev.y, ev.t, x => x.pol !== ev.ball.pol); if (n && dist2(ev.x, ev.y, cx(n), cy(n)) < 200 * 200) n.pol = ev.ball.pol; } } });

  // Midas Touch: destruction gilds neighbouring bricks (worth 4× points and scrap).
  const gildP = r => Math.min(.35, .1 + r * .025);
  fam({ id: 'midas', name: 'Midas Touch', cat: 'economy', tags: ['economy'], syn: ['bounty', 'treasure', 'dividend'],
    text: 'Destroying bricks can turn a neighbour to gold: gilded bricks are worth 4× points and give scrap.',
    desc: r => `Each brick you destroy has a ${pct(gildP(r))} chance to gild a nearby brick (gold outline). Gilded bricks are worth 4× points, drop +1 scrap and take +${pct(.1 + r * .03)} damage.`,
    milestones: { 5: 'Bosses and elites: gilding chance doubles.' },
    hooks: { kill(R, r, ev) {
        if (ev.t.gilded) { R.scrap += 1 * R.M.scrap * R.mod.scrap; if (R.evo.kingmidas) { IB.Bus.emit('blast', { x: ev.x, y: ev.y, rad: 140, type: 'gold' }); S.areaDamage(R, ev.x, ev.y, 150, 1.5 * (ev.ball ? ev.ball.power : 1), { type: 'impact', src: 'midas', depth: (ev.depth || 0) + 1, proc: .3, max: 8, exclude: ev.t }); } }
        if (ev.deep) return; const p = gildP(r) * (r >= 5 && (R.levelInfo.elite || R.boss) ? 2 : 1); if (R.rng() > p) return;
        const cand = S.near(R, ev.x, ev.y, 220, ev.t).filter(t => !t.gilded && !t.indestructible && !t.enemy);
        for (let i = 0; i < (R.evo.kingmidas ? 2 : 1) && cand.length; i++) { const t = cand.splice((R.rng() * cand.length) | 0, 1)[0]; t.gilded = true; t.reward *= 4; IB.Bus.emit('gild', t); } },
      preHit(R, r, ev) { if (ev.t.gilded) ev.raw *= 1.1 + r * .03; } } });

  // Brace Lance: keep the paddle still to charge; the next rebound fires a lance straight up the column.
  const lanceT = r => Math.max(.3, .8 - r * .04), lanceDmg = r => 1.2 + r * .3, lanceN = r => 6 + r;
  fam({ id: 'lance', name: 'Brace Lance', cat: 'paddle', tags: ['timing', 'impact'], syn: ['charge', 'pierce', 'metronome'],
    text: 'Hold the paddle still to brace it. The next rebound fires a lance straight up through the bricks above.',
    desc: r => `Keep the paddle still for ${lanceT(r).toFixed(2)}s (it glows) to brace. The next rebound fires a lance straight up that hits up to ${lanceN(r)} bricks in that column for ${lanceDmg(r).toFixed(1)}× ball damage each.`,
    milestones: { 5: 'The braced rebound also energizes the ball (×1.5 next hit).' },
    hooks: { tick(R, r, dt) { const p = R.paddle; p.still = Math.abs(p.vx) < 60 && R.state === 'play' ? (p.still || 0) + dt : 0; R.braced = p.still >= lanceT(r); },
      paddle(R, r, ev) { const p = R.paddle; if (!(p.still >= lanceT(r))) return; p.still = 0; R.braced = false;
        const xs = R.evo.impaler ? [p.x - 60, p.x, p.x + 60] : [p.x], w = 44 + r * 2;
        for (const x of xs) { R.zones.push({ kind: 'bolt', x, w, t: .3 }); const ts = S.query(R, x - w / 2, 0, x + w / 2, p.y - 10, []).filter(t => t.alive).sort((a, b) => b.y - a.y).slice(0, lanceN(r));
          ts.forEach((t, i) => S.later(R, .015 * i, () => { if (t.alive) S.damage(R, t, lanceDmg(r) * ev.ball.power, { type: 'impact', src: 'lance', depth: 1, proc: .5, ignoreArmor: !!R.evo.impaler }); })); }
        IB.Bus.emit('lance', { x: p.x, y: p.y }); if (r >= 5) ev.ball.next *= 1.5; } } });

  // Wormhole Pair: two linked portals at the sides. Passing through powers the ball and shocks the bricks between them.
  const portPow = r => 1.3 + r * .05, portLine = r => .4 + r * .1;
  fam({ id: 'portals', name: 'Wormhole Pair', cat: 'ball', tags: ['bounce'], syn: ['homing', 'memory', 'bumpers'],
    text: 'Two linked wormholes open at the sides. A ball entering one exits the other, powered up, shocking everything in between.',
    desc: r => `A ball that enters a wormhole comes out of the other one with the same speed and direction, its next hit at ×${portPow(r).toFixed(2)}. Each pass sends a shock along the line between them: ${pct(portLine(r))} ball damage to every brick it crosses.`,
    milestones: { 5: 'Each pass also bursts 6 fragments out of the exit.' },
    hooks: { levelStart(R, r) { const lo = Math.max(...R.bricks.filter(t => t.alive).map(t => t.y + t.h), 300); const y1 = Math.min(C.paddle.y - 200, lo + 60 + R.rng() * 60), y2 = Math.min(C.paddle.y - 200, lo + 60 + R.rng() * 60);
        R.portals = [{ x: 70, y: y1, r: 30 }, { x: C.W - 70, y: y2, r: 30 }]; },
      tick(R, r, dt) { const P = R.portals; if (!P) return;
        for (const b of R.balls) { if (!b.alive || b.stuck || b.held) continue; b.portT = Math.max(0, (b.portT || 0) - dt); if (b.portT > 0) continue;
          for (let i = 0; i < 2; i++) { const a = P[i], o = P[1 - i]; const pull = R.evo.eventhorizon ? 140 : 0;
            if (pull && dist2(b.x, b.y, a.x, a.y) < pull * pull) S.steerBall(b, a.x, a.y, 2.5 * dt);
            if (dist2(b.x, b.y, a.x, a.y) > (a.r + b.r) ** 2) continue;
            b.x = o.x + (o.x < C.W / 2 ? 1 : -1) * (o.r + b.r + 2); b.y = o.y; if ((o.x < C.W / 2 && b.vx < 0) || (o.x > C.W / 2 && b.vx > 0)) b.vx = -b.vx;
            b.portT = .5; b.next *= portPow(r) * (R.evo.eventhorizon ? 1.5 : 1); S.run(R, 'portal', { ball: b }); IB.Bus.emit('portal', { x1: a.x, y1: a.y, x2: o.x, y2: o.y });
            const n = 24; const seen = new Set(); for (let k = 1; k < n; k++) { const x = a.x + (o.x - a.x) * k / n, y = a.y + (o.y - a.y) * k / n; for (const t of S.query(R, x - 6, y - 6, x + 6, y + 6, [])) if (t.alive && !seen.has(t)) { seen.add(t); S.damage(R, t, portLine(r) * b.power, { type: 'shock', src: 'portals', depth: 1, proc: .3 }); } }
            if (r >= 5) S.burstFragments(R, b.x, b.y, 6, .35 * b.power, 'portals');
            break; } } } } });

  // Metronome: rebounds on the beat hit much harder and build a streak.
  const beatWin = r => Math.min(.2, .12 + r * .008), beatMul = r => 1.5 + r * .1;
  fam({ id: 'metronome', name: 'Metronome', cat: 'paddle', tags: ['timing'], syn: ['timing', 'combo', 'streak', 'lance'],
    text: 'Your paddle pulses once a second. Rebounds on the beat hit much harder and build a streak.',
    desc: r => `The paddle pulses once per real second (a ring flashes). A rebound within ${beatWin(r).toFixed(2)}s of a pulse is on the beat: its next hit deals ×${beatMul(r).toFixed(1)}, +5% more per beat in a row (up to 10). Missing the beat resets the streak.`,
    milestones: { 5: 'On-beat rebounds also release a shockwave around the paddle.' },
    hooks: { paddle(R, r, ev) { const ph = R.realT % 1, d = Math.min(ph, 1 - ph), on = d <= beatWin(r) || (R.evo.syncopation && ev.perfect);
        if (!on) { if (!(R.evo.drumline && R.combo > 20)) R.beat = 0; return; } R.beat = Math.min(10, (R.beat || 0) + 1); S.run(R, 'beat', { ball: ev.ball }); ev.ball.next *= (beatMul(r) + R.beat * .05) * (R.evo.syncopation ? 1.3 : 1); IB.Bus.emit('beat', { x: R.paddle.x, y: R.paddle.y, n: R.beat });
        if (r >= 5) S.areaDamage(R, R.paddle.x, R.paddle.y - 60, 180, .6 * ev.ball.power, { type: 'shock', src: 'metronome', depth: 1, proc: .3, max: 10 }); } } });

  /* ============ EVOLUTIONS ============ */
  const EVO = [
    { id: 'pinball', name: 'Pinball Wizard', needs: ['bumpers', 'elastic'], text: '+1 bumper. Every bump counts as a wall bounce (feeding Elasticity) and zaps one more brick.' },
    { id: 'dipole', name: 'Dipole Storm', needs: ['polarity', 'chain'], text: 'Matching-colour hits deal 20% more and arc to the 2 nearest bricks of the same colour.' },
    { id: 'kingmidas', name: 'King Midas', needs: ['midas', 'bounty'], text: 'Gilding spreads to 2 bricks at once, and gilded bricks burst into gold shrapnel (1.5× ball damage around them) when destroyed.' },
    { id: 'impaler', name: 'Impaler', needs: ['lance', 'charge'], text: 'Lances fire three abreast and ignore armor.' },
    { id: 'eventhorizon', name: 'Event Horizon', needs: ['portals', 'homing'], text: 'Wormholes pull nearby balls in, and each pass powers the ball 50% more.' },
    { id: 'syncopation', name: 'Syncopation', needs: ['metronome', 'timing'], text: 'Perfect rebounds always count as on the beat, and on-beat hits deal 30% more.' },
    { id: 'railgun', name: 'Precision Railgun', needs: ['magnet', 'charge'], text: 'Released captured balls become rail shots: enormous pierce budget and double charge.' },
    { id: 'demolition', name: 'Demolition Engine', needs: ['charges', 'shockwave'], text: 'Detonations also send a wider shockwave and plant charges on survivors.' },
    { id: 'grid', name: 'Electrical Grid', needs: ['chain', 'tether'], text: 'Tethers throw chain arcs; chains always leap between balls.' },
    { id: 'avalanche', name: 'Controlled Avalanche', needs: ['collapse', 'fracture'], text: 'Collapse also spreads sideways and deals double to fractured bricks.' },
    { id: 'swarmfusion', name: 'Multiball Ecosystem', needs: ['replication', 'fusion'], text: 'Fused balls become spawners: every 4 of their kills spawn another ball.',
      hooks: { kill(R, r, ev) { const b = ev.ball; if (!b || !b.spawner) return; b.spawnK = (b.spawnK || 0) + 1; if (b.spawnK >= 4) { b.spawnK = 0; S.spawnBall(R, ev.x, ev.y); } } } },
    { id: 'glacier', name: 'Frozen Prism', needs: ['frost', 'fragmentation'], text: 'Shattering a frozen brick bursts into 6 fragments; frozen bricks take +25% damage.' },
    { id: 'toxic', name: 'Poison Reactor', needs: ['poison', 'reservoir'], text: 'Poison transfers at 100% and the reservoir stores poison damage at double rate.' },
    { id: 'inferno', name: 'Overdrive Furnace', needs: ['combustion', 'overdrive'], text: 'Heat applied is multiplied by game speed (up to ×6).' },
    { id: 'fortress', name: 'Fortress Counterattack', needs: ['net', 'absorption'], text: 'Net bounces restore absorption; every 3 absorbed shots rebuild a net charge.' },
    { id: 'foundry', name: 'Infinite Foundry', needs: ['forge', 'debris'], text: 'Debris hits feed the forge; missiles shed debris on impact.' },
    { id: 'chrono', name: 'Chronological Echo', needs: ['delayed', 'timebank'], text: 'Delayed impacts repeat one extra time; their kills fill the time bank.' },
    { id: 'laststand', name: 'Last Stand Machine', needs: ['lastball', 'compensation'], text: 'Becoming the last ball grants a net charge once per level; compensation stacks double then.' },
    { id: 'tempest', name: 'Elemental Tempest', needs: ['chaos', 'catalyst'], text: 'Chaos Engine applies two elements per hit, setting up reactions instantly.' },
    { id: 'siegeworks', name: 'Siegeworks', needs: ['turret', 'artillery'], text: 'Turret bolts mark targets for artillery, which fires 40% more often.' },
    { id: 'storm', name: 'Thunderhead', needs: ['conductor', 'chain'], text: 'Lightning columns are twice as wide and every strike chains to 3 more targets.' },
    { id: 'plague', name: 'Plague Bloom', needs: ['infection', 'poison'], text: 'Spores carry poison into everything they infect.' },
    { id: 'prismcannon', name: 'Prism Cannon', needs: ['prism', 'turret'], text: 'Crystal splits your projectiles into 3 instead of 2.' },
    { id: 'pressurecooker', name: 'Pressure Cooker', needs: ['overpressure', 'combustion'], text: 'Overpressure rings set everything they touch alight.' },
    { id: 'sentinel', name: 'Sentinel Plating', needs: ['bulwark', 'parry'], text: 'Shots deflected by the plated paddle ends fire back as homing bolts.' },
    { id: 'harvest', name: 'Grim Harvest', needs: ['executioner', 'combo'], text: 'Executions add 2 combo and burst into fragments.' },
    { id: 'orbitfield', name: 'Orbit Field', needs: ['gravity', 'orbitals'], text: 'Shards caught by a ball\'s gravity hit 50% harder again.' },
    { id: 'tesla', name: 'Tesla Coil', needs: ['capnet', 'tether'], text: 'Discharges reach twice as far and hit 6 neighbours.' },
    { id: 'faultquake', name: 'Faultquake', needs: ['rowbreak', 'collapse'], text: 'Tremors deal double and every tremor kill collapses the bricks above.',
      hooks: { kill(R, r, ev) { if (ev.src !== 'rowbreak' || ev.deep) return; for (const n of S.query(R, ev.t.x + 4, ev.t.y - 30, ev.t.x + ev.t.w - 4, ev.t.y - 2, []).filter(b => b.alive && b !== ev.t).slice(0, 2)) S.damage(R, n, ev.raw * .8, { type: 'collapse', src: 'faultquake', depth: ev.depth + 1, proc: .2 }); } } },
    { id: 'jackpot', name: 'Jackpot', needs: ['charm', 'bounty'], text: 'Bounty kills always drop a good pickup; good pickups gild a new bounty.',
      hooks: { kill(R, r, ev) { if (ev.t.bounty) S.dropPickup(R, ev.x, ev.y, IB.Pickups.roll(R, true)); },
        pickup(R, r, ev) { if (!ev.good) return; const c = R.bricks.filter(b => b.alive && !b.boss && !b.bounty); if (c.length) IB.U.pick(c, R.rng).bounty = 4; } } },
    { id: 'crossfire', name: 'Crossfire', needs: ['sentry', 'turret'], text: 'Sentry bolts pierce, and every 4th volley fires three bolts per wall.' },
    { id: 'eruption', name: 'Eruption', needs: ['magma', 'combustion'], text: 'Lava deals double and splashes two bricks below.' },
    { id: 'icecap', name: 'Ice Cap', needs: ['permafrost', 'frost'], text: 'Frozen deaths chill a wider area, and freezes last twice as long.' },
    { id: 'supernova', name: 'Supernova', needs: ['comet', 'overdrive'], text: 'Comet trail is twice as wide, 50% stronger, and its kills explode.' },
    { id: 'arcflash', name: 'Arc Flash', needs: ['livewire', 'battery'], text: 'Live Wire bonus doubles.' },
    { id: 'deathmark', name: 'Death Mark', needs: ['executioner', 'mark'], text: 'Marked bricks below 30% health are destroyed instantly.',
      hooks: { damage(R, r, ev) { const t = ev.t; if (t.alive && !t.boss && t.st && t.st.mark > 0 && t.hp > 0 && t.hp < t.maxHp * .3) S.later(R, 0, () => { if (t.alive) S.damage(R, t, t.hp + 1, { type: 'impact', src: 'deathmark', final: true, depth: ev.depth + 1, noProc: true }); }); } } },
    { id: 'staticedge', name: 'Static Edge', needs: ['keen', 'chain'], text: 'Every direct critical hit arcs lightning to 2 nearby bricks for 60% of the hit.',
      hooks: { hit(R, r, ev) { if (!ev.crit || !ev.direct) return; for (const n of S.near(R, ev.x, ev.y, 150, ev.t).slice(0, 2)) { IB.Bus.emit('arc', { x1: ev.x, y1: ev.y, x2: cx(n), y2: cy(n) }); S.damage(R, n, ev.raw * .6, { type: 'shock', src: 'staticedge', depth: ev.depth + 1, proc: .3 }); } } } },
    { id: 'glassfrost', name: 'Glass Frost', needs: ['frost', 'fracture'], text: 'Hits on frozen bricks add 2 cracks, and cracks spread to frozen neighbours.',
      hooks: { hit(R, r, ev) { const t = ev.t; if (t.alive && t.st && t.st.frozen > 0) { St.apply(R, t, 'fract', 2, { src: 'glassfrost' }); for (const n of S.near(R, ev.x, ev.y, 80, t).slice(0, 3)) if (n.st && n.st.frozen > 0) St.apply(R, n, 'fract', 1, { src: 'glassfrost' }); } } } },
    { id: 'clustermines', name: 'Cluster Mines', needs: ['mines', 'debris'], text: 'Mine explosions throw 3 shards each.',
      hooks: { damage(R, r, ev) { if (ev.src === 'mines' && ev.depth < 3 && R.rng() < .34) S.burstFragments(R, ev.x, ev.y, 3, .5 + r * .1, 'clustermines'); } } },
    { id: 'blizzard', name: 'Blizzard', needs: ['frost', 'shockwave'], text: 'Shockwave rings add 35 chill to every brick they hit.',
      hooks: { damage(R, r, ev) { if (ev.src === 'shockwave' && ev.t.alive) St.apply(R, ev.t, 'chill', 35, { src: 'blizzard' }); } } },
    { id: 'stormfront', name: 'Stormfront', needs: ['thunderhead', 'chain'], text: 'Every storm strike arcs on to 2 nearby bricks.' },
    { id: 'tsunami', name: 'Tsunami', needs: ['tidal', 'shockwave'], text: 'Waves come twice as often and hit 50% harder.' },
    { id: 'martyr', name: 'Martyr', needs: ['bloodpact', 'lastball'], text: 'On your last life, Blood Pact counts double.' },
    { id: 'goldrush', name: 'Gold Rush', needs: ['bounty', 'executioner'], text: 'Executed bricks pay as if they were bounties (×4 points).',
      hooks: { kill(R, r, ev) { if (ev.src === 'executioner' && !ev.t.bounty) R.points += IB.Levels.reward(R.level) * 3 * R.M.points * R.mod.points; } } },

    /* ── cross-system evolutions (Dec 2026). Each one is self-contained: its effect lives in its own hooks. ── */
    { id: 'magnetar', name: 'Magnetar', needs: ['magnet', 'polarity'], text: 'Balls curve toward the nearest brick of their own colour.',
      hooks: { tick(R, r, dt) { for (const b of R.balls) { if (!b.alive || b.stuck || b.held || b.pol == null) continue; const t = S.nearest(R, b.x, b.y, null, x => x.pol === b.pol); if (t && dist2(b.x, b.y, cx(t), cy(t)) < 320 * 320) S.steerBall(b, cx(t), cy(t), 1.1 * dt); } } } },
    { id: 'goldenbeat', name: 'Golden Rhythm', needs: ['metronome', 'midas'], text: 'On-beat rebounds gild the next brick the ball hits.',
      hooks: { beat(R, r, ev) { ev.ball.gildNext = true; }, preHit(R, r, ev) { const b = ev.ball; if (b && b.gildNext && !ev.t.gilded && !ev.t.enemy) { b.gildNext = false; ev.t.gilded = true; ev.t.reward *= 4; IB.Bus.emit('gild', ev.t); } } } },
    { id: 'flipper', name: 'Flipper Battery', needs: ['bumpers', 'turret'], text: 'Every bump fires a homing bolt from the bumper.',
      hooks: { bumper(R, r, ev) { const k = ev.bumper; S.shoot(R, { x: k.x, y: k.y - k.r, vx: 0, vy: -760, raw: .8 * ev.ball.power, type: 'turret', src: 'flipper', r: 5, life: 2, home: 7, depth: 1, proc: .4, kind: 'bolt' }); } } },
    { id: 'quantumlink', name: 'Quantum Link', needs: ['portals', 'chain'], text: 'Every wormhole pass arcs lightning from both portals into 2 bricks each.',
      hooks: { portal(R, r, ev) { for (const P of R.portals || []) for (const t of S.near(R, P.x, P.y, 420).slice(0, 2)) arc(R, P.x, P.y, t, ev.ball.power * .8, 1, 'quantumlink', { depth: 1, proc: .4 }); } } },
    { id: 'glacialspear', name: 'Glacial Spear', needs: ['lance', 'frost'], text: 'Lances freeze every brick they hit.',
      hooks: { hit(R, r, ev) { if (ev.src === 'lance' && ev.t.alive) IB.Status.apply(R, ev.t, 'chill', 100); } } },
    { id: 'bullettime', name: 'Bullet Time', needs: ['emergency', 'timebank'], text: 'Each Emergency Slowdown save banks 1 Time Bank charge, and the slow-motion lasts 50% longer.',
      hooks: { slowdown(R) { R.time.slowT *= 1.5; }, save(R) { R.bank = Math.min(2 + ((R.upg.timebank || 0) >> 1), (R.bank || 0) + 1); IB.Bus.emit('bank', R.bank); } } },
    { id: 'drumline', name: 'Drumline', needs: ['metronome', 'combo'], text: 'Every on-beat rebound adds +3 combo, and missing the beat no longer resets your streak if your combo is above 20.',
      hooks: { beat(R) { R.combo += 3; R.comboT = Math.max(R.comboT || 0, 3.5 + R.M.comboTime); } } },
    { id: 'multiball', name: 'Multiball Mania', needs: ['bumpers', 'replication'], text: 'Each bump has a 20% chance to split off an extra ball.',
      hooks: { bumper(R, r, ev) { if (R.rng() < .2) S.spawnBall(R, ev.bumper.x, ev.bumper.y + ev.bumper.r + 10, { power: ev.ball.power * .5 }); } } },
    { id: 'knight', name: 'Charging Knight', needs: ['lance', 'dash'], text: 'Dashing braces the paddle instantly, and dash rebounds fire the lance at double damage.',
      hooks: { dash(R) { R.paddle.still = 99; R.braced = true; R.knightT = R.realT + .6; }, hit(R, r, ev) { if (ev.src === 'lance' && R.knightT > R.realT && ev.t.alive) S.damage(R, ev.t, ev.raw, { type: 'impact', src: 'knight', depth: 2, proc: 0, noProc: true }); } } },
    { id: 'gildedwave', name: 'Gilded Tide', needs: ['tidal', 'midas'], text: 'Each tidal wave gilds the 2 toughest bricks it passes.',
      hooks: { wave(R) { const ts = R.bricks.filter(t => t.alive && !t.gilded && !t.enemy && !t.indestructible).sort((a, b) => b.hp - a.hp).slice(0, 2); for (const t of ts) { t.gilded = true; t.reward *= 4; IB.Bus.emit('gild', t); } } } },
  ];
  const evoById = {}; for (const e of EVO) { e.evo = true; evoById[e.id] = e; }
  const byId = {}; for (const u of L) byId[u.id] = u;

  /* ── CATCH BONUSES: extra effects when you catch a GOOD pickup with the paddle, per owned upgrade.
     Text and effect live together here; the card and build screens show the text as "Catch bonus". ── */
  const padTop = R => [R.paddle.x, R.paddle.y - 24];
  const CATCH = {
    chain: ['Catching a good pickup arcs lightning from the paddle into 3 bricks.', (R, r) => { const [x, y] = padTop(R); for (const t of S.near(R, x, y, 700).slice(0, 3)) arc(R, x, y, t, 1 + r * .15, 1, 'catch', { depth: 1, proc: .4 }); }],
    shockwave: ['Catching a good pickup releases a shockwave above the paddle.', (R, r) => { const [x, y] = padTop(R); IB.Bus.emit('blast', { x, y: y - 120, rad: 230 }); S.areaDamage(R, x, y - 120, 230, 1 + r * .15, { type: 'shock', src: 'catch', depth: 1, proc: .3, max: 12 }); }],
    fragmentation: ['Catching a good pickup bursts 6 fragments upward.', (R, r) => { const [x, y] = padTop(R); S.burstFragments(R, x, y, 6, .5 + r * .05, 'catch'); }],
    battery: ['Catching a good pickup gives +10 energy.', R => S.gainEnergy(R, 10)],
    combo: ['Catching a good pickup adds +5 to your combo.', R => { R.combo += 5; R.comboT = Math.max(R.comboT || 0, 3.5 + R.M.comboTime); }],
    midas: ['Catching a good pickup gilds the 2 toughest bricks.', R => { for (const t of R.bricks.filter(t => t.alive && !t.gilded && !t.enemy && !t.indestructible).sort((a, b) => b.hp - a.hp).slice(0, 2)) { t.gilded = true; t.reward *= 4; IB.Bus.emit('gild', t); } }],
    bumpers: ['Catching a good pickup makes every bumper zap its nearest brick.', (R, r) => { for (const k of R.bumpers || []) { const t = S.near(R, k.x, k.y, 500)[0]; if (t) { k.lit = .3; arc(R, k.x, k.y, t, .5 + r * .15, 1, 'catch', { depth: 1, proc: .3 }); } } }],
    polarity: ['Catching a good pickup turns every ball to the colour most bricks have.', R => { let n = 0, k = 0; for (const t of R.bricks) if (t.alive && t.pol != null) { k++; n += t.pol; } const pol = n * 2 > k ? 1 : 0; for (const b of R.balls) b.pol = pol; }],
    lance: ['Catching a good pickup braces the paddle at once.', R => { R.paddle.still = 99; R.braced = true; }],
    replication: ['Catching a good pickup spawns an extra ball (up to 3 per level).', R => { if ((R.catchBalls || 0) >= 3) return; R.catchBalls = (R.catchBalls || 0) + 1; const [x, y] = padTop(R); S.spawnBall(R, x, y - 20); }],
    charm: ['Catching a good pickup gives +2 scrap.', R => { R.scrap += 2; }],
    net: ['Catching a good pickup adds 1 safety-net charge (once per level).', R => { if (R.catchNet) return; R.catchNet = 1; R.net.charges = Math.min(8, R.net.charges + 1); }],
    metronome: ['Catching a good pickup starts your beat streak at 3.', R => { R.beat = Math.max(R.beat || 0, 3); }],
    turret: ['Catching a good pickup makes the paddle fire 4 bolts upward.', (R, r) => { const [x, y] = padTop(R); for (let i = 0; i < 4; i++) S.shoot(R, { x: x + (i - 1.5) * 18, y, vx: (i - 1.5) * 60, vy: -820, raw: .45 + r * .15, type: 'turret', src: 'catch', r: 4, life: 2, home: 5, depth: 1, proc: .35, kind: 'bolt' }); }],
    frost: ['Catching a good pickup chills the 6 bricks nearest the paddle.', R => { const [x, y] = padTop(R); for (const t of S.near(R, x, y, 900).slice(0, 6)) IB.Status.apply(R, t, 'chill', 50); }],
    combustion: ['Catching a good pickup heats the 6 bricks nearest the paddle.', R => { const [x, y] = padTop(R); for (const t of S.near(R, x, y, 900).slice(0, 6)) IB.Status.apply(R, t, 'heat', 50); }],
  };
  for (const [id, [text, fn]] of Object.entries(CATCH)) {
    const u = byId[id]; if (!u) continue; u.catchText = text; u.hooks = u.hooks || {}; const prev = u.hooks.pickup;
    u.hooks.pickup = (R, r, ev) => { if (prev) prev(R, r, ev); if (!ev.good || IB.noCatch) return;   /* IB.noCatch: balance-test switch */ for (let i = 0; i < (R.M.catchTwice ? 2 : 1); i++) fn(R, r, ev); IB.Bus.emit('catchBonus', { id }); };
  }
  /* Synergy links are symmetric; evolution partners and natural combos are linked too, so "Works with" is always truthful both ways. */
  const PAIRS = ('combustion-frost combustion-poison poison-corrosion corrosion-weakpoint mark-weakpoint weakpoint-timing homing-weakpoint shockwave-overkill debris-pierce mines-conversion turret-drone artillery-charges '
    + 'reservoir-overkill cleave-pierce mass-monolith swarm-tether delayed-chain combo-race flawless-streak ascension-timing recursion-chain adaptive-mass elastic-homing kinetic-dash echo-net gravity-mines '
    + 'prism-pierce infection-fracture splitter-elastic anchor-net capnet-battery bulwark-plating dividend-treasure conductor-orbitals barrage-kinetic executioner-mark frost-shockwave cleave-collapse '
    + 'rowbreak-fracture charm-flawless sentry-artillery magma-debris permafrost-catalyst keen-critelem keen-timing livewire-engine comet-elastic comet-race '
    + 'bumpers-elastic bumpers-kinetic bumpers-portals polarity-timing polarity-mark polarity-chaos midas-bounty midas-treasure midas-dividend lance-charge lance-pierce lance-metronome portals-homing portals-memory metronome-timing metronome-combo metronome-streak '
    + 'midas-combo lance-rowbreak metronome-charge charm-battery charm-midas portals-pierce polarity-weakpoint emergency-net').split(' ').map(p => p.split('-'));
  for (const [a, b] of PAIRS.concat(EVO.map(e => e.needs))) { if (!byId[a] || !byId[b]) continue; if (!byId[a].syn.includes(b)) byId[a].syn.push(b); if (!byId[b].syn.includes(a)) byId[b].syn.push(a); }
  for (const u of L) { u.syn = u.syn.filter(k => byId[k] && k !== u.id); for (const k of u.syn) if (!byId[k].syn.includes(u.id)) byId[k].syn.push(u.id); }

  let _R = null; const R0 = () => _R || { M: {}, evo: {} };

  /* ============ DRAFTING ============ */
  function eligibleEvos(R) { const need = R.M.evoRank || 3; return EVO.filter(e => !R.evo[e.id] && e.needs.every(k => (R.upg[k] || 0) >= need)); }
  function ownedTags(R) { const s = {}; for (const id of Object.keys(R.upg)) for (const t of byId[id].tags) s[t] = (s[t] || 0) + 1; return s; }
  function interacts(R, u) { return Object.keys(R.upg).filter(id => id !== u.id && (u.syn.includes(id) || byId[id].syn.includes(u.id))); }
  /** Build a draft: new families, rank-ups and (sometimes) an evolution. Never offers unusable cards. */
  function draft(R, n) {
    _R = R; n = n || R.M.choices; if (R.minimal) n = 2;
    const tags = ownedTags(R), out = [], used = new Set();
    const evos = eligibleEvos(R);
    if (evos.length && R.rng() < R.M.evoLuck) { const e = IB.U.pick(evos, R.rng); out.push({ kind: 'evo', id: e.id }); }
    if (R.reserved) { out.push(Object.assign({ reserved: true }, R.reserved)); used.add(R.reserved.id); R.reserved = null; }
    const pool = L.filter(u => !R.banished[u.id] && (R.upg[u.id] || 0) < u.max && (!u.needs || u.needs(R)) && !used.has(u.id));
    let guard = 0;
    while (out.length < n && pool.length && guard++ < 200) {
      const u = IB.U.weightedPick(pool, x => {
        const owned = R.upg[x.id] || 0;
        let w = owned ? 1.6 / (1 + owned * .04) : 1;
        const tagHit = x.tags.some(t => tags[t]) || interacts(R, x).length;
        if (tagHit) w *= 1 + .6 + R.M.focus;
        return w * x.weight;
      }, R.rng);
      pool.splice(pool.indexOf(u), 1);
      const ranks = (R.rng() < R.M.doubleCard ? 2 : 1) + (R.minimal ? 1 : 0);
      out.push({ kind: R.upg[u.id] ? 'rank' : 'new', id: u.id, ranks });
    }
    if (R.M.ledger && out.length) { R.ledgerN = (R.ledgerN || 0) + 1; if (R.ledgerN >= R.M.ledger) { R.ledgerN = 0; const c = out[(R.rng() * out.length) | 0]; if (c.kind !== 'evo') { c.ranks = (c.ranks || 1) + 1; c.ledger = true; } } }
    return out;
  }
  function cardInfo(R, c) {
    _R = R;
    if (c.kind === 'evo') { const e = evoById[c.id]; return { name: e.name, cat: 'evolution', now: 'Evolution of ' + e.needs.map(k => byId[k].name).join(' + '), next: e.text, inter: e.needs.map(k => byId[k].name), evoPaths: [], rank: 0 }; }
    const u = byId[c.id], r = R.upg[u.id] || 0, to = r + (c.ranks || 1);
    const ms = Object.entries(u.milestones).filter(([k]) => +k > r).map(([k, v]) => `Rank ${k}: ${v}`);
    return { name: u.name, cat: u.cat, text: u.text, rank: r, to, now: r ? u.desc(r) : 'Not owned yet.', next: u.desc(to),
      inter: interacts(R, u).map(id => byId[id].name), evoPaths: EVO.filter(e => e.needs.includes(u.id)).map(e => `${e.name} (with ${byId[e.needs.find(k => k !== u.id)].name})`), milestones: ms };
  }
  function take(R, c) {
    S.mark(R, c.kind === 'evo' ? 'evo' : 'upg', c.id);
    if (c.kind === 'evo') { R.evo[c.id] = true; if (R.M.evoBonus) for (const k of evoById[c.id].needs) S.addUpgrade(R, k, R.M.evoBonus, true); S.rebuildHooks(R); IB.Bus.emit('evolve', { id: c.id }); if (R.save) (R.save.discovered ||= {})['evo:' + c.id] = true; return; }
    S.addUpgrade(R, c.id, c.ranks || 1);
  }
  return { list: L, byId, evos: EVO, evoById, draft, cardInfo, take, release, useBank, detonate, debris, arc, eligibleEvos, interacts,
    CAT_NAMES: { ball: 'Ball physics', destruction: 'Destruction', status: 'Status', paddle: 'Paddle', resource: 'Resource', automation: 'Automation', time: 'Time', defense: 'Defense', economy: 'Economy', build: 'Build-defining', evolution: 'Evolution' } };
})();

/* segment–rectangle intersection used by tethers and beams */
function segRect(x1, y1, x2, y2, t) {
  const minX = t.x, maxX = t.x + t.w, minY = t.y, maxY = t.y + t.h;
  let t0 = 0, t1 = 1; const dx = x2 - x1, dy = y2 - y1;
  const p = [-dx, dx, -dy, dy], q = [x1 - minX, maxX - x1, y1 - minY, maxY - y1];
  for (let i = 0; i < 4; i++) { if (p[i] === 0) { if (q[i] < 0) return false; } else { const r = q[i] / p[i]; if (p[i] < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; } } }
  return true;
}

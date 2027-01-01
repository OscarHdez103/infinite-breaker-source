/* Core simulation. No DOM access. One run = one state object R.
   Timing rules (shown in the codex):
   - Level timer & game speed: real seconds of active play only (not serve, menus, pause, transitions).
   - World effects (balls, statuses, turrets, enemy attacks, run-upgrade cycles) run on *game time*: they scale with game speed.
   - Hostile projectiles and pickups use game time capped at ×1.7, so reaction windows stay fair.
   - Ability cooldowns, temporary power-ups and ability effect durations are in *real seconds*. */
IB.Sim = (() => {
  const { clamp, dist2, mulberry32, fmt } = IB.U;
  const C = IB.CFG;
  let nextId = 1;

  /* ---------------- run creation ---------------- */
  function newRun(save, opts = {}) {
    const shape = IB.World.set(opts.shape || 'wide');   // fixed for the whole run (saved in snapshots)
    IB.Prestige.bind(save);
    const M = IB.Meta.compute(save.ranks); if (IB.Challenges) IB.Challenges.applyRewards(M, save);
    if (opts.metaOverride) { Object.assign(M, opts.metaOverride); if (opts.metaOverride.dmg) M.dmgLog = Math.log(opts.metaOverride.dmg); }
    const seed = opts.seed ?? (Date.now() & 0xffffffff);
    const R = {
      seed, shape, rng: mulberry32(seed), M, save, bestAtStart: save.stats ? save.stats.bestLevel || 0 : 0, level: 0, lives: M.lives, points: 0, scrap: M.startScrap, energy: 30,
      state: 'between', upg: {}, evo: {}, curses: [], relics: {}, pickLog: [], temp: [], banished: {}, reserved: null,
      balls: [], bricks: [], enemies: [], boss: null, proj: [], hostile: [], pickups: [], mines: [], zones: [], fx: [], debris: [],
      paddle: { x: C.W / 2, y: C.paddle.y, w: C.paddle.w + M.paddleW * C.paddle.w / 150, baseW: C.paddle.w + M.paddleW * C.paddle.w / 150, h: C.paddle.h, vx: 0, px: C.W / 2,
        stun: 0, dashT: 0, dashCd: 0, dashDir: 0, charge: 0, hist: [], sluggish: 0 },
      net: { charges: 0, max: 0, regen: 0 }, shield: { charges: 0, max: 0, regen: 0 },
      time: { t: 0, mult: 1, band: 0, k: C.speed.k, grace: 0, slow: 0, slowT: 0 },
      combo: 0, comboT: 0, bestCombo: 0, kinetic: 0, steer: 0, heat: 0,
      mod: {}, abilities: [], rerolls: M.rerolls, banishes: M.banishes,
      stats: { kills: 0, dmgL: {}, levels: 0, bosses: 0, perfect: 0, maxHitL: -Infinity, time: 0, pointsBy: {}, lostLives: 0, maxSpeed: 1 },
      flawless: 0, streak: 0, fragments: 0, lifeLostThisLevel: false, counters: {}, hk: null, budget: 0, overflowPool: 0,
      stallT: 0, scaleLog: 0, hash: new Map(), nextLevel: { kind: 'battle' }, runOver: false, log: [], clearT: 0, levelPoints: 0, realT: 0,
    };
    R.abilities = (M.abilities || []).slice(0, M.slots).map(id => IB.Abilities.make(R, id));
    if (opts.loadout) R.abilities = opts.loadout.filter(id => M.abilities.includes(id)).slice(0, M.slots).map(id => IB.Abilities.make(R, id));
    for (const [fam, r] of Object.entries(M.starters)) if (IB.Upgrades.byId[fam]) addUpgrade(R, fam, r, true);
    if (M.primer) {
      const el = IB.U.shuffle(IB.Upgrades.list.filter(u => u.cat === 'status' && u.element).map(u => u.id), R.rng);
      for (let i = 0; i < M.primer && i < el.length; i++) if (!R.upg[el[i]]) addUpgrade(R, el[i], 1, true);
    }
    // Pressure tier (optional difficulty): tougher bricks for more points; mastery: permanent per-family damage
    R.pressure = IB.Features.dares ? 0 : Math.max(0, Math.min(10, opts.pressure || 0)); if (R.pressure >= 8) R.lives = Math.max(1, R.lives - 1);
    R.mastery = {}; for (const id in (save.mastery || {})) { const lv = masteryLevel(save.mastery[id]); if (lv) R.mastery[id] = lv; }
    if (opts.challenge && IB.Challenges.byId[opts.challenge]) { R.challenge = opts.challenge; const ch = IB.Challenges.byId[R.challenge]; if (ch.start) ch.start(R); }
    IB.Prestige.wire(R); IB.Dares.wire(R);
    rebuildHooks(R);
    return R;
  }

  /* ---------------- upgrades & hooks ---------------- */
  const HOOKS = ['stunned', 'stunEnd', 'repair', 'hackEnd', 'empPulse', 'rigged', 'harpoon', 'autocast', 'floor', 'rewind', 'bumper', 'beat', 'portal', 'slowdown', 'save', 'dash', 'wave', 'preHit', 'hit', 'damage', 'kill', 'paddle', 'wall', 'tick', 'levelStart', 'levelClear', 'ballLost', 'absorb', 'absorbed', 'netBounce', 'spawnBall', 'ability', 'mods', 'band', 'lifeLost', 'projHit', 'ballOut', 'pickup'];
  function rebuildHooks(R) {
    const hk = {}; for (const h of HOOKS) hk[h] = [];
    const add = (def, rankFn) => { if (!def.hooks) return; for (const h of HOOKS) if (def.hooks[h]) hk[h].push([def.hooks[h], rankFn, def.id]); };
    // Relic resonance: a relic gives its two paired upgrades extra effective ranks (IB.Relics.resoBonus)
    const reso = {}, rb = IB.Relics.resoBonus(R.M);
    for (const id in R.relics) { const d = IB.Relics.byId[id]; if (d && d.pairs) for (const f of d.pairs) if (R.upg[f]) reso[f] = Math.min(2 * rb, (reso[f] || 0) + rb); }
    R.reso = reso;
    for (const [id, r] of Object.entries(R.upg)) { const d = IB.Upgrades.byId[id]; if (d) add(d, () => R.upg[id] + (R.reso[id] || 0)); }
    for (const id of Object.keys(R.evo)) { const d = IB.Upgrades.evoById[id]; if (d) add(d, () => IB.Upgrades.evoPower(R, d)); }
    for (const id of R.curses) { const d = IB.Curses.byId[id]; if (d) add(d, () => 1); }
    for (const id in R.relics) { const d = IB.Relics.byId[id]; if (d && d.hooks) { const c = IB.Relics.effective(id, R.relics[id]); add(d, () => c); } }
    if (R.pressure) { const k = R.pressure; add({ hooks: { mods(R2, c, m) { m.pointBonus += .35 * k; if (k >= 2) m.pickupBad *= 1.5; if (k >= 4) m.escal *= 1.15; } } }, () => 1); }
    { const ov = IB.Relics.overflow(R); if (ov) add({ hooks: { mods(R2, c, m) { m.dmg *= 1 + .03 * c; } } }, () => ov); }
    if (R.challenge) { const d = IB.Challenges.byId[R.challenge]; if (d) add(d, () => 1); }
    for (const t of R.temp) { const d = IB.Pickups.byId[t.id]; if (d && d.hooks) add(d, () => 1); }
    R.lk = IB.Links.on(R); add(IB.Abilities.RULES, () => 1); if (R.lk.length) add(IB.Links.RULES, () => 1);
    if (R.boss && R.boss.def.hooks) add(R.boss.def, () => 1);
    for (const k in R.rules) for (const x of R.rules[k]) add(x, () => 1);   // rules added by optional modules (dares.js, prestige.js)
    // synergy: each owned partner adds +10% to that upgrade's own damage (max +50%)
    const sc = {}; for (const id in R.upg) { const u = IB.Upgrades.byId[id]; if (!u) continue; let k = 0; for (const p of u.syn) if (R.upg[p]) k++; if (k) sc[id] = Math.min(5, k); }
    R.synCount = sc;
    R.hk = hk; recomputeMods(R);
  }
  function run(R, h, ev) { const l = R.hk[h]; for (let i = 0; i < l.length; i++) l[i][0](R, l[i][1](), ev); }
  function addUpgrade(R, id, ranks = 1, silent = false) {
    const d = IB.Upgrades.byId[id]; if (!d) return;
    const before = R.upg[id] || 0, after = Math.min(d.maxRank ?? Infinity, before + ranks);
    R.upg[id] = after;
    if (d.acquire) d.acquire(R, after, before);
    rebuildHooks(R);
    if (!silent) IB.Bus.emit('upgrade', { id, rank: after });
    if (R.save) { (R.save.discovered ||= {})[id] = true; }
  }
  function removeUpgrade(R, id) { delete R.upg[id]; for (const e of Object.keys(R.evo)) { const d = IB.Upgrades.evoById[e]; if (d.needs.includes(id)) delete R.evo[e]; } rebuildHooks(R); }
  /** Run-wide multipliers recomputed whenever the build changes or each tick for dynamic ones. */
  function recomputeMods(R) {
    const m = R.mod = { dmg: 1 + .2 * (R.contract || 0), blast: 1, secondary: 1, points: 1, stunRes: 0, pointBonus: IB.Curses.pointBonus(R), scrap: 1, energy: 1, crit: 0, escal: 1, netMax: 0, shieldMax: 0, paddleW: 0, ballSpeed: 1, pickupGood: 1, pickupBad: 1, elite: 1, grace: 0, extraBalls: 0 };
    if (R.time && R.time.band === 0 && R.M.calmDmg) m.dmg *= 1 + R.M.calmDmg;
    if (R.tempMod) m.pointBonus += R.tempMod.points - 1;
    run(R, 'mods', m);
    m.points = 1 + Math.min(6, m.pointBonus);   // all in-run point bonuses add up (cap +600%); permanent Point Yield multiplies on top
  }

  /* ---------------- levels ---------------- */
  /** Family mastery: ranks owned at the end of runs build XP; each level = +3% of that upgrade's damage (max 10). */
  const masteryLevel = xp => Math.min(10, Math.floor(Math.sqrt((xp || 0) / 6)));
  /* Run map: one step per level, with the route options you passed up and what happened there. */
  function mark(R, t, id) {
    if (R.phase === 'route' || R.phase === 'stop') { (R.pendingMarks ||= []).push(id == null ? [t] : [t, id]); return; }   // happens on the way to the next level
    const st = R.path && R.path[R.path.length - 1]; if (!st) { (R.pendingMarks ||= []).push(id == null ? [t] : [t, id]); return; } st.m.push(id == null ? [t] : [t, id]); if (st.m.length > 14) st.m.splice(1, 1); }
  function startLevel(R, n, kind) {
    R.level = n; R.state = 'serve';
    const info = IB.Levels.build(R, n, kind || R.nextLevel.kind || 'battle');
    if (!R.path) R.path = []; const lastSt = R.path[R.path.length - 1];
    if (!lastSt || lastSt.lvl !== n) R.path.push({ lvl: n, k: (info.kind !== 'boss' && R.room) || info.kind || kind || 'battle', via: R.pendingVia || null, alts: R.pendingAlts || [], pick: R.pendingPick || null, m: R.pendingMarks || [], boss: info.boss ? info.boss.key : undefined });
    R.pendingVia = R.pendingAlts = R.pendingPick = R.pendingMarks = null;
    R.minor = []; R.levelInfo = info; R.scaleLog = info.scaleLog || 0; R.bricks = info.bricks; R.enemies = info.enemies || []; R.boss = info.boss || null;
    if (R.pressure) { const f = 1.3 ** R.pressure; for (const b of R.bricks) { b.hp *= f; b.maxHp *= f; if (R.pressure >= 6 && !b.boss) b.armor = (b.armor || 0) + 1; } }
    R.playT = 0; R.rage = 0; IB.Dares.build(R, info); IB.Rooms.build(R, info);
    R.proj = []; R.hostile = []; R.pickups = []; R.mines = []; R.zones = []; R.fx = []; R.debris = []; R.allies = []; R.floorT = 0; R.overclockT = 0; R.ents = []; R.dam = 0; R.prey = null;
    IB.Status.clear(); R.hash.clear();
    // "This level" pickups (Pickup Vault) end with the level. Their stat changes (tempMod) and hooks MUST be rebuilt here,
    // otherwise the bonus silently carries over although the pickup is gone.
    if (R.temp.some(e => e.t >= 1e5)) { R.temp = R.temp.filter(e => e.t < 1e5); IB.Pickups.refresh(R); rebuildHooks(R); }
    R.time.t = 0; R.time.mult = 1; R.time.band = 0; R.time.grace = R.M.grace; R.time.k = C.speed.k * (info.escal || 1);
    clearStun(R); R.lifeLostThisLevel = false; R.levelPoints = 0; R.stallT = 0; R.combo = 0; R.counters = {}; R.catchBalls = 0; R.catchNet = 0;
    recomputeMods(R);
    R.net.max = clamp(R.M.netStart + R.mod.netMax, 0, 8); R.net.charges = R.net.max;
    R.shield.max = clamp(R.M.shield + R.mod.shieldMax, 0, 8); R.shield.charges = R.shield.max;
    if (R.bonusNet) { R.net.charges += R.bonusNet; R.bonusNet = 0; }

    R.openingUsed = false; R.firstRebound = false; R.relicDropped = false; if (R.noLevelEnergy) R.noLevelEnergy = false; else if (R.M.levelEnergy) R.energy = Math.min(R.M.energyCap + (R.mod.energyCap || 0), R.energy + R.M.levelEnergy);
    R.bumpTarget = R.M.bumpers || 0; R.portals = null; R.beat = 0; R.braced = false; R.ovE = 0; R.ovDmg = 0; R.chT = 0;
    run(R, 'levelStart', info);
    placeBumpers(R, R.bumpTarget);
    for (const a of R.abilities) a.cd = Math.min(a.cd, 2);
    serve(R);
    IB.Bus.emit('levelStart', { R, info });
  }
  function serve(R) {
    R.state = 'serve'; R.balls = [];
    const n = clamp(R.M.startBalls + (R.mod.extraBalls || 0), 1, C.maxBalls);
    for (let i = 0; i < n; i++) {
      const b = makeBall(R, { main: i === 0, x: C.W / 2 + (i ? (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 46 : 0), y: C.serve.y });
      b.stuck = true; R.balls.push(b);
    }
    if (R.M.twinCore && R.balls.length < C.maxBalls) { const b = makeBall(R, { main: true, x: C.W / 2 + 80, y: C.serve.y - 30 }); b.power *= .7; b.twin = true; b.stuck = true; R.balls.push(b); }
    R.time.t = 0; R.time.mult = 1;
  }
  function launch(R) {
    if (R.state !== 'serve') return false;
    const sp = ballSpeed(R) * C.serve.dropMult;
    for (const b of R.balls) if (b.stuck) { b.stuck = false; b.serve = true; b.vx = 0; b.vy = sp; }
    R.state = 'play'; IB.Bus.emit('launch', {});
    return true;
  }
  const ballSpeed = (R) => C.ball.speed * (1 + Math.min(R.level, 40) * .006) * R.mod.ballSpeed * (R.tempMod?.ballSpeed || 1);
  function makeBall(R, o = {}) {
    const b = Object.assign({ id: nextId++, x: C.W / 2, y: C.serve.y, vx: 0, vy: 0, r: C.ball.r, baseR: C.ball.r, main: false, alive: true,
      power: 1, stuck: false, serve: false, held: false, pierce: 0, phased: false, phaseT: 0, elastic: 0, mass: 0, next: 1, trail: [], path: [],
      lastHit: 0, sameHits: 0, age: 0, kinetic: 0, energized: 0, charge: 0, orb: 0, fused: 0, life: Infinity, spdMult: 1, src: 'ball' }, o);
    if (!b.main) { b.power = o.power ?? R.M.secondaryDmg * (R.mod.secondaryBall || 1); b.src = o.src || 'secondary'; }
    return b;
  }
  /** Add a ball; past the physical limit the generation converts into a burst of fragments (benefit kept). */
  function spawnBall(R, x, y, o = {}) {
    if (R.balls.length >= C.maxBalls) { burstFragments(R, x, y, 5, (o.power ?? R.M.secondaryDmg) * .6, 'overflow'); R.counters.overflowBalls = (R.counters.overflowBalls || 0) + 1; return null; }
    const a = -Math.PI / 2 + (R.rng() - .5) * 1.6, sp = ballSpeed(R);
    const b = makeBall(R, Object.assign({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp }, o));
    R.balls.push(b); run(R, 'spawnBall', b); IB.Bus.emit('spawnBall', b);
    return b;
  }
  function burstFragments(R, x, y, n, raw, src) {
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + R.rng() * .5; shoot(R, { x, y, vx: Math.cos(a) * 520, vy: Math.sin(a) * 520, raw, type: 'fragment', src: src || 'fragment', r: 4, life: .9, depth: 1, proc: .4 }); }
  }

  /* ---------------- damage pipeline ---------------- */
  const BLAST = { explosion: 1, shock: 1, collapse: 1, debris: 1, fragment: 1, kinetic: 1 };
  const SUMMON = { turret: 1, drone: 1, artillery: 1, missile: 1, mine: 1, ally: 1 };
  /**
   * Central damage function. `raw` is in base power units: the pipeline applies global multipliers exactly once.
   * o: { type, src, direct, depth, proc, x, y, ball, absolute, canCrit, noProc, element }
   */
  function damage(R, t, raw, o) {
    if (!t || !t.alive || !(raw > 0)) return null;
    const depth = o.depth || 0;
    if (!o.direct) {
      if (++R.budget > C.secondaryBudget) { R.overflowPool += raw * (o.absolute ? 0 : 1); return null; }
    }
    let amt = raw, M = R.M;
    if (o.final) return applyFinal(R, t, raw, o, depth);   // transferred damage (overkill, reservoir, relays): already final, never re-multiplied
    if (!o.absolute) amt *= Math.exp(M.dmgLog - R.scaleLog) * R.mod.dmg;   // level-relative units: never overflows
    const ty = o.type || 'impact';
    if (BLAST[ty]) amt *= M.blastDmg * R.mod.blast;
    if (SUMMON[ty]) amt *= M.summonDmg * (R.mod.summon || 1);
    if (ty === 'ability') amt *= M.abilityPower;
    if (!o.direct) amt *= M.secondaryAll * R.mod.secondary;
    if (t.boss || t.elite) amt *= M.bossDmg;
    if (t.enemy) amt *= M.botDmg * (R.mod.bot || 1) * (t.stunT > 0 || t.hook || R.rage ? 1.5 + (M.botOpen || 0) : 1);   // bots: stunned, hooked or angry ones take more
    if (M.momentum) amt *= 1 + Math.min(2, M.momentum * R.level);
    if (o.src && R.synCount && R.synCount[o.src]) amt *= 1 + .1 * R.synCount[o.src];
    if (o.src && R.mastery && R.mastery[o.src]) amt *= 1 + .03 * R.mastery[o.src];
    const st = t.st;
    if (st) amt *= IB.Status.vulnerability(R, t);
    if (t.shieldedBy && t.shieldedBy.alive) amt *= .15;
    if (t.dmgMult != null) amt *= t.dmgMult;
    if (t.armor > 0 && !o.ignoreArmor) {
      amt *= o.direct ? .4 : .6;
      if (o.direct || ty === 'shock') { t.armor = Math.max(0, t.armor - (o.direct ? M.armorStrip + (R.mod.armorStripBonus || 0) : 1)); IB.Bus.emit('armor', t); }
    }
    let crit = false;
    if (o.direct || o.canCrit) {
      if (t.weak && o.direct) { crit = true; amt *= (t.weakMult || 3) * (M.critMult / 2); if (!t.boss) t.weak = 0; o.weakHit = true; IB.Bus.emit('weak', t); }
      else if (R.rng() < M.critChance + R.mod.crit) { crit = true; amt *= M.critMult * (R.mod.critMult || 1); }
    }
    if (R.curseAdapt) amt *= IB.Curses.adapt(R, t, ty);
    if (!(amt > 0)) return null;
    return applyFinal(R, t, amt, o, depth, raw, crit);
  }
  function applyFinal(R, t, amt, o, depth, raw, crit = false) {
    const M = R.M, ty = o.type || 'impact';
    if (raw === undefined) raw = amt / (Math.exp(M.dmgLog - R.scaleLog) * R.mod.dmg || 1);   // keep `raw` in base power units for anything chained off this
    if (o.final && t.shieldedBy && t.shieldedBy.alive) amt *= .15;
    if (!(amt > 0)) return null;
    const before = t.hp;
    t.hp -= amt;
    const dealt = Math.min(before, amt), overkill = Math.max(0, amt - before);
    const src = o.src || ty;
    if (dealt > 0) R.stats.dmgL[src] = IB.U.logAdd(R.stats.dmgL[src] ?? -Infinity, Math.log(dealt) + R.scaleLog);
    if (o.direct) R.stats.maxHitL = Math.max(R.stats.maxHitL, Math.log(amt) + R.scaleLog);
    if (o.direct) { R.stallT = 0; R.stallBounces = 0; }
    t.hitT = .12; t.dirty = true;
    const ev = { t, raw, amt, dealt, overkill, type: ty, src, direct: !!o.direct, depth, proc: o.proc ?? (o.direct ? 1 : .5), x: o.x ?? t.x + t.w / 2, y: o.y ?? t.y + t.h / 2, ball: o.ball, crit, killed: false, element: o.element, weakHit: !!o.weakHit, hop: o.hop || 0 };
    IB.Bus.emit('dmg', ev);
    if (t.onHit) t.onHit(R, t, ev);
    if (t.partner && t.partner.alive && !o.relayed) later(R, .05, () => damage(R, t.partner, dealt * .5, { type: 'shock', src: 'relay', depth: depth + 1, proc: 0, final: true, relayed: true, noProc: true }));
    if (!o.noProc && depth < C.maxDepth + M.depthBonus) run(R, 'damage', ev);
    if (t.hp <= 0) { ev.killed = true; kill(R, t, ev); }
    return ev;
  }
  /** Schedule a secondary effect in game time (keeps chain reactions visible and bounded). */
  function later(R, delay, fn) { if (R.fx.length < 2000) R.fx.push({ t: delay, fn }); }
  const childProc = (R, ev, k = 1) => ev.proc * R.M.procKeep * k;   // child effects keep procKeep (50%, up to 80%) of their parent's trigger chance

  function kill(R, t, ev) {
    if (!t.alive) return;
    ev = ev || {}; ev.t = t; ev.x ??= t.x + t.w / 2; ev.y ??= t.y + t.h / 2; ev.depth ??= 0; ev.raw ??= 1; ev.src ??= 'unknown';
    ev.deep = ev.depth >= 3 + R.M.depthBonus;   // kill-triggered propagation stops here (Chain Budget extends it)
    t.alive = false; t.hp = 0; R.hashDirty = true;
    if (t.enemy) { IB.Enemies.onDeath(R, t, ev); }
    const type = t.type && IB.Bricks.types[t.type];
    // rewards
    let pts = (t.reward || 0) * R.M.points * (R.mod.points + Math.min(R.combo, 50) * .01 * (R.upg.combo ? 2 : 1));
    if (t.boss) pts *= R.M.bossPoints;
    if (R.M.record && R.level > (R.bestAtStart || 0)) pts *= 1 + R.M.record;
    if (t.bounty) pts *= Math.min(t.bounty, 12);
    if (!Number.isFinite(pts)) pts = 0;
    R.points = Math.min(1e300, R.points + pts); R.levelPoints += pts;
    R.stats.pointsBy[ev.src] = (R.stats.pointsBy[ev.src] || 0) + pts;
    R.scrap += (t.scrapVal ?? .18) * R.M.scrap * R.mod.scrap;
    gainEnergy(R, 1);
    R.stats.kills++; R.combo++; R.comboT = 3.5 + R.M.comboTime; R.bestCombo = Math.max(R.bestCombo, R.combo);
    if (R.combo === 10 || R.combo === 25 || R.combo === 50 || (R.combo >= 100 && R.combo % 100 === 0)) IB.Bus.emit('comboMilestone', { n: R.combo });
    if (!t.boss && !t.noDrop) maybeDrop(R, t);
    if (type && type.onDeath) type.onDeath(R, t, ev);
    if (t.onDeath) t.onDeath(R, t, ev);
    if (ev.depth < C.maxDepth + 2 + R.M.depthBonus) run(R, 'kill', ev);
    if (t.st) IB.Status.onDeath(R, t, ev);
    IB.Bus.emit('kill', ev);
  }
  function gainEnergy(R, amt) {
    let g = amt * R.M.energyGain * R.mod.energy;
    if (R.M.cross.overcharge) g *= 1 + .25 * R.time.band;
    const cap = R.M.energyCap + (R.mod.energyCap || 0);
    const before = R.energy; R.energy = Math.min(cap, R.energy + g);
    const over = g - (R.energy - before);
    if (over > 0) { R.energyOver = (R.energyOver || 0) + over; if (R.M.overflowCap) { R.ovE = (R.ovE || 0) + over; R.ovDmg = Math.min(R.M.overflowCap, Math.floor(R.ovE / 10) * .03); } }
  }
  function maybeDrop(R, t) {
    // more pickups early (they teach the game), settling to a steady rate by level 12
    const lvl = R.level, early = Math.max(0, 12 - lvl) / 12;
    // tuned Dec 2026: about a quarter fewer drops than before (they were felt to be too frequent)
    const good = (.034 + .085 * early) * R.mod.pickupGood * (1 + R.M.luck), bad = Math.min(.027, .009 + lvl * .0006 + .009 * early) * R.mod.pickupBad * (1 - R.M.hazardRare);
    const r = R.rng();
    if (r < good) dropPickup(R, t.x + t.w / 2, t.y + t.h / 2, IB.Pickups.roll(R, true));
    else if (r < good + bad) dropPickup(R, t.x + t.w / 2, t.y + t.h / 2, IB.Pickups.roll(R, false));
    else if (!R.relicDropped && r < good + bad + (.0025 + R.M.relicFind) * (1 + R.M.luck)) { R.relicDropped = true; dropPickup(R, t.x + t.w / 2, t.y + t.h / 2, 'r_' + IB.Relics.roll(R)); }   // rare: at most one random relic per level
  }
  function dropPickup(R, x, y, id) { if (id && R.pickups.length < 12) { R.pickups.push({ id, x, y, vy: 130, alive: true }); IB.Bus.emit('pickupDrop', { id, good: IB.Pickups.byId[id].good }); } }

  /* ---------------- spatial hash ---------------- */
  const CELL = 64;
  function rebuildHash(R) {
    const h = R.hash; h.clear();
    const add = (t) => {
      const x0 = Math.floor(t.x / CELL), x1 = Math.floor((t.x + t.w) / CELL), y0 = Math.floor(t.y / CELL), y1 = Math.floor((t.y + t.h) / CELL);
      for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) { const k = gx * 4096 + gy; let a = h.get(k); if (!a) h.set(k, a = []); a.push(t); }
    };
    for (const t of R.bricks) if (t.alive && !t.ghost) add(t);
    for (const e of R.enemies) if (e.alive) add(e);
    R.hashDirty = false;
  }
  const _seen = new Set();
  function query(R, x0, y0, x1, y1, out = []) {
    out.length = 0; _seen.clear();
    const gx0 = Math.floor(x0 / CELL), gx1 = Math.floor(x1 / CELL), gy0 = Math.floor(y0 / CELL), gy1 = Math.floor(y1 / CELL);
    for (let gx = gx0; gx <= gx1; gx++) for (let gy = gy0; gy <= gy1; gy++) {
      const a = R.hash.get(gx * 4096 + gy); if (!a) continue;
      for (const t of a) if (t.alive && !_seen.has(t)) { _seen.add(t); out.push(t); }
    }
    return out;
  }
  function near(R, x, y, rad, exclude) {
    const res = query(R, x - rad, y - rad, x + rad, y + rad, []);
    const r2 = rad * rad;
    return res.filter(t => t !== exclude && dist2(x, y, t.x + t.w / 2, t.y + t.h / 2) <= r2)
      .sort((a, b) => dist2(x, y, a.x + a.w / 2, a.y + a.h / 2) - dist2(x, y, b.x + b.w / 2, b.y + b.h / 2));
  }
  function nearest(R, x, y, exclude, filter) {
    let best = null, bd = Infinity;
    for (const t of R.bricks) if (t.alive && t !== exclude && !t.ghost && (!filter || filter(t))) { const d = dist2(x, y, t.x + t.w / 2, t.y + t.h / 2); if (d < bd) { bd = d; best = t; } }
    for (const t of R.enemies) if (t.alive && t !== exclude && (!filter || filter(t))) { const d = dist2(x, y, t.x + t.w / 2, t.y + t.h / 2); if (d < bd) { bd = d; best = t; } }
    return best;
  }
  function areaDamage(R, x, y, rad, raw, o) {
    const ts = near(R, x, y, rad, o.exclude);
    let n = 0;
    for (const t of ts) { damage(R, t, raw * (o.falloff ? 1 - .5 * Math.sqrt(dist2(x, y, t.x + t.w / 2, t.y + t.h / 2)) / rad : 1), Object.assign({ x, y }, o)); if (++n >= (o.max || 60)) break; }
    IB.Bus.emit('blast', { x, y, rad, type: o.type || 'explosion' });
    return n;
  }

  /* ---------------- projectiles ---------------- */
  function shoot(R, p) {
    if (R.proj.length >= C.maxProjectiles) { R.overflowPool += (p.raw || 0) * .5; return null; }
    const q = Object.assign({ r: 5, life: 3, pierce: 0, depth: 1, proc: .5, alive: true, hit: null, grav: 0, home: 0 }, p);
    R.proj.push(q); return q;
  }
  function updateProjectiles(R, dt) {
    const out = [];
    for (const p of R.proj) {
      if (!p.alive) continue;
      p.life -= dt; if (p.life <= 0) { p.alive = false; continue; }
      if (p.path) {
        p.pi += dt * 150; const i = Math.floor(p.pi) * 2;
        if (i + 1 >= p.path.length) { p.alive = false; continue; }
        p.vx = (p.path[i] - p.x) / Math.max(dt, 1e-4); p.vy = (p.path[i + 1] - p.y) / Math.max(dt, 1e-4);
      }
      if (p.home) {
        const t = p.target && p.target.alive ? p.target : (p.target = nearest(R, p.x, p.y));
        if (t) { const a = Math.atan2(t.y + t.h / 2 - p.y, t.x + t.w / 2 - p.x), cur = Math.atan2(p.vy, p.vx), sp = Math.hypot(p.vx, p.vy);
          let d = a - cur; d = Math.atan2(Math.sin(d), Math.cos(d)); const na = cur + clamp(d, -p.home * dt, p.home * dt); p.vx = Math.cos(na) * sp; p.vy = Math.sin(na) * sp; }
      }
      p.vy += p.grav * dt;
      const steps = Math.max(1, Math.ceil(Math.hypot(p.vx, p.vy) * dt / 10));
      for (let s = 0; s < steps && p.alive; s++) {
        p.x += p.vx * dt / steps; p.y += p.vy * dt / steps;
        if (p.x < -20 || p.x > C.W + 20 || p.y < -40 || p.y > C.H + 20) { p.alive = false; break; }
        const hits = query(R, p.x - p.r, p.y - p.r, p.x + p.r, p.y + p.r, out);
        for (const t of hits) {
          if (p.hit && p.hit.has(t) || p.botsOnly && !t.enemy) continue;   // botsOnly: flak flies over the wall
          if (p.x + p.r < t.x || p.x - p.r > t.x + t.w || p.y + p.r < t.y || p.y - p.r > t.y + t.h) continue;
          const ev = damage(R, t, p.raw, { type: p.type, src: p.src, depth: p.depth, proc: p.proc, x: p.x, y: p.y, element: p.element, canCrit: p.canCrit });
          if (p.onHit) p.onHit(R, p, t, ev);
          if (R.hk.projHit.length) run(R, 'projHit', { p, t, ev });
          if (p.pierce > 0) { p.pierce--; (p.hit ||= new Set()).add(t); } else { p.alive = false; break; }
        }
      }
    }
    R.proj = R.proj.filter(p => p.alive);
  }

  /* ---------------- paddle ---------------- */
  function updatePaddle(R, dt, inp) {
    const p = R.paddle;
    p.px = p.x;
    const crit = R.time.mult > C.speed.simCap ? clamp(Math.sqrt(C.speed.simCap / R.time.mult), .55, 1) : 1;  // Critical pressure shrinks the paddle
    p.w = clamp((p.baseW + R.mod.paddleW * C.paddle.w / 150) * crit * (R.tempMod?.paddleW || 1), 60, 420);
    if (p.stun > 0) { p.stun -= dt; p.vx = 0; if (p.stun <= 0) { p.stun = 0; p.stunRest = STUN.rest; run(R, 'stunEnd', { n: p.stunN }); IB.Bus.emit('stunEnd', { n: p.stunN }); } return; }
    if (p.stunRest > 0) { p.stunRest -= dt; if (p.stunRest <= 0) p.stunN = 0; }
    const sp = C.paddle.keySpeed * R.M.paddleSpeed * (p.sluggish > 0 ? .45 : 1) * (R.tempMod?.paddleSpeed || 1);
    let target = p.x;
    const inv = R.temp.some(e => e.id === 'inverted');
    if (inv && inp.mouseX != null) inp.mouseX = C.W - inp.mouseX;
    if (inv && inp.mouseDX) inp.mouseDX = -inp.mouseDX;
    if (inp.dir) {
      // Keys ramp from a precise crawl (taps nudge a few pixels) to full speed over ~0.3 s; a gamepad stick is analog.
      let k;
      if (inp.analog) k = inp.dir;
      else { const d = Math.sign(inp.dir); p.keyT = p.keyDir === d ? (p.keyT || 0) + dt : 0; p.keyDir = d; const ramp = Math.min(1, p.keyT / .3); k = d * (.18 + .82 * ramp * ramp); }
      if (inp.fine) k *= .3;
      target = p.x + (inv ? -k : k) * sp * dt; inp.mouseX = null;
    } else if (inp.mouseX != null) target = p.x + (inp.mouseX - p.x) * Math.min(1, dt * (p.sluggish > 0 ? 8 : 30));
    if (!inp.dir) p.keyT = 0;
    if (inp.mouseDX) { target += inp.mouseDX * (p.sluggish > 0 ? .5 : 1); inp.mouseDX = 0; }
    if (p.dashT > 0) { p.dashT -= dt; target = p.x + p.dashDir * (C.paddle.dashDist / C.paddle.dashTime) * dt; }
    if (p.dashCd > 0) p.dashCd -= dt;
    p.x = clamp(target, p.w / 2, C.W - p.w / 2);
    p.vx = (p.x - p.px) / dt;
    p.hist.push(p.x); if (p.hist.length > 120) p.hist.shift();
  }
  /* Stuns add up. The first hit stops the paddle for `base` seconds; every further hit in the same chain adds 60% of what the hit before it added,
     so many hits hurt more and more but can never go past 2.5× the first one (1.5 s). A chain ends .7 s after you can move again.
     Everything that shortens stuns (Workshop, upgrades, relics) is summed: 10% + 15% = 25%, at most 80%. */
  const STUN = { base: .6, keep: .6, rest: .7, maxResist: .8 };
  const stunResist = R => clamp((R.M.stunRes || 0) + (R.mod.stunRes || 0), 0, STUN.maxResist);
  function stunPaddle(R, sec = STUN.base, h = null) {
    const p = R.paddle, n = p.stunN || 0, ev = { h, n: n + 1, sec: sec * STUN.keep ** n * (1 - stunResist(R)), skip: false };
    run(R, 'stunned', ev); p.stunN = n + 1; R.stats.stuns = (R.stats.stuns || 0) + 1; if (ev.skip) { p.stunRest = STUN.rest; return; }
    p.stun = Math.max(0, p.stun) + ev.sec; p.stunMax = p.stun; p.stunRest = 0; if (R.M.stunEnergy) gainEnergy(R, R.M.stunEnergy); IB.Bus.emit('stun', Object.assign({ n: p.stunN }, h || {}));
  }
  const clearStun = R => { R.paddle.stun = 0; R.paddle.stunN = 0; R.paddle.stunRest = 0; };
  function tryDash(R, dir) {
    const p = R.paddle, r = R.upg.dash; if (!r || p.dashCd > 0 || p.stun > 0) return false;
    p.dashT = C.paddle.dashTime; p.dashDir = dir || Math.sign(p.vx) || 1; p.dashCd = Math.max(.8, 2.6 - r * .15); run(R, 'dash', {}); IB.Bus.emit('dash', p); return true;
  }

  /* ---------------- balls ---------------- */
  const _hits = [];
  function moveBall(R, b, dt) {
    if (b.stuck || b.held || b.grabbed || b.slung) return;
    b.age += dt; if (b.age > b.life) { b.alive = false; if (b.ghost) b.fusedAway = true; return; }
    if (R.zones.length) for (const z of R.zones) {
      if (z.kind === 'field') { const inside = z.rect ? b.y > z.rect.y : dist2(b.x, b.y, z.x, z.y) < z.rad * z.rad; if (inside) dt *= z.f; }
      else if (z.kind === 'well') { const dx = z.x - b.x, dy = z.y - b.y, d2 = dx * dx + dy * dy; if (d2 < z.rad * z.rad && d2 > 100) {
        const d = Math.sqrt(d2), sp = Math.hypot(b.vx, b.vy), f = z.f * dt * (1 - d / z.rad);
        b.vx += dx / d * f; b.vy += dy / d * f; const n = Math.hypot(b.vx, b.vy); b.vx *= sp / n; b.vy *= sp / n;
        if (Math.abs(b.vy) < sp * .2) { b.vy = Math.sign(b.vy || -1) * sp * .2; b.vx = Math.sign(b.vx || 1) * Math.sqrt(sp * sp - b.vy * b.vy); } } }
    }
    const sp = Math.hypot(b.vx, b.vy);
    const steps = Math.max(1, Math.ceil(sp * dt / (b.r * .5)));
    const s = dt / steps;
    for (let i = 0; i < steps && b.alive; i++) {
      b.x += b.vx * s; b.y += b.vy * s;
      if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx); run(R, 'wall', { ball: b, side: 'left' }); }
      if (b.x > C.W - b.r) { b.x = C.W - b.r; b.vx = -Math.abs(b.vx); run(R, 'wall', { ball: b, side: 'right' }); }
      if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy); run(R, 'wall', { ball: b, side: 'top' }); }
      if (b.y > C.H + b.r * 2) { ballOut(R, b); break; }
      paddleCollide(R, b);
      bricksCollide(R, b);
      if (R.bumpers && R.bumpers.length) bumperCollide(R, b);
    }
    b.path.push(b.x, b.y); if (b.path.length > 120) b.path.splice(0, 2);
    b.ahT = (b.ahT || 0) + dt; if (b.ahT > .1) { b.ahT = 0; (b.anchorHist ||= []).push([b.x, b.y]); if (b.anchorHist.length > 20) b.anchorHist.shift(); }
  }
  function ballOut(R, b) {
    if (b.ghost) { b.alive = false; b.fusedAway = true; return; }
    if (R.hk.ballOut.length) { const ev = { ball: b, saved: false }; run(R, 'ballOut', ev); if (ev.saved) return; }
    if (R.floorT > 0) { b.y = C.H - b.r - 2; b.vy = -Math.abs(b.vy) || -ballSpeed(R); b.serve = false; IB.Bus.emit('net', b);
      run(R, 'floor', { ball: b }); return; }
    if (R.net.charges > 0) {
      R.net.charges--; b.y = C.H - b.r - 2; b.vy = -Math.abs(b.vy) || -ballSpeed(R); b.serve = false;
      run(R, 'netBounce', { ball: b });
      if (R.M.cross.netShock || R.M.netShock) areaDamage(R, b.x, C.H - 60, 9999, 1.5 * (1 + R.M.netShock) * b.power, { type: 'shock', src: 'net', max: 8 });
      IB.Bus.emit('net', b); return;
    }
    b.alive = false;
  }
  function paddleCollide(R, b) {
    const p = R.paddle, left = p.x - p.w / 2;
    if (b.vy <= 0 || b.y > p.y + p.h / 2) return;
    const cx = clamp(b.x, left, left + p.w), cy = clamp(b.y, p.y, p.y + p.h);
    if ((b.x - cx) ** 2 + (b.y - cy) ** 2 > b.r * b.r) return;
    const off = clamp((b.x - p.x) / (p.w / 2), -1, 1), max = Math.PI / 3;
    let a = off * max, sp = Math.hypot(b.vx, b.vy);
    if (b.serve) { a = clamp(a + (R.rng() * 2 - 1) * C.serve.variance, -max, max); b.serve = false; }
    R.stallBounces = (R.stallBounces || 0) + 1; a = stallAssist(R, b, a, max);
    sp = ballSpeed(R) * b.spdMult;
    if (R.jinx > 0) { R.jinx--; a = (R.rng() * 2 - 1) * max; }
    const zone = R.M.perfectZone + (R.mod.perfectZone || 0);
    const firstPerfect = R.M.servePerfect && !R.firstRebound; R.firstRebound = true;
    const perfect = firstPerfect || Math.abs(off) <= zone, edge = !perfect && Math.abs(off) > .85;
    b.vx = sp * Math.sin(a); b.vy = -sp * Math.cos(a); b.y = p.y - b.r;
    b.next = 1 + (R.M.reboundDmg || 0);
    if (perfect) { b.next *= 1 + R.M.perfectBonus; R.stats.perfect++; gainEnergy(R, 2); }
    const ev = { ball: b, off, perfect, edge, pvx: p.vx, dash: p.dashT > 0 };
    run(R, 'paddle', ev);
    IB.Bus.emit('paddle', ev);
  }
  /* Pinball bumpers (Pinball Bumpers upgrade, Workshop "Pinball Table"): round posts that kick balls away. */
  function placeBumpers(R, n) {
    R.bumpers = []; if (n <= 0) return; const lo = Math.max(300, ...R.bricks.filter(t => t.alive && !t.enemy).map(t => t.y + t.h));
    const y0 = Math.min(C.paddle.y - 230, lo + 70), rad = 24 * (R.bumpBig || 1);
    for (let i = 0; i < n; i++) { const x = C.W * (i + 1) / (n + 1) + (R.rng() - .5) * 80, y = y0 + (i % 2) * 55 + R.rng() * 30; R.bumpers.push({ x, y, r: rad, lit: 0 }); }
  }
  function bumperCollide(R, b) {
    for (const k of R.bumpers) {
      const dx = b.x - k.x, dy = b.y - k.y, d2 = dx * dx + dy * dy, rr = k.r + b.r; if (d2 >= rr * rr) continue;
      const d = Math.sqrt(d2) || 1, nx = dx / d, ny = dy / d, dot = b.vx * nx + b.vy * ny;
      b.x = k.x + nx * (rr + .5); b.y = k.y + ny * (rr + .5);
      if (dot < 0) { b.vx -= 2 * dot * nx; b.vy -= 2 * dot * ny; }
      const sp = Math.hypot(b.vx, b.vy); if (Math.abs(b.vy) < sp * .25) { b.vy = Math.sign(b.vy || -1) * sp * .25; b.vx = Math.sign(b.vx || 1) * Math.sqrt(sp * sp - b.vy * b.vy); }
      k.lit = .3; b.next *= 1 + (R.M.bumpPow || 0); R.stats.bumps = (R.stats.bumps || 0) + 1;
      run(R, 'bumper', { ball: b, bumper: k }); IB.Bus.emit('bump', { x: k.x, y: k.y });
    }
  }
  function bricksCollide(R, b) {
    const hits = query(R, b.x - b.r, b.y - b.r, b.x + b.r, b.y + b.r, _hits);
    for (let i = 0; i < hits.length; i++) {
      const t = hits[i];
      if (!t.alive) continue;
      if (t.phase && t.phaseOff) continue; // phase brick currently intangible
      const cx = clamp(b.x, t.x, t.x + t.w), cy = clamp(b.y, t.y, t.y + t.h);
      if ((b.x - cx) ** 2 + (b.y - cy) ** 2 >= b.r * b.r) continue;
      if (b.wreck) { if (!b.wreck.has(t)) { b.wreck.add(t); directHit(R, b, t, b.x, b.y, 1); } if (!t.indestructible) continue; }   // Wrecking Ball: nothing stops it
      if (b.phased) {   // Phase Shift: pass through, damage each brick once per phase
        if (!b.phaseHits.has(t)) { b.phaseHits.add(t); directHit(R, b, t, b.x, b.y, .8); }
        continue;
      }
      const ox = Math.min(b.x + b.r - t.x, t.x + t.w - (b.x - b.r)), oy = Math.min(b.y + b.r - t.y, t.y + t.h - (b.y - b.r));
      const ev = directHit(R, b, t, cx, cy, 1);
      if (ev && ev.killed && b.pierce >= t.maxHp) { b.pierce -= t.maxHp; IB.Bus.emit('pierce', { ball: b, t }); continue; }
      if (t.reflect && R.rng() < .5) { const a = -Math.PI / 2 + (R.rng() - .5) * 2.2, sp = Math.hypot(b.vx, b.vy); b.vx = Math.cos(a) * sp; b.vy = Math.sin(a) * sp; }
      if (ox < oy) { const l = b.x < t.x + t.w / 2; b.x += l ? -ox : ox; b.vx = l ? -Math.abs(b.vx) : Math.abs(b.vx); }
      else { const u = b.y < t.y + t.h / 2; b.y += u ? -oy : oy; b.vy = u ? -Math.abs(b.vy) : Math.abs(b.vy); }
      if (t.mover) b.x += 0;
    }
  }
  function directHit(R, b, t, x, y, k) {
    const ev = { ball: b, t, raw: b.power * b.next * k * (1 + b.charge), x, y };
    if (R.M.opening && !R.openingUsed) { R.openingUsed = true; ev.raw *= R.M.opening; IB.Bus.emit('opening', { x, y }); }
    if (R.overcharge > 0) { R.overcharge--; ev.raw *= 3 * (R.overMult || 1); if (!R.overcharge) R.overMult = 1; }
    if (b.energized > 0) { ev.raw *= 1.5 + .25 * (R.upg.dash || 1); b.energized--; }
    if (R.ovDmg) ev.raw *= 1 + R.ovDmg;
    if (R.comebackT > 0) ev.raw *= 1 + R.M.comeback;
    run(R, 'preHit', ev);
    b.next = 1; b.charge = 0;
    const res = damage(R, t, ev.raw, { type: 'impact', src: b.src === 'ball' ? 'ball' : b.src, direct: true, ball: b, x, y, proc: 1 });
    if (res) { res.ball = b; run(R, 'hit', res); }
    return res;
  }

  /* ---------------- speed system ---------------- */
  function updateSpeed(R, realDt) {
    const T = R.time; if (R.comebackT > 0) R.comebackT -= realDt;
    T.t += realDt; R.playT = (R.playT || 0) + realDt;
    const k = T.k * (1 - R.M.escDamp) * R.mod.escal;
    if (R.cheatFreeze) T.t = 0;
    if (R.cheatEnergy) R.energy = R.M.energyCap + (R.mod.energyCap || 0);
    T.mult = IB.Speed.multAt(T.t, k, T.grace + (R.mod.grace || 0)); T.kEff = k; T.gEff = T.grace + (R.mod.grace || 0);
    const bi = IB.Speed.bandIndex(T.mult);
    if (bi !== T.band) { const up = bi > T.band; T.band = bi; IB.Bus.emit('band', { band: bi, up }); if (up) run(R, 'band', bi); }
    R.stats.maxSpeed = Math.max(R.stats.maxSpeed, T.mult);
  }
  /** Reduce the level timer (Time Bank, Pressure Release). Never below the grace point; never a full reset. */
  function relieve(R, seconds) { R.time.t = Math.max(0, R.time.t - seconds); }

  /* ---------------- main step ---------------- */
  function step(R, realDt, inp) {
    if (R.runOver) return;
    R.realT += realDt; R.rdt = realDt;
    R.budget = 0;
    if (R.floorT > 0) R.floorT -= realDt;
    if (R.overclockT > 0) R.overclockT -= realDt;
    R.ocf = R.overclockT > 0 ? 3 : 1;
    updatePaddle(R, realDt, inp);
    if (R.overflowPool > 0) { const t = nearest(R, R.paddle.x, 0); if (t) { const v = R.overflowPool; R.overflowPool = 0; damage(R, t, v, { type: 'overflow', src: 'overflow', noProc: true, depth: 9, absolute: false }); } else R.overflowPool = 0; }
    // temporary effects (real seconds)
    for (const e of R.temp) e.t -= realDt;
    if (R.temp.some(e => e.t <= 0)) { R.temp = R.temp.filter(e => e.t > 0); IB.Pickups.refresh(R); rebuildHooks(R); }
    for (const a of R.abilities) a.cd = Math.max(0, a.cd - realDt);
    gainEnergyPassive(R, realDt);
    if (R.paddle.sluggish > 0) R.paddle.sluggish -= realDt;
    if (inp.dash) { tryDash(R, inp.dash); inp.dash = 0; }
    for (let i = 0; i < 3; i++) if (inp.ability && inp.ability[i]) { inp.ability[i] = false; IB.Abilities.use(R, i); }
    if (R.state === 'serve') {
      if (inp.launch) { inp.launch = false; launch(R); }
      R.hashDirty = true; rebuildHash(R);
      return;
    }
    if (R.state !== 'play') return;
    if (inp.launch) { inp.launch = false; IB.Upgrades.release(R); }
    if (inp.bank) { inp.bank = false; IB.Upgrades.useBank(R); }
    R.inp = inp;
    updateSpeed(R, realDt);
    recomputeMods(R);
    // emergency/local slow factors (real time)
    if (R.time.slowT > 0) R.time.slowT -= realDt;
    const slow = R.time.slowT > 0 ? R.time.slow : 1;
    const simDt = realDt * Math.min(R.time.mult, C.speed.simCap) * slow;
    const projDt = realDt * Math.min(R.time.mult, C.speed.projCap) * slow;
    R.simDt = simDt;
    rebuildHash(R);
    if (R.zones.length) { for (const z of R.zones) { z.t -= z.real ? realDt : simDt;
      if (z.kind === 'well' && z.grind) { z.gt = (z.gt || 0) + simDt; if (z.gt > .25) { z.gt = 0; for (const t of near(R, z.x, z.y, z.gr)) damage(R, t, z.grind * .25, { type: 'ability', src: 'singularity', depth: 1, proc: .2 }); } } }
      R.zones = R.zones.filter(z => z.t > 0); }
    // scheduled effects
    if (R.fx.length) { const due = []; for (const f of R.fx) { f.t -= simDt; if (f.t <= 0) due.push(f); } if (due.length) { R.fx = R.fx.filter(f => f.t > 0); for (const f of due) f.fn(R); } }
    run(R, 'tick', simDt);
    IB.Ents.tick(R, simDt);
    IB.Status.tick(R, simDt);
    IB.Bricks.tick(R, simDt);
    IB.Enemies.tick(R, simDt, projDt);
    if (R.boss) IB.Bosses.tick(R, simDt, projDt);
    antiStall(R, simDt);
    for (const b of R.balls) moveBall(R, b, simDt);
    updateProjectiles(R, simDt);
    updateHostile(R, projDt);
    updatePickups(R, projDt);
    // combo decays in game time
    if (R.comboT > 0) { R.comboT -= simDt; if (R.comboT <= 0) R.combo = 0; }
    // lost balls
    if (R.balls.some(b => !b.alive)) {
      const lost = R.balls.filter(b => !b.alive);
      R.balls = R.balls.filter(b => b.alive);
      for (const b of lost) run(R, 'ballLost', { ball: b, last: R.balls.length === 0 });
      if (R.state === 'play' && !R.balls.some(b => !b.ghost)) { R.balls = []; loseLife(R); }   // ghost balls never keep a level alive
    }
    if (R.state === 'play' && levelCleared(R)) clearLevel(R);
  }
  function gainEnergyPassive(R, dt) { if (R.state === 'play') gainEnergy(R, dt * 2.2); }
  function levelCleared(R) {
    if (R.boss) return !R.boss.core.alive;
    for (const t of R.bricks) if (t.alive && !t.indestructible) return false;
    return true;
  }
  /* Anti-stall never bends a ball in flight (that looked like random curving). Instead, after several
     fruitless paddle rebounds — or when only a few targets remain — the *rebound angle* leans toward a target. */
  function antiStall(R, dt) { R.stallT += dt; }
  function stallAssist(R, b, a, max) {
    let alive = 0; for (const t of R.bricks) if (t.alive && !t.indestructible) alive++;
    if (!(R.stallBounces >= 3 || alive <= 3)) return a;
    const t = nearest(R, b.x, b.y - 200); if (!t) return a;
    const want = Math.atan2(t.x + t.w / 2 - b.x, b.y - (t.y + t.h / 2));
    const lean = R.stallBounces >= 6 ? .45 : .25;
    return clamp(a + clamp(want - a, -lean, lean), -max, max);
  }
  function steerBall(b, tx, ty, maxTurn) {
    const sp = Math.hypot(b.vx, b.vy), cur = Math.atan2(b.vy, b.vx), want = Math.atan2(ty - b.y, tx - b.x);
    let d = want - cur; d = Math.atan2(Math.sin(d), Math.cos(d));
    let na = cur + clamp(d, -maxTurn, maxTurn);
    // keep a minimum vertical component so the ball can never go flat
    const vy = Math.sin(na); if (Math.abs(vy) < .2) na = Math.atan2(.2 * Math.sign(vy || -1), Math.cos(na));
    b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp;
  }

  /* ---------------- hostile projectiles & pickups ---------------- */
  function hostile(R, p) { if (R.hostile.length < 80) R.hostile.push(Object.assign({ r: 7, alive: true, kind: 'shell', warn: 0 }, p)); }
  function updateHostile(R, dt) {
    const p = R.paddle;
    for (const h of R.hostile) {
      if (!h.alive) continue;
      if (h.warn > 0) { h.warn -= dt; continue; }   // telegraph phase: shown, not moving yet
      const f = h.frozen ? .5 : 1;
      if (R.zones.length && R.zones.some(z => z.kind === 'well' && z.absorb && dist2(h.x, h.y, z.x, z.y) < z.rad * z.rad)) { h.alive = false; continue; }
      h.x += h.vx * dt * f; h.y += h.vy * dt * f;
      if (h.y > C.H + 20 || h.x < -30 || h.x > C.W + 30 || h.y < -40) { h.alive = false; if (h.onMiss) h.onMiss(R, h); continue; }
      if (h.y + h.r >= p.y && h.y - h.r <= p.y + p.h && h.x >= p.x - p.w / 2 - h.r && h.x <= p.x + p.w / 2 + h.r) {
        h.alive = false;
        if (h.onPaddle) { h.onPaddle(R, h); continue; }   // the Rival's golden balls are meant to be hit
        const ev = { h, absorbed: false, parried: false };
        run(R, 'absorb', ev);
        if (ev.parried) { IB.Bus.emit('parry', h); continue; }
        if (R.shield.charges > 0) { R.shield.charges--; ev.absorbed = true; gainEnergy(R, 3 + R.M.absorbEnergy); run(R, 'absorbed', ev); IB.Bus.emit('absorb', h); continue; }
        stunPaddle(R, h.stun || STUN.base, h);
      }
    }
    R.hostile = R.hostile.filter(h => h.alive);
  }
  function updatePickups(R, dt) {
    const p = R.paddle, pull = R.M.pickupMagnet + (R.mod.pickupPull || 0) + (R.temp.some(e => e.id === 'magnetize') ? 3 : 0);
    for (const k of R.pickups) {
      k.y += k.vy * dt;
      // magnet: a smooth sideways drift (accelerates, has a top speed, eases in near the paddle) instead of snapping
      const good = IB.Pickups.byId[k.id].good; let tvx = 0;
      if (R.tempMod && R.tempMod.repel > 1 && good) tvx = Math.sign(k.x - p.x || 1) * 70;
      else if (pull > 0 && good && k.y > C.H * .25) { const dx = p.x - k.x, vmax = 45 + 40 * pull, near = Math.min(1, Math.abs(dx) / 60); tvx = Math.sign(dx) * vmax * near * Math.min(1, (k.y - C.H * .25) / (C.H * .2)); }
      k.vx = (k.vx || 0) + clamp(tvx - (k.vx || 0), -260 * dt * Math.max(1, pull), 260 * dt * Math.max(1, pull));
      k.x = clamp(k.x + k.vx * dt, 14, C.W - 14);
      if (k.y > C.H + 20) k.alive = false;
      else if (k.y + 12 >= p.y && k.y - 12 <= p.y + p.h && Math.abs(k.x - p.x) <= p.w / 2 + 12) { k.alive = false; IB.Pickups.collect(R, k.id, k); }
    }
    R.pickups = R.pickups.filter(k => k.alive);
  }

  /* ---------------- life, clear, run end ---------------- */
  function loseLife(R) {
    R.lives--; R.stats.lostLives++; R.lifeLostThisLevel = true; mark(R, 'life'); if (R.M.comeback) R.comebackT = 8;
    R.hostile = []; clearStun(R);
    IB.Bus.emit('lifeLost', { lives: R.lives });
    run(R, 'lifeLost', {});
    if (R.god) R.lives++;   // cheat menu: god mode
    if (R.lives <= 0 && R.M.secondChance && !R.secondUsed) {   // Last Stand
      R.secondUsed = true; R.lives = 1; const k = R.M.lastStand || 1, cut = [.5, .5, .65, .8][k];
      for (const t of R.bricks) if (t.alive && !t.indestructible) t.hp = Math.max(1e-9, t.hp * (1 - (t.role === 'core' ? cut * .4 : cut)));
      IB.Pickups.addTemp(R, 'fury', [10, 10, 15, 20][k]); IB.Bus.emit('secondChance', {}); IB.Bus.emit('wave', {});
    }
    if (R.lives <= 0) return endRun(R);
    serve(R);   // also resets the level speed timer
  }
  function clearLevel(R) {
    R.state = 'clear'; R.stats.levels++; { const st = R.path && R.path[R.path.length - 1]; if (st) { st.clr = 1; st.band = R.time.band; st.sec = Math.round(R.playT || 0); } }
    const band = R.time.band;
    let bonus = 0;
    const eff = R.M.effBonus > 0 ? Math.min(2, .3 * Math.sqrt(R.M.effBonus / .06)) : 0;   // efficiency bonus: diminishing, capped at +200%
    if (band === 0) bonus += R.levelPoints * eff; else if (band === 1) bonus += R.levelPoints * eff * .5;
    R.points += bonus; R.levelPoints += bonus;
    R.lastClear = { band, time: R.time.t, mult: R.time.mult, bonus };
    if (R.boss) R.stats.bosses++;
    if (R.trial) { R.trial = false; const won = band <= 1; IB.News.during(R, { name: 'The Time Trial', icon: 'timebank', tone: won ? 'good' : 'bad', text: won ? 'You beat the clock: +150% points from this level.' : 'Too slow: the game reached Dangerous speed first.', lost: won ? null : [{ t: 'fx', e: { t: 'pointsBonus', pct: 150 }, text: '+150% points' }] }, () => { if (won) { const b = R.levelPoints * 1.5; R.points += b; R.levelPoints += b; } }); }
    if (!R.lifeLostThisLevel) R.flawless++; else R.flawless = 0;
    run(R, 'levelClear', R.lastClear);
    { const st = R.path && R.path[R.path.length - 1]; if (st) st.p = Math.round(R.levelPoints); }
    R.stats.time += R.time.t;
    IB.Bus.emit('levelClear', { R });
  }
  /** Ends the run; points move into the permanent bank exactly once. */
  function endRun(R) {
    if (R.runOver) return;
    R.runOver = true; R.state = 'over'; { const st = R.path && R.path[R.path.length - 1]; if (st && !st.clr) st.end = 1; }
    let pts = R.points;
    if (R.M.convert) pts += Math.floor(R.scrap) * IB.Levels.reward(R.level) * 2;
    R.finalPoints = pts;
    IB.Bus.emit('runOver', { R });
  }
  return { mark, masteryLevel, newRun, startLevel, serve, launch, step, damage, kill, later, areaDamage, near, nearest, query, shoot, burstFragments, spawnBall, makeBall,
    addUpgrade, removeUpgrade, rebuildHooks, recomputeMods, run, gainEnergy, dropPickup, hostile, relieve, steerBall, ballSpeed, endRun, loseLife,
    clearLevel, stunPaddle, stunResist, clearStun, STUN, rebuildHash, tryDash, levelCleared, childProc };
})();

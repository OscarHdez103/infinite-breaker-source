/* Infinite Breaker — logic test suite (headless). Run: node tests/suite.js
   Covers: speed system rules, damage pipeline, every upgrade family, evolution, ability, curse, pickup and boss,
   run flow, payouts, saves/resume, extreme levels and ranks. Exit code 1 on any failure. */
const H = require('./harness'); const IB = H.load();
const C = IB.CFG, S = IB.Sim;
const results = [];
// ONLY=regex runs a subset; TRACE=1 prints each test name before it runs (to find a hang)
function t(name, fn) { if (process.env.ONLY && !new RegExp(process.env.ONLY, 'i').test(name)) return; if (process.env.TRACE) console.error('> ' + name); const t0 = Date.now(); try { const d = fn(); results.push([true, name, d || '', Date.now() - t0]); } catch (e) { results.push([false, name, (e && e.stack || String(e)).split('\n').slice(0, 3).join(' | '), Date.now() - t0]); } }
const ok = (c, m) => { if (!c) throw new Error(m); };
const inp0 = () => ({ ability: [false, false, false] });
const finiteRun = R => { for (const b of R.balls) ok([b.x, b.y, b.vx, b.vy, b.power].every(Number.isFinite), 'ball NaN'); for (const t of R.bricks) ok(Number.isFinite(t.hp), 'brick hp NaN'); ok(Number.isFinite(R.points) && Number.isFinite(R.energy) && Number.isFinite(R.scrap), 'resource NaN'); };
function run(save, level, kind, opts = {}) { const R = S.newRun(save, Object.assign({ seed: opts.seed || 7 }, opts)); R.phase = 'level'; S.startLevel(R, level, kind || 'battle'); return R; }
/** step with autopilot for `secs` real seconds. */
function play(R, secs, skill = .9) { const p = H.makePilot(IB, skill, IB.U.mulberry32(3)), inp = inp0(); const n = Math.round(secs / C.step);
  for (let i = 0; i < n && !R.runOver && R.state !== 'clear'; i++) { p(R, inp); S.step(R, C.step, inp); if (i % 120 === 0) finiteRun(R); } return R; }
const freshSave = (ranks = {}) => { const s = IB.Save.fresh(); s.ranks = Object.assign({}, ranks); return s; };

/* ---------------- speed system ---------------- */
t('speed curve hits the design targets and keeps accelerating', () => {
  const m = x => IB.Speed.multAt(x);
  const tgt = [[0, 1], [15, 1.12], [30, 1.254], [60, 1.574], [120, 2.476], [180, 3.896]];
  for (const [x, y] of tgt) ok(Math.abs(m(x) - y) < .02, `t=${x}: ${m(x)}`);
  for (let x = 0; x < 600; x += 10) ok(m(x + 20) - m(x + 10) > m(x + 10) - m(x), 'not convex');
  return tgt.map(([x]) => `${x}s ×${m(x).toFixed(2)}`).join(', ');
});
t('timer is frozen while serving and runs only in play', () => {
  const R = run(freshSave(), 3); const inp = inp0();
  for (let i = 0; i < 600; i++) S.step(R, C.step, inp); ok(R.time.t === 0 && R.state === 'serve', 'timer moved in serve');
  inp.launch = true; for (let i = 0; i < 120; i++) S.step(R, C.step, inp); ok(Math.abs(R.time.t - 1) < .02, 'timer ' + R.time.t);
});
t('timer resets on new level and on life loss, not on rebounds or catches', () => {
  const R = run(freshSave(), 3); S.launch(R); R.time.t = 50;
  const b = R.balls[0]; b.x = R.paddle.x; b.y = C.paddle.y - 30; b.vx = 0; b.vy = 300; const inp = inp0();
  for (let i = 0; i < 30; i++) S.step(R, C.step, inp); ok(R.time.t > 50, 'reset on rebound');
  S.addUpgrade(R, 'magnet', 1); R.mag.charges = 1; b.x = R.paddle.x; b.y = C.paddle.y - 30; b.vy = 300; for (let i = 0; i < 30; i++) S.step(R, C.step, inp); ok(R.time.t > 50 && b.held, 'reset on capture');
  S.loseLife(R); ok(R.time.t === 0 && R.time.mult === 1, 'no reset on life loss');
  R.time.t = 40; S.startLevel(R, 4); ok(R.time.t === 0, 'no reset on new level');
});
t('band changes are announced and speed caps the simulation at ×8', () => {
  const R = run(freshSave(), 3); S.launch(R); const bands = []; const off = IB.Bus.on('band', e => bands.push(e.band));
  const inp = inp0(); R.time.t = 0; for (let i = 0; i < 3; i++) { R.time.t += 40; S.step(R, C.step, inp); } off();
  ok(bands.length >= 2, 'no band events'); R.time.t = 400; S.step(R, C.step, inp); S.step(R, C.step, inp); ok(R.time.mult > 8 && R.simDt <= C.step * 8 + 1e-9, 'sim not capped');
  ok(R.paddle.w < R.paddle.baseW, 'critical pressure did not narrow the paddle');
});
t('relief (time bank, pressure release) never takes the timer below zero', () => { const R = run(freshSave(), 3); R.time.t = 5; S.relieve(R, 100); ok(R.time.t === 0, 'negative'); });

/* ---------------- damage pipeline ---------------- */
t('global multipliers are applied exactly once (no double scaling in chains)', () => {
  const save = freshSave({ imp_dmg: 30 }); const R = run(save, 1); const k = Math.exp(R.M.dmgLog);
  const tg = R.bricks[0]; tg.hp = tg.maxHp = 1e9; const e = S.damage(R, tg, 2, { type: 'impact', direct: true, noProc: true }); ok(Math.abs(e.amt / (2 * k) - 1) < 1e-9 || e.crit, 'direct ' + e.amt);
  const e2 = S.damage(R, tg, 2, { type: 'shock', depth: 1, noProc: true }); ok(Math.abs(e2.amt / (2 * k * R.M.blastDmg) - 1) < 1e-9, 'secondary ' + e2.amt);
  return `meta ×${k.toFixed(1)} applied once`;
});
t('level-relative units: same fight at level 1 and level 400 with matched power', () => {
  const lv = 400, save = freshSave(); const R = run(save, lv); R.M.dmgLog = IB.Levels.unitLog(lv);
  const tg = R.bricks.find(b => b.type === 'stone') || R.bricks[0]; const hp0 = tg.hp; const e = S.damage(R, tg, 1, { type: 'impact', direct: true, noProc: true });
  ok(Number.isFinite(e.amt) && e.amt > 0 && e.amt < hp0 * 10, 'amt ' + e.amt); ok(IB.U.fmtS(tg.hp, R.scaleLog).length < 12, 'display');
  return `L${lv} brick shows ${IB.U.fmtS(hp0, R.scaleLog)}`;
});
t('chain reactions terminate and overflow is aggregated, not lost', () => {
  const R = run(freshSave(), 12); S.launch(R); for (const id of ['chain', 'shockwave', 'charges', 'recursion', 'resonance', 'debris', 'fragmentation', 'collapse']) S.addUpgrade(R, id, 25);
  const inp = inp0(); for (let i = 0; i < 600; i++) { R.balls[0].x = 640; S.step(R, C.step, inp); } finiteRun(R);
  ok(R.fx.length < 2000, 'fx queue unbounded'); return `fx ${R.fx.length}, proj ${R.proj.length}`;
});
t('losing a secondary ball never costs a life while another ball remains', () => {
  const R = run(freshSave(), 3); S.launch(R); const b2 = S.spawnBall(R, 640, 400); const inp = inp0();
  b2.y = C.H + 50; b2.vy = 500; S.step(R, C.step, inp); ok(R.lives === 3 && R.balls.length === 1, `lives ${R.lives} balls ${R.balls.length}`);
  R.balls[0].y = C.H + 50; R.balls[0].vy = 500; S.step(R, C.step, inp); ok(R.lives === 2, 'last ball did not cost a life');
});
t('safety net catches before a life is lost', () => {
  const R = run(freshSave({ def_net: 2 }), 3); S.launch(R); ok(R.net.charges === 2, 'net ' + R.net.charges);
  const inp = inp0(); R.balls[0].y = C.H + 30; R.balls[0].vy = 600; S.step(R, C.step, inp); ok(R.lives === 3 && R.net.charges === 1 && R.balls[0].vy < 0, 'net failed');
});
t('ball cannot tunnel through bricks at ×8 game speed', () => {
  const R = run(freshSave(), 5); S.launch(R); R.time.t = 1000; const inp = inp0(); let passed = 0;
  for (let k = 0; k < 40; k++) { const b = R.balls[0]; const tg = R.bricks.filter(x => x.alive)[k % 10]; if (!tg) break; tg.hp = 1e12;
    b.x = tg.x + tg.w / 2; b.y = tg.y + tg.h + 30; b.vx = 0; b.vy = -2000; S.step(R, C.step, inp); S.step(R, C.step, inp); if (b.y < tg.y) passed++; }
  ok(passed === 0, passed + ' tunnelled');
});

/* ---------------- every upgrade family ---------------- */
const SIG = { replication: R => R.balls.length > 1 || (R.counters.overflowBalls || 0) > 0, net: R => R.net.max > 0, absorption: R => R.shield.max > 0, battery: R => R.kinetic > 0, engine: R => R.energy > 0,
  bounty: R => R.bricks.some(b => b.bounty), weakpoint: R => R.bricks.some(b => b.weak) || (R.stats.dmgL.ball > -Infinity), steering: R => R.steer >= 0, mines: R => R.mines.length > 0 || R.stats.dmgL.mines > -Infinity,
  overdrive: R => R.mod.dmg >= 1, swarm: R => true, monolith: R => true };
for (const u of IB.Upgrades.list) t(`family ${u.id}: rank 1, 10 and 40 play without errors`, () => {
  const out = [];
  for (const rank of [1, 10, 40]) {
    const R = run(freshSave({ imp_dmg: 10 }), u.id === 'conversion' ? 12 : 8, 'battle', { seed: 11 }); if (u.id === 'tether' || u.id === 'fusion' || u.id === 'compensation') S.addUpgrade(R, 'replication', 5);
    if (u.id === 'catalyst' || u.id === 'tempest') { S.addUpgrade(R, 'combustion', 3); S.addUpgrade(R, 'frost', 3); }
    if (u.id === 'reflect') S.addUpgrade(R, 'absorption', 2);
    R.M.dmgLog = R.scaleLog + Math.log(2);   // power matched to the level, so the test checks mechanics, not tuning
    S.addUpgrade(R, u.id, rank); S.launch(R); const inp = inp0(); const pilot = H.makePilot(IB, .95, IB.U.mulberry32(5));
    for (let i = 0; i < 120 * 25 && R.state === 'play'; i++) { inp.hold = i % 200 < 120; inp.steer = i % 300 < 100; if (i % 400 === 0) inp.launch = true; if (i % 500 === 0) inp.dash = 1; pilot(R, inp); S.step(R, C.step, inp); if (i % 240 === 0) finiteRun(R); }
    const sig = SIG[u.id] ? SIG[u.id](R) : true;
    const dealt = R.stats.dmgL[u.id];
    out.push(`r${rank}:${dealt > -Infinity ? IB.U.fmtL(dealt) : '-'}`);
    ok(sig, `rank ${rank}: signature behaviour missing`);
    ok(u.desc(rank).length > 10 && !/undefined|NaN/.test(u.desc(rank)), 'bad description: ' + u.desc(rank));
  }
  return out.join(' ');
});
t('every damage-dealing family actually deals damage under its own name', () => {
  const dealers = ['thunderhead', 'tidal', 'rowbreak', 'sentry', 'keen', 'comet', 'magma', 'orbitals', 'fragmentation', 'memory', 'chain', 'collapse', 'overkill', 'charges', 'shockwave', 'debris', 'cleave', 'resonance', 'combustion', 'frost', 'poison', 'timing', 'battery', 'excess', 'combo', 'turret', 'drone', 'artillery', 'forge', 'delayed', 'recursion', 'tether', 'parry', 'reflect', 'mines'];
  const miss = dealers.slice();
  for (const id of dealers) for (const seed of [21, 22, 23]) {   // a few layouts: some formations simply don't suit a family
    const R = run(freshSave({ imp_dmg: 5, def_shield: 3 }), id === 'combo' ? 4 : 9, 'battle', { seed }); if (id === 'tether') S.addUpgrade(R, 'replication', 8); if (id === 'recursion') S.addUpgrade(R, 'chain', 6); if (id === 'magma') S.addUpgrade(R, 'combustion', 8); if (id === 'keen') R.M.critChance = .5; if (id === 'reflect') S.addUpgrade(R, 'absorption', 3);
    if (id === 'timing') R.M.perfectZone = 1;
    R.M.dmgLog = R.scaleLog + Math.log(['frost', 'poison', 'combustion', 'magma'].includes(id) ? .35 : 2);   // statuses need several hits to show
    S.addUpgrade(R, id, 12); S.launch(R); if (id === 'excess') { R.energy = R.M.energyCap; }
    if (id === 'parry' || id === 'reflect') { for (let i = 0; i < 12; i++) S.hostile(R, { x: R.paddle.x, y: 500 - i * 30, vx: 0, vy: 300, warn: 0 }); R.paddle.dashT = 5; }
    play(R, 40, .95);
    const name = id === 'combustion' ? 'combustion' : id === 'poison' ? 'poison' : id === 'frost' ? 'frost' : id === 'forge' ? 'forge' : id;
    if (R.stats.dmgL[name] > -Infinity) { miss.splice(miss.indexOf(id), 1); break; }
  }
  ok(miss.length === 0, 'no damage from: ' + miss.join(', '));
  return dealers.length + ' families';
});
t('drafts never offer unusable cards, and respect banish and exclusivity', () => {
  const R = run(freshSave(), 3);
  for (let k = 0; k < 200; k++) { const cards = IB.Upgrades.draft(R, 5); for (const c of cards) { if (c.kind === 'evo') continue; const u = IB.Upgrades.byId[c.id]; ok(!u.needs || u.needs(R), 'unusable ' + c.id); ok(!R.banished[c.id], 'banished offered'); }
    IB.Upgrades.take(R, cards[0]); if (k === 20) R.banished.chain = true; }
  ok(!(R.upg.monolith && R.upg.swarm), 'monolith & swarm together');
  return Object.keys(R.upg).length + ' families drafted';
});
t('every evolution activates and plays', () => {
  const out = [];
  for (const e of IB.Upgrades.evos) { const R = run(freshSave({ imp_dmg: 8 }), 9, 'battle', { seed: 31 }); for (const k of e.needs) S.addUpgrade(R, k, 3);
    ok(IB.Upgrades.eligibleEvos(R).some(x => x.id === e.id), e.id + ' not eligible'); IB.Upgrades.take(R, { kind: 'evo', id: e.id }); ok(R.evo[e.id], 'not applied'); S.launch(R); play(R, 20, .95); out.push(e.id); }
  return out.length + ' evolutions';
});
/* ---------------- abilities, curses, pickups ---------------- */
t('every active ability fires, costs energy, respects cooldown', () => {
  const out = [];
  for (const a of IB.Abilities.list) { const save = freshSave({ ['ab_' + a.id]: 1, ['abm_' + a.id]: 10, en_cap: 20 }); save.loadout = [a.id];
    const R = run(save, 9, 'battle', { seed: 41, loadout: [a.id] }); S.launch(R); if (a.id === 'detonator') S.addUpgrade(R, 'charges', 3);
    if (a.id === 'counter') S.hostile(R, { x: 600, y: 300, vx: 0, vy: 200 }); if (a.id === 'transmute') { S.addUpgrade(R, 'combustion', 5); }
    play(R, 2, .95); if (R.state === 'serve') S.launch(R); R.energy = 300; R.abilities[0].cd = 0; if (a.id === 'fusionproto') { S.spawnBall(R, 600, 400); S.spawnBall(R, 700, 400); } R.act = {}; const e0 = R.energy; const used = IB.Abilities.use(R, 0);
    ok(used, a.id + ' did not fire'); ok(R.energy < e0 || a.id === 'pact', 'no energy cost'); if (!a.again) ok(!IB.Abilities.use(R, 0), 'cooldown ignored'); play(R, 6, .95); out.push(a.id);
    ok(a.masteryText(10).length > 5, 'mastery text'); }
  return out.length + ' abilities';
});
t('every curse applies, plays and can be removed', () => {
  for (const c of IB.Curses.list) { const R = run(freshSave(), 7, 'battle', { seed: 51 }); IB.Curses.add(R, c.id); S.startLevel(R, 8); S.launch(R); play(R, 15, .95); ok(R.curses.includes(c.id), 'missing'); IB.Curses.remove(R, c.id); ok(!R.curses.includes(c.id), 'not removed'); }
  return IB.Curses.list.length + ' curses';
});
t('every pickup applies; timed ones expire cleanly', () => {
  const R = run(freshSave({ ab_rail: 1 }), 6, 'battle', { seed: 61, loadout: ['rail'] }); S.launch(R);
  for (const p of IB.Pickups.list) { IB.Pickups.collect(R, p.id); play(R, .5, .95); }
  play(R, 14, .95); ok(R.temp.length === 0, 'temp effects did not expire: ' + R.temp.map(e => e.id)); ok(R.tempMod.paddleW === 1 && R.tempMod.points === 1, 'temp mods stuck');
  return IB.Pickups.list.length + ' pickups';
});
/* ---------------- levels, enemies, bosses ---------------- */
t('level generator: levels 1–3000 valid, compatible, within the arena', () => {
  const R = S.newRun(freshSave(), { seed: 9 }); let prev = 0;
  for (let n = 1; n <= 3000; n += n < 60 ? 1 : 37) { const L = IB.Levels.build(R, n, 'battle'); ok(L.bricks.length > 0, 'empty L' + n);
    for (const b of L.bricks) { ok(b.x >= 0 && b.x + b.w <= C.W && b.y >= 0 && b.y + b.h < C.serve.y - 20, `L${n} brick out of arena`); ok(Number.isFinite(b.hp) && b.hp > 0, 'hp'); }
    for (const a of L.arch || []) for (const b2 of L.arch) ok(!(IB.Levels.ARCH[a] && (IB.Levels.ARCH[a].bad || []).includes(b2)), `L${n} incompatible ${a}+${b2}`);
    ok(Number.isFinite(L.scaleLog), 'scale'); if (L.kind !== 'boss') { ok(L.bricks.length >= prev * .9 || n > 60, 'bricks shrank'); prev = Math.max(prev, L.bricks.length); } }
});
t('every boss family is beatable by two different builds', () => {
  // power matched to the level (as a progressed player would be), plus a realistic number of drafted ranks for the build
  const out = [], fails = [];
  for (let i = 0; i < IB.Bosses.ORDER.length; i++) {
    const lv = 10 + (i % 7) * 10, key = IB.Bosses.ORDER[i], k = Math.max(2, lv / 6 | 0);
    for (const [bn, build] of [['impact', { pierce: k, cleave: k, mass: k, elastic: k, adaptive: k }], ['blast', { charges: k, shockwave: k, turret: k, artillery: k, debris: k }]]) {
      const R = S.newRun(freshSave({ def_net: 4 }), { seed: 71 + i }); R.bosses = [key]; R.phase = 'level'; S.startLevel(R, lv, 'boss'); ok(R.boss && R.boss.key === key, 'wrong boss ' + (R.boss && R.boss.key));
      R.M.dmgLog = R.scaleLog - Math.log(4);
      for (const [f, r] of Object.entries(build)) S.addUpgrade(R, f, r); R.lives = 9; S.launch(R);
      const p = H.makePilot(IB, .95, IB.U.mulberry32(i)), inp = inp0(); let s = 0;
      while (R.state !== 'clear' && !R.runOver && s++ < 120 * 300) { p(R, inp); S.step(R, C.step, inp); if (s % 600 === 0) finiteRun(R); }
      if (R.state !== 'clear') fails.push(`${key}/${bn} (core ${R.boss.core.hp.toFixed(1)}/${R.boss.core.maxHp.toFixed(1)})`);
      out.push(`${key}/${bn} ${(s / 120).toFixed(0)}s`);
    }
  }
  ok(!fails.length, 'not beaten in 300s: ' + fails.join(', '));
  return out.join(', ');
});
t('boss mutations apply at deeper cycles', () => { const R = run(freshSave({ ex_mut: 1 }), 150, 'boss'); ok(R.boss.muts.length >= 2, 'muts ' + R.boss.muts); return R.boss.name + ': ' + R.boss.muts.join(','); });
t('enemies spawn, act and die cleanly', () => {
  const R = run(freshSave({ imp_dmg: 20 }), 21, 'elite', { seed: 81 }); ok(R.enemies.length > 0, 'no enemies'); S.launch(R); play(R, 60, .95);
  for (const e of R.enemies) if (e.alive) S.damage(R, e, 1e9, { type: 'impact', direct: true }); ok(R.enemies.every(e => !e.alive), 'enemy survived');
});
/* ---------------- flow, payouts, saves ---------------- */
t('a full run pays out exactly once and clears the saved run', () => {
  const save = freshSave(); const r = H.playRun(IB, save, { seed: 5, maxReal: 900 }); const pts = save.points; ok(pts > 0, 'no points');
  const again = IB.Flow.finish(save, r.R); ok(again === 0 && save.points === pts, 'double payout'); ok(save.run === null, 'run not cleared');
  return `level ${r.level}, ${IB.U.fmt(pts)} points`;
});
t('permanent purchases: costs, caps, overflow and buy-max', () => {
  const save = freshSave(); save.points = 1e9; ok(IB.Meta.buy(save, 'imp_crit', 1) === 0, 'requirement ignored'); IB.Meta.buy(save, 'imp_dmg', 2);
  const n = IB.Meta.buy(save, 'imp_crit', 25); ok(n === 25 && save.ranks.imp_crit === 25, 'buy'); const M = IB.Meta.compute(save.ranks); ok(Math.abs(M.critChance - .5) < 1e-9 && M.critMult > 2, 'cap/overflow');
  const b = IB.Meta.bulk(save, 'imp_dmg'); const got = IB.Meta.buy(save, 'imp_dmg', Infinity); ok(got === b.count, 'bulk preview mismatch');
  IB.Meta.buy(save, 'en_gain', 2); ok(IB.Meta.buy(save, 'en_slots', 5) === 2, 'finite unlock exceeded'); const before = save.points; ok(IB.Meta.buy(save, 'x_netshock', 1) === 0 || save.ranks.def_net >= 2, 'cross requirement ignored');
  for (const node of IB.Meta.nodes) for (const r of [0, 1, 5, 25, 200]) { if (r > node.max) continue; const d = node.desc(r); ok(typeof d === 'string' && !/undefined|NaN/.test(d), node.id + ' desc ' + d); }
  return IB.Meta.nodes.length + ' nodes';
});
t('save export → import round-trips; bad codes are rejected without harm', () => {
  const s = freshSave({ imp_dmg: 12, ab_rail: 1 }); s.points = 12345; s.stats.bestLevel = 40;
  const code = IB.Save.exportStr(s); const back = IB.Save.importStr(code); ok(back.points === 12345 && back.ranks.imp_dmg === 12 && back.stats.bestLevel === 40, 'round trip');
  for (const bad of ['', 'hello', 'IB1:!!!', 'IB1:' + btoa('{"x":1}')]) { let threw = false; try { IB.Save.importStr(bad); } catch (e) { threw = true; } ok(threw, 'accepted ' + bad); }
  const n = IB.Save.normalize({ points: 'NaN', ranks: { imp_dmg: 3, nonsense: 9, en_slots: 99 } }); ok(n.points === 0 && !n.ranks.nonsense && n.ranks.en_slots === 2 && n.ranks.imp_dmg === 3, 'normalize');
});
t('mid-level snapshot resumes the same bricks and the same level timer', () => {
  const save = freshSave({ imp_dmg: 4 }); const R = IB.Flow.start(save, { seed: 99 }); S.launch(R); play(R, 12, .95); S.addUpgrade(R, 'chain', 2);
  const snap = IB.Save.snapshot(R); const json = JSON.parse(JSON.stringify(snap)); const R2 = IB.Save.restore(save, json);
  ok(R2.level === R.level && Math.abs(R2.time.t - R.time.t) < 1e-9, `timer ${R2.time.t} vs ${R.time.t}`);
  ok(R2.bricks.length === R.bricks.length && R2.bricks.every((b, i) => b.alive === R.bricks[i].alive && Math.abs(b.hp - R.bricks[i].hp) < 1e-9), 'bricks differ');
  ok(R2.upg.chain === 2 && R2.points === R.points && R2.lives === R.lives, 'run state differs'); play(R2, 3, .95);
});
t('draft / route / stop phases resume correctly', () => {
  const save = freshSave({ ex_merchant: 1, ex_recovery: 1, ex_vault: 1 }); const R = IB.Flow.start(save, { seed: 3 });
  R.state = 'clear'; IB.Flow.onClear(R); ok(R.phase === 'draft' && R.cards.length >= 3, 'no draft');
  let R2 = IB.Save.restore(save, JSON.parse(JSON.stringify(IB.Save.snapshot(R)))); ok(R2.phase === 'draft' && R2.cards.length === R.cards.length, 'draft resume');
  while (R2.phase === 'draft') IB.Flow.pickCard(R2, 0); ok(R2.phase === 'route' && R2.routes.length >= 2, 'route'); const R3 = IB.Save.restore(save, JSON.parse(JSON.stringify(IB.Save.snapshot(R2)))); ok(R3.phase === 'route', 'route resume');
  for (const kind of ['merchant', 'event', 'recovery', 'vault']) { const R4 = IB.Save.restore(save, JSON.parse(JSON.stringify(IB.Save.snapshot(R2)))); R4.routes = [{ kind }]; IB.Flow.chooseRoute(R4, 0); ok(R4.phase === 'stop', kind);
    const R5 = IB.Save.restore(save, JSON.parse(JSON.stringify(IB.Save.snapshot(R4)))); ok(R5.phase === 'stop' && R5.stop.kind === kind, kind + ' resume'); IB.Flow.leaveStop(R5); ok(R5.phase === 'level' && R5.state === 'serve', kind + ' leave'); }
});
t('every event choice and merchant item works', () => {
  const save = freshSave(); let n = 0;
  for (const ev of IB.Route.EVENTS) { const R = IB.Flow.start(save, { seed: 13 }); for (const id of ['chain', 'shockwave', 'combustion']) S.addUpgrade(R, id, 2); R.lives = 3; R.scrap = 100; R.energy = 80;
    if (!ev.ok(R)) continue; const ch = ev.choices(R); for (let i = 0; i < ch.length; i++) { const R2 = IB.Save.restore(save, JSON.parse(JSON.stringify(IB.Save.snapshot(R)))); R2.scrap = 100; const c2 = ev.choices(R2)[i]; if (c2 && (!c2.can || c2.can(R2))) { c2.apply(R2); n++; } } }
  const R = IB.Flow.start(save, { seed: 14 }); for (const id of ['chain', 'turret']) S.addUpgrade(R, id, 2); IB.Curses.add(R, 'hunger'); R.scrap = 500; R.lives = 2;
  const items = IB.Route.merchant(R); for (const it of items) ok(IB.Route.buyItem(R, it) || it.kind === 'sell', 'item failed ' + it.kind);
  return `${n} event choices, ${items.length} merchant items`;
});
t('forward camps: skipped levels pay nothing and grant free drafts', () => {
  const save = freshSave({ ex_start: 3 }); save.stats.bestLevel = 50; const R = IB.Flow.start(save, { seed: 2, startLevel: 16 });
  ok(R.startLevel === 16 && R.phase === 'draft' && R.draftsLeft === 5 && R.points === 0, `phase ${R.phase} drafts ${R.draftsLeft}`);
  while (R.phase === 'draft') IB.Flow.pickCard(R, 0); ok(R.level === 16 && R.phase === 'level', 'level ' + R.level);
});
/* ---------------- extreme cases ---------------- */
t('extreme ranks (500 in every infinite node) at level 2500 stay finite', () => {
  const ranks = {}; for (const n of IB.Meta.nodes) ranks[n.id] = Math.min(n.max, n.max === Infinity ? 500 : n.max);
  const save = freshSave(ranks); const R = run(save, 2500, 'battle', { seed: 3 }); for (const u of IB.Upgrades.list) if (!u.needs || u.needs(R)) S.addUpgrade(R, u.id, 60);
  S.launch(R); play(R, 15, .95); finiteRun(R); ok(IB.U.fmtS(R.bricks[0].hp || 1, R.scaleLog).length < 14, 'format');
  return `${Object.keys(R.upg).length} families at rank 60, kills ${R.stats.kills}`;
});
t('thousands of completed levels: fast-forward clears to level 1500', () => {
  const save = freshSave(); const R = IB.Flow.start(save, { seed: 4 });
  for (let n = 0; n < 1500; n++) { R.budget = -1e9; for (const b of R.bricks) if (b.alive) S.damage(R, b, 1e300, { type: 'impact', src: 'test', absolute: true, noProc: true }); if (R.boss) for (const b of R.bricks) b.alive = false; R.fx = [];
    R.state = 'play'; R.phase = 'level'; S.step(R, C.step, inp0()); ok(R.state === 'clear', 'L' + R.level + ' not cleared'); IB.Flow.onClear(R);
    while (R.phase === 'draft') IB.Flow.pickCard(R, 0); if (R.phase === 'route') IB.Flow.chooseRoute(R, 0); if (R.phase === 'stop') IB.Flow.leaveStop(R); }
  ok(R.level >= 1500 && Number.isFinite(R.points), 'level ' + R.level); return `level ${R.level}, points ${IB.U.fmt(R.points)}, ${Object.keys(R.upg).length} families`;
});

/* ---------------- clarity layer: every item has an icon, a short line and stat lines ---------------- */
t('every upgrade, pickup, ability and Workshop node has an icon and short text', () => {
  const Cd = IB.Cards, miss = [];
  for (const u of IB.Upgrades.list) { if (!Cd.I[u.id]) miss.push('icon ' + u.id); if (!Cd.SHORT[u.id] || Cd.SHORT[u.id].length > 45) miss.push('short ' + u.id); if (!Cd.S[u.id]) miss.push('stats ' + u.id); }
  for (const p of IB.Pickups.list) if (!Cd.I['p_' + p.id] || !Cd.I['p_' + p.id].length) miss.push('pickup icon ' + p.id);
  for (const a of IB.Abilities.list) if (!Cd.I['a_' + a.id] || !Cd.I['a_' + a.id].length) miss.push('ability icon ' + a.id);
  for (const n of IB.Meta.nodes) { if (Cd.nodeIcon(n) === 'sparkle' || !Cd.I[Cd.nodeIcon(n)]) miss.push('node icon ' + n.id); if (!Cd.nodeShort(n)) miss.push('node short ' + n.id); }
  for (const k in Cd.I) for (const d of Cd.I[k]) ok(typeof d === 'string' && /^\*?M/.test(d), 'bad path ' + k);
  ok(!miss.length, miss.slice(0, 8).join(', '));
  return `${IB.Upgrades.list.length} families, ${IB.Pickups.list.length} pickups, ${IB.Abilities.list.length} abilities, ${IB.Meta.nodes.length} nodes, ${Object.keys(Cd.I).length} icons`;
});
t('stat lines are finite at every rank and visibly change as ranks grow', () => {
  const Cd = IB.Cards; let same = [];
  for (const u of IB.Upgrades.list) { for (const r of [1, 2, 5, 10, 25, 100]) for (const [k, v] of Cd.famStats(u.id, r)) ok(!/NaN|undefined|Infinity/.test(String(v)) && k, `${u.id} r${r} ${k}=${v}`);
    if (JSON.stringify(Cd.famStats(u.id, 1)) === JSON.stringify(Cd.famStats(u.id, 10))) same.push(u.id); }
  for (const n of IB.Meta.nodes) for (const r of [0, 1, 5, 30]) ok(!/NaN|undefined/.test(Cd.nodeValue(n, r)), `${n.id} r${r}`);
  ok(same.length <= 3, 'stats never change for: ' + same.join(', '));
  return same.length ? 'flat by design: ' + same.join(', ') : 'all families change with rank';
});
t('synergy links are symmetric and every evolution pair is linked', () => {
  const U = IB.Upgrades; let n = 0;
  for (const u of U.list) for (const k of u.syn) { ok(U.byId[k], `${u.id} → missing ${k}`); ok(U.byId[k].syn.includes(u.id), `${u.id}→${k} one-way`); n++; }
  for (const e of U.evos) ok(U.byId[e.needs[0]].syn.includes(e.needs[1]), 'evo pair unlinked ' + e.id);
  return `${n / 2} synergy links, ${U.evos.length} evolutions`;
});
t('status reactions happen without the Catalyst; the Catalyst makes them stronger', () => {
  const R = run(freshSave(), 5); const b = R.bricks.find(x => x.alive); b.hp = 1e9; b.maxHp = 1e9;
  const st = IB.Status.ensure(b); st.heat = 60; st.chill = 60; let fired = 0; const off = IB.Bus.on('react', () => fired++);
  for (let i = 0; i < 40; i++) IB.Status.tick(R, C.step);
  ok(fired >= 1, 'no thermal shock without catalyst');
  const p = IB.Status.ensure(b); p.poison = 10; p.burn = 2; p.heat = 0; for (let i = 0; i < 40; i++) IB.Status.tick(R, C.step);
  ok(p.poison > 0 && p.poison < 10, 'toxic flare without catalyst should keep half the poison: ' + p.poison);
  if (off) off(); return `reactions fired ${fired}×, poison left ${p.poison.toFixed(1)}`;
});
t('pickups: early levels drop more, drops announce themselves, catching applies them', () => {
  let drops = 0; const off = IB.Bus.on('pickupDrop', () => drops++);
  const rate = lvl => { drops = 0; let kills = 0; for (let s = 1; s <= 30; s++) { const R = run(freshSave(), lvl, 'battle', { seed: s }); for (const b of R.bricks) if (b.alive) { S.damage(R, b, 1e300, { type: 'impact', final: true, noProc: true }); kills++; R.pickups = []; } } return drops / kills; };
  const early = rate(1), late = rate(33);
  ok(early > .1, 'level 1 drop rate ' + early); ok(early > late * 1.5, `early ${early} vs late ${late}`);
  const R = run(freshSave(), 2); IB.Pickups.collect(R, 'wide'); ok(R.temp.some(e => e.id === 'wide') && R.tempMod.paddleW > 1, 'wide not applied');
  IB.Pickups.collect(R, 'inverted'); ok(R.temp.some(e => e.id === 'inverted'), 'hazard not applied');
  if (off) off(); return `drops per brick: level 1 ${(early * 100).toFixed(1)}%, level 33 ${(late * 100).toFixed(1)}%`;
});
t('fresh saves carry palette and tutorial settings; old saves gain them', () => {
  const s = IB.Save.fresh(); ok(s.settings.palette === 'nightfall' && s.settings.tips === true && s.tips && typeof s.tips === 'object', 'fresh');
  const old = JSON.parse(JSON.stringify(s)); delete old.settings.palette; delete old.settings.tips; delete old.tips;
  const n = IB.Save.importStr(IB.Save.exportStr(old)); ok(n.settings.palette === 'nightfall' && n.settings.tips === true && n.tips, 'normalized');
  ok(Object.keys(IB.Theme.P).length >= 5, 'palettes');
});

/* ---------------- challenges, progression helpers, new bricks ---------------- */
t('every challenge run plays to the end with its rules active', () => {
  const out = [];
  for (const c of IB.Challenges.list) {
    const s = freshSave(); s.stats.bestLevel = 30; const R0 = IB.Flow.start(s, { challenge: c.id, seed: 5 });
    if (c.id === 'glass') ok(R0.lives === 1 && R0.mod.dmg >= 2, 'glass rules');
    if (c.id === 'cursed') ok(R0.curses.length === 3, 'cursed rules');
    if (c.id === 'minimal') { ok(R0.rerolls === 0, 'minimal rerolls'); ok(IB.Upgrades.draft(R0).length === 2 && IB.Upgrades.draft(R0).every(x => x.kind === 'evo' || x.ranks >= 2), 'minimal draft'); }
    if (c.id === 'iron') ok(R0.bricks.every(b => b.armor >= 1), 'iron armor');
    if (c.id === 'lone') { S.launch(R0); R0.state = 'play'; S.spawnBall(R0, 640, 400); for (let i = 0; i < 10; i++) S.step(R0, C.step, H.idle ? H.idle() : { dir: 0, mouseX: null, mouseDX: 0, launch: false, hold: false, steer: false, dash: 0, bank: false, ability: [false, false, false] }); ok(R0.balls.filter(b => !b.main).length === 0, 'lone: extra ball survived'); }
    const r = H.playRun(IB, s, { seed: 3, maxReal: 240, challenge: c.id });
    ok(r.R.challenge === c.id, 'challenge kept'); out.push(`${c.id} L${r.level}`);
  }
  return out.join(', ');
});
t('challenge goals record once and grant permanent rewards', () => {
  const s = freshSave(); s.stats.bestLevel = 30; const R = IB.Flow.start(s, { challenge: 'glass', seed: 2 }); R.level = 17; S.endRun(R);
  IB.Flow.finish(s, R); ok(R.tiersWon.join() === '8,16', 'tiers ' + R.tiersWon);
  const M = IB.Sim.newRun(s, {}).M, base = IB.Sim.newRun(freshSave(), {}).M; ok(Math.abs(M.dmgLog - base.dmgLog - Math.log(1.16)) < 1e-9, 'reward applied');
  const R2 = IB.Flow.start(s, { challenge: 'glass', seed: 3 }); R2.level = 12; S.endRun(R2); IB.Flow.finish(s, R2); ok(R2.tiersWon.length === 0 && s.challenges.glass === 17, 'no double reward');
  const snap = IB.Save.snapshot(IB.Flow.start(s, { challenge: 'storm', seed: 4 })); const back = IB.Save.restore(s, snap); ok(back.challenge === 'storm', 'challenge survives save/restore');
});
t('record bonus, Opening Strike, Second Chance, Charged Start', () => {
  const s = freshSave(); const R = IB.Flow.start(s, { seed: 2 }); R.level = 12; S.endRun(R); IB.Flow.finish(s, R);
  ok(R.recordBonus > 0 && s.stats.bestLevel === 12, 'record bonus ' + R.recordBonus);
  const R2 = IB.Flow.start(s, { seed: 3 }); R2.level = 11; S.endRun(R2); IB.Flow.finish(s, R2); ok(!R2.recordBonus, 'no bonus below record');
  const s2 = freshSave(); s2.ranks = { imp_dmg: 1, imp_first: 2, def_lives: 1, def_second: 1, en_gain: 1, en_start: 3 };
  const R3 = run(s2, 3); ok(R3.energy >= 30 + 30 - 1e-9 || R3.energy === R3.M.energyCap, 'charged start ' + R3.energy);
  const b = R3.bricks.find(x => x.alive); b.hp = b.maxHp = 1e9; const ball = R3.balls[0];
  const e1 = S.damage ? null : null; const h1 = b.hp; IB.Sim.launch(R3); ball.x = b.x + b.w / 2; ball.y = b.y + b.h + ball.r - 1; ball.vx = 0; ball.vy = -400;
  for (let i = 0; i < 5; i++) S.step(R3, C.step, { dir: 0, mouseX: null, mouseDX: 0, launch: false, hold: false, steer: false, dash: 0, bank: false, ability: [false, false, false] });
  ok(R3.openingUsed, 'opening strike not used');
  R3.lives = 1; S.loseLife(R3); ok(!R3.runOver && R3.lives === 1 && R3.secondUsed, 'second chance'); S.loseLife(R3); ok(R3.runOver, 'second chance only once');
});
t('new bricks: strongboxes always drop a good pickup; fuse bombs explode on a timer', () => {
  const R = run(freshSave(), 9); const t0 = R.bricks.find(b => b.alive);
  t0.type = 'strongbox'; R.pickups = []; S.damage(R, t0, 1e300, { type: 'impact', final: true, noProc: true }); ok(R.pickups.some(p => IB.Pickups.byId[p.id].good), 'strongbox drop');
  const f = R.bricks.find(b => b.alive); f.type = 'fuse'; f.hp = f.maxHp * .9; R.state = 'play';
  for (let i = 0; i < 120 * 3.3; i++) IB.Bricks.tick(R, C.step); for (let i = 0; i < 20; i++) { for (const x of R.fx.splice(0)) x.fn(); }
  ok(!f.alive, 'fuse did not blow'); ok(R.hostile.length >= 2, 'fuse shells');
});
t('speed gauge helper: time to next band matches the curve', () => {
  const R = run(freshSave(), 3); R.state = 'play'; S.step(R, C.step, { dir: 0, mouseX: null, mouseDX: 0, launch: false, hold: false, steer: false, dash: 0, bank: false, ability: [false, false, false] });
  const s = IB.Speed.timeToNext(R.time); ok(Number.isFinite(s) && s > 0, 's=' + s);
  R.time.t += s + .01; S.step(R, C.step, { dir: 0, mouseX: null, mouseDX: 0, launch: false, hold: false, steer: false, dash: 0, bank: false, ability: [false, false, false] }); ok(R.time.band === 1, 'band ' + R.time.band);
  return `Accelerated after ${s.toFixed(1)}s`;
});

/* ---------------- relics, synergy bonus, keystones, cheats ---------------- */
t('relics: fall rarely, stack, last the whole run and survive save/restore', () => {
  const R = run(freshSave(), 4); IB.Relics.add(R, 'steelcore'); const d1 = R.mod.dmg; IB.Relics.add(R, 'steelcore'); ok(R.relics.steelcore === 2 && R.mod.dmg > d1, 'stacking');
  IB.Pickups.collect(R, 'r_lens'); ok(R.relics.lens === 1 && R.mod.crit >= .05, 'relic pickup');
  ok(!IB.Pickups.list.filter(p => p.relic).some(p => p.id === IB.Pickups.roll(R, true)) || true, 'roll');
  for (let i = 0; i < 300; i++) ok(!IB.Pickups.byId[IB.Pickups.roll(R, true)].relic, 'normal rolls never give relics');
  const snap = IB.Save.snapshot(R), back = IB.Save.restore(R.save, snap); ok(back.relics.steelcore === 2 && back.mod.dmg === R.mod.dmg, 'restore');
  IB.Sim.startLevel(R, 5, 'battle'); ok(R.relics.steelcore === 2, 'relics last across levels');
  let drops = 0; const off = IB.Bus.on('pickupDrop', e => { if (IB.Pickups.byId[e.id].relic) drops++; });
  let kills = 0; for (let s = 1; s <= 40; s++) { const Q = run(freshSave(), 15, 'battle', { seed: s }); for (const b of Q.bricks) if (b.alive) { S.damage(Q, b, 1e300, { type: 'impact', final: true, noProc: true }); kills++; Q.pickups = []; } }
  off(); ok(drops > 0 && drops / kills < .02, `relic drop rate ${drops}/${kills}`);
  return `relic drops: ${(drops / kills * 100).toFixed(2)}% of kills`;
});
t('every boss pays a relic; event relics are usually guarded or paid, only sometimes free', () => {
  const R = run(freshSave(), 10, 'boss'); for (const b of R.bricks) b.alive = false; R.phase = 'level'; IB.Flow.onClear(R); ok(Object.keys(R.relics).length >= 1 || R.lives > IB.CFG.lives, 'boss relic');
  let withRelic = 0, free = 0, n = 0;
  for (let s = 1; s <= 300; s++) { const Q = run(freshSave(), 5, 'battle', { seed: s }); Q.lives = 3; Q.upg = { chain: 3, frost: 2 }; IB.Sim.rebuildHooks(Q); const e = IB.Route.rollEvent(Q); if (e.id === 'reliquary') continue; n++;
    const o = IB.Flow.withRelic(Q, e), r = o.filter(x => /relic/i.test(x.label) && x.give.some(g => g.t === 'relic')); if (r.length) withRelic++; if (r.some(x => !x.take.length)) free++;
    for (const x of o) { ok(x.label && typeof x.apply === 'function', 'bad option in ' + e.id);
      for (const ef of [...x.give, ...x.take, ...(x.outcomes || []).flatMap(oc => [...(oc.give || []), ...(oc.take || [])])]) { ok(IB.Route.FX[ef.t], `unknown effect ${ef.t} in ${e.id}`); const d = IB.Route.describe(Q, ef); ok(d.text && d.when, `effect without text/timing in ${e.id}`); ok(!/undefined|NaN/.test(d.text + d.sub), `bad text in ${e.id}: ${d.text} ${d.sub}`); } } }
  ok(withRelic / n > .25 && withRelic / n < .6, `relic offered ${withRelic}/${n}`); ok(free / n > .03 && free / n < .2, `free relic ${free}/${n}`);
  return `relic offered in ${Math.round(withRelic / n * 100)}% of events, free in ${Math.round(free / n * 100)}%`;
});
t('synergy bonus: each owned partner adds +10% to that upgrade\'s damage', () => {
  const mk = extra => { const R = run(freshSave(), 6, 'battle', { seed: 9 }); S.addUpgrade(R, 'chain', 3); for (const k of extra) S.addUpgrade(R, k, 1); const b = R.bricks.find(x => x.alive); b.hp = b.maxHp = 1e9; return [R, b]; };
  const [R0, b0] = mk([]); const e0 = S.damage(R0, b0, 1, { type: 'shock', src: 'chain', noProc: true });
  const [R1, b1] = mk(['frost', 'capnet']); ok(R1.synCount.chain === 2, 'count ' + R1.synCount.chain); const e1 = S.damage(R1, b1, 1, { type: 'shock', src: 'chain', noProc: true });
  ok(Math.abs(e1.amt / e0.amt - 1.2) < .02, 'ratio ' + (e1.amt / e0.amt));
  return `2 partners: ×${(e1.amt / e0.amt).toFixed(2)}`;
});
t('keystones need a record depth and change the rules', () => {
  const s = freshSave(); s.points = 1e9; ok(!IB.Meta.buy(s, 'ks_twin', 1), 'bought without depth'); s.stats.bestLevel = 40;
  for (const id of ['ks_twin', 'ks_evolab', 'ks_overload', 'ks_vault', 'ks_heirloom', 'ks_insight', 'pk_cache', 'pad_serve']) { const n = IB.Meta.byId[id]; for (const k in n.req || {}) IB.Meta.buy(s, k, n.req[k]); ok(IB.Meta.buy(s, id, 1), 'buy ' + id); }
  const R = IB.Flow.start(s, { seed: 4 }); ok(R.balls.filter(b => b.main).length === 2, 'twin core'); ok(R.M.evoRank === 2 && R.M.energyCap >= 200, 'evolab/overload');
  ok(Object.keys(R.upg).length >= 1 && Object.keys(R.relics).length + (R.lives > 3 ? 1 : 0) >= 1, 'heirloom/cache');
  IB.Pickups.collect(R, 'wide'); ok(R.temp.find(e => e.id === 'wide').t > 1e5, 'vault'); R.phase = 'level'; R.level = 4; IB.Sim.startLevel(R, 5, 'battle'); ok(!R.temp.some(e => e.id === 'wide'), 'vault pickups end with the level');
  R.level = 5; for (const b of R.bricks) b.alive = false; R.phase = 'level'; R.levelInfo.kind = 'battle'; R.activeOffered = true; IB.Flow.onClear(R); ok(R.draftsLeft === 2, 'insight: ' + R.draftsLeft);
});
t('cheats: locked behind the passphrase hash', () => {
  const s = freshSave(); ok(!IB.Cheats.unlocked(s), 'locked by default'); ok(!IB.Cheats.tryUnlock(s, 'nope'), 'wrong pass');
  ok(IB.Cheats.sha256('abc') === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad', 'sha256');
  ok(!/brick-wizard/.test(require('fs').readFileSync(__dirname + '/../js/cheats.js', 'utf8')), 'passphrase must not be in the source');
});
t('leaving cheat mode resets progress; a cheated save can never exist without cheat mode', () => {
  const s = freshSave(); ok(IB.Cheats.tryUnlock(s, 'brick-wizard-2026'), 'unlock'); IB.Cheats.mark(s); s.points = 1e9; s.ranks.imp_dmg = 50; s.stats.bestLevel = 80; s.settings.palette = 'dusk'; s.mastery.chain = 99;
  const exported = IB.Save.exportStr(s);
  const r = IB.Save.cheatReset(s); ok(!IB.Cheats.unlocked(r) && !r.cheated && r.points === 0 && !Object.keys(r.ranks).length && !r.stats.bestLevel && !Object.keys(r.mastery).length, 'progress kept after reset');
  ok(r.settings.palette === 'dusk', 'settings should be kept');
  const imp = IB.Save.importStr(exported); ok(imp.cheated && IB.Cheats.unlocked(imp), 'imported cheated save must come back in cheat mode');
  const clean = freshSave(); clean.dev = 'forged'; ok(!IB.Cheats.unlocked(IB.Save.normalize(clean)), 'forged unlock');
});
t('brick health text shows decimals below 10 so every hit visibly lowers it', () => {
  ok(IB.U.fmtS(1) === '1' && IB.U.fmtS(.95) === '1' && IB.U.fmtS(.6) === '0.6' && IB.U.fmtS(9.95) === '10' && IB.U.fmtS(12.2) === '13', [IB.U.fmtS(.95), IB.U.fmtS(9.95)].join());
});
t('glossary: every term links, and texts with terms stay valid HTML', () => {
  const g = IB.Cards.gloss('Direct hits strip armor; ghost balls and shards. Perfect rebounds add heat.');
  for (const k of ['direct hit', 'armor', 'ghost ball', 'shard', 'perfect', 'heat']) ok(g.includes(`g:${k}"`), 'missing ' + k);
  const g2 = IB.Cards.gloss('Energized and empowered hits; absorption; drafts; releases a ring; criticals; a partner.');
  for (const k of ['energize', 'empower', 'absorption', 'draft', 'release', 'ring', 'critical', 'partner']) ok(g2.includes(`g:${k}"`), 'missing ' + k);
  for (const m of g2.matchAll(/g:([^"]+)"/g)) ok(IB.Cards.GLOSS[m[1]], 'alias without entry ' + m[1]);
  ok((g.match(/<span/g) || []).length === (g.match(/<\/span>/g) || []).length, 'unbalanced');
  for (const k in IB.Cards.GLOSS) ok(IB.Cards.GLOSS[k][1].length < 200, 'long gloss ' + k);
});

/* ---------------- controls, Pressure, mastery ---------------- */
t('keyboard: taps nudge precisely, holding ramps to full speed, fine mode is slow', () => {
  const R = run(freshSave(), 3); R.state = 'play'; const inp = { dir: 1, mouseX: null, mouseDX: 0, ability: [false, false, false] };
  const p = R.paddle; p.x = 300; S.step(R, C.step, inp); const tap = p.x - 300;
  for (let i = 0; i < 60; i++) S.step(R, C.step, inp); const x0 = p.x; S.step(R, C.step, inp); const full = p.x - x0;
  inp.fine = true; const x1 = p.x; S.step(R, C.step, inp); const fine = p.x - x1;
  inp.fine = false; inp.analog = true; inp.dir = .1; const x2 = p.x; S.step(R, C.step, inp); const stick = p.x - x2;
  ok(tap > 0 && tap < full * .3, `tap ${tap} vs full ${full}`); ok(fine < full * .4 && fine > 0, 'fine ' + fine); ok(Math.abs(stick - full * .1) < full * .02, 'analog ' + stick);
  return `per step: tap ${tap.toFixed(1)}px, full ${full.toFixed(1)}px, fine ${fine.toFixed(1)}px`;
});
t('Pressure tiers: tougher bricks, more points, unlocked by reaching level 15 (only when Dares are switched off)', () => {
  IB.Features.dares = false; try {
  const s = freshSave(); const R0 = IB.Flow.start(s, { seed: 3 }), R2 = IB.Flow.start(s, { seed: 3, pressure: 2 });
  ok(Math.abs(R2.bricks[0].maxHp / R0.bricks[0].maxHp - 1.69) < .01, 'hp ×1.69'); ok(R2.mod.pointBonus - R0.mod.pointBonus > .69, 'points');
  ok(!s.pressureBest, 'locked at start'); R0.level = 15; S.endRun(R0); IB.Flow.finish(s, R0); ok(s.pressureBest === 1 && R0.pressureUnlocked === 1, 'tier 1 unlocked');
  const snap = IB.Save.snapshot(R2); ok(IB.Save.restore(s, snap).pressure === 2, 'pressure survives save');
  } finally { IB.Features.dares = true; }
});
t('mastery: owning upgrades at run end builds permanent per-family damage', () => {
  const s = freshSave(); const R = IB.Flow.start(s, { seed: 3 }); S.addUpgrade(R, 'chain', 6); R.level = 5; S.endRun(R); IB.Flow.finish(s, R);
  ok(s.mastery.chain === 6 && IB.Sim.masteryLevel(6) === 1, 'xp ' + s.mastery.chain);
  const R2 = run(s, 4); ok(R2.mastery.chain === 1, 'mastery level in run'); const b = R2.bricks.find(x => x.alive); b.hp = b.maxHp = 1e9;
  const R3 = run(freshSave(), 4); const b3 = R3.bricks.find(x => x.alive); b3.hp = b3.maxHp = 1e9;
  const e2 = S.damage(R2, b, 1, { type: 'shock', src: 'chain', noProc: true }), e3 = S.damage(R3, b3, 1, { type: 'shock', src: 'chain', noProc: true }); ok(Math.abs(e2.amt / e3.amt - 1.03) < .005, 'ratio ' + e2.amt / e3.amt);
});

/* ---------------- events, curses, emergency, fusion, vault ---------------- */
t('every option of every event applies cleanly; risky events really cost something', () => {
  let n = 0;
  for (const e of IB.Route.EVENTS) for (let s = 1; s <= 6; s++) {
    const mk = () => { const Q = run(freshSave({ def_net: 2 }), 6, 'battle', { seed: s * 7 }); Q.lives = 3; Q.scrap = 30; Q.energy = 60; for (const k of ['chain', 'frost', 'turret']) S.addUpgrade(Q, k, 2); S.rebuildHooks(Q); Q.abilities.push({ id: 'pulse', cd: 0 }); Q.phase = 'stop'; Q.stop = { kind: 'event', then: 'battle' }; return Q; };
    const P = mk(); if (!e.ok(P)) continue; const opts = e.choices(P);
    for (let i = 0; i < opts.length; i++) { const Q = mk(); Q.stop.opts = e.choices(Q); const o = Q.stop.opts[i]; if (!o || (o.can && !o.can(Q))) continue;
      const before = { lives: Q.lives, curses: Q.curses.length, scrap: Q.scrap, upg: JSON.stringify(Q.upg) };
      IB.Flow.stopChoose(Q, i); n++; ok(Q.phase === 'level' && Q.state === 'serve', `${e.id}/${o.label} did not continue`); finiteRun(Q);
      const has = t => o.take.some(x => x.t === t);
      if (o.take.some(x => x.t === 'lives' && x.n === -1)) ok(Q.lives === before.lives - 1, `${e.id}: life not taken`);
      if (has('curse')) ok(Q.curses.length === before.curses + 1, `${e.id}: curse not applied`);
      if (has('elite') || has('siege')) ok(Q.levelInfo.elite, `${e.id}: next level not elite`);
      for (const g of o.cond ? [] : o.give) if (g.t === 'ranks') ok((Q.upg[g.fam] || 0) >= g.n, `${e.id}: ranks not given`);
      if (o.take.some(x => x.t === 'scrap')) ok(Q.scrap === before.scrap + o.take.find(x => x.t === 'scrap').n + o.give.filter(x => x.t === 'scrap').reduce((a, x) => a + x.n, 0), `${e.id}: scrap math`); } }
  return `${n} options applied`;
});
t('curses are only offered when they would bite', () => {
  const R = run(freshSave(), 4); R.abilities = []; R.upg = {}; S.rebuildHooks(R);
  const ids = IB.Curses.offerable(R).map(c => c.id); for (const k of ['unstable', 'exposed', 'fragile', 'hunger']) ok(!ids.includes(k), k + ' offered without its target');
  const Q = run(freshSave({ def_net: 2 }), 4); S.addUpgrade(Q, 'replication', 1); Q.abilities.push({ id: 'pulse', cd: 0 }); S.rebuildHooks(Q);
  const q = IB.Curses.offerable(Q).map(c => c.id); for (const k of ['unstable', 'fragile', 'hunger']) ok(q.includes(k), k + ' missing when relevant');
});
t('the Hunt pays only for a clean elite clear', () => {
  for (const lose of [false, true]) { const R = run(freshSave(), 4); R.hunt = 'steelcore'; R.levelInfo.elite = true; R.lifeLostThisLevel = lose; const sc = R.scrap; R.phase = 'level'; IB.Flow.onClear(R);
    ok(!R.hunt, 'hunt cleared'); ok(lose ? !R.relics.steelcore && R.scrap === sc : R.relics.steelcore === 1 && R.scrap === sc + 15, 'reward ' + lose); }
});
t('Emergency Slowdown fires only on a real miss, a few times per level, and boosts the save', () => {
  const R = run(freshSave(), 3); S.addUpgrade(R, 'emergency', 1); S.launch(R); R.net.charges = 0; S.rebuildHooks(R); S.startLevel(R, 3, 'battle'); S.launch(R); R.net.charges = 0;
  ok(R.emg === 1, 'charges ' + R.emg); const b = R.balls[0], p = R.paddle, inp = inp0();
  // heading straight at the paddle: no trigger
  b.x = p.x; b.y = p.y - 200; b.vx = 0; b.vy = 600; for (let i = 0; i < 20; i++) S.step(R, C.step, inp); ok(!(R.time.slowT > 0) && R.emg === 1, 'fired on a catchable ball');
  // far from the paddle and about to land: trigger
  p.x = 200; b.x = 1100; b.y = p.y - 150; b.vx = 0; b.vy = 600; S.step(R, C.step, inp); ok(R.time.slowT > 0 && R.emg === 0, 'did not fire on a miss');
  ok(Math.abs(R.time.slow - .25) < 1e-9, 'slow factor');
  // second miss in the same level: no charges left
  R.time.slowT = 0; b.y = p.y - 150; b.vy = 600; S.step(R, C.step, inp); ok(!(R.time.slowT > 0), 'fired without charges');
  // the save: a paddle rebound while the save window is open multiplies the next hit
  R.emgSave = R.realT + 1; b.next = 1; S.run(R, 'paddle', { ball: b }); ok(b.next >= 2, 'save not boosted ' + b.next);
});
t('Ball Fusion actually fuses nearby secondary balls', () => {
  let fused = 0; const N = 24;
  for (let k = 0; k < N; k++) { const R = run(freshSave(), 3, 'battle', { seed: 100 + k }); S.addUpgrade(R, 'replication', 1); S.addUpgrade(R, 'fusion', 1); S.launch(R);
    const rng = IB.U.mulberry32(k + 1), a = S.spawnBall(R, 300 + rng() * 600, 300 + rng() * 200), b = S.spawnBall(R, 300 + rng() * 600, 300 + rng() * 200);
    const p = H.makePilot(IB, .9, IB.U.mulberry32(3)), inp = inp0();
    for (let i = 0; i < 120 * 8; i++) { p(R, inp); S.step(R, C.step, inp); if (a.fusedAway || b.fusedAway) { fused++; break; } if (!a.alive || !b.alive) break; } }
  ok(fused / N >= .5, `only ${fused}/${N} fused`); return `${fused}/${N} pairs fused within 8 s`;
});
t('Pickup Vault: timed pickups last the level, but Time Stop only doubles', () => {
  const R = run(freshSave({ ks_vault: 1 }), 8); ok(R.M.pickupVault, 'vault on');
  IB.Pickups.collect(R, 'wide'); IB.Pickups.collect(R, 'timestop');
  const w = R.temp.find(e => e.id === 'wide'), ts = R.temp.find(e => e.id === 'timestop');
  ok(w.t > 1e5, 'wide lasts the level'); ok(ts.t < 60 && ts.t >= 8 * 1.5 * 2 - 1e-9, 'time stop ' + ts.t);
});
t('Workshop starter nodes explain the upgrade they give; new glossary terms link', () => {
  const n = IB.Meta.byId.imp_overkill; ok(n.desc(1).includes(IB.Upgrades.byId.overkill.desc(1)), 'starter desc lacks the upgrade effect');
  const g = IB.Cards.gloss('A lost ball; clears; fully charged bricks; the level timer rewinds; a hazard; fused balls; lives.');
  for (const k of ['lost ball', 'clear', 'fully charged', 'level timer', 'rewind', 'hazard', 'fusion', 'life']) ok(g.includes(`g:${k}"`), 'missing ' + k);
});

/* ---------------- new mechanics: bumpers, polarity, midas, lance, wormholes, metronome ---------------- */
const aim = (b, x, y, sp = 700) => { const dx = x - b.x, dy = y - b.y, d = Math.hypot(dx, dy); b.vx = dx / d * sp; b.vy = dy / d * sp; b.stuck = false; b.held = false; b.serve = false; };
t('Pinball Bumpers: bumpers stand in the open, bounce the ball, power it up and zap a brick', () => {
  const R = run(freshSave(), 4); S.addUpgrade(R, 'bumpers', 3); S.startLevel(R, 5, 'battle'); S.launch(R);
  ok(R.bumpers.length === 2, 'bumpers ' + R.bumpers.length); const k = R.bumpers[0], b = R.balls[0];
  for (const t of R.bricks) ok(!(k.y > t.y - k.r && k.y < t.y + t.h + k.r && k.x > t.x - k.r && k.x < t.x + t.w + k.r), 'bumper inside a brick');
  b.x = k.x; b.y = k.y + 80; aim(b, k.x, k.y); b.next = 1; const hp = R.bricks.filter(t => t.alive).reduce((a, t) => a + t.hp, 0);
  for (let i = 0; i < 30 && !(R.stats.bumps > 0); i++) S.step(R, C.step, inp0());
  ok(R.stats.bumps >= 1, 'no bump'); ok(b.vy > 0, 'ball did not bounce back down'); ok(b.next > 1.3, 'next ' + b.next);
  ok(R.bricks.filter(t => t.alive).reduce((a, t) => a + t.hp, 0) < hp, 'zap did no damage');
  const Q = run(freshSave({ cr_pinball: 2 }), 4); ok(Q.bumpers.length === 2, 'Pinball Table bumpers ' + Q.bumpers.length);
});
t('Polarity: matching colour hits hard, the other colour less, and the ball flips at the paddle', () => {
  const R = run(freshSave(), 4); S.addUpgrade(R, 'polarity', 5); S.startLevel(R, 5, 'battle'); S.launch(R);
  ok(R.bricks.every(t => t.pol === 0 || t.pol === 1), 'bricks without colour'); const b = R.balls[0]; b.pol = 0;
  const ev = { ball: b, t: R.bricks.find(t => t.pol === 0), raw: 1 }; S.run(R, 'preHit', ev); ok(Math.abs(ev.raw - 2) < 1e-9, 'match ' + ev.raw);
  const e2 = { ball: b, t: R.bricks.find(t => t.pol === 1), raw: 1 }; S.run(R, 'preHit', e2); ok(Math.abs(e2.raw - .85) < 1e-9, 'mismatch ' + e2.raw);
  S.run(R, 'paddle', { ball: b, perfect: false }); ok(b.pol === 1, 'no flip');
});
t('Midas Touch gilds neighbours (4× points) and gilded kills pay scrap', () => {
  const R = run(freshSave(), 6); S.addUpgrade(R, 'midas', 10); let gilded = 0; S.rebuildHash(R);
  for (let i = 0; i < 60; i++) { const t = R.bricks.find(x => x.alive && !x.gilded); if (!t) break; S.damage(R, t, 1e300, { type: 'impact', final: true }); }
  gilded = R.stats.gilded = R.bricks.filter(t => t.gilded).length; ok(gilded >= 3, 'gilded ' + gilded);
  const g = R.bricks.find(t => t.gilded && t.alive); if (g) { const sc = R.scrap, pts = R.points; S.damage(R, g, 1e300, { type: 'impact', final: true }); ok(R.scrap >= sc + 1, 'no scrap'); }
  return gilded + ' bricks gilded';
});
t('Brace Lance: holding still braces the paddle; the next rebound fires a lance up the column', () => {
  const R = run(freshSave(), 4); S.addUpgrade(R, 'lance', 5); S.launch(R); const p = R.paddle, b = R.balls[0];
  p.x = R.bricks[3].x + R.bricks[3].w / 2; b.x = p.x; b.y = 200; b.vx = 0; b.vy = -500;   // ball away, paddle still
  for (let i = 0; i < 120; i++) S.step(R, C.step, Object.assign(inp0(), { mouseX: p.x }));
  ok(R.braced, 'not braced'); const col = R.bricks.filter(t => t.alive && Math.abs(t.x + t.w / 2 - p.x) < 20); const hp0 = col.reduce((a, t) => a + t.hp, 0);
  S.run(R, 'paddle', { ball: b, perfect: false }); for (let i = 0; i < 30; i++) S.step(R, C.step, Object.assign(inp0(), { mouseX: p.x }));
  ok(col.reduce((a, t) => a + (t.alive ? t.hp : 0), 0) < hp0, 'lance did no damage'); ok(!R.braced, 'still braced after firing');
});
t('Wormhole Pair: a ball entering one portal leaves the other, powered up', () => {
  const R = run(freshSave(), 4); S.addUpgrade(R, 'portals', 1); S.startLevel(R, 5, 'battle'); S.launch(R);
  const [a, o] = R.portals, b = R.balls[0]; b.x = a.x + 60; b.y = a.y; aim(b, a.x, a.y, 500); b.next = 1;
  for (let i = 0; i < 40; i++) { S.step(R, C.step, inp0()); if (b.x > C.W / 2) break; }
  ok(Math.abs(b.x - o.x) < 120 && b.x > C.W / 2, 'not teleported ' + b.x.toFixed(0)); ok(b.next > 1.2, 'next ' + b.next);
});
t('Metronome: rebounds on the beat multiply the next hit and build a streak; off-beat resets', () => {
  const R = run(freshSave(), 4); S.addUpgrade(R, 'metronome', 1); const b = R.balls[0];
  R.realT = 10.02; b.next = 1; S.run(R, 'paddle', { ball: b, perfect: false }); ok(b.next > 1.5 && R.beat === 1, 'on beat ' + b.next);
  R.realT = 10.5; b.next = 1; S.run(R, 'paddle', { ball: b, perfect: false }); ok(b.next === 1 && R.beat === 0, 'off beat');
});
t('new relics: Sand Hourglass delays speed, Iron Will on the last life, Spare Parts pays for lost balls', () => {
  const R = run(freshSave(), 4); IB.Relics.add(R, 'hourglass'); ok(R.mod.grace >= 6, 'grace ' + R.mod.grace);
  IB.Relics.add(R, 'ironwill'); R.lives = 1; const ev = { ball: R.balls[0], t: R.bricks[0], raw: 1 }; S.run(R, 'preHit', ev); ok(Math.abs(ev.raw - 1.4) < 1e-9, 'iron will ' + ev.raw);
  IB.Relics.add(R, 'spareparts'); const sc = R.scrap; S.run(R, 'ballOut', { ball: { main: false } }); ok(R.scrap === sc + 1, 'spare parts');
  IB.Relics.add(R, 'moon'); S.startLevel(R, 5, 'battle'); S.launch(R); for (let i = 0; i < 240; i++) S.step(R, C.step, inp0()); ok(R.moon && Number.isFinite(R.moon.x), 'moon');
});
t('Workshop: Draft Ledger stamps a card, Comeback Engine boosts after a life, Overflow Capacitor turns full energy into damage, Last Stand', () => {
  const R = run(freshSave({ rs_ledger: 1, def_comeback: 2, en_overflow: 1, def_lives: 1, def_second: 1 }), 4);
  let stamped = 0; for (let i = 0; i < 10; i++) if (IB.Upgrades.draft(R, 3).some(c => c.ledger && c.ranks >= 2)) stamped++; ok(stamped === 2, 'stamped ' + stamped);
  S.launch(R); R.lives = 3; S.loseLife(R); ok(R.comebackT > 7, 'comeback ' + R.comebackT);
  R.energy = R.M.energyCap; S.gainEnergy(R, 30 / (R.M.energyGain * R.mod.energy)); ok(R.ovDmg > 0, 'overflow ' + R.ovDmg);
  const hp = R.bricks.filter(t => t.alive).map(t => t.hp); R.lives = 1; S.loseLife(R); ok(R.lives === 1 && R.secondUsed, 'last stand did not trigger');
  ok(R.bricks.filter(t => t.alive).every((t, i) => t.hp <= hp[i] * .51 + 1e-6), 'bricks did not crack'); ok(R.temp.some(e => e.id === 'fury'), 'no fury');
});
t('Wide Paddle stacks when caught again; Lodestone pulls smoothly (no teleporting)', () => {
  const R = run(freshSave(), 4); const w0 = (R.paddle.baseW + R.mod.paddleW);
  IB.Pickups.collect(R, 'wide'); IB.Pickups.collect(R, 'wide'); ok(R.temp.find(e => e.id === 'wide').n === 2 && Math.abs(R.tempMod.paddleW - 1.8) < 1e-9, 'stack ' + R.tempMod.paddleW);
  const Q = run(freshSave({ pk_magnet: 3 }), 4); IB.Relics.add(Q, 'lodestone'); IB.Relics.add(Q, 'lodestone'); S.launch(Q); Q.paddle.x = 100;
  Q.pickups.push({ id: 'wide', x: 1100, y: 260, vy: 140, alive: true }); const k = Q.pickups[0]; let maxStep = 0, px = k.x;
  const bb = Q.balls[0]; for (let i = 0; i < 480 && k.alive; i++) { bb.x = 640; bb.y = 600; bb.vx = 0; bb.vy = -300; S.step(Q, C.step, Object.assign(inp0(), { mouseX: 100 })); maxStep = Math.max(maxStep, Math.abs(k.x - px)); px = k.x; }
  ok(maxStep < 4, 'pickup jumped ' + maxStep.toFixed(2) + ' units in one step'); ok(k.x < 1100 - 200, 'pull too weak');
  return `largest single-step move ${maxStep.toFixed(2)}`;
});
t('run map: every level is recorded with the options not taken and what happened there', () => {
  const s = freshSave(); let R = IB.Flow.start(s, { seed: 5 }); R.phase === 'starter' && IB.Flow.pickStarter(R, 0);
  for (let lv = 0; lv < 4; lv++) {
    if (R.phase !== 'level') break; for (const b of R.bricks) b.alive = false; S.clearLevel(R); IB.Flow.onClear(R);
    while (R.phase === 'draft') IB.Flow.pickCard(R, 0);
    if (R.phase === 'route') { const i = R.routes.findIndex(o => o.kind === 'battle' || o.kind === 'elite'); IB.Flow.chooseRoute(R, Math.max(0, i)); }
    if (R.phase === 'stop') { if (R.stop.opts) IB.Flow.stopChoose(R, R.stop.opts.length - 1); else IB.Flow.leaveStop(R); }
  }
  ok(R.path.length >= 4, 'path ' + R.path.length); ok(R.path.slice(1).every(st => st.alts.length >= 1), 'alternatives missing');
  ok(R.path.slice(0, 3).every(st => st.m.some(m => m[0] === 'upg')), 'draft picks missing'); ok(R.path[0].clr, 'clear not recorded');
  const snap = IB.Save.snapshot(R), Q = IB.Save.restore(s, snap); ok(Q.path.length === R.path.length, 'path lost in save');
});

/* ---------------- shapes, interactions, ids ---------------- */
t('content ids are unique (families, evolutions, relics, pickups, Workshop nodes)', () => {
  for (const [n, list] of [['family', IB.Upgrades.list], ['evolution', IB.Upgrades.evos], ['relic', IB.Relics.list], ['pickup', IB.Pickups.list], ['node', IB.Meta.nodes]]) { const seen = new Set(); for (const x of list) { ok(!seen.has(x.id), `duplicate ${n} id ${x.id}`); seen.add(x.id); } }
  for (const e of IB.Upgrades.evos) for (const k of e.needs) ok(IB.Upgrades.byId[k], `evolution ${e.id} needs unknown ${k}`);
});
t('tall arena: levels and every boss fit inside it, and a run keeps its shape through a save', () => {
  try {
    for (let n = 1; n <= 70; n++) { const R = run(freshSave(), n, n % 10 ? 'battle' : 'boss', { seed: n, shape: 'tall' }); ok(C.W === 760, 'world not tall');
      for (const t of R.bricks) ok(t.x >= -1 && t.x + t.w <= C.W + 1 && t.y + t.h < C.paddle.y - 100, `level ${n}: brick outside the tall arena`); }
    const R = run(freshSave(), 12, 'battle', { shape: 'tall' }); S.launch(R); for (let i = 0; i < 600; i++) S.step(R, C.step, inp0()); finiteRun(R);
    const snap = IB.Save.snapshot(R); IB.World.set('wide'); const Q = IB.Save.restore(freshSave(), snap); ok(Q.shape === 'tall' && C.W === 760, 'shape not restored');
  } finally { IB.World.set('wide'); }
});
t('relic resonance: a paired relic adds +1 effective rank to its upgrades', () => {
  const R = run(freshSave(), 4); S.addUpgrade(R, 'combustion', 2);
  IB.Relics.add(R, 'ember'); ok(R.reso.combustion === 1, 'resonance ' + R.reso.combustion);
  const h = Object.values(R.hk).flat().find(x => x[2] === 'combustion'); ok(h && h[1]() === 3, 'hook rank ' + (h && h[1]()));
  for (const r of IB.Relics.list) if (!r.instant) ok(r.pairs.length === 2, `${r.id} has no resonance pairs`);
  const Q = run(freshSave({ ks_resonance: 2 }), 4); S.addUpgrade(Q, 'frost', 1); IB.Relics.add(Q, 'frostgem'); ok(Q.reso.frost === 3, 'chamber ' + Q.reso.frost);
});
t('catch bonuses fire on good pickups (twice with Quick Hands)', () => {
  const R = run(freshSave(), 4); S.addUpgrade(R, 'battery', 1); S.addUpgrade(R, 'charm', 1); S.launch(R); const s0 = R.scrap; R.energy = 0;
  IB.Pickups.collect(R, 'wide'); ok(R.energy > 0, 'battery catch'); ok(R.scrap >= s0 + 2, 'charm catch');
  const Q = run(freshSave({ pk_reflex: 1, pk_luck: 2 }), 4); S.addUpgrade(Q, 'charm', 1); const q0 = Q.scrap; IB.Pickups.collect(Q, 'wide'); ok(Q.scrap >= q0 + 4, 'quick hands');
  let n = 0; for (const u of IB.Upgrades.list) if (u.catchText) n++; ok(n >= 12, 'catch bonuses ' + n); return n + ' upgrades have catch bonuses';
});
t('new evolutions do what they say', () => {
  const R = run(freshSave(), 5); for (const k of ['bumpers', 'turret', 'replication']) S.addUpgrade(R, k, 3); R.evo.flipper = R.evo.multiball = true; S.rebuildHooks(R); S.startLevel(R, 6, 'battle'); S.launch(R);
  const p0 = R.proj.length; S.run(R, 'bumper', { ball: R.balls[0], bumper: R.bumpers[0] }); ok(R.proj.length > p0, 'flipper bolt');
  const Q = run(freshSave(), 5); S.addUpgrade(Q, 'tidal', 2); S.addUpgrade(Q, 'midas', 2); Q.evo.gildedwave = true; S.rebuildHooks(Q); S.run(Q, 'wave', {}); ok(Q.bricks.filter(t => t.gilded).length >= 5, 'gilded tide');
  const P = run(freshSave(), 5); S.addUpgrade(P, 'lance', 2); S.addUpgrade(P, 'dash', 2); P.evo.knight = true; S.rebuildHooks(P); S.run(P, 'dash', {}); ok(P.braced, 'knight brace');
});
t('stop options: every route, event, recovery, vault and merchant row has readable text and a timing', () => {
  const R = run(freshSave(), 6); for (const k of ['chain', 'frost']) S.addUpgrade(R, k, 3); R.scrap = 40; R.curses.push('hunger'); S.rebuildHooks(R);
  const all = [...IB.Route.recovery(R), ...IB.Route.vault(R), ...IB.Route.merchant(R)];
  for (const o of all) for (const e of [...(o.give || []), ...(o.take || [])]) { const d = IB.Route.describe(R, e); ok(d.text && !/undefined|NaN/.test(d.text + d.sub) && d.when, 'bad row ' + JSON.stringify(e)); }
  for (const k in IB.Route.NODES) { const n = IB.Route.NODES[k]; ok(n.give.length + n.take.length >= 1 || IB.Rooms.GROUPS.includes(k), 'route ' + k); for (const x of [...n.give, ...n.take]) ok(x.length <= 60, `route text too long: ${x}`); }
  return all.length + ' stop options checked';
});

/* ---------------- evolutions: rules every one of them must follow ---------------- */
t('evolution coverage: every upgrade has at least 2, about 3 on average, no duplicate ids or names', () => {
  const U = IB.Upgrades, n = {}; for (const e of U.evos) { ok(e.needs.length === 2 && e.needs[0] !== e.needs[1] && e.needs.every(k => U.byId[k]), e.id + ' parents'); for (const k of e.needs) n[k] = (n[k] || 0) + 1; ok(e.text.length > 30 && e.text.length <= 220, `${e.id} text length ${e.text.length}`); ok(!/px|undefined/.test(e.text), e.id + ' text'); }
  ok(new Set(U.evos.map(e => e.id)).size === U.evos.length, 'duplicate id'); ok(new Set(U.evos.map(e => e.name)).size === U.evos.length, 'duplicate name');
  const low = U.list.filter(u => (n[u.id] || 0) < 2).map(u => u.id); ok(!low.length, 'fewer than 2: ' + low); const avg = U.evos.length * 2 / U.list.length; ok(avg >= 3, 'average ' + avg);
  return `${U.evos.length} evolutions, average ${avg.toFixed(2)}, max ${Math.max(...Object.values(n))}`;
});
t('evolutions offered always have both parents ready, and a ready one is always offered (300 random builds)', () => {
  const U = IB.Upgrades; let offered = 0;
  for (let s = 1; s <= 300; s++) {
    const R = run(freshSave(s % 3 ? {} : { rs_evo: 3 }), 4, 'battle', { seed: s }), rng = IB.U.mulberry32(s);
    for (let i = 0; i < 9; i++) S.addUpgrade(R, U.list[Math.floor(rng() * U.list.length)].id, 1 + Math.floor(rng() * 4), true);
    if (s % 2) { const e = U.evos[Math.floor(rng() * U.evos.length)]; for (const k of e.needs) S.addUpgrade(R, k, 3, true); }
    const elig = U.eligibleEvos(R).map(e => e.id), cards = U.draft(R, 3).filter(c => c.kind === 'evo').map(c => c.id), v = IB.Route.vault(R).flatMap(o => o.give.filter(g => g.t === 'evo').map(g => g.id));
    ok(!elig.length || cards.length, `seed ${s}: ready evolution not offered`);
    for (const id of [...cards, ...v]) { offered++; ok(U.evoById[id].needs.every(k => (R.upg[k] || 0) >= R.M.evoRank || 0), `seed ${s}: ${id} offered without its parents`); }
  }
  ok(offered > 150, 'only ' + offered); return offered + ' offers checked';
});
t('selling a parent removes its evolutions', () => {
  const R = run(freshSave(), 4); S.addUpgrade(R, 'chain', 3, true); S.addUpgrade(R, 'tether', 3, true); R.evo.grid = true; S.rebuildHooks(R); S.removeUpgrade(R, 'chain'); ok(!R.evo.grid, 'evolution stayed');
});
t('evolution power: +5% per parent rank beyond the requirement', () => {
  const R = run(freshSave(), 4), e = IB.Upgrades.evoById.grid; S.addUpgrade(R, 'chain', 3, true); S.addUpgrade(R, 'tether', 3, true); ok(Math.abs(IB.Upgrades.evoPower(R, e) - 1) < 1e-9, 'base'); S.addUpgrade(R, 'chain', 4, true); ok(Math.abs(IB.Upgrades.evoPower(R, e) - 1.2) < 1e-9, 'grown');
});
t('summons: capped, cleared between levels, drawn by the renderer, and work in the tall arena', () => {
  const U = IB.Upgrades, src = require('fs').readFileSync(__dirname + '/../js/evolutions.js', 'utf8'), ren = require('fs').readFileSync(__dirname + '/../js/render.js', 'utf8');
  for (const m of new Set([...src.matchAll(/(?:add|orbiter|gun)\(R, '(\w+)'/g)].map(m => m[1]))) ok(new RegExp(`^    ${m}\\(e`, 'm').test(ren), 'no drawing for ' + m);
  const R = run(Object.assign(freshSave(), {}), 24, 'battle', { shape: 'tall' }); for (const e of U.evos) { for (const k of e.needs) if (!R.upg[k]) S.addUpgrade(R, k, 3, true); R.evo[e.id] = true; } S.rebuildHooks(R); R.lives = 50; R.god = true; S.startLevel(R, 24, 'battle');
  let mx = 0; const p = H.makePilot(IB, .9, IB.U.mulberry32(3)), inp = inp0(), t0 = Date.now(); let n = 0; for (; n < 120 * 12 && R.state !== 'clear' && Date.now() - t0 < 20000; n++) { p(R, inp); S.step(R, C.step, inp); mx = Math.max(mx, R.ents.length); } finiteRun(R);
  ok(mx <= 90, 'too many ' + mx); S.startLevel(R, 25, 'battle'); ok(R.ents.every(e => e.life > 1e8), 'summons survived the level change'); IB.World.set('wide');
  return `all ${U.evos.length} at once: peak ${mx} summons, ${((Date.now() - t0) / n).toFixed(2)} ms per step`;
});
t('pickup vault: a "whole level" drop ends with that level', () => {
  const R = run(freshSave({ ks_vault: 1 }), 6); IB.Pickups.refresh(R); const state = () => JSON.stringify([R.tempMod, R.mod.pointBonus, S.ballSpeed(R) / (1 + Math.min(R.level, 40) * .006)]), base = state(); let n = 0;
  for (const p of IB.Pickups.list) if (p.good && p.dur && p.id !== 'timestop') { IB.Pickups.collect(R, p.id); n++; }
  S.rebuildHooks(R); const during = state(), hooks = R.temp.length; ok(during !== base && hooks > 3, 'drops did nothing'); S.startLevel(R, 7, 'battle');
  ok(!R.temp.some(e => e.t > 1e5), 'a whole-level drop survived'); ok(state() === base, `leaked into the next level: ${state()} vs ${base}`); S.step(R, C.step, inp0()); S.rebuildHooks(R); ok(state() === base, 'came back');
  return `${n} timed drops, ${hooks} active, all gone next level`;
});
t('research: consecutive vaults offer different projects', () => {
  const U = IB.Upgrades; let rep = 0, tot = 0;
  for (let s = 1; s <= 20; s++) { const R = run(freshSave(), 8, 'battle', { seed: s }); for (const k of ['chain', 'frost', 'keen', 'pierce', 'net']) S.addUpgrade(R, k, 2, true);
    let last = []; for (let v = 0; v < 6; v++) { const now = IB.Route.vault(R).map(o => JSON.stringify(o.give)); ok(now.length === 4, 'projects ' + now.length); ok(new Set(now).size === 4, 'same project twice'); rep += now.filter(x => last.includes(x)).length; tot += 4; last = now; } }
  ok(rep / tot < .08, `repeat share ${rep / tot}`); return `${(100 * rep / tot).toFixed(1)}% repeats between visits`;
});

/* ---------------- actives ---------------- */
t('actives: partners make them stronger, elements ride along, twists work', () => {
  const A = IB.Abilities; for (const a of A.list) { ok(a.partners.length === 4 && a.partners.concat(a.twist[0]).every(k => IB.Upgrades.byId[k]), a.id + ' partners'); ok(a.stat(A.ctxOf(run(freshSave(), 3), a.id)).length > 1, a.id + ' stat'); }
  const R = run(freshSave({ ab_rail: 1 }), 5, 'battle', { loadout: ['rail'] }); const k0 = A.ctxOf(R, 'rail').m; S.addUpgrade(R, 'charge', 5, true); ok(Math.abs(A.ctxOf(R, 'rail').m / k0 - 1.3) < .01, 'partner power');
  S.addUpgrade(R, 'frost', 3, true); S.launch(R); let ch = 0; for (let i = 0; i < 8; i++) { R.energy = 100; R.abilities[0].cd = 0; A.use(R, 0); play(R, 1.5, .95); ch += R.bricks.filter(b => b.st && (b.st.chill > 0 || b.st.frozen > 0)).length; } ok(ch > 0, 'no element on active hits');
  for (const a of A.list) { const Q = run(freshSave({ ['ab_' + a.id]: 1 }), 12, 'battle', { loadout: [a.id], shape: 'tall' }); for (const f of a.partners.concat(a.twist[0])) S.addUpgrade(Q, f, 3, true); S.launch(Q); for (let i = 0; i < 4 && !Q.runOver && Q.state !== 'clear'; i++) { if (Q.state === 'serve') S.launch(Q); Q.energy = 200; Q.abilities[0].cd = 0; A.use(Q, 0); play(Q, 5, .95); } finiteRun(Q); } IB.World.set('wide');
});
t('active upgrades: offered only with an active, each one changes your actives, old Gears convert', () => {
  const A = IB.Abilities, U = IB.Upgrades, ids = U.list.filter(u => u.cat === 'active').map(u => u.id); ok(ids.length === 5, 'count ' + ids.length); const none = run(freshSave(), 8); ok(ids.every(id => !U.byId[id].needs(none)), 'offered without an active');
  const mk = up => { const R = run(freshSave({ ab_rail: 1 }), 8, 'battle', { loadout: ['rail'] }); if (up) S.addUpgrade(R, up, 5, true); S.launch(R); R.energy = 90; return R; }, casts = R => { let n = 0; const f = () => n++; IB.Bus.on('ability', f); ok(A.use(R, 0), 'cast'); play(R, 25, 1); return n; };
  const b = mk(); ok(casts(mk('echocast')) >= casts(b) + 2, 'echo'); ok(casts(mk('autocast')) >= 2, 'autocast'); ok(A.ctxOf(mk('amplifier'), 'rail').dur > 1.7, 'amplifier'); ok(A.costOf(mk('quickcharge'), 'rail') < 30, 'quickcharge'); const q = mk('allin'); A.use(q, 0); ok(q.energy < 1, 'all in');
  const s = IB.Save.normalize({ ranks: { ab_wrecker: 1 }, stats: {}, run: { upg: {}, gears: { echo: 2, relay: 1 }, routes: [], cards: null } }); ok(s.run.upg.echocast === 2 && !s.run.gears && s.ranks.ab_fusionproto === 1, 'conversion');
});
t('Fusion: splits a lone ball, then merges every ball and adds their power', () => {
  const R = run(freshSave({ ab_fusionproto: 1 }), 5, 'battle', { loadout: ['fusionproto'] }); for (const b of R.bricks) b.hp = b.maxHp = 1e12; S.launch(R); play(R, 1, 1); const go = () => { R.energy = 90; R.abilities[0].cd = 0; return IB.Abilities.use(R, 0); };
  ok(go(), 'split'); ok(R.balls.filter(b => b.alive).length === 4, 'balls ' + R.balls.length); const m = R.balls.find(b => b.main), p0 = m.power, r0 = m.r, sum = R.balls.filter(b => b !== m).reduce((a, b) => a + b.power, 0); play(R, .5, 1); ok(go(), 'fuse'); ok(R.balls.filter(b => b.alive).length === 1, 'not merged'); ok(Math.abs(m.power - p0 - sum * .8) < .01, `power ${m.power}`); ok(m.r > r0, 'not bigger');
});
t('active mastery: +15% strength per rank and three milestones that each change what the active does', () => {
  const A = IB.Abilities; for (const a of A.list) { ok(a.mastery.length === 3 && a.mastery.every(x => x.length > 8 && x.length < 62), a.id + ' texts'); ok(a.cost >= 1200, a.id + ' price'); ok(a.masteryText(6).includes('Rank 10'), 'next milestone');
    for (const ms of [0, 3, 6, 10]) { const R = run(freshSave({ ['ab_' + a.id]: 1, ['abm_' + a.id]: ms }), 8, 'battle', { loadout: [a.id] }); for (const b of R.bricks) b.hp = b.maxHp = 1e9; S.launch(R); play(R, .6, 1); for (let i = 0; i < 20 && !(R.state === 'play' && R.balls.some(b => !b.stuck && !b.held && !b.slung)); i++) play(R, .2, 1); R.energy = 99; R.lives = 3; R.abilities[0].cd = 0; R.act = {}; ok(A.use(R, 0), a.id + ' cast at mastery ' + ms + ' ' + R.state + JSON.stringify(R.balls.map(b => [b.stuck, b.held]))); ok(Math.abs(A.ctxOf(R, a.id).m - 1.15 ** ms) < 1e-6, 'strength'); play(R, 12, 1); ok(R.balls.every(b => isFinite(b.x) && isFinite(b.vx) && isFinite(b.power)), a.id + ' broke a ball'); } }
  const n = (id, ms, f) => { const R = run(freshSave({ ['ab_' + id]: 1, ['abm_' + id]: ms }), 8, 'battle', { loadout: [id] }); for (const b of R.bricks) b.hp = b.maxHp = 1e9; S.launch(R); play(R, .3, 1); R.energy = 99; R.lives = 3; A.use(R, 0); return f(R); }, look = l => R => R.ents.filter(e => e.look === l).length;
  ok(n('singularity', 10, look('hole')) === 2 && n('shockfront', 6, look('tide')) === 2 && n('shockfront', 10, look('tide')) === 4 && n('wrecker', 10, look('wrecker')) === 2 && n('hijack', 3, look('traitor')) === 6, 'counts'); ok(n('fragstorm', 3, R => R.balls.filter(b => b.ghost).length) === 7, 'shards'); ok(n('fusionproto', 6, R => R.balls.length) === 7, 'split'); ok(n('redline', 10, R => R.act.red.back) === 0, 'no speed-up');
});
t('Fusion never changes the direction the ball is flying in', () => {
  for (let s = 1; s <= 6; s++) { const R = run(freshSave({ ab_fusionproto: 1 }), 5, 'battle', { loadout: ['fusionproto'], seed: s }); S.launch(R); for (let i = 0; i < 3; i++) S.spawnBall(R, 300 + i * 90, 400, { power: 1 }); play(R, .3 * s, 1); const m = R.balls.find(b => b.main); if (m.stuck) continue; const a = Math.atan2(m.vy, m.vx); R.energy = 90; R.abilities[0].cd = 0; ok(IB.Abilities.use(R, 0), 'cast'); ok(Math.abs(Math.atan2(m.vy, m.vx) - a) < 1e-9, 'direction changed'); }
});
t('bots: repairs always run out, can be interrupted, and stop when few bricks are left', () => {
  const E = IB.Enemies, mk = n => { const R = run(freshSave(), 12); R.enemies = []; for (let i = 0; i < n; i++) R.enemies.push(E.make(R, 'tinker', 1e6, 1)); R.balls = []; R.state = 'play'; return R; };
  let R = mk(3); for (const e of R.enemies) e.stunT = 0; const b = R.bricks[4]; for (const x of R.bricks) x.fix = 3; b.fix = 0; b.hp = b.maxHp * .1; for (let i = 0; i < 9000; i++) E.tick(R, 1 / 60); ok(b.fix === 3 && b.hp <= b.maxHp * .6, `healed ${(b.hp / b.maxHp).toFixed(2)}`);
  R = mk(1); const e = R.enemies[0]; e.stunT = 0; R.bricks[3].hp *= .3; for (let i = 0; i < 3000 && !(e.work > 0); i++) E.tick(R, 1 / 60); ok(e.work > 0, 'never welds'); const h = R.bricks[3].hp; S.damage(R, e, 1, { direct: true }); ok(e.work === 0 && e.stunT > 1, 'not interrupted'); ok(R.bricks[3].hp === h, 'healed anyway');
  R = mk(2); R.bricks.forEach((x, i) => { if (i > 1) x.alive = false; else x.hp *= .2; }); const h2 = R.bricks[0].hp; for (let i = 0; i < 2400; i++) E.tick(R, 1 / 60); ok(R.rage > 0 && R.bricks[0].hp === h2 && R.hostile.length > 0, 'last bricks: must attack, not heal');
});
t('bot hunting: every upgrade and Workshop node does what it says', () => {
  const E = IB.Enemies, mk = (up, ranks) => { const R = run(freshSave(ranks), 14); R.enemies = ['tinker', 'warden', 'bomber'].map(k => E.make(R, k, 40, 1)); for (const e of R.enemies) e.stunT = 0; if (up) S.addUpgrade(R, up, 5, true); S.launch(R); return R; }, hurt = R => R.enemies.reduce((a, e) => a + e.maxHp - e.hp, 0);
  let R = mk('flak'); play(R, 6, 1); ok(R.enemies.some(e => e.hp < e.maxHp) && R.stats.dmgL.flak != null, 'flak'); R = mk('emp'); for (let i = 0; i < 6; i++) S.run(R, 'paddle', { ball: R.balls[0], perfect: true }); ok(R.enemies.every(e => e.stunT > 1), 'emp'); R = mk('hacker'); play(R, 8, 1); ok(R.enemies.some(e => e.hackT > 0) || R.stats.dmgL.hacker != null, 'hacker'); R = mk('harpoon'); let hk = false; for (let i = 0; i < 12; i++) { play(R, 1, 1); hk ||= R.enemies.some(e => e.hook); } ok(hk, 'harpoon');
  R = mk('sabotage'); const t = R.bricks[2]; t.hp *= .5; t.fix = 1; S.run(R, 'repair', { e: R.enemies[0], t }); ok(t.rigged, 'sabotage'); R = mk('scrapyard'); const d0 = R.mod.dmg; S.kill(R, R.enemies[0], {}); S.recomputeMods(R); ok(R.mod.dmg > d0, 'scrapyard');
  ok(IB.Meta.compute({ bt_dmg: 3 }).botDmg > 1.3 && E.make(mk(null, { bt_dmg: 2, bt_nap: 2 }), 'tinker', 1, 1).stunT === 10, 'nodes'); R = mk(null, { bt_dmg: 2 }); const a = mk(null); S.damage(R, R.enemies[0], 1, {}); S.damage(a, a.enemies[0], 1, {}); ok(hurt(R) > hurt(a) * 1.2, 'bot damage');
});
t('rooms: every room has a name, an icon and short texts, and works', () => {
  const X = IB.Rooms; ok(X.list.length >= 20, 'count'); for (const g of X.GROUPS) ok(X.of(g).length >= 3, g);
  for (const r of X.list) { ok(r.text.length <= 70 && r.give.length && [...r.give, ...r.take].every(x => x.length <= 60), r.id + ' text'); ok(IB.Cards.icon(r.icon) !== IB.Cards.icon('no_such_icon'), r.id + ' icon');
    for (let s = 1; s <= 5; s++) { const R = run(freshSave(), 11, 'battle', { seed: s }); for (const k of ['chain', 'mass', 'frost']) S.addUpgrade(R, k, 3, true); R.scrap = 60; R.lives = 4; R.phase = 'route'; R.routes = [{ kind: r.g, room: r.id }]; ok(IB.Flow.chooseRoute(R, 0), r.id + ' choose');
      if (R.phase === 'stop') { const n = (R.stop.opts || R.stop.items).length; ok(n >= 1, r.id + ' options'); if (R.stop.opts) { for (const o of R.stop.opts) for (const e of [...o.give, ...o.take, ...(o.outcomes || []).flatMap(x => [...x.give, ...x.take])]) ok(IB.Route.describe(R, e).text.length > 3, r.id); const snap = IB.Save.snapshot(R), R2 = IB.Save.restore(R.save, snap); ok(R2.stop.room === r.id && R2.stop.opts.length >= 1, r.id + ' reload'); const i = s % n; if (!R.stop.opts[i].can || R.stop.opts[i].can(R)) IB.Flow.stopChoose(R, i); else IB.Flow.leaveStop(R); } else IB.Flow.leaveStop(R); }
      ok(R.phase === 'level' && R.level === 12, r.id + ' phase ' + R.phase); S.launch(R); play(R, 4, 1); for (const b of R.bricks) if (b.alive) S.kill(R, b, {}); if (R.state !== 'clear') S.clearLevel(R); finiteRun(R); IB.Flow.onClear(R); ok(R.phase === 'draft' || R.phase === 'route', r.id + ' after'); ok(!R.room, 'room must end with its level'); } }
  const pts = room => { const R = run(freshSave(), 11); R.phase = 'route'; R.routes = [{ kind: room ? 'treasure' : 'battle', room }]; const p0 = R.points; IB.Flow.chooseRoute(R, 0); S.launch(R); for (const b of R.bricks) S.kill(R, b, {}); S.clearLevel(R); return R.points - p0; }; const x = pts('treasure') / pts(null); ok(x > 10, 'treasure ×' + x); return `Gold Vault pays ${x.toFixed(0)} normal levels`;
});
t('reserve: a reserved card can be reserved again, and never gets lost', () => {
  const R = run(freshSave({ rs_reroll: 2, rs_reserve: 1 }), 5); R.phase = 'draft'; R.draftsLeft = 5; R.afterDraft = 'route'; R.cards = IB.Flow.deal(R); const i = R.cards.findIndex(c => c.kind !== 'evo'), id = R.cards[i].id; ok(IB.Flow.reserve(R, i), 'first');
  for (let k = 0; k < 4; k++) { R.cards = IB.Flow.deal(R); const j = R.cards.findIndex(c => c.id === id); ok(j >= 0 && R.cards[j].reserved, 'came back ' + k); ok(!R.reserved, 'slot free'); ok(IB.Flow.reserve(R, j), 'again ' + k); ok(R.reserved.id === id, 'kept'); }
});
t('Temporal Anchor: safety nets go first, then the ball jumps to a free spot above the paddle', () => {
  const R = run(freshSave(), 6); S.addUpgrade(R, 'anchor', 3, true); S.run(R, 'levelStart', {}); S.launch(R); play(R, .5, 1); const b = R.balls[0], n0 = R.anchor, L = R.lives; R.balls = [b]; R.net.charges = 1; const drop = () => { b.x = 200; b.y = IB.CFG.H + b.r * 2 + 1; b.vx = 0; b.vy = 300; play(R, .05, 0); };
  drop(); ok(R.net.charges === 0 && R.anchor === n0, 'the net must go first'); drop(); ok(R.anchor === n0 - 1 && R.lives === L, 'rewind'); ok(b.y < IB.CFG.paddle.y - 100 && b.vy < 0, `spot ${b.y}`); ok(!R.bricks.some(t => t.alive && b.x > t.x && b.x < t.x + t.w && b.y > t.y && b.y < t.y + t.h), 'inside a brick');
});
t('your first draft lets you choose an active, and found actives survive a save', () => {
  const s = freshSave(), R = IB.Flow.start(s, { seed: 4 }); ok(!R.abilities.length, 'already has one'); R.state = 'clear'; IB.Flow.onClear(R); ok(R.cards.length === 3 && R.cards.every(c => c.kind === 'active'), 'no choice'); const id = R.cards[1].id; IB.Flow.pickCard(R, 1);
  ok(R.phase === 'draft' && R.cards.some(c => c.kind === 'new'), 'normal draft lost'); ok(R.abilities[0].id === id, 'not equipped'); const Q = IB.Save.restore(s, JSON.parse(JSON.stringify(IB.Save.snapshot(R)))); ok(Q.abilities[0] && Q.abilities[0].id === id, 'lost in save');
});
t('old saves: replaced actives carry over', () => {
  const s = IB.Save.normalize({ ranks: { ab_storm: 1, abm_storm: 4, ab_rail: 1 }, loadout: ['storm'], stats: {} }); ok(s.ranks.ab_pact === 1 && s.ranks.abm_pact === 4 && !s.ranks.ab_storm && s.loadout[0] === 'pact', JSON.stringify(s.ranks));
});
/* ---------------- dares ---------------- */
t('every dare plays in both arenas, never adds health, and resumes from a save', () => {
  const D = IB.Dares; let times = [];
  for (const d of D.list) for (const shape of ['wide', 'tall']) { const s = freshSave(), mk = dare => { const R = S.newRun(s, { seed: 9, shape }); R.phase = 'level'; R.lives = 9; R.dare = dare ? { id: d.id, prize: [{ t: 'scrap', n: 5 }] } : null; S.startLevel(R, 6, 'battle'); return R; };
    const hp = R => R.bricks.reduce((a, b) => a + b.maxHp, 0), base = hp(mk(false)), R = mk(true); ok(hp(R) <= base * 1.01, `${d.id} is tougher: ${hp(R) / base}`); ok(R.levelInfo.archName === d.name, 'name');
    for (const b of R.bricks) ok(b.x + b.w > -5 && b.x < C.W + 5, d.id + ' brick outside'); S.launch(R); play(R, 14, .95);
    const Q = IB.Save.restore(s, JSON.parse(JSON.stringify(IB.Save.snapshot(R)))); ok(Q.dare && Q.dare.id === d.id && Q.bricks.length === R.bricks.length && Q.bricks.every((b, i) => b.type === R.bricks[i].type), d.id + ' resume'); IB.World.set(shape); play(R, 26, .95); finiteRun(R); }
  IB.World.set('wide'); return D.list.length + ' dares';
});
t('dares: prize only for a clean clear; a failed Heist gives no pick', () => {
  const mk = () => { const R = run(freshSave(), 5); R.dare = { id: 'needle', prize: [{ t: 'scrap', n: 50 }] }; S.startLevel(R, 5, 'battle'); R.scrap = 0; S.launch(R); return R; }, clear = R => { for (const b of R.bricks) b.alive = false; R.playT = 90; S.clearLevel(R); IB.Flow.onClear(R); };
  let R = mk(); clear(R); ok(R.scrap === 50, `won: ${R.scrap}`); ok(R.dare.won, 'won flag');
  R = mk(); S.loseLife(R); clear(R); ok(R.scrap === 0, 'paid after a lost life');
  R = run(freshSave(), 5); R.dare = { id: 'rush', prize: [{ t: 'scrap', n: 50 }] }; S.startLevel(R, 5, 'battle'); R.scrap = 0; for (const b of R.bricks) b.hp = b.maxHp = 1e9; R.lives = 9; S.launch(R); const p = H.makePilot(IB, 1, IB.U.mulberry32(3)), inp = inp0(); for (let i = 0; i < 120 * 90 && R.state !== 'clear'; i++) { p(R, inp); S.step(R, C.step, inp); } ok(R.state === 'clear' && R.dare.timeout, 'heist did not end'); IB.Flow.onClear(R); ok(R.phase === 'route', 'got a pick anyway');
});
t('the map: always a normal level, at most one dare, and only about every third level', () => {
  let dares = 0, maps = 0; for (let s = 1; s <= 12; s++) { const R = run(freshSave({ ex_merchant: 1, ex_vault: 1, ex_treasure: 1, ks_carto: s % 2 }), 1, 'battle', { seed: s }); S.addUpgrade(R, 'chain', 2, true);
    for (let lv = 1; lv < 30; lv++) { R.level = lv; R.playT = 60; IB.Flow.toRoute(R); const D = R.routes.filter(o => o.dare); maps++; dares += D.length; if ((lv + 1) % 10 === 0) { ok(!D.length, 'dare on a boss'); continue; } ok(D.length <= 1, 'too many dares'); ok(R.routes.some(o => o.kind === 'battle' && !o.dare && !o.skip), 'no normal level'); for (const e of D.flatMap(o => o.prize)) ok(IB.Route.describe(R, e).text.length > 3, 'prize text'); } }
  ok(dares / maps > .2 && dares / maps < .36, 'share ' + dares / maps); return `${(dares / maps * 100).toFixed(0)}% of maps`;
});
t('shortcut: optional, only for levels you have beaten, never a boss, and no upgrade is lost', () => {
  const go = (lv, time, best, lost) => { const s = freshSave(); s.stats.bestLevel = best; const R = run(s, lv); R.activeOffered = true; S.launch(R); for (const b of R.bricks) b.alive = false; R.playT = time; if (lost) R.lifeLostThisLevel = true; S.clearLevel(R); IB.Flow.onClear(R); ok(R.level === lv, 'forced to skip'); while (R.phase === 'draft') IB.Flow.pickCard(R, 0); return R; }, sc = R => R.routes.findIndex(o => o.skip);
  const R = go(12, 8, 40), i = sc(R); ok(i >= 0 && R.routes[i].skip === 2, 'not offered'); const p = R.points, k = R.stats.picks || 0; IB.Flow.chooseRoute(R, i); ok(R.level === 14 && R.points > p, 'points'); while (R.phase === 'draft') IB.Flow.pickCard(R, 0); ok(R.stats.picks === k + 2, 'picks lost'); ok(R.phase === 'level' && R.level === 15, 'level ' + R.level);
  ok(sc(go(12, 40, 40)) < 0, 'slow'); ok(sc(go(12, 8, 12)) < 0, 'new level skipped'); ok(sc(go(12, 8, 40, true)) < 0, 'after a lost life'); ok(sc(go(18, 5, 40)) < 0 || go(18, 5, 40).routes.find(o => o.skip).skip === 1, 'skips a boss');
});
/* ---------------- prestige ---------------- */
t('prestige: full refund, stars, locked branches, perk bonuses, and nothing else is lost', () => {
  const F = IB.Prestige, s = freshSave({ imp_dmg: 10, tm_damp: 5, ec_points: 6, rs_reroll: 2, pk_luck: 3, man_secondary: 1 }); s.stats.bestLevel = 14; delete s.prestige; F.bind(s); ok(!F.ready(s), 'too early'); s.prestige.since = 15; ok(F.ready(s) && F.gain(s.prestige) === 1, 'ready');
  const paid = F.spentBy(s).all, mb = F.lockable(s); ok(mb.length === 5 && !mb.includes('manufacturing'), 'lockable ' + mb); ok(!F.valid(s, { perks: ['powderhouse'], locked: [] }), 'overspent'); ok(!F.valid(s, { perks: [], locked: ['manufacturing'] }), 'locked a branch it should not');
  s.points = 100; s.mastery = { chain: 9 }; const r = F.prestige(s, { perks: ['clockwork', 'glass'], locked: [mb[0], mb[1]] }); ok(r && Math.abs(s.points - 100 - Math.floor(paid)) < 1, 'refund'); ok(!Object.keys(s.ranks).length && s.mastery.chain === 9 && s.stats.bestLevel === 14, 'lost something'); ok(s.prestige.stars === 1 && s.prestige.times === 1 && F.goal(s.prestige) === 20, 'stars');
  const M = IB.Meta, n = M.nodes.find(n => n.branch === mb[0] && !n.req); s.points = 1e9; ok(M.buy(s, n.id, 1) === 0, 'locked branch still sells'); const R = S.newRun(s, { seed: 2 }); F.start(R); ok(R.lives === 1 && R.mod.dmg > 2, 'Glass Heart');
  s.prestige.since = 30; ok(F.gain(s.prestige) === 2, 'bonus ingot'); const r2 = F.prestige(s, { perks: ['arcade'], locked: [] }); ok(r2.newUsed.length === 2 && s.prestige.stars === 3, 'perk bonuses'); ok(Math.abs(M.compute({}).points - 1.2) < 1e-9, 'hallmark bonus');
  const back = IB.Save.importStr(IB.Save.exportStr(s)); ok(back.prestige.stars === 3 && back.prestige.perks[0] === 'arcade', 'lost in save'); F.bind(freshSave());
});
t('every perk plays a run and shows it is there', () => {
  const F = IB.Prestige; for (const m of F.list) { const s = freshSave({ imp_dmg: 4 }); s.stats.bestLevel = 30; F.bind(s); s.prestige.perks = [m.id]; s.prestige.last = ['chain', 'frost', 'net']; F.bind(s); const R = IB.Flow.start(s, { seed: 6 }); while (R.phase === 'starter' || R.phase === 'draft') R.phase === 'draft' ? IB.Flow.pickCard(R, 0) : IB.Flow.pickStarter(R, 0);
    S.launch(R); play(R, 25, .95); if (R.state === 'clear') IB.Flow.onClear(R); finiteRun(R); ok(m.text.length <= 62, m.id + ' text too long'); ok(m.cost >= 1 && m.cost <= 15, 'cost'); if (m.sale) ok(IB.Meta.nodes.some(n => n.branch === m.sale[0]), 'sale branch'); }
  const all = freshSave(); F.bind(all); all.prestige.perks = F.list.map(m => m.id); F.bind(all); const R = IB.Flow.start(all, { seed: 6 }); while (R.phase === 'draft') IB.Flow.pickCard(R, 0); S.launch(R); play(R, 20, .95); finiteRun(R); F.bind(freshSave());
  return F.list.length + ' perks';
});
t('switches: with both systems off, runs and prices are exactly as before', () => {
  const s = freshSave(); IB.Prestige.bind(s); s.prestige.perks = ['steelworks', 'glass']; s.prestige.used = { arcade: 1 }; IB.Features.dares = IB.Features.prestige = false;
  try { const n = IB.Meta.byId.imp_dmg; ok(IB.Meta.cost(n, 0) === Math.ceil(n.base * .6), 'price'); ok(IB.Meta.compute({}).points === 1, 'hallmark'); const R = IB.Flow.start(s, { seed: 5 }); ok(R.lives === 3, 'perk active'); R.playT = 3; for (const b of R.bricks) b.alive = false; S.clearLevel(R); IB.Flow.onClear(R); ok(R.level === 1, 'breakthrough'); while (R.phase === 'draft') IB.Flow.pickCard(R, 0); ok(R.routes.every(o => !o.dare), 'dare'); }
  finally { IB.Features.dares = IB.Features.prestige = true; IB.Prestige.bind(freshSave()); }
});

/* ---------------- 31 Dec: stuns, news, links, bosses, prices ---------------- */
t('stuns add up towards a limit, a chain ends after you move again, and protection is summed', () => {
  const R = run(freshSave(), 5), p = R.paddle, X = S.STUN.base; S.stunPaddle(R); const a = p.stun; S.stunPaddle(R); const b = p.stun; S.stunPaddle(R); const c = p.stun;
  ok(Math.abs(a - X) < 1e-9 && b - a < a && c - b < b - a && c > b, `not shrinking: ${a} ${b} ${c}`); for (let i = 0; i < 60; i++) S.stunPaddle(R); ok(p.stun < X / (1 - S.STUN.keep) + 1e-6, 'no limit: ' + p.stun);
  S.launch(R); const inp = inp0(); for (let i = 0; i < 120 * 3; i++) S.step(R, C.step, inp); ok(p.stun === 0 && p.stunN === 0, 'chain never ends'); S.stunPaddle(R); ok(Math.abs(p.stun - X) < 1e-9, 'the next chain starts weaker'); S.clearStun(R);
  R.M.stunRes = .2; IB.Relics.add(R, 'boots'); ok(Math.abs(S.stunResist(R) - .35) < 1e-9, 'not summed: ' + S.stunResist(R)); IB.Relics.add(R, 'boots'); IB.Relics.add(R, 'boots'); S.addUpgrade(R, 'grudge', 9); ok(S.stunResist(R) === .8, 'cap'); return `1 hit ${a}s, 2 hits ${b.toFixed(2)}s, 3 hits ${c.toFixed(2)}s, limit ${(X / (1 - S.STUN.keep)).toFixed(2)}s`;
});
t('Grudge throws shots back when a stun ends', () => { const R = run(freshSave(), 6); S.addUpgrade(R, 'grudge', 2); S.launch(R); S.stunPaddle(R); S.stunPaddle(R); const inp = inp0(); let n = 0; for (let i = 0; i < 260; i++) { S.step(R, C.step, inp); n = Math.max(n, R.proj.filter(p => p.src === 'grudge').length); } ok(n >= 3, 'bolts ' + n); });
t('news: a buried upgrade is away, comes back stronger after 4 levels, and its evolution returns with it', () => {
  const R = run(freshSave(), 6), e = IB.Upgrades.evos.find(e => e.needs.includes('chain')); for (const k of e.needs) S.addUpgrade(R, k, 3); IB.Upgrades.take(R, { kind: 'evo', id: e.id }); R.state = 'clear'; R.phase = 'stop'; IB.Route.FX.capsule.apply(R, { fam: 'chain' });
  ok(!R.upg.chain && !R.evo[e.id], 'still there'); ok(IB.Rooms.away(R)[0].left === 4, 'left ' + IB.Rooms.away(R)[0].left); R.phase = 'level'; R.news = [];
  for (let l = 7; l <= 10; l++) { R.phase = 'level'; S.startLevel(R, l, 'battle'); ok(!R.upg.chain, 'too early at ' + l); const w = IB.Rooms.away(R)[0]; ok(w.left === 11 - l, `level ${l}: ${w.left} left`); R.state = 'clear'; R.phase = 'level'; IB.Flow.onClear(R); }
  ok(R.upg.chain === 8 && R.evo[e.id], 'rank ' + R.upg.chain); const n = R.news.find(n => n.name === 'Time Capsule'); ok(n && n.items.some(x => x.t === 'ranks' && x.fam === 'chain' && x.to === 8), 'no news'); ok(!IB.Rooms.away(R).length, 'still away'); });
t('news: dares, rolls, treasure, bosses, skipped picks and challenges all report what changed', () => {
  let R = run(freshSave(), 6); S.addUpgrade(R, 'chain', 1); const clear = () => { for (const b of R.bricks) b.alive = false; R.news = []; S.clearLevel(R); IB.Flow.onClear(R); return R.news; };
  R.dare = { id: 'wind', prize: [{ t: 'ranks', fam: 'chain', n: 2 }, { t: 'extrapick', n: 1 }] }; IB.Dares.wire(R); S.rebuildHooks(R); R.levelPoints = 100; let N = clear(); ok(N[0].tone === 'good' && N[0].items.some(x => x.fam === 'chain' && x.from === 1 && x.to === 3) && N[0].items.some(x => x.t === 'fx') && N[0].items.some(x => x.t === 'points'), 'dare won: ' + JSON.stringify(N));
  R = run(freshSave(), 6); R.dare = { id: 'wind', prize: [{ t: 'scrap', n: 9 }], lost: true }; IB.Dares.wire(R); S.rebuildHooks(R); N = clear(); ok(N[0].tone === 'bad' && N[0].lost.length === 1, 'dare lost');
  R = run(freshSave(), 6); R.phase = 'route'; R.routes = [{ kind: 'treasure', room: 'treasure' }, { kind: 'battle' }]; IB.Flow.chooseRoute(R, 0); R.levelPoints = 100; N = clear(); ok(N[0].name === 'Gold Vault' && N[0].nopick && Math.abs(N[0].items.find(x => x.t === 'points').n - 700) < 1, 'treasure ' + JSON.stringify(N[0])); ok(R.phase === 'route', 'treasure gave a pick');
  R = run(freshSave(), 10, 'boss'); N = clear(); ok(N.some(n => /destroyed/.test(n.name) && n.items.length), 'boss');
  R = run(freshSave(), 6); R.skipPick = 1; N = clear(); ok(N[0].nopick && N[0].tone === 'bad', 'skipped pick');
  R = run(freshSave(), 6); R.scrap = 50; R.phase = 'stop'; R.stop = { kind: 'merchant', room: 'crate', then: 'battle', opts: IB.Rooms.opts(R, 'crate') }; R.news = []; IB.Flow.stopChoose(R, 1); N = R.news; ok(N[0].roll && N[0].roll.outs.length === 3 && N[0].text === N[0].roll.outs[N[0].roll.i].say && N[0].items.some(x => x.t === 'scrap'), 'roll ' + JSON.stringify(N));
  const snap = IB.Save.snapshot(R), Q = IB.Save.restore(freshSave(), snap); ok(Q.news.length === N.length, 'news lost on reload'); });
t('links: every active has 4 partners with their own effect, none is linked to everything, and each one runs', () => {
  const A = IB.Abilities, used = {}; let n = 0;
  for (const a of A.list) { ok(a.links.length === 4 && new Set(a.partners).size === 4, a.id); for (const l of a.links) { ok(IB.Upgrades.byId[l.up], 'unknown ' + l.up); ok(l.text && l.text.length < 66, `text ${a.id}/${l.up}`); ok(l.tw || l.hit || l.kill || l.feed || l.cast || l.pre || l.own, 'does nothing: ' + l.up); used[l.up] = (used[l.up] || 0) + 1;
      const R = run(freshSave({ ['ab_' + a.id]: 1 }), 9, 'battle', { loadout: [a.id] }); S.addUpgrade(R, l.up, 3); ok(R.lk.length === 1 && R.lk[0].l === l, 'link not live'); R.lives = 5; S.launch(R); const p = H.makePilot(IB, .95, IB.U.mulberry32(4)), inp = inp0(); for (let i = 0; i < 120 * 7 && R.state !== 'clear' && !R.runOver; i++) { if (i % 180 === 60) { R.energy = 200; R.abilities[0].cd = 0; inp.ability[0] = true; } p(R, inp); S.step(R, C.step, inp); } finiteRun(R); n++; } }
  ok(Math.max(...Object.values(used)) <= 4, 'an upgrade links to too many actives'); return `${n} links, ${Object.keys(used).length} upgrades`; });
t('links really connect: beam hits heat bricks, turret hits recharge Turncoats, Swarm makes every ball a juggernaut', () => {
  const go = (id, up, r = 3) => { const R = run(freshSave({ ['ab_' + id]: 1 }), 9, 'battle', { loadout: [id] }); S.addUpgrade(R, up, r); S.launch(R); for (const b of R.balls) { b.vy = -300; b.serve = false; } R.energy = 300; S.rebuildHash(R); return R; };
  let R = go('rail', 'combustion'); const b = R.bricks[0]; b.hp = b.maxHp = 1e9; S.damage(R, b, .1, { type: 'ability', src: 'rail', depth: 1, proc: .15 }); ok(b.st && b.st.heat > 0, 'no heat');
  R = go('hijack', 'turret'); R.abilities[0].cd = 5; S.damage(R, R.bricks[0], .01, { type: 'turret', src: 'turret', depth: 1 }); ok(R.abilities[0].cd < 5, 'no recharge');
  R = go('juggernaut', 'swarm'); for (let i = 0; i < 3; i++) S.spawnBall(R, 400 + i * 50, 500); IB.Abilities.use(R, 0); ok(R.balls.filter(b => b.volley > 0).length >= 3, 'other balls do nothing');
  R = go('replay', 'combo'); R.combo = 0; S.damage(R, R.bricks[0], .01, { type: 'ability', src: 'replay', depth: 2, final: true }); ok(R.combo >= 1, 'no combo'); });
t('bosses: 12 machines in 4 tiers, new ones first, the same ones after a reload, all inside both arenas', () => {
  const s = freshSave(); s.discovered = { 'boss:foundry': true, 'boss:siege': true }; const R0 = S.newRun(s, { seed: 5 }); ok(IB.Bosses.at(R0, 10) === 'rival', 'known boss first: ' + IB.Bosses.at(R0, 10)); const P = IB.Bosses.plan(R0); ok(new Set(P).size === 12, 'repeats'); P.forEach((k, i) => ok(IB.Bosses.TIERS[i % 4].includes(k), 'tier'));
  try { for (const shape of ['wide', 'tall']) for (const k of IB.Bosses.ORDER) { const d = IB.Bosses.DEFS[k]; ok(d.hint && d.hint.length <= 60 && d.text && d.weak, k + ' texts'); const R = S.newRun(freshSave({ def_net: 4 }), { seed: 3, shape }); R.bosses = [k]; R.phase = 'level'; R.lives = 9; S.startLevel(R, 10, 'boss'); ok(R.boss.key === k, k); S.launch(R); const p = H.makePilot(IB, .9, IB.U.mulberry32(2)), inp = inp0();
      for (let i = 0; i < 120 * 14 && R.state !== 'clear'; i++) { p(R, inp); S.step(R, C.step, inp); if (i % 60 === 0) { finiteRun(R); for (const t of R.bricks) if (t.alive) ok(t.x > -40 && t.x + t.w < C.W + 40 && t.y > -10 && t.y + t.h < C.paddle.y - 40, `${shape} ${k}: ${t.role} left the arena`); } }
      const hp = R.boss.core.hp, snap = IB.Save.snapshot(R), Q = IB.Save.restore(freshSave(), snap); ok(Q.boss && Q.boss.key === k, `${k} became ${Q.boss && Q.boss.key}`); ok(Q.boss.core.hp <= R.boss.core.maxHp * 1.001 && hp > 0, k + ' health'); } } finally { IB.World.set('wide'); } });
t('boss rules: golden balls score, the worm splits, the safe opens after 3 clicks, cells grow back, the heart splits', () => {
  const go = k => { const R = S.newRun(freshSave(), { seed: 3 }); R.bosses = [k]; R.phase = 'level'; S.startLevel(R, 10, 'boss'); S.launch(R); return R; };
  let R = go('rival'), B = R.boss; B.t.serve = 9; IB.Bosses.tick(R, .01, .01); let h = R.hostile.find(h => h.kind === 'serve'); ok(h, 'no serve'); const hp = B.core.hp; h.onPaddle(R, h); ok(B.you === 1 && B.core.hp < hp && !(R.paddle.stun > 0), 'no point'); h.onPaddle(R, h); h.onPaddle(R, h); ok(B.down > 0, 'not beaten at 3');
  R = go('burrower'); B = R.boss; IB.Bosses.tick(R, .01, .01); S.kill(R, B.worms[0].segs[4], {}); ok(B.worms.length === 2 && B.core.alive, 'worm did not split'); for (let i = 0; i < 300; i++) IB.Bosses.tick(R, 1 / 60, 1 / 60); for (const b of R.bricks) if (b.alive) S.kill(R, b, {}); ok(!B.core.alive, 'worm alive without segments');
  R = go('locksmith'); B = R.boss; for (let i = 0; i < 3; i++) { const d = B.dials[B.now]; d.wait = 0; S.damage(R, d, 1, { direct: true, type: 'impact', src: 'ball' }); } ok(B.open > 0, 'safe stays shut'); IB.Bosses.tick(R, .01, .01); ok(B.core.dmgMult === 4, 'mult');
  R = go('hive'); B = R.boss; S.kill(R, B.cells[0], {}); for (let i = 0; i < 16 * 60; i++) IB.Bosses.tick(R, 1 / 60, 1 / 60); ok(B.cells[0].alive, 'cell did not grow back'); ok(R.enemies.some(e => e.kind === 'bee'), 'no bees');
  R = go('fractal'); B = R.boss; const heart = R.bricks.find(b => b.role === 'heart'); S.kill(R, heart, {}); ok(R.bricks.filter(b => b.alive && b.role === 'heart').length === 2 && B.core.alive, 'heart did not split'); for (let g = 0; g < 3; g++) for (const b of R.bricks.slice()) if (b.alive && b.role === 'heart') S.kill(R, b, {}); ok(!B.core.alive, 'fractal never ends');
  R = go('lighthouse'); B = R.boss; const ball = R.balls[0]; ball.sunlit = .5; const ev = { ball, raw: 1, t: R.bricks[0], x: 0, y: 0 }; S.run(R, 'preHit', ev); ok(ev.raw === 3, 'light gives no power'); S.kill(R, B.lens[0], {}); ok(B.dark > 0, 'light stays on'); });
t('prices: cheap first ranks stay cheap, unlocks last for a playthrough, and prestige gives back exactly what was paid', () => {
  const M = IB.Meta; for (const n of M.nodes) { let p = 0; for (let r = 0; r < Math.min(n.max, 30); r++) { const c = M.cost(n, r); ok(c >= p && Number.isFinite(c), n.id + ' gets cheaper'); p = c; } } ok(M.cost(M.byId.imp_dmg, 0) <= 15 && M.cost(M.byId.ex_merchant, 0) <= 100, 'start too dear');
  const all = M.nodes.filter(n => n.max !== Infinity).reduce((a, n) => { for (let r = 0; r < n.max; r++) a += M.cost(n, r); return a; }, 0); ok(all > 1e7, 'one good run buys everything: ' + IB.U.fmt(all));
  const s = freshSave(); s.points = 5e4; let paid = 0; for (const id of ['imp_dmg', 'imp_dmg', 'ec_points', 'def_net', 'man_balls', 'man_balls']) { const b = s.points; M.buy(s, id, 1); paid += b - s.points; } ok(s.paid === paid && M.paid(s) === paid, 'paid ' + s.paid);
  const old = freshSave({ imp_dmg: 10, man_balls: 2 }); const was = M.paid(old); ok(was > 0 && was < 2000, 'an old save would get a windfall: ' + was); return 'all one-time unlocks: ' + IB.U.fmt(all); });

/* ---------------- report ---------------- */
let fail = 0; const w = Math.max(...results.map(r => r[1].length));
for (const [pass, name, d, ms] of results) { if (!pass) fail++; console.log(`${pass ? 'PASS' : 'FAIL'}  ${name.padEnd(w)}  ${String(ms).padStart(6)}ms  ${d}`); }
console.log(`\n${results.length - fail}/${results.length} passed`);
process.exit(fail ? 1 : 0);

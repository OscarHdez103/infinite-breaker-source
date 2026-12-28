/* How much does each evolution really add? Plays the same tough level with both parents at rank 4, with and without the evolution.
   Usage: node tests/evo_power.js [part/parts]   Prints: id, share of damage dealt by the evolution itself, total damage ratio, times seen on the board. */
const H = require('./harness'), IB = H.load(), S = IB.Sim, C = IB.CFG, U = IB.Upgrades;
const [part, parts] = (process.argv[2] || '0/1').split('/').map(Number), T = 45;
function trial(e, on, seed) {
  const save = IB.Save.fresh(); save.ranks = { def_net: 2, def_shield: 2 };
  const R = S.newRun(save, { seed }); R.phase = 'level'; R.lives = 60; R.scrap = 40; R.stats.lostLives = 1; R.streak = 3; R.god = false;
  for (const k of e.needs) S.addUpgrade(R, k, 4, true);
  for (const [need, extra] of [['magma', 'combustion'], ['permafrost', 'frost'], ['fusion', 'replication'], ['capnet', 'chain'], ['excess', 'battery'], ['bounty', 'keen']]) if (e.needs.includes(need) && !e.needs.includes(extra)) S.addUpgrade(R, extra, 2, true);
  if (on) { R.evo[e.id] = true; S.rebuildHooks(R); }
  R.M.startBalls = 2; R.abilities = [{ id: 'recall', cd: 0 }]; S.startLevel(R, 27, 'battle');
  for (const b of R.bricks) { b.hp *= 8; b.maxHp *= 8; }   // a wall that survives, so damage can be compared
  const pilot = H.makePilot(IB, .85, IB.U.mulberry32(seed)), inp = { ability: [false, false, false] }; let looks = 0, seen = new WeakSet(), tot0 = 0;
  const hp = () => R.bricks.reduce((a, t) => a + (t.alive ? t.hp : 0), 0), h0 = hp();
  for (let i = 0; i < T * 120 && R.state !== 'clear' && !R.runOver; i++) {
    pilot(R, inp); if (i % 400 === 0) inp.dash = 1; if (i % 900 === 899) inp.ability[0] = true; if (i % 7 === 0 && R.balls.some(b => b.held && b.age % 1 < .5) && i % 90 === 0) inp.launch = true;
    if (e.needs.includes('lance') && i % 240 < 120) { inp.mouseX = null; inp.dir = 0; }
    if (i % 1500 === 700) IB.Pickups.collect(R, 'cache'); if (i % 1500 === 900) S.hostile(R, { x: R.paddle.x, y: C.paddle.y - 200, vx: 0, vy: 300, kind: 'shot' });
    if (R.bricks.filter(b => b.alive).length > 5 && i % 60 === 59) { const l = R.bricks.filter(b => b.alive && !b.indestructible).sort((a, b) => a.hp - b.hp)[0]; S.damage(R, l, l.hp + (i % 120 === 119 ? l.maxHp * .3 : 0) + 1, { type: 'impact', src: 'testkill', final: true, ball: R.balls[0] }); }   // steady kills
    if (i % 1200 === 0) R.time.t = Math.max(R.time.t, i / 1200 * 14); if (i % 600 === 0) R.energy = R.M.energyCap - 5; if (i % 1300 === 1299 && R.balls[0] && !R.balls[0].stuck) { const b = R.balls[0]; b.x = R.paddle.x > C.W / 2 ? 60 : C.W - 60; b.y = C.H - 30; b.vy = Math.abs(b.vy); R.net.charges = Math.max(1, R.net.charges); }
    if (R.state === 'clear') break; S.step(R, C.step, inp); for (const x of R.ents) if (x.src === e.id && !seen.has(x)) { seen.add(x); looks++; }
  }
  const L = R.stats.dmgL; let all = -Infinity; for (const k in L) if (k !== 'testkill' && k !== 'fuse') all = IB.U.logAdd(all, L[k]);
  return { L, all, own: L[e.id] ?? -Infinity, looks, kills: R.stats.kills, lives: R.lives, pts: R.points };
}
if (require.main === module) U.evos.forEach((e, i) => { if (i % parts !== part) return; let own = 0, ratio = 0, looks = 0; const n = 2;
  for (let s = 1; s <= n; s++) { const a = trial(e, false, s * 11), b = trial(e, true, s * 11); own += Math.exp(b.own - b.all) / n; ratio += (b.all - a.all) / n; looks += b.looks; }
  console.log(e.id.padEnd(16), (own * 100).toFixed(1).padStart(6) + '%', ('×' + Math.exp(ratio).toFixed(2)).padStart(8), String(looks).padStart(4)); });
module.exports = { trial };

/* Do bots stay a threat without locking a level? Plays levels with bots at different power and reports, per power:
   clear rate, lives lost, seconds spent on the last 3 bricks (median and worst). Usage: node tests/bot_balance.js [extra upgrade ids, comma separated] */
const dir = process.env.DIR || '.'; const H = require(dir === '.' ? './harness' : dir + '/tests/harness.js'), IB = H.load(), S = IB.Sim, C = IB.CFG;
const ups = (process.argv[2] || '').split(',').filter(Boolean);
for (const pw of [14, 24, 34, 46]) { let clear = 0, lives = 0, N = 0; const last = [];
  for (let s = 1; s <= 10; s++) { const save = IB.Save.fresh(); save.ranks.imp_dmg = pw; const R = S.newRun(save, { seed: s }); R.phase = 'level'; R.lives = 4; for (const f of ['pierce', 'keen', 'homing', 'chain', 'turret']) S.addUpgrade(R, f, 4, true); for (const u of ups) S.addUpgrade(R, u, 3, true);
    S.startLevel(R, 10 + (s % 3), 'battle'); const rng = IB.U.mulberry32(s); while (R.enemies.length < 3) R.enemies.push(IB.Enemies.make(R, ['tinker', 'tinker', 'warden'][R.enemies.length], 1.5, 1)); const pilot = H.makePilot(IB, .9, rng), inp = { ability: [false, false, false] }; let t = 0, l3 = 0;
    for (let i = 0; i < 240 * 120 && R.state !== 'clear' && !R.runOver; i++) { pilot(R, inp); S.step(R, C.step, inp); if (R.state === 'play') { t += C.step; if (i % 12 === 0 && R.bricks.filter(b => b.alive && !b.indestructible).length <= 3) l3 += C.step * 12; } }
    N++; if (R.state === 'clear') clear++; lives += 4 - Math.max(0, R.lives); last.push(l3); }
  last.sort((a, b) => a - b); console.log(`damage rank ${String(pw).padStart(2)}: cleared ${clear}/${N}, lives lost ${(lives / N).toFixed(1)}, last 3 bricks: median ${last[N >> 1].toFixed(0)}s, worst ${last[N - 1].toFixed(0)}s`); }

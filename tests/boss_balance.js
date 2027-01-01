/* Are the bosses fair, and do they take about equally long? Plays every boss with a normal build and prints clears, median time, lives lost and stuns.
   Usage: node tests/boss_balance.js [level] [keys,comma,separated] [wide|tall]   env DIR = folder of another version to compare with */
const dir = process.env.DIR || ''; const H = require(dir ? dir + '/tests/harness.js' : './harness'), IB = H.load(), S = IB.Sim, C = IB.CFG;
const lv = +process.argv[2] || 10, only = process.argv[3] ? process.argv[3].split(',') : IB.Bosses.ORDER, shape = process.argv[4] || 'wide', N = +process.env.N || 5, T = 300, ORD = IB.Bosses.ORDER.slice();
for (const key of only) { const t = []; let lost = 0, st = 0, cl = 0;
  for (let s = 1; s <= N; s++) { const save = IB.Save.fresh(); save.ranks = { imp_dmg: Math.round(lv * (+process.env.DMG || 2.2)), def_net: 2, imp_crit: Math.round(lv / 3) }; const R = S.newRun(save, { seed: s, shape }); R.bosses = [key]; if (dir) { IB.Bosses.ORDER.length = 0; IB.Bosses.ORDER.push(key); }
    R.phase = 'level'; R.lives = 9; const r = Math.max(2, Math.round(lv / 4.5)); for (const f of ['pierce', 'keen', 'homing', 'chain', 'replication', 'combustion', 'turret'].slice(0, Math.min(7, 2 + lv / 4 | 0))) S.addUpgrade(R, f, r, true);
    S.startLevel(R, lv, 'boss'); const p = H.makePilot(IB, .9, IB.U.mulberry32(s)), inp = { ability: [false, false, false] }; let i = 0; for (; i < T * 120 && R.state !== 'clear' && !R.runOver; i++) { p(R, inp); S.step(R, C.step, inp); }
    t.push(i / 120); lost += 9 - Math.max(0, R.lives); st += R.stats.stuns || 0; cl += R.state === 'clear' ? 1 : 0; }
  t.sort((a, b) => a - b); console.log(`${shape} L${lv} ${key.padEnd(11)} cleared ${cl}/${N}  median ${t[N >> 1].toFixed(0).padStart(3)}s  worst ${t[N - 1].toFixed(0)}s  lives lost ${(lost / N).toFixed(1)}  stuns ${(st / N).toFixed(1)}`); }

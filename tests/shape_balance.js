/* Compares the wide and tall arenas: autopilot clear time and lives lost per level.
   The two shapes should feel equally hard. Usage: node tests/shape_balance.js [levels=12] [seeds=6] */
const H = require('./harness'); const IB = H.load(); const S = IB.Sim, C = IB.CFG;
const LV = +process.argv[2] || 12, SEEDS = +process.argv[3] || 6;
function trial(shape, n, seed) {
  const s = IB.Save.fresh(); const R = S.newRun(s, { seed, shape, metaOverride: { dmg: 1.18 ** n } }); R.phase = 'level'; R.lives = 99;
  S.startLevel(R, n, 'battle'); const pilot = H.makePilot(IB, .8, IB.U.mulberry32(seed * 7)), inp = { ability: [false, false, false] };
  let t = 0; const lives0 = R.lives;
  while (t < 240 && R.state !== 'clear') { pilot(R, inp); S.step(R, C.step, inp); t += C.step; if (R.state === 'serve') S.launch(R); }
  return { t, lost: lives0 - R.lives, clear: R.state === 'clear' };
}
const out = {};
for (const shape of ['wide', 'tall']) {
  let tt = 0, lost = 0, cl = 0, k = 0; const per = [];
  for (let n = 1; n <= LV; n++) { let tn = 0; for (let sd = 1; sd <= SEEDS; sd++) { const r = trial(shape, n, sd * 31 + n); tt += r.t; tn += r.t; lost += r.lost; cl += r.clear; k++; } per.push((tn / SEEDS).toFixed(0)); }
  out[shape] = { avgClear: tt / k, lostPerLevel: lost / k, clearRate: cl / k };
  console.log(shape.padEnd(5), 'avg clear', (tt / k).toFixed(1) + 's', 'lives lost/level', (lost / k).toFixed(2), 'clear rate', (cl / k * 100).toFixed(0) + '%', '| per level:', per.join(' '));
}
console.log('tall/wide clear-time ratio', (out.tall.avgClear / out.wide.avgClear).toFixed(2), ' lives ratio', (out.tall.lostPerLevel / Math.max(.01, out.wide.lostPerLevel)).toFixed(2));

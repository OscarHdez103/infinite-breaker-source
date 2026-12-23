const H = require('./harness'); const IB = H.load();
const dm = +process.argv[2] || 7, seed = +process.argv[3] || 3;
const save = IB.Save.fresh();
let lastT = 0;
IB.Bus.on('levelClear', ({ R }) => { if (R.level % 5 === 0) { const top = Object.entries(R.stats.dmgL).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => k + ':' + IB.U.fmtL(v)).join(' ');
  console.log(`L${R.level} t=${R.time.t.toFixed(0)}s x${R.time.mult.toFixed(2)} lives=${R.lives} unit=${IB.U.fmt(IB.Levels.unit(R.level))} modDmg=${R.mod.dmg.toFixed(2)} pts=${IB.U.fmt(R.points)} upg=${Object.values(R.upg).reduce((a,b)=>a+b,0)} | ${top}`); } });
const r = H.playRun(IB, save, { seed, maxReal: 1500, metaOverride: { dmg: dm } });
console.log('END', r.level, IB.U.fmt(r.points), JSON.stringify(r.R.upg), Object.keys(r.R.evo));

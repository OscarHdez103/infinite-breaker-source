const H = require('./harness'); const IB = H.load();
const fs = require('fs');
const save = IB.Save.fresh();
const spendSrc = fs.readFileSync(__dirname + '/progression.js', 'utf8').match(/function spend[\s\S]*?\n}\n/)[0];
const spend = eval('(' + spendSrc.replace('function spend', 'function') + ')');
const N = +process.argv[2] || 3;
for (let i = 0; i < N; i++) { const r = H.playRun(IB, save, { seed: 1000 + i, skill: .75, maxReal: 1200 }); spend(save); console.log('run', i + 1, 'lvl', r.level, 'pts', IB.U.fmt(r.points)); }
const M = IB.Meta.compute(save.ranks);
console.log('meta: dmgLog', M.dmgLog.toFixed(2), 'crit', M.critChance, M.critMult.toFixed(2), 'blast', IB.U.fmt(M.blastDmg), 'el', JSON.stringify(M.element), 'summon', IB.U.fmt(M.summonDmg), 'lives', M.lives, 'net', M.netStart, 'shield', M.shield, 'balls', M.startBalls, 'starters', JSON.stringify(M.starters), 'points', M.points.toFixed(2));
IB.Bus.on('levelClear', ({ R }) => { if (R.level % (R.level > 40 ? 20 : 5) === 0) { const top = Object.entries(R.stats.dmgL).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => k + ':' + IB.U.fmtL(v)).join(' ');
  console.log(`L${R.level} t=${R.time.t.toFixed(0)} x${R.time.mult.toFixed(2)} lives=${R.lives} modDmg=${R.mod.dmg.toFixed(2)} upg=${Object.values(R.upg).reduce((a, b) => a + b, 0)} balls=${R.balls.length} maxPow=${IB.U.fmt(R._maxPow||0)} maxHit=${IB.U.fmtL(R.stats.maxHitL - R.scaleLog)} | ${top}`); } });
IB.Bus.on("spawnBall", () => {}); const _st = IB.Sim.step; IB.Sim.step = function (R, dt, inp) { _st(R, dt, inp); for (const b of R.balls) if (b.power > (R._maxPow || 0)) R._maxPow = b.power; };
const r = H.playRun(IB, save, { seed: 2000, skill: .75, maxReal: 1200 });
console.log('END', r.level, JSON.stringify(r.R.upg), Object.keys(r.R.evo));

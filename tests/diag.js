const H = require('./harness'); const IB = H.load();
const save = IB.Save.fresh();
if (process.argv[2]) Object.assign(save.ranks, JSON.parse(process.argv[2]));
const seed = +process.argv[3] || 7;
let last = 0;
IB.Bus.on('levelClear', ({ R }) => { console.log(`L${R.level} ${R.levelInfo.kind.padEnd(8)} ${R.levelInfo.archName.slice(0,30).padEnd(30)} t=${R.time.t.toFixed(0).padStart(4)}s x${R.time.mult.toFixed(2)} lives=${R.lives} pts=${IB.U.fmt(R.points)} balls=${R.balls.length} bricks=${R.bricks.length}`); });
IB.Bus.on('lifeLost', ({ lives }) => { console.log('   life lost ->', lives); });
const r = H.playRun(IB, save, { seed, maxReal: +process.argv[4] || 2400 });
console.log('END level', r.level, 'points', IB.U.fmt(r.points), 'time', r.realT.toFixed(0), 'over', r.R.runOver, 'upg', JSON.stringify(r.R.upg));

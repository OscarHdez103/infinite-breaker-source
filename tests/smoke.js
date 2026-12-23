const H = require('./harness'); const IB = H.load();
const save = IB.Save.fresh();
console.log('meta nodes', IB.Meta.nodes.length, 'families', IB.Upgrades.list.length, 'evos', IB.Upgrades.evos.length, 'abilities', IB.Abilities.list.length);
for (let i = 0; i < 3; i++) {
  const t0 = Date.now();
  const r = H.playRun(IB, save, { seed: 100 + i, maxReal: 1200 });
  console.log('run', i, 'level', r.level, 'points', IB.U.fmt(r.points), 'realT', r.realT.toFixed(0), 'ms', Date.now() - t0, 'upg', Object.keys(r.R.upg).join(','));
}

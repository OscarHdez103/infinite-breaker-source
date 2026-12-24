/* Career simulation that dumps what drives power: per-run top damage sources, relics, keystones.
   Usage: node tests/career_dump.js <runs> [skill] [maxRealSeconds] */
const H = require('./harness'); const IB = H.load();
const runs = +process.argv[2] || 8, skill = +process.argv[3] || .75, maxReal = +process.argv[4] || 1500;
const save = IB.Save.fresh();
function spend(save) {
  for (let guard = 0; guard < 5000; guard++) {
    let best = null, bc = Infinity;
    for (const n of IB.Meta.nodes) { const r = save.ranks[n.id] || 0; if (r >= n.max || !IB.Meta.available(n, save.ranks, save.stats.bestLevel || 0)) continue;
      if (n.branch === 'abilities' && n.kind === 'unlock' && Object.keys(save.ranks).filter(k => k.startsWith('ab_')).length >= 2) continue;
      const c = IB.Meta.cost(n, r) * (n.kind === 'unlock' ? 1.5 : 1); if (c < bc) { bc = c; best = n; } }
    if (!best || !IB.Meta.buy(save, best.id, 1)) break; }
  save.loadout = IB.Meta.compute(save.ranks).abilities.slice(0, 3);
}
for (let i = 0; i < runs; i++) {
  const r = H.playRun(IB, save, { seed: 1000 + i, skill, maxReal }); spend(save);
  const R = r.R, top = Object.entries(R.stats.dmgL).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k}:${IB.U.fmtL(v)}`).join(' ');
  const evo = Object.keys(R.evo).join(','), rel = Object.entries(R.relics).map(([k, v]) => k + v).join(','), ks = Object.keys(save.ranks).filter(k => k.startsWith('ks_')).map(k => k + save.ranks[k]).join(',');
  const big = Object.entries(R.upg).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => k + v).join(',');
  console.log(`run ${i + 1} L${r.level} pts ${IB.U.fmt(r.points)} metaDmg×${IB.U.fmt(IB.Meta.compute(save.ranks).dmg, 2)} drafts ${R.stats.picks}\n  top: ${top}\n  upg: ${big}\n  evo: ${evo}\n  relics: ${rel}\n  keystones: ${ks}`);
}

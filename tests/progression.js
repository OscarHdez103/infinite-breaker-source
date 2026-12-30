/* PRESTIGE=1 also prestiges (random perks) whenever the goal is reached. */
/* Career simulation: play runs, spend points between runs, track progress. */
const H = require('./harness'); const IB = H.load();
if (process.env.RB) IB.CFG.scale.rewardBase = +process.env.RB; if (process.env.RG) IB.CFG.scale.rewardGrowth = +process.env.RG;   // try other point rates
const SEED = +process.env.SEED || 1000;
const runs = +process.argv[2] || 20, skill = +process.argv[3] || .75, maxReal = +process.argv[4] || 1800, stopLevel = +process.argv[5] || 1e9;
const save = IB.Save.fresh();
function spend(save) {
  // cheapest-first across everything purchasable (a reasonable "spread" player); abilities: first two only
  let bought = 0;
  for (let guard = 0; guard < 5000; guard++) {
    let best = null, bc = Infinity;
    for (const n of IB.Meta.nodes) {
      const r = save.ranks[n.id] || 0; if (r >= n.max || !IB.Meta.available(n, save.ranks, save.stats.bestLevel || 0)) continue;
      if (n.branch === 'abilities' && n.kind === 'unlock' && Object.keys(save.ranks).filter(k => k.startsWith('ab_')).length >= 2) continue;
      const c = IB.Meta.cost(n, r) * (n.kind === 'unlock' ? 1.5 : 1); if (c < bc) { bc = c; best = n; }
    }
    if (!best || !IB.Meta.buy(save, best.id, 1)) break; bought++;
  }
  save.loadout = IB.Meta.compute(save.ranks).abilities.slice(0, 3);
  return bought;
}
let tot = 0;
for (let i = 0; i < runs; i++) {
  const t0 = Date.now();
  const r = H.playRun(IB, save, { seed: SEED + i, skill, maxReal, maxLevel: stopLevel });
  if (process.env.PRESTIGE && IB.Prestige.ready(save)) { const F = IB.Prestige, locked = F.lockable(save).slice(-2), can = F.list.filter(m => !m.needs || m.needs()).sort(() => Math.random() - .5), perks = []; let left = F.budget(save, locked); for (const m of can) if (m.cost <= left) { perks.push(m.id); left -= m.cost; } const r = F.prestige(save, { perks, locked }); if (r) console.log('   reforged #' + r.times, perks.join(','), '| locked', locked.join(',')); }
  const b = spend(save);
  const M = IB.Meta.compute(save.ranks); tot += r.realT;
  process.stdout.write(`run ${String(i + 1).padStart(2)} lvl ${String(r.level).padStart(3)} pts ${IB.U.fmt(r.points).padStart(7)} min ${(r.realT / 60).toFixed(1).padStart(5)} bought ${String(b).padStart(3)} dmg×${IB.U.fmt(M.dmg, 2)} ranks ${Object.values(save.ranks).reduce((a, b) => a + b, 0)} cpu ${Date.now() - t0}ms\n`);
}
console.log('total play hours', (tot / 3600).toFixed(1), 'best', save.stats.bestLevel);

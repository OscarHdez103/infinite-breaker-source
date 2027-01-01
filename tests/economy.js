/* Do points and Workshop prices fit? Plays whole careers and shows, after every run, what the points were worth.
   Usage: node tests/economy.js [runs] [policy: random | greedy (always takes treasure)]   env SEED, MAXMIN (minutes per run), LATE="K,p,K,p"
   Columns: level reached · points · share of them from treasure rooms · how much of the one-time unlocks is owned (by number and by price) · minutes */
const H = require('./harness'), IB = H.load(), M = IB.Meta, f = IB.U.fmt;
const runs = +process.argv[2] || 8, greedy = process.argv[3] === 'greedy', SEED = +process.env.SEED || 5000, maxReal = (+process.env.MAXMIN || 40) * 60;
if (process.env.LATE) { const v = process.env.LATE.split(',').map(Number); M.LATE.once = v.slice(0, 2); if (v[2]) M.LATE.endless = v.slice(2, 4); }
const save = IB.Save.fresh(), once = M.nodes.filter(n => n.max !== Infinity), sum = (n, r) => { let t = 0; for (let i = 0; i < r; i++) t += M.cost(n, i); return t; };
const allN = once.reduce((a, n) => a + n.max, 0), allP = once.reduce((a, n) => a + sum(n, n.max), 0);
function spend() { let b = 0; for (let g = 0; g < 6000; g++) { let best = null, bc = Infinity; for (const n of M.nodes) { const r = save.ranks[n.id] || 0; if (r >= n.max || !M.available(n, save.ranks, save.stats.bestLevel || 0)) continue;
  if (n.branch === 'abilities' && n.kind === 'unlock' && Object.keys(save.ranks).filter(k => k.startsWith('ab_')).length >= 2) continue; const c = M.cost(n, r) * (n.id.startsWith('ex_t') ? .3 : 1); if (c < bc) { bc = c; best = n; } } if (!best || !M.buy(save, best.id, 1)) break; b++; } save.loadout = M.compute(save.ranks).abilities.slice(0, 3); return b; }
const RT = IB.Flow.chooseRoute;
for (let i = 0; i < runs; i++) { let tr = 0, tot = 0;
  if (greedy) IB.Flow.chooseRoute = (R, k) => { const j = R.routes.findIndex(o => o.kind === 'treasure'); return RT(R, j >= 0 ? j : k); };
  const r = H.playRun(IB, save, { seed: SEED + i, skill: .8, maxReal }); for (const p of r.R.path || []) { tot += p.p || 0; if ((IB.Rooms.byId[p.k] || {}).g === 'treasure') tr += p.p || 0; }
  const b = spend(), own = once.reduce((a, n) => a + (save.ranks[n.id] || 0), 0), ownP = once.reduce((a, n) => a + sum(n, save.ranks[n.id] || 0), 0);
  console.log(`run ${String(i + 1).padStart(2)}  level ${String(r.level).padStart(3)}  ${f(r.points).padStart(7)} pts  treasure ${String(Math.round(100 * tr / Math.max(1, tot))).padStart(3)}%  bought ${String(b).padStart(3)}  unlocks ${String(Math.round(100 * own / allN)).padStart(3)}% (value ${Math.round(100 * ownP / allP)}%)  ${(r.realT / 60).toFixed(0)} min  dmg ×${f(M.compute(save.ranks).dmg, 1)}`); }

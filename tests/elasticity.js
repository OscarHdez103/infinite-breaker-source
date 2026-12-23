/* How many levels does each doubling of power buy? (measures in-run draft scaling) */
const H = require('./harness'); const IB = H.load();
const mults = (process.argv[2] || '1,4,16,64,256').split(',').map(Number), seeds = +process.argv[3] || 3;
for (const m of mults) {
  const lv = [];
  for (let s = 0; s < seeds; s++) { const save = IB.Save.fresh(); const r = H.playRun(IB, save, { seed: 50 + s, skill: .75, maxReal: 2400, metaOverride: { dmg: m } }); lv.push(r.level); }
  process.stdout.write(`dmg×${m}: levels ${lv.join(',')} avg ${(lv.reduce((a, b) => a + b, 0) / lv.length).toFixed(1)}\n`);
}

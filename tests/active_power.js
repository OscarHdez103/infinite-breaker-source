/* How strong is each active? Plays a fixed level with normal energy, with and without partner upgrades.
   Usage: node tests/active_power.js   Prints: casts, damage compared with the ball's own damage. */
const H = require('./harness'), IB = H.load(), S = IB.Sim, C = IB.CFG;
function trial(id, partners, ups, seed, T = 50) {
  const save = IB.Save.fresh(); const R = S.newRun(save, { seed }); R.phase = 'level'; R.lives = 60; R.god = true;
  for (const f of ['pierce', 'keen']) S.addUpgrade(R, f, 2, true); if (partners) for (const f of IB.Abilities.byId[id].partners) S.addUpgrade(R, f, 2, true);
  R.abilities = [{ id, cd: 0 }]; for (const k in ups || {}) S.addUpgrade(R, k, ups[k], true); S.startLevel(R, 9, 'battle'); for (const b of R.bricks) { b.hp *= 30; b.maxHp *= 30; }
  const pilot = H.makePilot(IB, .85, IB.U.mulberry32(seed)), inp = { ability: [false, false, false] };
  for (let i = 0; i < T * 120 && R.state !== 'clear'; i++) { pilot(R, inp); inp.ability[0] = i % 60 === 0 && !(id === 'detonator' && R.act.sticky); S.step(R, C.step, inp); }
  const L = R.stats.dmgL, sum = k => Object.entries(L).filter(([x]) => k(x)).reduce((a, [, v]) => a + Math.exp(v - R.scaleLog), 0);
  return { own: sum(x => x === id), ball: sum(x => x === 'ball'), all: sum(() => true), casts: R.stats.abilities || 0 };
}
if (require.main === module) { const avg = (id, p, g) => { const r = [1, 2, 3].map(s => trial(id, p, g, s)); return k => r.reduce((a, x) => a + x[k], 0) / 3; };
  for (const a of IB.Abilities.list) { const x = avg(a.id, false), y = avg(a.id, true); console.log(a.name.padEnd(16), 'casts', x('casts').toFixed(1).padStart(4), '| alone: own', x('own').toFixed(0).padStart(4), 'ball', x('ball').toFixed(0).padStart(4), 'total', x('all').toFixed(0).padStart(5), '| with partners: own', y('own').toFixed(0).padStart(4), 'total', y('all').toFixed(0).padStart(5)); } }
module.exports = { trial };

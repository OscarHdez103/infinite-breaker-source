/* How strong is each active? Plays the same tough level with real energy and measures how much faster 85% of the wall falls than without any active.
   Usage: node tests/active_power.js [mastery rank] [only,these,ids]   1.00 = no help at all. "alone" has no partner upgrades, "built" has rank 2 in all four partners
   (compared with a run that has those partners but no active). */
const H = require('./harness'), IB = H.load(), S = IB.Sim, C = IB.CFG;
function trial(id, o = {}) {
  const { partners = false, ups, seed = 1, ms = 0, on = true, T = 150, level = 9 } = o;
  const save = IB.Save.fresh(); save.ranks.imp_dmg = 25; if (ms) { save.ranks['ab_' + id] = 1; save.ranks['abm_' + id] = ms; }
  const R = S.newRun(save, { seed }); R.phase = 'level'; R.lives = 6;
  for (const f of ['pierce', 'keen', 'replication']) S.addUpgrade(R, f, 2, true); if (partners) for (const f of IB.Abilities.byId[id].partners) S.addUpgrade(R, f, 2, true);
  R.abilities = on ? [{ id, cd: 0 }] : []; for (const k in ups || {}) S.addUpgrade(R, k, ups[k], true); S.startLevel(R, level, 'battle'); const hp = o.hp || 2.5; for (const b of R.bricks) { b.hp *= hp; b.maxHp *= hp; }
  const total = R.bricks.reduce((a, b) => a + (b.indestructible ? 0 : b.hp), 0);
  const pilot = H.makePilot(IB, .85, IB.U.mulberry32(seed)), inp = { ability: [false, false, false] }; let t = 0;
  const left = () => R.state === 'clear' ? 0 : R.bricks.reduce((a, b) => a + (b.alive && !b.indestructible ? b.hp : 0), 0);
  for (let i = 0; i < T * 120 && R.state !== 'clear'; i++) { R.god = true; if (R.lives < 3) R.lives = 6; pilot(R, inp); inp.ability[0] = on && i % 60 === 0 && !(id === 'detonator' && R.act && R.act.sticky); S.step(R, C.step, inp); if (R.state === 'play') t += C.step; if (i % 24 === 0 && left() < total * .15) break; }
  const done = 1 - left() / total; return { t: t * .85 / Math.max(.02, Math.min(.85, done)), casts: R.stats.abilities || 0 };
}
/** Average speed-up over several levels. */
function speedup(id, o = {}, N = 8) { let l = 0, b = 0, c = 0; for (let s = 1; s <= N; s++) { const x = trial(id, { ...o, seed: s }), y = trial(id, { ...o, seed: s, on: false }); l += Math.log(y.t / x.t) / N; b += y.t; c += x.casts / N; } return { f: Math.exp(l), base: b / N, casts: c }; }
if (require.main === module) { const ms = +process.argv[2] || 0, only = (process.argv[3] || '').split(',').filter(Boolean);
  for (const a of IB.Abilities.list) { if (only.length && !only.includes(a.id)) continue; const x = speedup(a.id, { ms }), y = speedup(a.id, { ms, partners: true }); console.log(a.name.padEnd(16), 'casts', x.casts.toFixed(1).padStart(4), '| alone ×' + x.f.toFixed(2), `(${x.base.toFixed(0)}s without) | built ×` + y.f.toFixed(2), `(${y.base.toFixed(0)}s without)`); } }
module.exports = { trial, speedup };

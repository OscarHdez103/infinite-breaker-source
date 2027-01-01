/* Loads the simulation files into Node and provides an autopilot that plays runs headlessly. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const FILES = ['core', 'theme', 'meta', 'sim', 'news', 'status', 'upgrades', 'evolutions', 'levels', 'bosses', 'abilities', 'actives', 'links', 'relics', 'route', 'rooms', 'dares', 'prestige', 'flow', 'challenges', 'cheats', 'cards'];
function load() {
  const ctx = { console, Math, Date, JSON, Set, Map, Object, Array, Number, String, Error, Infinity, NaN, isFinite, btoa, atob, escape, unescape, encodeURIComponent, decodeURIComponent, setTimeout };
  ctx.globalThis = ctx; vm.createContext(ctx);
  for (const f of FILES) vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8'), ctx, { filename: f + '.js' });
  return ctx.IB;
}
/** Autopilot input. skill 0..1: reaction error & tracking quality. */
function makePilot(IB, skill = .8, rng = Math.random) {
  const C = IB.CFG;
  return function (R, inp) {
    inp.dir = 0; inp.mouseX = null;
    if (R.state === 'serve') { inp.mouseX = C.W / 2 + (rng() - .5) * 60; if (rng() < .05) inp.launch = true; return; }
    const p = R.paddle;
    // pick the most urgent ball: lowest time-to-paddle among descending balls
    let best = null, bt = Infinity;
    for (const b of R.balls) { if (b.stuck || b.held || b.grabbed) continue; if (b.vy > 0) { const t = (p.y - b.y) / b.vy; if (t < bt) { bt = t; best = b; } } }
    if (!best) best = R.balls.find(b => !b.stuck) || null;
    if (!best) return;
    // predict landing x with wall reflections
    let x = best.x, vx = best.vx;
    if (best.vy > 0) { x = best.x + vx * bt; const W = C.W; x = ((x % (2 * W)) + 2 * W) % (2 * W); if (x > W) x = 2 * W - x; }
    // human model: re-plan every 0.13s, error grows with game speed
    const m = Math.min(R.time.mult, IB.CFG.speed.simCap);
    if (!R._pl || R.realT - R._pl.t > .13) R._pl = { t: R.realT, e: (rng() - .5) * 2 * (1 - skill) * 90 * m ** 1.35 };
    const err = R._pl.e;
    // aim slightly off-centre toward nearest brick column for variety
    const t = IB.Sim.nearest(R, x, 300); const aim = t ? Math.max(-1, Math.min(1, (t.x + t.w / 2 - x) / 400)) * p.w * .25 : 0;
    inp.mouseX = x - aim + err;
    for (let i = 0; i < 3; i++) if (R.abilities[i] && R.abilities[i].cd <= 0 && rng() < .01) inp.ability[i] = true;
    if (R.upg.timebank && R.bank > 0 && R.time.mult > 1.6) inp.bank = true;
    if (R.balls.some(b => b.held) && rng() < .05) inp.launch = true;
    inp.hold = R.upg.charge && rng() < .5;
  };
}
/** Simple build AI: prefer rank-ups of owned, evolutions first, otherwise random. */
function chooseCard(R, rng) { const c = R.cards; let i = c.findIndex(x => x.kind === 'evo'); if (i < 0) i = Math.floor(rng() * c.length); return i; }
/** Play one full run. Returns summary. Throws on errors. */
function playRun(IB, save, o = {}) {
  const rng = IB.U.mulberry32(o.seed || 1), pilot = makePilot(IB, o.skill ?? .8, rng);
  const R = IB.Flow.start(save, { seed: o.seed || 1, startLevel: o.startLevel, metaOverride: o.metaOverride, challenge: o.challenge });
  const inp = { ability: [false, false, false] };
  const dt = IB.CFG.step, maxReal = o.maxReal || 3600;
  let steps = 0, clearWait = 0;
  while (!R.runOver && R.realT < maxReal && R.level <= (o.maxLevel || 1e9)) {
    if (R.phase === 'starter') { IB.Flow.pickStarter(R, 0); continue; }
    if (R.phase === 'draft') { if (R.cards && R.cards.length) IB.Flow.pickCard(R, chooseCard(R, rng)); else IB.Flow.skipDraft(R); continue; }
    if (R.phase === 'route') { IB.Flow.chooseRoute(R, Math.floor(rng() * R.routes.length)); continue; }
    if (R.phase === 'stop') {
      const st = R.stop;
      if (st.items) { for (const it of st.items) if (it.kind !== 'sell' && R.scrap >= it.cost) IB.Route.buyItem(R, it); IB.Flow.leaveStop(R); }
      else if (st.opts && st.opts.length) IB.Flow.stopChoose(R, Math.floor(rng() * st.opts.length)) || IB.Flow.leaveStop(R);
      else IB.Flow.leaveStop(R);
      continue;
    }
    if (R.state === 'clear') { IB.Flow.onClear(R); continue; }
    pilot(R, inp);
    IB.Sim.step(R, dt, inp);
    if (o.onStep) o.onStep(R, steps);
    steps++;
    if (o.check && steps % 60 === 0) o.check(R);
  }
  if (!R.runOver) IB.Sim.endRun(R);
  const pts = IB.Flow.finish(save, R);
  return { level: R.level, points: pts, realT: R.realT, steps, R };
}
module.exports = { load, makePilot, playRun, chooseCard };

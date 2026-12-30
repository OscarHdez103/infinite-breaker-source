/* Infinite Breaker — core utilities, configuration, event bus.
   Every file adds to the single global namespace IB. Simulation files never touch the DOM,
   so the whole game can also run headless (balance simulations, tests). */
var IB = (typeof globalThis !== 'undefined' ? globalThis : window).IB || {};
(typeof globalThis !== 'undefined' ? globalThis : window).IB = IB;

IB.U = (() => {
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const dist2 = (ax, ay, bx, by) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);
  function mulberry32(a) {
    return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  const SUF = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc', 'Ud', 'Dd', 'Td', 'Qad', 'Qid'];
  /** Format any non-negative number compactly: 999, 1.23K, 45.6M ... then 1.23e57. Safe for Infinity/NaN. */
  function fmt(n, dec) {
    if (!Number.isFinite(n)) return n > 0 ? '∞' : '0';
    const neg = n < 0; n = Math.abs(n);
    let s;
    if (n < 1000) s = dec != null && n < 100 && n % 1 ? n.toFixed(dec) : String(Math.floor(n));
    else {
      const e = Math.floor(Math.log10(n) / 3);
      if (e < SUF.length) { const v = n / 10 ** (e * 3); s = (v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : v.toFixed(0)) + SUF[e]; }
      else s = n.toExponential(2).replace('+', '');
    }
    return (neg ? '-' : '') + s;
  }
  const pct = (x, d = 0) => (x * 100).toFixed(d) + '%';
  const pick = (arr, rng = Math.random) => arr[Math.floor(rng() * arr.length)];
  function shuffle(a, rng = Math.random) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function weightedPick(items, wfn, rng = Math.random) {
    let tot = 0; for (const it of items) tot += Math.max(0, wfn(it));
    if (tot <= 0) return null;
    let r = rng() * tot; for (const it of items) { r -= Math.max(0, wfn(it)); if (r <= 0) return it; }
    return items[items.length - 1];
  }
  /** Diminishing helper used for every capped stat: value approaches cap, never exceeds it. */
  const capped = (raw, cap) => Math.min(raw, cap);
  const overflow = (raw, cap) => Math.max(0, raw - cap);
  /** Format a value given as a natural logarithm (for numbers far beyond 1e308). */
  function fmtL(ln, dec = 2) {
    if (!Number.isFinite(ln)) return ln > 0 ? '∞' : '0';
    if (ln < 690) return fmt(Math.exp(ln), dec);
    const l10 = ln / Math.LN10, e = Math.floor(l10), m = 10 ** (l10 - e);
    return m.toFixed(2) + 'e' + e;
  }
  /** Display a level-relative value v (hp/damage) whose real size is v·e^scaleLog. */
  /** Brick health text: one decimal below 10 (so every hit visibly lowers it), whole/compact numbers above. */
  const fmtS = (v, scaleLog = 0) => { if (!(v > 0)) return '0'; if (scaleLog >= 600) return fmtL(Math.log(v) + scaleLog); const x = v * Math.exp(scaleLog);
    return x < 10 ? String(Math.ceil(x * 10 - 1e-9) / 10) : fmt(Math.ceil(x - 1e-9)); };
  const logAdd = (a, b) => a === -Infinity ? b : b === -Infinity ? a : Math.max(a, b) + Math.log1p(Math.exp(-Math.abs(a - b)));
  /* Distances for people: the arena is about 10 bricks wide, so distances are given in brick widths (1 brick ≈ 120 units). */
  const bw = v => { const n = Math.round(v / 120 * 10) / 10; return `${n} brick width${n === 1 ? '' : 's'}`; };
  const bwShort = v => `${Math.round(v / 120 * 10) / 10} bricks`;
  const padPct = v => `${Math.round(v / 150 * 100)}%`;   // share of the starting paddle width
  return { clamp, lerp, dist2, mulberry32, fmt, fmtL, fmtS, logAdd, pct, pick, shuffle, weightedPick, capped, overflow, bw, bwShort, padPct };
})();

/** Event bus for presentation (render/audio/UI). Gameplay interactions use upgrade hooks in sim.js. */
IB.Bus = {
  _h: {},
  on(e, f) { (this._h[e] ||= []).push(f); return () => { this._h[e] = (this._h[e] || []).filter(x => x !== f); }; },
  // listeners are isolated: a presentation error (render/audio/UI) can never interrupt the simulation
  emit(e, p) { const l = this._h[e]; if (l) for (let i = 0; i < l.length; i++) { try { l[i](p); } catch (err) { if ((this.errors = (this.errors || 0) + 1) < 5) console.error('[bus:' + e + ']', err); } } },
  clear() { this._h = {}; },
};

IB.CFG = {
  W: 1280, H: 800,
  step: 1 / 120,                         // fixed physics step in real seconds
  field: { top: 96, side: 26, gap: 5, brickH: 28 },
  grid: { minCols: 10, maxCols: 18, minRows: 3, maxRows: 10 },
  paddle: { w: 150, h: 16, y: 742, keySpeed: 1500, dashDist: 300, dashTime: .12 },
  ball: { r: 8, speed: 520, maxR: 22 },
  serve: { y: 500, dropMult: .7, variance: .14 },
  lives: 3, maxLives: 9,
  maxBalls: 16,                           // hard physical limit; excess generation converts (see Replication)
  maxProjectiles: 220, maxParticles: 500, maxDebris: 90,
  secondaryBudget: 700,                   // secondary damage events per physics step before aggregation
  maxDepth: 5,                            // recursion depth for chained effects
  // Level pressure: speed = exp(k * max(0, t - grace)). +12% every 15 s (tuned up from the +10% starting target), never stops growing.
  speed: { k: Math.log(1.12) / 15, simCap: 8, projCap: 1.7, bands: [
    { name: 'Normal', at: 1, col: '#c9b48a' }, { name: 'Accelerated', at: 1.25, col: '#d9a54a' },
    { name: 'Dangerous', at: 1.6, col: '#e07b3c' }, { name: 'Overdrive', at: 2.2, col: '#d8492f' },
    { name: 'Critical', at: 3.2, col: '#b32626' }] },
  // Endless scaling (tuned by tests/balance.js)
  scale: { hpGrowth: 1.30, hpLinear: .04, hpQuad: .0017, evoHp: .8, rewardBase: 1.2, rewardGrowth: 1.038, rewardQuad: .00003, bossEvery: 10 },
};

/* OPTIONAL SYSTEMS ── one switch each, so they can be judged, turned off or removed without touching anything else.
     dares   — js/dares.js + js/dares_ui.js   (off: the old Pressure tiers come back in the menu)
     prestige — js/prestige.js + js/prestige_ui.js   (off: the Workshop works as it did before prestige)
   Settings → Developer → Cheats can flip them on a save (save.settings.features). See docs/ARCHITECTURE.md, "Optional systems". */
IB.Features = { dares: true, prestige: true };

/* ARENA SHAPES ─────────────────────────────────────────────────────────────────────────────
   A run is played in ONE shape from start to finish; the shape is saved with the run and
   restored with it, so rotating the device can never change it mid-run.
     wide — computers and phones held sideways (16:10, the original game)
     tall — phones held upright: narrower but taller, so everything is drawn bigger
   IB.World.set(shape) rewrites the size-dependent parts of IB.CFG (W, H, paddle, serve, grid,
   ball speed). Everything else reads IB.CFG at call time, so nothing caches the old size.
   Code that places things at fixed x positions designed for the wide arena (bosses) uses
   IB.World.sx() or builds in wide coordinates and is squeezed afterwards (see bosses.js). */
IB.World = (() => {
  const C = IB.CFG;
  const SHAPES = {
    wide: { W: 1280, H: 800, paddleY: 742, paddleW: 150, serveY: 500, top: 96, ballSpeed: 520, grid: { minCols: 10, maxCols: 18, minRows: 3, maxRows: 10 } },
    tall: { W: 760, H: 1120, paddleY: 1062, paddleW: 126, serveY: 700, top: 120, ballSpeed: 560, grid: { minCols: 6, maxCols: 10, minRows: 4, maxRows: 16 } },
  };
  let shape = 'wide';
  function set(s) {
    shape = SHAPES[s] ? s : 'wide'; const d = SHAPES[shape];
    C.W = d.W; C.H = d.H; C.paddle.y = d.paddleY; C.paddle.w = d.paddleW; C.serve.y = d.serveY; C.field.top = d.top; C.ball.speed = d.ballSpeed;
    C.grid = Object.assign({}, d.grid); return shape;
  }
  /** Scale an x coordinate or width that was designed for the wide arena. */
  const sx = v => v * C.W / SHAPES.wide.W;
  return { SHAPES, set, sx, get shape() { return shape; }, get tall() { return shape === 'tall'; }, aspect: s => SHAPES[s || shape].W / SHAPES[s || shape].H };
})();

/** Speed curve helpers, shared by sim, HUD and tests. */
IB.Speed = {
  multAt(t, k = IB.CFG.speed.k, grace = 0) { return Math.exp(k * Math.max(0, t - grace)); },
  band(mult) { const b = IB.CFG.speed.bands; let r = b[0]; for (const x of b) if (mult >= x.at) r = x; return r; },
  /** Real seconds until the next speed band (Infinity if none or paused growth). */
  timeToNext(T) { const b = IB.CFG.speed.bands[T.band + 1]; if (!b || !(T.kEff > 0)) return Infinity; return Math.max(0, (T.gEff || 0) + Math.log(b.at) / T.kEff - T.t); },
  bandIndex(mult) { const b = IB.CFG.speed.bands; let i = 0; b.forEach((x, j) => { if (mult >= x.at) i = j; }); return i; },
};
if (typeof module !== 'undefined') module.exports = IB;

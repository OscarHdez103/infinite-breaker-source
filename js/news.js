/* NEWS — everything that happens to you BETWEEN levels gets a proper screen instead of a line of text that fades away.
   Simulation side only (no DOM); the screen itself is news_ui.js. main.js shows it whenever R.news is not empty.
     push(R, { name, icon, tone, text, items, lost?, roll?, minor? })
       tone  'good' | 'bad' | 'mix'         items  what changed (see diff)      lost  what you did NOT get
       roll  { i, outs: [{ p, say, good, icon }] }  a random result, so the screen can show how it was drawn
       minor true: not worth stopping for; it becomes a small line on the next upgrade or map screen
     during(R, entry, fn)  runs fn and lists every change it made, so no caller has to describe its own rewards. */
IB.News = (() => {
  const MAX = 14, ready = R => IB.Upgrades.eligibleEvos(R).map(e => e.id);
  const snap = R => ({ upg: { ...R.upg }, evo: { ...R.evo }, relics: { ...R.relics }, curses: R.curses.slice(), lives: R.lives, scrap: R.scrap, points: R.points, ready: ready(R) });
  function diff(R, a) {
    const out = [], ids = new Set(Object.keys(a.upg).concat(Object.keys(R.upg)));
    for (const id of ids) { const f = a.upg[id] || 0, to = R.upg[id] || 0; if (f !== to) out.push({ t: 'ranks', fam: id, from: f, to }); }
    for (const id in a.evo) if (!R.evo[id]) out.push({ t: 'evoLost', id });
    for (const id in R.evo) if (!a.evo[id]) out.push({ t: 'evo', id });
    for (const id in R.relics) { const n = R.relics[id] - (a.relics[id] || 0); if (n > 0) out.push({ t: 'relic', id, n, have: R.relics[id] }); }
    for (const id of R.curses) if (!a.curses.includes(id)) out.push({ t: 'curse', id });
    for (const id of a.curses) if (!R.curses.includes(id)) out.push({ t: 'lift', id });
    if (R.lives !== a.lives) out.push({ t: 'lives', from: a.lives, to: R.lives });
    if (Math.floor(R.scrap) !== Math.floor(a.scrap)) out.push({ t: 'scrap', from: Math.floor(a.scrap), to: Math.floor(R.scrap) });
    if (Math.abs(R.points - a.points) >= 1) out.push({ t: 'points', n: R.points - a.points, to: R.points });
    for (const id of ready(R)) if (!a.ready.includes(id)) out.push({ t: 'ready', id });
    return out;
  }
  function push(R, e) { const L = e.minor ? (R.minor ||= []) : (R.news ||= []); e.items ||= []; e.lvl = R.level; L.push(e); if (L.length > MAX) L.shift(); return e; }
  function during(R, e, fn) { const a = snap(R); fn(); e.items = diff(R, a).concat(e.items || []); return push(R, e); }
  /** Effects that change nothing you can count right now (an extra pick, a tougher level) are listed by their own text. */
  const COUNTED = new Set(['ranks', 'lose', 'evo', 'relic', 'curse', 'lift', 'lives', 'scrap', 'halfScrap', 'capsule']);
  const texts = (R, list, all) => (list || []).filter(e => all || !COUNTED.has(e.t)).map(e => ({ t: 'fx', e, text: IB.Route.describe(R, e).text }));
  return { snap, diff, push, during, texts };
})();

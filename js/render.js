/* Renderer — fantasy-industrial look: dark umber ironwork, warm brass, textured materials, no neon.
   Static art (background, brick materials, crack stages) is pre-rendered into sprite caches. */
IB.Render = (() => {
  const C = IB.CFG, { clamp, fmt } = IB.U;
  const PAL = { bg: '#15110d', plate: '#211a14', rivet: '#3b3026', ink: '#efe3c8', mute: '#a89a80', brass: '#c4934a', brassD: '#6e5124', copper: '#b0643a', iron: '#4a4c4f', steel: '#9aa0a6',
    danger: '#b3402a', warn: '#d9a54a', heat: '#e0782f', frost: '#a9c4cf', poison: '#8fa344', rust: '#9b5a2a', shock: '#e8dca0', mark: '#9c2f3f' };
  const MAT = {
    stone: { a: '#7a7064', b: '#544c43', speck: '#8d8476', edge: '#2a241e' },
    stone0: { a: '#b49a72', b: '#7e6848', speck: '#c8b088', edge: '#3a2c1c' }, stone1: { a: '#8f8676', b: '#635b4f', speck: '#a39a8a', edge: '#2e2820' },
    stone2: { a: '#6a6460', b: '#45403c', speck: '#7c7670', edge: '#221e1b' }, stone3: { a: '#4a4644', b: '#2c2a29', speck: '#5c5856', edge: '#141312' }, iron: { a: '#5d6166', b: '#363a3e', speck: '#6c7076', edge: '#1d1f21' },
    brass: { a: '#c99a52', b: '#7a5a2a', speck: '#dcb06a', edge: '#3a2a12' }, keg: { a: '#8a5a34', b: '#5a3820', speck: '#9a6a40', edge: '#2a1a0e' },
    copper: { a: '#b8724a', b: '#6e3e24', speck: '#cf8a5c', edge: '#321a0e' }, moss: { a: '#6d6a58', b: '#4a4a3a', speck: '#7f8a4a', edge: '#262618' },
    cannon: { a: '#4e5155', b: '#2c2f32', speck: '#5d6064', edge: '#141516' }, gold: { a: '#d8aa48', b: '#8a6420', speck: '#f0cf78', edge: '#4a3410' },
    crystal: { a: '#b9c6c6', b: '#7d8f93', speck: '#e2e8e6', edge: '#3c4a4e' }, phase: { a: '#55524f', b: '#33312f', speck: '#6c6863', edge: '#1a1918' },
    box: { a: '#7a6444', b: '#4a3a24', speck: '#c4a060', edge: '#241a0e' }, fuse: { a: '#5a2e26', b: '#341814', speck: '#d0603a', edge: '#180806' },
    relay: { a: '#5a5e62', b: '#383b3e', speck: '#b0643a', edge: '#1c1d1f' }, boss: { a: '#5b5048', b: '#2f2823', speck: '#6e6258', edge: '#15110e' },
  };
  let minR = 0, minPadH = 0;
  const POL = ['#e8a33a', '#4aa3e0'];   // Polarity: amber, blue
  let cv, ctx, scale = 1, dpr = 1, bg = null, sprites = new Map(), cracks = new Map(), settings = { fx: 1, shake: 1, reducedMotion: false, numbers: true };
  const fx = { parts: [], rings: [], arcs: [], nums: [], flashes: [], texts: [], chunks: [], motes: [], sweep: 0, flash: 0, combo: null, shake: 0 };
  function init(canvas) { cv = canvas; ctx = cv.getContext('2d'); }
  function setSettings(s) { settings = Object.assign(settings, s); }
  /* The canvas always shows the whole arena (the arena itself changes shape per run: see IB.World). */
  let qcap = 2, lastW = 0, lastH = 0;
  const view = () => ({ camX: 0, viewW: C.W });
  const QUAL = { high: 2, balanced: 1.5, low: 1 };
  function setQuality(q) { qcap = QUAL[q] || (typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches ? 1.5 : 2); if (lastW) resize(lastW, lastH, true); }
  function lowerQuality() { if (qcap <= 1) return false; qcap = qcap > 1.5 ? 1.5 : 1; if (lastW) resize(lastW, lastH, true); return true; }
  function resize(w, h) {
    dpr = Math.min(qcap, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
    if (w < 2 || h < 2) return false; lastW = w; lastH = h;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); scale = cv.width / C.W;
    sprites.clear(); cracks.clear(); bg = buildBg(); return true;
  }
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
  function noise(g, w, h, col, n, sz = 1.2) { g.fillStyle = col; for (let i = 0; i < n; i++) { const x = Math.random() * w, y = Math.random() * h; g.globalAlpha = .15 + Math.random() * .35; g.fillRect(x, y, sz, sz); } g.globalAlpha = 1; }
  const T = () => IB.Theme.get().cv;
  function buildBg() {
    const c = mk(C.W * scale, C.H * scale), g = c.getContext('2d'); g.scale(scale, scale); const th = T();
    const gr = g.createLinearGradient(0, 0, 0, C.H); gr.addColorStop(0, th.top); gr.addColorStop(1, th.bot);
    g.fillStyle = gr; g.fillRect(0, 0, C.W, C.H);
    // riveted iron plates
    const pw = 160, ph = 100;
    for (let y = 0; y < C.H; y += ph) for (let x = (y / ph) % 2 ? -pw / 2 : 0; x < C.W; x += pw) {
      g.fillStyle = th.plate; g.fillRect(x + 1, y + 1, pw - 2, ph - 2);
      g.strokeStyle = th.seam; g.lineWidth = 1.5; g.strokeRect(x + 1, y + 1, pw - 2, ph - 2);
      g.strokeStyle = th.hi; g.lineWidth = 1; g.beginPath(); g.moveTo(x + 2, y + ph - 2); g.lineTo(x + 2, y + 2); g.lineTo(x + pw - 2, y + 2); g.stroke();
      for (const [rx, ry] of [[8, 8], [pw - 8, 8], [8, ph - 8], [pw - 8, ph - 8]]) { g.fillStyle = th.rivet; g.beginPath(); g.arc(x + rx, y + ry, 2.6, 0, 7); g.fill(); }
    }
    g.setTransform(1, 0, 0, 1, 0, 0); noise(g, c.width, c.height, th.rivet, 2200, 1.5 * scale);
    g.scale(scale, scale);
    const v = g.createRadialGradient(C.W / 2, C.H * .45, C.H * .2, C.W / 2, C.H * .45, C.W * .75); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, th.vig);
    g.fillStyle = v; g.fillRect(0, 0, C.W, C.H);
    const fl = g.createLinearGradient(0, C.H - 26, 0, C.H); fl.addColorStop(0, `rgba(${th.floor},0)`); fl.addColorStop(1, `rgba(${th.floor},.18)`); g.fillStyle = fl; g.fillRect(0, C.H - 26, C.W, 26);
    return c;
  }
  /** Brick body sprite per material & size. */
  function sprite(mat, w, h) {
    const key = mat + '|' + Math.round(w) + '|' + Math.round(h); let s = sprites.get(key); if (s) return s;
    const m = MAT[mat] || MAT.stone, W = w * scale, Hh = h * scale, c = mk(W + 4 * scale, Hh + 6 * scale), g = c.getContext('2d');
    g.scale(scale, scale);
    const r = Math.min(5, h * .2);
    g.fillStyle = 'rgba(0,0,0,.4)'; rr(g, 2, 4, w, h, r); g.fill();
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, m.a); gr.addColorStop(1, m.b); g.fillStyle = gr; rr(g, 0, 0, w, h, r); g.fill();
    g.save(); rr(g, 0, 0, w, h, r); g.clip();
    for (let i = 0; i < w * h / 18; i++) { g.fillStyle = m.speck; g.globalAlpha = .08 + Math.random() * .22; g.fillRect(Math.random() * w, Math.random() * h, 1.4, 1.4); }
    g.globalAlpha = 1;
    if (mat.startsWith('stone') || mat === 'moss') { g.strokeStyle = 'rgba(0,0,0,.22)'; g.lineWidth = 1; g.beginPath(); g.moveTo(w * .45, 0); g.lineTo(w * .48, h); g.stroke(); }
    if (mat === 'moss') { g.fillStyle = '#6f7a3a'; for (let i = 0; i < 6; i++) { g.globalAlpha = .35 + Math.random() * .3; g.beginPath(); g.ellipse(Math.random() * w, h * (.6 + Math.random() * .4), 4 + Math.random() * 8, 2 + Math.random() * 3, 0, 0, 7); g.fill(); } g.globalAlpha = 1; }
    if (mat === 'iron' || mat === 'cannon' || mat === 'relay' || mat === 'boss') for (const [x, y] of [[5, 5], [w - 5, 5], [5, h - 5], [w - 5, h - 5]]) { g.fillStyle = '#26282a'; g.beginPath(); g.arc(x, y, 2.2, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.arc(x - .6, y - .6, .8, 0, 7); g.fill(); }
    if (mat === 'brass') { g.strokeStyle = 'rgba(60,40,10,.35)'; for (let x = 6; x < w; x += 7) { g.beginPath(); g.moveTo(x, 2); g.lineTo(x, h - 2); g.stroke(); } }
    if (mat === 'keg') { g.strokeStyle = 'rgba(30,18,8,.5)'; for (let x = 7; x < w; x += 9) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } g.fillStyle = '#3d3f42'; g.fillRect(0, h * .2, w, 3); g.fillRect(0, h * .72, w, 3); g.fillStyle = '#9a2a1e'; g.beginPath(); g.moveTo(w / 2, h * .28); g.lineTo(w / 2 + 6, h * .7); g.lineTo(w / 2 - 6, h * .7); g.fill(); }
    if (mat === 'copper') { g.strokeStyle = 'rgba(40,18,8,.55)'; g.lineWidth = 1.5; for (let x = 4; x < w; x += 5) { g.beginPath(); g.moveTo(x, 3); g.lineTo(x + 2, h - 3); g.stroke(); } }
    if (mat === 'cannon') { g.fillStyle = '#1a1b1c'; g.beginPath(); g.arc(w / 2, h * .62, Math.min(w, h) * .26, 0, 7); g.fill(); g.strokeStyle = '#6a6d70'; g.lineWidth = 2; g.stroke(); }
    if (mat === 'gold') { g.fillStyle = 'rgba(255,240,190,.35)'; g.beginPath(); g.moveTo(w * .1, h * .25); g.lineTo(w * .5, h * .12); g.lineTo(w * .4, h * .32); g.fill(); }
    if (mat === 'crystal') { g.strokeStyle = 'rgba(40,60,66,.45)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, h); g.lineTo(w * .3, 0); g.lineTo(w * .6, h); g.lineTo(w * .85, 0); g.stroke(); g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.moveTo(w * .3, 0); g.lineTo(w * .45, h * .5); g.lineTo(w * .6, 0); g.fill(); }
    if (mat === 'relay') { g.fillStyle = PAL.copper; g.beginPath(); g.arc(w - 9, h / 2, 4, 0, 7); g.fill(); }
    g.restore();
    // bevel
    g.strokeStyle = 'rgba(255,240,215,.22)'; g.lineWidth = 1; g.beginPath(); g.moveTo(1.5, h - 2); g.lineTo(1.5, 1.5); g.lineTo(w - 2, 1.5); g.stroke();
    g.strokeStyle = m.edge; g.lineWidth = 1.2; rr(g, .5, .5, w - 1, h - 1, r); g.stroke();
    sprites.set(key, c); return c;
  }
  function crackSprite(w, h, stage) {
    const key = Math.round(w) + '|' + Math.round(h) + '|' + stage; let s = cracks.get(key); if (s) return s;
    const c = mk(w * scale, h * scale), g = c.getContext('2d'); g.scale(scale, scale);
    g.strokeStyle = 'rgba(12,8,5,.7)'; g.lineWidth = 1.2;
    const n = stage * 2;
    for (let i = 0; i < n; i++) { let x = Math.random() * w, y = Math.random() * h; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (Math.random() - .5) * w * .3; y += (Math.random() - .5) * h * .6; g.lineTo(x, y); } g.stroke(); }
    cracks.set(key, c); return c;
  }
  function rr(g, x, y, w, h, r) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); }

  /* ---------------- effects fed by the event bus ---------------- */
  const cap = (a, n) => { if (a.length > n) a.splice(0, a.length - n); };
  function particles(x, y, col, n, sp, life = .6, size = 3, grav = 600) {
    n = Math.round(n * settings.fx * (settings.reducedMotion ? .4 : 1));
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, s = sp * (.3 + Math.random()); fx.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - sp * .3, life, max: life, size: size * (.6 + Math.random() * .8), col, grav, rot: Math.random() * 6 }); }
    cap(fx.parts, C.maxParticles);
  }
  function ring(x, y, rad, col, w = 2, life = .35) { fx.rings.push({ x, y, rad, col, w, life, max: life }); cap(fx.rings, 60); }
  function num(x, y, v, crit) { if (!settings.numbers) return; const ex = fx.nums.find(n => !n.done && Math.abs(n.x - x) < 30 && Math.abs(n.y - y) < 20 && n.life > .5); if (ex && !crit) { ex.v += v; return; }
    fx.nums.push({ x, y, v, crit, life: .8, max: .8 }); cap(fx.nums, 40); }
  let scaleLog = 0;
  function shake(a) { if (!settings.reducedMotion) fx.shake = Math.min(18, Math.max(fx.shake, a * settings.shake)); }
  const matCol = t => (MAT[(t.type && IB.Bricks.types[t.type] && IB.Bricks.types[t.type].mat) || 'stone'] || MAT.stone).a;
  /* icon drawing (shared emblem geometry) */
  const pcache = new Map();
  function paths(key) { let p = pcache.get(key); if (p) return p; const src = IB.Cards.icon(key); p = src.map(d => ({ fill: d[0] === '*', path: new Path2D(d[0] === '*' ? d.slice(1) : d) })); pcache.set(key, p); return p; }
  function drawIcon(key, x, y, size, col) {
    ctx.save(); ctx.translate(x - size / 2, y - size / 2); ctx.scale(size / 24, size / 24);
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const p of paths(key)) p.fill ? ctx.fill(p.path) : ctx.stroke(p.path);
    ctx.restore();
  }
  function floatText(x, y, text, col) { fx.texts.push({ x, y, text, col, life: 1.6, max: 1.6 }); cap(fx.texts, 12); }
  function hookBus(Bus) {
    Bus.on('palette', () => { if (cv && cv.width > 2) bg = buildBg(); });
    Bus.on('pickupText', e => floatText(e.x, e.y, e.text, e.good ? IB.Theme.get().ui.good : IB.Theme.get().ui.danger));
    Bus.on('dmg', ev => { if (ev.direct || ev.crit || ev.amt > ev.t.maxHp * .25) num(ev.x, ev.y, ev.amt, ev.crit); if (ev.direct) particles(ev.x, ev.y, matCol(ev.t), 3, 120, .35, 2.5); });
    Bus.on('kill', ev => { const t = ev.t; particles(t.x + t.w / 2, t.y + t.h / 2, matCol(t), 8, 220, .8, 4);
      if (!settings.reducedMotion && fx.chunks.length < 140) { const n = t.boss ? 10 : 4; for (let i = 0; i < n; i++) fx.chunks.push({ x: t.x + Math.random() * t.w, y: t.y + Math.random() * t.h, vx: (Math.random() - .5) * 260, vy: -80 - Math.random() * 220,
        w: 6 + Math.random() * Math.min(18, t.w / 4), h: 4 + Math.random() * Math.min(9, t.h / 3), rot: Math.random() * 6, vr: (Math.random() - .5) * 14, col: matCol(t), life: 1.3, max: 1.3 }); }
      if (t.boss && t.role === 'core') { shake(16); ring(t.x + t.w / 2, t.y + t.h / 2, 400, PAL.brass, 4, .9); } });
    Bus.on('levelClear', () => { if (settings.reducedMotion) return; fx.sweep = 1; const ui = IB.Theme.get().ui;
      for (let i = 0; i < 40; i++) fx.chunks.push({ x: Math.random() * C.W, y: C.H + 10, vx: (Math.random() - .5) * 200, vy: -500 - Math.random() * 500, w: 5 + Math.random() * 6, h: 3 + Math.random() * 4, rot: Math.random() * 6, vr: (Math.random() - .5) * 18,
        col: [ui.acc, ui.accL, ui.good, ui.warn][i % 4], life: 1.8, max: 1.8 }); });
    Bus.on('wave', () => { fx.wave = 1; });
    Bus.on('cloud', () => { fx.cloud = 1.2; });
    Bus.on('comboMilestone', e => { fx.combo = { n: e.n, life: 1.6, max: 1.6 }; });
    Bus.on('blast', b => { ring(b.x, b.y, b.rad, b.type === 'shock' ? 'rgba(232,220,160,.8)' : 'rgba(224,150,70,.85)', b.type === 'shock' ? 1.5 : 3); if (b.type !== 'shock') { particles(b.x, b.y, '#d98a3a', 8, 200, .45, 3, 200); shake(3); } });
    Bus.on('band', onBand);
    Bus.on('tremor', e => { for (const [x, y] of e.row) fx.arcs.push({ x1: e.x, y1: e.y, x2: x, y2: y, life: .16, max: .16, col: 'rgba(200,170,120,.8)' }); cap(fx.arcs, 60); });
    Bus.on('lava', e => { fx.arcs.push({ x1: e.x, y1: e.y, x2: e.x, y2: e.y2, life: .25, max: .25, col: 'rgba(230,110,40,.9)' }); cap(fx.arcs, 60); });
    Bus.on('opening', e => ring(e.x, e.y, 60, 'rgba(240,210,140,.9)', 3));
    Bus.on('portal', a => { fx.arcs.push({ x1: a.x1, y1: a.y1, x2: a.x2, y2: a.y2, life: .3, max: .3, col: 'rgba(180,160,250,.9)' }); cap(fx.arcs, 60); });
    Bus.on('beat', e => ring(e.x, e.y, 70, 'rgba(160,220,200,.9)', 2));
    Bus.on('gild', t => ring(t.x + t.w / 2, t.y + t.h / 2, 40, 'rgba(240,200,90,.95)', 2));
    Bus.on('arc', a => { fx.arcs.push(Object.assign({ life: .18, max: .18 }, a)); cap(fx.arcs, 60); });
    Bus.on('repair', a => fx.arcs.push(Object.assign({ life: .3, max: .3, kind: 'repair' }, a)));
    Bus.on('intercept', a => fx.arcs.push(Object.assign({ life: .15, max: .15, kind: 'laser' }, a)));
    Bus.on('paddle', ev => { if (ev.perfect) { ring(ev.ball.x, ev.ball.y, 40, 'rgba(240,210,140,.9)', 2, .3); particles(ev.ball.x, ev.ball.y, '#f0d08a', 6, 160, .4, 2); } });
    Bus.on('lifeLost', () => shake(10));
    Bus.on('stun', e => { shake(4 + 2 * Math.min(4, e.n || 1)); if (e.n > 1 && last) floatText(last.paddle.x, last.paddle.y - 46, `Stun ×${e.n}`, IB.Theme.get().ui.danger); });
    Bus.on('unfold', () => { if (last && last.boss) { const c = last.boss.core.role ? last.boss.core : last.bricks.find(b => b.alive && b.role === 'heart'); if (c) ring(c.x + c.w / 2, c.y + c.h / 2, 260, 'rgba(255,190,210,.8)', 3, .7); } });
    Bus.on('serveBack', e => { fx.arcs.push({ x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2, life: .35, max: .35, col: 'rgba(240,200,90,.95)' }); ring(e.x1, e.y1, 60, 'rgba(240,200,90,.95)', 4); shake(4); });
    Bus.on('click', e => { ring(e.x, e.y, 70, 'rgba(143,196,136,.95)', 4); floatText(e.x, e.y - 44, `Click ${e.n} of 3`, IB.Theme.get().ui.good); });
    Bus.on('burn', () => shake(6));
    Bus.on('flare', f => ring(f.x, f.y, 70, 'rgba(224,120,47,.9)', 3));
    Bus.on('shatter', t => particles(t.x + t.w / 2, t.y + t.h / 2, PAL.frost, 14, 260, .6, 3));
    Bus.on('fuse', f => ring(f.x, f.y, 50, 'rgba(200,190,170,.9)', 2.5));
    Bus.on('net', b => ring(b.x, C.H - 6, 60, 'rgba(196,147,74,.9)', 2));
    Bus.on('ability', e => { shake(e.auto ? 2 : 5); });
    Bus.on('volley', e => ring(e.x, e.y - 30, 130, 'rgba(240,210,140,.9)', 4));
    Bus.on('smash', t => particles(t.x + t.w / 2, t.y + t.h / 2, matCol(t), 5, 200, .7, 4));
    Bus.on('bloodPrice', () => { shake(4); });
    Bus.on('emp', e => { ring(e.x, e.y, 520, 'rgba(143,208,224,.8)', 3, .7); });
    Bus.on('botRage', () => floatText(C.W / 2, C.H * .5, 'The bots attack!', IB.Theme.get().ui.danger));
    Bus.on('rewind', e => { if (e.fx != null) { fx.arcs.push({ x1: e.fx, y1: e.fy, x2: e.x, y2: e.y, life: .7, max: .7, kind: 'rewind' }); ring(e.x, e.y, 90, 'rgba(120,205,200,.9)', 4, .7); floatText(e.x, e.y - 34, `Rewind! ${e.left} left`, IB.Theme.get().ui.good); } });
    Bus.on('discharge', () => shake(6));
  }
  function updateFx(dt) {
    for (const p of fx.parts) { p.life -= dt; p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += dt * 6; }
    fx.parts = fx.parts.filter(p => p.life > 0);
    for (const a of [fx.rings, fx.arcs, fx.nums, fx.texts]) for (const r of a) r.life -= dt;
    fx.rings = fx.rings.filter(r => r.life > 0); fx.arcs = fx.arcs.filter(r => r.life > 0); fx.nums = fx.nums.filter(r => r.life > 0); fx.texts = fx.texts.filter(r => r.life > 0);
    fx.shake = Math.max(0, fx.shake - dt * 40);
    for (const c of fx.chunks) { c.life -= dt; c.vy += 900 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.rot += c.vr * dt; if (c.y > C.H - 6 && c.vy > 0) { c.y = C.H - 6; c.vy *= -.35; c.vx *= .7; c.vr *= .5; } }
    fx.chunks = fx.chunks.filter(c => c.life > 0);
    if (fx.sweep > 0) fx.sweep = Math.max(0, fx.sweep - dt * 1.4); if (fx.wave > 0) fx.wave = Math.max(0, fx.wave - dt * 1.6); if (fx.cloud > 0) fx.cloud -= dt; if (fx.flash > 0) fx.flash = Math.max(0, fx.flash - dt); if (fx.combo && (fx.combo.life -= dt) <= 0) fx.combo = null;
    // ambient motes: slow dust drifting up through the arena
    if (fx.motes.length < (settings.reducedMotion ? 0 : 34)) fx.motes.push({ x: Math.random() * C.W, y: C.H + Math.random() * 40, vy: -8 - Math.random() * 18, ph: Math.random() * 6, r: .8 + Math.random() * 1.6 });
    for (const m of fx.motes) { m.y += m.vy * dt; m.ph += dt; m.x += Math.sin(m.ph) * 6 * dt; } fx.motes = fx.motes.filter(m => m.y > -10);
  }

  /* ---------------- main draw ---------------- */
  function draw(R, alpha, rdt) {
    updateFx(rdt);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (bg) ctx.drawImage(bg, 0, 0);
    const sh = fx.shake, sx = (Math.random() - .5) * sh, sy = (Math.random() - .5) * sh;
    ctx.setTransform(scale, 0, 0, scale, sx * scale, sy * scale);
    if (!R) return; last = R;
    minR = 3.6 * dpr / scale; minPadH = 7 * dpr / scale;   // never draw the ball or paddle too small to see
    scaleLog = R.scaleLog || 0;
    { const ac = IB.Theme.get().ui.accL; ctx.fillStyle = ac; for (const m of fx.motes) { ctx.globalAlpha = .08 + .06 * Math.sin(m.ph * 2); ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, 7); ctx.fill(); } ctx.globalAlpha = 1; }
    drawZones(R, 'under');
    if (R.boss) drawBossArt(R);
    drawLinks(R);
    for (const t of R.bricks) if (t.alive) drawBrick(R, t);
    for (const t of R.bricks) if (t.alive && (t.rigged || t.fix)) { const x = t.x + t.w - 9, y = t.y + 8; if (t.fix) { ctx.fillStyle = '#c9b48a'; for (let i = 0; i < t.fix; i++) ctx.fillRect(t.x + 5 + i * 8, t.y + t.h - 7, 6, 3); } if (t.rigged) { ctx.fillStyle = '#26221d'; circ(x, y, 7); ctx.fill(); ctx.fillStyle = (R.realT * 3 | 0) % 2 ? '#ffb25a' : '#a03826'; circ(x, y, 3.2); ctx.fill(); } }
    for (const e of R.enemies) if (e.alive) drawEnemy(R, e);
    drawMech(R, rdt); if (R.ents && R.ents.length) drawEnts(R);
    drawMines(R);
    drawPickups(R);
    drawProjectiles(R);
    drawHostile(R);
    drawFx();
    drawNet(R);
    drawPaddle(R);
    drawSummons(R);
    if (R.upg.sentry) for (const side of [0, 1]) { const x = side ? C.W - 14 : 14, y = C.paddle.y - 230; ctx.fillStyle = '#4a4c4f'; rr(ctx, x - 9, y - 12, 18, 24, 4); ctx.fill(); ctx.fillStyle = T().padA; ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fill(); }
    R.blackout = R.temp.some(e => e.id === 'blackout');
    for (const b of R.balls) drawBall(R, b);
    drawZones(R, 'over');
    drawNums();
    for (const t of fx.texts) { const k = t.life / t.max; ctx.globalAlpha = Math.min(1, k * 2); ctx.font = '700 22px "Barlow Semi Condensed", sans-serif'; ctx.textAlign = 'center';
      const y = t.y - (1 - k) * 50; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10,10,12,.85)'; ctx.strokeText(t.text, t.x, y); ctx.fillStyle = t.col; ctx.fillText(t.text, t.x, y); }
    ctx.globalAlpha = 1;
    drawOverlayFx();
    for (const f of layers) f(ctx, R, C, rdt);
    if (R.boss) drawBossBar(R);
    drawPressure(R, rdt);
  }
  function drawLinks(R) {
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(176,100,58,.35)'; ctx.setLineDash([3, 4]);
    ctx.beginPath();
    for (const t of R.bricks) if (t.alive && t.shieldedBy && t.shieldedBy.alive) { const s = t.shieldedBy; ctx.moveTo(s.x + s.w / 2, s.y + s.h / 2); ctx.lineTo(t.x + t.w / 2, t.y + t.h / 2); }
    for (const t of R.bricks) if (t.alive && t.partner && t.partner.alive && t.id < t.partner.id) { const s = t.partner; ctx.moveTo(s.x + s.w / 2, s.y + s.h / 2); ctx.lineTo(t.x + t.w / 2, t.y + t.h / 2); }
    ctx.stroke(); ctx.setLineDash([]);
  }
  function drawBrick(R, t) {
    const T = IB.Bricks.types[t.type] || IB.Bricks.types.stone;
    let mat = t.boss || t.role ? (t.type && t.type !== 'boss' ? T.mat : 'boss') : T.mat;
    if (mat === 'stone' && t.shade != null) mat = 'stone' + t.shade;
    let x = t.x, y = t.y, w = t.w, h = t.h;
    const hit = t.hitT > 0 ? t.hitT / .12 : 0;
    if (hit) { x -= hit * 1.2; y -= hit * 1.2; w += hit * 2.4; h += hit * 2.4; }
    ctx.globalAlpha = t.phaseOff ? .3 : 1;
    if (t.shape) { ctx.save(); IB.BossArt.SHAPE[t.shape](ctx, R, t, hit); ctx.restore(); } else ctx.drawImage(sprite(mat, Math.round(t.w), Math.round(t.h)), x, y, w + 4, h + 6);
    const f = t.hp / t.maxHp;
    if (f < .75 && (!t.shape || ['safe', 'lamp', 'queen'].includes(t.shape))) ctx.drawImage(crackSprite(t.w, t.h, f < .25 ? 3 : f < .5 ? 2 : 1), x, y, w, h);
    if (t.role && !t.shape) drawRole(R, t, x, y, w, h);
    const st = t.st;
    if (st) {
      if (st.heat > 0 || st.burn > 0) { const k = clamp(st.heat / 100, 0, 1) * .45 + (st.burn > 0 ? .25 + Math.random() * .1 : 0); const g = ctx.createLinearGradient(0, y + h, 0, y); g.addColorStop(0, `rgba(224,120,47,${k})`); g.addColorStop(1, 'rgba(224,120,47,0)'); ctx.fillStyle = g; ctx.fillRect(x, y, w, h); }
      if (st.frozen > 0) { ctx.fillStyle = 'rgba(200,220,228,.45)'; ctx.fillRect(x, y, w, h); ctx.strokeStyle = 'rgba(235,245,248,.8)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + 3, y + 3); ctx.lineTo(x + w * .4, y + h - 3); ctx.moveTo(x + w * .6, y + 3); ctx.lineTo(x + w - 4, y + h * .7); ctx.stroke(); }
      else if (st.chill > 0) { ctx.strokeStyle = `rgba(190,214,222,${.25 + st.chill / 160})`; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2); }
      if (st.poison > 0) { ctx.fillStyle = PAL.poison; const n = Math.min(5, 1 + Math.floor(Math.log10(1 + st.poison * 3))); for (let i = 0; i < n; i++) { ctx.beginPath(); ctx.arc(x + 6 + i * 6, y + h - 4, 2, 0, 7); ctx.fill(); } }
      if (st.corro > 0) { ctx.fillStyle = 'rgba(155,90,42,.6)'; for (let i = 0; i < st.corro; i++) ctx.fillRect(x + w - 6 - i * 5, y + 3, 3, 3); }
      if (st.fract > 0) ctx.drawImage(crackSprite(t.w, t.h, Math.min(3, st.fract)), x, y, w, h);
      if (st.mark > 0) { ctx.fillStyle = PAL.mark; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 9, y); ctx.lineTo(x, y + 9); ctx.fill(); }
      if (st.charges > 0) { for (let i = 0; i < st.charges; i++) { ctx.fillStyle = '#8f2a1c'; ctx.beginPath(); ctx.arc(x + w / 2 - (st.charges - 1) * 4 + i * 8, y + 3, 3, 0, 7); ctx.fill(); ctx.fillStyle = '#e0a060'; ctx.fillRect(x + w / 2 - (st.charges - 1) * 4 + i * 8 - .5, y, 1, 2); } }
    }
    if (t.type === 'strongbox') { ctx.strokeStyle = 'rgba(232,200,120,.85)'; ctx.lineWidth = 2; ctx.strokeRect(x + 3, y + 3, w - 6, h - 6); ctx.beginPath(); ctx.moveTo(x + w / 2, y + 3); ctx.lineTo(x + w / 2, y + h - 3); ctx.stroke(); }
    if (t.type === 'fuse') { const k = t.lit ? Math.max(0, t.fuse / 3) : 1; ctx.strokeStyle = t.lit ? (Math.sin(performance.now() / (40 + 120 * k)) > 0 ? '#ffcf6a' : '#e0603a') : 'rgba(224,96,58,.8)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(x + w - 11, y + h / 2, 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); ctx.stroke(); }
    if (t.crystal) { ctx.strokeStyle = 'rgba(225,240,245,.75)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x + w - 14, y + 2); ctx.lineTo(x + w - 4, y + h / 2); ctx.lineTo(x + w - 12, y + h - 2); ctx.closePath(); ctx.stroke(); }
    if (t.infected) { ctx.fillStyle = 'rgba(143,163,68,.85)'; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(x + 6 + ((t.id * 7 + i * 13) % (w - 12)), y + 6 + ((t.id * 3 + i * 5) % (h - 10)), 2.2, 0, 7); ctx.fill(); } }
    if (t.armor > 0) { ctx.fillStyle = '#7d8187'; for (let i = 0; i < Math.min(t.armor, 8); i++) { ctx.fillRect(x + 4 + i * 7, y + h - 5, 5, 3); } }
    if (t.shieldedBy && t.shieldedBy.alive) { ctx.strokeStyle = 'rgba(176,100,58,.75)'; ctx.lineWidth = 1.5; ctx.setLineDash([2, 3]); ctx.strokeRect(x - 1.5, y - 1.5, w + 3, h + 3); ctx.setLineDash([]); }
    if (t.bounty) { ctx.strokeStyle = '#d8aa48'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2); }
    if (t.weak) { const r = Math.min(w, h) * .38 + Math.sin(R.realT * 8) * 1.5; ctx.strokeStyle = '#f0d08a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, r, 0, 7); ctx.moveTo(x + w / 2 - r - 4, y + h / 2); ctx.lineTo(x + w / 2 - r + 3, y + h / 2); ctx.moveTo(x + w / 2 + r + 4, y + h / 2); ctx.lineTo(x + w / 2 + r - 3, y + h / 2); ctx.stroke(); }
    ctx.globalAlpha = 1;
    // Polarity colour stripe and Midas gilding
    if (t.pol != null && R.upg.polarity) { ctx.fillStyle = t.pol ? POL[1] : POL[0]; ctx.fillRect(x + 2, y + 1, w - 4, 4); }
    if (t.gilded) { ctx.strokeStyle = `rgba(240,200,90,${.75 + .25 * Math.sin(R.realT * 6 + t.x)})`; ctx.lineWidth = 2.5; ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3); }
    // hit points — always visible (except during a Blackout hazard)
    const s = R.blackout && !t.boss ? '?' : IB.U.fmtS(t.hp, R.scaleLog), tw = t.role === 'core' ? w * .62 : w, fs = Math.min(h * .58, (tw - 6) / (s.length * .58 + .2), t.role === 'core' ? 30 : 22);
    if (fs >= 7 && !t.noNumber) {
      ctx.font = `700 ${fs}px "Barlow Semi Condensed", "Barlow", system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const ty = t.shape === 'safe' ? y + h * .72 : t.shape ? y + h / 2 + 1 : t.role ? y + h * .58 : y + h / 2 + 1;
      const tx = t.role === 'core' && !t.shape ? x + w * .62 : x + w / 2;
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(16,11,7,.9)'; ctx.strokeText(s, tx, ty);
      ctx.fillStyle = t.bounty ? '#f3d27a' : '#f3e9d2'; ctx.fillText(s, tx, ty);
    }
    // health bar: only once damaged, so the wall stays clean
    if (!t.boss && t.hp < t.maxHp && w > 20) { const f = Math.max(0, t.hp / t.maxHp); ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(x + 4, y + h - 4, w - 8, 3); ctx.fillStyle = f > .5 ? '#8fc488' : f > .25 ? '#e9b44f' : '#e2675b'; ctx.fillRect(x + 4, y + h - 4, (w - 8) * f, 3); }
  }
  function drawRole(R, t, x, y, w, h) {
    ctx.save();
    if (t.role === 'core') {
      ctx.strokeStyle = PAL.brass; ctx.lineWidth = 3; rr(ctx, x + 4, y + 4, w - 8, h - 8, 6); ctx.stroke();
      const r = Math.min(w * .18, h * .3), cxp = x + 10 + r, cyp = y + h / 2 + 4;   // gauge dial on the left, health on the right
      ctx.fillStyle = '#1b1612'; ctx.beginPath(); ctx.arc(cxp, cyp, r, 0, 7); ctx.fill(); ctx.strokeStyle = PAL.brassD; ctx.lineWidth = 3; ctx.stroke();
      const a = (R.realT * (R.boss && R.boss.key === 'timekeeper' ? 1.5 : .6)) % 7;
      ctx.strokeStyle = t.weak ? '#f0d08a' : PAL.brass; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(cxp, cyp); ctx.lineTo(cxp + Math.cos(a) * r * .85, cyp + Math.sin(a) * r * .85); ctx.stroke();
      if (t.dmgMult > 1.5) { ctx.fillStyle = 'rgba(224,120,47,.25)'; ctx.fillRect(x, y, w, h); }
      if (t.label) { ctx.font = '600 11px "Cinzel", serif'; ctx.fillStyle = PAL.ink; ctx.textAlign = 'center'; ctx.fillText(t.label.toUpperCase(), x + w / 2, y + 12); }
    } else if (t.role === 'furnace') { ctx.fillStyle = `rgba(224,120,47,${.35 + Math.sin(R.realT * 5) * .1})`; ctx.fillRect(x + 8, y + h * .3, w - 16, h * .35); ctx.strokeStyle = '#1a1512'; for (let i = x + 12; i < x + w - 8; i += 6) { ctx.beginPath(); ctx.moveTo(i, y + h * .3); ctx.lineTo(i, y + h * .65); ctx.stroke(); } }
    else if (t.role === 'claw') { ctx.strokeStyle = PAL.steel; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x + w * .3, y + h); ctx.lineTo(x + w * .2, y + h + 12); ctx.moveTo(x + w * .7, y + h); ctx.lineTo(x + w * .8, y + h + 12); ctx.stroke(); }
    else if (t.role === 'pend') { const a = Math.sin(R.realT * 2) * .6; ctx.strokeStyle = PAL.brass; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + w / 2, y + h); ctx.lineTo(x + w / 2 + Math.sin(a) * 30, y + h + Math.cos(a) * 30); ctx.stroke(); ctx.fillStyle = PAL.brass; ctx.beginPath(); ctx.arc(x + w / 2 + Math.sin(a) * 30, y + h + Math.cos(a) * 30, 6, 0, 7); ctx.fill(); }
    else if (t.shieldGlow) { ctx.strokeStyle = 'rgba(176,100,58,.9)'; ctx.lineWidth = 2; ctx.strokeRect(x - 3, y - 3, w + 6, h + 6); }
    ctx.restore();
  }
  /* Boss machinery: a chassis drawn behind the damageable parts, tying them into one machine. */
  function drawBossArt(R) {
    const B = R.boss, c = B.core, t = R.realT, alive = (role) => R.bricks.filter(b => b.alive && b.role === role);
    const cx = c.x + c.w / 2, cy = c.y + c.h / 2;
    ctx.save(); ctx.lineCap = 'round';
    const pipe = (x1, y1, x2, y2, w = 6) => { ctx.strokeStyle = '#2a221b'; ctx.lineWidth = w + 3; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.strokeStyle = '#5a4630'; ctx.lineWidth = w; ctx.stroke(); ctx.strokeStyle = 'rgba(255,220,160,.12)'; ctx.lineWidth = 1.5; ctx.stroke(); };
    const gear = (x, y, r, a, teeth = 10) => { ctx.fillStyle = '#2c241c'; ctx.strokeStyle = '#6e5124'; ctx.lineWidth = 2; ctx.beginPath(); for (let i = 0; i < teeth * 2; i++) { const rr2 = i % 2 ? r : r * .82, an = a + i * Math.PI / teeth; ctx.lineTo(x + Math.cos(an) * rr2, y + Math.sin(an) * rr2); } ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(x, y, r * .3, 0, 7); ctx.stroke(); };
    if (IB.BossArt.SCENE[B.key]) { IB.BossArt.SCENE[B.key](ctx, R, B); ctx.restore(); return; }
    switch (B.key) {
      case 'foundry': {
        for (const sx of [c.x + 30, c.x + c.w - 50]) { ctx.fillStyle = '#2a221b'; ctx.fillRect(sx, c.y - 60, 20, 60); ctx.fillStyle = '#4a3a2a'; ctx.fillRect(sx - 3, c.y - 64, 26, 6);
          for (let i = 0; i < 3; i++) { const k = (t * .6 + i / 3) % 1; ctx.fillStyle = `rgba(120,110,100,${.25 * (1 - k)})`; ctx.beginPath(); ctx.arc(sx + 10 + Math.sin(k * 6 + i) * 6, c.y - 66 - k * 50, 6 + k * 10, 0, 7); ctx.fill(); } }
        for (const g of B.gens) pipe(cx, cy, g.x + g.w / 2, g.y + g.h / 2, 7);
        for (const f of B.furn) pipe(cx, c.y + c.h, f.x + f.w / 2, f.y, 5);
        ctx.fillStyle = 'rgba(224,120,47,.08)'; ctx.fillRect(c.x - 20, c.y + c.h, c.w + 40, 10); break; }
      case 'capacitor': {
        for (const r of B.parts.filter(p => p.role === 'rod')) { pipe(cx, c.y + c.h, r.x + r.w / 2, r.y, 3); }
        ctx.strokeStyle = '#6e5124'; ctx.lineWidth = 2; for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.ellipse(cx, c.y - 8 - i * 6, c.w * .42 - i * 6, 5, 0, 0, 7); ctx.stroke(); }
        const f = Math.min(1, (B.charge || 0) / (B.cap || 1)); ctx.fillStyle = '#1b1612'; ctx.fillRect(c.x, c.y + c.h + 6, c.w, 6); ctx.fillStyle = B.open > 0 ? '#e0782f' : '#e8dca0'; ctx.fillRect(c.x, c.y + c.h + 6, c.w * (B.open > 0 ? 1 : f), 6);
        if (f > .8 && !B.open) { ctx.strokeStyle = 'rgba(232,220,160,.6)'; ctx.beginPath(); ctx.moveTo(cx - 40, c.y - 50); for (let i = 0; i < 6; i++) ctx.lineTo(cx - 40 + i * 16, c.y - 50 + (i % 2 ? 10 : -6)); ctx.stroke(); } break; }
      case 'siege': {
        const pl = B.plates, l = Math.min(c.x, ...pl.map(p => p.x)) - 14, r = Math.max(c.x + c.w, ...pl.map(p => p.x + p.w)) + 14;
        ctx.fillStyle = '#231c16'; ctx.fillRect(l, c.y + c.h - 4, r - l, 18); ctx.strokeStyle = '#6e5124'; ctx.lineWidth = 2; ctx.strokeRect(l, c.y + c.h - 4, r - l, 18);
        const nw = Math.floor((r - l) / 34); for (let i = 0; i <= nw; i++) gear(l + 17 + i * ((r - l - 34) / Math.max(1, nw)), c.y + c.h + 18, 13, t * 3 * B.dir);
        ctx.fillStyle = '#2a221b'; ctx.fillRect(cx - 9, c.y + c.h + 8, 18, 26); ctx.fillStyle = '#141110'; ctx.beginPath(); ctx.arc(cx, c.y + c.h + 36, 9, 0, 7); ctx.fill(); break; }
      case 'timekeeper': {
        gear(cx - c.w * .7, cy - 10, 46, t * .8, 12); gear(cx + c.w * .7, cy - 10, 46, -t * .8, 12); gear(cx, c.y - 34, 30, t * 1.3, 9);
        for (const p of B.pend) pipe(cx, cy, p.x + p.w / 2, p.y, 4); break; }
      case 'collector': {
        for (const k of B.claws) { if (!k.alive) continue; const kx = k.x + k.w / 2, ky = k.y; const mx = (cx + kx) / 2, my = Math.min(cy, ky) - 30;
          ctx.strokeStyle = '#2a221b'; ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.quadraticCurveTo(mx, my, kx, ky); ctx.stroke(); ctx.strokeStyle = '#5d6166'; ctx.lineWidth = 7; ctx.stroke();
          ctx.fillStyle = '#6e5124'; ctx.beginPath(); ctx.arc(mx, my + 15, 7, 0, 7); ctx.fill(); } break; }
      case 'gravity': {
        for (const g of B.gens) { if (!g.alive) continue; pipe(cx, cy, g.x + g.w / 2, g.y + g.h / 2, 4); }
        ctx.strokeStyle = 'rgba(160,140,120,.25)'; ctx.lineWidth = 1.5; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(cx, cy, c.w * .7 + i * 22, 26 + i * 10, t * .3 + i, 0, 7); ctx.stroke(); } break; }
    }
    ctx.restore();
  }
  function drawEnemy(R, e) {
    if (e.kind === 'bee') { const bx = e.x + e.w / 2, by = e.y + e.h / 2, d = e.dive; if (d && d.t > 0) { ctx.strokeStyle = 'rgba(226,103,91,.65)'; ctx.lineWidth = 2; ctx.setLineDash([6, 7]); ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, C.paddle.y); ctx.stroke(); ctx.setLineDash([]); }
      ctx.globalAlpha = e.stunT > 0 ? .55 : 1; ctx.fillStyle = 'rgba(220,235,240,.55)'; const f = Math.sin(R.realT * 60 + e.t) * 5; for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(bx + s * 7, by - 9, 8, 4 + Math.abs(f), s * .5, 0, 7); ctx.fill(); } ctx.save(); ctx.translate(bx, by); if (d) ctx.rotate(1.57); ctx.beginPath(); ctx.ellipse(0, 0, 13, 9, 0, 0, 7); ctx.fillStyle = e.hackT > 0 ? '#8fc488' : '#e0a838'; ctx.fill(); ctx.strokeStyle = '#2a1c0e'; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = '#2a1c0e'; ctx.fillRect(-5, -8, 4, 16); ctx.fillRect(3, -8, 4, 16); ctx.restore(); ctx.globalAlpha = 1; return; }
    const x = e.x, y = e.y, w = e.w, h = e.h, mx = x + w / 2, my = y + h / 2, mad = R.rage > 0 && !(e.hackT > 0), off = e.stunT > 0;
    if (e.hook) { const p = R.paddle; ctx.strokeStyle = '#cfd4d2'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(mx, my); ctx.stroke(); ctx.fillStyle = '#cfd4d2'; ctx.beginPath(); ctx.moveTo(mx, my - 14); ctx.lineTo(mx - 7, my + 4); ctx.lineTo(mx + 7, my + 4); ctx.fill(); }
    if (e.shielding && e.shielding.alive) { ctx.strokeStyle = 'rgba(176,100,58,.6)'; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(e.shielding.x + e.shielding.w / 2, e.shielding.y + e.shielding.h / 2); ctx.stroke(); ctx.setLineDash([]); }
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(mx, y + h + 6, w * .45, 4, 0, 0, 7); ctx.fill();
    ctx.globalAlpha = off ? .6 : 1;
    ctx.fillStyle = e.kind === 'bomber' ? '#5a4436' : e.kind === 'warden' ? '#41545a' : '#5c5138';
    rr(ctx, x, y, w, h, 7); ctx.fill(); ctx.strokeStyle = e.hackT > 0 ? '#8fc488' : mad ? '#e2675b' : PAL.brassD; ctx.lineWidth = e.hackT > 0 || mad ? 2.5 : 1.5; ctx.stroke();
    const a = off ? .4 : R.realT * 30; ctx.strokeStyle = 'rgba(200,190,170,.6)'; ctx.lineWidth = 1.5;
    for (const ox of [4, w - 4]) { ctx.beginPath(); ctx.moveTo(x + ox - Math.cos(a) * 9, y - 2); ctx.lineTo(x + ox + Math.cos(a) * 9, y - 2); ctx.stroke(); }
    // eyes: their colour tells what the bot is doing (red = attacking you, green = hacked, dark = stunned)
    ctx.fillStyle = off ? '#22252a' : e.hackT > 0 ? '#8fc488' : mad ? '#ff6a55' : e.kind === 'warden' ? '#8fd0e0' : e.kind === 'bomber' ? PAL.danger : '#ffd77a';
    circ(mx - 8, my, 4.2); ctx.fill(); circ(mx + 8, my, 4.2); ctx.fill(); ctx.globalAlpha = 1;
    if (e.kind === 'tinker' && e.job) {   // welding arm, sparks and a progress ring: hit it now to stop the repair
      ctx.strokeStyle = '#c9a56a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(mx, y); ctx.lineTo(mx, y - 9); ctx.stroke();
      if (e.work > 0) { ctx.fillStyle = '#8fd0e0'; circ(mx, y - 11, 3 + Math.random() * 2); ctx.fill(); if (Math.random() < .5) particles(mx, y - 11, '#bfe6f0', 1, 120, .3, 2); ctx.strokeStyle = 'rgba(143,208,224,.9)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(mx, my, w * .72, -1.57, -1.57 + 6.283 * Math.min(1, e.work / 1.3)); ctx.stroke(); } }
    if (e.st && e.st.frozen > 0) { ctx.fillStyle = 'rgba(200,220,228,.45)'; rr(ctx, x, y, w, h, 7); ctx.fill(); }
    if (off) { ctx.strokeStyle = PAL.shock; ctx.lineWidth = 2; for (let i = 0; i < 3; i++) { const b = R.realT * 4 + i * 2.1; circ(mx + Math.cos(b) * 13, y - 9 + Math.sin(b) * 3, 2.2); ctx.stroke(); } }
    const f = clamp(e.hp / e.maxHp, 0, 1); ctx.fillStyle = '#1a1410'; ctx.fillRect(x, y + h + 3, w, 4); ctx.fillStyle = e.hackT > 0 ? '#8fc488' : PAL.danger; ctx.fillRect(x, y + h + 3, w * f, 4);
  }
  /* Pinball bumpers and wormholes */
  function drawMech(R, rdt) {
    if (R.bumpers) for (const k of R.bumpers) { k.lit = Math.max(0, (k.lit || 0) - (rdt || 0)); const L = k.lit / .3;
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.arc(k.x + 3, k.y + 5, k.r, 0, 7); ctx.fill();
      const g = ctx.createRadialGradient(k.x - k.r * .3, k.y - k.r * .35, 2, k.x, k.y, k.r); g.addColorStop(0, L ? '#fff2c8' : '#d8c9a8'); g.addColorStop(1, L ? '#e0a040' : '#6e5a3a');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(k.x, k.y, k.r * (1 + L * .12), 0, 7); ctx.fill();
      ctx.strokeStyle = L ? '#ffe7a0' : '#a8875a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(k.x, k.y, k.r * .62, 0, 7); ctx.stroke();
      if (L) { ctx.strokeStyle = `rgba(255,220,140,${L})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(k.x, k.y, k.r + 10 * (1 - L) + 4, 0, 7); ctx.stroke(); } }
    if (R.moon && R.relics && R.relics.moon) { const m = R.moon; const g = ctx.createRadialGradient(m.x - 10, m.y - 10, 3, m.x, m.y, 34); g.addColorStop(0, '#e6e2d6'); g.addColorStop(1, '#6d6a62');
      ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.arc(m.x + 4, m.y + 6, 32, 0, 7); ctx.fill(); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(m.x, m.y, 32, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(80,76,68,.5)'; for (const [dx, dy, rr2] of [[-9, -6, 6], [10, 4, 5], [-2, 12, 4]]) { ctx.beginPath(); ctx.arc(m.x + dx, m.y + dy, rr2, 0, 7); ctx.fill(); } }
    if (R.portals) R.portals.forEach((o, i) => { const t = R.realT * (i ? -2.2 : 2.2), col = i ? '120,170,240' : '200,140,240';
      for (let j = 0; j < 3; j++) { ctx.strokeStyle = `rgba(${col},${.85 - j * .22})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(o.x, o.y, o.r - j * 8, t + j, t + j + 4.4); ctx.stroke(); }
      ctx.fillStyle = `rgba(${col},.18)`; ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, 7); ctx.fill(); });
  }
  /* Evolution summons (IB.Ents, js/evolutions.js). One small drawing per `look`; e.life / e.max / e.age drive all motion.
     Muted, solid shapes (no glow filters: they are slow on phones). */
  const circ = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, Math.max(.1, r), 0, 7); };
  const EL = { fire: '217,98,42', frost: '156,196,216' };
  const LOOK = {
    beam(e, k) { ctx.globalAlpha = k; ctx.strokeStyle = e.col || '#efe3c8'; ctx.lineCap = 'round'; ctx.lineWidth = e.r * (.35 + .65 * k); ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x2, e.y2); ctx.stroke(); ctx.strokeStyle = 'rgba(255,252,240,.85)'; ctx.lineWidth = Math.max(1, e.r * .25 * k); ctx.stroke(); },
    wire(e, k) { ctx.globalAlpha = Math.min(1, k * 2); ctx.strokeStyle = e.thin ? '#dfe6ea' : '#e8dca0'; ctx.lineWidth = e.thin ? 1.5 : 3; ctx.beginPath(); ctx.moveTo(e.x, e.y); const n = e.thin ? 1 : 12; for (let i = 1; i <= n; i++) { const t = i / n; ctx.lineTo(e.x + (e.x2 - e.x) * t, e.y + (e.y2 - e.y) * t + (i < n ? (Math.random() - .5) * 16 : 0)); } ctx.stroke(); },
    hole(e, k) { const s = Math.min(1, e.age * 3) * Math.min(1, k * 4), r = e.r * s; for (let i = 0; i < 4; i++) { ctx.strokeStyle = `rgba(150,120,190,${.5 - i * .1})`; ctx.lineWidth = 5 - i; ctx.beginPath(); ctx.ellipse(e.x, e.y, r * (1.35 + i * .4), r * (.7 + i * .22), e.age * (2.4 - i * .4), .4, 5.4); ctx.stroke(); } ctx.fillStyle = '#07060a'; circ(e.x, e.y, r); ctx.fill(); ctx.strokeStyle = '#cbb8e0'; ctx.lineWidth = 2; ctx.stroke(); },
    pool(e, k) { const c = EL[e.col] || EL.fire; ctx.fillStyle = `rgba(${c},${.32 * Math.min(1, k * 2)})`; circ(e.x, e.y, e.r * (.9 + .1 * Math.sin(e.age * 9))); ctx.fill(); ctx.fillStyle = `rgba(${c},${.5 * Math.min(1, k * 2)})`; circ(e.x + Math.sin(e.age * 5) * e.r * .2, e.y, e.r * .5); ctx.fill(); },
    gun(e) { ctx.fillStyle = '#2c2925'; ctx.fillRect(e.x - 11, e.y - 6, 22, 14); ctx.fillStyle = e.col || '#b8935a'; ctx.fillRect(e.x - 3, e.y - 17 + (e.pt < .1 ? 4 : 0), 6, 13); circ(e.x, e.y, 7); ctx.fill(); },
    mortar(e) { ctx.fillStyle = '#2c2925'; ctx.fillRect(e.x - 14, e.y, 28, 10); ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(-.4); ctx.fillStyle = '#7b8a6a'; ctx.fillRect(-7, -20 + (e.pt < .15 ? 6 : 0), 14, 22); ctx.restore(); },
    coil(e, k) { ctx.globalAlpha = Math.min(1, k * 4); ctx.fillStyle = '#6b5a3c'; ctx.fillRect(e.x - 5, e.y - 6, 10, 24); ctx.strokeStyle = '#c9a56a'; ctx.lineWidth = 3; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(e.x - 8, e.y + i * 7); ctx.lineTo(e.x + 8, e.y + i * 7 - 2); ctx.stroke(); } ctx.fillStyle = e.pt < .12 ? '#fff6d8' : '#e8dca0'; circ(e.x, e.y - 12, 8); ctx.fill(); },
    rod(e, k) { ctx.globalAlpha = Math.min(1, k * 4); ctx.strokeStyle = '#e8dca0'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(e.x, e.y + 10); ctx.lineTo(e.x, e.y - 26); ctx.stroke(); ctx.fillStyle = '#fff6d8'; circ(e.x, e.y - 28, 5); ctx.fill(); },
    boulder(e) { ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.age * 4 * Math.sign(e.vx || 1)); ctx.fillStyle = '#6f675c'; ctx.beginPath(); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283, r = e.r * (.85 + .15 * ((i * 7) % 3) / 2); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.fill(); ctx.strokeStyle = '#3c372f'; ctx.lineWidth = 3; ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,.12)'; circ(-e.r * .3, -e.r * .3, e.r * .3); ctx.fill(); ctx.restore(); },
    junk(e) { ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.age * 2.4); ctx.fillStyle = '#54493d'; circ(0, 0, e.r * .85); ctx.fill(); const cs = ['#8a6a48', '#6d7f86', '#a8875a', '#7a5548']; for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; ctx.save(); ctx.translate(Math.cos(a) * e.r * .7, Math.sin(a) * e.r * .7); ctx.rotate(a * 2); ctx.fillStyle = cs[i % 4]; ctx.fillRect(-e.r * .3, -e.r * .16, e.r * .6, e.r * .32); ctx.restore(); } ctx.restore(); },
    scythe(e) { ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(-.5 + e.age * 1.2); ctx.strokeStyle = '#5a4a3a'; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(-10, 190); ctx.lineTo(0, -130); ctx.stroke(); ctx.fillStyle = '#d6d9d6'; ctx.beginPath(); ctx.moveTo(0, -135); ctx.quadraticCurveTo(120, -130, 150, 10); ctx.quadraticCurveTo(90, -80, 0, -105); ctx.fill(); ctx.restore(); },
    nova(e, k) { ctx.globalAlpha = k; ctx.strokeStyle = e.col || '#e8dca0'; ctx.lineWidth = 3 + 9 * k; circ(e.x, e.y, e.r); ctx.stroke(); },
    meteor(e) { ctx.strokeStyle = 'rgba(217,120,60,.6)'; ctx.lineWidth = e.r * 1.3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x + 46, e.y - 70); ctx.stroke(); ctx.fillStyle = '#4a3b30'; circ(e.x, e.y, e.r); ctx.fill(); ctx.fillStyle = '#e8a050'; circ(e.x - e.r * .2, e.y + e.r * .2, e.r * .55); ctx.fill(); ctx.strokeStyle = 'rgba(217,120,60,.5)'; ctx.lineWidth = 2; circ(e.tx, e.ty, 26); ctx.stroke(); },
    sun(e, k) { const p = 1 + .08 * Math.sin(e.age * 12); ctx.fillStyle = `rgba(217,120,50,${.3 * Math.min(1, k * 3)})`; circ(e.x, e.y, e.r * 1.9 * p); ctx.fill(); ctx.fillStyle = '#e8963c'; circ(e.x, e.y, e.r * p); ctx.fill(); ctx.fillStyle = '#fbe6b0'; circ(e.x, e.y, e.r * .55); ctx.fill(); },
    moonlet(e) { ctx.fillStyle = '#8b8378'; circ(e.x, e.y, 6); ctx.fill(); ctx.fillStyle = '#5d564c'; circ(e.x + 2, e.y + 1, 2.4); ctx.fill(); },
    car(e) { ctx.globalAlpha = .62 - e.k * .08; ctx.fillStyle = '#b9aede'; circ(e.x, e.y, 11); ctx.fill(); ctx.fillStyle = '#2a2438'; circ(e.x - 3, e.y - 1, 2); ctx.fill(); circ(e.x + 3, e.y - 1, 2); ctx.fill(); },
    ghostball(e) { ctx.globalAlpha = .55; ctx.fillStyle = '#cfe0e6'; circ(e.x, e.y, e.r); ctx.fill(); ctx.setLineDash([4, 4]); ctx.strokeStyle = '#cfe0e6'; ctx.lineWidth = 2; circ(e.x, e.y, e.r + 6); ctx.stroke(); ctx.setLineDash([]); },
    slam(e, k) {   // a stone ram pushes out of the wall and slides back. No filled light: only its front edge is solid.
      const s = e.side, out = Math.sin(Math.min(1, (1 - k) * 1.15) * Math.PI), d = Math.min(e.r || 60, 110) * out, col = e.col || '#a8987c';
      if (s === 'all') { ctx.globalAlpha = k * .7; ctx.strokeStyle = col; ctx.lineWidth = 6; ctx.strokeRect(5, 5, C.W - 10, C.H - 10); return; }
      if (s === 'row') { ctx.globalAlpha = k * .8; ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); for (const y of [e.y - e.r / 2, e.y + e.r / 2]) for (let x = 0; x <= C.W; x += 24) ctx[x ? 'lineTo' : 'moveTo'](x, y + ((x / 24) % 2 ? 4 : -4)); ctx.stroke(); return; }
      ctx.fillStyle = '#4d463b'; const v = s === 'left' || s === 'right', L = v ? C.H : C.W; for (let q = 0; q < L; q += 60) { const n = d * (.75 + .25 * ((q / 60) % 2)); if (n < 2) continue; ctx.globalAlpha = .55; if (s === 'left') ctx.fillRect(0, q + 2, n, 56); else if (s === 'right') ctx.fillRect(C.W - n, q + 2, n, 56); else if (s === 'top') ctx.fillRect(q + 2, 0, 56, n); else ctx.fillRect(q + 2, C.H - n, 56, n);
        ctx.globalAlpha = .9; ctx.save(); ctx.fillStyle = col; if (s === 'left') ctx.fillRect(n - 5, q + 2, 5, 56); else if (s === 'right') ctx.fillRect(C.W - n, q + 2, 5, 56); else if (s === 'top') ctx.fillRect(q + 2, n - 5, 56, 5); else ctx.fillRect(q + 2, C.H - n, 56, 5); ctx.restore(); } },
    reticle(e, k) { const r = e.r * (1 + .15 * Math.sin(e.age * 8)); ctx.strokeStyle = e.col || '#d9734a'; ctx.lineWidth = 3; circ(e.x, e.y, r); ctx.stroke(); ctx.beginPath(); for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(e.x + x * r * .6, e.y + y * r * .6); ctx.lineTo(e.x + x * r * 1.35, e.y + y * r * 1.35); } ctx.stroke(); if (e.end) { ctx.beginPath(); ctx.arc(e.x, e.y, r + 9, -1.57, -1.57 + 6.283 * k); ctx.stroke(); } },
    spear(e, k) { ctx.globalAlpha = Math.min(1, k * 4); ctx.strokeStyle = '#e8d2a0'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(e.x, e.y + 46); ctx.lineTo(e.x, e.y - 30); ctx.stroke(); ctx.fillStyle = '#fbeec8'; ctx.beginPath(); ctx.moveTo(e.x - 9, e.y - 26); ctx.lineTo(e.x, e.y - 50); ctx.lineTo(e.x + 9, e.y - 26); ctx.fill(); },
    icewall(e, k) { ctx.globalAlpha = .55 * Math.min(1, k * 3); ctx.fillStyle = '#b8d8e6'; ctx.fillRect(e.x - 13, 0, 26, C.paddle.y - 130); ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(e.x - 8, 0, 4, C.paddle.y - 130); },
    front(e, k) { const s = e.down ? -1 : 1; ctx.globalAlpha = e.laser ? .95 : Math.min(1, k * 2) * .8; ctx.fillStyle = e.laser ? '#d9734a' : e.down ? '#8fb4c4' : '#e8dca0'; ctx.fillRect(0, e.y - 2, C.W, e.laser ? 4 : 7); if (!e.laser) { ctx.globalAlpha *= .3; ctx.fillRect(0, s > 0 ? e.y : e.y - 60, C.W, 60); } },
    fence(e) { ctx.strokeStyle = 'rgba(217,115,74,.35)'; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(0, e.y); ctx.lineTo(C.W, e.y); ctx.stroke(); ctx.strokeStyle = '#f0b48a'; ctx.lineWidth = 2.5; ctx.stroke(); ctx.fillStyle = '#6e5a3a'; ctx.fillRect(0, e.y - 12, 14, 24); ctx.fillRect(C.W - 14, e.y - 12, 14, 24); },
    pad(e) { const lit = e.lit != null && e.age - e.lit < .25; ctx.globalAlpha = e.cd > 0 && !lit ? .35 : .75; ctx.fillStyle = lit ? '#fbeec8' : '#a9c4cf'; rr(ctx, e.x - e.r, e.y - 6, e.r * 2, 12, 6); ctx.fill(); },
    rampart(e, k) { const h = 26 * Math.min(1, e.age * 6) * Math.min(1, k * 6); ctx.fillStyle = e.col || '#7d756a'; for (let x = 0; x < C.W; x += 46) { ctx.fillRect(x + 1, C.H - h, 44, h); if ((x / 46) % 2 < 1) ctx.fillRect(x + 1, C.H - h - 9, 44, 10); } },
    cloud(e, k) { ctx.globalAlpha = .85 * Math.min(1, k * 4, e.age * 3); ctx.fillStyle = e.col || '#454b58'; for (const [dx, dy, r] of [[-.7, .1, .5], [0, -.15, .65], [.7, .1, .5], [.3, .2, .5], [-.3, .2, .5]]) { ctx.beginPath(); ctx.ellipse(e.x + dx * e.r, e.y + dy * e.r * .6, e.r * r, e.r * r * .55, 0, 0, 7); ctx.fill(); } },
    snow(e) { ctx.fillStyle = 'rgba(184,216,230,.13)'; circ(e.x, e.y, e.r); ctx.fill(); ctx.fillStyle = 'rgba(235,246,250,.8)'; for (let i = 0; i < 22; i++) { const a = i * 2.4 + e.age * (.6 + (i % 3) * .3), r = e.r * ((i * .37 + e.age * .12) % 1); circ(e.x + Math.cos(a) * r, e.y + Math.sin(a) * r, 2 + (i % 2)); ctx.fill(); } },
    orb(e, k) { ctx.globalAlpha = Math.min(1, k * 4); ctx.fillStyle = e.col; circ(e.x, e.y, e.r * (1 + .12 * Math.sin(e.age * 20))); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.8)'; circ(e.x, e.y, e.r * .45); ctx.fill(); ctx.strokeStyle = e.col; ctx.lineWidth = 2; ctx.beginPath(); for (let i = 0; i < 3; i++) { const a = Math.random() * 6.28; ctx.moveTo(e.x, e.y); ctx.lineTo(e.x + Math.cos(a) * e.r * 1.9, e.y + Math.sin(a) * e.r * 1.9); } ctx.stroke(); },
    river(e, k) { ctx.globalAlpha = .7 * Math.min(1, k * 3); ctx.fillStyle = '#c9521f'; ctx.beginPath(); ctx.moveTo(0, e.y + 9); for (let x = 0; x <= C.W; x += 30) ctx.lineTo(x, e.y - 8 + Math.sin(x / 50 + e.age * 5) * 5); ctx.lineTo(C.W, e.y + 9); ctx.fill(); ctx.strokeStyle = '#f0b050'; ctx.lineWidth = 2.5; ctx.stroke(); },
    blade(e) { ctx.fillStyle = '#d6d9d6'; ctx.beginPath(); ctx.moveTo(e.x - e.r, e.y - 60); ctx.lineTo(e.x + e.r, e.y - 60); ctx.lineTo(e.x + e.r, e.y - 14); ctx.lineTo(e.x - e.r, e.y + 14); ctx.fill(); ctx.fillStyle = '#5a4a3a'; ctx.fillRect(e.x - e.r, e.y - 74, e.r * 2, 15); },
    saw(e, k) { ctx.globalAlpha = Math.min(1, k * 4); ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.age * 14); ctx.fillStyle = '#cfd4d2'; ctx.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, r = e.r * (i % 2 ? .68 : 1); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.fill(); ctx.fillStyle = '#6e5a3a'; circ(0, 0, e.r * .22); ctx.fill(); ctx.restore(); },
    cone(e, k) {   // a breath of separate flames flying up, instead of a lit-up triangle
      const q = 1 - k, h = e.y - 60; for (let i = 0; i < 26; i++) { const a = ((i * 7919) % 100) / 100 - .5, v = .55 + ((i * 104729) % 100) / 220, t = q * v * 1.5 - (i % 5) * .05; if (t <= 0 || t >= 1) continue; const y = e.y - h * t, x = e.x + a * (60 + h * t * .8), r = (13 - 8 * t); ctx.globalAlpha = (1 - t) * .85; ctx.fillStyle = i % 3 ? '#c9622a' : '#e8a050'; ctx.beginPath(); ctx.moveTo(x, y - r * 1.7); ctx.quadraticCurveTo(x + r, y, x, y + r * .7); ctx.quadraticCurveTo(x - r, y, x, y - r * 1.7); ctx.fill(); } },
    tornado(e) { ctx.lineWidth = 5; for (let i = 0; i < 8; i++) { ctx.strokeStyle = ['rgba(217,98,42,.7)', 'rgba(156,196,216,.7)', 'rgba(143,163,68,.7)', 'rgba(184,147,90,.7)'][(i + (e.age * 3 | 0)) % 4]; const y = e.y + 50 - i * 15, w = 9 + i * 8; ctx.beginPath(); ctx.ellipse(e.x + Math.sin(e.age * 6 + i * .7) * 9, y, w, 6 + i * .8, 0, 0, 7); ctx.stroke(); } },
    spire(e, k) { ctx.globalAlpha = Math.min(1, k * 4) * (e.cd > 0 ? .55 : 1); ctx.fillStyle = '#a9d0d6'; for (const [dx, h, w] of [[-10, 24, 7], [0, 40, 9], [10, 20, 7]]) { ctx.beginPath(); ctx.moveTo(e.x + dx - w, e.y + 14); ctx.lineTo(e.x + dx, e.y + 14 - h); ctx.lineTo(e.x + dx + w, e.y + 14); ctx.fill(); } ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.moveTo(e.x - 3, e.y + 14); ctx.lineTo(e.x, e.y - 24); ctx.lineTo(e.x + 1, e.y + 14); ctx.fill(); },
    flower(e, k) { const s = Math.min(1, e.age * 3) * Math.min(1, k * 4); ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.age * .6); ctx.fillStyle = '#7d9440'; for (let i = 0; i < 6; i++) { ctx.rotate(1.047); ctx.beginPath(); ctx.ellipse(0, -13 * s, 7 * s, 12 * s, 0, 0, 7); ctx.fill(); } ctx.fillStyle = e.pt < .1 ? '#e8f0b0' : '#5a3f5c'; circ(0, 0, 7 * s); ctx.fill(); ctx.restore(); },
    zombie(e, k) { ctx.globalAlpha = Math.min(1, k * 4); const w = Math.sin(e.age * 9) * 3; ctx.fillStyle = '#6f8050'; ctx.fillRect(e.x - 13, e.y - 9 + w * .4, 26, 16); ctx.fillStyle = '#e8d9a8'; ctx.fillRect(e.x - 7, e.y - 5, 4, 4); ctx.fillRect(e.x + 3, e.y - 5, 4, 4); ctx.strokeStyle = '#4d5a38'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(e.x - 8, e.y + 7); ctx.lineTo(e.x - 8 + w, e.y + 14); ctx.moveTo(e.x + 8, e.y + 7); ctx.lineTo(e.x + 8 - w, e.y + 14); ctx.stroke(); },
    bee(e) { const f = Math.sin(e.age * 50) * 4; ctx.fillStyle = 'rgba(230,238,240,.6)'; ctx.beginPath(); ctx.ellipse(e.x - 5, e.y - 7, 6, 3 + f * .4, -.5, 0, 7); ctx.fill(); ctx.beginPath(); ctx.ellipse(e.x + 5, e.y - 7, 6, 3 - f * .4, .5, 0, 7); ctx.fill(); ctx.fillStyle = '#d9a541'; ctx.beginPath(); ctx.ellipse(e.x, e.y, 9, 6, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#2c2418'; ctx.fillRect(e.x - 3, e.y - 5, 2.5, 10); ctx.fillRect(e.x + 2, e.y - 5, 2.5, 10); },
    plane(e) { ctx.save(); ctx.translate(e.x, e.y); ctx.scale(e.dir, 1); ctx.fillStyle = '#7b8a6a'; ctx.beginPath(); ctx.ellipse(0, 0, 40, 9, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#5c6a4e'; ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(-14, 22); ctx.lineTo(-22, 22); ctx.lineTo(-10, 0); ctx.fill(); ctx.beginPath(); ctx.moveTo(-30, 0); ctx.lineTo(-42, -16); ctx.lineTo(-36, 0); ctx.fill(); ctx.fillStyle = '#cfe0e6'; circ(24, -3, 5); ctx.fill(); ctx.restore(); },
    column(e, k) { const w = e.r * (1 + .12 * Math.sin(e.age * 30)) * Math.min(1, k * 5, e.age * 5); ctx.fillStyle = 'rgba(232,214,170,.35)'; ctx.fillRect(e.x - w, 0, w * 2, C.paddle.y - 60); ctx.fillStyle = 'rgba(255,248,226,.8)'; ctx.fillRect(e.x - w * .4, 0, w * .8, C.paddle.y - 60); },
    fist(e, k) { const s = 1 + k * .7; ctx.globalAlpha = Math.min(1, k * 2); ctx.fillStyle = '#d9a35a'; rr(ctx, e.x - 26 * s, e.y - 20 * s, 52 * s, 40 * s, 12 * s); ctx.fill(); ctx.strokeStyle = '#7a4f28'; ctx.lineWidth = 3; ctx.stroke(); ctx.beginPath(); for (const d of [-13, 0, 13]) { ctx.moveTo(e.x + d * s, e.y - 18 * s); ctx.lineTo(e.x + d * s, e.y + 3 * s); } ctx.stroke(); },
    spirit(e) { const w = Math.sin(e.age * 6) * 3; ctx.globalAlpha = .75; ctx.fillStyle = e.src === 'vengeance' ? '#c98a86' : '#e8dcb0'; ctx.beginPath(); ctx.arc(e.x, e.y, e.r, Math.PI, 0); ctx.lineTo(e.x + e.r, e.y + e.r * 1.2 + w); ctx.lineTo(e.x + e.r * .35, e.y + e.r * .8); ctx.lineTo(e.x, e.y + e.r * 1.3 - w); ctx.lineTo(e.x - e.r * .35, e.y + e.r * .8); ctx.lineTo(e.x - e.r, e.y + e.r * 1.2 + w); ctx.fill(); ctx.fillStyle = '#241c1c'; circ(e.x - e.r * .35, e.y - 1, 2.4); ctx.fill(); circ(e.x + e.r * .35, e.y - 1, 2.4); ctx.fill(); },
    pinata(e) { ctx.strokeStyle = '#a8987a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(e.x, 0); ctx.lineTo(e.x, e.y - 24); ctx.stroke(); ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(Math.sin(e.age * 1.6) * .3); ['#c9573f', '#d9a541', '#5f9a8a', '#8a6aa8'].forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(-30, -20 + i * 10, 60, 10); }); ctx.fillStyle = '#d9a541'; ctx.beginPath(); ctx.moveTo(26, -18); ctx.lineTo(48, -34); ctx.lineTo(34, -4); ctx.fill(); ctx.restore(); },
    halo(e) { ctx.globalAlpha = .7; ctx.strokeStyle = '#f0dfa8'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(e.x, e.y, e.r, e.r * (.82 + .18 * Math.sin(e.age * 3 + e.r)), e.age * 1.5 + e.r, 0, 7); ctx.stroke(); },
    fuse(e, k) { ctx.fillStyle = '#26221d'; circ(e.x, e.y, 11); ctx.fill(); ctx.strokeStyle = k < .35 && (e.age * 14 | 0) % 2 ? '#fff2c8' : '#d98a3a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(e.x, e.y, 14, -1.57, -1.57 + 6.283 * k); ctx.stroke(); },
  };
  /* Drawings for actives (js/actives.js) and dares (js/dares.js). */
  const iron = (x, y, r) => { const g = ctx.createRadialGradient(x - r * .35, y - r * .4, r * .1, x, y, r); g.addColorStop(0, '#9aa0a6'); g.addColorStop(.5, '#565b61'); g.addColorStop(1, '#2b2e32'); ctx.fillStyle = g; circ(x, y, r); ctx.fill(); };
  const chain = (x1, y1, x2, y2) => { const d = Math.hypot(x2 - x1, y2 - y1), n = Math.max(2, Math.round(d / 17)), a = Math.atan2(y2 - y1, x2 - x1); ctx.strokeStyle = '#8b8f94'; ctx.lineWidth = 3; for (let i = 0; i < n; i++) { const t = (i + .5) / n; ctx.save(); ctx.translate(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t); ctx.rotate(a); ctx.beginPath(); ctx.ellipse(0, 0, 9, i % 2 ? 5 : 2, 0, 0, 7); ctx.stroke(); ctx.restore(); } };
  Object.assign(LOOK, {
    lance(e, k) { const on = Math.min(1, e.age * 8, k * 8), fl = 1 + .06 * Math.sin(e.age * 40); for (let m = 0; m < (e.two ? 2 : 1); m++) for (let i = 0; i < e.n; i++) { const x = (m ? IB.CFG.W - e.x : e.x) + (i === 0 ? 0 : i === 1 ? -150 : 150), w = e.r * (i ? .6 : 1) * on * fl; ctx.fillStyle = 'rgba(217,140,60,.22)'; ctx.fillRect(x - w * .95, 0, w * 1.9, e.y); ctx.fillStyle = 'rgba(240,190,100,.6)'; ctx.fillRect(x - w * .5, 0, w, e.y); ctx.fillStyle = 'rgba(255,250,232,.92)'; ctx.fillRect(x - w * .2, 0, w * .4, e.y); ctx.fillStyle = 'rgba(255,240,200,.8)'; for (let j = 0; j < 5; j++) { const y = e.y - ((e.age * 900 + j * 160) % e.y); ctx.fillRect(x + Math.sin(j * 9 + e.age * 7) * w * .7, y, 3, 16); } } },
    tramp(e, k) { ctx.globalAlpha = Math.min(1, k * 5, e.age * 5); ctx.strokeStyle = '#8fc488'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(0, C.H - 8); for (let x = 0; x <= C.W; x += 20) ctx.lineTo(x, C.H - 9 + Math.sin(x / 40 + e.age * 9) * 3); ctx.stroke(); ctx.strokeStyle = 'rgba(220,240,214,.8)'; ctx.lineWidth = 2; ctx.stroke(); },
    geyser(e, k) { const w = e.r * (.6 + .7 * k), h = C.H * Math.min(1, e.age * 7); ctx.globalAlpha = Math.min(1, k * 2); ctx.fillStyle = 'rgba(143,196,170,.35)'; ctx.fillRect(e.x - w, C.H - h, w * 2, h); ctx.fillStyle = 'rgba(226,244,234,.75)'; ctx.fillRect(e.x - w * .45, C.H - h, w * .9, h); },
    tide(e) { ctx.fillStyle = 'rgba(80,120,160,.14)'; ctx.fillRect(0, e.y, C.W, 70); ctx.fillStyle = 'rgba(80,120,160,.5)'; ctx.beginPath(); ctx.moveTo(0, e.y + 26); for (let x = 0; x <= C.W; x += 16) ctx.lineTo(x, e.y - Math.abs(Math.sin(x / 70 + e.age * 4)) * 24); ctx.lineTo(C.W, e.y + 26); ctx.fill(); ctx.strokeStyle = 'rgba(236,246,250,.9)'; ctx.lineWidth = 3; ctx.beginPath(); for (let x = 0; x <= C.W; x += 16) ctx.lineTo(x, e.y - Math.abs(Math.sin(x / 70 + e.age * 4)) * 24); ctx.stroke(); },
    fuseline(e, k) { const m = e.m; if (!m) return; const q = 1 - k, x = e.x + (m.x - e.x) * q, y = e.y + (m.y - e.y) * q; ctx.strokeStyle = `rgba(255,226,160,${.7 * k})`; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(x, y); ctx.stroke(); ctx.fillStyle = '#ffe2a0'; circ(x, y, e.r); ctx.fill(); },
    trophy(e) { const s = e.x < C.W / 2 ? 1 : -1; ctx.fillStyle = '#5a4632'; circ(e.x - s * 4, e.y, 20); ctx.fill(); ctx.fillStyle = '#7d8a80'; rr(ctx, e.x - 13, e.y - 10, 26, 20, 5); ctx.fill(); ctx.fillStyle = e.pt < .12 ? '#ffe7a0' : '#8fc488'; circ(e.x - 5, e.y - 1, 3); ctx.fill(); circ(e.x + 6, e.y - 1, 3); ctx.fill(); },
    flail(e, k) { if (e.bx == null) return; ctx.globalAlpha = Math.min(1, k * 5); chain(e.bx, e.by, e.x, e.y); ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.a * 2); ctx.fillStyle = '#7d8a80'; rr(ctx, -20, -14, 40, 28, 7); ctx.fill(); ctx.strokeStyle = '#3c443f'; ctx.lineWidth = 3; ctx.stroke(); ctx.fillStyle = '#e2675b'; circ(-7, -1, 3.5); ctx.fill(); circ(8, -1, 3.5); ctx.fill(); ctx.restore(); },
    strings(e, k, R) { const p = R.paddle; ctx.strokeStyle = 'rgba(240,226,196,.75)'; ctx.lineWidth = 1.5; for (const b of R.balls) if (b.strung) for (const s of [-1, 0, 1]) { ctx.beginPath(); ctx.moveTo(p.x + s * p.w * .4, p.y); ctx.quadraticCurveTo((p.x + b.x) / 2 + s * 20 + Math.sin(R.realT * 9 + s) * 8, (p.y + b.y) / 2, b.x, b.y); ctx.stroke(); } ctx.fillStyle = '#c9a56a'; rr(ctx, p.x - p.w * .45, p.y - 7, p.w * .9, 5, 2); ctx.fill(); },
    wrecker(e, k, R) { chain(R.paddle.x, R.paddle.y, e.x, e.y); ctx.fillStyle = 'rgba(0,0,0,.3)'; circ(e.x + 6, e.y + 8, e.r); ctx.fill(); iron(e.x, e.y, e.r); ctx.strokeStyle = k < .2 && (e.age * 12 | 0) % 2 ? '#e8b070' : '#24272a'; ctx.lineWidth = 3; ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,.18)'; circ(e.x - e.r * .35, e.y - e.r * .4, e.r * .2); ctx.fill(); },
    sticky(e) { const b = (e.age * 5 | 0) % 2; ctx.fillStyle = '#26221d'; circ(e.x, e.y, e.r); ctx.fill(); ctx.strokeStyle = '#7a5a34'; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = b ? '#ffb25a' : '#8f2a1c'; circ(e.x, e.y, 3.5); ctx.fill(); },
    traitor(e, k) { ctx.strokeStyle = k < .25 && (e.age * 14 | 0) % 2 ? '#fff2c8' : '#8fc488'; ctx.lineWidth = 3.5; ctx.strokeRect(e.x - e.w / 2 - 2, e.y - e.h / 2 - 2, e.w + 4, e.h + 4); ctx.fillStyle = 'rgba(143,196,136,.28)'; ctx.fillRect(e.x - e.w / 2, e.y - e.h / 2, e.w, e.h); const y = e.y - e.h / 2; ctx.fillStyle = '#d8e8d0'; ctx.fillRect(e.x - 1, y - 24, 2.5, 24); ctx.fillStyle = '#8fc488'; ctx.beginPath(); ctx.moveTo(e.x + 1, y - 24); ctx.lineTo(e.x + 19 + Math.sin(e.age * 8) * 3, y - 18); ctx.lineTo(e.x + 1, y - 11); ctx.fill(); },
    flask(e) { ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.age * 11); ctx.fillStyle = 'rgba(235,240,240,.85)'; ctx.fillRect(-4, -17, 8, 10); circ(0, 2, 12); ctx.fill(); ctx.fillStyle = e.col; circ(0, 3, 9); ctx.fill(); ctx.restore(); },
    reel(e, k) { const x = C.W / 2, y = C.H * .62; ctx.globalAlpha = .8; ctx.strokeStyle = 'rgba(226,103,91,.55)'; ctx.lineWidth = 6; ctx.strokeRect(5, 5, C.W - 10, C.H - 10); ctx.fillStyle = 'rgba(10,10,14,.6)'; rr(ctx, x - 62, y - 18, 124, 36, 18); ctx.fill(); ctx.fillStyle = (e.age * 2 | 0) % 2 ? '#e2675b' : '#7a322c'; circ(x - 40, y, 7); ctx.fill(); ctx.fillStyle = '#f3e9d2'; ctx.font = '700 17px "Barlow Semi Condensed", sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText('REC  ' + e.life.toFixed(1) + 's', x - 26, y + 1); ctx.textBaseline = 'alphabetic'; },
    rock(e) { ctx.strokeStyle = 'rgba(217,120,60,.5)'; ctx.lineWidth = e.r * 1.2; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x, e.y - 70); ctx.stroke(); LOOK.boulder(e); ctx.strokeStyle = 'rgba(217,115,74,.5)'; ctx.lineWidth = 2; ctx.setLineDash([6, 8]); ctx.beginPath(); ctx.moveTo(e.x, e.y + 24); ctx.lineTo(e.x, C.paddle.y); ctx.stroke(); ctx.setLineDash([]); },
  });
  function drawEnts(R) { for (const e of R.ents) { const f = LOOK[e.look]; if (!f) continue; ctx.globalAlpha = 1; f(e, clamp(e.life / e.max, 0, 1), R); } ctx.globalAlpha = 1; ctx.lineCap = 'butt'; }
  function drawBall(R, b) {
    if (!b.alive) return;
    const x = b.x, y = b.y, r = Math.max(b.r, minR);
    const th = T();
    if (!b.stuck && !b.held && b.path.length > 8 && !settings.reducedMotion) { ctx.strokeStyle = th.trail; ctx.lineWidth = r * 1.1; ctx.lineCap = 'round'; ctx.beginPath(); const p = b.path, n = p.length; ctx.moveTo(p[Math.max(0, n - 16)], p[Math.max(1, n - 15)]); for (let i = Math.max(0, n - 16); i < n; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.stroke(); ctx.lineCap = 'butt'; }
    ctx.globalAlpha = b.phased || b.ghost ? .45 : 1;
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(x + 3, y + 4, r, r * .8, 0, 0, 7); ctx.fill();
    const g = ctx.createRadialGradient(x - r * .35, y - r * .4, r * .1, x, y, r);
    if (b.main) { g.addColorStop(0, th.ballA); g.addColorStop(.45, th.ballB); g.addColorStop(1, th.ballC); } else { g.addColorStop(0, th.secA); g.addColorStop(.5, th.secB); g.addColorStop(1, th.secC); }
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
    if (R.upg.polarity) { ctx.strokeStyle = POL[b.pol || 0]; ctx.lineWidth = Math.max(3, r * .45); ctx.beginPath(); ctx.arc(x, y, r + 2, 0, 7); ctx.stroke(); }
    if (R.upg.combustion && b.main && !settings.reducedMotion) { ctx.fillStyle = 'rgba(224,120,47,.55)'; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(x - b.vx * .012 * (i + 1) + (Math.random() - .5) * 4, y - b.vy * .012 * (i + 1), r * (.6 - i * .15), 0, 7); ctx.fill(); } }
    if (R.upg.frost && b.main) { ctx.strokeStyle = 'rgba(200,225,235,.8)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, r + 1.5, 0, 7); ctx.stroke(); }
    if (R.upg.chain && b.main && Math.random() < .3) { ctx.strokeStyle = 'rgba(232,220,160,.8)'; ctx.lineWidth = 1; ctx.beginPath(); const a = Math.random() * 7; ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); ctx.lineTo(x + Math.cos(a) * (r + 7), y + Math.sin(a) * (r + 7)); ctx.stroke(); }
    const ne = b.main ? Object.keys(R.evo).length : 0;
    if (ne && !settings.reducedMotion) { const t0 = performance.now() / 600; for (let i = 0; i < Math.min(8, ne); i++) { const a = t0 + i * Math.PI * 2 / Math.min(8, ne); ctx.fillStyle = 'rgba(199,132,82,.85)'; ctx.beginPath(); ctx.arc(x + Math.cos(a) * (r + 7), y + Math.sin(a) * (r + 7), 1.8, 0, 7); ctx.fill(); } }
    if (b.ghost || b.phased) { ctx.strokeStyle = 'rgba(220,214,200,.7)'; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(x, y, r + 4, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
    if (b.energized > 0 || b.charge > 0 || b.next > 1.4) { ctx.strokeStyle = 'rgba(240,200,120,.85)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r + 3, 0, 7); ctx.stroke(); }
    if (b.pierce > 0 && b.main) { ctx.fillStyle = '#c4934a'; ctx.beginPath(); ctx.moveTo(x, y - r - 6); ctx.lineTo(x - 3, y - r - 1); ctx.lineTo(x + 3, y - r - 1); ctx.fill(); }
    if (R.chaosEl != null && R.upg.chaos && b.main) { ctx.strokeStyle = [PAL.heat, PAL.frost, PAL.poison, PAL.rust, '#cfc6b4'][R.chaosEl]; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, r - 2, 0, 7); ctx.stroke(); }
    if (b.orb) for (let i = 0; i < b.orb; i++) { const a = (R.orbA || 0) + i * Math.PI * 2 / b.orb; const ox = x + Math.cos(a) * (r + 26), oy = y + Math.sin(a) * (r + 26); ctx.fillStyle = '#9aa0a6'; ctx.beginPath(); ctx.arc(ox, oy, 4, 0, 7); ctx.fill(); ctx.fillStyle = '#e8e2d6'; ctx.beginPath(); ctx.arc(ox - 1, oy - 1, 1.4, 0, 7); ctx.fill(); }
    if (b.held) { ctx.strokeStyle = 'rgba(176,100,58,.8)'; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.sin(b.aim) * 220, y - Math.cos(b.aim) * 220); ctx.stroke(); ctx.setLineDash([]); }
    if (b.stuck) { ctx.fillStyle = 'rgba(239,227,200,.3)'; for (let gy = y + 24; gy < C.paddle.y - 8; gy += 18) { ctx.beginPath(); ctx.arc(x, gy, 2, 0, 7); ctx.fill(); } }
    if (b.grabbed) { ctx.strokeStyle = 'rgba(179,64,42,.8)'; ctx.beginPath(); ctx.arc(x, y, r + 6, 0, 7); ctx.stroke(); }
  }
  /** How long the paddle is still stunned, and how many hits added up. */
  function drawStun(p, y) { const w = 64, n = Math.min(6, p.stunN || 1), k = clamp(p.stun / Math.max(.05, p.stunMax || p.stun), 0, 1); ctx.fillStyle = 'rgba(16,12,9,.85)'; rr(ctx, p.x - w / 2 - 3, y - 13, w + 6, 11, 5); ctx.fill(); ctx.fillStyle = '#ffd77a'; rr(ctx, p.x - w / 2, y - 10, w * k, 5, 2); ctx.fill();
    for (let i = 0; i < n; i++) { const x = p.x + (i - (n - 1) / 2) * 15; ctx.fillStyle = '#ffd77a'; ctx.strokeStyle = 'rgba(16,12,9,.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + 2, y - 34); ctx.lineTo(x - 5, y - 24); ctx.lineTo(x, y - 24); ctx.lineTo(x - 2, y - 16); ctx.lineTo(x + 5, y - 26); ctx.lineTo(x, y - 26); ctx.closePath(); ctx.stroke(); ctx.fill(); } }
  function drawPaddle(R) {
    const p = R.paddle, x = p.x - p.w / 2, y = p.y, w = p.w, h = Math.max(p.h, minPadH);
    if (R.upg.echo && R.echoCharges > 0 && R.echoX != null) { ctx.strokeStyle = 'rgba(196,147,74,.45)'; ctx.setLineDash([5, 4]); rr(ctx, R.echoX - w / 2, y + 24, w, 8, 4); ctx.stroke(); ctx.setLineDash([]); }
    ctx.fillStyle = 'rgba(0,0,0,.45)'; rr(ctx, x + 3, y + 6, w, h, h / 2); ctx.fill();
    const th = T(), g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, p.stun > 0 ? '#8a8378' : th.padA); g.addColorStop(1, p.stun > 0 ? '#4a463f' : th.padB);
    ctx.fillStyle = g; rr(ctx, x, y, w, h, h / 2); ctx.fill();
    ctx.fillStyle = th.padCap; rr(ctx, x, y, 14, h, h / 2); ctx.fill(); rr(ctx, x + w - 14, y, 14, h, h / 2); ctx.fill();
    if (R.upg.bulwark) { ctx.fillStyle = th.padCap; ctx.fillRect(x, y - 3, w * .25, 3); ctx.fillRect(x + w * .75, y - 3, w * .25, 3); }
    // perfect zone: the lighter centre band
    const z = (R.M.perfectZone + (R.mod.perfectZone || 0)) * w / 2; ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.fillRect(p.x - z, y + 2, z * 2, h - 4);
    ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(p.x - z, y + 2); ctx.lineTo(p.x - z, y + h - 2); ctx.moveTo(p.x + z, y + 2); ctx.lineTo(p.x + z, y + h - 2); ctx.stroke();
    ctx.fillStyle = 'rgba(255,245,220,.45)'; rr(ctx, x + 16, y + 2.5, w - 32, 2.5, 1); ctx.fill();
    if (p.charge > 0) { ctx.fillStyle = 'rgba(224,120,47,.85)'; ctx.fillRect(x + 14, y + h - 4, (w - 28) * p.charge / 1.5, 3); }
    if (p.stun > 0) drawStun(p, y);
    if (p.stun > 0) { ctx.strokeStyle = PAL.shock; ctx.lineWidth = 1.5; for (let i = 0; i < 3; i++) { const sx = x + Math.random() * w; ctx.beginPath(); ctx.moveTo(sx, y - 2); ctx.lineTo(sx + 5, y - 9); ctx.lineTo(sx + 2, y - 12); ctx.stroke(); } }
    if (p.dashT > 0) { ctx.fillStyle = 'rgba(226,187,114,.25)'; rr(ctx, x - p.dashDir * 40, y, w, h, h / 2); ctx.fill(); }
    if (R.braced) { const a = .55 + .35 * Math.sin(R.realT * 14); ctx.strokeStyle = `rgba(240,210,140,${a})`; ctx.lineWidth = 3; rr(ctx, x - 4, y - 4, w + 8, h + 8, h); ctx.stroke();
      ctx.fillStyle = `rgba(240,210,140,${a * .5})`; ctx.beginPath(); ctx.moveTo(p.x - 7, y - 8); ctx.lineTo(p.x, y - 22); ctx.lineTo(p.x + 7, y - 8); ctx.fill(); }
    if (R.upg.metronome) { const ph = R.realT % 1, k = Math.max(0, 1 - Math.min(ph, 1 - ph) / .22);   // the ring flashes on each beat
      if (k > 0) { ctx.strokeStyle = `rgba(160,220,200,${k * .9})`; ctx.lineWidth = 2 + k * 2; rr(ctx, x - 6 - k * 6, y - 6 - k * 4, w + 12 + k * 12, h + 12 + k * 8, h); ctx.stroke(); }
      if (R.beat > 1) { ctx.font = '700 15px "Barlow Semi Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(160,220,200,.95)'; ctx.fillText('♪×' + R.beat, p.x, y + h + 18); } }
    // shield pips
    for (let i = 0; i < R.shield.charges; i++) { ctx.fillStyle = PAL.copper; ctx.beginPath(); ctx.arc(x + 20 + i * 9, y - 6, 3, 0, 7); ctx.fill(); }
  }
  function drawNet(R) {
    if (R.floorT > 0) { ctx.fillStyle = 'rgba(196,147,74,.55)'; ctx.fillRect(0, C.H - 8, C.W, 6); return; }
    if (R.net.charges <= 0) return;
    ctx.strokeStyle = T().net; ctx.lineWidth = 1.5;
    ctx.beginPath(); for (let x = 0; x <= C.W; x += 22) { ctx.moveTo(x, C.H - 12); ctx.lineTo(x + 11, C.H - 3); ctx.lineTo(x + 22, C.H - 12); } ctx.stroke();
    ctx.fillStyle = T().net; for (let i = 0; i < R.net.charges; i++) ctx.fillRect(10 + i * 12, C.H - 18, 8, 4);
  }
  function drawSummons(R) {
    const p = R.paddle;
    if (R.upg.turret || R.temp.some(e => e.id === 'turretT')) { ctx.fillStyle = '#3a3c3f'; ctx.fillRect(p.x - 6, p.y - 10, 12, 10); ctx.fillStyle = PAL.brass; ctx.fillRect(p.x - 2, p.y - 18, 4, 9); }
    if (R.droneXY) { const [x, y] = R.droneXY; ctx.fillStyle = '#4a4c4f'; ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.fill(); ctx.strokeStyle = PAL.brass; ctx.lineWidth = 1.5; ctx.stroke(); ctx.fillStyle = PAL.copper; ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill(); }
    if (R.allies) for (const a of R.allies) { ctx.fillStyle = '#5a6a4e'; rr(ctx, a.x - 14, a.y - 8, 28, 16, 6); ctx.fill(); ctx.strokeStyle = PAL.brass; ctx.stroke(); }
  }
  function drawMines(R) { for (const m of R.mines) { ctx.fillStyle = '#2b2d30'; ctx.beginPath(); ctx.arc(m.x, m.y, 6, 0, 7); ctx.fill(); ctx.fillStyle = (R.realT * 2 % 1) < .5 ? PAL.danger : '#5a2a20'; ctx.beginPath(); ctx.arc(m.x, m.y, 2, 0, 7); ctx.fill(); } }
  /* Pickups: good ones are round green-rimmed capsules, hazards are red spiked stars. Both carry their icon and a name label. */
  function drawPickups(R) {
    const ui = IB.Theme.get().ui;
    for (const k of R.pickups) {
      const p = IB.Pickups.byId[k.id]; const x = k.x, y = k.y, bob = Math.sin(R.realT * 6 + k.x) * 1.5;
      ctx.save(); ctx.translate(0, bob);
      if (p.relic) {   // gold hexagon: lasts the whole run
        const hex = (r, ox = 0, oy = 0) => { ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + i * Math.PI / 3; ctx.lineTo(x + ox + Math.cos(a) * r, y + oy + Math.sin(a) * r); } ctx.closePath(); };
        ctx.fillStyle = 'rgba(0,0,0,.35)'; hex(19, 2, 3); ctx.fill(); ctx.shadowColor = 'rgba(233,180,79,.8)'; ctx.shadowBlur = 12;
        ctx.fillStyle = '#3b2f14'; hex(18); ctx.fill(); ctx.shadowBlur = 0; ctx.strokeStyle = '#e9b44f'; ctx.lineWidth = 3; ctx.stroke(); drawIcon('p_' + k.id, x, y, 18, '#f6d68a');
      } else if (p.good) {
        ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.arc(x + 2, y + 3, 17, 0, 7); ctx.fill();
        const g = ctx.createRadialGradient(x - 5, y - 6, 2, x, y, 17); g.addColorStop(0, '#f4f7ef'); g.addColorStop(1, '#9fb89a'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 16, 0, 7); ctx.fill();
        ctx.strokeStyle = '#3f6e3b'; ctx.lineWidth = 3; ctx.stroke(); drawIcon('p_' + k.id, x, y, 20, '#20351f');
      } else {
        ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2 + R.realT, r = i % 2 ? 12 : 19; ctx.lineTo(x + 2 + Math.cos(a) * r, y + 3 + Math.sin(a) * r); } ctx.fill();
        ctx.fillStyle = '#5a1a14'; ctx.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2 + R.realT, r = i % 2 ? 12 : 19; ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#e07060'; ctx.lineWidth = 2; ctx.stroke(); drawIcon('p_' + k.id, x, y, 17, '#ffd8cf');
      }
      const lab = p.name; ctx.font = '700 13px "Barlow Semi Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(8,8,10,.85)'; const pre = p.relic ? '★ ' : p.good ? '+ ' : '− '; ctx.strokeText(pre + lab, x, y - 28); ctx.fillStyle = p.relic ? '#f6d68a' : p.good ? '#c9eec2' : '#ffb3a6'; ctx.fillText(pre + lab, x, y - 28);
      ctx.restore();
    }
  }
  function drawProjectiles(R) {
    for (const p of R.proj) {
      if (p.kind === 'debris') { ctx.fillStyle = '#6f665b'; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.life * 9); ctx.fillRect(-4, -3, 8, 6); ctx.restore(); continue; }
      if (p.kind === 'spore') { ctx.fillStyle = '#9fb84e'; ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, 7); ctx.fill(); ctx.strokeStyle = 'rgba(159,184,78,.5)'; ctx.beginPath(); ctx.arc(p.x, p.y, 7, 0, 7); ctx.stroke(); continue; }
      if (p.kind === 'echo') { ctx.strokeStyle = 'rgba(230,220,200,.5)'; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.stroke(); ctx.setLineDash([]); continue; }
      if (p.kind === 'missile') { const a = Math.atan2(p.vy, p.vx); ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(a); ctx.fillStyle = '#5a5d61'; ctx.fillRect(-7, -3, 14, 6); ctx.fillStyle = PAL.danger; ctx.fillRect(5, -3, 3, 6); ctx.fillStyle = 'rgba(200,190,170,.35)'; ctx.fillRect(-16, -2, 9, 4); ctx.restore(); continue; }
      if (p.type === 'fragment' || p.kind == null) { ctx.fillStyle = '#c9c2b4'; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.life * 14); ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(0, -2.5); ctx.lineTo(4, 0); ctx.lineTo(0, 2.5); ctx.fill(); ctx.restore(); continue; }
      const a = Math.atan2(p.vy, p.vx); ctx.strokeStyle = 'rgba(230,200,140,.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - Math.cos(a) * 14, p.y - Math.sin(a) * 14); ctx.stroke();
      ctx.fillStyle = p.src === 'parry' || p.src === 'reflect' || p.src === 'counter' ? '#e8dca0' : PAL.brass; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * .8, 0, 7); ctx.fill();
    }
  }
  function drawHostile(R) {
    for (const h of R.hostile) {
      if (h.kind === 'serve') {   // The Rival's golden ball: meant to be hit back
        const q = 1 + .12 * Math.sin(R.realT * 12); if (h.warn > 0 || h.y > C.H * .5) { const tx = h.tx ?? h.x; ctx.strokeStyle = 'rgba(240,200,90,.8)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(tx - 12, C.paddle.y - 28); ctx.lineTo(tx, C.paddle.y - 14); ctx.lineTo(tx + 12, C.paddle.y - 28); ctx.stroke(); }
        circ(h.x, h.y, h.r * q); ctx.fillStyle = '#e9b44f'; ctx.fill(); ctx.strokeStyle = '#fff2c8'; ctx.lineWidth = 3; ctx.stroke(); circ(h.x, h.y, h.r * q + 6); ctx.strokeStyle = 'rgba(240,200,90,.5)'; ctx.lineWidth = 2; ctx.stroke(); continue; }
      if (h.warn > 0) {   // telegraph: target marker on the paddle line and the path
        const tx = h.tx ?? h.x, k = .5 + Math.sin(R.realT * 14) * .3;
        ctx.strokeStyle = `rgba(217,165,74,${k})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(tx, C.paddle.y + 8, 16, 0, 7); ctx.moveTo(tx - 22, C.paddle.y + 8); ctx.lineTo(tx + 22, C.paddle.y + 8); ctx.stroke();
        ctx.setLineDash([4, 6]); ctx.strokeStyle = 'rgba(179,64,42,.4)'; ctx.beginPath(); ctx.moveTo(h.x, h.y); ctx.lineTo(tx, C.paddle.y); ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.fillStyle = '#1e1a17'; ctx.beginPath(); ctx.arc(h.x, h.y, h.r, 0, 7); ctx.fill(); ctx.strokeStyle = PAL.danger; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = h.kind === 'spark' ? PAL.shock : '#d9734a'; ctx.beginPath(); ctx.arc(h.x, h.y - h.r + 1, 2, 0, 7); ctx.fill();
    }
  }
  function drawZones(R, layer) {
    for (const z of R.zones) {
      if (layer === 'under') {
        if (z.kind === 'field') { if (z.rect) { ctx.fillStyle = 'rgba(169,196,207,.08)'; ctx.fillRect(0, z.rect.y, C.W, C.H - z.rect.y); ctx.strokeStyle = 'rgba(169,196,207,.35)'; ctx.beginPath(); ctx.moveTo(0, z.rect.y); ctx.lineTo(C.W, z.rect.y); ctx.stroke(); }
          else { ctx.fillStyle = z.field === 'slow' ? 'rgba(169,196,207,.1)' : 'rgba(217,165,74,.1)'; ctx.beginPath(); ctx.arc(z.x, z.y, z.rad, 0, 7); ctx.fill(); ctx.strokeStyle = z.field === 'slow' ? 'rgba(169,196,207,.45)' : 'rgba(217,165,74,.45)'; ctx.setLineDash([6, 5]); ctx.stroke(); ctx.setLineDash([]);
            ctx.font = '600 11px "Cinzel", serif'; ctx.fillStyle = ctx.strokeStyle; ctx.textAlign = 'center'; ctx.fillText(z.field === 'slow' ? 'SLOW' : 'FAST', z.x, z.y); } }
        if (z.kind === 'well') { for (let i = 0; i < 4; i++) { const r = ((R.realT * 40 + i * z.rad / 4) % z.rad); ctx.strokeStyle = `rgba(160,140,120,${.25 * (1 - r / z.rad)})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(z.x, z.y, z.rad - r, 0, 7); ctx.stroke(); } ctx.fillStyle = '#0c0a08'; ctx.beginPath(); ctx.arc(z.x, z.y, 10, 0, 7); ctx.fill(); }
        if (z.kind === 'warnCol') { ctx.fillStyle = 'rgba(179,64,42,.12)'; ctx.fillRect(z.x - z.w / 2, 0, z.w, C.H); ctx.strokeStyle = 'rgba(179,64,42,.6)'; ctx.setLineDash([8, 6]); ctx.strokeRect(z.x - z.w / 2, 0, z.w, C.H); ctx.setLineDash([]); }
        if (z.kind === 'target') { ctx.strokeStyle = 'rgba(217,165,74,.7)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(z.x, z.y, z.rad * (1 - z.t / .6 * .5), 0, 7); ctx.stroke(); }
        if (z.kind === 'beam') { ctx.fillStyle = 'rgba(179,64,42,.14)'; ctx.fillRect(z.x - z.w / 2, z.y0, z.w, C.H); ctx.strokeStyle = 'rgba(179,64,42,.5)'; ctx.setLineDash([3, 5]); ctx.strokeRect(z.x - z.w / 2, z.y0, z.w, C.H - z.y0); ctx.setLineDash([]); }
      } else {
        if (z.kind === 'bolt') { ctx.fillStyle = `rgba(232,220,160,${z.t * 3})`; ctx.fillRect(z.x - z.w / 2, 0, z.w, C.H); }
        if (z.kind === 'rail') { ctx.fillStyle = `rgba(240,230,210,${z.t * 2.4})`; ctx.fillRect(z.x - z.w / 2, 0, z.w, C.paddle.y); }
        if (z.kind === 'front') { const y = C.paddle.y - (1.2 - z.t) * 700; ctx.strokeStyle = 'rgba(232,220,160,.7)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(C.W, y); ctx.stroke(); }
      }
    }
    if (layer === 'over' && R.time.slowT > 0) { ctx.fillStyle = 'rgba(169,196,207,.08)'; ctx.fillRect(0, 0, C.W, C.H);
      if (R.emgSave > R.realT && R.emgX != null) { const y = R.paddle.y, a = .55 + .35 * Math.sin(R.realT * 18); ctx.strokeStyle = `rgba(232,196,120,${a})`; ctx.lineWidth = 3; ctx.setLineDash([10, 8]);
        ctx.beginPath(); ctx.moveTo(R.emgX, y - 60); ctx.lineTo(R.emgX, y + 14); ctx.stroke(); ctx.setLineDash([]); ctx.beginPath(); ctx.arc(R.emgX, y, 16, 0, Math.PI * 2); ctx.stroke(); } }
  }
  function drawChunks() {
    for (const c of fx.chunks) { ctx.globalAlpha = Math.min(1, c.life / c.max * 2); ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.rot); ctx.fillStyle = c.col; ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(-c.w / 2, c.h / 2 - 1.5, c.w, 1.5); ctx.restore(); }
    ctx.globalAlpha = 1;
  }
  function drawOverlayFx() {
    if (fx.sweep > 0) { const y = C.H * fx.sweep, g = ctx.createLinearGradient(0, y - 90, 0, y + 10); const ac = IB.Theme.get().ui.accL; g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.85, ac); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = .14 * Math.min(1, fx.sweep * 3); ctx.fillStyle = g; ctx.fillRect(0, y - 90, C.W, 100); ctx.globalAlpha = 1; }
    if (fx.wave > 0) { const y = C.H * fx.wave, g = ctx.createLinearGradient(0, y, 0, y + 70); g.addColorStop(0, 'rgba(120,180,210,.18)'); g.addColorStop(1, 'rgba(120,180,210,0)');
      ctx.fillStyle = g; ctx.fillRect(0, y, C.W, 70); ctx.strokeStyle = 'rgba(200,235,250,.8)'; ctx.lineWidth = 2; ctx.beginPath(); for (let x = 0; x <= C.W; x += 20) ctx.lineTo(x, y + Math.sin(x / 40 + fx.wave * 20) * 5); ctx.stroke(); }
    if (fx.cloud > 0) { ctx.globalAlpha = Math.min(1, fx.cloud) * .5; ctx.fillStyle = '#3a3f4a'; for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.ellipse(120 + i * 130, 26 + (i % 2) * 10, 90, 26, 0, 0, 7); ctx.fill(); } ctx.globalAlpha = 1; }
    if (fx.combo) { const k = fx.combo.life / fx.combo.max, s = 1 + Math.max(0, k - .8) * 2.5; ctx.save(); ctx.translate(30, 92); ctx.scale(s, s); ctx.globalAlpha = Math.min(1, k * 2);
      ctx.font = '800 30px "Barlow Semi Condensed", sans-serif'; ctx.textAlign = 'left'; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(8,8,10,.8)'; ctx.strokeText(`COMBO ×${fx.combo.n}`, 0, 0); ctx.fillStyle = IB.Theme.get().ui.warn; ctx.fillText(`COMBO ×${fx.combo.n}`, 0, 0); ctx.restore(); ctx.globalAlpha = 1; }
  }
  function drawFx() {
    drawChunks();
    for (const p of fx.parts) { ctx.globalAlpha = clamp(p.life / p.max, 0, 1); ctx.fillStyle = p.col; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * .7); ctx.restore(); }
    ctx.globalAlpha = 1;
    for (const r of fx.rings) { const k = 1 - r.life / r.max; ctx.strokeStyle = r.col; ctx.globalAlpha = 1 - k; ctx.lineWidth = r.w; ctx.beginPath(); ctx.arc(r.x, r.y, r.rad * (.3 + .7 * k), 0, 7); ctx.stroke(); }
    ctx.globalAlpha = 1;
    for (const a of fx.arcs) {
      ctx.globalAlpha = a.life / a.max; ctx.strokeStyle = a.col ? a.col : a.kind === 'laser' ? PAL.copper : a.kind === 'repair' ? '#8fa344' : a.kind === 'overkill' ? PAL.brass : PAL.shock; ctx.lineWidth = a.kind === 'laser' ? 1.5 : 2;
      ctx.beginPath(); ctx.moveTo(a.x1, a.y1); const n = 5; for (let i = 1; i < n; i++) { const t = i / n; ctx.lineTo(a.x1 + (a.x2 - a.x1) * t + (Math.random() - .5) * (a.kind || a.col ? 0 : 14), a.y1 + (a.y2 - a.y1) * t + (Math.random() - .5) * (a.kind || a.col ? 0 : 14)); } ctx.lineTo(a.x2, a.y2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  function drawNums() {
    for (const n of fx.nums) { const k = n.life / n.max; ctx.globalAlpha = Math.min(1, k * 2); ctx.font = `700 ${n.crit ? 20 : 14}px "Barlow Semi Condensed", sans-serif`; ctx.textAlign = 'center';
      const y = n.y - (1 - k) * 28; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(16,11,7,.85)'; const s = IB.U.fmtS(n.v, scaleLog); ctx.strokeText(s, n.x, y); ctx.fillStyle = n.crit ? '#f0c060' : '#e6dcc6'; ctx.fillText(s, n.x, y); }
    ctx.globalAlpha = 1;
  }
  function drawBossBar(R) {
    const B = R.boss, core = B.core; const f = clamp(core.hp / core.maxHp, 0, 1);
    const x = C.W * .2, w = C.W * .6, y = 14;
    ctx.fillStyle = 'rgba(16,12,9,.85)'; rr(ctx, x - 10, y - 6, w + 20, 34, 6); ctx.fill(); ctx.strokeStyle = PAL.brassD; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.font = '700 13px "Cinzel", serif'; ctx.fillStyle = PAL.ink; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(B.name.toUpperCase(), x, y + 5);
    ctx.textAlign = 'right'; ctx.font = '600 12px "Barlow Semi Condensed", sans-serif'; ctx.fillStyle = PAL.mute; ctx.fillText(IB.U.fmtS(core.hp, R.scaleLog) + ' / ' + IB.U.fmtS(core.maxHp, R.scaleLog), x + w, y + 5);
    ctx.fillStyle = '#2a1f18'; ctx.fillRect(x, y + 14, w, 7); ctx.fillStyle = PAL.danger; ctx.fillRect(x, y + 14, w * f, 7);
    if (core.shieldedBy && core.shieldedBy.alive) { ctx.fillStyle = 'rgba(176,100,58,.6)'; ctx.fillRect(x, y + 14, w * f, 3); }
  }
  /* Speed warning: a gauge in the arena's top-right corner and a soft glow on the side walls.
     Nothing ever covers the middle of the arena, so you never lose sight of the ball. */
  let bandFlash = 0, bandFlashI = 0;
  function onBand(e) { if (e.up && e.band >= 1) { bandFlash = 2.2; bandFlashI = e.band; } }
  const hexA = (h, a) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${a})`; };
  function drawPressure(R, rdt) {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    if (bandFlash > 0) bandFlash -= rdt || 0;
    const T = R.time, bi = T.band; if (R.state !== 'play' && R.state !== 'serve') return;
    const B = IB.CFG.speed.bands[bi], col = B.col;
    if (bi >= 2) {   // side-wall glow, stronger per band; Critical pulses
      const k = Math.min(.5, .12 + (bi - 2) * .1) * (bi >= 4 ? .75 + Math.sin(R.realT * 5) * .25 : 1);
      for (const side of [0, 1]) { const g = ctx.createLinearGradient(side ? C.W : 0, 0, side ? C.W - 70 : 70, 0); g.addColorStop(0, hexA(col, k)); g.addColorStop(1, hexA(col, 0)); ctx.fillStyle = g; ctx.fillRect(side ? C.W - 70 : 0, 0, 70, C.H); }
    }
    if (bi < 1 && bandFlash <= 0) return;
    // gauge
    const f = bandFlash > 0 ? Math.max(0, bandFlash - 1.6) / .6 : 0, sc = 1 + f * .35, w = 290, h = 54, x = C.W - 16 - w, y = 12;
    ctx.save(); ctx.translate(x + w, y); ctx.scale(sc, sc); ctx.translate(-w, 0);
    ctx.fillStyle = 'rgba(10,10,14,.78)'; rr(ctx, 0, 0, w, h, 10); ctx.fill(); ctx.strokeStyle = hexA(col, bandFlash > 0 ? .95 : .7); ctx.lineWidth = bandFlash > 0 ? 3 : 2; ctx.stroke();
    ctx.fillStyle = col; ctx.font = '700 22px "Barlow Semi Condensed", sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(B.name.toUpperCase(), 12, 25); ctx.textAlign = 'right'; ctx.fillStyle = '#f2f2f2'; ctx.fillText('×' + T.mult.toFixed(2), w - 12, 25);
    const nx = IB.CFG.speed.bands[bi + 1], s = IB.Speed.timeToNext(T);
    ctx.font = '600 15px "Barlow Semi Condensed", sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(230,230,230,.82)';
    ctx.fillText(nx ? (Number.isFinite(s) ? `${nx.name} in ${Math.ceil(s)}s` : `${nx.name} paused`) : (T.mult > IB.CFG.speed.simCap ? 'Paddle shrinking!' : 'Maximum band'), 12, 45);
    // band ticks
    for (let i = 0; i < 5; i++) { ctx.fillStyle = i <= bi ? IB.CFG.speed.bands[i].col : 'rgba(255,255,255,.18)'; ctx.fillRect(w - 12 - (5 - i) * 14 + 2, 38, 11, 6); }
    ctx.restore();
  }
  const layers = [];   // extra drawing by optional modules (dares_ui.js), on top of the arena
  return { layers, floatText, init, resize, view, setQuality, lowerQuality, draw, hookBus, setSettings, PAL, MAT, sprite, fx, shake, drawIcon };
})();

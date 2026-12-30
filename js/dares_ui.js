/* DARES — everything you see: route cards, arena drawing (dark, wind, crown, clock), the result banner and the shortcut animation.
   The moving pictures on the cards live in previews.js. Rules live in dares.js. */
(() => {
  const UI = IB.UI, X = UI.UX, { esc, svg, disc, gl, fmt, effList, $ } = X.h, D = IB.Dares, C = IB.CFG, on = () => IB.Features.dares !== false;
  const COL = ['', '#d9a54a', '#e07b3c', '#d8492f'], WORD = ['', 'Easy', 'Hard', 'Brutal'];
  const flame = (s = 15) => `<svg class="fl" width="${s}" height="${s * 1.25}" viewBox="0 0 16 20" aria-hidden="true"><path class="f1" d="M8 1c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4 3-7 1 1 1.500 2 1.500 3C8 7 8.500 4 8 1z" fill="currentColor"/><path class="f2" d="M8 10c.500 2 3 3 3 5.500a3 3 0 0 1-6 0C5 13.500 7.500 13 8 10z" fill="#fbe6b0"/></svg>`;
  const flames = (n, s) => `<span class="flames" style="color:${COL[n]}" title="${WORD[n]}">${Array.from({ length: n }, (_, i) => `<span style="animation-delay:-${i * .37}s">${flame(s)}</span>`).join('')}</span>`;
  X.dareCol = id => COL[D.byId[id].flames];
  X.dareCard = (R, o, i) => { const d = D.byId[o.dare], c = COL[d.flames], pay = Math.round(D.PAY[d.flames] * 100);
    return `<div class="opt dare" style="border-top:4px solid ${c};--c:${c}">${X.preview('dare', d.id)}
      <div class="row" style="gap:8px;flex-wrap:nowrap">${disc(d.icon, c, 38)}<div><span class="cat">${'ABCD'[i]} · optional dare</span><h3>${esc(d.name)}</h3></div>${flames(d.flames, 17)}</div>
      <span class="darerule">${gl(d.text)}</span>
      <div class="eh g">Lose no life and you win</div>${effList(R, o.prize, true, 'dare' + i)}<div class="eff g"><div class="effrow plain"><span class="et"><b>+${pay}% points from this level</b></span></div></div>
      <button class="primary choose" data-act="route" data-i="${i}">Take the dare</button></div>`; };
  X.skipCard = (R, o, i) => { const n = o.skip, L = [R.level, R.level + 1, ...(n > 1 ? [R.level + 2] : []), R.level + n + 1];
    return `<div class="opt skip" style="border-top:4px solid var(--accL)"><div class="hop">${L.map((l, k) => `<span class="${k === 0 ? 'done' : k === L.length - 1 ? 'to' : 'over'}">${l}</span>`).join('<i></i>')}<svg viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true"><path d="M4 23C20 -4 80 -4 95 20" fill="none" stroke="currentColor" stroke-width="2.500" vector-effect="non-scaling-stroke"/></svg></div>
      <div class="row" style="gap:8px;flex-wrap:nowrap">${disc('dash', 'var(--accL)', 38)}<div><span class="cat">${'ABCD'[i]} · optional</span><h3>Shortcut</h3></div></div>
      <span class="darerule">You were fast. Skip level${n > 1 ? `s ${R.level + 1} and ${R.level + 2}` : ` ${R.level + 1}`}, which you have beaten before.</span>
      ${['You keep the points', `You keep the ${n > 1 ? '2 upgrade picks' : 'upgrade pick'}`].map(x => `<div class="eff g"><div class="effrow plain"><span class="et"><b>✓ ${x}</b></span></div></div>`).join('')}
      <button class="primary choose" data-act="route" data-i="${i}">Take the shortcut</button></div>`; };
  X.chips.push(R => { if (!R.dare) return ''; const d = D.byId[R.dare.id], left = d.id === 'rush' ? Math.max(0, D.RUSH - (R.playT || 0)) : null, bad = R.dare.lost;
    return `<span class="fxc darechip" data-tt="dare:${d.id}" style="--c:${COL[d.flames]}">${disc(d.icon, COL[d.flames], 22)}${esc(d.name)}${left != null ? ` <b>${left.toFixed(0)}s</b>` : ''} ${bad ? '· prize lost' : flames(d.flames, 10)}</span>`; });
  X.tt.dare = (id, R) => { const d = D.byId[id]; return `<b>Dare: ${esc(d.name)}</b><span>${esc(d.text)}</span>${R && R.dare && R.dare.id === id ? `<span class="${R.dare.lost ? 'cost' : 'gain'}">${R.dare.lost ? 'You lost a life: no prize this time' : 'Prize: ' + R.dare.prize.map(e => esc(IB.Route.describe(R, e).text)).join(', ')}</span>` : ''}`; };
  X.summary.push(R => on() && (R.stats.dares || R.stats.skipped) ? `<p class="gain">Dares won: ${R.stats.dares || 0}${R.stats.skipped ? ` · levels skipped: ${R.stats.skipped}` : ''}</p>` : '');

  /* ── results ── */
  IB.Bus.on('dareEnd', e => { const G = X.game(); if (!G.R || G.R.dare !== e.d) return; UI.banner(e.won ? 'Dare won!' : e.d.timeout ? 'Out of time' : 'Level cleared', e.won ? `${e.d.prize.map(p => IB.Route.describe(G.R, p).text).join(' · ')}` : e.d.timeout ? 'No prize and no upgrade pick.' : 'You lost a life, so no prize.', 1900); });
  IB.Bus.on('shortcut', b => { const G = X.game(); if (!G.R || G.R.phase === undefined) return; const st = $('stage'), el = document.createElement('div'); el.className = 'brk' + (G.save.settings.reducedMotion ? ' still' : '');
    el.innerHTML = `<div class="brkc"><h2>Shortcut</h2><div class="floors">${Array.from({ length: b.n }, (_, i) => `<span class="floor" style="animation-delay:${.25 + i * .32}s"><i></i><b>${b.from + i}</b><i></i></span>`).join('')}</div><p>+${fmt(b.pts)} points · ${b.n} upgrade pick${b.n > 1 ? 's' : ''} next</p></div>`;
    st.appendChild(el); setTimeout(() => el.remove(), 1300 + b.n * 330); });

  /* ── arena drawing ── */
  let dark = null; const px = 4;
  IB.Render.layers.push((ctx, R) => {
    if (!R || !R.dare) return; const id = R.dare.id, t = R.realT;
    if (id === 'blackout' && R.state !== 'clear') {
      const w = Math.ceil(C.W / px), h = Math.ceil(C.H / px); if (!dark || dark.width !== w || dark.height !== h) { dark = document.createElement('canvas'); dark.width = w; dark.height = h; }
      const g = dark.getContext('2d'); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(4,5,9,.965)'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'destination-out';
      const hole = (x, y, r, a = 1) => { const q = g.createRadialGradient(x / px, y / px, 0, x / px, y / px, r / px); q.addColorStop(0, `rgba(0,0,0,${a})`); q.addColorStop(.55, `rgba(0,0,0,${a * .75})`); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.beginPath(); g.arc(x / px, y / px, r / px, 0, 7); g.fill(); };
      for (const b of R.balls) if (b.alive) hole(b.x, b.y, (b.ghost ? 110 : 185) + Math.sin(t * 9 + b.id) * 5); hole(R.paddle.x, R.paddle.y, 190); for (const p of R.pickups) hole(p.x, p.y, 70); for (const p of R.hostile) hole(p.x, p.y, 75); for (const e of R.ents) if (!['strings', 'reel', 'front'].includes(e.look)) hole(e.x, e.y, 60 + (e.r || 0));
      for (const p of R.proj.slice(0, 40)) hole(p.x, p.y, 34, .8); for (const b of R.bricks) if (b.alive && b.type === 'gold') hole(b.x + b.w / 2, b.y + b.h / 2, 34, .35 + .15 * Math.sin(t * 3 + b.x));
      ctx.imageSmoothingEnabled = true; ctx.drawImage(dark, 0, 0, C.W, C.H);
    }
    if (id === 'wind') { const f = R.gust || 0; ctx.strokeStyle = `rgba(220,232,238,${Math.min(.42, Math.abs(f) * .3)})`; ctx.lineWidth = 2; ctx.beginPath(); for (let i = 0; i < 26; i++) { const y = (i * 137) % C.H, sp = 380 + (i % 5) * 120, x = ((i * 211 + t * sp * Math.sign(f)) % (C.W + 200) + C.W + 200) % (C.W + 200) - 100, l = 40 + Math.abs(f) * 70; ctx.moveTo(x, y); ctx.quadraticCurveTo(x + l / 2, y + Math.sin(t * 3 + i) * 7, x + l, y); } ctx.stroke(); }
    if (id === 'descent') { const y = C.paddle.y - 110; ctx.strokeStyle = `rgba(226,103,91,${.45 + .25 * Math.sin(t * 4)})`; ctx.lineWidth = 3; ctx.setLineDash([16, 12]); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(C.W, y); ctx.stroke(); ctx.setLineDash([]); }
    if (id === 'king') { const k = R.bricks.find(b => b.king && b.alive); if (k) { const x = k.x + k.w / 2, y = k.y - 5 + Math.sin(t * 3) * 2; ctx.fillStyle = '#e9b44f'; ctx.strokeStyle = '#4a3214'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - 20, y); ctx.lineTo(x - 23, y - 20); ctx.lineTo(x - 10, y - 10); ctx.lineTo(x, y - 25); ctx.lineTo(x + 10, y - 10); ctx.lineTo(x + 23, y - 20); ctx.lineTo(x + 20, y); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.strokeStyle = 'rgba(233,180,79,.8)'; ctx.lineWidth = 3; ctx.strokeRect(k.x - 3, k.y - 3, k.w + 6, k.h + 6); } }
    if (id === 'thieves') for (const b of R.bricks) if (b.thief && b.alive) { ctx.fillStyle = '#17120c'; ctx.fillRect(b.x + 4, b.y + 6, b.w - 8, 8); ctx.fillStyle = '#fff6d8'; const x = b.x + b.w / 2 + Math.sin(t * 2 + b.id) * 4; ctx.fillRect(x - 11, b.y + 8, 6, 4); ctx.fillRect(x + 5, b.y + 8, 6, 4); }
    if (id === 'rush' && R.state === 'play') { const k = Math.max(0, 1 - R.playT / D.RUSH); ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(0, C.H - 6, C.W, 6); ctx.fillStyle = k < .25 && (t * 6 | 0) % 2 ? '#fff2c8' : COL[2]; ctx.fillRect(0, C.H - 6, C.W * k, 6); if (D.RUSH - R.playT < 10) { ctx.globalAlpha = .16; ctx.fillStyle = '#f3e9d2'; ctx.font = '700 260px "Fraunces", serif'; ctx.textAlign = 'center'; ctx.fillText(String(Math.ceil(D.RUSH - R.playT)), C.W / 2, C.H * .66); ctx.globalAlpha = 1; } }
  });

})();

/* DARES — everything you see: route cards with a tiny live preview, the Nerve bar, arena drawing (dark, wind, crown, clock),
   the result banner and the Breakthrough animation. Rules live in dares.js. */
(() => {
  const UI = IB.UI, X = UI.UX, { esc, svg, disc, gl, fmt, effList, $ } = X.h, D = IB.Dares, C = IB.CFG, on = () => IB.Features.dares !== false;
  const COL = ['', '#d9a54a', '#e07b3c', '#d8492f'], WORD = ['', 'Easy', 'Hard', 'Brutal'];
  const flame = (s = 15) => `<svg class="fl" width="${s}" height="${s * 1.25}" viewBox="0 0 16 20" aria-hidden="true"><path class="f1" d="M8 1c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4 3-7 1 1 1.500 2 1.500 3C8 7 8.500 4 8 1z" fill="currentColor"/><path class="f2" d="M8 10c.500 2 3 3 3 5.500a3 3 0 0 1-6 0C5 13.500 7.500 13 8 10z" fill="#fbe6b0"/></svg>`;
  const flames = (n, s) => `<span class="flames" style="color:${COL[n]}" title="${WORD[n]}">${Array.from({ length: n }, (_, i) => `<span style="animation-delay:-${i * .37}s">${flame(s)}</span>`).join('')}</span>`;
  X.dareCol = id => COL[D.byId[id].flames];
  X.dareCard = (R, o, i) => { const d = D.byId[o.dare], c = COL[d.flames], pay = Math.round(D.PAY[d.flames] * 100);
    return `<div class="opt dare" style="border-top:4px solid ${c};--c:${c}"><canvas class="dprev" data-dare="${d.id}" width="440" height="150" aria-hidden="true"></canvas>
      <div class="row" style="gap:8px;flex-wrap:nowrap">${disc(d.icon, c, 38)}<div><span class="cat">${'ABCD'[i]} · dare</span><h3>${esc(d.name)}</h3></div>${flames(d.flames, 17)}</div>
      <span class="darerule">${gl(d.text)}</span><span class="dim">Bricks have ${Math.round((1 - d.hp) * 100)}% less health.</span>
      <div class="eh g">Win without losing a life</div>${effList(R, o.prize, true, 'dare' + i)}<span class="gain">${pay}% more points from this level</span><span class="gain" data-tt="g:nerve">${d.flames} Nerve</span>
      <button class="primary choose" data-act="route" data-i="${i}">Take the dare</button></div>`; };
  X.nerveBar = R => { if (!on() || R.challenge) return ''; const n = R.nerve || 0; return `<div class="nerve" data-tt="g:nerve">${flame(14)}<b>Nerve ${n}</b><span class="nb">${Array.from({ length: 20 }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span><span>+${Math.round(n * D.NERVE * 100)}% points${n ? ' · lose a life and it halves' : ' · win dares to build it'}</span></div>`; };
  X.chips.push(R => { if (!R.dare) return ''; const d = D.byId[R.dare.id], left = d.id === 'rush' ? Math.max(0, D.RUSH - (R.playT || 0)) : null, bad = R.dare.lost;
    return `<span class="fxc darechip" data-tt="dare:${d.id}" style="--c:${COL[d.flames]}">${disc(d.icon, COL[d.flames], 22)}${esc(d.name)}${left != null ? ` <b>${left.toFixed(0)}s</b>` : ''} ${bad ? '· prize lost' : flames(d.flames, 10)}</span>`; });
  X.chips.push(R => on() && R.nerve ? `<span class="fxc" data-tt="g:nerve">${disc('horns', COL[2], 22)}Nerve ${R.nerve}</span>` : '');
  X.tt.dare = (id, R) => { const d = D.byId[id]; return `<b>Dare: ${esc(d.name)}</b><span>${esc(d.text)}</span>${R && R.dare && R.dare.id === id ? `<span class="${R.dare.lost ? 'cost' : 'gain'}">${R.dare.lost ? 'You lost a life: no prize this time' : 'Prize: ' + R.dare.prize.map(e => esc(IB.Route.describe(R, e).text)).join(', ')}</span>` : ''}`; };
  X.summary.push(R => on() && (R.stats.dares || R.stats.skipped) ? `<p class="gain">Dares won: ${R.stats.dares || 0}${R.stats.skipped ? ` · levels smashed through: ${R.stats.skipped}` : ''}</p>` : '');

  /* ── results ── */
  IB.Bus.on('dareEnd', e => { const G = X.game(); if (!G.R || G.R.dare !== e.d) return; UI.banner(e.won ? 'Dare won!' : e.d.timeout ? 'Out of time' : 'Level cleared', e.won ? `${e.d.prize.map(p => IB.Route.describe(G.R, p).text).join(' · ')}  ·  Nerve ${e.nerve}` : e.d.timeout ? 'No prize and no upgrade pick.' : 'You lost a life, so no prize.', 1900); });
  IB.Bus.on('breakthrough', b => { const G = X.game(); if (!G.R || G.R.broke !== b) return; const st = $('stage'), el = document.createElement('div'); el.className = 'brk' + (G.save.settings.reducedMotion ? ' still' : '');
    el.innerHTML = `<div class="brkc"><h2>Breakthrough</h2><div class="floors">${Array.from({ length: b.n }, (_, i) => `<span class="floor" style="animation-delay:${.25 + i * .32}s"><i></i><b>${b.from + i}</b><i></i></span>`).join('')}</div><p>${b.n} level${b.n > 1 ? 's' : ''} smashed in passing · +${fmt(b.pts)} points · next pick +${b.n} rank${b.n > 1 ? 's' : ''}</p></div>`;
    st.appendChild(el); setTimeout(() => el.remove(), 1500 + b.n * 330); });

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

  /* ── tiny live previews on the route cards ── */
  function preview(c, id, t) {
    const g = c.getContext('2d'), W = 440, H = 150; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.fillStyle = '#10141b'; g.fillRect(0, 0, W, H);
    const col = ['#8b7f6c', '#7a6f5f', '#6b6154'], bx = 220 + Math.sin(t * 1.3) * 150, by = 84 + Math.cos(t * 2.3) * 34, pw = id === 'needle' ? 34 : 74, brick = (x, y, w = 40, h = 14, f) => { g.fillStyle = f || col[(y / 17 | 0) % 3]; g.fillRect(x, y, w, h); };
    const wall = fn => { for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) fn(26 + i * 44, 14 + r * 18, r, i); };
    const ball = (x, y, r = 6) => { g.fillStyle = '#f1e7d2'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    if (id === 'monoliths') { for (let i = 0; i < 4; i++) for (let r = 0; r < 2; r++) brick(26 + i * 99, 12 + r * 32, 90, 27); }
    else if (id === 'gallery') wall((x, y, r) => brick(((x + (r % 2 ? -1 : 1) * t * 40 - 26) % 440 + 440) % 440, y));
    else if (id === 'descent') wall((x, y) => brick(x, y + (t * 9) % 38));
    else if (id === 'powder') wall((x, y, r, i) => { const k = (r * 5 + i * 7) % 5 < 2; brick(x, y, 40, 14, k ? '#a8472f' : null); const p = (t * .8 + i * .13) % 1; if (k && (i + (t * .8 | 0)) % 5 === 0 && p < .4) { g.strokeStyle = `rgba(240,160,70,${1 - p * 2.5})`; g.lineWidth = 3; g.beginPath(); g.arc(x + 20, y + 7, p * 90, 0, 7); g.stroke(); } });
    else if (id === 'thieves') { const s = t / 1.4 | 0; wall((x, y, r, i) => { const k = (r * 9 + i + s * 5) % 9 === 0 || (r * 9 + i + s * 5) % 13 === 0; brick(x, y, 40, 14, k ? '#d9b35a' : null); if (k) { g.fillStyle = '#17120c'; g.fillRect(x + 6, y + 3, 28, 5); g.fillStyle = '#fff'; g.fillRect(x + 12, y + 4, 4, 3); g.fillRect(x + 24, y + 4, 4, 3); } }); }
    else if (id === 'king') wall((x, y, r, i) => { const k = r === 1 && i === 4; brick(x, y, 40, 14, k ? '#d9b35a' : null); if (k) { g.fillStyle = '#e9b44f'; g.beginPath(); g.moveTo(x + 8, y); g.lineTo(x + 6, y - 12); g.lineTo(x + 14, y - 6); g.lineTo(x + 20, y - 15); g.lineTo(x + 26, y - 6); g.lineTo(x + 34, y - 12); g.lineTo(x + 32, y); g.fill(); } });
    else wall((x, y, r, i) => brick(x, y, 40, 14, id === 'blackout' && (r * 3 + i) % 4 === 0 ? '#d9b35a' : null));
    if (id === 'wind') { g.strokeStyle = 'rgba(220,232,238,.5)'; g.lineWidth = 2; for (let i = 0; i < 8; i++) { const x = (i * 71 + t * 190) % 520 - 60, y = 66 + i * 9; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 46, y); g.stroke(); } }
    if (id === 'meteors') for (let i = 0; i < 3; i++) { const p = (t * .7 + i / 3) % 1, x = 90 + i * 130, y = p * 150; g.strokeStyle = 'rgba(217,120,60,.6)'; g.lineWidth = 9; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 34); g.stroke(); g.fillStyle = '#6f675c'; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); }
    if (id === 'ambush') for (let i = 0; i < 4; i++) { const x = 60 + i * 100 + Math.sin(t * 2 + i) * 20, y = 76 + Math.sin(t * 3 + i * 2) * 6; g.fillStyle = '#4a3a30'; g.fillRect(x - 14, y, 28, 12); g.fillStyle = '#c9b48a'; g.fillRect(x - 18, y - 4, 36, 2.5); g.fillStyle = '#e2675b'; g.beginPath(); g.arc(x, y + 12 + ((t * 50 + i * 13) % 50), 3.5, 0, 7); g.fill(); }
    if (id === 'juggler') for (let i = 1; i < 5; i++) ball(220 + Math.sin(t * 1.3 + i * 1.7) * 170, 92 + Math.cos(t * 2.3 + i * 2.1) * 32, 5);
    if (id === 'overdrive') { g.strokeStyle = 'rgba(224,123,60,.6)'; g.lineWidth = 5; const q = t * 3; g.beginPath(); for (let i = 0; i < 9; i++) g.lineTo(220 + Math.sin((q - i * .1) * 1.3) * 150, 84 + Math.cos((q - i * .1) * 2.3) * 34); g.stroke(); ball(220 + Math.sin(q * 1.3) * 150, 84 + Math.cos(q * 2.3) * 34); } else ball(bx, by);
    g.fillStyle = '#e39a72'; g.beginPath(); g.roundRect(Math.max(4, Math.min(W - pw - 4, bx - pw / 2)), 134, pw, 9, 4); g.fill();
    if (id === 'blackout') { const q = g.createRadialGradient(bx, by, 14, bx, by, 92); q.addColorStop(0, 'rgba(4,5,9,0)'); q.addColorStop(1, 'rgba(4,5,9,.95)'); g.fillStyle = q; g.fillRect(0, 0, W, H); }
    if (id === 'rush') { const k = 1 - (t * .16) % 1; g.fillStyle = COL[2]; g.fillRect(0, 0, W * k, 5); g.fillStyle = 'rgba(243,233,210,.85)'; g.font = '700 34px sans-serif'; g.textAlign = 'right'; g.fillText(Math.ceil(k * 40) + 's', W - 12, 112); }
    if (id === 'sudden') { g.fillStyle = '#e2675b'; g.font = '700 26px sans-serif'; g.textAlign = 'right'; g.fillText('♥♥ → ♥', W - 12, 112); g.strokeStyle = 'rgba(226,103,91,.8)'; g.lineWidth = 3; g.setLineDash([8, 6]); g.beginPath(); g.moveTo(0, 148); g.lineTo(W, 148); g.stroke(); g.setLineDash([]); }
  }
  let run = false; const loop = now => { const cs = document.querySelectorAll('canvas.dprev'); if (!cs.length) { run = false; return; } const still = X.game().save.settings.reducedMotion; for (const c of cs) preview(c, c.dataset.dare, still ? 1.2 : now / 1000); if (still) run = false; else requestAnimationFrame(loop); };
  new MutationObserver(() => { if (!run && document.querySelector('canvas.dprev')) { run = true; requestAnimationFrame(loop); } }).observe($('ovPanel'), { childList: true, subtree: true });
})();

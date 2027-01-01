/* PRESTIGE — the page and the reset animation. Rules live in prestige.js, the moving pictures in previews.js.
   The page is meant to be read by looking: three numbered steps, a picture on every perk, one short line of text. */
(() => {
  const UI = IB.UI, X = UI.UX, { esc, svg, disc, gl, fmt, BR_ICON, $ } = X.h, F = IB.Prestige, M = IB.Meta, on = () => IB.Features.prestige !== false;
  let plan = { perks: [], locked: [] }, playing = false;
  const S = () => X.game().save, br = id => M.BRANCHES.find(b => b.id === id);
  const star = (s = 16, full = true) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l3 6.700 7.200.800-5.400 4.900 1.500 7.200L12 18l-6.300 3.600 1.500-7.200L1.800 9.500 9 8.700z" fill="${full ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.600" stroke-linejoin="round"/></svg>`;
  const stars = (n, s = 16, of = 0) => `<span class="stars">${n > 9 ? `${star(s)}<b style="font-size:${s}px;margin-left:4px">×${n}</b>` : Array.from({ length: Math.min(9, Math.max(n, of)) }, (_, i) => star(s, i < n)).join('')}</span>`;
  const pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

  X.menu.push(s => { if (!on()) return ''; F.bind(s); const f = s.prestige, r = F.ready(s); if (!r && !f.times && (s.stats.bestLevel || 0) < 6) return '';
    return `<button data-act="prestige" class="${r ? 'pready' : ''}">${star(17)} Prestige${r ? ': ready!' : ` at level ${F.goal(f)}`}</button>`; });
  X.shopHead.push(s => { if (!on()) return ''; F.bind(s); return F.ready(s) || s.prestige.times ? `<button data-act="prestige" class="${F.ready(s) ? 'pready' : ''}">${star(17)} Prestige</button>` : ''; });
  X.summary.push((R, s) => on() && R.prestigeReady ? `<p class="gain">You can prestige now. <button class="small pready" data-act="prestige">${star(15)} Take a look</button></p>` : '');

  X.act.prestige = () => { const s = S(); F.bind(s); plan = { perks: s.prestige.perks.slice(), locked: [] }; trim(); UI.showFull('prestige'); };
  X.act.perk = (el, i, id) => { const k = plan.perks.indexOf(id), c = F.byId[id].cost; if (k >= 0) plan.perks.splice(k, 1); else if (left() >= c) plan.perks.push(id); else { UI.toast(`Costs ${pl(c, 'star')}, you have ${left()} left. Tap a chosen perk to put it back.`); return; } UI.showFull('prestige'); };
  X.act.lock = (el, i, id) => { const k = plan.locked.indexOf(id); if (k >= 0) { plan.locked.splice(k, 1); trim(); } else if (plan.locked.length < F.MAX_LOCK) plan.locked.push(id); else { UI.toast(`You can lock up to ${F.MAX_LOCK} branches.`); return; } UI.showFull('prestige'); };
  X.act.doPrestige = el => { const s = S(); if (playing || !F.valid(s, plan) || !F.ready(s)) return; if (!el.dataset.sure) { el.dataset.sure = 1; el.textContent = s.run ? 'This ends your run. Sure?' : 'Reset the Workshop?'; el.classList.add('hot'); return; }
    const G = X.game(); if (G.R && !G.R.runOver) { IB.Flow.finish(s, G.R); G.R = null; } if (s.run) { try { const R = IB.Save.restore(s, s.run); IB.Flow.finish(s, R); } catch (e) { s.run = null; } } s.run = null; G.mode = 'menu';
    const old = Object.keys(s.ranks).map(id => M.byId[id]).filter(Boolean), res = F.prestige(s, plan); if (!res) { UI.toast('That choice does not work any more. Please check it.'); return; } G.persist(); show(old, res); };
  const left = () => F.budget(S(), plan.locked) - F.total(plan.perks);
  const trim = () => { while (left() < 0) plan.perks.pop(); };

  X.full.prestige = () => {
    const s = S(); F.bind(s); const f = s.prestige, g = F.goal(f), r = F.ready(s), gn = F.gain(f), all = F.budget(s, plan.locked), rem = r ? left() : f.stars - F.total(f.perks), sp = F.spentBy(s), lk = F.lockable(s);
    const card = m => { const sel = (r ? plan.perks : f.perks).includes(m.id), can = sel || !r || rem >= m.cost;
      const chips = [m.sale ? `<span class="g">${disc(BR_ICON[m.sale[0]], '#8fc488', 18)}${esc(br(m.sale[0]).name)} −${Math.round((1 - m.sale[1]) * 100)}%</span>` : '', m.closes ? m.closes.map(b => `<span class="b">${disc(BR_ICON[b], '#e2675b', 18)}${esc(br(b).name)} locked</span>`).join('') : '', f.used[m.id] ? '<span class="y">✓ +10% forever</span>' : ''].join('');
      return `<button class="perk${sel ? ' on' : ''}${can ? '' : ' no'}" ${r ? '' : 'disabled'} data-act="perk" data-id="${m.id}" aria-pressed="${sel}">${X.preview('perk', m.id)}${sel ? '<span class="pcheck">✓</span>' : ''}
        <span class="ptop"><b>${esc(m.name)}</b>${m.cost > 5 ? `<span class="stars"><b>${m.cost}</b>${star(15)}</span>` : stars(m.cost, 15)}</span><span>${esc(m.text)}</span>${chips ? `<span class="pchips">${chips}</span>` : ''}</button>`; };
    const step = (n, t, sub) => `<div class="pstep"><b>${n}</b><h3>${t}</h3><small>${sub}</small></div>`;
    const flow = [[svg('hammer', 30), 'Workshop resets', 'every rank to 0'], [svg('coin', 30), 'All points back', M.paid(s) ? fmt(M.paid(s)) : 'nothing is lost'], [stars(gn, 27), pl(gn, 'new star'), 'yours forever'], [svg('cards', 30), 'Pick perks', 'on in every run']];
    const nu = f.perks.filter(id => !f.used[id]).length, bonus = Object.keys(f.used).length;
    return `<header><h2>${star(22)} Prestige</h2><span class="bank">${fmt(s.points)} points</span><button data-act="closeFull">Close</button></header>
      <div class="body prest"><section>
        <div class="pflow">${flow.map(([i, a, b]) => `<div>${i}<b>${a}</b><span class="dim">${b}</span></div>`).join('<i>➜</i>')}</div>
        <div class="pgoal"><i style="width:${Math.min(100, f.since / g * 100)}%"></i><span>${r ? gn > 1 ? 'Ready: 2 stars!' : `Ready! Reach level ${g + 10} first and you get 2 stars` : `Level ${f.since} / ${g}${f.times ? ' since your last prestige' : ''}`}</span></div>
        ${step(1, r ? 'Pick your perks' : 'Perks', r ? 'You choose again at every prestige, with all your stars.' : `You can pick these at level ${g}.`)}
        <div class="perks">${[1, 2, 3, 4, 5, 6, 9].map((n, i, L) => { const g = F.list.filter(m => m.cost >= n && m.cost < (L[i + 1] || 99)); return `<h4 class="pgrp">${stars(n, 15)}${n >= 6 ? `<span>${n} to ${n === 6 ? 8 : 15} stars</span>` : ""}</h4>${g.map(card).join("")}`; }).join('')}</div></section>
      <aside class="fside"><div class="fbox"><div class="pwallet">${stars(Math.max(0, rem), 24, Math.min(10, r ? all : f.stars))}</div><b>${pl(Math.max(0, rem), 'star')} to spend</b>${bonus ? `<span class="gain">Perks you have used: +${Math.round(bonus * F.MARK * 100)}% damage and points forever</span>` : `<small>Every perk you use once gives +${Math.round(F.MARK * 100)}% damage and points forever.</small>`}</div>
        ${r ? `<div class="fbox">${step(2, 'Want more stars?', '')}<small>Lock a branch you use a lot: +1 star each. It opens again at your next prestige.</small>
          <div class="locks">${lk.length ? lk.map(b => `<button class="${plan.locked.includes(b) ? 'on' : ''}" data-act="lock" data-id="${b}" aria-pressed="${plan.locked.includes(b)}">${disc(BR_ICON[b], plan.locked.includes(b) ? '#e2675b' : '#d9b35a', 28)}<span>${esc(br(b).name)}</span><em>${plan.locked.includes(b) ? 'Locked' : `+1 ${star(13)}`}</em></button>`).join('') : '<span class="dim">Nothing bought yet.</span>'}</div></div>
        <div class="fbox">${step(3, 'Go', '')}${nu ? `<span class="gain">+${Math.round(nu * F.MARK * 100)}% damage and points forever, for the perks you just used</span>` : ''}
          <button class="primary big" data-act="doPrestige" ${F.valid(s, plan) ? '' : 'disabled'}>${star(20)} Prestige</button>${rem > 0 && F.list.some(m => m.cost <= rem && !plan.perks.includes(m.id)) ? `<small class="warnline">You still have ${pl(rem, 'star')} to spend.</small>` : ''}</div>` : f.locked.length ? `<div class="fbox"><b>Locked until your next prestige</b>${f.locked.map(b => `<span class="row" style="gap:8px">${disc(BR_ICON[b], '#e2675b', 26)}${esc(br(b).name)}</span>`).join('')}</div>` : ''}</aside></div>`; };

  X.cheats.push((s, R, b, opt) => `<h3>Systems</h3><p class="lead">Turn a system off to compare. Your save keeps everything either way. Takes effect on the next level or run.</p>
    <div class="row">${b('feat', `Dares: ${IB.Features.dares ? 'ON' : 'off (old Pressure)'}`, 'dares')}${b('feat', `Prestige: ${IB.Features.prestige ? 'ON' : 'off'}`, 'prestige')}</div>
    <div class="row">${b('prestigeReady', 'Make prestige ready')}${b('star', '+1 star')}${b('star', '+5 stars', 5)}</div>
    <div class="row"><select id="chAct">${opt(IB.Abilities.list.map(a => [a.id, a.name]))}</select>${b('giveAct', 'Give active')}<select id="chDare">${opt(IB.Dares.list.map(a => [a.id, a.name]))}</select>${b('playDare', 'Play dare now')}</div>`);
  X.cheat = (c, v, s, R, val) => { F.bind(s);
    if (c === 'feat') { IB.Features[v] = !IB.Features[v]; s.settings.features = Object.assign({}, IB.Features); }
    if (c === 'prestigeReady') s.prestige.since = Math.max(s.prestige.since, F.goal(s.prestige)); if (c === 'star') s.prestige.stars += +(v || 1);
    if (!R || R.runOver) return; if (c === 'giveAct') IB.Abilities.give(R, val('chAct'));
    if (c === 'playDare' && R.phase === 'level') { R.dare = { id: val('chDare'), prize: IB.Dares.prize(R, IB.Dares.byId[val('chDare')].flames) }; IB.Sim.startLevel(R, R.level, 'battle'); } };

  /* ── the reset: your Workshop icons fall into the crucible, it fills and tips, metal runs into one mold per perk, and each is stamped ── */
  function show(old, res) {
    const s = S(), still = s.settings.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches, el = document.createElement('div'); el.className = 'melt'; playing = true;
    el.innerHTML = `<canvas></canvas><div class="meltend"><h2>Prestige ${res.times}!</h2><p>${fmt(res.back)} points back · ${res.stars} star${res.stars === 1 ? '' : 's'} in total${res.newUsed.length ? ` · +${Math.round(res.newUsed.length * F.MARK * 100)}% damage and points forever` : ''}</p><div class="row" style="justify-content:center"><button data-go="menu">Main menu</button><button class="primary" data-go="shop">Rebuild the Workshop</button></div></div><button class="small meltskip">Skip</button>`;
    document.body.appendChild(el); const cv = el.querySelector('canvas'), g = cv.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; g.scale(dpr, dpr);
    const icons = old.sort(() => Math.random() - .5).slice(0, 34).map((n, i) => ({ k: IB.Cards.nodeIcon(n), x: W / 2 + (Math.random() - .5) * Math.min(W * .8, 760), y: -40 - i * 26, vy: 0, r: Math.random() * 6, in: false, t0: i * .045 }));
    const perks = s.prestige.perks, cy = H * .42, cr = Math.min(150, W * .2), sparks = [], N = Math.max(1, perks.length), mw = Math.min(120, (W - 40) / N - 8), my = H * .78, mx = i => W / 2 + (i - (N - 1) / 2) * (mw + 10), T = { fall: 1.9, tip: 2.5, pour: 2.6 + .28 * N, stamp: 3.2 + .28 * N, end: 4 + .28 * N };
    const paths = {}; const ic = (k, x, y, sz, col, rot = 0) => { const p = paths[k] ||= IB.Cards.icon(k).map(d => d[0] === '*' ? [1, new Path2D(d.slice(1))] : [0, new Path2D(d)]); g.save(); g.translate(x, y); g.rotate(rot); g.scale(sz / 24, sz / 24); g.translate(-12, -12); g.strokeStyle = g.fillStyle = col; g.lineWidth = 2; g.lineCap = g.lineJoin = 'round'; for (const [f, q] of p) f ? g.fill(q) : g.stroke(q); g.restore(); };
    const metal = (x0, y0, x1, y1) => { const q = g.createLinearGradient(x0, y0, x1, y1); q.addColorStop(0, '#fbe6b0'); q.addColorStop(.4, '#e89a48'); q.addColorStop(1, '#a8431c'); return q; };
    const spark = (x, y, n, v) => { for (let i = 0; i < n; i++) sparks.push({ x, y, vx: (Math.random() - .5) * v, vy: -Math.random() * v, l: .5 + Math.random() * .6 }); };
    let t0 = performance.now(), last = t0, fill = 0, hit = new Set(), shake = 0, done = false;
    const finish = () => { if (done) return; done = true; el.classList.add('done'); el.querySelector('.meltskip').hidden = true; const b = el.querySelector('.primary'); b.focus(); };
    el.addEventListener('click', e => { const go = e.target.dataset && e.target.dataset.go; if (go) { el.remove(); playing = false; UI.closeFull(); X.game().toMenu(); if (go === 'shop') UI.showFull('shop'); } else if (!done) { t0 = performance.now() - T.end * 1000; } });
    const frame = now => { if (!el.isConnected) return; const t = still ? T.end + .1 : (now - t0) / 1000, dt = Math.min(.05, (now - last) / 1000); last = now; shake = Math.max(0, shake - dt * 40);
      g.setTransform(dpr, 0, 0, dpr, (Math.random() - .5) * shake, (Math.random() - .5) * shake); g.fillStyle = '#0c0b0c'; g.fillRect(-20, -20, W + 40, H + 40);
      const heat = Math.min(1, t / T.fall), bgG = g.createRadialGradient(W / 2, cy + cr * .4, 10, W / 2, cy, Math.max(W, H) * .6); bgG.addColorStop(0, `rgba(200,96,40,${.1 + heat * .3})`); bgG.addColorStop(1, 'rgba(200,96,40,0)'); g.fillStyle = bgG; g.fillRect(0, 0, W, H);
      const tip = Math.max(0, Math.min(1, (t - T.fall) / (T.tip - T.fall))), pour = Math.max(0, Math.min(1, (t - T.tip) / (T.pour - T.tip))), lvl = Math.max(0, fill * (1 - pour));
      for (const o of icons) { if (t < o.t0) continue; if (!o.in) { o.vy += 1500 * dt; o.y += o.vy * dt; o.x += (W / 2 - o.x) * dt * 2.2; o.r += dt * 3; const near = Math.max(0, 1 - Math.abs(o.y - cy) / 260); if (o.y > cy + 6 || t > T.fall) { o.in = true; fill = Math.min(1, fill + 1 / Math.max(6, icons.length)); spark(W / 2 + (o.x - W / 2) * .4, cy, 5, 330); } else ic(o.k, o.x, o.y, 34, near > .3 ? '#f0a04a' : '#cfc6b4', o.r); } }
      if (t > T.fall) fill = Math.max(fill, .85);
      // one mold per perk
      perks.forEach((id, i) => { const x = mx(i), p = Math.max(0, Math.min(1, (t - T.tip - i * .28) / .42)), st = Math.max(0, Math.min(1, (t - T.stamp - i * .1) / .16)), w = mw * .9, h = mw * .62; g.fillStyle = '#2a2724'; g.beginPath(); g.roundRect(x - w / 2 - 6, my - 6, w + 12, h + 12, 10); g.fill(); g.fillStyle = '#141211'; g.beginPath(); g.roundRect(x - w / 2, my, w, h, 7); g.fill();
        if (p > 0) { g.save(); g.beginPath(); g.roundRect(x - w / 2, my, w, h, 7); g.clip(); const cool = st > 0 ? 1 : 0; g.fillStyle = cool ? '#c98650' : metal(x, my + h, x, my); g.fillRect(x - w / 2, my + h * (1 - p), w, h * p); g.restore(); }
        if (p > 0 && p < 1) { g.strokeStyle = metal(W / 2, cy, x, my); g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(W / 2 + cr * .6, cy + cr * .82); g.quadraticCurveTo(x, cy + (my - cy) * .25, x, my + h * (1 - p * .6)); g.stroke(); if (Math.random() < .5) spark(x, my + h * .4, 1, 160); }
        if (st > 0) { const k = 1 + (1 - st) * 1.6; g.globalAlpha = st; ic(F.byId[id].icon, x, my + h / 2, Math.min(w, h) * .72 * k, '#3a1c0c'); g.globalAlpha = 1; if (st >= 1 && !hit.has(i)) { hit.add(i); shake = 13; spark(x, my, 22, 420); try { IB.Bus.emit('blast', { x: 0, y: 0, rad: 1 }); } catch (e) {} } g.fillStyle = '#f0dcc0'; g.font = '600 14px "Barlow Semi Condensed", sans-serif'; g.textAlign = 'center'; g.globalAlpha = st; g.fillText(F.byId[id].name, x, my + h + 28); g.globalAlpha = 1; } });
      // crucible
      g.save(); g.translate(W / 2, cy); g.rotate(tip * .95 * (1 - Math.max(0, (t - T.pour) / .5 > 1 ? 1 : Math.max(0, (t - T.pour) / .5)))); const bowl = () => { g.beginPath(); g.moveTo(-cr, 0); g.quadraticCurveTo(-cr * .95, cr * 1.05, 0, cr * 1.05); g.quadraticCurveTo(cr * .95, cr * 1.05, cr, 0); g.closePath(); }; bowl(); g.fillStyle = '#3a3532'; g.fill(); g.save(); g.clip(); if (lvl > 0) { g.fillStyle = metal(0, 0, 0, cr); g.beginPath(); g.moveTo(-cr, cr * (1 - lvl) * .95); for (let x = -cr; x <= cr; x += 12) g.lineTo(x, cr * (1 - lvl) * .95 + 5 + Math.sin(x / 18 + t * 7) * 3); g.lineTo(cr, cr * 1.1); g.lineTo(-cr, cr * 1.1); g.globalAlpha = .92; g.fill(); g.globalAlpha = 1; } g.restore(); bowl(); g.strokeStyle = '#6a615a'; g.lineWidth = 7; g.stroke(); g.fillStyle = '#6a615a'; g.fillRect(-cr - 12, -7, cr * 2 + 24, 13); g.restore();
      for (const p of sparks) { p.l -= dt; p.vy += 700 * dt; p.x += p.vx * dt; p.y += p.vy * dt; g.fillStyle = p.l > .4 ? '#fbe6b0' : '#e0783a'; g.globalAlpha = Math.max(0, Math.min(1, p.l * 2)); g.fillRect(p.x, p.y, 3, 3); } g.globalAlpha = 1; for (let i = sparks.length; i--;) if (sparks[i].l <= 0) sparks.splice(i, 1);
      if (t > T.end) finish(); requestAnimationFrame(frame); };
    requestAnimationFrame(frame); setTimeout(finish, T.end * 1000 + 700);
  }
})();

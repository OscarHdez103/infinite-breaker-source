/* REFORGING — screens and the melting animation. Rules live in forge.js. */
(() => {
  const UI = IB.UI, X = UI.UX, { esc, svg, disc, gl, fmt, BR_ICON, $ } = X.h, F = IB.Forge, M = IB.Meta, on = () => IB.Features.reforge !== false;
  let plan = { molds: [], melted: [] }, playing = false;
  const S = () => X.game().save, br = id => M.BRANCHES.find(b => b.id === id);
  const ingot = (n = 1, s = 20) => `<span class="ingots">${Array.from({ length: Math.min(n, 12) }, () => `<svg width="${s * 1.35}" height="${s}" viewBox="0 0 27 20" aria-hidden="true"><path d="M6 5h15l5 11H1z" fill="#d98a4a"/><path d="M6 5h15l1.500 3h-18z" fill="#f4c98a"/><path d="M1 16h25l-1 2H2z" fill="#8f4a24"/></svg>`).join('')}${n > 12 ? `<b>×${n}</b>` : ''}</span>`;
  const bar = (v, g) => `<div class="fgoal"><i style="width:${Math.min(100, v / g * 100)}%"></i><span>Level ${Math.min(v, 9999)} of ${g}</span></div>`;

  X.menu.push(s => { if (!on()) return ''; F.bind(s); const f = s.forge, g = F.goal(f), r = F.ready(s); if (!r && !f.times && (s.stats.bestLevel || 0) < 6) return '';
    return `<button data-act="forge" class="${r ? 'forgeready' : ''}">${svg('forge', 18)} Reforge${r ? ' — ready!' : ` · reach level ${g}`}</button>`; });
  X.shopHead.push(s => on() && (F.ready(s) || s.forge.times) ? `<button data-act="forge" class="${F.ready(s) ? 'forgeready' : ''}">${svg('forge', 18)} Reforge</button>` : '');
  X.summary.push((R, s) => on() && R.forgeReady ? `<p class="gain">You can reforge now: melt down the Workshop, get every point back, and pour a new Ingot. <button class="small" data-act="forge">Open the forge</button></p>` : '');
  X.act.forge = () => { const s = S(); F.bind(s); const f = s.forge; plan = { molds: f.molds.slice(), melted: [] }; UI.showFull('forge'); trim(); UI.showFull('forge', true); };
  X.act.mold = (el, i, id) => { const k = plan.molds.indexOf(id); if (k >= 0) plan.molds.splice(k, 1); else if (left() >= F.byId[id].cost) plan.molds.push(id); else { UI.toast(`${F.byId[id].name} costs ${F.byId[id].cost}: you have ${left()} Ingot${left() === 1 ? '' : 's'} left. Take out another Mold, or melt a branch for +1.`); return; } UI.showFull('forge', true); };
  X.act.melt = (el, i, id) => { const k = plan.melted.indexOf(id); if (k >= 0) { plan.melted.splice(k, 1); trim(); } else if (plan.melted.length < F.MAX_MELT) plan.melted.push(id); else { UI.toast(`You can melt up to ${F.MAX_MELT} branches.`); return; } UI.showFull('forge', true); };
  X.act.reforge = el => { const s = S(); if (playing || !F.valid(s, plan) || !F.ready(s)) return; if (!el.dataset.sure) { el.dataset.sure = 1; el.textContent = s.run ? 'Your current run will end and pay out. Reforge now?' : 'Melt it all down?'; el.classList.add('hot'); return; }
    const G = X.game(); if (G.R && !G.R.runOver) { IB.Flow.finish(s, G.R); G.R = null; } if (s.run) { try { const R = IB.Save.restore(s, s.run); IB.Flow.finish(s, R); } catch (e) { s.run = null; } } s.run = null; G.mode = 'menu';
    const old = Object.keys(s.ranks).map(id => M.byId[id]).filter(Boolean), res = F.reforge(s, plan); if (!res) { UI.toast('That plan does not work any more. Please check it.'); return; } G.persist(); show(old, res); };
  const left = () => F.budget(S(), plan.melted) - F.total(plan.molds);
  const trim = () => { const b = plan.molds.filter(id => F.byId[id]); plan.molds = b; while (left() < 0) plan.molds.pop(); };

  X.full.forge = () => {
    const s = S(); F.bind(s); const f = s.forge, g = F.goal(f), r = F.ready(s), gn = F.gain(f), rem = left(), sp = F.spentBy(s), mb = F.meltable(s);
    const card = m => { const sel = plan.molds.includes(m.id), can = sel || (r && rem >= m.cost), now = f.molds.includes(m.id), use = !m.needs || m.needs(); if (!use) return '';
      return `<button class="mold${sel ? ' on' : ''}${can ? '' : ' no'}${m.risk ? ' risky' : ''}" ${r ? '' : 'disabled'} data-act="mold" data-id="${m.id}" aria-pressed="${sel}"><span class="mcost">${ingot(m.cost, 13)}</span>${disc(m.icon, '#d98a4a', 46)}<b>${esc(m.name)}</b><span>${esc(m.text)}</span>${m.shop ? `<span class="gain">${esc(m.shop)}</span>` : ''}${m.closes ? `<span class="cost">Closes ${m.closes.map(b => esc(br(b).name)).join(', ')}</span>` : ''}<span class="mfoot">${now ? '<em>In use now</em>' : ''}${f.marks[m.id] ? '<em class="mk">✦ Hallmark</em>' : ''}</span></button>`; };
    const tiers = [...new Set(F.list.map(m => m.cost))].map(c => `<h3 class="sec">${ingot(c, 16)} ${c} Ingot${c > 1 ? 's' : ''}</h3><div class="molds">${F.list.filter(m => m.cost === c).map(card).join('')}</div>`).join('');
    const nm = Object.keys(f.marks).length, newM = f.molds.filter(id => !f.marks[id]).length;
    return `<header><h2>${svg('forge', 24)} The Forge</h2><span class="bank">${fmt(s.points)} points</span><button data-act="closeFull">Close</button></header>
      <div class="body forge"><section>
        <div class="fintro"><div><h3>${r ? 'Ready to reforge' : f.times ? 'Your current Molds' : 'Melt it down, pour it again'}</h3>
          <p>${gl('Melt your whole Workshop: you get every point back, plus Ingots. Pour all your Ingots into Molds. Molds change the rules of your runs and make some branches cheap, until the next reforge.')}</p></div>
          ${bar(f.since, g)}<small class="dim">Deepest level since ${f.times ? 'your last reforge' : 'you started'}. ${r ? gn > 1 ? 'You went 10 past the goal: 2 Ingots this time!' : `Reach level ${g + 10} before reforging and you get 2 Ingots instead of 1.` : ''}</small></div>
        ${tiers}</section>
      <aside class="fside"><div class="fbox"><h3>Ingots</h3><div class="fcount">${ingot(Math.max(0, r ? rem : f.ingots - F.total(f.molds)), 22) || ''}<b>${r ? rem : f.ingots - F.total(f.molds)} left</b></div>
          <small>${f.ingots} kept${r ? ` + ${gn} new${plan.melted.length ? ` + ${plan.melted.length} from melted branches` : ''}` : ''}. Ingots always come back at the next reforge.</small></div>
        ${r ? `<div class="fbox"><h3>Melt a branch for +1</h3><small>It stays closed until your next reforge. Only the 5 branches you put most points into are worth melting. Up to ${F.MAX_MELT}.</small>
          <div class="melts">${mb.length ? mb.map(b => `<button class="${plan.melted.includes(b) ? 'on' : ''}" data-act="melt" data-id="${b}" aria-pressed="${plan.melted.includes(b)}">${disc(BR_ICON[b], '#d98a4a', 28)}<span>${esc(br(b).name)}</span><em>${plan.melted.includes(b) ? 'Melted' : '+1'}</em></button>`).join('') : '<span class="dim">Nothing bought yet.</span>'}</div></div>
        <div class="fbox"><h3>What happens</h3><span class="gain">${fmt(sp.all)} points back</span><span class="gain">You keep records, mastery and challenge rewards</span>${newM ? `<span class="gain">${newM} new Hallmark${newM > 1 ? 's' : ''}: +${Math.round(newM * F.MARK * 100)}% damage and points forever</span>` : ''}<span class="cost">Every Workshop upgrade goes back to rank 0</span>
          <button class="primary big" data-act="reforge" ${F.valid(s, plan) ? '' : 'disabled'}>${svg('forge', 20)} Reforge</button>${rem > 0 && F.list.some(m => m.cost <= rem && !plan.molds.includes(m.id)) ? `<small class="warnline">You still have ${rem} Ingot${rem > 1 ? 's' : ''} to pour.</small>` : ''}</div>` : f.melted.length ? `<div class="fbox"><h3>Melted</h3>${f.melted.map(b => `<span class="cost">${esc(br(b).name)} is closed</span>`).join('')}</div>` : ''}
        <div class="fbox"><h3>Hallmarks ${nm}/${F.list.length}</h3><small>Finish a cycle with a Mold and it leaves a mark forever: +${Math.round(F.MARK * 100)}% damage and points each.${nm ? ` Now: +${Math.round(nm * F.MARK * 100)}%.` : ''}</small><div class="marks">${F.list.map(m => `<span class="${f.marks[m.id] ? 'on' : ''}" title="${esc(m.name)}">${svg(m.icon, 17)}</span>`).join('')}</div></div></aside></div>`; };

  X.cheats.push((s, R, b, opt) => `<h3>Systems</h3><p class="lead">Turn a system off to compare. Your save keeps everything either way. Takes effect on the next level or run.</p>
    <div class="row">${b('feat', `Dares: ${IB.Features.dares ? 'ON' : 'off (old Pressure)'}`, 'dares')}${b('feat', `Reforging: ${IB.Features.reforge ? 'ON' : 'off'}`, 'reforge')}</div>
    <div class="row">${b('forgeReady', 'Make reforge ready')}${b('ingot', '+1 Ingot')}${b('ingot', '+5 Ingots', 5)}</div>
    <div class="row"><select id="chAct">${opt(IB.Abilities.list.map(a => [a.id, a.name]))}</select>${b('giveAct', 'Give active')}<select id="chGear">${opt(IB.Gears.list.map(a => [a.id, a.name]))}</select>${b('giveGear', 'Give gear')}<select id="chDare">${opt(IB.Dares.list.map(a => [a.id, a.name]))}</select>${b('playDare', 'Play dare now')}</div>`);
  X.cheat = (c, v, s, R, val) => { F.bind(s);
    if (c === 'feat') { IB.Features[v] = !IB.Features[v]; s.settings.features = Object.assign({}, IB.Features); }
    if (c === 'forgeReady') s.forge.since = Math.max(s.forge.since, F.goal(s.forge)); if (c === 'ingot') s.forge.ingots += +(v || 1);
    if (!R || R.runOver) return; if (c === 'giveAct') IB.Abilities.give(R, val('chAct')); if (c === 'giveGear') IB.Gears.add(R, val('chGear'));
    if (c === 'playDare' && R.phase === 'level') { R.dare = { id: val('chDare'), prize: IB.Dares.prize(R, IB.Dares.byId[val('chDare')].flames) }; IB.Sim.startLevel(R, R.level, 'battle'); } };

  /* ── the melting: your Workshop icons fall into the crucible, it fills and tips, metal runs into the Molds, they are stamped ── */
  function show(old, res) {
    const s = S(), still = s.settings.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches, el = document.createElement('div'); el.className = 'melt'; playing = true;
    el.innerHTML = `<canvas></canvas><div class="meltend"><h2>Reforged</h2><p>${fmt(res.back)} points back · ${res.ingots} Ingot${res.ingots === 1 ? '' : 's'} in total${res.newMarks.length ? ` · ${res.newMarks.length} new Hallmark${res.newMarks.length > 1 ? 's' : ''}` : ''}</p><div class="row" style="justify-content:center"><button data-go="menu">Main menu</button><button class="primary" data-go="shop">Rebuild the Workshop</button></div></div><button class="small meltskip">Skip</button>`;
    document.body.appendChild(el); const cv = el.querySelector('canvas'), g = cv.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; g.scale(dpr, dpr);
    const icons = old.sort(() => Math.random() - .5).slice(0, 34).map((n, i) => ({ k: IB.Cards.nodeIcon(n), x: W / 2 + (Math.random() - .5) * Math.min(W * .8, 760), y: -40 - i * 26, vy: 0, r: Math.random() * 6, in: false, t0: i * .045 }));
    const molds = s.forge.molds, cy = H * .42, cr = Math.min(150, W * .2), sparks = [], N = Math.max(1, molds.length), mw = Math.min(120, (W - 40) / N - 8), my = H * .78, mx = i => W / 2 + (i - (N - 1) / 2) * (mw + 10), T = { fall: 1.9, tip: 2.5, pour: 2.6 + .28 * N, stamp: 3.2 + .28 * N, end: 4 + .28 * N };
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
      // molds
      molds.forEach((id, i) => { const x = mx(i), p = Math.max(0, Math.min(1, (t - T.tip - i * .28) / .42)), st = Math.max(0, Math.min(1, (t - T.stamp - i * .1) / .16)), w = mw * .9, h = mw * .62; g.fillStyle = '#2a2724'; g.beginPath(); g.roundRect(x - w / 2 - 6, my - 6, w + 12, h + 12, 10); g.fill(); g.fillStyle = '#141211'; g.beginPath(); g.roundRect(x - w / 2, my, w, h, 7); g.fill();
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

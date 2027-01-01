/* NEWS SCREEN — shows R.news (news.js): rewards, losses, upgrades coming back, and random results with the odds they had.
   One card per event; every change is a tile with its real icon and, for anything countable, a big before ➜ after.
   main.js opens it before the next upgrade pick, map or level and calls G.newsDone() when the player continues. */
(() => {
  const UI = IB.UI, X = UI.UX, { esc, svg, disc, gl, fmt, famIc, evoIc, pickIc, curseIc, effIcon, numBar, statusRow, famShort } = X.h, U = IB.Upgrades, TONE = { good: 'var(--good)', bad: 'var(--danger)', mix: 'var(--warn)' };
  const tile = (ic, name, extra = '', sub = '', cls = '', tt = '') => `<div class="nt ${cls}"${tt ? ` data-tt="${tt}"` : ''}>${ic}<div class="ntx"><b>${name}</b>${sub ? `<small>${sub}</small>` : ''}</div>${extra}</div>`;
  const ranksWord = n => `${n > 0 ? '+' : '−'}${Math.abs(n)} rank${Math.abs(n) === 1 ? '' : 's'}`;
  function item(R, x, back) {
    switch (x.t) {
      case 'ranks': { const u = U.byId[x.fam]; if (!u) return ''; if (back) return tile(famIc(x.fam, 52), esc(u.name), `<span class="rankup mini2"><span class="rnum">${back}</span><i>➜</i><span class="gone">away<br>${IB.Rooms.AWAY} levels</span><i>➜</i><span class="rnum to">${x.to}</span><span class="rgain">it is back</span></span>`, esc(famShort(x.fam)), 'big', 'u:' + x.fam);
        return tile(famIc(x.fam, 52), esc(u.name) + (x.from ? '' : ' <em class="tg new">New</em>'), numBar(x.from, x.to, x.to ? ranksWord(x.to - x.from) : 'lost', x.to < x.from), esc(famShort(x.fam)), x.to < x.from ? 'big neg' : 'big', 'u:' + x.fam); }
      case 'relic': { const d = IB.Relics.byId[x.id]; return tile(pickIc('r_' + x.id, 52), `${esc(d.name)}${x.n > 1 ? ` ×${x.n}` : ''} <em class="tg rel">Relic${x.have > x.n ? ` · you have ${x.have}` : ''}</em>`, '', gl(d.text), 'big', 'r:' + x.id); }
      case 'evo': { const e = U.evoById[x.id]; return tile(evoIc(x.id, 52), `${esc(e.name)} <em class="tg new">Evolution</em>`, '', gl(e.text), 'big', 'e:' + x.id); }
      case 'evoLost': { const e = U.evoById[x.id]; return tile(evoIc(x.id, 44), `${esc(e.name)} <em class="tg bad">Evolution lost</em>`, '', 'One of its two upgrades is gone.', 'neg', 'e:' + x.id); }
      case 'ready': { const e = U.evoById[x.id]; return tile(evoIc(x.id, 44), `★ ${esc(e.name)} is ready`, '', 'Both upgrades have the ranks: this evolution can now show up at your upgrade picks.', 'evo', 'e:' + x.id); }
      case 'curse': { const c = IB.Curses.byId[x.id]; return tile(curseIc(48), `${esc(c.name)} <em class="tg bad">Curse</em>`, '', gl(c.text), 'neg', 'c:' + x.id); }
      case 'lift': { const c = IB.Curses.byId[x.id]; return tile(curseIc(44), `${esc(c.name)} <em class="tg new">Curse lifted</em>`, '', gl(c.text), '', 'c:' + x.id); }
      case 'lives': return tile(disc('reconstruct', 'var(--danger)', 48), 'Lives', numBar(x.from, x.to, `${x.to > x.from ? '+' : '−'}${Math.abs(x.to - x.from)}`, x.to < x.from), '', x.to < x.from ? 'neg' : '');
      case 'scrap': return tile(disc('coin', 'var(--warn)', 48), 'Scrap', numBar(x.from, x.to, `${x.to > x.from ? '+' : '−'}${Math.abs(x.to - x.from)}`, x.to < x.from), '', x.to < x.from ? 'neg' : '');
      case 'points': return tile(disc('treasure', 'var(--warn)', 52), `<span class="npts${x.n < 0 ? ' neg' : ''}">${x.n < 0 ? '−' : '+'}${fmt(Math.abs(x.n))}</span> points`, '', `${x.base > 0 && x.base < x.n * .9 ? `The bricks paid ${fmt(x.base)}, the room made it ${fmt(x.n)}. ` : ''}You have ${fmt(x.to)} now.`, x.n < 0 ? 'big neg' : 'big');
      case 'forever': return tile(disc('trophy', 'var(--warn)', 52), esc(x.text), '', 'Yours for good, in every run from now on.', 'big');
      case 'fx': return tile(effIcon(x.e, 44), esc(x.text));
    }
    return '';
  }
  /* ── how a random result was drawn ── */
  const seen = new WeakSet(), SLOT = ['🍋', '🍒', '🔔', '💎'], CARD = ['🌞', '⭐', '🏰'];
  function roll(e) {
    const { i, outs, room } = e.roll, still = seen.has(e) || X.game().save.settings.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches; seen.add(e); const cls = still ? ' still' : '';
    const pctOf = o => `${Math.round(o.p * 100)}%`, ic = o => o.items.length ? effIcon(o.items[0].e, 30) : `<span class="nonei">–</span>`, legend = `<div class="rol">${outs.map((o, k) => `<div class="${k === i ? 'hit' : ''} ${o.good ? 'g' : o.bad ? 'b' : ''}">${ic(o)}<b>${pctOf(o)}</b><small>${o.items.length ? o.items.map(x => esc(x.text)).join(', ') : 'Nothing'}</small></div>`).join('')}</div>`;
    let show = '';
    if (room === 'slot') { const s = i === 0 ? ['🍒', '🍋', '🔔'] : [SLOT[i], SLOT[i], SLOT[i]]; show = `<div class="reels">${s.map((c, k) => `<span><i style="animation-duration:${.9 + k * .35}s">${SLOT.concat(SLOT, SLOT).join('<br>')}<br>${c}</i></span>`).join('')}</div>`; }
    else if (room === 'cardtable') show = `<div class="flip3">${[(i + 1) % 3, i, (i + 2) % 3].map((c, k) => `<span class="${k === 1 ? 'pick' : ''}"><i>?</i><b>${CARD[c]}</b></span>`).join('')}</div>`;
    else { let a = 0; const at = outs.slice(0, i).reduce((s, o) => s + o.p, 0) + outs[i].p * (.3 + .4 * ((e.lvl * 7 % 10) / 10)), seg = outs.map(o => { const s = `<i class="${o.good ? 'g' : o.bad ? 'b' : 'n'}" style="left:${(a * 100).toFixed(1)}%;width:${(o.p * 100).toFixed(1)}%">${ic(o)}</i>`; a += o.p; return s; }).join(''); show = `<div class="rbar">${seg}<span class="rptr" style="--to:${(at * 100).toFixed(1)}%"></span></div>`; }
    return `<div class="roll${cls}">${show}${legend}</div>`;
  }
  function card(R, e) {
    const col = TONE[e.tone] || TONE.mix, items = e.items.map(x => item(R, x, x.t === 'ranks' ? e.back : 0)).join(''), wait = e.roll && !seen.has(e) && !X.game().save.settings.reducedMotion;
    const body = `${items ? `<div class="nts">${items}</div>` : ''}${e.lost && e.lost.length ? `<div class="eh b">You did not get</div><div class="nts">${e.lost.map(x => item(R, x).replace('class="nt ', 'class="nt x ')).join('')}</div>` : ''}${e.nopick ? `<div class="nts">${tile(disc('banish', 'var(--mute)', 40), 'No upgrade pick after this level', '', '', 'neg')}</div>` : ''}`;
    return `<section class="nwc ${e.tone}${wait ? ' wait' : ''}" style="--c:${col}"><header>${disc(e.icon, col, 58)}<div><h3>${esc(e.name)}</h3>${e.roll ? '' : `<p>${esc(e.text || '')}</p>`}</div></header>${e.roll ? roll(e) + `<p class="nsay nlate">${esc(e.text || '')}</p>` : ''}<div class="${e.roll ? 'nlate' : ''}">${body}</div></section>`;
  }
  X.screens.news = () => { const R = X.game().R, L = R.news || []; const s = L.map(e => card(R, e)).join('');
    return `${statusRow(R)}${L.length > 1 ? '<h2>What just happened</h2>' : ''}<div class="news n${Math.min(3, L.length)}">${s}</div><div class="row end"><button class="primary nok" data-act="newsOk">Continue</button></div>`; };
  X.act.newsOk = () => X.game().newsDone();
})();

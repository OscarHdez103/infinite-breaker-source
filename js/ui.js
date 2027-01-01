/* All screens. Rendering is plain template strings; clicks are delegated through data-act attributes.
   Every upgrade, node, pickup and ability is shown with its icon, a one-line summary and short stat lines. */
IB.UI = (() => {
  const { fmt, pct } = IB.U, U = IB.Upgrades, M = IB.Meta, CD = IB.Cards, TH = IB.Theme;
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let G = null, shopBranch = 'impact', shopSel = null, shopSheet = false, brOpen = true, codexTab = 'upgrades', banishMode = false, confirmDel = 0, curOv = null, ovBack = null;
  const CAT = U.CAT_NAMES;
  /* ---------- icons ---------- */
  function svg(key, sz = 22) {
    const ps = CD.icon(key).map(d => d[0] === '*' ? `<path d="${d.slice(1)}" fill="currentColor" stroke="none"/>` : `<path d="${d}"${/Z/.test(d) || /a[\d.]+ [\d.]+ 0 1 0/.test(d) ? ' fill="currentColor" fill-opacity=".24"' : ''}/>`).join('');
    return `<svg class="svg" width="${sz}" height="${sz}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${ps}</svg>`;
  }
  const disc = (key, col, sz = 34, extra = '', cls = '') => `<span class="ic ${cls}" style="--c:${col};--s:${sz}px">${svg(key, Math.round(sz * .6))}${extra}</span>`;
  const rk = r => `<span class="rk">${r}</span>`;
  /* Every upgrade gets its own look: the badge SHAPE tells the category, the exact colour and the plate (dark, bright or split) are its own. */
  const famLook = {}; { const n = {}; for (const u of U.list) { const i = n[u.cat] = (n[u.cat] ?? -1) + 1; famLook[u.id] = { c: `hsl(from ${TH.CAT[u.cat]} calc(h + ${[0, 34, -34, 62, -62, 18, -18, 48, -48][i % 9]}) calc(s + 8) calc(l + ${[2, 10, -4][i % 3]}))`, cls: `k-${u.cat} pl${i % 3}` }; } }
  const famIc = (id, sz = 34, r) => disc(id, TH.CAT[U.byId[id].cat] + ';--h:' + famLook[id].c, sz, r != null ? rk(r) : '', 'fam ' + famLook[id].cls);
  const evoIc = (id, sz = 34) => { const e = U.evoById[id]; return `<span class="ic evo" style="--c:${TH.CAT.evolution};--s:${sz}px">${svg(e.needs[0], Math.round(sz * .55))}<span class="sub">${svg(e.needs[1], 11)}</span></span>`; };
  const curseIc = (sz = 34) => disc('skull', TH.CAT.curse, sz, '', 'curse');
  const pickIc = (id, sz = 34) => { const p = IB.Pickups.byId[id]; return disc('p_' + id, p.relic ? 'var(--warn)' : p.good ? TH.CAT.good : TH.CAT.bad, sz, '', p.relic ? 'relic sq' : p.good ? 'good' : 'bad sq'); };
  const abIc = (id, sz = 34) => disc('a_' + id, 'var(--acc)', sz, '', 'sq');
  const BR_ICON = { impact: 'hammer', manufacturing: 'balls3', paddle: 'width', demolition: 'blast', elements: 'atom', automation: 'turret', bots: 'robot', defense: 'shield', time: 'hourglass', energy: 'battery2',
    abilities: 'power', economy: 'coin', research: 'cards', exploration: 'signpost', pickups: 'clover', keystones: 'keystones', cross: 'evo' };
  const nodeIc = (n, sz = 34) => disc(CD.nodeIcon(n), n.ability ? 'var(--acc)' : CD.starterFam(n) ? TH.CAT[U.byId[CD.starterFam(n)].cat] : TH.CAT.workshop, sz, '', n.ability ? 'sq' : '');
  const UX = { tt: {}, act: {}, chips: [], menu: [], summary: [], shopHead: [], cheats: [], levelTag: null };   // slots optional modules fill in (dares_ui.js, prestige_ui.js, previews.js)
  const icon = (k, sz) => svg(BR_ICON[k] || k, sz);

  function init(game) {
    G = game;
    for (const el of [$('ov'), $('full'), $('tip')]) el.addEventListener('click', onAct);
    // Two fingers: a phone only turns the FIRST finger into clicks. So actives fire the moment they are touched, and any other finger's tap is turned into a click by hand (tapTwo below).
    $('abil').addEventListener('pointerdown', e => { const b = e.target.closest('[data-slot]'); if (b && e.pointerType !== 'mouse') { e.preventDefault(); G.useAbility(+b.dataset.slot); $('abil').dataset.t = performance.now(); } });
    $('abil').addEventListener('click', e => { const b = e.target.closest('[data-slot]'); if (b && performance.now() - (+$('abil').dataset.t || -1e4) > 700) G.useAbility(+b.dataset.slot); });
    const tapTwo = new Map(); addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' || e.isPrimary || !e.target.closest) return; const b = e.target.closest('button,[data-act],#strip'); if (b && !b.closest('#abil')) tapTwo.set(e.pointerId, [b, e.clientX, e.clientY]); }, true);
    addEventListener('pointerup', e => { const t = tapTwo.get(e.pointerId); tapTwo.delete(e.pointerId); if (t && Math.hypot(e.clientX - t[1], e.clientY - t[2]) < 24 && document.contains(t[0])) t[0].click(); }, true); addEventListener('pointercancel', e => tapTwo.delete(e.pointerId), true);
    $('full').addEventListener('input', onInput); $('ov').addEventListener('input', onInput);
    $('pauseBtn').addEventListener('click', () => G.togglePause());
    $('buildBtn').addEventListener('click', () => G.openBuild());
    $('strip').addEventListener('click', () => G.openBuild());
    $('strip').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); G.openBuild(); } });
    $('helpBtn').addEventListener('click', () => G.openHelp());
    $('fsBtn').addEventListener('click', () => { try { if (document.fullscreenElement) document.exitFullscreen(); else { const r = document.documentElement.requestFullscreen(); if (r && r.catch) r.catch(() => toast('Fullscreen is not available here.')); } } catch (e) { toast('Fullscreen is not available here.'); } });
    $('buildIco').innerHTML = svg('cards', 18);
    // tooltips
    document.addEventListener('pointerover', e => { const el = e.target.closest && e.target.closest('[data-tt]'); if (el && e.pointerType !== 'touch') showTT(el); else if (!el) hideTT(); });
    document.addEventListener('pointerdown', e => { if (curOv === 'inspect' && e.target.id === 'cv') return inspectAt(e); hideTT();
      // touch has no hover: tapping a term, HUD readout or icon shows its explanation for a few seconds
      if (e.pointerType !== 'mouse') { const el = e.target.closest && e.target.closest('[data-tt]'); if (el && !el.closest('#abil') && el.id !== 'buildBtn') { showTT(el); clearTimeout(touchTT); touchTT = setTimeout(hideTT, 4500); } } });
    $('cv').addEventListener('pointermove', inspectAt);
  }
  function onInput(e) {
    const k = e.target.dataset.set; if (!k) return;
    const s = G.save.settings; s[k] = e.target.type === 'checkbox' ? e.target.checked : +e.target.value; G.applySettings(); G.persist();
  }
  const NEWTAB = ['#full', '.body', '.det', '.board'];   // a new tab: its content starts at the top, the tab list stays where it was
  let touchTT = 0, lastPtr = 'mouse', ovShownAt = 0, pickDown = null;
  // a card is picked only when the press both starts and ends on it (dragging or sliding off cancels)
  addEventListener('pointerdown', e => { lastPtr = e.pointerType || 'mouse'; pickDown = e.target.closest ? e.target.closest('[data-act=pick],[data-act=starter],[data-act=stop],[data-act=route]') : null; }, true);
  function onAct(e) {
    if (lastPtr !== 'mouse' && e.target.closest && e.target.closest('.term, .card [data-tt]')) { e.preventDefault(); e.stopPropagation(); showTT(e.target.closest('.term, .card [data-tt]')); return; }   // on touch, icons and terms inside a card explain themselves instead of picking it
    if (e.target.id === 'tip' && G.tipOpen) { G.closeTip(); return; }   // tapping the dimmed area around a tip closes it   // a term inside a card explains itself instead of picking the card
    const el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
    const a = el.dataset.act, i = el.dataset.i != null ? +el.dataset.i : null, id = el.dataset.id;
    const R = G.R;
    switch (a) {
      case 'newRun': G.newRun(+(el.dataset.lvl || 1)); break;
      case 'continue': G.continueRun(); break;
      case 'shop': showFull('shop'); break;
      case 'codex': showFull('codex'); break;
      case 'records': showFull('records'); break;
      case 'settings': showFull('settings'); break;
      case 'help': showFull('help'); break;
      case 'challenges': showFull('challenges'); break;
      case 'btab': buildTab = id; showOverlay('build', null, true); break;
      case 'runEquip': { const k = R.abilities.findIndex(a => a.id === id); if (k >= 0) R.abilities.splice(k, 1); else if (R.abilities.length < R.M.slots) R.abilities.push(IB.Abilities.make(R, id));
        IB.Sim.rebuildHooks(R); G.save.loadout = R.abilities.map(a => a.id); G.persist(); G.saveRun(); showOverlay('build', null, true); break; }
      case 'inspect': ovBack = curOv; showOverlay('inspect'); break;
      case 'devUnlock': { const v = ($('devPass') || {}).value || ''; if (IB.Cheats.tryUnlock(G.save, v)) { G.persist(); toast('Developer menu unlocked. Press ` (backquote) anywhere, or use the Cheats button.'); showFull('settings'); } else toast('Wrong passphrase.'); break; }
      case 'cheats': showFull('cheats'); break;
      case 'cheatReset': { if (!el.dataset.sure) { el.dataset.sure = 1; el.textContent = 'Sure? This turns cheats off AND deletes all progress (settings are kept). Click again.'; return; }
        const s = IB.Save.cheatReset(G.save); G.replaceSave(s); G.toMenu(); closeFull(); toast('Cheat mode off. Progress reset — a clean, cheat-free save on this device.'); break; }
      case 'cheat': cheat(el.dataset.c, el.dataset.v); break;
      case 'startChallenge': G.newRun(1, id); break;
      case 'menu': G.toMenu(); break;
      case 'closeFull': closeFull(); break;
      case 'branch': shopBranch = id; shopSel = null; shopSheet = false; brOpen = false; showFull('shop', NEWTAB); break;
      case 'brToggle': brOpen = !brOpen; showFull('shop'); break;
      case 'closeSheet': shopSheet = false; showFull('shop'); break;
      case 'sel': { const n = M.byId[id]; if (n) { shopBranch = n.branch; shopSel = id; shopSheet = true; } showFull('shop'); break; }
      case 'buy': { const n = M.buy(G.save, id, el.dataset.n === 'max' ? Infinity : +(el.dataset.n || 1)); if (n) { IB.Bus.emit('purchase', {}); G.persist(); } shopSel = id; showFull('shop'); break; }
      case 'equip': { const lo = G.save.loadout, k = lo.indexOf(id), Mx = M.compute(G.save.ranks); if (k >= 0) lo.splice(k, 1); else { lo.push(id); while (lo.length > Mx.slots) lo.shift(); } G.persist(); showFull('shop'); break; }
      case 'ctab': codexTab = id; showFull('codex', NEWTAB); break;
      case 'resume': G.resume(); break;
      case 'abandon': if (el.dataset.sure) G.abandon(); else { el.dataset.sure = 1; el.textContent = 'Click again to end the run (points are kept)'; } break;
      case 'build': G.openBuild(); break;
      case 'back': G.showCurrent(); break;
      case 'cardInfo': if (cardOpen.has(id)) cardOpen.delete(id); else cardOpen.add(id); showOverlay(curOv, null, true); break;
      case 'pick': if (performance.now() - ovShownAt < 350 || (e.detail && pickDown !== el)) break; if (banishMode) { banishMode = false; if (IB.Flow.banish(R, i)) G.saveRun(); showOverlay('draft', null, true); } else G.pickCard(i); break;
      case 'starter': if (performance.now() - ovShownAt < 350 || (e.detail && pickDown !== el)) break; G.pickStarter(i); break;
      case 'reroll': if (IB.Flow.reroll(R)) { G.saveRun(); showOverlay('draft', null, true); } break;
      case 'banish': banishMode = !banishMode; showOverlay('draft', null, true); break;
      case 'reserve': e.stopPropagation(); if (IB.Flow.reserve(R, i)) { G.saveRun(); showOverlay('draft', null, true); } break;
      case 'skip': G.skipDraft(); break;
      case 'route': if (performance.now() - ovShownAt < 350 || (e.detail && pickDown !== el)) break; G.chooseRoute(i); break;
      case 'stop': if (performance.now() - ovShownAt < 350 || (e.detail && pickDown !== el)) break; G.stopChoose(i); break;
      case 'buyItem': { const it = R.stop.items[i]; if (IB.Route.buyItem(R, it)) { IB.Bus.emit('purchase', {}); G.saveRun(); } showOverlay('stop', null, true); break; }
      case 'leave': G.leaveStop(); break;
      case 'palette': G.save.settings.palette = id; G.applySettings(); G.persist(); showFull('settings'); break;
      case 'resetTips': G.save.tips = {}; G.persist(); toast('Tips will show again.'); break;
      case 'press': G.pressure = Math.max(0, Math.min(G.save.pressureBest || 0, (G.pressure || 0) + i)); showOverlay('menu', null, true); break;
      case 'touchMode': G.save.settings.touchMode = id; G.persist(); showFull('settings'); break;
      case 'quality': G.save.settings.quality = id; G.persist(); IB.Render.setQuality(id); showFull('settings'); break;
      case 'shape': G.save.settings.shape = id; G.persist(); showFull('settings'); break;
      case 'tipOk': G.closeTip(el.dataset.off === '1'); break;
      case 'export': { const t = $('exp'); t.value = IB.Save.exportStr(G.save); t.select(); try { navigator.clipboard.writeText(t.value).then(() => toast('Save code copied.'), () => toast('Save code ready — copy it from the box.')); } catch (er) { toast('Save code ready — copy it from the box.'); } break; }
      case 'import': { try { const s = IB.Save.importStr($('imp').value); if (!el.dataset.sure) { el.dataset.sure = 1; el.textContent = `Replace current progress with this save (${fmt(s.points)} points, ${Object.keys(s.ranks).length} upgrades)?`; return; } G.replaceSave(s); toast('Save imported.'); showFull('settings'); } catch (er) { toast(er.message); } break; }
      case 'wipe': { confirmDel++; if (confirmDel < 2) { el.textContent = 'This deletes ALL permanent progress. Click again to confirm.'; return; } confirmDel = 0; G.replaceSave(IB.Save.wipe()); toast('Progress deleted.'); showFull('settings'); break; }
      case 'summaryShop': showFull('shop'); break;
      default: if (UX.act[a]) UX.act[a](el, i, id); break;
      case 'audioTest': IB.Audio.ensure(); IB.Bus.emit('levelClear', {}); break;
    }
  }
  /* ---------- cheat menu (only reachable after the passphrase unlock) ---------- */
  function cheat(c, v) {
    if (!IB.Cheats.unlocked(G.save)) return; const s = G.save, R = G.R; IB.Cheats.mark(s);
    const val = id => ($(id) || {}).value;
    switch (c) {
      case 'points': s.points += +v; break;
      case 'best': s.stats.bestLevel = Math.max(s.stats.bestLevel || 0, +v); break;
      case 'allnodes': for (const n of M.nodes) if (n.max !== Infinity) s.ranks[n.id] = n.max; else s.ranks[n.id] = Math.max(s.ranks[n.id] || 0, +v); break;
      case 'resetnodes': s.ranks = {}; s.paid = 0; break;
      case 'challenges': for (const ch of IB.Challenges.list) (s.challenges ||= {})[ch.id] = 30; break;
      case 'tips': s.tips = {}; break;
      case 'setpoints': s.points = Math.max(0, +val('chPts') || 0); break;
      case 'node': { const n = M.byId[val('chNode')]; if (n) { const r = Math.max(0, Math.min(n.max, +val('chNodeR') || 0)); if (r) s.ranks[n.id] = r; else delete s.ranks[n.id]; } break; }
      case 'keystones': for (const n of M.nodes) if (n.branch === 'keystones') s.ranks[n.id] = n.max === Infinity ? 3 : n.max; s.stats.bestLevel = Math.max(s.stats.bestLevel || 0, 40); break;
      case 'abilities': for (const n of M.nodes) if (n.ability && n.kind === 'unlock') s.ranks[n.id] = 1; s.ranks.en_slots = Math.max(s.ranks.en_slots || 0, 2); break;
      case 'codex': for (const u of U.list) s.discovered[u.id] = true; for (const e of U.evos) s.discovered['evo:' + e.id] = true; for (const r of IB.Relics.list) s.discovered['relic:' + r.id] = true; for (const c of IB.Curses.list) s.discovered['curse:' + c.id] = true; for (const k of IB.Bosses.ORDER) s.discovered['boss:' + k] = true; break;
      case 'pressure': s.pressureBest = Math.max(s.pressureBest || 0, 10); s.stats.bestLevel = Math.max(s.stats.bestLevel || 0, 100); break;
    }
    if (UX.cheat) UX.cheat(c, v, s, R, val);
    if (R && !R.runOver) switch (c) {
      case 'upg': if (val('chUpg')) IB.Sim.addUpgrade(R, val('chUpg'), +(val('chRank') || 1)); break;
      case 'evo': { const e = U.evoById[val('chEvo')]; if (e) { for (const k of e.needs) if ((R.upg[k] || 0) < 3) IB.Sim.addUpgrade(R, k, 3 - (R.upg[k] || 0), true); U.take(R, { kind: 'evo', id: e.id }); } break; }
      case 'relic': if (val('chRelic')) IB.Relics.add(R, val('chRelic')); break;
      case 'pickup': if (val('chPick')) IB.Pickups.collect(R, val('chPick')); break;
      case 'lives': R.lives = Math.min(IB.CFG.maxLives, R.lives + 3); break;
      case 'god': R.god = !R.god; break;
      case 'freeze': R.cheatFreeze = !R.cheatFreeze; break;
      case 'energy': R.energy = R.M.energyCap + (R.mod.energyCap || 0); for (const a of R.abilities) a.cd = 0; break;
      case 'scrap': R.scrap += 100; break;
      case 'clear': if (R.phase === 'level') for (const b of R.bricks) if (b.alive) IB.Sim.damage(R, b, 1e300, { type: 'impact', final: true, noProc: true }); break;
      case 'allrelics': for (const r of IB.Relics.list) if (!r.instant) IB.Relics.add(R, r.id); break;
      case 'setlives': R.lives = Math.max(1, Math.min(IB.CFG.maxLives, +val('chLives') || 3)); break;
      case 'infenergy': R.cheatEnergy = !R.cheatEnergy; break;
      case 'band': R.time.t = Math.log(IB.CFG.speed.bands[+v].at) / Math.max(1e-6, R.time.kEff || IB.CFG.speed.k) + (R.time.gEff || 0) + .01; break;
      case 'allupg': for (const u of U.list) if (!u.needs || u.needs(R)) IB.Sim.addUpgrade(R, u.id, 1, true); IB.Sim.rebuildHooks(R); break;
      case 'boss': if (R.phase === 'level') { const nb = Math.ceil((R.level + 1) / 10) * 10; R.level = nb - 1; IB.Sim.startLevel(R, nb, 'boss'); } break;
      case 'jump': if (R.phase === 'level') { R.level = Math.max(1, +val('chLevel') || R.level) - 1; IB.Sim.startLevel(R, R.level + 1, 'battle'); } break;
    }
    G.persist(); if (R) { G.saveRun(); hud(R); } toast('Cheat applied: ' + c); showFull('cheats', true);
  }
  /* ---------- tooltips ---------- */
  function ttHTML(k) {
    const cut = k.indexOf(':'), t = cut < 0 ? k : k.slice(0, cut), id = cut < 0 ? '' : k.slice(cut + 1), R = G.R;
    if (t === 'u') { const u = U.byId[id], r = R ? R.upg[id] || 0 : 0, sk = R && R.synCount && R.synCount[id]; return `<b>${esc(u.name)}${r ? ' · rank ' + r : ''}</b><span>${esc(CD.famShort(id))}</span>${stats(id, r || 1, r || 1)}${sk ? `<span class="gain">Synergy: +${sk * 10}% damage (${sk} partner${sk > 1 ? 's' : ''})</span>` : ''}<span class="k">${esc(u.desc(r || 1))}</span>`; }
    if (t === 'e') { const e = U.evoById[id]; return `<b>${esc(e.name)} · evolution</b><span>${esc(e.text)}</span><span>Made from ${e.needs.map(k => esc(U.byId[k].name)).join(' + ')}, both at rank 3.</span>`; }
    if (t === 'c') { const c = IB.Curses.byId[id]; return `<b>Curse: ${esc(c.name)}</b><span>${esc(c.text)}</span><span class="k">+${Math.round(c.pts * 100 * (R ? 1 + R.M.risk : 1))}% points while active · lasts the rest of the run unless lifted (Recovery, Merchant, Cursed Altar)</span>`; }
    if (t === 'p') { const p = IB.Pickups.byId[id]; return `<b>${p.relic ? 'Relic' : p.good ? 'Good' : 'Hazard'}: ${esc(p.name)}</b><span>${esc(p.text)}</span>${p.dur ? `<span class="k">Lasts ${p.good ? p.dur * 1.5 : p.dur}s</span>` : ''}`; }
    if (t === 'r') { const d = IB.Relics.byId[id], c = R ? R.relics[id] || 0 : 0; return `<b>Relic: ${esc(d.name)}${c > 1 ? ' ×' + c : ''}</b><span>${esc(d.text)}</span>${d.pairs && d.pairs.length ? `<span>Resonance: +${IB.Relics.resoBonus(R ? R.M : null)} rank to ${d.pairs.map(f => esc(U.byId[f].name)).join(' and ')} while you own them.</span>` : ''}<span class="k">${d.instant ? 'Takes effect once.' : `Lasts the rest of the run. Copies stack up to ${d.cap}.`}</span>`; }
    if (t === 'build') return buildTT(R);
    if (t === 'away') { const w = R && IB.Rooms.away(R).find(w => w.fam === id); return w ? `<b>${esc(U.byId[id].name)} is away</b><span>Buried in a Time Capsule at rank ${w.from}.</span><span class="gain">Back after ${w.left} more level${w.left > 1 ? 's' : ''}, with ${w.n} ranks.</span>` : ''; }
    if (t === 'g') { const g = CD.GLOSS[id]; return g ? `<b>${esc(g[0])}</b><span>${esc(g[1])}</span>` : ''; }
    if (t === 'syn') { const [a, b] = id.split('+'), tx = CD.synText(a, b); return `<b>Synergy: ${esc(U.byId[a].name)} + ${esc(U.byId[b].name)}</b><span>Each owned partner: +10% damage (max +50%).</span>${tx ? `<span>${esc(tx)}</span>` : ''}`; }
    if (t === 'm' || t === 'malt' || t === 'mvia') return mapTT(t, id);
    if (t === 'n') { const n = M.byId[id]; return n ? `<b>${esc(n.name.replace('Starter: ', ''))}</b><span>${gl(n.desc((G.save.ranks[id] || 0) || 1))}</span>` : ''; }
    if (t === 'ch') { const c = IB.Challenges.byId[id]; return `<b>Challenge: ${esc(c.name)}</b>${c.rules.map(x => `<span class="cost">${esc(x)}</span>`).join('')}${c.perks.map(x => `<span class="gain">${esc(x)}</span>`).join('')}<span class="k">Goals: level ${IB.Challenges.TIERS.join(' / ')} · reward ${esc(c.reward.text)} each</span>`; }
    if (t === 'h') return hudTT(id, R);
    if (t === 'a') { const d = IB.Abilities.byId[id]; return `<b>${esc(d.name)}</b><span>${esc(d.text)}</span>${R ? activeStats(R, id) : `<span class="k">${d.energy} energy · ${d.cd}s recharge</span>`}<span>Partner upgrades: +6% strength per rank, and:</span>${d.links.map(l => `<span class="${R && R.upg[l.up] ? 'gain' : 'k'}"><b>${esc(U.byId[l.up].name)}</b>: ${esc(l.text)}</span>`).join('')}`; }
    if (UX.tt[t]) return UX.tt[t](id, R);
    return '';
  }
  function hudTT(id, R) {
    if (!R) return '';
    const B = IB.CFG.speed.bands, T = R.time, cap = R.M.energyCap + (R.mod.energyCap || 0);
    switch (id) {
      case 'level': return `<b>Level ${R.level}${R.levelInfo ? ' · ' + esc(R.levelInfo.archName) : ''}</b><span>Bricks get tougher and more numerous every level. Every ${IB.CFG.scale.bossEvery}th level is a boss.</span>${R.challenge ? `<span class="k">Challenge: ${esc(IB.Challenges.byId[R.challenge].name)}</span>` : ''}`;
      case 'lives': return `<b>Lives: ${R.lives}</b><span>You lose one when your last ball falls. Game speed then resets to ×1.</span>${R.M.secondChance ? `<span class="gain">Last Stand ${R.secondUsed ? 'used' : 'ready'}</span>` : ''}`;
      case 'speed': return `<b>Game speed ×${T.mult.toFixed(2)}</b><span>Rises the longer a level takes. Resets each level and when you lose a life.</span>
        <div class="sts">${B.map((b, i) => `<div class="st"><span style="color:${b.col}">${i === T.band ? '▶ ' : ''}${b.name}</span><b>×${b.at}</b></div>`).join('')}</div>`;
      case 'points': return `<b>${fmt(R.points)} points this run</b><span>Banked for the Workshop when the run ends.</span><span class="k">Point bonus now: +${Math.round((R.mod.points - 1) * 100)}%${R.M.record && R.level > R.bestAtStart ? ` · Record Breaker +${Math.round(R.M.record * 100)}%` : ''}</span>`;
      case 'combo': return `<b>Combo ${R.combo} (best ${R.bestCombo})</b><span>Kills in quick succession. Each combo step adds +1% points (max +50%). Breaks after 3.5 s without a kill.</span>`;
      case 'energy': return `<b>Energy ${Math.floor(R.energy)}/${cap}</b><span>Earned from kills, perfect hits and over time. Spent on abilities (Q/E/R).</span>`;
      case 'scrap': return `<b>Scrap ${Math.floor(R.scrap)}</b><span>Run currency for merchants and events.</span>`;
      case 'nets': return `<b>Safety nets ${R.net.charges}</b><span>Each one bounces a falling ball back up once.</span>`;
      case 'absorb': return `<b>Absorb ${R.shield.charges}/${R.shield.max}</b><span>Blocks one enemy shot each. Recharges over time.</span>`;
    }
    return '';
  }
  /** Hovering the Build button: the whole build at a glance. */
  function buildTT(R) {
    if (!R) return '';
    const own = Object.entries(R.upg).sort((a, b) => b[1] - a[1]), ids = own.map(x => x[0]); let syn = 0;
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) if (U.byId[ids[i]].syn.includes(ids[j])) syn++;
    const row = (ic, name, sub, r) => `<div class="ttr">${ic}<span><b>${esc(name)}${r != null ? ` <em>${r}</em>` : ''}</b><small>${esc(sub)}</small></span></div>`;
    return `<b>Your build · ${own.length} upgrades · ${syn} synergies</b>
      ${own.length ? `<div class="ttg">${own.map(([id, r]) => row(famIc(id, 26), U.byId[id].name, CD.famShort(id), r)).join('')}</div>` : '<span class="k">No upgrades yet — you pick one after each level.</span>'}
      ${Object.keys(R.evo).length ? `<div class="ttg">${Object.keys(R.evo).map(e => row(evoIc(e, 26), U.evoById[e].name, U.evoById[e].text)).join('')}</div>` : ''}
      ${R.curses.length ? `<div class="ttg">${R.curses.map(c => row(curseIc(26), IB.Curses.byId[c].name, IB.Curses.byId[c].text)).join('')}</div>` : ''}
      ${R.temp.length ? `<div class="ttg">${R.temp.map(e => row(pickIc(e.id, 26), IB.Pickups.byId[e.id].name, `${e.t > 1e5 ? "this level" : e.t.toFixed(0) + "s"} · ${IB.Pickups.byId[e.id].text}`)).join('')}</div>` : ''}
      ${R.challenge ? `<span class="k">Challenge: ${esc(IB.Challenges.byId[R.challenge].name)}</span>` : ''}<span class="k">Click (or press B) for full details.</span>`;
  }
  /** What is on a brick: health, armor, every status — shown when inspecting. */
  function brickTT(R, t) {
    const T = IB.Bricks.types[t.type] || { name: t.boss ? 'Boss part' : 'Brick' }, st = t.st || {}, L = [];
    const g = (k, v) => L.push(`<div class="st"><span>${CD.gloss(esc(k))}</span><b>${esc(v)}</b></div>`);
    g('Health', `${IB.U.fmtS(t.hp, R.scaleLog)} / ${IB.U.fmtS(t.maxHp, R.scaleLog)}`);
    if (t.armor > 0) g('Armor', `${t.armor} plate${t.armor > 1 ? 's' : ''} (−60% direct, −40% other)`);
    if (t.shieldedBy && t.shieldedBy.alive) g('Shield coil', 'takes only 15% damage');
    if (st.heat > 0) g('Heat', Math.floor(st.heat) + ' / 100'); if (st.burn > 0) g('Burning', 'damage every second');
    if (st.chill > 0) g('Chill', Math.floor(st.chill) + ' / 100'); if (st.frozen > 0) g('Frozen', 'next hit shatters');
    if (st.poison > 0) g('Poison', 'stacks: ' + st.poison.toFixed(2)); if (st.corro > 0) g('Corrosion', st.corro + ' stacks');
    if (st.fract > 0) g('Cracks', st.fract + ' (more damage taken)'); if (st.mark > 0) g('Mark', 'more damage taken; jumps on death');
    if (st.charges > 0) g('Charges', st.charges + ' (explode when full)'); if (t.weak) g('Weak point', 'direct hit = huge crit');
    if (t.bounty) g('Bounty', '×' + t.bounty + ' points'); if (t.infected) g('Infected', 'spores on death'); if (t.crystal) g('Crystal', 'splits projectiles');
    if (t.lit) g('Fuse', t.fuse.toFixed(1) + ' s to explosion');
    const vul = t.st ? IB.Status.vulnerability(R, t) : 1; if (vul > 1.001) g('Takes extra damage', '×' + vul.toFixed(2));
    return `<b>${esc(T.name)}</b>${T.text ? `<span>${esc(T.text)}</span>` : ''}<div class="sts">${L.join('')}</div>`;
  }
  function inspectAt(e) {
    const R = G.R, cv = $('cv'); if (!R || !(G.paused || G.mode === 'between' || curOv === 'inspect')) return;
    const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * IB.CFG.W, y = (e.clientY - r.top) / r.height * IB.CFG.H;
    const t = R.bricks.find(b => b.alive && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    const tt = $('tt'); if (!t) { if (!ttEl) tt.hidden = true; return; }
    ttEl = null; tt.innerHTML = brickTT(R, t); tt.hidden = false; tt.classList.remove('wide');
    tt.style.left = Math.min(innerWidth - tt.offsetWidth - 6, e.clientX + 14) + 'px'; tt.style.top = Math.max(6, Math.min(innerHeight - tt.offsetHeight - 6, e.clientY + 14)) + 'px';
  }
  let ttEl = null;
  function showTT(el) { const tt = $('tt'), h = ttHTML(el.dataset.tt); if (!h) return hideTT(); ttEl = el; tt.innerHTML = h; tt.hidden = false; tt.classList.toggle('wide', el.dataset.tt === 'build'); const r = el.getBoundingClientRect(), w = tt.offsetWidth, hh = tt.offsetHeight;
    let x = Math.min(innerWidth - w - 6, Math.max(6, r.left + r.width / 2 - w / 2)), y = r.top - hh - 8; if (y < 6) y = r.bottom + 8; tt.style.left = x + 'px'; tt.style.top = y + 'px'; }
  function hideTT() { $('tt').hidden = true; ttEl = null; }
  setInterval(() => { if (ttEl && !$('tt').hidden && document.body.contains(ttEl) && /^(h:|build)/.test(ttEl.dataset.tt)) { const h = ttHTML(ttEl.dataset.tt); if (h) $('tt').innerHTML = h; } else if (ttEl && !document.body.contains(ttEl)) hideTT(); }, 500);
  /* ---------- shared pieces ---------- */
  /** Stat lines for an upgrade family going from rank r to rank to (r = 0: not owned). Changed values are highlighted. */
  function stats(id, r, to) {
    const b = CD.famStats(id, to); if (!b.length) return '';
    const a = r && r !== to ? CD.famStats(id, r) : null;
    return `<div class="sts">${b.map(([k, v], i) => { const o = a && a[i] ? String(a[i][1]) : null, ch = o != null && o !== String(v);
      return `<div class="st"><span>${gl(k)}</span><b class="${ch ? 'up' : ''}">${ch ? `<s>${esc(o)} → </s>` : ''}${esc(v)}</b></div>`; }).join('')}</div>`;
  }
  /** The build bar never scrolls: icons shrink and wrap into rows until every single one fits. */
  function stripFit(R) {
    const el = $('strip'), W = el.clientWidth - 12, H = el.clientHeight - 4, N = Object.keys(R.upg).length + (R.capsules || []).length + Object.keys(R.evo).length + R.curses.length + Object.keys(R.relics || {}).length;
    $('strip').parentElement.classList.toggle('dense', N > 26);   // a big build: the numbers on the right become small pills to make room
    let sz = 34; const fits = s => Math.floor((W + 5) / (s + 5)) * Math.max(1, Math.floor((H + 3) / (s + 3))) >= N; while (sz > 15 && !fits(sz)) sz--;
    return `<div class="sfit${sz < 24 ? ' tiny' : ''}">${buildStrip(R, sz)}</div>`;
  }
  /** Upgrades that are away for some levels: greyed out, with an hourglass and the levels left. */
  const awayIc = (w, sz) => `<span class="away">${famIc(w.fam, sz)}<em>${w.left} lv</em></span>`;
  const awayIcs = (R, sz) => IB.Rooms.away(R).map(w => `<span data-tt="away:${w.fam}">${awayIc(w, sz)}</span>`).join('');
  function buildStrip(R, sz = 30) {
    const own = Object.entries(R.upg).sort((a, b) => b[1] - a[1]);
    return own.map(([id, r]) => `<span data-tt="u:${id}">${famIc(id, sz, r)}</span>`).join('') + awayIcs(R, sz)
      + Object.keys(R.evo).map(e => `<span data-tt="e:${e}">${evoIc(e, sz)}</span>`).join('')
      + R.curses.map(c => `<span data-tt="c:${c}">${curseIc(sz)}</span>`).join('')
      + Object.entries(R.relics || {}).map(([id, c]) => `<span data-tt="r:${id}">${disc('p_r_' + id, 'var(--warn)', sz, c > 1 ? rk(c) : '', 'relic sq')}</span>`).join('');
  }
  /* ---------------- overlay screens ---------------- */
  /** Re-draw part of the screen without losing anyone's place: remembers the scroll of `root` and everything inside it, and the focused button. */
  function keepPlace(root, draw, skip = []) {
    const key = el => el === root ? '' : (el.id ? '#' + el.id : el.className && el.classList[0] ? '.' + el.classList[0] : el.tagName);
    const saved = [], seen = {}; for (const el of [root, ...root.querySelectorAll('*')]) { const k = key(el), n = seen[k] = (seen[k] || 0) + 1; if ((el.scrollTop || el.scrollLeft) && !skip.some(q => el.matches(q))) saved.push([k, n - 1, el.scrollTop, el.scrollLeft]); }
    const f = root.contains(document.activeElement) ? document.activeElement : null, fk = f && f.dataset && f.dataset.act ? [f.dataset.act, f.dataset.id, f.dataset.i] : null;
    draw();
    for (const [k, n, y, x] of saved) { const el = k === '' ? root : root.querySelectorAll(k)[n]; if (el) { el.scrollTop = y; el.scrollLeft = x; for (let i = 0; i < 2 && el !== root && y - el.scrollTop > 1; i++) { const last = Math.max(0, ...[...el.children].map(c => c.getBoundingClientRect().bottom)) - el.getBoundingClientRect().top + el.scrollTop; el.style.paddingBottom = Math.max(parseFloat(getComputedStyle(el).paddingBottom) + y - el.scrollTop, y + el.clientHeight - last) + 'px'; el.scrollTop = y; } } }   // shorter content than before: pad it, so nothing slides under the pointer
    if (fk) { const el = [...root.querySelectorAll('[data-act]')].find(e => e.dataset.act === fk[0] && e.dataset.id === fk[1] && e.dataset.i === fk[2]); if (el) { try { el.focus({ preventScroll: true }); } catch (e) {} return true; } }
    return false;
  }
  /** `same`: this is the screen the player is already looking at, so nothing may jump. */
  function showOverlay(kind, data, same) {
    const ov = $('ov'), p = $('ovPanel'); hideTT();
    if (!kind) { ov.hidden = true; p.innerHTML = ''; curOv = null; return; }
    if (same && kind === curOv && !ov.hidden) { keepPlace(ov, () => { p.innerHTML = SCREENS[kind](data); }); return; }
    if (kind !== curOv) { ovShownAt = performance.now(); cardOpen.clear(); }
    curOv = kind; ov.hidden = false; ov.classList.toggle('inspect', kind === 'inspect'); p.innerHTML = SCREENS[kind](data); ov.scrollTop = 0;
    const rm = $('rmap'); if (rm) rm.scrollLeft = rm.scrollWidth;   // the present is on the right
    const act = navigator.userActivation; if (!act || act.hasBeenActive) { const f = p.querySelector('.primary, .card, button'); if (f) try { f.focus({ preventScroll: true }); } catch (e) {} }
  }
  /* ---------------- run map: left = start of the run, right = now ---------------- */
  const KCOL = { battle: '#8d949c', elite: '#c4553f', siege: '#c4553f', treasure: '#d9b35a', merchant: '#7fb069', event: '#a98bd6', recovery: '#5fb0a0', vault: '#6f9fd6', arena: '#d08a4a', wonder: '#58b3c4', casino: '#d77a9b', boss: '#e0703a' };
  const KC = k => KCOL[k] || KCOL[(IB.Rooms.byId[k] || {}).g] || KCOL.battle, ROOM = k => IB.Rooms.byId[k];
  const KNAME = k => (ROOM(k) || IB.Route.NODES[k] || { name: k === 'siege' ? 'Siege' : 'Level' }).name;
  const KICON = k => (ROOM(k) || IB.Route.NODES[k] || IB.Route.NODES.battle).icon;
  const MARK = { dare: ['✦', '#e39a4a', 'Dare won'], daref: ['✧', 'var(--mute)', 'Dare lost'], skip: ['»', 'var(--accL)', 'Shortcut: levels skipped'], active: ['◆', 'var(--acc)', 'Active'], life: ['♥', 'var(--danger)', 'Lost a life'], relic: ['⬡', '#d9b35a', 'Relic'], curse: ['☠', '#b07ad0', 'Curse'], evo: ['★', 'var(--accL)', 'Evolution'], upg: ['+', 'var(--good)', 'Upgrade picked'] };
  /** What one mark on the map looks like: the real icon wherever there is one. */
  const markIc = (m, sz) => { const [t, id] = m; if (t === 'upg' && U.byId[id]) return famIc(id, sz); if (t === 'evo' && U.evoById[id]) return evoIc(id, sz); if (t === 'relic' && IB.Relics.byId[id]) return pickIc('r_' + id, sz); if (t === 'curse') return curseIc(sz); if (t === 'active' && IB.Abilities.byId[id]) return abIc(id, sz); if (t === 'life') return `<span class="mheart" style="--s:${sz}px">♥</span>`;
    if ((t === 'dare' || t === 'daref') && IB.Dares.byId[id]) return disc(IB.Dares.byId[id].icon, t === 'dare' ? '#e39a4a' : 'var(--mute)', sz); return `<span class="mheart" style="--s:${sz}px;color:${MARK[t][1]}">${MARK[t][0]}</span>`; };
  const markName = m => { const [t, id] = m; return t === 'dare' || t === 'daref' ? IB.Dares.byId[id]?.name : t === 'skip' ? id : t === 'active' ? IB.Abilities.byId[id]?.name : t === 'upg' ? U.byId[id]?.name : t === 'evo' ? U.evoById[id]?.name : t === 'relic' ? IB.Relics.byId[id]?.name : t === 'curse' ? IB.Curses.byId[id]?.name : ''; };
  /** An option that was not taken, stored as [kind or room, event, dare, levels skipped]. */
  const altInfo = a => { const [k, ev, dare, skip] = a, D = dare && IB.Dares.byId[dare], E = ev && IB.Route.EVENTS.find(e => e.id === ev), d = ROOM(k) || IB.Route.NODES[k] || IB.Route.NODES.battle;
    if (D) return { name: 'Dare: ' + D.name, icon: D.icon, col: '#e39a4a', text: D.text, give: [`+${Math.round(IB.Dares.PAY[D.flames] * 100)}% points and a prize`], take: [] };
    if (skip) return { name: 'Shortcut', icon: 'dash', col: 'var(--accL)', text: `Skip ${skip} level${skip > 1 ? 's' : ''} you had beaten before.`, give: [], take: [] };
    return { name: E ? E.name : d.name, icon: d.icon, col: KC(k), text: E ? E.text : d.text, give: d.give || [], take: d.take || [] }; };
  let mapR = null;
  /** The run as a road: above it what you did NOT take, on it each level, below it the points it paid and everything you gained or lost there. */
  function mapHTML(R, withOptions) {
    mapR = R; const P = R.path || [], step = 86, mid = 104, x0 = 46, H = withOptions ? 262 : 236;
    const xs = P.map((_, i) => x0 + i * step), lastX = xs.length ? xs[xs.length - 1] : x0, maxP = Math.max(1, ...P.map(s => s.p || 0));
    const opts = withOptions && R.routes ? R.routes : [], ox = lastX + 136, omid = opts.length ? 128 : mid, oy = opts.map((_, i) => opts.length === 1 ? omid : omid + (i / (opts.length - 1) * 2 - 1) * (opts.length === 2 ? 58 : 92));
    const W = opts.length ? ox + 190 : lastX + 60; let lines = '', nodes = '';
    P.forEach((st, i) => {
      const x = xs[i], px = i ? xs[i - 1] : null, col = KC(st.k), tt = `m:${i}`;
      if (px != null) lines += `<line x1="${px}" y1="${mid}" x2="${x}" y2="${mid}" class="ml"/>`;
      st.alts.slice(0, 3).forEach((a, j) => { const A = altInfo(a), n = Math.min(3, st.alts.length), ax = x + (j - (n - 1) / 2) * 28, ay = 30;
        if (px != null) lines += `<path d="M${px + 20} ${mid - 12} Q ${px + step * .55} ${ay + 14}, ${ax} ${ay}" class="ml alt" fill="none"/>`;
        nodes += `<span class="rn alt" tabindex="0" style="left:${ax}px;top:${ay}px;--c:${A.col}" data-tt="malt:${i}:${j}">${svg(A.icon, 14)}</span>`; });
      if (st.via && !IB.Rooms.isLevel(st.via)) nodes += `<span class="rn stop" style="left:${x - step / 2}px;top:${mid}px;--c:${KC(st.via)}" data-tt="mvia:${i}">${svg(KICON(st.via), 13)}</span>`;
      nodes += `<span class="rn${st.end ? ' end' : ''}${i === P.length - 1 ? ' cur' : ''}" style="left:${x}px;top:${mid}px;--c:${col}" data-tt="${tt}">${svg(KICON(st.k), 19)}<b>${st.lvl}</b></span>`;
      if (st.p) nodes += `<span class="rpts${st.p >= maxP * .5 ? ' top' : ''}" style="left:${x}px;top:${mid + 36}px;--k:${(Math.sqrt(st.p / maxP) * 100).toFixed(0)}%" data-tt="${tt}">${fmt(st.p)}</span>`;
      const seen = {}, L = []; for (const m of st.m) { const k = m.join(':'); if (seen[k]) seen[k].n++; else L.push(seen[k] = { m, n: 1 }); } L.sort((a, b) => (b.m[0] === 'upg') - (a.m[0] === 'upg'));
      const fit = L.length > 6 ? 5 : 6; if (L.length) nodes += `<span class="rgot" style="left:${x}px;top:${mid + 52}px" data-tt="${tt}">${L.slice(0, fit).map(o => `<span>${markIc(o.m, 24)}${o.n > 1 ? `<em>${o.n}</em>` : ''}</span>`).join('')}${L.length > fit ? `<span class="more">+${L.length - fit}</span>` : ''}</span>`;
    });
    opts.forEach((o, i) => { const y = oy[i], col = o.dare ? UX.dareCol(o.dare) : KCOL[o.kind] || KCOL.battle, e = estPoints(R, o);
      lines += `<path d="M${lastX} ${mid} C ${lastX + 60} ${mid}, ${ox - 60} ${y}, ${ox} ${y}" class="ml opt" style="stroke:${col}"/>`;
      nodes += `<button class="rn opt" style="left:${ox}px;top:${y}px;--c:${col}" data-act="route" data-i="${i}" aria-label="${esc(KNAME(o.room || o.kind))}">${svg(o.dare ? IB.Dares.byId[o.dare].icon : o.skip ? 'dash' : o.kind === 'boss' ? 'crown' : KICON(o.room || o.kind), 20)}</button>
        <span class="rlab" style="left:${ox + 34}px;top:${y}px;color:${col}">${'ABCD'[i]} · ${esc(o.dare ? IB.Dares.byId[o.dare].name : o.skip ? `Skip ${o.skip}` : o.kind === 'boss' ? IB.Bosses.DEFS[IB.Bosses.at(R, R.level + 1)].name : KNAME(o.room || o.kind))}${o.dare ? `<small>${'▲'.repeat(IB.Dares.byId[o.dare].flames)} dare</small>` : ''}${o.event ? `<small>${esc(IB.Route.EVENTS.find(e => e.id === o.event).name)}</small>` : e ? `<small>≈ ${fmt(e)} points</small>` : ''}</span>`; });
    if (!P.length && !opts.length) return '';
    return `<div class="rmap" id="rmap"><div class="rtrack" style="width:${W}px;height:${H}px"><svg width="${W}" height="${H}" aria-hidden="true">${lines}</svg>${nodes}</div></div>
      <div class="rleg">${P.length > 1 ? `<span><i class="dot alt"></i>Top row: not taken</span>` : ''}${P.some(st => st.via && !IB.Rooms.isLevel(st.via)) ? '<span><i class="dot stop"></i>Stop before a level</span>' : ''}<span><i class="coin"></i>Points of that level</span><span>Below: what you got there. ${matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Hover'} anything for details.</span></div>`;
  }
  function mapTT(t, id) {
    const R = mapR; if (!R || !R.path) return '';
    if (t === 'malt') { const [i, j] = id.split(':').map(Number), st = R.path[i], a = st && st.alts[j]; if (!a) return ''; const A = altInfo(a);
      return `<b>Not taken: ${esc(A.name)}</b><span>${esc(A.text)}</span>${A.give.map(x => `<span class="gain">${esc(x)}</span>`).join('')}${A.take.map(x => `<span class="cost">${esc(x)}</span>`).join('')}<span class="k">Offered before level ${st.lvl}</span>`; }
    const st = R.path[+id]; if (!st) return '';
    if (t === 'mvia') { const A = altInfo([st.via]); return `<b>Stop: ${esc(A.name)}</b><span>${esc(A.text)}</span>${st.pick ? `<span class="gain">You chose: ${esc(st.pick)}</span>` : ''}<span class="k">Before level ${st.lvl}</span>`; }
    const by = {}; for (const m of st.m) (by[m[0]] ||= []).push(m);
    const rows = Object.entries(by).map(([k, L]) => { const n = {}; for (const m of L) { const x = markName(m) || ''; n[x] = (n[x] || 0) + 1; } const names = Object.entries(n).filter(([x]) => x).map(([x, c]) => esc(x) + (c > 1 ? ` ×${c}` : '')).join(', ');
      return `<span><i style="color:${MARK[k][1]};font-style:normal">${MARK[k][0]}</i> ${esc(MARK[k][2])}${names ? ': <b>' + names + '</b>' : L.length > 1 ? ` ×${L.length}` : ''}</span>`; }).join('');
    const tot = R.path.reduce((a, s) => a + (s.p || 0), 0), d = ROOM(st.k) || IB.Route.NODES[st.k];
    return `<b>Level ${st.lvl} · ${esc(st.boss && IB.Bosses.DEFS[st.boss] ? IB.Bosses.DEFS[st.boss].name : KNAME(st.k))}</b>${d && st.k !== 'battle' ? `<span>${esc(d.text)}</span>` : ''}${st.p ? `<span class="gain">${fmt(st.p)} points${tot > 0 && R.path.length > 2 ? ` (${Math.round(st.p / tot * 100)}% of this run so far)` : ''}</span>` : ''}
      ${rows || (st.clr ? '<span class="k">No upgrade or item from this level</span>' : '')}${st.clr ? `<span class="k">Cleared${st.sec ? ` in ${st.sec}s` : ''}, ${esc(IB.CFG.speed.bands[st.band || 0].name)} speed</span>` : st.end ? '<span class="cost">The run ended here</span>' : ''}`;
  }
  /** Rough points of the level behind a route option, with your current bonuses (null for shortcuts). */
  function estPoints(R, o) {
    if (o.skip) return 0; const n = R.level + 1, L = IB.Levels, base = L.reward(n) * L.brickCount(n) * R.M.points * R.mod.points, r = ROOM(o.room);
    if (o.kind === 'boss') return 0; if (r && r.g === 'treasure') return r.x ? base * 2.75 * r.x * 1.15 : 0;
    return base * 1.2 * (o.kind === 'elite' ? 2.5 : 1) * (o.dare ? 1 + IB.Dares.PAY[IB.Dares.byId[o.dare].flames] : 1) * (o.kind === 'treasure' ? 2.75 : 1);
  }
  /** Phones hide the top and bottom bars behind these screens, so the numbers that matter for a choice are repeated here. */
  function statusRow(R) {
    const nets = Math.min(8, Math.max(0, R.M.netStart + (R.mod.netMax || 0))) + (R.bonusNet || 0) + (R.bunker > 0 ? 2 : 0), ab = Math.min(8, Math.max(0, R.M.shield + (R.mod.shieldMax || 0)));
    const it = (ic, col, v, tt) => `<span data-tt="${tt}">${svg(ic, 16).replace('<svg', `<svg style="color:${col}"`)}<b>${v}</b></span>`;
    return `<div class="srow">${it('reconstruct', 'var(--danger)', R.lives, 'h:lives')}${it('coin', 'var(--warn)', Math.floor(R.scrap), 'h:scrap')}${it('net', 'var(--good)', nets, 'g:netsnext')}${ab ? it('shield', 'var(--accL)', ab, 'g:absorbnext') : ''}${it('battery2', 'var(--good)', Math.floor(R.energy), "h:energy")}${it('treasure', 'var(--warn)', fmt(R.points), 'h:points')}${R.curses.length ? it('skull', TH.CAT.curse, R.curses.length, 'c:' + R.curses[R.curses.length - 1]) : ''}</div>`;
  }
  /** Small things that happened during the last level (not worth a screen of their own). */
  const minorLine = R => (R.minor || []).length ? `<div class="mnews">${R.minor.map(e => `<span>${disc(e.icon, 'var(--good)', 22)}${esc(e.name)}: ${e.items.filter(x => x.t === 'ranks').map(x => `<i data-tt="u:${x.fam}">${famIc(x.fam, 22)} ${esc(U.byId[x.fam].name)} ${x.from} ➜ <b>${x.to}</b></i>`).join(', ')}</span>`).join('')}</div>` : '';
  const SCREENS = {
    menu() {
      const s = G.save, run = s.run, Mx = M.compute(s.ranks), best = s.stats.bestLevel || 0;
      const maxStart = Math.max(1, Math.min(Mx.startLevelMax, Math.floor(best * .6)));
      const starts = []; for (let l = 6; l <= maxStart; l += 5) starts.push(l);
      return `<h1 class="title">Infinite Breaker</h1>
        <p class="lead">Break an endless wall. The longer a level takes, the faster it gets. Points are kept forever — spend them in the Workshop.</p>
        <div class="row"><span class="bank">${fmt(s.points)} points</span><span class="lead" style="margin:0">${best ? `Deepest level ${best} · ${s.stats.runs} runs` : 'No runs yet'}</span></div>
        <div class="menu">
          ${run ? `<button class="primary" data-act="continue">Continue · level ${run.level}</button>` : ''}
          <button class="${run ? '' : 'primary'}" data-act="newRun" data-lvl="1">${run ? 'New run (ends current)' : 'New run'}</button>
          ${starts.map(l => `<button data-act="newRun" data-lvl="${l}">Start at level ${l}</button>`).join('')}
          ${!IB.Features.dares && (s.pressureBest || 0) > 0 ? pressureRow(s) : ''}
          <button data-act="shop">${svg('hammer', 18)} Workshop</button>
          ${UX.menu.map(f => f(s)).join('')}
          <button data-act="challenges">${svg('trophy', 18)} Challenges${IB.Challenges.list.some(c => IB.Challenges.unlocked(s, c)) ? '' : ' (reach level 6)'}</button>
          <div class="row"><button data-act="help">How to play</button><button data-act="codex">Codex</button><button data-act="records">Records</button><button data-act="settings">Settings</button>${IB.Cheats.unlocked(s) ? '<button data-act="cheats">Cheats</button>' : ''}</div>
        </div>
        ${IB.Save.storageOk ? '' : '<p class="warnline">This frame can\'t store data. Use Settings → Export to keep a save code.</p>'}`;
    },
    pause() {
      const R = G.R;
      return `<h2>Paused</h2><p class="lead">Level ${R.level} · ${esc(R.levelInfo?.archName || '')} · speed ×${R.time.mult.toFixed(2)} (timer stopped)</p>
        ${Object.keys(R.upg).length ? `<div class="mini" style="margin-bottom:12px">${buildStrip(R)}</div>` : ''}
        <div class="row"><button class="primary" data-act="resume">Resume</button><button data-act="build">Your build</button><button data-act="inspect">${svg('crosshair', 16)} Inspect bricks</button><button data-act="help">How to play</button>${IB.Cheats.unlocked(G.save) ? '<button data-act="cheats">Cheats</button>' : ''}<button data-act="settings">Settings</button><button class="danger" data-act="abandon">End run</button></div>`;
    },
    build() { return buildScreen(G.R); },
    inspect() { return `<div class="row sb"><span><b>Inspecting.</b> Hover (or tap) any brick to see its health, armor and every effect on it.</span><button class="primary" data-act="back">Done</button></div>`; },
    starter() { return draftScreen(true); },
    draft() { return draftScreen(false); },
    route() {
      const R = G.R, N = IB.Route.NODES, nx = R.level + 1;
      return `${statusRow(R)}<h2>Next: level ${nx}</h2>${minorLine(R)}
        ${mapHTML(R, true)}
        <div class="cards opts">${R.routes.map((o, i) => { if (o.dare) return UX.dareCard(R, o, i); if (o.skip) return UX.skipCard(R, o, i); const bs = o.kind === 'boss' ? IB.Bosses.DEFS[IB.Bosses.at(R, nx)] : null, d = ROOM(o.room) || N[o.kind], col = KCOL[o.kind] || KCOL.battle, evn = o.event && IB.Route.EVENTS.find(e => e.id === o.event), e = estPoints(R, o);
          const row = (x, g) => `<div class="eff ${g ? 'g' : 'b'}"><div class="effrow plain"><span class="et"><b>${g ? '+' : '−'} ${gl(x)}</b></span></div></div>`;
          return `<div class="opt" style="border-top:4px solid ${col}"><div class="row" style="gap:8px;flex-wrap:nowrap">${disc(d.icon, col, 42)}<div><span class="cat">${'ABCD'[i]} · ${bs ? 'boss' : o.then ? 'stop, then the boss' : (o.kind === 'event' || (o.room && !d.level)) ? 'stop, then a normal level' : 'level'}</span><h3>${esc(bs ? bs.name : d.name)}</h3></div></div>
            <span class="lead" style="margin:0">${esc(bs ? bs.text : d.text)}${evn ? ` <b>${esc(evn.name)}</b>: ${esc(evn.text)}` : ''}</span>
            ${bs ? `<div class="cond"><b>Tip:</b> ${esc(bs.hint)}</div>` : ''}${e ? `<div class="est">${svg('coin', 18)} ≈ <b>${fmt(e)}</b> points</div>` : ''}
            ${d.give.map(x => row(x, true)).join('')}${d.take.map(x => row(x, false)).join('')}
            <button class="primary choose" data-act="route" data-i="${i}">Go</button></div>`; }).join('')}</div>
        ${miniBuild(R)}`;
    },
    stop() {
      const R = G.R, st = R.stop;
      if (st.kind === 'merchant' && st.items) return `${statusRow(R)}<h2>Merchant</h2><p class="lead">You have <b>${Math.floor(R.scrap)} scrap</b>. Buy as many as you like, then continue.</p>
        <div class="cards opts">${st.items.map((it, i) => optCard(R, Object.assign({ label: it.kind === 'sell' ? 'Sell' : it.kind === 'relic' ? 'Relic for sale' : it.kind === 'rank' ? 'More ranks' : it.kind === 'new' ? 'New upgrade' : it.kind === 'life' ? 'Medical kit' : 'Purge' }, it,
          { can: R => it.kind === 'sell' ? !!R.upg[it.id] : R.scrap >= it.cost }), i, 'buyItem', it.kind === 'sell' ? 'Sell' : 'Buy', 'merch' + i)).join('')}</div>
        <div class="row sb">${miniBuild(R)}<button class="primary" data-act="leave">Continue to the level</button></div>`;
      const ev = st.kind === 'event' ? IB.Route.EVENTS.find(e => e.id === st.event) : null;
      const title = ev || ROOM(st.room) || { name: st.kind === 'recovery' ? 'Recovery station' : 'Research vault', text: 'Choose one.' };
      return `${statusRow(R)}<div class="row" style="flex-wrap:nowrap">${disc(ROOM(st.room) ? ROOM(st.room).icon : (IB.Route.NODES[st.kind] || {}).icon || 'dice', KCOL[st.kind] || KCOL.event, 46)}<div><h2 style="margin:0">${esc(title.name)}</h2><p class="lead" style="margin:0">${esc(title.text)}</p></div></div>
        <div class="cards opts">${st.opts.map((o, i) => optCard(R, o, i, 'stop', 'Choose', 'stop' + i)).join('')}</div>
        <div class="row sb">${miniBuild(R)}${st.opts.length ? '' : '<button class="primary" data-act="leave">Continue</button>'}</div>`;
    },
    summary(d) {
      const R = d.R, s = R.stats, top = Object.entries(s.dmgL).sort((a, b) => b[1] - a[1]).slice(0, 8), mx = top[0] ? top[0][1] : 0;
      const ch = R.challenge && IB.Challenges.byId[R.challenge];
      return `<h2>Run over — level ${R.level}</h2><p class="lead">Your points are banked for the Workshop.${ch ? ` Challenge: ${esc(ch.name)}.` : ''}</p>
        ${R.recordBonus ? `<p class="gain">New record! One-off bonus: ${fmt(R.recordBonus)} points</p>` : ''}
        ${UX.summary.map(f => f(R, G.save)).join('')}
        ${R.pressureUnlocked ? `<p class="gain">Pressure tier ${R.pressureUnlocked} unlocked — pick it in the menu for tougher bricks and +${35 * R.pressureUnlocked}% points.</p>` : ''}
        ${R.masteryUps && R.masteryUps.length ? `<p class="gain">Mastery up: ${R.masteryUps.map(k => `${esc(U.byId[k].name)} M${IB.Sim.masteryLevel(G.save.mastery[k])}`).join(', ')} (each level +3% of its damage, forever)</p>` : ''}
        ${ch ? challengeBox(ch, R) : ''}
        <div class="stat"><div><span>Points earned</span><b>${fmt(d.pts)}</b></div><div><span>Bank</span><b>${fmt(G.save.points)}</b></div><div><span>Destroyed</span><b>${fmt(s.kills)}</b></div>
          <div><span>Biggest hit</span><b>${IB.U.fmtL(s.maxHitL)}</b></div><div><span>Best combo</span><b>${R.bestCombo}</b></div><div><span>Top speed</span><b>×${s.maxSpeed.toFixed(2)}</b></div>
          <div><span>Bosses</span><b>${s.bosses}</b></div><div><span>Perfect hits</span><b>${s.perfect}</b></div></div>
        ${(R.path || []).length ? `<h3>Your run</h3>${mapHTML(R, false)}` : ''}
        <h3>Damage by source</h3><div class="bars">${top.map(([k, v]) => `<div><span>${esc(srcName(k))}</span><i style="width:${Math.max(2, Math.exp(v - mx) * 100)}%"></i><em>${IB.U.fmtL(v)}</em></div>`).join('')}</div>
        ${Object.keys(R.upg).length ? `<h3 style="margin:8px 0">Build</h3><div class="mini">${buildStrip(R)}</div>` : ''}
        <div class="row end" style="margin-top:12px"><button data-act="menu">Main menu</button><button data-act="summaryShop">Workshop</button><button class="primary" data-act="newRun" data-lvl="1">New run</button></div>`;
    },
  };
  const PRESSURE_TXT = k => [`Bricks ×${(1.3 ** k).toFixed(2)} health`, `+${35 * k}% points`].concat(k >= 2 ? ['Hazards ×1.5'] : [], k >= 4 ? ['Speed rises 15% faster'] : [], k >= 6 ? ['+1 armor plate on every brick'] : [], k >= 8 ? ['−1 starting life'] : []);
  function pressureRow(s) { const k = Math.min(G.pressure || 0, s.pressureBest || 0);
    return `<div class="press"><span>${svg('gauge', 18)} Pressure</span><button class="small" data-act="press" data-i="-1" ${k > 0 ? '' : 'disabled'}>−</button><b>${k}</b><button class="small" data-act="press" data-i="1" ${k < (s.pressureBest || 0) ? '' : 'disabled'}>+</button>
      <small>${k ? PRESSURE_TXT(k).join(' · ') : 'Normal difficulty'} — reach level 15 to unlock the next tier (max ${s.pressureBest}/10)</small></div>`; }
  /* ---------- stop options (events, recovery, vault, merchant, relics) ----------
     Every option is written as give/take effects (IB.Route.FX). Each effect becomes one row:
     icon · short text (+ a short second line) · a timing pill. Tapping a row opens its full details
     (what an upgrade does at the new rank, what a relic/curse does, how it fits your build).
     The option is only chosen with its own button, never by tapping the card. */
  const WHEN = { now: 'Now', next: 'Next level', after: 'After next level', run: 'Rest of run' };
  const WHEN_TT = { now: 'Happens the moment you choose.', next: 'Only the level you play right after this stop.', after: 'Paid out once you clear the next level.', run: 'Stays until the run ends.' };
  function effIcon(e, sz) {
    switch (e.t) {
      case 'ranks': case 'lose': case 'capsule': return famIc(e.fam, sz);
      case 'evo': return evoIc(e.id, sz);
      case 'relic': return e.id ? pickIc('r_' + e.id, sz) : disc('relic', 'var(--warn)', sz);
      case 'curse': case 'lift': return curseIc(sz);
      case 'lives': return disc('reconstruct', 'var(--danger)', sz);
      case 'scrap': case 'halfScrap': return disc('coin', 'var(--warn)', sz);
      case 'sellEnergy': case 'refill': return disc('battery2', 'var(--good)', sz);
      case 'elite': case 'siege': return disc('horns', 'var(--danger)', sz);
      case 'drafts': case 'bigpick': case 'extrapick': return disc('cards', 'var(--accL)', sz);
      case 'nopick': return disc('banish', 'var(--danger)', sz);
      case 'dmg': case 'dmgUp': return disc('power', 'var(--acc)', sz);
      case 'pointsBonus': case 'dbl': return disc('treasure', 'var(--warn)', sz);
      case 'nets': case 'netsFor': return disc('net', 'var(--good)', sz);
    }
    return disc('sparkle', 'var(--mute)', sz);
  }
  /* What a whole deal does to your ranks. Everything below judges evolutions with ALL its effects together, never one upgrade at a time. */
  function ranksAfter(R, list) { const u = Object.assign({}, R.upg); for (const e of list) if (e.t === 'lose' || e.t === 'capsule') delete u[e.fam]; for (const e of list) if (e.t === 'ranks') u[e.fam] = (u[e.fam] || 0) + e.n; return u; }
  /** Evolutions that become ready with this deal. */
  function unlocks(R, u) { const need = R.M.evoRank || 3, ok = m => e => e.needs.every(k => (m[k] || 0) >= need); return U.evos.filter(e => !R.evo[e.id] && ok(u)(e) && !ok(R.upg)(e)); }
  const unlockLine = (R, e, u) => `<div class="evgain" data-tt="e:${e.id}">${evoIc(e.id, 34)}<div><b>★ Unlocks ${esc(e.name)}</b><span>${e.needs.map(k => { const a = R.upg[k] || 0, b = u[k] || 0; return `${famIc(k, 20)} ${a === b ? b : `${a} ➜ ${b}`}`; }).join('<i>+</i>')}</span><small>${esc(e.text)}</small></div></div>`;
  function bundle(R, list) { const u = ranksAfter(R, list), L = unlocks(R, u); return L.length ? `<div class="eh y">${L.length > 1 ? 'New evolutions' : 'New evolution'}, offered at your next pick</div>${L.slice(0, 4).map(e => unlockLine(R, e, u)).join('')}${L.length > 4 ? `<small class="dim">and ${L.length - 4} more</small>` : ''}` : ''; }
  /** Second line for upgrade rows: the stats that change, "before → after". */
  function rankSub(R, e) {
    const cur = R.upg[e.fam] || 0, to = cur + e.n, a = cur ? CD.famStats(e.fam, cur) : [], b = CD.famStats(e.fam, to);
    const ch = b.filter(([k, v], i) => !a[i] || a[i][1] !== v).slice(0, 2).map(([k, v], i) => { const old = a.find(x => x[0] === k); return `${k}: ${old ? old[1] + ' → ' : ''}<b>${v}</b>`; });
    return ch.join(' · ');
  }
  /** Always-visible line under an upgrade row: synergies, and evolutions it gets closer to (or breaks, when losing it). `u` = your ranks after the whole deal. */
  function fitLine(R, id, u, lose, goal) {
    const need = R.M.evoRank || 3, to = u[id] || 0, pals = U.byId[id].syn.filter(k => u[k] && k !== id), out = [];
    if (lose) {
      const dead = Object.keys(R.evo).filter(k => U.evoById[k].needs.includes(id));
      if (dead.length) out.push(`<span class="cost">✖ You also lose ${dead.length > 1 ? 'the evolutions' : 'the evolution'} ${dead.map(k => `<b data-tt="e:${k}">${esc(U.evoById[k].name)}</b>`).join(', ')}</span>`);
      if (pals.length) out.push(`Breaks ${pals.length} synerg${pals.length > 1 ? 'ies' : 'y'}: ${pals.slice(0, 4).map(k => esc(U.byId[k].name)).join(', ')}${pals.length > 4 ? '…' : ''}`);
      return out.length ? `<small class="fitl">${out.join('<br>')}</small>` : '';
    }
    if (pals.length) out.push(`<span class="gain">Synergy with ${pals.slice(0, 3).map(k => esc(U.byId[k].name)).join(', ')}${pals.length > 3 ? ` +${pals.length - 3}` : ''}</span>`);
    for (const { a, l } of IB.Links.forUpgrade(R, id)) out.push(`<span class="lk">⚡ ${esc(IB.Abilities.byId[a].name)}: ${esc(l.text)}</span>`);
    const now = unlocks(R, u), ev = U.evos.filter(x => x.needs.includes(id) && !R.evo[x.id] && !now.includes(x)).map(x => { const o = x.needs.find(k => k !== id); return { x, o, have: u[o] || 0 }; }).filter(v => v.have || v.x.id === goal).sort((a, b) => (b.x.id === goal) - (a.x.id === goal) || b.have - a.have);
    for (const { x, o, have } of ev.slice(0, 2)) out.push(`☆ Toward <b data-tt="e:${x.id}">${esc(x.name)}</b>: ${esc(U.byId[id].name)} ${Math.min(to, need)}/${need}, ${esc(U.byId[o].name)} ${Math.min(have, need)}/${need}`);
    return out.length ? `<small class="fitl">${out.join('<br>')}</small>` : '';
  }
  /** Before ➜ after, as big as on an upgrade card. Works for ranks, lives, scrap: anything you can count. */
  const numBar = (from, to, word, bad) => `<span class="rankup mini2${bad ? ' bad' : ''}"><span class="rnum${from ? '' : ' zero'}">${from}</span><i>➜</i><span class="rnum to">${to}</span><span class="rgain">${word}</span></span>`;
  function effBar(R, e) {
    const pl = (n, w) => `${n > 0 ? '+' : '−'}${Math.abs(n)} ${w}${Math.abs(n) === 1 || w === 'scrap' ? '' : 's'}`;
    if (e.t === 'ranks') { const a = R.upg[e.fam] || 0; return numBar(a, a + e.n, pl(e.n, 'rank')); }
    if (e.t === 'lose') return numBar(R.upg[e.fam] || 0, 0, 'lost', true);
    if (e.t === 'capsule') { const a = R.upg[e.fam] || 0; return `<span class="rankup mini2"><span class="rnum">${a}</span><i>➜</i><span class="gone">away<br>${IB.Rooms.AWAY} levels</span><i>➜</i><span class="rnum to">${a * 2 + 2}</span><span class="rgain">+${a + 2} ranks</span></span>`; }
    if (e.t === 'lives') return numBar(R.lives, R.lives + e.n, e.n > 0 ? pl(e.n, 'life').replace('lifes', 'lives') : pl(e.n, 'life').replace('lifes', 'lives'), e.n < 0);
    if (e.t === 'scrap') return numBar(Math.floor(R.scrap), Math.floor(R.scrap + e.n), pl(e.n, 'scrap'), e.n < 0);
    if (e.t === 'halfScrap') return numBar(Math.floor(R.scrap), Math.floor(R.scrap / 2), 'scrap', true);
    return '';
  }
  /** One effect: icon and name, a big before ➜ after bar, how it works, what it does for your build. `u` = your ranks after the whole deal. */
  function effRow(R, e, key, good, u) {
    const d = IB.Route.describe(R, e), open = cardOpen.has(key), up = e.t === 'ranks' || e.t === 'lose' || e.t === 'capsule', bar = effBar(R, e);
    const name = up ? U.byId[e.fam].name : e.t === 'relic' && e.id ? IB.Relics.byId[e.id].name : bar ? { lives: 'Lives', scrap: 'Scrap', halfScrap: 'Half your scrap' }[e.t] : d.text;
    const tag = up ? (e.t === 'ranks' && !R.upg[e.fam] ? '<em class="tg new">New upgrade</em>' : '<em class="tg">Upgrade</em>') : e.t === 'relic' ? `<em class="tg rel">Relic${R.relics[e.id] ? ` · you have ${R.relics[e.id]}` : ''}</em>` : e.t === 'curse' ? '<em class="tg bad">Curse</em>' : '';
    const sub = up ? esc(CD.famShort(e.fam)) : e.t === 'relic' || e.t === 'curse' || d.sub ? esc(d.sub) : '';
    const ch = e.t === 'ranks' ? rankSub(R, e) : '';
    const det = e.t === 'ranks' ? refDetail(R, { fam: e.fam, add: e.n }, u) : e.t === 'lose' ? refDetail(R, { fam: e.fam, lose: true }, u) : e.t === 'relic' && e.id ? refDetail(R, { relic: e.id }) : e.t === 'curse' ? refDetail(R, { curse: e.id }) : e.t === 'lift' ? refDetail(R, { curse: e.id, lift: true }) : e.t === 'evo' ? refDetail(R, { evo: e.id }) : '';
    return `<div class="eff ${good ? 'g' : 'b'}"><button class="effrow big" data-act="cardInfo" data-id="${key}" ${det ? '' : 'disabled'} aria-expanded="${open}">${effIcon(e, 40)}
        <span class="et">${tag}<b>${esc(name)}</b>${sub ? `<small>${sub}</small>` : ''}</span>${bar}
        ${ch ? `<span class="chg">${ch}</span>` : ''}${e.t === 'ranks' ? fitLine(R, e.fam, u, false, e.evo) : e.t === 'lose' || e.t === 'capsule' ? fitLine(R, e.fam, R.upg, true) : ''}
        <span class="efoot"><em class="when w-${d.when}" title="${WHEN_TT[d.when]}">${WHEN[d.when]}</em>${det ? `<span class="chev">${open ? '▴ Less' : 'ⓘ Details'}</span>` : ''}</span></button>
      ${open && det ? `<div class="effdet">${det}</div>` : ''}</div>`;
  }
  const effList = (R, list, good, key, all = list) => { const u = ranksAfter(R, all); return list.map((e, k) => effRow(R, e, `${key}:${good ? 'g' : 't'}${k}`, good, u)).join(''); };
  const prizeList = (R, list, key) => effList(R, list, true, key) + bundle(R, list);
  /** The two upgrades an evolution is made of: icon, rank, what each does. Hover or tap for full details. */
  function evoParents(R, e) {
    const need = R ? R.M.evoRank || 3 : 3;
    return `<div class="parents"><small class="dim">Made from (both keep working, and each extra rank makes the evolution 5% stronger):</small>${e.needs.map(k => { const u = U.byId[k], r = R ? R.upg[k] || 0 : 0;
      return `<div class="par" data-tt="u:${k}">${famIc(k, 30, r)}<div><b>${esc(u.name)}</b> <span class="${r >= need ? 'gain' : 'dim'}">${R ? `your rank ${r}${r < need ? ` of ${need}` : ''}` : `rank ${need}`}</span><br>${gl(CD.famShort(k))}</div></div>`; }).join('')}</div>`;
  }
  /** One option card. act/i = what its button does; btn = the button text. */
  function optCard(R, o, i, act, btn, key, extraBadge = '') {
    const dis = (o.can && !o.can(R)) || o.done, give = o.give || [], take = o.take || [];
    let body = ''; const all = [...take, ...give], first = o.outcomes && (o.outcomes[0].take || []).filter(e => e.t === 'scrap'), common = first && first.length && o.outcomes.every(oc => (oc.take || []).some(e => e.t === 'scrap' && e.n === first[0].n)) ? first : [];
    if (o.outcomes) body = o.outcomes.map((oc, j) => { const all = [...(oc.take || []), ...(oc.give || [])], pay = common.length ? (oc.take || []).filter(e => e.t !== 'scrap') : oc.take || []; return `<div class="odds"><i style="--p:${Math.round(oc.p * 100)}%"></i><b>${Math.round(oc.p * 100)}%</b>${(oc.give || []).length || pay.length ? '' : `<span>${esc(oc.say || 'Nothing')}</span>`}</div>${effList(R, oc.give || [], true, key + 'o' + j, all)}${effList(R, pay, false, key + 'o' + j, all)}${bundle(R, all)}`; }).join('') + (common.length ? `<div class="eh b">You pay</div>${effList(R, common, false, key + 'c')}` : '');
    else {
      if (o.cond) body += `<div class="cond"><b>Only if</b> you ${esc(o.cond)}.</div>`;
      if (give.length) body += `<div class="eh g">You get</div>${effList(R, give, true, key, all)}${bundle(R, all)}`;
      if (take.length) body += `<div class="eh b">You pay</div>${effList(R, take, false, key, all)}`;
      if (!give.length && !take.length) body = '<div class="lead" style="margin:4px 0">Nothing happens.</div>';
    }
    const why = o.done ? 'Done' : dis ? `Need ${-take.filter(e => e.t === 'scrap').reduce((a, e) => a + e.n, 0)} scrap` : btn;
    return `<div class="opt${take.some(e => e.t !== 'scrap') || o.outcomes ? ' risky' : ''}"><h3>${esc(o.label)}${extraBadge}</h3>${body}
      <button class="${dis ? '' : 'primary'} choose" data-act="${act}" data-i="${i}" ${dis ? 'disabled' : ''}>${why}</button></div>`;
  }
  /** refDetail: the full explanation of one upgrade / relic / curse / evolution (used inside rows). */
  function refDetail(R, f, u2) {
    if (f.fam) { const u = U.byId[f.fam], cur = R.upg[f.fam] || 0;
      if (f.lose) return `<div class="xr">${famIc(f.fam, 26)}<div><b>Lose ${esc(u.name)}</b> (all ${cur} ranks, now)<br>${gl(CD.famShort(f.fam))}${stats(f.fam, cur, cur)}<span><b>What you give up (rank ${cur}):</b> ${gl(u.desc(cur || 1))}</span>${fitHTML(f.fam, R)}</div></div>`;
      const to = cur + f.add, ms = Object.entries(u.milestones).filter(([k]) => +k > cur && +k <= to);
      return `<div class="xr">${famIc(f.fam, 26)}<div><b>${esc(u.name)}</b> · ${cur ? `rank ${cur} → ${to}` : `new, rank ${to}`}<br>${gl(CD.famShort(f.fam))}${stats(f.fam, cur || to, to)}<span><b>At rank ${to}:</b> ${gl(u.desc(to))}</span>${ms.map(([k, v]) => `<br><span class="gain">★ Unlocks rank ${k}: ${gl(v)}</span>`).join('')}${fitHTML(f.fam, R, to, u2)}</div></div>`; }
    if (f.evo) { const e = U.evoById[f.evo]; return `<div class="xr">${evoIc(f.evo, 26)}<div><b>${esc(e.name)}</b> (evolution, rest of run)<br>${gl(e.text)}${evoParents(R, e)}</div></div>`; }
    if (f.curse) { const c = IB.Curses.byId[f.curse];
      if (f.lift) return `<div class="xr">${curseIc(26)}<div><b>Removes ${esc(c.name)}</b> (now)<br>${gl(c.text)}</div></div>`;
      return `<div class="xr">${curseIc(26)}<div><b>Curse: ${esc(c.name)}</b><br>${gl(c.text)}<br><span class="gain">While cursed: +${Math.round(c.pts * 100 * (1 + R.M.risk))}% points</span><br><span class="lead" style="margin:0">Lasts the rest of the run unless lifted at a Recovery stop, a Merchant or the Cursed Altar.</span></div></div>`; }
    if (f.relic) { const d = IB.Relics.byId[f.relic], have = R.relics[f.relic] || 0;
      return `<div class="xr">${pickIc('r_' + f.relic, 26)}<div><b>Relic: ${esc(d.name)}</b>${have ? ` (you have ${have})` : ''}<br>${gl(d.text)}<br><span class="lead" style="margin:0">${d.instant ? 'Takes effect once, the moment you get it.' : `Lasts the rest of the run. Copies stack up to ${d.cap}; extra copies beyond that give +3% damage each.`}</span>${resoLine(f.relic, R)}</div></div>`; }
    return '';
  }
  const miniBuild = R => Object.keys(R.upg).length || (R.capsules || []).length ? `<div class="mini">${buildStrip(R, 28)}<button class="small" data-act="build">Full build</button></div>` : '';
  function srcName(k) { return U.byId[k]?.name || U.evoById[k]?.name || IB.Abilities.byId[k]?.name || ({ ball: 'Main ball', secondary: 'Extra balls', keg: 'Powder kegs', support: 'Support collapse', overflow: 'Overflow damage', fieldturret: 'Field turret', net: 'Safety net', relay: 'Relays', glacier: 'Frozen Prism', demolition: 'Demolition Engine', grid: 'Electrical Grid', recursion: 'Recursive Echo', poison: 'Poison', combustion: 'Combustion', catalyst: 'Reaction Catalyst', transmute: 'Elemental Transmutation', pickup: 'Pickups' })[k] || k; }
  /* ---------- build screen ---------- */
  let buildTab = 'upgrades';
  const gl = t => CD.gloss(esc(t));   // escaped text with glossary terms made hoverable
  function synPairs(R) { const ids = Object.keys(R.upg), out = []; for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) if (U.byId[ids[i]].syn.includes(ids[j])) out.push([ids[i], ids[j]]); return out; }
  function buildScreen(R) {
    const own = Object.entries(R.upg).sort((a, b) => b[1] - a[1]), ranks = own.reduce((a, [, r]) => a + r, 0), syn = synPairs(R);
    const need = R.M.evoRank || 3, relN = Object.values(R.relics || {}).reduce((a, b) => a + b, 0);
    const back = G.paused ? `<button data-act="back">Back</button><button class="primary" data-act="resume">Resume</button>` : `<button class="primary" data-act="back">Back</button>`;
    const tabs = [['upgrades', `Upgrades (${own.length})`, 'cards'], ['synergy', `Synergies (${syn.length})`, 'chainb'], ['relics', `Relics & pickups (${relN})`, 'relic'], ['abilities', `Actives (${R.abilities.length})`, 'power'], ['curses', `Curses (${R.curses.length})`, 'skull'], ['perm', 'Workshop bonuses', 'hammer']];
    let body = '';
    if (buildTab === 'upgrades') {
      const gone = IB.Rooms.away(R), goneHTML = gone.length ? `<div class="grp" style="color:var(--warn)">Away for now <i></i></div><div class="grid">${gone.map(w => `<div class="tile awayt"><div class="top">${awayIc(w, 40)}<div><h3>${esc(U.byId[w.fam].name)}</h3><p>${gl(CD.famShort(w.fam))}</p></div></div><div class="rankup mini2"><span class="rnum">${w.from}</span><i>➜</i><span class="gone">${w.left} level${w.left > 1 ? 's' : ''}<br>to go</span><i>➜</i><span class="rnum to">${w.n}</span><span class="rgain">then it is back</span></div></div>`).join('')}</div>` : '';
      const tile = ([id, r]) => { const u = U.byId[id], ms = Object.entries(u.milestones), partners = u.syn.filter(k => R.upg[k]), sb = R.synCount && R.synCount[id];
        return `<details class="tile"><summary>${famIc(id, 38, r)}<div><h3>${esc(u.name)} <span style="color:var(--accL);font-size:14px">rank ${r}</span></h3><p>${gl(CD.famShort(id))}</p>${partners.length ? `<div class="works">Synergy +${sb * 10}% dmg: ${partners.map(k => `<span data-tt="u:${k}">${famIc(k, 20)}</span>`).join('')}</div>` : ''}${IB.Links.forUpgrade(R, id).map(({ a, l }) => `<div class="lk">${abIc(a, 20)}<span><b>${esc(IB.Abilities.byId[a].name)}</b>: ${esc(l.text)}</span></div>`).join('')}</div><span class="more">▾</span></summary>
          ${stats(id, r, r)}<p>${gl(u.desc(r))}</p>${ms.map(([k, v]) => `<span class="ms" style="${+k <= r ? '' : 'opacity:.55'}">${+k <= r ? '★' : '☆'} Rank ${k}: ${gl(v)}</span>`).join('')}</details>`; };
      body = own.length ? Object.keys(CAT).filter(k => own.some(([id]) => U.byId[id].cat === k)).map(k => `<div class="grp" style="color:${TH.CAT[k]}">${esc(CAT[k])} <i></i></div><div class="grid">${own.filter(([id]) => U.byId[id].cat === k).map(tile).join('')}</div>`).join('')
        : '<p class="lead">No upgrades yet — you pick one after each level.</p>'; body = goneHTML + body;
      if (Object.keys(R.evo).length) body += `<div class="grp" style="color:${TH.CAT.evolution}">Evolutions <i></i></div><div class="grid">${Object.keys(R.evo).map(e => `<div class="tile"><div class="top">${evoIc(e, 38)}<div><h3>${esc(U.evoById[e].name)} <span style="color:var(--accL);font-size:14px">power ×${U.evoPower(R, U.evoById[e]).toFixed(2)}</span></h3><p>${gl(U.evoById[e].text)}</p></div></div>${evoParents(R, U.evoById[e])}</div>`).join('')}</div>`;
    }
    if (buildTab === 'synergy') {
      body = `<p class="lead">${gl('Linked upgrades form a synergy: each owned partner gives an upgrade +10% damage (max +50%). Some pairs also react in special ways (listed below). Two linked upgrades at rank ' + need + ' can evolve.')}</p>`;
      body += syn.length ? `<div class="grid">${syn.map(([a, b]) => { const t = CD.synText(a, b), ev = U.evos.find(e => e.needs.includes(a) && e.needs.includes(b));
        return `<div class="tile"><div class="top">${famIc(a, 30, R.upg[a])}<span>+</span>${famIc(b, 30, R.upg[b])}<div><h3>${esc(U.byId[a].name)} & ${esc(U.byId[b].name)}</h3><p>Both: +10% damage each</p></div></div>${t ? `<p style="color:var(--ink)">${gl(t)}</p>` : ''}${ev ? `<p class="ms">${R.evo[ev.id] ? '★ Evolved' : '☆ Evolves'} into ${esc(ev.name)}: ${gl(ev.text)}</p>` : ''}</div>`; }).join('')}</div>` : '<p class="lead">No synergies yet. Draft cards show “Works with” icons for upgrades that pair with yours.</p>';
      const paths = U.evos.filter(e => !R.evo[e.id] && e.needs.some(k => R.upg[k]));
      if (paths.length) body += `<div class="grp">Evolution paths — both upgrades at rank ${need} <i></i></div><div class="grid">${paths.map(e => `<div class="tile"><div class="top">${evoIc(e.id, 34)}<div><h3>${esc(e.name)}</h3><p>${e.needs.map(k => `${esc(U.byId[k].name)} <b style="color:${(R.upg[k] || 0) >= need ? 'var(--good)' : 'var(--mute)'}">${Math.min(R.upg[k] || 0, need)}/${need}</b>`).join(' + ')}</p></div></div><p>${gl(e.text)}</p></div>`).join('')}</div>`;
      const want = {}; for (const [id] of own) for (const k of U.byId[id].syn) if (!R.upg[k]) want[k] = (want[k] || 0) + 1;
      const top = Object.entries(want).sort((a, b) => b[1] - a[1]).slice(0, 10);
      if (top.length) body += `<div class="grp">Good picks for this build <i></i></div><div class="row">${top.map(([k, n]) => `<div class="syn" data-tt="u:${k}">${famIc(k, 26)} ${esc(U.byId[k].name)} <span style="color:var(--mute)">links ${n}</span></div>`).join('')}</div>`;
    }
    if (buildTab === 'relics') {
      const rel = Object.entries(R.relics || {});
      body = `<p class="lead">${gl('Relics last the whole run and stack. Pickups fall from bricks: green round = good (catch), red spiky = hazard (dodge), gold hexagon = relic.')}</p>`;
      body += rel.length ? `<div class="grid">${rel.map(([id, c]) => `<div class="tile"><div class="top">${pickIc('r_' + id, 34)}<div><h3>${esc(IB.Relics.byId[id].name)}${c > 1 ? ` ×${c}` : ''}</h3><p>${gl(IB.Relics.byId[id].text)}</p>${resoLine(id, R)}</div></div></div>`).join('')}</div>` : '<p class="lead">No relics yet. They drop rarely from bricks, always after bosses, and from events and merchants.</p>';
      if (R.temp.length) body += `<div class="grp">Active now <i></i></div><div class="grid">${R.temp.map(e => `<div class="tile"><div class="top">${pickIc(e.id, 30)}<div><h3>${esc(IB.Pickups.byId[e.id].name)} · ${e.t > 1e5 ? 'this level' : e.t.toFixed(0) + 's left'}</h3><p>${gl(IB.Pickups.byId[e.id].text)}</p></div></div></div>`).join('')}</div>`;
      if ((R.pickLog || []).length) body += `<div class="grp">Recently caught <i></i></div><div class="grid">${R.pickLog.map(e => { const p = IB.Pickups.byId[e.id]; return `<div class="tile"><div class="top">${pickIc(e.id, 26)}<div><h3 style="color:${p.good ? 'var(--good)' : 'var(--danger)'}">${esc(p.name)} <span style="color:var(--mute);font-size:13px">level ${e.lvl}</span></h3><p>${gl(p.text)}${p.dur ? ` (${p.dur * (p.good ? 1.5 : 1)}s)` : p.relic ? '' : ' (instant)'}</p></div></div></div>`; }).join('')}</div>`;
      body += `<div class="grp">Every pickup <i></i></div>${pickupList()}`;
    }
    if (buildTab === 'abilities') {
      const Mx = R.M, own2 = Mx.abilities || [], tile = (id, slot) => { const d = IB.Abilities.byId[id]; return `<div class="tile"><div class="top">${abIc(id, 40)}<div><h3>${slot != null ? `<kbd>${'QER'[slot]}</kbd> ` : ''}${esc(d.name)}</h3><p>${gl(d.text)}</p></div></div>${activeStats(R, id)}${partnersHTML(R, d)}`; };
      body = `<p class="lead">${gl('Actives are big moves you fire yourself. Their hits carry every element you own. You find them after level 1 and after bosses, or unlock them in the Workshop to start with one.')}</p>`;
      body += R.abilities.length ? `<div class="grid">${R.abilities.map((a, i) => tile(a.id, i) + (R.abilities.length > 1 || own2.length > 1 ? `<button class="small" data-act="runEquip" data-id="${a.id}">Unequip</button>` : '') + '</div>').join('')}</div>` : '<p class="warnline">No active yet. You choose one after your first level.</p>';
      const spare = own2.filter(id => !R.abilities.some(a => a.id === id));
      if (spare.length) body += `<div class="grp">Also yours — ${R.abilities.length}/${Mx.slots} slots used <i></i></div><div class="grid">${spare.map(id => tile(id) + `<button class="small" data-act="runEquip" data-id="${id}" ${R.abilities.length < Mx.slots ? '' : 'disabled'}>${R.abilities.length < Mx.slots ? 'Equip' : 'Slots full: unequip one first'}</button></div>`).join('')}</div>`;
    }
    if (buildTab === 'curses') body = R.curses.length ? `<div class="grid">${R.curses.map(c => `<div class="tile"><div class="top">${curseIc(34)}<div><h3>${esc(IB.Curses.byId[c].name)}</h3><p>${gl(IB.Curses.byId[c].text)}</p></div></div><span class="gain">+${Math.round(IB.Curses.byId[c].pts * 100)}% points</span></div>`).join('')}</div>` : '<p class="lead">No curses. Some events and challenges add them; each one also adds points.</p>';
    if (buildTab === 'perm') { const ms = Object.entries(R.mastery || {}).sort((a, b) => b[1] - a[1]);
      body = `<p class="lead">Permanent bonuses from the Workshop, challenges and keystones.${R.pressure ? ` Pressure tier ${R.pressure}: ${PRESSURE_TXT(R.pressure).join(' · ')}.` : ''}</p><div class="row">${permSummary(R.M)}</div>
        <div class="grp">Mastery <i></i></div><p class="lead">${gl('Every run, each upgrade you own earns mastery XP equal to its rank. Each mastery level gives that upgrade +3% damage forever (max 10).')}</p>
        ${ms.length ? `<div class="row">${ms.map(([k, l]) => `<div class="syn" data-tt="u:${k}">${famIc(k, 24)} ${esc(U.byId[k].name)} <b style="color:var(--warn)">M${l}</b></div>`).join('')}</div>` : '<p class="lead">No mastery yet — finish a run.</p>'}`; }
    return `<div class="row sb"><h2>Your build</h2><div class="row">${back}</div></div>
      <p class="lead" style="margin-bottom:8px">${own.length} upgrades · ${ranks} ranks · ${syn.length} synergies · ${Object.keys(R.evo).length} evolutions · ${relN} relics${R.challenge ? ' · challenge: ' + esc(IB.Challenges.byId[R.challenge].name) : ''}</p>
      <div class="btabs">${tabs.map(([k, n, ic]) => `<button class="${k === buildTab ? 'on' : ''}" data-act="btab" data-id="${k}">${svg(ic, 16)} ${n}</button>`).join('')}</div>${body}`;
  }
  function pickupList() {
    const L = IB.Pickups.list.slice().sort((a, b) => (b.good - a.good) || (!!a.relic - !!b.relic));
    return `<div class="plist">${L.map(p => `<div class="pl">${pickIc(p.id, 32)}<div><b style="color:${p.relic ? 'var(--warn)' : p.good ? 'var(--good)' : 'var(--danger)'}">${esc(p.name)}${p.relic ? ' · relic' : ''}</b><span>${gl(p.text)}${p.dur ? ` · ${p.good ? p.dur * 1.5 : p.dur}s` : p.relic ? '' : ' · instant'}</span></div></div>`).join('')}</div>`;
  }
  function permSummary(Mx) {
    const it = [['hammer', 'Damage', '×' + IB.U.fmtL(Mx.dmgLog)], ['crosshair', 'Crit', pct(Mx.critChance) + ' ×' + Mx.critMult.toFixed(2)], ['hull', 'Lives', Mx.lives], ['perfect', 'Perfect', '×' + (1 + Mx.perfectBonus).toFixed(2)],
      ['coin', 'Points', '×' + Mx.points.toFixed(2)], ['bolt', 'Energy gain', '×' + Mx.energyGain.toFixed(2)], ['clover', 'Pickup luck', '+' + Math.round(Mx.luck * 100) + '%']];
    return it.map(([k, n, v]) => `<div class="syn">${disc(k, TH.CAT.workshop, 24)} ${n} <b>${esc(v)}</b></div>`).join('');
  }
  /* ---------- drafts ---------- */
  function draftScreen(starter) {
    const R = G.R, cards = R.cards || [], c = R.lastClear;
    const top = starter ? '' : statusRow(R) + minorLine(R), pickAct = !starter && cards.length && cards.every(x => x.kind === 'active');
    const head = starter ? `<h2>Choose a starting upgrade</h2>`
      : pickAct ? `<h2>Choose your active</h2><p class="lead">A big move you fire with <kbd>Q</kbd> (or tap). Build around it: partner upgrades make it stronger.</p>`
      : `<div class="row sb"><h2>${R.levelInfo && R.levelInfo.kind === 'boss' ? 'Boss down! ' : ''}Choose an upgrade${R.draftsLeft > 1 ? ` (${R.draftsLeft} picks)` : ''}</h2>${c ? `<span class="lead" style="margin:0">Level ${R.level} in ${c.time.toFixed(0)}s${c.bonus ? ` · fast bonus +${fmt(c.bonus)}` : ''}</span>` : ''}</div>
         ${R.pickBonus ? `<p class="gain">Every card in this pick gives +${R.pickBonus} extra rank${R.pickBonus > 1 ? 's' : ''}.</p>` : ''}
         ${banishMode ? '<p class="warnline">Banish: click a card to remove it from this run.</p>' : ''}`;
    return top + head + `<div class="cards">${cards.map((cd, i) => cardWrap(R, cd, i, starter)).join('')}</div>
      <div class="row sb">${miniBuild(R) || '<span></span>'}${starter ? '' : `<div class="row">
        <button data-act="reroll" ${R.rerolls > 0 ? '' : 'disabled'}>${svg('dice', 18)} Reroll (${R.rerolls})</button>
        <button data-act="banish" ${R.banishes > 0 ? '' : 'disabled'}>${svg('banish', 18)} ${banishMode ? 'Cancel' : `Banish (${R.banishes})`}</button>
        <button data-act="skip">Skip (+3 scrap)</button></div>`}</div>`;
  }
  /** The first thing to read on an upgrade card: the rank you have, the rank you get, and how many ranks that is. */
  const rankBar = (from, to) => `<div class="rankup"><span class="rnum${from ? '' : ' zero'}">${from}</span><i>➜</i><span class="rnum to">${to}</span><span class="rgain">+${to - from} rank${to - from === 1 ? '' : 's'}</span></div>`;
  function card(R, c, i, starter) {
    const info = U.cardInfo(R, c);
    if (c.kind === 'evo') { const e = U.evoById[c.id];
      return `<div class="card evo" role="button" tabindex="0" data-act="${starter ? 'starter' : 'pick'}" data-i="${i}" style="--c:${TH.CAT.evolution}">
        <div class="top">${evoIc(c.id, 44)}<div><span class="cat">Evolution</span><h3>${esc(e.name)}</h3></div><span class="badge evo">Evolve</span></div>
        <span class="sh">${gl(e.text)}</span>${evoParents(R, e)}</div>`; }
    if (c.kind === 'active') { const d = IB.Abilities.byId[c.id], full = R.abilities.length >= R.M.slots, out = full ? IB.Abilities.byId[R.abilities[R.abilities.length - 1].id] : null;
      return `<div class="card act" role="button" tabindex="0" data-act="pick" data-i="${i}" style="--c:var(--acc)"><div class="top">${abIc(c.id, 48)}<div><span class="cat">Active</span><h3>${esc(d.name)}</h3></div><span class="badge evo">${full ? 'Swap' : 'Active'}</span></div>
        ${UX.preview ? UX.preview('active', c.id) : ''}<span class="sh">${gl(d.text)}</span>${activeStats(R, c.id)}${out ? `<span class="ms">Replaces ${esc(out.name)} (you can swap back in the Build screen)</span>` : ''}${partnersHTML(R, d)}</div>`; }
    const u = U.byId[c.id], col = TH.CAT[u.cat], syn = synList(u.id, R), evo = evoList(u.id, R, info.to), links = IB.Links.forUpgrade(R, u.id), gone = IB.Rooms.away(R).find(w => w.fam === u.id),
      hand = R.M.pickTwo && !R.pickedOne ? Object.fromEntries((R.cards || []).filter(x => x !== c && (x.kind === 'new' || x.kind === 'rank')).map(x => [x.id, U.cardInfo(R, x).to])) : {}, both = evo.filter(x => !x.ready && !x.owned && x.me >= x.need && (hand[x.o] || 0) >= x.need), next = Object.entries(u.milestones).find(([k]) => +k > info.rank);
    return `<div class="card${c.reserved ? ' res' : ''}" role="button" tabindex="0" data-act="${starter ? 'starter' : 'pick'}" data-i="${i}" style="--c:${col}">
      <div class="top">${famIc(u.id, 44)}<div><span class="cat">${esc(CAT[u.cat])}${R.mastery && R.mastery[u.id] ? ` · <span data-tt="g:mastery" style="color:var(--warn)">Mastery ${R.mastery[u.id]}</span>` : ''}</span><h3>${esc(u.name)}</h3></div>${c.kind === 'new' ? '<span class="badge new">New</span>' : ''}</div>
      ${c.reserved ? '<div class="resline">⚑ You reserved this card</div>' : ''}${rankBar(info.rank, info.to)}
      <span class="sh">${gl(CD.famShort(u.id))}</span>
      ${gone ? `<span class="ms awayl">${awayIc(gone, 24)} ${gone.n} more ranks of this come back in ${gone.left} level${gone.left > 1 ? 's' : ''}</span>` : ''}
      ${evo.filter(x => x.ready).slice(0, 2).map(x => `<span class="evline" data-tt="e:${x.e.id}">${evoIc(x.e.id, 24)}<b>★ Unlocks ${esc(x.e.name)}</b></span>`).join('')}${both.slice(0, 2).map(x => `<span class="evline" data-tt="e:${x.e.id}">${evoIc(x.e.id, 24)}<b>★ Together with ${esc(U.byId[x.o].name)}: ${esc(x.e.name)}</b></span>`).join('')}
      ${links.map(({ a, l }) => `<span class="lk">${abIc(a, 22)}<span><b>${esc(IB.Abilities.byId[a].name)}</b>: ${esc(l.text)}</span></span>`).join('')}
      ${c.ledger ? '<span class="ms" data-tt="n:rs_ledger">✦ Stamped by Draft Ledger: +1 extra rank</span>' : ''}
      ${R.reso && R.reso[u.id] ? `<span class="ms reso">◈ +${R.reso[u.id]} ranks from relic resonance</span>` : (() => { const rs = IB.Relics.list.filter(x => R.relics[x.id] && (x.pairs || []).includes(u.id)); return rs.length ? `<span class="ms reso">◈ Your ${esc(rs[0].name)} gives it +${IB.Relics.resoBonus(R.M)} rank</span>` : ''; })()}
      ${u.catchText ? `<span class="ms catch">✋ ${gl(u.catchText.replace('Catching a good pickup ', 'Catch bonus: '))}</span>` : ''}
      ${stats(u.id, info.rank, info.to)}
      ${next ? `<span class="ms">☆ Rank ${next[0]}: ${gl(next[1])}</span>` : ''}
      ${evo.length ? `<div class="works"><b class="wl">Evolves with</b>${evo.map(x => `<span class="ew${x.owned ? ' own' : x.ready ? ' rdy' : x.n ? ' some' : ''}" data-tt="e:${x.e.id}">${famIc(x.o, 24)}${x.owned ? '★' : x.ready ? '✓' : x.n ? `${x.n}/${x.need}` : ''}</span>`).join('')}</div>` : ''}
      ${syn.length ? `<div class="works"><b class="wl">Synergy</b>${syn.map(k => `<span class="ew${R.upg[k] ? ' some' : ''}" data-tt="${R.upg[k] ? `syn:${u.id}+${k}` : `u:${k}`}">${famIc(k, 22)}${R.upg[k] || ''}</span>`).join('')}</div>` : ''}
    </div>`;
  }
  /* ---------- actives ---------- */
  function activeStats(R, id) { const A = IB.Abilities, d = A.byId[id], c = A.ctxOf(R, id); const st = (k, v) => `<div class="st"><span>${k}</span><b>${v}</b></div>`;
    return `<div class="sts">${st('Strength', '×' + c.m.toFixed(2))}${st('Effect', esc(d.stat(c, R.M.mastery[id] || 0)))}${st('Cost', id === 'pact' ? '1 life' : A.costOf(R, id) + ' energy')}${st('Recharge', A.cdOf(R, id).toFixed(1) + 's')}</div>`; }
  /** The four partner upgrades of an active: what each one does together with it. Owned ones are lit. */
  function partnersHTML(R, d) {
    const mr = R ? R.M.mastery[d.id] || 0 : 0, got = d.mastery.filter((_, i) => mr >= IB.Abilities.STEPS[i]), L = d.links.slice().sort((a, b) => !!(R && R.upg[b.up]) - !!(R && R.upg[a.up]));
    return `<div class="abp"><b class="wl">Works with (+6% strength per rank)</b>${L.map(l => `<div class="lkr${R && R.upg[l.up] ? ' on' : ''}" data-tt="u:${l.up}">${famIc(l.up, 28, (R && R.upg[l.up]) || undefined)}<span><b>${esc(U.byId[l.up].name)}</b><br>${esc(l.text)}</span></div>`).join('')}${mr ? `<small class="twist on">Mastery ${mr}${got.length ? ': ' + esc(got.join(', ')) : ''}</small>` : ''}</div>`; }
  /** A card plus its info bar. "Exact effect" and "Reserve" sit outside the clickable card so they can never pick it by accident. */
  const cardOpen = new Set();
  function cardWrap(R, c, i, starter) {
    const open = cardOpen.has(c.kind + ':' + c.id), info = U.cardInfo(R, c);
    const exact = c.kind === 'active' ? gl(IB.Abilities.byId[c.id].text + ' Hits carry the elements you own. Strength grows with your main ball, Ability Power, mastery, and +6% per rank of each upgrade it works with.') : c.kind === 'evo' ? gl(U.evoById[c.id].text) + U.evoById[c.id].needs.map(k => `<div class="xr">${famIc(k, 26, R.upg[k])}<div><b>${esc(U.byId[k].name)}</b> · rank ${R.upg[k] || 0}${stats(k, R.upg[k] || 1, R.upg[k] || 1)}${gl(U.byId[k].desc(R.upg[k] || 1))}</div></div>`).join('')
      : gl(U.byId[c.id].desc(Math.max(1, info.to))) + Object.entries(U.byId[c.id].milestones).map(([k, v]) => `<br><span class="ms">${+k <= info.to ? '★' : '☆'} Rank ${k}: ${gl(v)}</span>`).join('') + fitHTML(c.id, R, Math.max(1, info.to));
    return `<div class="cardw">${card(R, c, i, starter)}
      <div class="cardbar"><button class="small" data-act="cardInfo" data-id="${c.kind}:${c.id}" aria-expanded="${open}">${open ? '▴ Hide details' : 'ⓘ Exact effect'}</button>
        ${!starter && R.M.reserve && !R.reserved && (c.kind === 'new' || c.kind === 'rank') ? `<button class="small" data-act="reserve" data-i="${i}">${c.reserved ? 'Keep reserved' : 'Reserve for later'}</button>` : ''}</div>
      ${open ? `<div class="cardx">${exact}</div>` : ''}</div>`;
  }
  /* ---------------- full screens ---------------- */
  /** Re-opening the screen you are on keeps every scroll position. `fresh` lists the parts that hold new content and should start at their top. */
  function showFull(kind, fresh) {
    const f = $('full'), same = G.fullOpen === kind && !f.hidden; hideTT();
    const draw = () => { f.hidden = false; f.innerHTML = FULL[kind](); G.fullOpen = kind; };
    if (same) keepPlace(f, draw, Array.isArray(fresh) ? fresh : []); else { draw(); f.scrollTop = 0; }
    if (kind === 'shop') { requestAnimationFrame(drawLinks); G.tip && G.tip('workshop'); }
  }
  function closeFull() { $('full').hidden = true; $('full').innerHTML = ''; G.fullOpen = null; G.afterFull && G.afterFull(); }
  addEventListener('resize', () => { if (G && G.fullOpen === 'shop') drawLinks(); });
  /* ---------- Workshop ---------- */
  function depth(n, seen = 0) { if (!n.req || seen > 8) return 0; let d = 0; for (const k of Object.keys(n.req)) { const p = M.byId[k]; if (p.branch === n.branch) d = Math.max(d, depth(p, seen + 1) + 1); } return d; }
  const kindTag = n => n.max === Infinity ? (n.kind === 'cap' ? '<span class="kindtag cap">Cap, then bonus</span>' : '<span class="kindtag inf">∞ Infinite</span>') : n.kind === 'cap' ? '<span class="kindtag cap">Capped</span>' : `<span class="kindtag unl">${n.max === 1 ? 'Unlock' : 'Max ' + n.max}</span>`;
  function nodeTile(s, n) {
    const r = s.ranks[n.id] || 0, av = M.available(n, s.ranks, s.stats.bestLevel || 0), mx = r >= n.max, c = mx ? 0 : M.cost(n, r), can = av && !mx && s.points >= c, cap = CD.nodeCap(n);
    return `<button class="nd${av ? '' : ' lock'}${can ? ' can' : ''}${mx ? ' max' : ''}${shopSel === n.id ? ' sel' : ''}" data-act="sel" data-id="${n.id}" data-node="${n.id}">
      ${nodeIc(n, 36)}<span class="lv${r ? '' : ' zero'}">${mx && n.max === 1 ? '✓' : r}${n.max === Infinity || n.max === 1 ? '' : `<small>/${n.max}</small>`}</span><span class="nm">${esc(n.name.replace('Starter: ', ''))}</span><span class="vl">${esc(r ? CD.nodeValue(n, r) : CD.NODE[n.id] ? `${CD.nodeShort(n)}: ${CD.nodeValue(n, 1)}` : CD.nodeShort(n))}</span>
      ${cap ? `<span class="cap"><i style="width:${Math.min(100, r / cap * 100)}%"></i></span>` : ''}
      <span class="pr"><span>${n.max === Infinity ? '∞ no limit' : mx ? 'Complete' : n.max === 1 ? 'Unlock' : `Max ${n.max}`}</span>${mx ? '<span>✓ Owned</span>' : av ? `<b>${fmt(c)}</b>` : '<span>Locked</span>'}</span>
      ${av ? '' : `<span class="lk">${svg('banish', 14)}</span>`}</button>`;
  }
  function nodeDetail(s, n, Mx) {
    const r = s.ranks[n.id] || 0, av = M.available(n, s.ranks, s.stats.bestLevel || 0), mx = r >= n.max, c = mx ? 0 : M.cost(n, r), bulk = av && !mx ? M.bulk(s, n.id) : { count: 0, total: 0 };
    const cost10 = (() => { let t = 0; for (let i = 0; i < 10 && r + i < n.max; i++) t += M.cost(n, r + i); return t; })(), cap = CD.nodeCap(n);
    const rows = []; const add = k => { if (k >= 1 && k <= n.max && !rows.includes(k)) rows.push(k); };
    if (n.max <= 6) for (let k = 1; k <= n.max; k++) add(k); else { add(r || 1); add(r + 1); add(r + 5); add(r + 10); if (cap) { add(cap); add(cap + 5); } add(r + 25); }
    rows.sort((a, b) => a - b);
    const sumCost = k => { let t = 0; for (let i = r; i < k; i++) t += M.cost(n, i); return t; };
    const reqs = n.req ? Object.entries(n.req) : [], unl = M.nodes.filter(x => x.req && x.req[n.id]);
    const eq = n.ability && n.kind === 'unlock' && r ? `<button data-act="equip" data-id="${n.ability}">${s.loadout.includes(n.ability) ? 'Unequip' : `Equip (${s.loadout.length}/${Mx.slots} slots)`}</button>` : '';
    const sf = CD.starterFam(n), eff = k => sf ? starterEff(sf, k) : CD.nodeValue(n, k);
    const buy = mx ? '<span class="gain">Fully owned</span>' : av ? `<div class="row buybar"><button class="primary" data-act="buy" data-id="${n.id}" data-n="1" ${s.points >= c ? '' : 'disabled'}>Buy · ${fmt(c)}</button>
        ${n.max - r >= 10 ? `<button data-act="buy" data-id="${n.id}" data-n="10" ${s.points >= cost10 ? '' : 'disabled'}>+10 · ${fmt(cost10)}</button>` : ''}
        ${bulk.count > 1 ? `<button data-act="buy" data-id="${n.id}" data-n="max">Max +${bulk.count}</button>` : ''}${s.points < c ? `<span class="cost">Need ${fmt(c - s.points)} more points</span>` : ''}${eq}</div>` : `<div class="row buybar"><span class="cost">${M.ext.closed(n) ? 'Locked: this branch is closed until your next prestige' : 'Locked — buy the requirements below first'}</span></div>`;
    return `<div class="row">${nodeIc(n, 46)}<div><h3>${esc(n.name.replace('Starter: ', ''))}</h3>${kindTag(n)}</div></div>
      ${buy}${mx ? eq : ''}
      <div class="rule">${esc(CD.nodeRule(n))}${cap ? ` Limit reached at rank ${cap}.` : ''}</div>
      ${sf ? '' : `<div class="sts">${r ? `<div class="st"><span>Now (rank ${r})</span><b>${esc(CD.nodeValue(n, r))}</b></div>` : ''}${mx ? '' : `<div class="st"><span>Next (rank ${r + 1})</span><b class="up">${esc(CD.nodeValue(n, r + 1))}</b></div>`}</div>`}
      ${sf ? starterBox(n, Math.max(1, r), mx ? r : r + 1) : n.ability && n.kind !== 'unlock' ? masterySteps(n.ability, r) : `<div class="rule" style="color:var(--ink)">${gl(n.desc(mx ? r : r + 1))}</div>`}
      ${n.minBest ? `<span class="${(s.stats.bestLevel || 0) >= n.minBest ? 'gain' : 'cost'}">Needs a best run of level ${n.minBest} (yours: ${s.stats.bestLevel || 0})</span>` : ''}
      ${rows.length > 1 ? `<table><tr><th>Rank</th><th>${sf ? `${esc(U.byId[sf].name)} at the start of each run` : 'Effect'}</th><th>Cost from now</th></tr>${rows.map(k => `<tr class="${k === r ? 'cur' : ''}"><td>${k}</td><td>${esc(eff(k))}</td><td>${k <= r ? '✓' : fmt(sumCost(k))}</td></tr>`).join('')}</table>` : ''}
      ${reqs.length ? `<div class="req"><b style="font-size:14px">Requires</b>${reqs.map(([k, v]) => { const ok = (s.ranks[k] || 0) >= v; return `<button data-act="sel" data-id="${k}">${nodeIc(M.byId[k], 24)} ${esc(M.byId[k].name)} rank ${v} <span class="${ok ? 'ok' : 'no'}" style="margin-left:auto">${ok ? '✓' : `${s.ranks[k] || 0}/${v}`}</span></button>`; }).join('')}</div>` : ''}
      ${unl.length ? `<div class="req"><b style="font-size:14px">Unlocks</b>${unl.map(x => `<button data-act="sel" data-id="${x.id}">${nodeIc(x, 24)} ${esc(x.name.replace('Starter: ', ''))} <span style="margin-left:auto;color:var(--mute)">at rank ${x.req[n.id]}</span></button>`).join('')}</div>` : ''}`;
  }
  /** The three bonuses an active gets from mastery: reached, next, later. */
  function masterySteps(id, r) { const A = IB.Abilities, nx = A.STEPS.find(x => r < x); return `<div class="mst">${A.byId[id].mastery.map((t, i) => `<div class="${r >= A.STEPS[i] ? 'on' : A.STEPS[i] === nx ? 'nx' : ''}"><b>${r >= A.STEPS[i] ? '★' : '☆'} Rank ${A.STEPS[i]}</b><span>${esc(t[0].toUpperCase() + t.slice(1))}</span></div>`).join('')}</div>`; }
  /** One compact line of what a run upgrade does at rank k, e.g. "Extra ball: every 7 kills · Max balls: 3". */
  function starterEff(id, k) { const st = CD.famStats(id, k); return st.length ? st.slice(0, 2).map(([a, v]) => `${a}: ${v}`).join(' · ') : 'rank ' + k; }
  /** Relic resonance line: which upgrades this relic boosts (owned ones ticked). */
  function resoLine(id, R) { const d = IB.Relics.byId[id]; if (!d || !d.pairs || !d.pairs.length) return ''; const rb = IB.Relics.resoBonus(R ? R.M : IB.Meta.compute(G.save.ranks));
    return `<span class="reso">◈ Resonance: +${rb} rank${rb > 1 ? 's' : ''} to ${d.pairs.map(f => `<span data-tt="u:${f}">${esc(U.byId[f].name)}${R && R.upg[f] ? ' ✓' : ''}</span>`).join(' and ')} while you own them</span>`; }
  /** Every evolution of an upgrade, the closest to ready first. `rank` = this upgrade's rank after taking the card. */
  function evoList(id, R, rank, after) { const need = R ? R.M.evoRank || 3 : 3, up = after || (R ? R.upg : {}), me = rank != null ? rank : up[id] || 0;
    return U.evos.filter(e => e.needs.includes(id)).map(e => { const o = e.needs.find(k => k !== id), n = up[o] || 0, owned = !!(R && R.evo[e.id]); return { e, o, n, me, need, owned, ok: n >= need, ready: !owned && n >= need && me >= need }; })
      .sort((a, b) => a.owned - b.owned || b.n - a.n || U.byId[a.o].name.localeCompare(U.byId[b.o].name)); }
  /** All synergy partners, the ones you have most ranks of first. */
  const synList = (id, R) => U.byId[id].syn.filter(k => U.byId[k]).sort((a, b) => ((R && R.upg[b]) || 0) - ((R && R.upg[a]) || 0));
  const pips = (n, need) => `<span class="pips${n >= need ? ' pdone' : ''}">${Array.from({ length: need }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}<b>${n}/${need}</b></span>`;
  /** How an upgrade fits a build: synergy partners and the evolutions it belongs to (owned pieces are marked in a run). */
  function fitHTML(id, R, rank, after) {
    const u = U.byId[id]; if (!u) return ''; const own = R ? R.upg : {}, need = R ? R.M.evoRank || 3 : 3;
    const partners = synList(id, R), evos = evoList(id, R, rank, after);
    const p = partners.map(k => `<span class="fitp${own[k] ? ' have' : ''}" data-tt="u:${k}">${famIc(k, 20)}${esc(U.byId[k].name)}${own[k] ? ' ✓' : ''}</span>`).join('');
    const ev = evos.map(({ e, o, n, me, owned, ok, ready }) => { const st = !R ? '' : owned ? '<em class="own">★ You have it</em>' : ready ? '<em class="rdy">✓ Ready</em>' : ok ? `<em class="near">${esc(u.name)} +${need - me}</em>` : n ? `<em class="near">${esc(U.byId[o].name)} +${need - n}</em>` : '';
      return `<div class="evr${owned ? ' own' : ready ? ' rdy' : R && !n ? ' none' : ''}" data-tt="e:${e.id}">${evoIc(e.id, 30)}<div><div class="evh"><b>${esc(e.name)}</b>${st}</div>
        <div class="evn"><span>${famIc(id, 20)}${R ? pips(me, need) : esc(u.name)}</span><i>+</i><span>${famIc(o, 20)}${esc(U.byId[o].name)}${R ? pips(n, need) : ''}</span></div><small>${gl(e.text)}</small></div></div>`; }).join('');
    const active = partners.filter(k => own[k]).length;
    return `<div class="fit"><b>How it fits${R ? ' your build' : ' a build'}</b>
      ${partners.length ? `<div class="lead" style="margin:2px 0">Synergy partners: owning both gives +10% damage each (up to 5 partners)${R ? ` · you own ${active}` : ''}.</div><div class="fitps">${p}</div>` : '<div class="lead" style="margin:0">No synergy partners.</div>'}
      ${evos.length ? `<div class="lead" style="margin:6px 0 2px">Part of ${evos.length} evolution${evos.length > 1 ? 's' : ''} (a free extra power once both upgrades reach rank ${need}):</div><div class="evs">${ev}</div>` : ''}
      ${(() => { const L = IB.Links.allFor(id); return L.length ? `<div class="lead" style="margin:6px 0 2px">Works with ${L.length} active${L.length > 1 ? 's' : ''}:</div>${L.map(({ a, l }) => `<div class="lk${R && R.abilities.some(x => x.id === a) ? '' : ' off'}">${abIc(a, 20)}<span><b>${esc(IB.Abilities.byId[a].name)}</b>: ${esc(l.text)}</span></div>`).join('')}` : ''; })()}
      ${u.catchText ? `<div class="lead" style="margin:6px 0 0"><b>✋ Catch bonus:</b> ${gl(u.catchText)}</div>` : ''}
      ${(() => { const rs = IB.Relics.list.filter(x => (x.pairs || []).includes(id)); return rs.length ? `<div class="lead" style="margin:6px 0 0"><b>◈ Resonating relics:</b> ${rs.map(x => `<span data-tt="r:${x.id}">${esc(x.name)}${R && R.relics[x.id] ? ' ✓' : ''}</span>`).join(', ')} give it +${IB.Relics.resoBonus(R ? R.M : null)} rank each.</div>` : ''; })()}</div>`;
  }
  /** Starter nodes: show the run upgrade they give, the same way a draft card would. */
  function starterBox(n, cur, rk) {
    const id = CD.starterFam(n), u = U.byId[id]; if (!u) return '';
    return `<div class="sbox"><div class="lead" style="margin:0">This Workshop upgrade puts a run upgrade in your build before level 1:</div>
      <div class="row">${famIc(id, 34)}<div><b>${esc(u.name)}</b> <span class="lead" style="margin:0">run upgrade · ${rk > cur ? `rank ${cur} → <b>${rk}</b> at the start` : `rank ${rk} at the start`}</span><br><span>${gl(CD.famShort(id))}</span></div></div>
      ${stats(id, rk > cur && (G.save.ranks[n.id] || 0) ? cur : rk, rk)}<div class="rule" style="color:var(--ink)"><b>At rank ${rk}:</b> ${gl(u.desc(rk))}</div>
      ${Object.keys(u.milestones).length ? `<div class="rule">${Object.entries(u.milestones).map(([k, v]) => `${+k <= rk ? '★' : '☆'} Rank ${k}: ${gl(v)}`).join('<br>')}</div>` : ''}
      ${fitHTML(id, null)}
      <span class="lead" style="margin:0">In runs it can still be ranked higher from drafts, like any other upgrade.</span></div>`;
  }
  function drawLinks() {
    const bd = document.querySelector('.board'); if (!bd) return; const svgEl = bd.querySelector('.links'); if (!svgEl) return;
    const br = bd.getBoundingClientRect(), s = G.save; let out = '';
    for (const el of bd.querySelectorAll('[data-node]')) { const n = M.byId[el.dataset.node]; if (!n.req) continue;
      for (const k of Object.keys(n.req)) { const pe = bd.querySelector(`[data-node="${k}"]`); if (!pe) continue;
        const a = pe.getBoundingClientRect(), b = el.getBoundingClientRect(); const x1 = a.right - br.left, y1 = a.top + a.height / 2 - br.top, x2 = b.left - br.left, y2 = b.top + b.height / 2 - br.top, mx = (x1 + x2) / 2;
        out += `<path class="${(s.ranks[k] || 0) >= n.req[k] ? 'on' : ''}" d="M${x1} ${y1}C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}"/>`; } }
    svgEl.setAttribute('width', bd.scrollWidth); svgEl.setAttribute('height', bd.scrollHeight); svgEl.innerHTML = out;
  }
  /* ---------- How to play ---------- */
  const ART = {
    paddle: `<svg viewBox="0 0 120 120" width="100%"><rect x="16" y="78" width="88" height="14" rx="7" fill="var(--acc)"/><rect x="50" y="80" width="20" height="10" fill="rgba(255,255,255,.55)"/><circle cx="60" cy="44" r="8" fill="var(--ink)"/><path d="M60 56v14" stroke="var(--good)" stroke-width="3" stroke-dasharray="3 3"/><text x="60" y="110" text-anchor="middle" font-size="12" fill="var(--good)" font-weight="700">PERFECT</text></svg>`,
    serve: `<svg viewBox="0 0 120 120" width="100%"><circle cx="60" cy="30" r="8" fill="var(--ink)"/><path d="M60 42v30" stroke="var(--mute)" stroke-width="2.5" stroke-dasharray="4 4"/><rect x="22" y="80" width="76" height="14" rx="7" fill="var(--acc)"/><path d="M28 74l-12-14M92 74l12-14" stroke="var(--mute)" stroke-width="2.5"/><path d="M60 74l0-10" stroke="var(--good)" stroke-width="3"/></svg>`,
    pickups: `<svg viewBox="0 0 120 120" width="100%"><circle cx="36" cy="44" r="18" fill="#cfe0c8" stroke="#3f6e3b" stroke-width="4"/><path d="M30 44h12M36 38v12" stroke="#20351f" stroke-width="3.5" stroke-linecap="round"/>${(() => { let p = ''; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, r = i % 2 ? 12 : 20; p += (i ? 'L' : 'M') + (86 + Math.cos(a) * r).toFixed(1) + ' ' + (44 + Math.sin(a) * r).toFixed(1); } return `<path d="${p}Z" fill="#5a1a14" stroke="#e07060" stroke-width="2"/>`; })()}<path d="M80 44h12" stroke="#ffd8cf" stroke-width="3.5" stroke-linecap="round"/><text x="36" y="86" text-anchor="middle" font-size="12" font-weight="700" fill="var(--good)">CATCH</text><text x="86" y="86" text-anchor="middle" font-size="12" font-weight="700" fill="var(--danger)">DODGE</text><rect x="22" y="98" width="76" height="10" rx="5" fill="var(--acc)"/></svg>`,
    speed: `<svg viewBox="0 0 120 120" width="100%"><path d="M20 80a40 40 0 0 1 80 0" fill="none" stroke="var(--edge2)" stroke-width="10"/><path d="M20 80a40 40 0 0 1 56 -37" fill="none" stroke="var(--warn)" stroke-width="10"/><path d="M60 80l22-30" stroke="var(--ink)" stroke-width="4" stroke-linecap="round"/><circle cx="60" cy="80" r="5" fill="var(--ink)"/><text x="60" y="106" text-anchor="middle" font-size="14" font-weight="700" fill="var(--ink)">×1.60</text></svg>`,
    life: `<svg viewBox="0 0 120 120" width="100%"><circle cx="34" cy="60" r="9" fill="var(--danger)"/><circle cx="60" cy="60" r="9" fill="var(--danger)"/><circle cx="86" cy="60" r="9" fill="var(--edge2)"/><text x="60" y="96" text-anchor="middle" font-size="14" font-weight="700" fill="var(--ink)">→ ×1.00</text></svg>`,
    cards: `<svg viewBox="0 0 120 120" width="100%"><rect x="14" y="26" width="38" height="56" rx="6" fill="var(--panel)" stroke="var(--edge2)" stroke-width="2"/><rect x="41" y="20" width="38" height="56" rx="6" fill="var(--panel)" stroke="var(--acc)" stroke-width="3"/><rect x="68" y="26" width="38" height="56" rx="6" fill="var(--panel)" stroke="var(--edge2)" stroke-width="2"/><circle cx="60" cy="40" r="9" fill="var(--acc)"/><path d="M50 58h20M50 66h14" stroke="var(--mute)" stroke-width="3"/><text x="60" y="104" text-anchor="middle" font-size="12" font-weight="700" fill="var(--accL)">RANK 1 → 2</text></svg>`,
    route: `<svg viewBox="0 0 120 120" width="100%"><circle cx="20" cy="60" r="8" fill="var(--acc)"/><path d="M28 60C50 60 50 30 72 30M28 60h44M28 60C50 60 50 90 72 90" stroke="var(--edge2)" stroke-width="3" fill="none"/><circle cx="84" cy="30" r="10" fill="var(--good)"/><circle cx="84" cy="60" r="10" fill="var(--danger)"/><circle cx="84" cy="90" r="10" fill="var(--warn)"/></svg>`,
    workshop: `<svg viewBox="0 0 120 120" width="100%"><rect x="12" y="46" width="30" height="28" rx="6" fill="var(--panel)" stroke="var(--good)" stroke-width="3"/><rect x="78" y="22" width="30" height="28" rx="6" fill="var(--panel)" stroke="var(--edge2)" stroke-width="2"/><rect x="78" y="70" width="30" height="28" rx="6" fill="var(--panel)" stroke="var(--edge2)" stroke-width="2" stroke-dasharray="4 3"/><path d="M42 60C60 60 60 36 78 36M42 60C60 60 60 84 78 84" stroke="var(--acc)" stroke-width="3" fill="none"/><text x="27" y="65" text-anchor="middle" font-size="14" font-weight="700" fill="var(--good)">∞</text></svg>`,
    iron: `<svg viewBox="0 0 120 120" width="100%"><rect x="20" y="40" width="80" height="34" rx="4" fill="#6c7178"/><rect x="20" y="40" width="80" height="7" fill="#9aa0a6"/><rect x="20" y="51" width="80" height="7" fill="#9aa0a6"/><text x="60" y="70" text-anchor="middle" font-size="14" font-weight="700" fill="#fff">12</text></svg>`,
    coil: `<svg viewBox="0 0 120 120" width="100%"><rect x="44" y="20" width="32" height="22" rx="3" fill="#b0643a"/><rect x="12" y="76" width="34" height="20" rx="3" fill="#6b5a48"/><rect x="74" y="76" width="34" height="20" rx="3" fill="#6b5a48"/><path d="M60 42L29 76M60 42L91 76" stroke="#d08a5a" stroke-width="2.5" stroke-dasharray="3 4"/></svg>`,
    cannon: `<svg viewBox="0 0 120 120" width="100%"><rect x="38" y="16" width="44" height="24" rx="4" fill="#4a4c4f"/><circle cx="60" cy="60" r="7" fill="var(--danger)"/><path d="M60 72v16" stroke="var(--danger)" stroke-width="3" stroke-dasharray="4 4"/><rect x="30" y="96" width="60" height="10" rx="5" fill="var(--acc)"/></svg>`,
    fuse: `<svg viewBox="0 0 120 120" width="100%"><rect x="22" y="30" width="76" height="30" rx="4" fill="#5a2e26"/><path d="M84 45m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0" fill="none" stroke="#ffcf6a" stroke-width="3"/><circle cx="60" cy="45" r="34" fill="none" stroke="var(--danger)" stroke-width="2" stroke-dasharray="4 4"/><path d="M60 64v26" stroke="var(--danger)" stroke-width="3" stroke-dasharray="4 4"/><rect x="30" y="98" width="60" height="10" rx="5" fill="var(--acc)"/></svg>`,
    strongbox: `<svg viewBox="0 0 120 120" width="100%"><rect x="22" y="32" width="76" height="32" rx="4" fill="#7a6444"/><rect x="27" y="37" width="66" height="22" fill="none" stroke="#e8c878" stroke-width="2.5"/><path d="M60 37v22" stroke="#e8c878" stroke-width="2.5"/><circle cx="60" cy="88" r="12" fill="#cfe0c8" stroke="#3f6e3b" stroke-width="3"/></svg>`,
    trophy: `<svg viewBox="0 0 120 120" width="100%"><path d="M36 20h48v26a24 24 0 0 1-48 0z" fill="var(--warn)"/><path d="M36 28H22a14 14 0 0 0 16 18M84 28h14a14 14 0 0 1-16 18" fill="none" stroke="var(--warn)" stroke-width="5"/><rect x="54" y="70" width="12" height="18" fill="var(--warn)"/><rect x="38" y="88" width="44" height="10" rx="3" fill="var(--warn)"/></svg>`,
    abil: `<svg viewBox="0 0 120 120" width="100%"><rect x="18" y="36" width="84" height="48" rx="10" fill="var(--panel)" stroke="var(--acc)" stroke-width="4"/><rect x="28" y="46" width="28" height="28" rx="6" fill="var(--acc)"/><text x="42" y="66" text-anchor="middle" font-size="16" font-weight="700" fill="var(--accInk)">Q</text><path d="M66 52h26M66 66h18" stroke="var(--mute)" stroke-width="4"/><rect x="18" y="88" width="84" height="5" fill="var(--acc)"/></svg>`,
    relic: `<svg viewBox="0 0 120 120" width="100%"><path d="M60 14 98 36v48L60 106 22 84V36z" fill="#3b2f14" stroke="var(--warn)" stroke-width="5"/><path d="M60 40l6 13 14 2-10 10 3 14-13-7-13 7 3-14-10-10 14-2z" fill="var(--warn)"/></svg>`,
    bricklegend: `<svg viewBox="0 0 120 120" width="100%"><rect x="14" y="40" width="92" height="36" rx="5" fill="#6c7178"/><rect x="14" y="40" width="92" height="6" fill="#9aa0a6"/><text x="60" y="66" text-anchor="middle" font-size="16" font-weight="700" fill="#fff">2.4</text><rect x="22" y="70" width="76" height="3" fill="#8fc488"/><circle cx="96" cy="50" r="4" fill="#d0503a"/><circle cx="24" cy="54" r="4" fill="#9fb84e"/></svg>`,
    synergy: `<svg viewBox="0 0 120 120" width="100%"><circle cx="40" cy="60" r="24" fill="color-mix(in srgb,#c9714a 35%,transparent)" stroke="#c9714a" stroke-width="3"/><circle cx="80" cy="60" r="24" fill="color-mix(in srgb,#9b7cc0 35%,transparent)" stroke="#9b7cc0" stroke-width="3"/><path d="M60 50v20M50 60h20" stroke="var(--ink)" stroke-width="3"/></svg>`,
  };
  const HELP = [
    ['serve', 'Controls', ['Mouse: the paddle follows it. Click / <kbd>Space</kbd> launches.', 'Touch: drag anywhere — on the pad under the arena or below the paddle — the paddle follows your drag without your finger covering it. Tap to launch.',
      'Keys <kbd>A</kbd><kbd>D</kbd> / arrows: taps nudge, holding accelerates; hold <kbd>↓</kbd> for precision. A controller works too (left stick).', 'Abilities: <kbd>Q</kbd><kbd>E</kbd><kbd>R</kbd> · Dash: <kbd>Shift</kbd> · Build: <kbd>B</kbd> · Pause: <kbd>Esc</kbd>.']],
    ['paddle', 'Perfect hits', ['The light band in the middle of the paddle is the perfect zone.', 'A perfect rebound makes the next brick hit stronger (×1.5) and gives energy.', 'Edges send the ball sideways.']],
    ['pickups', 'Falling pickups', ['Bricks sometimes drop things. Each shows its name.', 'Green round capsules help — catch them.', 'Red spiky stars are hazards — dodge them.', 'Early levels drop more of them.']],
    ['speed', 'Game speed', ['Every level starts calm at ×1.00.', 'The longer it takes, the faster everything gets.', 'From Accelerated on, a gauge in the top-right corner shows the band and the time to the next one; the side walls glow at Dangerous and above.', 'It resets each level and when you lose a life.']],
    ['life', 'Lives', ['A life is lost only when your last ball falls.', 'Losing all lives ends the run — points stay banked.']],
    ['cards', 'Upgrades', ['After each level, pick one card.', 'Picking the same family again adds a rank.', 'Stars mark milestone ranks with extra effects.', 'Open your build any time: the rail below the arena.']],
    ['synergy', 'Synergies & evolutions', ['“Works with” icons show upgrades that combine with yours.', 'Two linked upgrades at rank 3 can evolve into something new.']],
    ['route', 'Routes', ['Between levels, pick a path.', 'Green lines = what you get, red = what it costs.']],
    ['workshop', 'Workshop', ['Spend banked points on permanent upgrades.', '∞ nodes buy forever · capped nodes turn extra ranks into a bonus · dashed tiles are locked.']],
    ['iron', 'Armor', ['Grey plates absorb hits; each impact strips one.']],
    ['coil', 'Shield coils', ['Linked bricks take only 15% damage until the coil breaks.']],
    ['cannon', 'Cannons', ['They fire shells at your paddle. A hit stuns it; more hits in a row add up, so dodge the second one too.']],
    ['fuse', 'Fuse bombs', ['Once damaged they explode 3 s later — great damage, but two shells come at you.']],
    ['strongbox', 'Strongboxes', ['Tough, but always drop a good pickup and lots of scrap.']],
    ['abil', 'Abilities (Q / E / R)', ['Unlock them in the Workshop → Abilities branch, then equip them there (or in Your build → Abilities).', 'They cost energy and have a cooldown.', 'The button pops and glows the moment you can afford one — no need to watch the energy bar.']],
    ['relic', 'Relics', ['Gold hexagon pickups that last the whole run and stack.', 'Every boss gives one; some events and merchants offer them.', 'Each relic resonates with two upgrades: +1 rank to them while you own both.']],
    ['bricklegend', 'What is on a brick?', ['The number is its health (decimals below 10). Grey plates are armor: −60% direct damage while any remain.', 'Pause → Inspect bricks, then hover any brick to see everything on it.']],
    ['route', 'Dares & shortcuts', ['Every few levels the map offers a dare: a special rule and a prize. Always optional.', 'Finish it without losing a life to win.', 'Clear a level you have beaten before in under 20 seconds and you may skip the next one. You keep its points and its upgrade pick.']],
    ['trophy', 'Prestige', ['Reach the goal level, then reset the Workshop: every point comes back and you earn a star.', 'Stars buy perks: rules that change all your runs.', 'More stars each time, new combinations each time.']],
    ['speed', 'Mastery', [' every upgrade you own at the end of a run earns XP; each mastery level gives it +3% damage forever.']],
    ['trophy', 'Challenges', ['Special runs with fixed rules (from level 6 in the menu).', 'Reach level 8 / 16 / 28 once for a permanent reward each.', 'Records also pay: the first time you reach every 5th level you get a bonus.']],
  ];
  const helpCard = ([art, title, lines]) => `<div class="hcard"><div class="art">${ART[art]}</div><div><h3>${title}</h3><ul>${lines.map(l => `<li>${l}</li>`).join('')}</ul></div></div>`;
  const TIPS = {
    serve: ['serve', 'Aim your serve', ['Move under the ball, then press <kbd>Space</kbd> or click to drop it.', 'Where it lands on the paddle sets the angle.']],
    perfect: ['paddle', 'Perfect hits', ['Catch the ball on the light centre band of the paddle.', 'Perfect = next brick hit ×1.5 and +2 energy.']],
    pickups: ['pickups', 'Something fell!', ['<b style="color:var(--good)">Green capsules</b> help — catch them.', '<b style="color:var(--danger)">Red spiky stars</b> hurt — dodge them.', 'The name floats above each one.']],
    speed: ['speed', 'Speed is rising', ['The longer a level takes, the faster it gets.', 'The gauge in the top-right corner shows the band and when the next one hits.', 'It resets next level, or when you lose a life.']],
    life: ['life', 'Life lost', ['Game speed reset to ×1.00.', 'Lose them all and the run ends — your points stay banked.']],
    draft: ['cards', 'Pick an upgrade', ['Same card again = +1 rank.', 'Icons under a card show what it works with.', 'Your build is always on the rail below the arena.']],
    route: ['route', 'Pick your way', ['Each card is one way to the next level.', 'Dares are optional: a special rule, and a prize if you lose no life.']],
    workshop: ['workshop', 'The Workshop', ['Click a tile to see what it does and what it needs.', '∞ = buy forever · bar = has a limit · dashed = locked.']],
    iron: ['iron', 'Armored bricks', ['Grey plates block damage. Each hit strips one.']],
    coil: ['coil', 'Shield coils', ['Bricks linked to a coil take 15% damage. Break the coil first.']],
    cannon: ['cannon', 'Cannons', ['They shoot at your paddle. Dodge the shells.']],
    ability: ['abil', 'Your ability', ['It sits bottom-left. Press <kbd>Q</kbd> (or tap it) to use it.', 'It costs energy; the button pops and glows the moment you can afford it.']],
    relic: ['relic', 'A relic!', ['Gold hexagons are relics: they last the <b>whole run</b> and stack.', 'See them in Your build → Relics & pickups.']],
    fuse: ['fuse', 'Fuse bombs', ['Damage one and it blows up 3 s later.', 'It hurts nearby bricks — and fires two shells at your paddle.']],
    strongbox: ['strongbox', 'Strongbox', ['Tough brick that always drops a good pickup.']],
  };
  // touch screens get touch wording
  const TOUCH_TIPS = { serve: ['Drag on the touch pad to move under the ball, then tap to drop it.', 'Where it lands on the paddle sets the angle.'],
    ability: ['It sits under the arena. Tap it to use it.', 'It costs energy; the button pops and glows the moment you can afford it.'],
    workshop: ['Tap a tile to see what it does and what it needs.', '∞ = buy forever · bar = has a limit · dashed = locked.'] };
  function tipHTML(id) { let [art, title, lines] = TIPS[id]; if (matchMedia('(pointer: coarse)').matches && TOUCH_TIPS[id]) lines = TOUCH_TIPS[id];
    return `<div class="tipc" role="dialog" aria-label="${esc(title)}"><button class="tipx" data-act="tipOk" aria-label="Close tip">✕</button><div class="art">${ART[art]}</div><div><h3>${title}</h3><ul>${lines.map(l => `<li>${l}</li>`).join('')}</ul>
      <div class="row"><button class="primary" data-act="tipOk">Got it</button><button class="small" data-act="tipOk" data-off="1">Turn off tips</button></div></div></div>`; }
  /* ---------- Codex & others ---------- */
  const FULL = {
    shop() {
      const s = G.save, Mx = M.compute(s.ranks);
      const tabs = M.BRANCHES.map(b => { const ns = M.nodes.filter(n => n.branch === b.id); const owned = ns.reduce((a, n) => a + Math.min(999, s.ranks[n.id] || 0), 0);
        const afford = ns.filter(n => M.available(n, s.ranks, s.stats.bestLevel || 0) && (s.ranks[n.id] || 0) < n.max && s.points >= M.cost(n, s.ranks[n.id] || 0)).length;
        const shut = ns.some(n => M.ext.closed(n)), sale = !shut && ns.length && M.ext.cost(ns[0]) < 1; return `<button class="${b.id === shopBranch ? 'on' : ''}${shut ? ' shut' : ''}" data-act="branch" data-id="${b.id}">${disc(BR_ICON[b.id], TH.CAT.workshop, 28)}<span>${esc(b.name)}</span>${sale ? `<em class="sale">−${Math.round((1 - M.ext.cost(ns[0])) * 100)}%</em>` : shut ? '<em class="sale off">Melted</em>' : ''}${afford ? '<i class="dot" title="Something affordable"></i>' : ''}<small>${owned}</small></button>`; }).join('');
      const br = M.BRANCHES.find(b => b.id === shopBranch);
      const nodes = M.nodes.filter(n => n.branch === shopBranch);
      if (!shopSel || !nodes.some(n => n.id === shopSel)) { const f = nodes.find(n => M.available(n, s.ranks, s.stats.bestLevel || 0) && (s.ranks[n.id] || 0) < n.max && s.points >= M.cost(n, s.ranks[n.id] || 0)) || nodes[0]; shopSel = f && f.id; }
      let board;
      if (shopBranch === 'abilities') {
        const slots = Array.from({ length: Mx.slots }, (_, i) => { const id = s.loadout.filter(x => Mx.abilities.includes(x))[i]; return `<div class="slot${id ? ' on' : ''}"><kbd>${'QER'[i]}</kbd>${id ? `${abIc(id, 26)} ${esc(IB.Abilities.byId[id].name)}` : '<span style="color:var(--mute)">Empty slot</span>'}</div>`; }).join('');
        board = `<div class="slots">${slots}</div><div class="board" style="grid-auto-columns:minmax(200px,1fr)"><svg class="links"></svg>
          <div class="col"><h4>Unlock</h4>${nodes.filter(n => n.kind === 'unlock').map(n => nodeTile(s, n)).join('')}</div>
          <div class="col"><h4>Mastery · ∞</h4>${nodes.filter(n => n.kind !== 'unlock').map(n => nodeTile(s, n)).join('')}</div></div>`;
      } else {
        const tiers = []; for (const n of nodes) { const d = depth(n); (tiers[d] ||= []).push(n); }
        board = `<div class="board"><svg class="links"></svg>${tiers.map((t, i) => `<div class="col"><h4>${i === 0 ? 'Start here' : 'Tier ' + (i + 1)}</h4>${(t || []).map(n => nodeTile(s, n)).join('')}</div>`).join('')}</div>`;
      }
      const sel = M.byId[shopSel];
      return `<header><h2>${svg('hammer', 24)} Workshop</h2><span class="bank">${fmt(s.points)} points</span>${UX.shopHead.map(f => f(s)).join('')}<button data-act="closeFull">Close</button></header>
        <div class="body"><nav class="tabs brgrid${brOpen ? '' : ' closed'}">${tabs}</nav><section>
          <div class="row brhead" style="margin-bottom:10px">${disc(BR_ICON[br.id], TH.CAT.workshop, 40)}<div><h3>${esc(br.name)}</h3><span class="lead" style="margin:0">${esc(br.blurb)}</span></div>
            <button class="small brtoggle" data-act="brToggle">${brOpen ? 'Hide branches ▴' : 'Branches ▾'}</button></div>
          <div class="ws"><div class="wsboard" style="overflow:auto">${board}</div><aside class="det${shopSheet ? ' sheet-open' : ''}"><button class="small detx" data-act="closeSheet" aria-label="Close details">✕ Close</button>${sel ? nodeDetail(s, sel, Mx) : ''}</aside></div></section></div>`;
    },
    cheats() {
      const s = G.save, R = G.R && !G.R.runOver ? G.R : null;
      if (!IB.Cheats.unlocked(s)) return `<header><h2>Locked</h2><button data-act="closeFull">Close</button></header>`;
      const b = (c, label, v) => `<button data-act="cheat" data-c="${c}"${v != null ? ` data-v="${v}"` : ''}>${label}</button>`;
      const opt = (arr) => arr.map(([v, n]) => `<option value="${v}">${esc(n)}</option>`).join('');
      return `<header><h2>Cheat menu</h2><span class="lead" style="margin:0">Using any cheat flags this save in Records.</span><button data-act="closeFull">Close</button></header><div class="body" style="grid-template-columns:1fr"><section class="cheat">
        <h3>Permanent</h3><div class="row">${b('points', '+1K points', 1e3)}${b('points', '+1M points', 1e6)}${b('points', '+1B points', 1e9)}${b('best', 'Best level 50', 50)}${b('allnodes', 'Max all capped nodes, infinite to 25', 25)}${b('resetnodes', 'Reset Workshop')}${b('challenges', 'Complete all challenges')}${b('tips', 'Reset tips')}</div>
        <h3>Current run ${R ? `(level ${R.level})` : '— start a run to use these'}</h3>
        <div class="row"><select id="chUpg">${opt(U.list.map(u => [u.id, u.name]))}</select><input id="chRank" type="number" min="1" max="200" value="3" style="width:80px">${b('upg', 'Give upgrade ranks')}</div>
        <div class="row"><select id="chEvo">${opt(U.evos.map(e => [e.id, e.name]))}</select>${b('evo', 'Give evolution')}</div>
        <div class="row"><select id="chRelic">${opt(IB.Relics.list.map(r => [r.id, r.name]))}</select>${b('relic', 'Give relic')}<select id="chPick">${opt(IB.Pickups.list.filter(p => !p.relic).map(p => [p.id, (p.good ? '+ ' : '− ') + p.name]))}</select>${b('pickup', 'Apply pickup')}</div>
        <div class="row">${b('lives', '+3 lives')}${b('energy', 'Full energy, reset cooldowns')}${b('scrap', '+100 scrap')}${b('god', R && R.god ? 'God mode: ON' : 'God mode: off')}${b('freeze', R && R.cheatFreeze ? 'Freeze speed: ON' : 'Freeze speed: off')}${b('clear', 'Clear this level')}</div>
        <div class="row"><input id="chLevel" type="number" min="1" value="${R ? R.level + 10 : 10}" style="width:100px">${b('jump', 'Jump to level')}${b('boss', 'Go to next boss')}</div>
        <div class="row"><input id="chLives" type="number" min="1" max="9" value="${R ? R.lives : 3}" style="width:80px">${b('setlives', 'Set lives')}${b('infenergy', R && R.cheatEnergy ? 'Infinite energy: ON' : 'Infinite energy: off')}${b('allrelics', 'Every relic')}${b('allupg', 'Every upgrade +1')}</div>
        <div class="row">Set speed band: ${IB.CFG.speed.bands.map((x, i) => b('band', x.name, i)).join('')}</div>
        <h3>Workshop & save</h3>
        <div class="row"><input id="chPts" type="number" min="0" value="${Math.floor(s.points)}" style="width:160px">${b('setpoints', 'Set points')}</div>
        <div class="row"><select id="chNode">${opt(M.nodes.map(n => [n.id, `${M.BRANCHES.find(x => x.id === n.branch)?.name || n.branch}: ${n.name}`]))}</select><input id="chNodeR" type="number" min="0" value="10" style="width:90px">${b('node', 'Set node rank')}</div>
        <div class="row">${b('keystones', 'Unlock all keystones')}${b('abilities', 'Unlock all abilities')}${b('codex', 'Reveal the whole Codex')}${b('pressure', 'Unlock all Pressure tiers')}</div>${UX.cheats.map(f => f(s, R, b, opt)).join('')}
        <h3>Leave cheat mode</h3><p class="lead">Turns the cheat menu off on this device and resets all progress to a fresh, cheat-free save (your settings stay). You can unlock cheats again later with the passphrase.</p>
        <div><button class="danger" data-act="cheatReset">Turn off cheats & reset save</button></div>
        <p class="lead">Open this menu with <kbd>\`</kbd>, the 🛠 button in the top bar, or the Cheats button in the menu / pause screen. On another device, unlock by opening the game with <code>?dev=YOUR-PASSPHRASE</code> at the end of the address.</p></section></div>`;
    },
    challenges() {
      const s = G.save, C = IB.Challenges;
      return `<header><h2>${svg('trophy', 24)} Challenges</h2><span class="lead" style="margin:0">Special rules. Reach each goal once for a permanent reward.</span><button data-act="closeFull">Close</button></header>
        <div class="body" style="grid-template-columns:1fr"><section class="chal">${C.list.map(c => { const un = C.unlocked(s, c), best = (s.challenges || {})[c.id] || 0, tier = C.tierOf(s, c.id);
          return `<div class="tile${un ? '' : ' locked'}"><div class="top">${disc(c.icon, 'var(--warn)', 42)}<div><h3>${esc(c.name)}</h3><p>${un ? `Best: level ${best}` : `Unlocks at level ${c.unlock}`}</p></div></div>
            ${c.rules.map(x => `<span class="cost">${esc(x)}</span>`).join('')}${c.perks.map(x => `<span class="gain">${esc(x)}</span>`).join('')}
            <div class="tiers">${C.TIERS.map((t, i) => `<span class="${i < tier ? 'ok' : ''}">${i < tier ? '✓' : '○'} Level ${t}: ${esc(c.reward.text)}</span>`).join('')}</div>
            <button class="${un ? 'primary' : ''}" data-act="startChallenge" data-id="${c.id}" ${un ? '' : 'disabled'}>${un ? 'Start challenge' : 'Locked'}</button></div>`; }).join('')}</section></div>`;
    },
    help() {
      return `<header><h2>How to play</h2><button data-act="closeFull">Close</button></header><div class="body" style="grid-template-columns:1fr"><section>
        <div class="help">${HELP.map(helpCard).join('')}</div>
        <h3 class="sec">${svg('sparkle', 20)} Every pickup</h3>
        <div class="plist">${IB.Pickups.list.slice().sort((a, b) => b.good - a.good).map(p => `<div class="pl">${pickIc(p.id, 34)}<div><b style="color:${p.good ? 'var(--good)' : 'var(--danger)'}">${esc(p.name)}</b><span>${esc(p.text)}${p.dur ? ` · ${p.dur}s` : ''}</span></div></div>`).join('')}</div></section></div>`;
    },
    codex() {
      const tabs = [['glossary', 'Glossary', 'cards'], ['upgrades', 'Upgrades', 'cards'], ['relics', 'Relics', 'relic'], ['evos', 'Evolutions', 'evo'], ['status', 'Statuses', 'combustion'], ['bricks', 'Bricks & enemies', 'iron'], ['bosses', 'Bosses', 'crown'], ['curses', 'Curses', 'skull'], ['pickups', 'Pickups', 'clover'], ['rules', 'Speed rules', 'gauge']];
      const d = G.save.discovered || {};
      let body = '';
      if (codexTab === 'upgrades') body = Object.keys(CAT).filter(k => k !== 'evolution').map(cat => `<h3 class="sec" style="grid-column:1/-1">${disc(cat === 'build' ? 'ascension' : U.list.find(u => u.cat === cat).id, TH.CAT[cat], 28)} ${CAT[cat]}</h3>` + U.list.filter(u => u.cat === cat).map(u => `<details class="tile${d[u.id] ? '' : ' locked'}"><summary>${famIc(u.id, 36)}<div><h3>${esc(u.name)}</h3><p>${esc(CD.famShort(u.id))}</p></div><span class="more">▾</span></summary>
        ${stats(u.id, 1, 1)}<p>${gl(u.desc(1))}</p>${Object.entries(u.milestones).map(([k, v]) => `<span class="ms">☆ Rank ${k}: ${gl(v)}</span>`).join('')}${u.syn.length ? `<div class="works">Works with ${u.syn.map(k => U.byId[k] ? famIc(k, 24) : '').join('')}</div>` : ''}</details>`).join('')).join('');
      if (codexTab === 'glossary') body = Object.entries(CD.GLOSS).filter(([k], i, a) => a.findIndex(x => x[1][0] === CD.GLOSS[k][0]) === i).sort((a, b) => a[1][0].localeCompare(b[1][0])).map(([k, g]) => `<div class="tile"><h3>${esc(g[0])}</h3><p>${esc(g[1])}</p></div>`).join('');
      if (codexTab === 'relics') body = IB.Relics.list.map(r => `<div class="tile${d['relic:' + r.id] ? '' : ' locked'}"><div class="top">${pickIc('r_' + r.id, 36)}<div><h3>${esc(r.name)}</h3><p>${gl(r.text)}</p>${resoLine(r.id, null)}</div></div></div>`).join('') + `<div class="tile"><h3>Where relics come from</h3><p>Rare drops from any brick, one after every boss, some events and merchants.</p></div>`;
      if (codexTab === 'evos') body = U.evos.map(e => `<div class="tile${d['evo:' + e.id] ? '' : ' locked'}"><div class="top">${evoIc(e.id, 38)}<div><h3>${esc(e.name)}</h3></div></div><p>${gl(e.text)}</p>${evoParents(null, e)}</div>`).join('');
      if (codexTab === 'status') body = [['combustion', 'Heat', 'At 100: burns, then explodes.'], ['frost', 'Chill', 'At 100: frozen. Next hit shatters it.'], ['poison', 'Poison', 'Stacks forever. Jumps on death.'], ['corrosion', 'Corrosion', 'Strips armor, adds vulnerability.'], ['fracture', 'Cracks', '+damage taken; spreads.'],
        ['mark', 'Mark', 'Weakness that jumps on death.'], ['charges', 'Charges', 'Red studs. Explode when full or destroyed.'], ['weakpoint', 'Weak point', 'Reticle: direct hits crit hard.'], ['catalyst', 'Thermal shock', 'Heat + chill: burst, strips armor.'], ['catalyst', 'Toxic flare', 'Poison on a burning brick explodes.'], ['infection', 'Infection', 'Green spots. Bursts into spores on death.'], ['prism', 'Crystal', 'Splits projectiles passing through.']]
        .map(([k, a, b]) => `<div class="tile"><div class="top">${disc(k, TH.CAT.status, 34)}<div><h3>${a}</h3><p>${b}</p></div></div></div>`).join('');
      if (codexTab === 'bricks') body = Object.entries(IB.Bricks.types).filter(([k]) => k !== 'boss').map(([k, t]) => `<div class="tile"><h3>${esc(t.name)}</h3><p>${esc(t.text)}</p><p>Health ×${t.hp} · points ×${t.reward}</p></div>`).join('')
        + Object.values(IB.Enemies.kinds).map(k => `<div class="tile"><h3>${esc(k.name)}</h3><p>${esc(k.text)}</p></div>`).join('')
        + Object.values(IB.Levels.ARCH).map(a => `<div class="tile"><h3>${esc(a.name)}</h3><p>Level layout · from level ${a.min} · speed-up ×${a.escal}</p></div>`).join('');
      if (codexTab === 'bosses') body = IB.Bosses.ORDER.map((k, i) => { const b = IB.Bosses.DEFS[k]; const seen = d['boss:' + k]; const tier = IB.Bosses.TIERS.findIndex(T => T.includes(k)); return `<div class="tile${seen ? '' : ' locked'}"><div class="top">${disc('crown', 'var(--danger)', 34)}<div><h3>${esc(b.name)}</h3><p>Level ${(tier + 1) * 10}, ${(tier + 5) * 10} or ${(tier + 9) * 10}</p></div></div><p>${esc(seen ? b.text : '???')}</p>${seen ? `<p>${esc(b.weak)}</p>` : ''}</div>`; }).join('')
        + `<div class="tile"><h3>Mutations</h3><p>${Object.values(IB.Bosses.MUTS).map(m => `${m.name}: ${m.text}`).join(' ')}</p></div>`;
      if (codexTab === 'curses') body = IB.Curses.list.map(c => `<div class="tile${d['curse:' + c.id] ? '' : ' locked'}"><div class="top">${curseIc(34)}<div><h3>${esc(c.name)}</h3><p>${esc(c.text)}</p></div></div><span class="gain">${Math.round(c.pts * 100)}% points</span></div>`).join('');
      if (codexTab === 'pickups') body = IB.Pickups.list.slice().sort((a, b) => b.good - a.good).map(p => `<div class="tile"><div class="top">${pickIc(p.id, 36)}<div><h3 style="color:${p.good ? 'var(--good)' : 'var(--danger)'}">${esc(p.name)}</h3><p>${esc(p.text)}</p></div></div><p>${p.good ? 'Good — catch it' : 'Hazard — dodge it'} · ${p.dur ? p.dur + 's' : 'instant'}</p></div>`).join('');
      if (codexTab === 'rules') body = [['Starts calm', 'Each level begins at ×1.00 and speeds up the longer it lasts.'], ['Resets', 'New level or lost life → ×1.00. Pauses and menus stop the timer.'],
        ['Bands', 'Normal → Accelerated ×1.25 → Dangerous ×1.6 → Overdrive ×2.2 → Critical ×3.2.'], ['Past ×8', 'The paddle slowly shrinks (to 55%).'],
        ['Fair shots', 'Enemy shots and pickups never fall faster than ×1.7.'], ['Real seconds', 'Ability cooldowns and pickup timers ignore game speed.']]
        .map(([a, b]) => `<div class="tile"><h3>${a}</h3><p>${b}</p></div>`).join('');
      return `<header><h2>Codex</h2><button data-act="closeFull">Close</button></header><div class="body"><nav class="tabs">${tabs.map(([k, n, ic]) => `<button class="${k === codexTab ? 'on' : ''}" data-act="ctab" data-id="${k}">${disc(ic, TH.CAT.workshop, 28)} ${n}</button>`).join('')}</nav><section class="grid">${body}</section></div>`;
    },
    records() {
      const s = G.save.stats, h = (G.save.history || []).slice().reverse();
      return `<header><h2>Records</h2><button data-act="closeFull">Close</button></header><div class="body" style="grid-template-columns:1fr"><section>
        <div class="stat"><div><span>Runs</span><b>${s.runs}</b></div><div><span>Deepest level</span><b>${s.bestLevel}</b></div><div><span>Best run</span><b>${fmt(s.bestPoints)}</b></div><div><span>Total earned</span><b>${fmt(s.totalPoints)}</b></div>
        <div><span>Total spent</span><b>${fmt(s.spent)}</b></div><div><span>Destroyed</span><b>${fmt(s.kills)}</b></div><div><span>Bosses</span><b>${s.bosses}</b></div><div><span>Biggest hit</span><b>${IB.U.fmtL(s.maxHitL ?? -Infinity)}</b></div>
        <div><span>Best combo</span><b>${s.bestCombo || 0}</b></div><div><span>Play time</span><b>${(s.playTime / 3600).toFixed(1)} h</b></div><div><span>Discovered</span><b>${Object.keys(G.save.discovered).length}</b></div></div>
        <h3>Recent runs</h3><div class="list">${h.map(r => `<div><span>Level ${r.level}</span><span>${fmt(r.points)} points</span><span>${r.build} upgrades</span><span>${new Date(r.at).toLocaleDateString()}</span></div>`).join('') || '<p class="lead">No runs yet.</p>'}</div></section></div>`;
    },
    settings() {
      const s = G.save.settings;
      const rng = (k, l, min, max, st) => `<label>${l}<input type="range" min="${min}" max="${max}" step="${st}" value="${s[k]}" data-set="${k}"></label>`;
      const chk = (k, l) => `<label>${l}<input type="checkbox" ${s[k] ? 'checked' : ''} data-set="${k}"></label>`;
      const pals = Object.entries(TH.P).map(([id, p]) => `<button class="${(s.palette || 'nightfall') === id ? 'on' : ''}" data-act="palette" data-id="${id}"><span class="sw">${[p.ui.bg, p.ui.panel2, p.ui.acc, p.ui.good, p.ui.danger].map(c => `<i style="background:${c}"></i>`).join('')}</span><b>${p.name}</b><small>${p.note}</small></button>`).join('');
      return `<header><h2>Settings</h2><button data-act="closeFull">Close</button></header><div class="body" style="grid-template-columns:1fr"><section class="set">
        <h3>Palette</h3><div class="pal">${pals}</div>
        <h3>Help</h3>${chk('tips', 'Show tutorial tips')}<div><button data-act="resetTips">Show all tips again</button></div>
        <h3>Audio</h3>${rng('master', 'Master volume', 0, 1, .05)}${rng('sfx', 'Effects volume', 0, 1, .05)}<div><button data-act="audioTest">Test sound</button></div>
        <h3>Graphics</h3>
        <label>Resolution<span class="row">${[['auto', 'Auto (drops if the game stutters)'], ['high', 'High'], ['balanced', 'Balanced'], ['low', 'Low (fastest)']].map(([v, n]) => `<button class="small ${(s.quality || 'auto') === v ? 'primary' : ''}" data-act="quality" data-id="${v}">${n}</button>`).join('')}</span></label>
        <label>Arena shape for new runs<span class="row">${[['auto', 'Automatic (tall on an upright phone)'], ['wide', 'Always wide'], ['tall', 'Always tall']].map(([v, n]) => `<button class="small ${(s.shape || 'auto') === v ? 'primary' : ''}" data-act="shape" data-id="${v}">${n}</button>`).join('')}</span></label>
        <p class="lead" style="margin:-4px 0 6px">A run keeps its shape until it ends, even if you rotate the device. The tall arena is narrower with more rows, made for phones held upright.</p>
        <h3>Visuals</h3>${rng('fx', 'Effects intensity', .2, 1, .1)}${rng('shake', 'Screen shake', 0, 1, .1)}${chk('reducedMotion', 'Reduced motion')}${chk('numbers', 'Damage numbers')}
        <h3>Controls</h3>${chk('mouseCapture', 'Capture the mouse while playing (Esc releases it)')}
        <label>Touch control<span class="row"><button class="small ${s.touchMode !== 'direct' ? 'primary' : ''}" data-act="touchMode" data-id="pad">Trackpad drag (finger never covers the paddle)</button><button class="small ${s.touchMode === 'direct' ? 'primary' : ''}" data-act="touchMode" data-id="direct">Paddle follows finger</button></span></label>
        ${rng('touchSens', 'Trackpad sensitivity', .6, 3.5, .1)}
        ${rng('padDeadzone', 'Controller stick dead zone', .05, .4, .01)}
        <p class="lead" style="margin:0">Keyboard: <kbd>A</kbd>/<kbd>D</kbd> or arrows — a tap nudges a few pixels, holding speeds up to full speed; hold <kbd>↓</kbd>, <kbd>S</kbd> or <kbd>Ctrl</kbd> for slow, precise movement. Controller: left stick (small tilt = precise), A launch, X/Y/B abilities, LB/RB dash, LT precise, RT steer, Start pause.</p>
        <h3>Save</h3><p class="lead">Progress saves automatically${IB.Save.storageOk ? ' in this browser.' : ', but this frame cannot store data: export a code to keep it.'}</p>
        <div><button data-act="export">Export save code</button></div><textarea id="exp" readonly aria-label="Exported save code" placeholder="Your save code appears here."></textarea>
        <textarea id="imp" aria-label="Save code to import" placeholder="Paste a save code here to import it."></textarea><div><button data-act="import">Import save code</button></div>
        <div><button class="danger" data-act="wipe">Delete all progress</button></div>
        <h3>Developer</h3>${IB.Cheats.unlocked(G.save) ? `<p class="lead">Developer menu unlocked on this device. Open it with <kbd>\`</kbd> or the button.</p><div class="row"><button data-act="cheats">Open cheat menu</button><button class="danger" data-act="cheatReset">Turn off cheats & reset save</button></div>` : `<label>Passphrase<input id="devPass" type="password" autocomplete="off" style="min-height:36px;background:var(--bg);color:var(--ink);border:1px solid var(--edge2);border-radius:8px;padding:0 8px"></label><div><button data-act="devUnlock">Unlock developer menu</button></div>`}
        ${G.save.cheated ? '<p class="warnline">Cheats have been used on this save.</p>' : ''}</section></div>`;
    },
  };
  /* ---------------- HUD ---------------- */
  const cache = {}, abReady = [], abPopAt = [];
  const set = (id, v, prop = 'textContent') => { if (cache[id + prop] === v) return; cache[id + prop] = v; $(id)[prop] = v; };
  function hud(R) {
    if (!R) return;
    set('hLevel', String(R.level)); set('hArch', R.levelInfo ? R.levelInfo.archName : '');
    set('hLives', Array.from({ length: Math.max(R.lives, IB.CFG.lives) }, (_, i) => `<i class="${i < R.lives ? '' : 'off'}"></i>`).join(''), 'innerHTML');
    set('hPoints', fmt(R.points)); set('hCombo', String(R.combo));
    const m = R.time.mult, b = IB.Speed.band(m), bi = IB.Speed.bandIndex(m), bands = IB.CFG.speed.bands;
    set('hSpeed', `×${m.toFixed(2)}`); const tn = IB.Speed.timeToNext(R.time), nb = IB.CFG.speed.bands[bi + 1];
    set('hBand', b.name + (m > IB.CFG.speed.simCap ? ' — paddle shrinking' : R.state === 'serve' ? ' — starts on launch' : nb && Number.isFinite(tn) && R.state === 'play' ? ` · ${nb.name} in ${Math.ceil(tn)}s` : ''));
    const lo = bands[bi].at, hi = bands[bi + 1] ? bands[bi + 1].at : lo * 2, frac = Math.min(1, (m - lo) / (hi - lo));
    const box = $('hSpeedBox'); box.style.setProperty('--sp', b.col); $('hSpeed').style.color = bi >= 2 ? b.col : ''; $('hSpeedBar').style.width = (frac * 100).toFixed(1) + '%';
    box.classList.toggle('pulse', bi >= 4);
    // abilities: buttons are kept between frames so the "ready" pop animation plays once, cleanly
    const abEl = $('abil'), key = R.abilities.map(a => a.id).join(',') + '|' + R.abilities.length;
    if (abEl.dataset.key !== key) { abEl.dataset.key = key; abReady.length = 0;
      abEl.innerHTML = R.abilities.length ? R.abilities.map((a, i) => { const d = IB.Abilities.byId[a.id];
        return `<button class="ab off" data-slot="${i}" type="button" data-tt="a:${a.id}"><span class="ki">${svg('a_' + a.id, 22)}<kbd>${'QER'[i]}</kbd></span><span><span class="n">${esc(d.name)}</span><span class="c"></span></span><i class="cd"></i></button>`; }).join('')
        : `<div class="ab off noab" data-tt="g:ability"><span class="ki">${svg('power', 22)}</span><span><span class="n">No active yet</span><span class="c">Choose after level 1</span></span></div>`; }
    R.abilities.forEach((a, i) => { const btn = abEl.children[i]; if (!btn) return; const d = IB.Abilities.byId[a.id], A = IB.Abilities, cost = A.costOf(R, a.id), ready = A.usable(R, a), armed = d.again && R.act && R.act.sticky;
      if (ready !== !!abReady[i]) { btn.classList.toggle('ready', ready); btn.classList.toggle('off', !ready);
        // pop once; if energy flickers around the cost, don't replay it every time
        if (ready && performance.now() - (abPopAt[i] || -9e9) > 2000) { abPopAt[i] = performance.now(); const two = btn.classList.contains('pop'); btn.classList.toggle('pop', !two); btn.classList.toggle('pop2', two); IB.Bus.emit('abilityReady', {}); } }
      abReady[i] = ready;
      const txt = armed ? 'Press to blow up!' : a.id === 'pact' ? (ready ? 'Ready · costs 1 life' : R.act && R.act.pact ? 'Used this level' : a.cd > 0 ? `${a.cd.toFixed(1)}s` : 'Needs 2 lives') : a.cd > 0 ? `${a.cd.toFixed(1)}s` : ready ? `Ready · ${cost} energy` : `Needs ${cost} energy`, c = btn.querySelector('.c'); if (c.textContent !== txt) c.textContent = txt;
      btn.querySelector('.cd').style.width = (a.cd > 0 ? 100 - a.cd / A.cdOf(R, a.id) * 100 : Math.min(100, R.energy / Math.max(1, cost) * 100)) + '%'; });
    const own = Object.keys(R.upg).length;
    set('strip', own || (R.capsules || []).length || R.curses.length || Object.keys(R.relics || {}).length ? stripFit(R) : '<span class="lab">Your upgrades will appear here</span>', 'innerHTML');
    const cap = R.M.energyCap + (R.mod.energyCap || 0);
    const rs = (l, v, bar, tt) => `<div class="rs${bar != null ? ' en' : ''}" data-tt="h:${tt}"><span>${l}</span><b>${v}</b>${bar != null ? `<div class="bar"><i style="width:${Math.min(100, bar * 100)}%"></i></div>` : ''}</div>`;
    const res = [rs('Energy', `${Math.floor(R.energy)}/${cap}`, R.energy / cap, 'energy'), rs('Scrap', Math.floor(R.scrap), null, 'scrap')];
    if (R.net.max > 0 || R.net.charges > 0) res.push(rs('Nets', `${R.net.charges}/${Math.max(R.net.max, R.net.charges)}`, null, 'nets'));
    if (R.shield.max > 0) res.push(rs('Absorb', `${R.shield.charges}/${R.shield.max}`, null, 'absorb'));
    if (R.upg.battery) res.push(rs('Kinetic', Math.floor(R.kinetic), R.kinetic / 100, 'u:battery'));
    if (R.upg.heatsink) res.push(rs('Heat', Math.floor(R.heat || 0), (R.heat || 0) / 300, 'u:heatsink'));
    if (R.upg.timebank) res.push(rs('Bank (T)', Math.floor(R.bank || 0), null, 'u:timebank'));
    if (R.upg.steering) res.push(rs('Steer (F)', (R.steer || 0).toFixed(1) + 's', null, 'u:steering'));
    if (R.upg.magnet && R.mag) res.push(rs('Magnet', R.mag.charges, null, 'u:magnet'));
    if (R.upg.anchor) res.push(rs('Anchor', R.anchor || 0, null, 'u:anchor'));
    if (R.upg.ascension) res.push(rs('Ascend', R.asc || 0, null, 'u:ascension'));
    set('res', res.join(''), 'innerHTML');
    const chips = R.temp.map(e => { const p = IB.Pickups.byId[e.id]; return `<span class="fxc ${p.good ? 'good' : 'bad'}" data-tt="p:${e.id}">${pickIc(e.id, 22)}${esc(p.name)}${e.n > 1 ? ' ×' + e.n : ''} ${e.t > 1e5 ? 'this level' : e.t.toFixed(0) + 's'}<i style="width:${Math.min(100, e.t / (e.dur || 1) * 100)}%"></i></span>`; });
    if (R.overcharge > 0) chips.push(`<span class="fxc good">${pickIc('overcharge', 22)}Overcharge ×${R.overcharge}</span>`);
    if (R.jinx > 0) chips.push(`<span class="fxc bad">${pickIc('jinx', 22)}Jinx ×${R.jinx}</span>`);
    if (R.upg.emergency) chips.push(`<span class="fxc${R.emg > 0 ? ' good' : ''}" data-tt="u:emergency">${famIc('emergency', 22)}Emergency ×${R.emg || 0}</span>`);
    if (R.trial) chips.push(`<span class="fxc" data-tt="g:trialchip">${disc('timebank', 'var(--warn)', 22)}Time Trial: clear before Dangerous</span>`);
    if (R.hunt) chips.push(`<span class="fxc" data-tt="g:huntchip">${disc('horns', 'var(--warn)', 22)}Hunt: ${R.lifeLostThisLevel ? 'failed' : 'don’t lose a life'}</span>`);
    if (R.challenge) { const ch = IB.Challenges.byId[R.challenge]; chips.unshift(`<span class="fxc" data-tt="ch:${ch.id}">${disc(ch.icon, 'var(--warn)', 22)}${esc(ch.name)}</span>`); }
    for (const f of UX.chips) { const h = f(R); if (h) chips.unshift(h); }
    set('chips', chips.join(''), 'innerHTML');
  }
  let toastT = 0;
  /** Challenge progress: goals reached (✓), rewards earned this run, the next goal. */
  function challengeBox(ch, R) {
    const best = (G.save.challenges || {})[ch.id] || 0, T = IB.Challenges.TIERS, won = new Set(R.tiersWon || []);
    return `<div class="chbox"><div class="row" style="gap:8px">${disc(ch.icon, 'var(--warn)', 34)}<div><b>Challenge: ${esc(ch.name)}</b><br><span class="lead" style="margin:0">Best: level ${best}</span></div></div>
      <div class="chgoals">${T.map((t, i) => `<span class="${best >= t ? 'done' : ''}${won.has(t) ? ' new' : ''}">${best >= t ? '✓' : '○'} Level ${t}${won.has(t) ? ' · NEW' : ''}<small>${esc(ch.reward.text)}${i ? ` (×${i + 1} total)` : ''}</small></span>`).join('')}</div>
      ${won.size ? `<p class="gain" style="margin:4px 0 0">Earned this run: ${[...won].map(() => esc(ch.reward.text)).join(' + ')}, permanently, in every run.</p>` : `<p class="lead" style="margin:4px 0 0">${best >= T[T.length - 1] ? 'All goals complete.' : `Next goal: reach level ${T.find(t => best < t)}.`}</p>`}</div>`;
  }
  function toast(msg) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3200); }
  function banner(title, text, ms = 1400) { $('bnTitle').textContent = title; $('bnText').textContent = text || ''; $('banner').hidden = false; clearTimeout(banner.t); banner.t = setTimeout(() => { $('banner').hidden = true; }, ms); }
  Object.assign(UX, { screens: SCREENS, full: FULL, h: { esc, svg, disc, gl, fmt, pct, effList, prizeList, effIcon, evoIc, pickIc, curseIc, numBar, statusRow, miniBuild, famShort: CD.famShort, famIc, abIc, stats, BR_ICON, $: k => $(k) }, game: () => G });
  return { UX, init, showOverlay, showFull, closeFull, hud, toast, banner, esc, srcName, icon, svg, tipHTML, TIPS, HELP, curOv: () => curOv, setBack: k => { ovBack = k; } };
})();

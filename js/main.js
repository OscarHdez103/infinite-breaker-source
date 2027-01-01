/* Main controller: loop, input, pause, autosave, screen flow. */
(() => {
  const C = IB.CFG, S = IB.Sim, F = IB.Flow, UI = IB.UI, $ = id => document.getElementById(id);
  const stage = $('stage'), cv = $('cv');
  const G = window.IBGame = { save: IB.Save.load(), R: null, paused: false, fullOpen: null, frames: 0, mode: 'menu', overlayBack: null };
  const inp = { dir: 0, mouseX: null, mouseDX: 0, launch: false, hold: false, steer: false, dash: 0, bank: false, ability: [false, false, false] };
  const keys = new Set();
  IB.Render.init(cv); IB.Render.hookBus(IB.Bus); IB.Audio.hook(IB.Bus);
  UI.init(G);

  /* ---------- persistence ---------- */
  G.persist = () => IB.Save.persist(G.save);
  G.saveRun = () => { if (G.R && !G.R.runOver) { G.save.run = IB.Save.snapshot(G.R); G.persist(); } };
  G.replaceSave = (s) => { G.save = s; G.R = null; G.persist(); G.applySettings(); };
  G.applySettings = () => { const s = G.save.settings; IB.Theme.apply(s.palette || 'nightfall'); IB.Audio.set({ master: s.master, sfx: s.sfx }); IB.Render.setSettings({ fx: s.fx, shake: s.shake, reducedMotion: s.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches, numbers: s.numbers }); if (!s.mouseCapture) unlockMouse(); };
  G.applySettings(); IB.Render.setQuality(G.save.settings.quality || 'auto');

  /* ---------- flow ---------- */
  function enterPhase() {
    const R = G.R; if (!R) return;
    if (R.news && R.news.length) { G.mode = 'between'; unlockMouse(); UI.showOverlay('news'); IB.Bus.emit('news', { tone: R.news[0].tone, roll: !!R.news[0].roll }); G.saveRun(); return; }   // first show what just happened, then go on
    if (R.phase === 'level') { UI.showOverlay(null); G.mode = 'play'; levelTips(R); }
    else { G.mode = 'between'; unlockMouse(); UI.showOverlay(R.phase === 'starter' ? 'starter' : R.phase); if (R.phase === 'draft' || R.phase === 'route') G.tip(R.phase); }
    G.saveRun();
  }
  /* ---------- tutorial tips: shown once each, they pause play until dismissed ---------- */
  const tipQ = [];
  G.tipOpen = false;
  G.tip = id => {
    const s = G.save; if (!s.settings.tips || (s.tips || {})[id] || !UI.TIPS[id] || tipQ.includes(id) || G.tipId === id) return;
    if (G.tipOpen) { tipQ.push(id); return; }
    G.tipOpen = true; G.tipId = id; (s.tips ||= {})[id] = true; G.persist();
    keys.clear(); inp.hold = false; unlockMouse();
    const el = $('tip'); el.innerHTML = UI.tipHTML(id); el.hidden = false;
    const b = el.querySelector('.primary'); const act = navigator.userActivation; if (b && (!act || act.hasBeenActive)) try { b.focus({ preventScroll: true }); } catch (e) {}
  };
  G.closeTip = off => {
    const el = $('tip'); el.hidden = true; el.innerHTML = ''; G.tipOpen = false; G.tipId = null; last = performance.now();
    if (off) { G.save.settings.tips = false; tipQ.length = 0; G.persist(); }
    const nx = tipQ.shift(); if (nx) G.tip(nx); else if (G.mode === 'play' && !G.paused) lockMouse();
  };
  /** The one place that knows which screen belongs on top right now. Every "Back", "Resume" and Escape ends up here, so you can never get stuck. */
  G.showCurrent = () => { const R = G.R; if (G.mode === 'menu' || !R) return UI.showOverlay('menu'); if (G.mode === 'summary') return UI.showOverlay('summary', G.lastSummary); if (G.mode === 'between') return UI.showOverlay(R.news && R.news.length ? 'news' : R.phase === 'level' ? null : R.phase); if (G.paused) return UI.showOverlay('pause'); UI.showOverlay(null); lockMouse(); };
  G.openBuild = () => { if (!G.R || G.mode === 'menu' || G.fullOpen) return; if (UI.curOv() === 'build') return G.showCurrent(); if (G.mode === 'play' && !G.paused) pause(); UI.showOverlay('build'); };   // pressing Build again closes it
  G.openHelp = () => { if (G.mode === 'play' && !G.paused) pause(); UI.showFull('help'); };
  G.newRun = (lvl = 1, challenge) => { IB.Audio.ensure(); if (G.R && !G.R.runOver) { F.finish(G.save, G.R); } G.save.run = null; UI.closeFull(); G.R = F.start(G.save, { shape: G.shapeForNewRun(), startLevel: challenge ? 1 : lvl, challenge, pressure: challenge ? 0 : Math.min(G.pressure || 0, G.save.pressureBest || 0) }); G.applyShape(G.R.shape); G.paused = false; enterPhase(); lockMouse(); };
  G.continueRun = () => { IB.Audio.ensure(); const snap = G.save.run; if (!snap) return; try { G.R = IB.Save.restore(G.save, snap); G.applyShape(G.R.shape); } catch (e) { console.error(e); UI.toast('That saved run could not be restored; your permanent progress is safe.'); G.save.run = null; G.persist(); return; } G.paused = false; enterPhase(); if (G.R.phase === 'level') pause(); };
  G.newsDone = () => { if (!G.R) return; G.R.news = []; enterPhase(); if (G.mode === 'play') lockMouse(); };
  G.pickCard = i => { if (F.pickCard(G.R, i)) enterPhase(); };
  G.pickStarter = i => { F.pickStarter(G.R, i); enterPhase(); };
  G.skipDraft = () => { F.skipDraft(G.R); enterPhase(); };
  G.chooseRoute = i => { if (F.chooseRoute(G.R, i)) enterPhase(); };
  G.stopChoose = i => { if (F.stopChoose(G.R, i)) enterPhase(); };
  G.leaveStop = () => { F.leaveStop(G.R); enterPhase(); };
  G.toMenu = () => { UI.closeFull(); G.mode = 'menu'; G.paused = false; UI.showOverlay('menu'); unlockMouse(); };
  G.abandon = () => { const R = G.R; if (!R) return; S.endRun(R); };
  G.afterFull = () => { if (G.mode === 'menu') UI.showOverlay('menu'); else if (G.paused) UI.showOverlay('pause'); else if (G.mode === 'summary') UI.showOverlay('summary', G.lastSummary); };
  G.useAbility = slot => { if (G.mode === 'play' && !G.paused) inp.ability[slot] = true; };
  IB.Bus.on('runOver', ({ R }) => { if (R !== G.R) return; const pts = F.finish(G.save, R); G.persist(); G.mode = 'summary'; G.paused = false; unlockMouse(); G.lastSummary = { R, pts }; setTimeout(() => { if (G.mode === 'summary') UI.showOverlay('summary', G.lastSummary); }, 600); /* unless a new run has already started */ });
  IB.Bus.on('levelClear', ({ R }) => { if (R !== G.R) return; const c = R.lastClear; UI.banner(`Level ${R.level} cleared`, `${c.time.toFixed(0)}s · ${IB.Speed.band(c.mult).name}${c.bonus ? ` · efficiency +${IB.U.fmt(c.bonus)}` : ''}`, 1300); G.clearAt = performance.now(); });
  IB.Bus.on('levelStart', ({ R, info }) => { if (R !== G.R) return; UI.banner(info.kind === 'boss' ? info.archName : `Level ${R.level}`, info.kind === 'boss' ? info.boss.def.hint : `${info.archName}${info.elite ? ' · elite' : ''}${info.treasure ? ' · treasure' : ''}`, info.kind === 'boss' ? 3200 : 1600); });
  IB.Bus.on('eventResult', e => UI.toast(e.text));   // only for things that happen in the middle of a level; everything between levels is on the news screen
  IB.Bus.on('band', e => { if (e.up && e.band >= 1) G.tip('speed'); });   // the band itself is shown by the in-arena speed gauge (corner) — never a banner over the play area
  IB.Bus.on('pickupDrop', e => { if (G.mode === 'play') G.tip(IB.Pickups.byId[e.id].relic ? 'relic' : 'pickups'); });
  IB.Bus.on('relic', e => { if (G.R && G.mode === 'play' && G.R.state === 'play') UI.toast(`Relic: ${IB.Relics.byId[e.id].name} — ${IB.Relics.byId[e.id].text}`); });
  IB.Bus.on('paddle', () => { if (G.mode === 'play' && G.R && G.R.level >= 1) G.tip('perfect'); });
  IB.Bus.on('lifeLost', () => { if (G.mode === 'play') G.tip('life'); });
  function levelTips(R) { G.tip('serve'); const has = k => R.bricks.some(b => b.alive && b.type === k);
    if (R.bricks.some(b => b.alive && b.armor > 0)) G.tip('iron'); if (has('coil')) G.tip('coil'); if (has('cannon')) G.tip('cannon'); if (has('fuse')) G.tip('fuse'); if (R.abilities.length) G.tip('ability'); if (has('strongbox')) G.tip('strongbox'); }
  IB.Bus.on('levelStart', ({ R }) => { if (R === G.R && G.mode === 'play') levelTips(R); });
  IB.Bus.on('evolve', e => UI.toast('Evolution: ' + IB.Upgrades.evoById[e.id].name));
  IB.Bus.on('lifeGained', () => UI.toast('A life was rebuilt.'));
  IB.Bus.on('secondChance', () => UI.toast('LAST STAND! 1 life left — the bricks crack open and every hit is critical.'));
  // hit-stop on big moments
  let hitStop = 0;
  IB.Bus.on('kill', ev => { if (ev.t.boss && ev.t.role === 'core') hitStop = .12; else if (ev.crit && ev.amt > ev.t.maxHp * 3) hitStop = Math.max(hitStop, .03); });

  /* ---------- pause ---------- */
  function pause() { if (G.mode !== 'play' || G.paused) return; G.paused = true; keys.clear(); inp.dir = 0; inp.hold = false; unlockMouse(); UI.showOverlay('pause'); G.saveRun(); }
  G.resume = () => { if (!G.paused || G.mode !== 'play') { G.paused = false; return G.showCurrent(); } G.paused = false; UI.showOverlay(null); last = performance.now(); lockMouse(); };
  G.togglePause = () => { if (G.paused) G.resume(); else pause(); };
  G.pause = pause;

  /* ---------- mouse capture (pointer lock), safe in sandboxed frames ---------- */
  const mouse = G.mouse = { locked: false, disabled: false, lockedAt: 0, unlockedAt: -1e9, errors: 0, self: false };
  function lockMouse() {
    if (G.tipOpen || !G.save.settings.mouseCapture || mouse.disabled || mouse.locked || !cv.requestPointerLock || matchMedia('(pointer: coarse)').matches || G.mode !== 'play' || G.paused) return;
    try { const r = cv.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) { mouse.errors++; }
  }
  function unlockMouse() { if (!document.pointerLockElement) return; mouse.self = true; try { document.exitPointerLock(); } catch (e) {} }
  document.addEventListener('pointerlockchange', () => {
    const was = mouse.locked; mouse.locked = document.pointerLockElement === cv;
    if (mouse.locked) { mouse.lockedAt = performance.now(); mouse.self = false; return; }
    mouse.unlockedAt = performance.now(); if (!was) return;
    if (mouse.self) { mouse.self = false; return; }
    if (performance.now() - mouse.lockedAt < 500) { mouse.disabled = true; return; }
    pause();
  });
  document.addEventListener('pointerlockerror', () => { mouse.locked = false; if (performance.now() - mouse.unlockedAt > 1500 || ++mouse.errors >= 3) mouse.disabled = true; });

  /* ---------- input ---------- */
  // screen → arena coordinates
  const toField = e => { const r = cv.getBoundingClientRect(); return (e.clientX - r.left) / r.width * C.W; };
  const lastTap = { left: 0, right: 0 };
  addEventListener('keydown', e => {
    if (e.target.closest && e.target.closest('textarea, input')) return;
    const k = e.code;
    if (G.tipOpen) { if (k === 'Enter' || k === 'Space' || k === 'Escape') { e.preventDefault(); G.closeTip(); } return; }
    if (k === 'Escape' || k === 'KeyP') { if (G.fullOpen) { UI.closeFull(); return; } if (UI.curOv() === 'build' || UI.curOv() === 'inspect') { G.showCurrent(); return; } if (G.mode === 'play') { G.paused ? G.resume() : pause(); } return; }
    if (k === 'Backquote' && IB.Cheats.unlocked(G.save)) { if (G.mode === 'play' && !G.paused) pause(); UI.showFull('cheats'); return; }
    if (k === 'KeyB' && !G.fullOpen) { if (UI.curOv() === 'build') { if (G.mode === 'play') UI.showOverlay('pause'); else G.showCurrent(); } else G.openBuild(); return; }
    if (G.mode !== 'play' || G.paused) { if ((k === 'Enter' || k === 'Space') && e.target.matches && e.target.matches('.card[role=button]')) { e.preventDefault(); e.target.click(); } return; }
    if (['ArrowLeft', 'ArrowRight', 'Space', 'ArrowUp', 'ArrowDown'].includes(k)) e.preventDefault();
    if (e.repeat) return;
    keys.add(k);
    if (k === 'ArrowLeft' || k === 'KeyA') { const now = performance.now(); if (now - lastTap.left < 250) inp.dash = -1; lastTap.left = now; }
    if (k === 'ArrowRight' || k === 'KeyD') { const now = performance.now(); if (now - lastTap.right < 250) inp.dash = 1; lastTap.right = now; }
    if (k === 'ShiftLeft' || k === 'ShiftRight') inp.dash = inp.dir || 1;
    if (k === 'Space') { inp.launch = true; inp.hold = true; }
    if (k === 'KeyQ') inp.ability[0] = true; if (k === 'KeyE') inp.ability[1] = true; if (k === 'KeyR') inp.ability[2] = true;
    if (k === 'KeyT') inp.bank = true;
    if (k === 'KeyF') { inp.steer = true; inp.steerKey = true; }
    IB.Audio.ensure();
  });
  addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'Space') inp.hold = false; if (e.code === 'KeyF') { inp.steer = false; inp.steerKey = false; } });
  /* Keyboard: A/D or arrows. Taps nudge precisely, holding accelerates to full speed; hold ↓ / S / Ctrl for fine control. */
  function readDir() {
    const l = keys.has('ArrowLeft') || keys.has('KeyA'), r = keys.has('ArrowRight') || keys.has('KeyD');
    const kd = (r ? 1 : 0) - (l ? 1 : 0), fine = keys.has('ArrowDown') || keys.has('KeyS') || keys.has('ControlLeft') || keys.has('ControlRight');
    const gp = pollPad();
    if (gp && gp.x) { inp.dir = gp.x; inp.analog = true; inp.fine = gp.fine; }
    else { inp.dir = kd || (gp ? gp.dpad : 0); inp.analog = false; inp.fine = fine || (gp && gp.fine); }
  }
  /* ---------- gamepad (standard mapping): left stick analog (precise), d-pad like keys, A launch / hold, X Y B = abilities,
     LB/RB dash, LT fine control, RT steer, Start pause, Back/View = build. In menus the d-pad moves focus and A clicks. ---------- */
  const padPrev = {};
  function pollPad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : []; let g = null; for (const p of pads) if (p && p.connected) { g = p; break; } if (!g) return null;
    const btn = i => !!(g.buttons[i] && g.buttons[i].pressed), press = i => { const b = btn(i), was = padPrev[i]; padPrev[i] = b; return b && !was; };
    const dz = G.save.settings.padDeadzone ?? .15, ax = g.axes[0] || 0, mag = Math.abs(ax) < dz ? 0 : (Math.abs(ax) - dz) / (1 - dz);
    const x = Math.sign(ax) * mag ** 1.6;   // response curve: small tilts are very precise
    const out = { x, dpad: (btn(15) ? 1 : 0) - (btn(14) ? 1 : 0), fine: (g.buttons[6] && g.buttons[6].value > .3) };
    if (G.mode === 'play' && !G.paused && !G.tipOpen && !G.fullOpen) {
      if (press(0)) inp.launch = true; inp.hold = btn(0) || inp.holdTouch || inp.holdMouse || keys.has('Space');
      if (press(2)) inp.ability[0] = true; if (press(3)) inp.ability[1] = true; if (press(1)) inp.ability[2] = true;
      if (press(4)) inp.dash = -1; if (press(5)) inp.dash = 1; inp.steer = (g.buttons[7] && g.buttons[7].value > .3) || inp.steerKey;
      if (press(9)) pause(); if (press(8)) G.openBuild();
    } else {   // menus: d-pad / stick move focus, A clicks, B or Start goes back
      const nav = press(12) || press(14) ? -1 : press(13) || press(15) ? 1 : 0;
      if (nav) { const els = [...document.querySelectorAll('#full:not([hidden]) button:not([disabled]), #ov:not([hidden]) button:not([disabled]), #ov:not([hidden]) .card[role=button], #tip:not([hidden]) button')]; if (els.length) { const i = els.indexOf(document.activeElement); els[(i + nav + els.length) % els.length].focus(); } }
      if (press(0) && document.activeElement && document.activeElement.click) document.activeElement.click();
      if (press(1) || press(9)) { if (G.tipOpen) G.closeTip(); else if (G.fullOpen) UI.closeFull(); else if (G.paused) G.resume(); }
      press(2); press(3); press(4); press(5); press(8);
    }
    return out;
  }
  addEventListener('gamepadconnected', () => UI.toast('Controller connected: left stick moves (tilt a little for precision), A launches, X/Y/B abilities, LB/RB dash, LT fine control.'));
  /* ---------- pointer: mouse moves directly; touch is a trackpad by default — drag anywhere (finger below the paddle,
     or on the touch pad under the arena) and the paddle follows the drag, so your finger never hides it. A quick tap launches. ---------- */
  const touch = { id: null, x: 0, t: 0, moved: 0 };
  function touchStart(e) {
    IB.Audio.ensure();
    if (G.mode !== 'play' || G.paused || G.tipOpen) return;
    if (e.pointerType === 'mouse') { if (e.button === 2) { inp.steer = true; return; } lockMouse(); if (!mouse.locked) inp.mouseX = toField(e); inp.launch = true; inp.hold = true; inp.holdMouse = true; return; }
    e.preventDefault(); if (touch.id != null && touch.id !== e.pointerId) { inp.launch = true; return; }   // a second finger on the arena or the pad: launch / release, without letting go of the paddle
    touch.id = e.pointerId; touch.x = e.clientX; touch.t = performance.now(); touch.moved = 0; inp.holdTouch = true; inp.hold = true;
    if (G.save.settings.touchMode === 'direct') { inp.mouseX = toField(e); inp.launch = true; }
  }
  function touchMove(e) {
    if (G.mode !== 'play' || G.paused) return;
    if (e.pointerType === 'mouse') { if (mouse.locked) { const r = cv.getBoundingClientRect(); inp.mouseDX += e.movementX * (IB.Render.view().viewW / r.width); inp.mouseX = null; } else inp.mouseX = toField(e); return; }
    if (e.pointerId !== touch.id) return; e.preventDefault();
    if (G.save.settings.touchMode === 'direct') { inp.mouseX = toField(e); return; }
    const r = cv.getBoundingClientRect(), dx = (e.clientX - touch.x) * (C.W / r.width) * (G.save.settings.touchSens || 1.7);
    touch.x = e.clientX; touch.moved += Math.abs(dx); inp.mouseDX += dx; inp.mouseX = null;
  }
  function touchEnd(e) {
    if (e.pointerType === 'mouse') { inp.hold = false; inp.holdMouse = false; if (e.button === 2) inp.steer = false; return; }
    if (e.pointerId !== touch.id) return; touch.id = null; inp.holdTouch = false; inp.hold = false;
    if (G.save.settings.touchMode !== 'direct' && performance.now() - touch.t < 260 && touch.moved < 30 && G.mode === 'play' && !G.paused) inp.launch = true;   // tap = launch
  }
  for (const el of [cv, document.getElementById('tpad')]) { if (!el) continue; el.addEventListener('pointerdown', touchStart); el.addEventListener('pointermove', touchMove); }
  // a visible mouse keeps steering the paddle even when it slips outside the arena (only the horizontal position matters)
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && !mouse.locked && e.target !== cv && G.mode === 'play' && !G.paused && !G.fullOpen && !G.tipOpen && !(e.target.closest && e.target.closest('.ov,.full,.tip'))) inp.mouseX = toField(e); });
  addEventListener('pointerup', touchEnd); addEventListener('pointercancel', touchEnd);
  cv.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('blur', () => { keys.clear(); inp.hold = false; inp.steer = false; pause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); G.saveRun(); } });
  addEventListener('beforeunload', () => G.saveRun());

  /* ---------- loop ---------- */
  let last = performance.now(), acc = 0, autosave = 0, hudT = 0;
  // adaptive graphics: if frames are slow for a few seconds, render at a lower resolution (Settings → Graphics)
  const perf = { list: [], t: 0, push(dt) { this.list.push(dt); if (this.list.length > 120) this.list.shift(); this.t += dt;
    if (this.t < 3 || this.list.length < 90) return; this.t = 0; const avg = this.list.reduce((a, b) => a + b, 0) / this.list.length;
    const q = G.save.settings.quality || 'auto'; if (q !== 'auto' || G.mode !== 'play' || G.paused) return;
    if (avg > 1 / 40 && IB.Render.lowerQuality()) { UI.toast('Lowered the graphics resolution to keep the game smooth (Settings → Graphics).'); this.list.length = 0; } } };
  // resizing rebuilds the cached art, so ignore sub-pixel jitter and coalesce bursts (mobile address bars, font loads)
  let rsT = 0, rsW = 0, rsH = 0;
  function resize() { const w = stage.clientWidth, h = stage.clientHeight; if (w < 2) return; if (Math.abs(w - rsW) < 2 && Math.abs(h - rsH) < 2) return; rsW = w; rsH = h; IB.Render.resize(w, h); }
  new ResizeObserver(() => { clearTimeout(rsT); rsT = setTimeout(resize, rsW ? 120 : 0); }).observe(stage); resize();
  /* Arena shape: a new run picks one (Settings → Arena shape; "auto" = tall on an upright phone) and keeps it.
     applyShape() makes the page match the CURRENT run's shape (aspect ratio + html.shape-* class for the CSS). */
  const uprightPhone = () => matchMedia('(pointer: coarse) and (orientation: portrait)').matches;
  G.shapeForNewRun = () => { const s = G.save.settings.shape || 'auto'; return s === 'auto' ? (uprightPhone() ? 'tall' : 'wide') : s; };
  G.applyShape = shape => { IB.World.set(shape); const h = document.documentElement; h.classList.toggle('shape-tall', shape === 'tall'); h.classList.toggle('shape-wide', shape !== 'tall');
    stage.style.setProperty('--ar', IB.World.aspect(shape).toFixed(4)); document.documentElement.style.setProperty('--ar', IB.World.aspect(shape).toFixed(4)); rsW = 0; resize(); G.orientHint(); };
  G.orientHint = () => { const el = document.querySelector('.rot'); if (!el) return; const tall = IB.World.tall, up = uprightPhone(), coarse = matchMedia('(pointer: coarse)').matches;
    el.textContent = !coarse ? '' : tall && !up ? 'This run uses the tall arena: hold your phone upright.' : !tall && up ? 'This run uses the wide arena: turn your phone sideways (new runs started upright use the tall arena).' : '';
    el.hidden = !el.textContent; };
  /* Phones: 100dvh is not always what you can really see (an app's own bar, or a page inside another page, can cover the bottom).
     So the layout uses --vh: the smallest height the browser reports, minus whatever an IntersectionObserver says is hidden below. */
  const app = document.querySelector('.app'), coarse = matchMedia('(pointer: coarse)'); let hiddenBelow = 0, vhNow = 0, seenW = 0, seenH = 0;
  function fitScreen() {
    if (!coarse.matches) { document.documentElement.style.removeProperty('--vh'); return; }
    const ae = document.activeElement; if (ae && /INPUT|TEXTAREA/.test(ae.tagName)) return;   // the keyboard is open
    const vv = window.visualViewport; if (vv && vv.scale > 1.01) return;                         // zoomed in
    const H = Math.floor(Math.min(innerHeight, document.documentElement.clientHeight || 1e9, vv ? vv.height + .5 : 1e9));
    if (Math.abs(innerWidth - seenW) > 2 || Math.abs(H - seenH) > 2) { seenW = innerWidth; seenH = H; hiddenBelow = 0; }
    const v = Math.round(Math.max(H * .6, H - hiddenBelow)); if (v !== vhNow) { vhNow = v; document.documentElement.style.setProperty('--vh', v + 'px'); if (scrollY && html0.classList.contains('shape-tall')) scrollTo(0, 0); }
  }
  const html0 = document.documentElement;
  new IntersectionObserver(es => { const e = es[es.length - 1], b = e.boundingClientRect, r = e.intersectionRect; if (!coarse.matches || !r.height || document.hidden || r.top > b.top + 2) return;
    const cut = b.bottom - r.bottom; if (cut > 1.5) { fitScreen(); hiddenBelow += Math.max(0, app.getBoundingClientRect().height - r.height); fitScreen(); } }, { threshold: Array.from({ length: 101 }, (_, i) => i / 100) }).observe(app);
  const refit = () => { fitScreen(); rsW = 0; resize(); };
  fitScreen(); if (window.visualViewport) visualViewport.addEventListener('resize', refit);
  for (const ev of ['orientationchange', 'pageshow', 'fullscreenchange', 'visibilitychange', 'focusout']) addEventListener(ev, () => { refit(); setTimeout(refit, 350); }, true);
  addEventListener('resize', () => { fitScreen(); rsW = 0; resize(); G.orientHint(); });
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = Math.max(0, (now - last) / 1000); last = now;
    // Lag guard: after a stalled frame the game does NOT jump ahead to catch up; it just runs slower for that moment,
    // so nothing ever happens that you could not see.
    if (dt > .05) { G.hitches = (G.hitches || 0) + 1; dt = 1 / 60; }
    perf.push(dt);
    try {
      const R = G.R;
      if (R && G.mode === 'play' && !G.paused && !G.fullOpen && !G.tipOpen) {
        readDir();
        if (hitStop > 0) hitStop -= dt;
        else { acc = Math.min(acc + dt, C.step * 3); while (acc >= C.step) { S.step(R, C.step, inp); acc -= C.step; } }
        if (R.state === 'clear' && R.phase === 'level' && G.clearAt && now - G.clearAt > 1100) { G.clearAt = 0; F.onClear(R); enterPhase(); }
        autosave += dt; if (autosave > 5) { autosave = 0; G.saveRun(); }
      } else pollPad();
      const shown = G.R && G.mode !== 'menu' ? G.R : G.demo();
      if (shown && shown.shape && IB.World.shape !== shown.shape) G.applyShape(shown.shape);   // safety net: the page always matches the run on screen
      IB.Render.draw(shown, 1, G.paused ? 0 : dt);
      hudT += dt; if (hudT > .1 && G.R) { hudT = 0; UI.hud(G.R); html0.classList.toggle('playing', G.mode === 'play' && !G.paused); }
      G.frames++;
    } catch (e) { if ((G.errors = (G.errors || 0) + 1) < 5) console.error('[Breaker]', e); }
  }
  let demoR = null;
  // the menu background: a quiet level in the shape the NEXT run would use
  G.demo = () => { const want = G.shapeForNewRun();
    if (!demoR || demoR.shape !== want) { try { demoR = IB.Sim.newRun(IB.Save.fresh(), { seed: 12, shape: want }); IB.Sim.startLevel(demoR, 14, 'battle'); demoR.balls = []; } catch (e) { demoR = null; } }
    if (demoR && IB.World.shape !== demoR.shape) G.applyShape(demoR.shape); return demoR; };
  /* Developer access: ?dev=<passphrase> in the address unlocks the cheat menu on this device (then the parameter is removed). */
  try { const q = new URLSearchParams(location.search), d = q.get('dev') || (location.hash.match(/dev=([^&]+)/) || [])[1];
    if (d) { if (IB.Cheats.tryUnlock(G.save, decodeURIComponent(d))) { G.persist(); setTimeout(() => UI.toast('Cheat menu unlocked on this device: press ` or the 🛠 button.'), 400); } q.delete('dev'); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '')); } } catch (e) {}
  document.getElementById('cheatBtn').addEventListener('click', () => { if (G.mode === 'play' && !G.paused) pause(); UI.showFull('cheats'); });
  setInterval(() => { const b = document.getElementById('cheatBtn'), on = IB.Cheats.unlocked(G.save); if (b.hidden === on) b.hidden = !on; }, 700);
  UI.showOverlay('menu');
  requestAnimationFrame(frame);
})();

/* Run flow (headless): level → draft → route → stop → next level, and run end.
   Also the save system: versioned, validated, export/import, run snapshots for resume. */
IB.Flow = (() => {
  const S = IB.Sim, U = IB.Upgrades, Rt = IB.Route;
  /** A draft with every run-wide bonus applied: extra ranks from dare prizes (R.pickBonus) and doubled cards. */
  function deal(R, n) { const cs = U.draft(R, n); for (const c of cs) if (c.kind === 'new' || c.kind === 'rank') c.ranks = ((c.ranks || 1) + (R.pickBonus || 0)) * (R.M.rankMul || 1); return cs; }
  function start(save, opts = {}) {
    const R = S.newRun(save, Object.assign({ loadout: save.loadout }, opts));
    const best = save.stats.bestLevel || 0;
    let startAt = Math.max(1, Math.min(opts.startLevel || 1, R.M.startLevelMax, Math.floor(best * .6))), per = 3;
    const lift = opts.challenge ? 0 : Math.floor(best * IB.Prestige.express()); if (lift > 1) { startAt = Math.max(startAt, lift); per = 2; }
    R.startLevel = startAt;
    R.freeDrafts = Math.floor((startAt - 1) / per);
    R.level = startAt - 1;
    save.stats.runs = (save.stats.runs || 0) + 1;
    for (let i = 0; i < (R.M.relicCache || 0); i++) { let id = IB.Relics.roll(R), g = 0; while (IB.Relics.byId[id].instant && g++ < 9) id = IB.Relics.roll(R); IB.Relics.add(R, id); }
    if (R.M.heirloom) { const pool = IB.U.shuffle(U.list.filter(u => !R.upg[u.id] && (!u.needs || u.needs(R))).map(u => u.id), R.rng); for (const id of pool.slice(0, R.M.heirloom)) S.addUpgrade(R, id, 2, true); }
    IB.Prestige.start(R);
    if (R.M.starterPick) { R.phase = 'starter'; R.cards = U.draft(R, 3).filter(c => c.kind !== 'evo').slice(0, 3); if (R.cards.length) return R; }
    return afterStarter(R);
  }
  function afterStarter(R) {
    if (R.freeDrafts > 0) { R.phase = 'draft'; R.draftsLeft = R.freeDrafts; R.freeDrafts = 0; R.cards = deal(R); R.afterDraft = 'level'; return R; }
    R.phase = 'level'; S.startLevel(R, R.level + 1, 'battle'); return R;
  }
  function pickStarter(R, i) { const c = R.cards[i]; if (c) U.take(R, c); R.cards = null; return afterStarter(R); }
  /** Called once when the sim reports a cleared level. Decides how many drafts are earned. */
  function onClear(R) {
    if (R.phase !== 'level') return;
    const info = R.levelInfo;
    // challenge goals are recorded the moment you reach them (so they count even if the run is abandoned later)
    if (R.challenge && R.save && IB.Challenges) { const won = IB.Challenges.record(R.save, R); if (won.length) { R.tiersWon = (R.tiersWon || []).concat(won); IB.Bus.emit('challengeTier', { id: R.challenge, tiers: won, level: R.level }); } }
    const room = R.room && IB.Rooms.byId[R.room]; let n = info.treasure ? 0 : 1; if (room && room.level) n = room.picks; R.room = null;
    if (R.dare && R.dare.timeout) n = 0;
    if (info.kind === 'boss') { n = 2; for (let i = 0; i < 1 + (R.M.bossRelics || 0); i++) IB.Relics.add(R, IB.Relics.roll(R)); }
    if (R.M.insight && R.level % 5 === 0 && n > 0) n++;
    if (R.bonusDraft && info.kind === 'siege') { n += R.bonusDraft; R.bonusDraft = 0; }
    if (R.hunt) { if (!R.lifeLostThisLevel && info.elite) { IB.Relics.add(R, R.hunt); R.scrap += 15; R.lastClear && (R.lastClear.hunt = true); IB.Bus.emit('eventResult', { text: 'Hunt complete: relic and +15 scrap.' }); } else IB.Bus.emit('eventResult', { text: 'Hunt failed: a life was lost.' }); R.hunt = null; }
    if (R.skipPick) { R.skipPick = 0; if (info.kind !== 'boss') n = 0; }
    if (R.prizePicks) { n += R.prizePicks; R.prizePicks = 0; }
    R.pickBonus = R.rankBonus || 0; if (n > 0) R.rankBonus = 0;
    R.extraChoice = info.elite ? 1 : 0;
    R.draftsLeft = n; R.afterDraft = 'route';
    if (n > 0) { R.phase = 'draft'; R.cards = deal(R, R.M.choices + R.extraChoice); IB.Abilities.extend(R, { boss: info.kind === 'boss' }); }
    else toRoute(R);
  }
  function pickCard(R, i) {
    const c = R.cards && R.cards[i]; if (!c || R.phase !== 'draft' && R.phase !== 'starter') return false;
    U.take(R, c);
    if (R.M.pickTwo && !R.pickedOne && c.kind !== 'active' && R.phase === 'draft' && R.cards.length > 1) { R.pickedOne = true; R.cards.splice(i, 1); R.stats.picks = (R.stats.picks || 0) + 1; return true; }   // Card Shark: a second card from the same hand
    R.pickedOne = false; R.draftsLeft--;
    R.stats.picks = (R.stats.picks || 0) + 1;
    if (R.draftsLeft > 0) { if (R.normalCards) { R.cards = R.normalCards; R.normalCards = null; } else { R.pickBonus = 0; R.cards = deal(R, R.M.choices + (R.extraChoice || 0)); } return true; }
    R.cards = null;
    if (R.afterDraft === 'level') { R.phase = 'level'; S.startLevel(R, R.level + 1, 'battle'); }
    else toRoute(R);
    return true;
  }
  function skipDraft(R) { R.scrap += 3; if (R.normalCards) { R.cards = R.normalCards; R.normalCards = null; R.draftsLeft = 1; return; } R.draftsLeft = 0; R.cards = null; if (R.afterDraft === 'level') { R.phase = 'level'; S.startLevel(R, R.level + 1, 'battle'); } else toRoute(R); }
  function reroll(R) { if (R.rerolls <= 0 || !R.cards) return false; R.rerolls--;
    if (R.cards.every(c => c.kind === 'active')) { R.cards = IB.U.shuffle(IB.Abilities.pool(R).filter(id => !R.cards.some(c => c.id === id)), R.rng).slice(0, 3).map(id => ({ kind: 'active', id })); return true; }
    const extra = R.cards.filter(c => c.kind === 'active');
    R.cards = deal(R, R.cards.filter(c => c.kind === 'new' || c.kind === 'rank').length || R.M.choices).concat(extra); return true; }
  function banish(R, i) {
    const c = R.cards && R.cards[i]; if (!c || !IB.Upgrades.byId[c.id] || (c.kind !== 'new' && c.kind !== 'rank') || R.banishes <= 0) return false;
    R.banishes--; R.banished[c.id] = true;
    const repl = deal(R, R.M.choices + 3).find(x => !R.cards.some(y => y.id === x.id));
    R.cards.splice(i, 1, ...(repl ? [repl] : [])); return true;
  }
  function reserve(R, i) {
    const c = R.cards && R.cards[i]; if (!c || (c.kind !== 'new' && c.kind !== 'rank') || !R.M.reserve || R.reserved) return false;   // a card that was already reserved can be kept again, as often as you like
    R.cards.splice(i, 1); delete c.reserved; R.reserved = c;
    if (!R.cards.length) { const d = deal(R, R.M.choices).filter(x => !x.reserved); R.cards = d; R.reserved = c; }
    return true;
  }
  function toRoute(R) { R.phase = 'route'; R.routes = Rt.options(R); IB.Dares.deal(R); IB.Rooms.assign(R); if (R.M.routeExtra) for (const o of R.routes) if (o.kind === 'event') o.event = Rt.rollEvent(R).id; }
  function chooseRoute(R, i) {
    const o = R.routes && R.routes[i]; if (!o || R.phase !== 'route') return false;
    R.pendingAlts = R.routes.filter((x, j) => j !== i).map(x => x.event ? [x.kind, x.event] : [x.room || x.kind]); R.pendingVia = o.room || o.kind; R.room = o.room && IB.Rooms.byId[o.room].level ? o.room : null;
    R.routes = null; IB.Dares.choose(R, o);
    if (o.skip) { IB.Dares.skip(R, o.skip); R.phase = 'draft'; R.draftsLeft = o.skip; R.afterDraft = 'level'; R.cards = deal(R, R.M.choices); return true; }
    if (['battle', 'elite', 'treasure', 'arena', 'boss'].includes(o.kind)) { startNext(R, R.nextLevel.kind !== 'battle' && o.kind === 'battle' ? R.nextLevel.kind : o.kind); return true; }
    R.phase = 'stop'; R.stop = { kind: o.kind, room: o.room || null, then: o.then || 'battle' }; const ro = IB.Rooms.opts(R, o.room); if (ro) { R.stop.opts = ro; return true; }
    if (o.kind === 'merchant') R.stop.items = Rt.merchant(R);
    if (o.kind === 'recovery') R.stop.opts = Rt.recovery(R);
    if (o.kind === 'vault') R.stop.opts = Rt.vault(R);
    if (o.kind === 'event') { const e = o.event ? Rt.EVENTS.find(x => x.id === o.event) || Rt.rollEvent(R) : Rt.rollEvent(R); R.stop.event = e.id; R.stop.opts = withRelic(R, e); }
    return true;
  }
  /** Event options, plus (often, not always) a relic that is guarded, for sale, or occasionally free. */
  function withRelic(R, e) { const o = e.choices(R); if (e.id !== 'reliquary') { const r = Rt.relicOption(R); if (r) o.splice(Math.max(0, o.length - 1), 0, r); } return o; }
  function stopChoose(R, i) {
    const st = R.stop; if (!st || !st.opts) return false; const o = st.opts[i]; if (!o || (o.can && !o.can(R))) return false;
    R.lastEvent = null; R.pendingPick = (st.event ? Rt.EVENTS.find(e => e.id === st.event).name + ': ' : '') + o.label; o.apply(R); st.chosen = true; if (R.lastEvent) IB.Bus.emit('eventResult', { text: R.lastEvent }); return leaveStop(R);
  }
  function leaveStop(R) { const then = R.stop.then; R.stop = null; startNext(R, R.nextLevel.kind && R.nextLevel.kind !== 'battle' ? R.nextLevel.kind : then); return true; }
  function startNext(R, kind) { if (kind !== 'treasure' && kind !== 'arena') R.room = null; R.nextLevel = { kind: 'battle' }; R.phase = 'level'; S.startLevel(R, R.level + 1, kind); }
  /** Move the run's points into the permanent bank. Idempotent: a run can only pay out once. */
  function finish(save, R) {
    if (R.paid) return 0;
    if (!R.runOver) S.endRun(R);
    R.paid = true;
    let pts = Math.floor(R.finalPoints || 0);
    // record bonus: the first time you ever reach each multiple of 5 levels, a one-off payout
    const oldBest = save.stats.bestLevel || 0; let rec = 0;
    for (let m = 5 * Math.floor(oldBest / 5) + 5; m <= R.level; m += 5) rec += Math.round(25 * m * IB.Levels.reward(m));
    R.recordBonus = rec; pts += rec;
    save.points += pts;
    const s = save.stats;
    s.totalPoints = (s.totalPoints || 0) + pts; s.bestPoints = Math.max(s.bestPoints || 0, pts);
    s.bestLevel = Math.max(s.bestLevel || 0, R.level); s.kills = (s.kills || 0) + R.stats.kills; s.bosses = (s.bosses || 0) + R.stats.bosses;
    s.playTime = (s.playTime || 0) + R.realT; s.bestCombo = Math.max(s.bestCombo || 0, R.bestCombo);
    s.maxHitL = Math.max(s.maxHitL ?? -Infinity, R.stats.maxHitL);
    R.tiersWon = (R.tiersWon || []).concat(IB.Challenges.record(save, R));
    // mastery XP and Pressure unlocks
    R.masteryUps = []; save.mastery = save.mastery || {};
    for (const id in R.upg) { const before = S.masteryLevel(save.mastery[id]); save.mastery[id] = (save.mastery[id] || 0) + R.upg[id]; if (S.masteryLevel(save.mastery[id]) > before) R.masteryUps.push(id); }
    if (!IB.Features.dares && R.level >= 15 && (R.pressure || 0) >= (save.pressureBest || 0) && !R.challenge && (save.pressureBest || 0) < 10) { save.pressureBest = (R.pressure || 0) + 1; R.pressureUnlocked = save.pressureBest; }
    IB.Prestige.runEnded(save, R);
    save.history = (save.history || []).concat([{ level: R.level, points: pts, build: Object.keys(R.upg).length, at: Date.now(), challenge: R.challenge || null }]).slice(-30);
    save.run = null;
    return pts;
  }
  return { start, deal, pickStarter, onClear, pickCard, skipDraft, reroll, banish, reserve, chooseRoute, stopChoose, leaveStop, finish, toRoute, withRelic };
})();

IB.Save = (() => {
  const VERSION = 1, KEY = 'infinite-breaker-save-v1';
  let mem = null, storageOk = true;
  function fresh() {
    return { v: VERSION, points: 0, ranks: {}, stats: { runs: 0, bestLevel: 0, bestPoints: 0, totalPoints: 0, spent: 0, kills: 0, bosses: 0, playTime: 0 },
      discovered: {}, settings: { master: .7, sfx: .8, fx: 1, shake: 1, reducedMotion: false, numbers: true, mouseCapture: true, palette: 'nightfall', tips: true, touchMode: 'pad', touchSens: 1.7, padDeadzone: .15 }, tips: {}, challenges: {}, mastery: {}, pressureBest: 0, loadout: [], run: null, history: [] };
  }
  /** Validate & upgrade any older/partial save. Never throws away permanent progress. */
  function normalize(o) {
    const f = fresh();
    if (!o || typeof o !== 'object') return f;
    const s = Object.assign(f, o);
    s.v = VERSION; s.points = Number.isFinite(+s.points) ? Math.max(0, +s.points) : 0;
    s.ranks = s.ranks && typeof s.ranks === 'object' ? s.ranks : {};
    if (s.cheated && IB.Cheats) s.dev = IB.Cheats.HASH;   // a save that used cheats always stays in cheat mode (e.g. when imported elsewhere)
    // actives replaced in Dec 2026: ranks and loadout carry over to the active that took their place
    const mig = IB.Abilities.MIGRATE; for (const k in mig) for (const pre of ['ab_', 'abm_']) if (s.ranks[pre + k]) { s.ranks[pre + mig[k]] = Math.max(s.ranks[pre + mig[k]] || 0, s.ranks[pre + k]); delete s.ranks[pre + k]; }
    if (Array.isArray(s.loadout)) s.loadout = [...new Set(s.loadout.map(id => mig[id] || id))].filter(id => IB.Abilities.byId[id]);
    if (s.ranks.ab_wrecker && !s.gaveFusion) { s.gaveFusion = true; s.ranks.ab_fusionproto = 1; }   // Fusion was briefly replaced by Wrecking Ball: give it back
    const GEAR = { echo: 'echocast', autoloader: 'autocast', fuse: 'amplifier', bore: 'amplifier', trigger: 'quickcharge', harvest: 'quickcharge', allin: 'allin' };
    if (s.run && s.run.gears) { for (const g in s.run.gears) if (GEAR[g] && s.run.upg) s.run.upg[GEAR[g]] = (s.run.upg[GEAR[g]] || 0) + s.run.gears[g]; delete s.run.gears; if (s.run.cards) s.run.cards = s.run.cards.filter(c => c.kind !== 'gear'); for (const o of s.run.routes || []) if (o.prize) o.prize = o.prize.filter(e => e.t !== 'gear'); if (s.run.dare) s.run.dare.prize = s.run.dare.prize.filter(e => e.t !== 'gear'); }
    if (s.run && s.run.loadout) s.run.loadout = s.run.loadout.map(id => mig[id] || id);
    for (const k of Object.keys(s.ranks)) { const n = IB.Meta.byId[k]; const r = Math.floor(+s.ranks[k] || 0); if (!n || r <= 0) delete s.ranks[k]; else s.ranks[k] = Math.min(r, n.max); }
    s.stats = Object.assign(fresh().stats, s.stats || {}); s.settings = Object.assign(fresh().settings, s.settings || {}); s.tips = s.tips && typeof s.tips === 'object' ? s.tips : {}; s.challenges = s.challenges && typeof s.challenges === 'object' ? s.challenges : {}; s.mastery = s.mastery && typeof s.mastery === 'object' ? s.mastery : {}; s.pressureBest = +s.pressureBest || 0;
    Object.assign(IB.Features, { dares: true, prestige: true }, s.settings.features || {}); IB.Prestige.bind(s);
    s.discovered = s.discovered || {}; s.loadout = Array.isArray(s.loadout) ? s.loadout : [];
    return s;
  }
  function load() {
    try { const raw = localStorage.getItem(KEY); if (raw) return normalize(JSON.parse(raw)); }
    catch (e) { storageOk = false; }
    return mem ? normalize(JSON.parse(mem)) : fresh();
  }
  function persist(save) {
    const raw = JSON.stringify(save); mem = raw;
    try { const prev = localStorage.getItem(KEY); if (prev) localStorage.setItem(KEY + '-backup', prev); localStorage.setItem(KEY, raw); storageOk = true; return true; }
    catch (e) { storageOk = false; return false; }
  }
  const exportStr = save => 'IB1:' + btoa(unescape(encodeURIComponent(JSON.stringify(Object.assign({}, save, { run: null })))));
  function importStr(str) {
    str = String(str || '').trim(); if (!str.startsWith('IB1:')) throw new Error('This is not an Infinite Breaker save code.');
    let o; try { o = JSON.parse(decodeURIComponent(escape(atob(str.slice(4))))); } catch (e) { throw new Error('The save code is damaged or incomplete.'); }
    if (!o || typeof o.ranks !== 'object') throw new Error('The save code has no progression data.');
    return normalize(o);
  }
  function wipe() { mem = null; try { localStorage.removeItem(KEY); localStorage.removeItem(KEY + '-backup'); } catch (e) {} return fresh(); }
  /** Leave cheat mode: progress is reset too (so no cheated save survives without cheats); only preferences are kept. */
  function cheatReset(old) { const s = wipe(); if (old && old.settings) s.settings = Object.assign(s.settings, old.settings); if (old && old.tips) s.tips = old.tips; return s; }
  /* ---------- run snapshots (resume) ---------- */
  const BKEYS = ['hp', 'alive', 'armor', 'bounty', 'weak', 'weakMult', 'scrapVal', 'pol', 'gilded', 'reward', 'fix', 'grown', 'rigged'];
  function snapshot(R) {
    if (!R || R.runOver) return null;
    const snap = { seed: R.seed, level: R.level, lives: R.lives, points: R.points, scrap: R.scrap, energy: R.energy, upg: R.upg, evo: R.evo, curses: R.curses,
      banished: R.banished, reserved: R.reserved, rerolls: R.rerolls, banishes: R.banishes, stats: R.stats, flawless: R.flawless, streak: R.streak || 0, fragments: R.fragments,
      contract: R.contract || 0, bonusNet: R.bonusNet || 0, bonusDraft: R.bonusDraft || 0, trial: !!R.trial, hunt: R.hunt || null, noLevelEnergy: !!R.noLevelEnergy, nextLevel: R.nextLevel, phase: R.phase, startLevel: R.startLevel,
      shape: R.shape || 'wide', path: R.path || [], pendingVia: R.pendingVia || null, pendingAlts: R.pendingAlts || null, pendingPick: R.pendingPick || null, pendingMarks: R.pendingMarks || null,
      realT: R.realT, bank: R.bank || 0, asc: R.asc || 0, loadout: R.abilities.map(a => a.id), cards: R.cards || null, routes: R.routes || null, draftsLeft: R.draftsLeft || 0, afterDraft: R.afterDraft, extraChoice: R.extraChoice || 0,
      challenge: R.challenge || null, pressure: R.pressure || 0, secondUsed: !!R.secondUsed, bestAtStart: R.bestAtStart || 0, relics: R.relics, pickLog: R.pickLog, dare: R.dare || null, lastDare: R.lastDare || 0, rankBonus: R.rankBonus || 0, pickBonus: R.pickBonus || 0, prizePicks: R.prizePicks || 0, playT: R.playT || 0, room: R.room || null, bunker: R.bunker || 0, capsules: R.capsules || null, dbl: !!R.dbl, skipPick: R.skipPick || 0, lastTreasure: R.lastTreasure || 0, pickTwo: !!R.pickedOne, glass: R.glass || 0, phoenix: !!R.phoenix, found: R.M.abilities, activeOffered: !!R.activeOffered, normalCards: R.normalCards || null };
    if (R.phase === 'level' && R.levelInfo) {
      snap.kind = R.levelInfo.kind; snap.time = R.time.t; snap.levelPoints = R.levelPoints; snap.lifeLost = R.lifeLostThisLevel;
      snap.bricks = R.bricks.map(b => { const o = {}; for (const k of BKEYS) o[k] = b[k]; if (b.st) o.st = Object.assign({}, b.st); return o; });
    }
    if (R.phase === 'stop' && R.stop) snap.stop = { kind: R.stop.kind, room: R.stop.room || null, then: R.stop.then, items: R.stop.items || null };
    return JSON.parse(JSON.stringify(snap));
  }
  function restore(save, snap) {
    const R = IB.Sim.newRun(save, { shape: snap.shape || 'wide', seed: snap.seed, loadout: snap.loadout, challenge: snap.challenge || undefined, pressure: snap.pressure || 0 });
    for (const id of Object.keys(R.upg)) delete R.upg[id];
    if (snap.found) { R.M.abilities = snap.found.filter(id => IB.Abilities.byId[id]); R.abilities = (snap.loadout || []).filter(id => R.M.abilities.includes(id)).slice(0, R.M.slots).map(id => IB.Abilities.make(R, id)); }
    Object.assign(R, { lives: snap.lives, points: snap.points, scrap: snap.scrap, energy: snap.energy, upg: snap.upg, evo: snap.evo, curses: snap.curses, banished: snap.banished,
      reserved: snap.reserved, rerolls: snap.rerolls, banishes: snap.banishes, stats: snap.stats, flawless: snap.flawless, streak: snap.streak, fragments: snap.fragments, contract: snap.contract,
      path: snap.path || [], pendingVia: snap.pendingVia || null, pendingAlts: snap.pendingAlts || null, pendingPick: snap.pendingPick || null, pendingMarks: snap.pendingMarks || null, bonusNet: snap.bonusNet, bonusDraft: snap.bonusDraft, trial: snap.trial, hunt: snap.hunt || null, noLevelEnergy: !!snap.noLevelEnergy, nextLevel: snap.nextLevel || { kind: 'battle' }, startLevel: snap.startLevel, realT: snap.realT, bank: snap.bank, asc: snap.asc,
      cards: snap.cards, routes: snap.routes, draftsLeft: snap.draftsLeft, afterDraft: snap.afterDraft, extraChoice: snap.extraChoice,
      room: snap.room || null, bunker: snap.bunker || 0, capsules: snap.capsules || null, dbl: !!snap.dbl, skipPick: snap.skipPick || 0, lastTreasure: snap.lastTreasure || 0, pickedOne: !!snap.pickTwo,
      dare: snap.dare || null, lastDare: snap.lastDare || 0, rankBonus: snap.rankBonus || 0, pickBonus: snap.pickBonus || 0, prizePicks: snap.prizePicks || 0, glass: snap.glass || 0, phoenix: !!snap.phoenix, activeOffered: !!snap.activeOffered, normalCards: snap.normalCards || null, secondUsed: !!snap.secondUsed, bestAtStart: snap.bestAtStart ?? R.bestAtStart, relics: snap.relics || {}, pickLog: snap.pickLog || [] });
    if (R.curses.includes('adapt')) R.curseAdapt = true;
    IB.Sim.rebuildHooks(R);
    R.level = snap.level; R.phase = snap.phase;
    if (snap.phase === 'level' && snap.bricks) {
      R.level = snap.level - 1;
      IB.Sim.startLevel(R, snap.level, snap.kind);
      const n = Math.min(R.bricks.length, snap.bricks.length);
      for (const b of R.bricks) b.bounty = 0;
      for (let i = 0; i < n; i++) { const b = R.bricks[i], o = snap.bricks[i]; for (const k of BKEYS) if (o[k] !== undefined) b[k] = o[k]; if (o.st) { IB.Status.ensure(b); Object.assign(b.st, o.st); } }
      R.time.t = snap.time || 0; R.playT = snap.playT || 0; R.levelPoints = snap.levelPoints || 0; R.lifeLostThisLevel = !!snap.lifeLost;
    } else if (snap.phase === 'stop' && snap.stop) {
      R.stop = { room: snap.stop.room || null, kind: snap.stop.kind, then: snap.stop.then, items: snap.stop.items };
      const ro = IB.Rooms.opts(R, snap.stop.room); if (ro) { R.stop.opts = ro; return R; }
      if (snap.stop.kind === 'recovery') R.stop.opts = IB.Route.recovery(R);
      if (snap.stop.kind === 'vault') R.stop.opts = IB.Route.vault(R);
      if (snap.stop.kind === 'event') { const e = IB.Route.rollEvent(R); R.stop.event = e.id; R.stop.opts = IB.Flow.withRelic(R, e); }
    } else if (snap.phase === 'starter' || snap.phase === 'draft' || snap.phase === 'route') { if (!R.cards && snap.phase !== 'route') R.cards = IB.Upgrades.draft(R); if (snap.phase === 'route' && !R.routes) R.routes = IB.Route.options(R); }
    else { R.phase = 'level'; R.level = snap.level - 1; IB.Sim.startLevel(R, snap.level, 'battle'); }
    return R;
  }
  return { VERSION, KEY, fresh, normalize, load, persist, exportStr, importStr, wipe, cheatReset, snapshot, restore, get storageOk() { return storageOk; } };
})();

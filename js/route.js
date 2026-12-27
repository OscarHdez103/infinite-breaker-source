/* Between levels: route choices, merchants, recovery stations, research vaults and events.
   Every choice is a real trade-off; nothing here is a free strict upgrade. */
IB.Route = (() => {
  const S = IB.Sim, U = IB.Upgrades, { pick, shuffle, fmt } = IB.U, C = IB.CFG;
  /* ───── EFFECTS: the one vocabulary every stop option is written in ─────────────────────────
     An option is { label, give: [effect], take: [effect], cond?, outcomes?, arm?, kind? }:
       give / take  — lists of effects, shown as "You get" / "You pay" rows and applied in that order (take first)
       cond         — a short condition; the give rows only pay out if it is met (arm() stores the promise)
       outcomes     — for gambles: [{ p, give, take }] — exactly one happens, chosen at random
     WHEN each effect happens: 'now' · 'next' (only the level right after this stop) ·
       'after' (once that next level is cleared) · 'run' (for the rest of the run)
     describe(R, e) gives the plain text; the screen adds icons and a details panel. */
  const nm = id => U.byId[id] ? U.byId[id].name : id, plural = (n, w) => `${n} ${w}${Math.abs(n) === 1 ? '' : 's'}`;
  const FX = {
    ranks: { when: 'run', text: (R, e) => R.upg[e.fam] ? `${nm(e.fam)} +${plural(e.n, 'rank')}` : `New upgrade: ${nm(e.fam)}${e.n > 1 ? ` at rank ${e.n}` : ''}`, apply: (R, e) => S.addUpgrade(R, e.fam, e.n) },
    lose: { when: 'now', text: (R, e) => `Lose ${nm(e.fam)} (all ${plural(R.upg[e.fam] || 0, 'rank')})`, apply: (R, e) => S.removeUpgrade(R, e.fam) },
    evo: { when: 'run', text: (R, e) => `Evolution: ${U.evoById[e.id].name}`, sub: (R, e) => U.evoById[e.id].text, apply: (R, e) => U.take(R, { kind: 'evo', id: e.id }) },
    relic: { when: 'run', text: (R, e) => `Relic: ${IB.Relics.byId[e.id].name}`, sub: (R, e) => IB.Relics.byId[e.id].text, apply: (R, e) => IB.Relics.add(R, e.id) },
    curse: { when: 'run', text: (R, e) => `Curse: ${IB.Curses.byId[e.id].name}`, sub: (R, e) => `${IB.Curses.byId[e.id].text} (+${Math.round(IB.Curses.byId[e.id].pts * 100 * (1 + R.M.risk))}% points while cursed)`, apply: (R, e) => IB.Curses.add(R, e.id) },
    lift: { when: 'now', text: (R, e) => `Remove curse: ${IB.Curses.byId[e.id].name}`, sub: (R, e) => IB.Curses.byId[e.id].text, apply: (R, e) => IB.Curses.remove(R, e.id) },
    lives: { when: 'now', text: (R, e) => `${e.n > 0 ? '+' : '−'}${plural(Math.abs(e.n), 'life').replace('lifes', 'lives')}`, apply: (R, e) => { R.lives += e.n; } },
    scrap: { when: 'now', text: (R, e) => `${e.n > 0 ? '+' : '−'}${Math.abs(e.n)} scrap`, apply: (R, e) => { R.scrap += e.n; } },
    halfScrap: { when: 'now', text: R => `Lose half your scrap (−${Math.ceil(R.scrap / 2)})`, apply: R => { R.scrap = Math.floor(R.scrap / 2); } },
    sellEnergy: { when: 'now', text: R => `−${Math.floor(R.energy)} energy (all of it)`, sub: () => 'The next level also skips its starting energy bonus', apply: R => { R.energy = 0; R.noLevelEnergy = true; } },
    elite: { when: 'next', text: () => 'Next level is an Elite', sub: () => 'Its bricks have +80% health, more armor and more enemies', apply: R => { if (R.nextLevel.kind !== 'siege') R.nextLevel.kind = 'elite'; } },
    siege: { when: 'next', text: () => 'Next level is a Siege', sub: () => 'Elite-tough bricks (+80% health) and 20% more of them', apply: R => { R.nextLevel.kind = 'siege'; } },
    drafts: { when: 'after', text: (R, e) => `Pick ${e.n} upgrades instead of 1`, sub: () => 'After the next level, one set of cards per pick', apply: (R, e) => { R.bonusDraft = (R.bonusDraft || 0) + e.n - 1; } },
    dmg: { when: 'run', text: (R, e) => `+${e.pct}% damage`, apply: R => { R.contract = (R.contract || 0) + 1; S.rebuildHooks(R); } },
    pointsBonus: { when: 'after', text: (R, e) => `+${e.pct}% points from the next level`, apply: () => {} },
    nets: { when: 'next', text: (R, e) => `+${e.n} safety-net charges`, sub: () => 'For the next level', apply: (R, e) => { R.bonusNet = (R.bonusNet || 0) + e.n; } },
    refill: { when: 'now', text: () => 'Full energy and every ability ready', apply: R => { R.energy = R.M.energyCap; for (const a of R.abilities) a.cd = 0; } },
  };
  const describe = (R, e) => { const f = FX[e.t]; return { text: f.text(R, e), sub: f.sub ? f.sub(R, e) : '', when: e.when || f.when }; };
  const cost = o => -(o.take || []).filter(e => e.t === 'scrap').reduce((a, e) => a + e.n, 0);
  /** Turn an option written as data into one the flow can use: apply() and can() are derived from its effects. */
  function finish(o) {
    o.give = o.give || []; o.take = o.take || [];
    const need = cost(o); if (need > 0 && !o.can) o.can = R => R.scrap >= need;
    if (!o.apply) o.apply = R => {
      if (o.outcomes) { const x = R.rng(); let acc = 0; for (const oc of o.outcomes) { acc += oc.p; if (x < acc || oc === o.outcomes[o.outcomes.length - 1]) { for (const e of oc.take || []) FX[e.t].apply(R, e); for (const e of oc.give || []) FX[e.t].apply(R, e); R.lastEvent = oc.say; break; } } return; }
      for (const e of o.take) FX[e.t].apply(R, e);
      if (o.arm) o.arm(R); else for (const e of o.give) FX[e.t].apply(R, e);
    };
    return o;
  }
  /* Route stops. A "draft" = the screen after a level where you pick 1 upgrade card out of 3.
     give/take are short display rows (same style as event effects, but plain text). */
  const NODES = {
    battle: { name: 'Battle', icon: 'flag', text: 'A normal level.', give: ['1 upgrade pick after it (the normal draft)'], take: [] },
    elite: { name: 'Elite', icon: 'horns', text: 'A tougher level.', give: ['×2.5 points from this level', '4 cards to choose from after it (not 3)'], take: ['Bricks +80% health, more armor and enemies'] },
    treasure: { name: 'Treasure', icon: 'treasure', text: 'A wall of gold bricks.', give: ['Lots of points (gold bricks)'], take: ['No upgrade pick after it'] },
    merchant: { name: 'Merchant', icon: 'coin', text: 'Shop, then a normal level.', give: ['Spend scrap on ranks, upgrades, relics', 'Sell upgrades for scrap', 'Then a normal level + upgrade pick'], take: [] },
    event: { name: 'Event', icon: 'dice', text: 'A choice, then a normal level.', give: ['A deal: relics, ranks or bonuses', 'Then a normal level + upgrade pick'], take: ['Most deals cost a life, a curse, scrap or a tougher level'] },
    recovery: { name: 'Recovery', icon: 'reconstruct', text: 'Rest, then a normal level.', give: ['Pick one: +1 life, remove a curse, nets or energy', 'Then a normal level + upgrade pick'], take: [] },
    vault: { name: 'Research vault', icon: 'flask', text: 'Study, then a normal level.', give: ['Pick one: new upgrade, +2 ranks or an evolution', 'Then a normal level + upgrade pick'], take: [] },
    boss: { name: 'Boss', icon: 'crown', text: 'A machine with its own rules.', give: ['Big points and a relic', '2 upgrade picks after it'], take: ['Very tough'] },
  };
  /** 2–3 route options for the level after `R.level`. */
  function options(R) {
    const next = R.level + 1;
    if (next % C.scale.bossEvery === 0) { const o = [{ kind: 'boss' }]; if (R.M.routes.recovery) o.push({ kind: 'recovery', then: 'boss' }); return o; }
    const pool = ['battle', 'elite', 'event'];
    for (const k of ['merchant', 'treasure', 'recovery', 'vault']) if (R.M.routes[k]) pool.push(k);
    if (R.curses.includes('greed')) pool.push('elite', 'elite');
    const n = (next < 3 ? 2 : 3) + (R.M.routeExtra || 0), out = [];
    out.push({ kind: next < 3 ? 'battle' : pick(['battle', 'battle', 'elite'], R.rng) });
    for (const k of shuffle(pool.slice(), R.rng)) { if (out.length >= n) break; if (!out.some(o => o.kind === k)) out.push({ kind: k }); }
    return out;
  }
  /* ---------------- merchant ---------------- */
  function merchant(R) {
    const owned = Object.keys(R.upg), items = [];
    for (const id of shuffle(owned.slice(), R.rng).slice(0, 3)) items.push({ kind: 'rank', id, cost: Math.round(8 + R.upg[id] * 4) });
    const fresh = U.draft(R, 6).filter(c => c.kind === 'new').slice(0, 2);
    for (const c of fresh) items.push({ kind: 'new', id: c.id, cost: 16 });
    if (R.curses.length) items.push({ kind: 'uncurse', cost: 20 });
    if (!R.curses.includes('blood') && R.lives < C.maxLives) items.push({ kind: 'life', cost: 28 });
    for (const rid of IB.Relics.offer(R, 2)) items.push({ kind: 'relic', relic: rid, cost: 25 });
    for (const id of owned.slice(0, 6)) items.push({ kind: 'sell', id, gain: Math.round(5 * R.upg[id]) });
    // display rows in the shared effect vocabulary (buying itself is handled by buyItem)
    for (const it of items) {
      const pay = [{ t: 'scrap', n: -it.cost }];
      if (it.kind === 'rank' || it.kind === 'new') Object.assign(it, { give: [{ t: 'ranks', fam: it.id, n: 1 }], take: pay });
      else if (it.kind === 'uncurse') Object.assign(it, { give: [{ t: 'lift', id: R.curses[R.curses.length - 1] }], take: pay });
      else if (it.kind === 'life') Object.assign(it, { give: [{ t: 'lives', n: 1 }], take: pay });
      else if (it.kind === 'relic') Object.assign(it, { give: [{ t: 'relic', id: it.relic }], take: pay });
      else if (it.kind === 'sell') Object.assign(it, { give: [{ t: 'scrap', n: it.gain }], take: [{ t: 'lose', fam: it.id }] });
    }
    return items;
  }
  function buyItem(R, it) {
    if (it.kind === 'sell') { R.scrap += it.gain; S.removeUpgrade(R, it.id); it.done = true; return true; }
    if (R.scrap < it.cost || it.done) return false;
    R.scrap -= it.cost; it.done = true;
    if (it.kind === 'rank' || it.kind === 'new') S.addUpgrade(R, it.id, 1);
    if (it.kind === 'uncurse') IB.Curses.remove(R, R.curses[R.curses.length - 1]);
    if (it.kind === 'life') R.lives++;
    if (it.kind === 'relic') IB.Relics.add(R, it.relic);
    return true;
  }
  /* ---------------- recovery & vault ---------------- */
  function recovery(R) {
    const o = [];
    if (!R.curses.includes('blood') && R.lives < C.maxLives) o.push({ id: 'life', label: 'Rest', give: [{ t: 'lives', n: 1 }] });
    if (R.curses.length) o.push({ id: 'uncurse', label: 'Cleanse', give: [{ t: 'lift', id: R.curses[0] }] });
    o.push({ id: 'nets', label: 'Reinforce', give: [{ t: 'nets', n: 2 }] });
    o.push({ id: 'charge', label: 'Recharge', give: [{ t: 'refill' }] });
    return o.map(finish);
  }
  function vault(R) {
    const o = [];
    const fresh = U.draft(R, 8).filter(c => c.kind === 'new').slice(0, 1)[0];
    if (fresh) o.push({ id: 'new', label: 'Study something new', give: [{ t: 'ranks', fam: fresh.id, n: 1 }], apply: R => U.take(R, fresh) });
    const own = Object.keys(R.upg); if (own.length) { const id = pick(own, R.rng); o.push({ id: 'ranks', label: 'Refine', give: [{ t: 'ranks', fam: id, n: 2 }] }); }
    const evos = U.eligibleEvos(R); if (evos.length) { const e = pick(evos, R.rng); o.push({ id: 'evo', label: 'Evolve', give: [{ t: 'evo', id: e.id }] }); }
    else { const near = U.evos.find(e => !R.evo[e.id] && e.needs.some(k => R.upg[k])); if (near) { const miss = near.needs.find(k => (R.upg[k] || 0) < (R.M.evoRank || 3)); if (miss) o.push({ id: 'toward', label: `Work toward ${near.name}`, give: [{ t: 'ranks', fam: miss, n: 2 }] }); } }
    return o.map(finish);
  }
  /* ---------------- events: every option is give/take data (see EFFECTS above) ---------------- */
  const curseFor = (R, n = 1) => shuffle(IB.Curses.offerable(R), R.rng).slice(0, n);
  const LEAVE = label => ({ label, give: [], take: [] });
  const EVENTS = [
    { id: 'reliquary', w: .3, name: 'The Reliquary', text: 'Three relics. Take one, free.', ok: () => true,
      choices: R => IB.Relics.offer(R, 3).map(id => ({ label: 'Take it', give: [{ t: 'relic', id }] })) },
    { id: 'wager', name: 'The Wager', text: 'Bet blood on fortune.', ok: R => R.lives >= 2,
      choices(R) { const [a, b] = IB.Relics.offer(R, 2, true); return [{ label: 'Bet a life', give: [{ t: 'relic', id: a }, { t: 'relic', id: b }], take: [{ t: 'lives', n: -1 }] }, { label: 'Walk away', give: [{ t: 'scrap', n: 6 }] }]; } },
    { id: 'exchange', name: 'The Foundry Exchange', text: 'Melt one upgrade into another.', ok: R => Object.keys(R.upg).length >= 2,
      choices(R) { const own = shuffle(Object.keys(R.upg), R.rng), out = [];
        for (let i = 0; i + 1 < own.length && out.length < 2; i += 2) { const a = own[i], b = own[i + 1]; out.push({ label: 'Reforge', give: [{ t: 'ranks', fam: b, n: Math.ceil(R.upg[a] * .75) + 1 }], take: [{ t: 'lose', fam: a }] }); }
        return out.concat([LEAVE('Leave')]); } },
    { id: 'experiment', name: 'The Unstable Experiment', text: 'Safe, or loud.', ok: R => Object.keys(R.upg).length >= 1 && IB.Curses.offerable(R).length > 0,
      choices(R) { const a = pick(Object.keys(R.upg), R.rng), b = pick(U.list.filter(u => !u.needs || u.needs(R)), R.rng), [c] = curseFor(R);
        return [{ label: 'Play it safe', give: [{ t: 'ranks', fam: a, n: 1 }] }, { label: 'Go big', give: [{ t: 'ranks', fam: b.id, n: 3 }], take: [{ t: 'curse', id: c.id }] }]; } },
    { id: 'contract', name: 'The Power Contract', text: 'Power, for a curse.', ok: R => IB.Curses.offerable(R).length > 0,
      choices: R => curseFor(R, 2).map(c => ({ label: 'Sign', give: [{ t: 'dmg', pct: 20 }], take: [{ t: 'curse', id: c.id }] })).concat([LEAVE('Decline')]) },
    { id: 'trial', name: 'The Time Trial', text: 'Beat the clock.', ok: () => true,
      choices: () => [{ label: 'Accept', cond: 'clear the next level before game speed reaches Dangerous (×1.6)', give: [{ t: 'pointsBonus', pct: 150 }], take: [{ t: 'elite' }], arm: R => { R.trial = true; } }, LEAVE('Decline')] },
    { id: 'salvage', name: 'The Salvage Merchant', text: 'Trade resources for parts.', ok: R => Object.keys(R.upg).length >= 1 && (R.energy >= 16 || R.scrap >= 12),
      choices(R) { const id = pick(Object.keys(R.upg), R.rng), o = [];
        if (R.energy >= 16) o.push({ label: 'Sell energy', give: [{ t: 'scrap', n: Math.floor(R.energy / 8) }], take: [{ t: 'sellEnergy' }] });
        o.push({ label: 'Buy parts', give: [{ t: 'ranks', fam: id, n: 2 }], take: [{ t: 'scrap', n: -12 }] });
        return o.concat([LEAVE('Leave')]); } },
    { id: 'siege', name: 'The Siege Challenge', text: 'A bigger wall, a bigger reward.', ok: () => true,
      choices: () => [{ label: 'Accept', give: [{ t: 'drafts', n: 2 }], take: [{ t: 'siege' }] }, LEAVE('Decline')] },
    { id: 'altar', name: 'The Cursed Altar', text: 'Pay in blood or in curses.', ok: R => IB.Curses.offerable(R).length > 0 || (R.curses.length && R.lives > 1),
      choices(R) { const out = [];
        if (R.curses.length && R.lives > 1) out.push({ label: 'Blood price', give: [{ t: 'lift', id: R.curses[0] }], take: [{ t: 'lives', n: -1 }] });
        const [c] = curseFor(R), own = Object.keys(R.upg);
        if (c && own.length) { const id = own.sort((a, b) => R.upg[a] - R.upg[b])[0]; out.push({ label: 'Make an offering', give: [{ t: 'ranks', fam: id, n: 3 }], take: [{ t: 'curse', id: c.id }] }); }
        return out.concat([LEAVE('Walk away')]); } },
    { id: 'wheel', name: 'The Gambler’s Wheel', text: 'Half gold, half rust.', ok: R => IB.Curses.offerable(R).length > 0,
      choices(R) { const [a, b] = IB.Relics.offer(R, 2), [c] = curseFor(R);
        return [{ label: 'Spin', outcomes: [{ p: .5, give: [{ t: 'relic', id: a }, { t: 'relic', id: b }], say: 'You won: two relics.' }, { p: .5, take: [{ t: 'curse', id: c.id }, { t: 'halfScrap' }], say: `You lost: ${c.name}, and half your scrap.` }] }, LEAVE('Walk away')]; } },
    { id: 'hunt', name: 'The Hunt', text: 'A marked machine waits ahead.', ok: () => true,
      choices(R) { const id = IB.Relics.roll(R);
        return [{ label: 'Take the contract', cond: 'clear the next level without losing a life', give: [{ t: 'relic', id, when: 'after' }, { t: 'scrap', n: 15, when: 'after' }], take: [{ t: 'elite' }], arm: R => { R.hunt = id; } }, LEAVE('Pass')]; } },
  ];
  for (const e of EVENTS) { const ch = e.choices; e.choices = R => ch(R).map(finish); }
  function rollEvent(R) { const c = EVENTS.filter(e => e.ok(R)); let t = 0; for (const e of c) t += e.w || 1; let x = R.rng() * t; for (const e of c) { x -= e.w || 1; if (x <= 0) return e; } return c[c.length - 1]; }
  /** Sometimes an event also has a relic lying around: usually guarded or for sale, rarely free, often absent. */
  function relicOption(R) {
    const id = IB.Relics.roll(R), x = R.rng(), give = [{ t: 'relic', id }];
    if (x < .1) return finish({ label: 'Take the loose relic', give });
    if (x < .25) return finish({ label: 'Take the guarded relic', give, take: [{ t: 'elite' }] });
    if (x < .4) return finish({ label: 'Buy the relic', give, take: [{ t: 'scrap', n: -20 }] });
    return null;
  }
  return { FX, describe, NODES, options, merchant, buyItem, recovery, vault, EVENTS, rollEvent, relicOption };
})();

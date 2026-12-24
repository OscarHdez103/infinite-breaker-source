/* Between levels: route choices, merchants, recovery stations, research vaults and events.
   Every choice is a real trade-off; nothing here is a free strict upgrade. */
IB.Route = (() => {
  const S = IB.Sim, U = IB.Upgrades, { pick, shuffle, fmt } = IB.U, C = IB.CFG;
  const NODES = {
    battle: { name: 'Battle', icon: 'flag', text: 'A normal level.', pros: ['Upgrade draft'], cons: [] },
    elite: { name: 'Elite', icon: 'horns', text: 'A tougher level.', pros: ['2.5× points', '+1 draft choice'], cons: ['+80% brick health', 'More armor & enemies'] },
    treasure: { name: 'Treasure', icon: 'treasure', text: 'A wall of gold bricks.', pros: ['Lots of points'], cons: ['No draft after'] },
    merchant: { name: 'Merchant', icon: 'coin', text: 'Shop, then a battle.', pros: ['Ranks, new upgrades and relics for scrap', 'Sell upgrades'], cons: [] },
    event: { name: 'Event', icon: 'dice', text: 'A choice, then a battle.', pros: ['Always offers a free relic (lasts the whole run)', 'Or a stronger gamble', 'Then a normal battle + draft'], cons: [] },
    recovery: { name: 'Recovery', icon: 'reconstruct', text: 'Rest stop, then a battle.', pros: ['Life, curse removal, nets or energy'], cons: [] },
    vault: { name: 'Research vault', icon: 'flask', text: 'Study, then a battle.', pros: ['New family, +2 ranks or an evolution'], cons: [] },
    boss: { name: 'Boss', icon: 'crown', text: 'A machine with its own rules.', pros: ['Big points', 'Extra draft'], cons: ['Very tough'] },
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
    for (const rid of IB.Relics.offer(R, 2)) items.push({ kind: 'relic', relic: rid, cost: 14 });
    for (const id of owned.slice(0, 6)) items.push({ kind: 'sell', id, gain: Math.round(5 * R.upg[id]) });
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
    if (!R.curses.includes('blood') && R.lives < C.maxLives) o.push({ id: 'life', label: 'Restore a life', gain: '+1 life', apply: R => { R.lives++; } });
    if (R.curses.length) o.push({ id: 'uncurse', label: `Lift ${IB.Curses.byId[R.curses[0]].name}`, gain: 'Curse removed', apply: R => IB.Curses.remove(R, R.curses[0]) });
    o.push({ id: 'nets', label: 'Reinforce', gain: '+2 safety nets next level', apply: R => { R.bonusNet = (R.bonusNet || 0) + 2; } });
    o.push({ id: 'charge', label: 'Recharge', gain: 'Full energy, abilities ready', apply: R => { R.energy = R.M.energyCap; for (const a of R.abilities) a.cd = 0; } });
    return o;
  }
  function vault(R) {
    const o = [];
    const fresh = U.draft(R, 8).filter(c => c.kind === 'new').slice(0, 1)[0];
    if (fresh) o.push({ id: 'new', label: U.byId[fresh.id].name, fam: fresh.id, gain: 'New upgrade family', apply: R => U.take(R, fresh) });
    const own = Object.keys(R.upg); if (own.length) { const id = pick(own, R.rng); o.push({ id: 'ranks', label: U.byId[id].name, fam: id, gain: '+2 ranks', apply: R => S.addUpgrade(R, id, 2) }); }
    const evos = U.eligibleEvos(R); if (evos.length) { const e = pick(evos, R.rng); o.push({ id: 'evo', label: e.name, evo: e.id, gain: 'Evolution', apply: R => U.take(R, { kind: 'evo', id: e.id }) }); }
    else { const near = U.evos.find(e => !R.evo[e.id] && e.needs.some(k => R.upg[k])); if (near) { const miss = near.needs.find(k => (R.upg[k] || 0) < 3); o.push({ id: 'toward', label: U.byId[miss].name, fam: miss, gain: `+2 ranks (toward ${near.name})`, apply: R => S.addUpgrade(R, miss, 2) }); } }
    return o;
  }
  /* ---------------- events ---------------- */
  const EVENTS = [
    { id: 'reliquary', name: 'The Reliquary', text: 'Three relics. Take one.', ok: () => true,
      choices(R) { return IB.Relics.offer(R, 3).map(id => ({ label: IB.Relics.byId[id].name, relic: id, gain: IB.Relics.byId[id].text + ' (whole run)', apply: R => IB.Relics.add(R, id) })); } },
    { id: 'wager', name: 'The Wager', text: 'Bet blood on fortune.', ok: R => R.lives >= 2,
      choices(R) { const [a, b] = IB.Relics.offer(R, 2); return [{ label: 'Bet a life', gain: `Relics: ${IB.Relics.byId[a].name} + ${IB.Relics.byId[b].name}`, cost: '1 life', apply: R => { R.lives--; IB.Relics.add(R, a); IB.Relics.add(R, b); } },
        { label: 'Walk away', gain: '+6 scrap', apply: R => { R.scrap += 6; } }]; } },
    { id: 'exchange', name: 'The Foundry Exchange', text: 'Melt one upgrade into another.', ok: R => Object.keys(R.upg).length >= 2,
      choices(R) { const own = shuffle(Object.keys(R.upg), R.rng); const out = [];
        for (let i = 0; i + 1 < own.length && out.length < 2; i += 2) { const a = own[i], b = own[i + 1], gain = Math.ceil(R.upg[a] * .75) + 1;
          out.push({ label: 'Reforge', gain: `${U.byId[b].name} +${gain} ranks`, cost: `Lose ${U.byId[a].name} (rank ${R.upg[a]})`, apply: R => { S.removeUpgrade(R, a); S.addUpgrade(R, b, gain); } }); }
        return out; } },
    { id: 'experiment', name: 'The Unstable Experiment', text: 'Safe, or loud.', ok: R => Object.keys(R.upg).length >= 1,
      choices(R) { const own = Object.keys(R.upg), a = pick(own, R.rng), all = U.list.filter(u => !u.needs || u.needs(R)), b = pick(all, R.rng), curse = pick(IB.Curses.list.filter(c => !R.curses.includes(c.id)), R.rng);
        return [{ label: 'Play it safe', gain: `${U.byId[a].name} +1`, apply: R => S.addUpgrade(R, a, 1) },
          { label: 'Go big', gain: `${b.name} +3`, cost: `Curse: ${curse.name} — ${curse.text}`, apply: R => { S.addUpgrade(R, b.id, 3); IB.Curses.add(R, curse.id); } }]; } },
    { id: 'contract', name: 'The Power Contract', text: 'Power for a curse.', ok: () => true,
      choices(R) { const cs = shuffle(IB.Curses.list.filter(c => !R.curses.includes(c.id)), R.rng).slice(0, 2);
        return cs.map(c => ({ label: `Sign: ${c.name}`, gain: `+20% damage · +${Math.round(c.pts * 100 * (1 + R.M.risk))}% points`, cost: `Curse: ${c.text}`, apply: R => { R.contract = (R.contract || 0) + 1; IB.Curses.add(R, c.id); } }))
          .concat([{ label: 'Decline', apply: () => {} }]); } },
    { id: 'trial', name: 'The Time Trial', text: 'Beat the clock for a big bonus.', ok: () => true,
      choices(R) { return [{ label: 'Accept', gain: '+150% level points if cleared before Dangerous speed', cost: 'Next level is Elite', apply: R => { R.trial = true; R.nextLevel.kind = 'elite'; } },
        { label: 'Decline', apply: () => {} }]; } },
    { id: 'salvage', name: 'The Salvage Merchant', text: 'Trade resources for parts.', ok: R => Object.keys(R.upg).length >= 1,
      choices(R) { const own = Object.keys(R.upg), id = pick(own, R.rng);
        return [{ label: 'Sell energy', gain: `+${Math.floor(R.energy / 8)} scrap`, cost: 'All energy', apply: R => { R.scrap += Math.floor(R.energy / 8); R.energy = 0; } },
          { label: 'Buy parts', gain: `${U.byId[id].name} +2`, cost: '12 scrap', can: R => R.scrap >= 12, apply: R => { R.scrap -= 12; S.addUpgrade(R, id, 2); } },
          { label: 'Leave', apply: () => {} }]; } },
    { id: 'siege', name: 'The Siege Challenge', text: 'A tougher wall for double drafts.', ok: () => true,
      choices(R) { return [{ label: 'Accept', gain: 'Two drafts after', cost: 'Tougher level, +20% bricks', apply: R => { R.nextLevel.kind = 'siege'; R.bonusDraft = (R.bonusDraft || 0) + 1; } },
        { label: 'Decline', apply: () => {} }]; } },
    { id: 'altar', name: 'The Cursed Altar', text: 'Pay in blood or in curses.', ok: () => true,
      choices(R) { const out = [];
        if (R.curses.length && R.lives > 1) out.push({ label: 'Blood price', gain: `Lift ${IB.Curses.byId[R.curses[0]].name}`, cost: '1 life', apply: R => { R.lives--; IB.Curses.remove(R, R.curses[0]); } });
        const c = pick(IB.Curses.list.filter(x => !R.curses.includes(x.id)), R.rng), own = Object.keys(R.upg);
        if (own.length) { const id = own.sort((a, b) => R.upg[a] - R.upg[b])[0]; out.push({ label: 'Make an offering', gain: `${U.byId[id].name} +3`, cost: `Curse: ${c.name} — ${c.text}`, apply: R => { IB.Curses.add(R, c.id); S.addUpgrade(R, id, 3); } }); }
        out.push({ label: 'Walk away', apply: () => {} }); return out; } },
  ];
  function rollEvent(R) { const c = EVENTS.filter(e => e.ok(R)); return pick(c, R.rng); }
  return { NODES, options, merchant, buyItem, recovery, vault, EVENTS, rollEvent };
})();

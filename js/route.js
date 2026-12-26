/* Between levels: route choices, merchants, recovery stations, research vaults and events.
   Every choice is a real trade-off; nothing here is a free strict upgrade. */
IB.Route = (() => {
  const S = IB.Sim, U = IB.Upgrades, { pick, shuffle, fmt } = IB.U, C = IB.CFG;
  /* What each route stop gives. A "draft" = the screen after a level where you pick 1 upgrade card out of 3. */
  const NODES = {
    battle: { name: 'Battle', icon: 'flag', text: 'A normal level.', pros: ['After it: 1 draft (pick 1 of 3 upgrade cards), same as most stops'], cons: ['No bonus — the safe default'] },
    elite: { name: 'Elite', icon: 'horns', text: 'A tougher level.', pros: ['This level gives 2.5× points', 'Its draft shows 4 cards instead of 3'], cons: ['This level only: +80% brick health', 'This level only: more armor and enemies'] },
    treasure: { name: 'Treasure', icon: 'treasure', text: 'A wall of gold bricks.', pros: ['This level is full of gold bricks: lots of points'], cons: ['No draft after it (no new upgrade)'] },
    merchant: { name: 'Merchant', icon: 'coin', text: 'Shop first, then a normal level.', pros: ['Spend scrap: ranks, new upgrades, relics, lift a curse', 'Sell upgrades you don’t want for scrap', 'Then a normal level + its draft'], cons: [] },
    event: { name: 'Event', icon: 'dice', text: 'A choice first, then a normal level.', pros: ['A choice: relics, ranks or big bonuses', 'Then a normal level + its draft'], cons: ['Most options cost something: a life, a curse or a tougher next level'] },
    recovery: { name: 'Recovery', icon: 'reconstruct', text: 'Rest stop first, then a normal level.', pros: ['Choose one: +1 life, lift a curse, safety nets or energy', 'Then a normal level + its draft'], cons: [] },
    vault: { name: 'Research vault', icon: 'flask', text: 'Study first, then a normal level.', pros: ['Choose one: a new upgrade, +2 ranks, or an evolution', 'Then a normal level + its draft'], cons: [] },
    boss: { name: 'Boss', icon: 'crown', text: 'A machine with its own rules.', pros: ['Big points and a relic', '2 drafts after it (you pick 2 upgrades)'], cons: ['Very tough (this level only)'] },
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
    if (!R.curses.includes('blood') && R.lives < C.maxLives) o.push({ id: 'life', label: 'Restore a life', gain: '+1 life', gw: 'now', apply: R => { R.lives++; } });
    if (R.curses.length) o.push({ id: 'uncurse', label: `Lift ${IB.Curses.byId[R.curses[0]].name}`, gain: `Removes the curse: ${IB.Curses.byId[R.curses[0]].text}`, gw: 'now', refs: [{ curse: R.curses[0], lift: true }], apply: R => IB.Curses.remove(R, R.curses[0]) });
    o.push({ id: 'nets', label: 'Reinforce', gain: '+2 safety-net charges for the next level', gw: 'next', apply: R => { R.bonusNet = (R.bonusNet || 0) + 2; } });
    o.push({ id: 'charge', label: 'Recharge', gain: 'Energy bar filled and every ability ready to use', gw: 'now', apply: R => { R.energy = R.M.energyCap; for (const a of R.abilities) a.cd = 0; } });
    return o;
  }
  function vault(R) {
    const o = [];
    const fresh = U.draft(R, 8).filter(c => c.kind === 'new').slice(0, 1)[0];
    if (fresh) o.push({ id: 'new', label: U.byId[fresh.id].name, fam: fresh.id, gain: 'A new upgrade for your build (rank 1)', gw: 'run', apply: R => U.take(R, fresh) });
    const own = Object.keys(R.upg); if (own.length) { const id = pick(own, R.rng); o.push({ id: 'ranks', label: U.byId[id].name, fam: id, gain: '+2 ranks to an upgrade you own', gw: 'run', apply: R => S.addUpgrade(R, id, 2) }); }
    const evos = U.eligibleEvos(R); if (evos.length) { const e = pick(evos, R.rng); o.push({ id: 'evo', label: e.name, evo: e.id, gain: 'Evolution: a free extra power for two upgrades you own', gw: 'run', apply: R => U.take(R, { kind: 'evo', id: e.id }) }); }
    else { const near = U.evos.find(e => !R.evo[e.id] && e.needs.some(k => R.upg[k])); if (near) { const miss = near.needs.find(k => (R.upg[k] || 0) < 3); o.push({ id: 'toward', label: U.byId[miss].name, fam: miss, gain: `+2 ranks (toward the ${near.name} evolution)`, gw: 'run', apply: R => S.addUpgrade(R, miss, 2) }); } }
    return o;
  }
  /* ---------------- events ----------------
     Every option says what it gives, what it costs and WHEN each part happens:
     'now' (applied immediately), 'next' (the next level only) or 'run' (the rest of the run).
     refs list the upgrades, curses and relics involved so the screen can explain each one. */
  const curseFor = (R, n = 1) => shuffle(IB.Curses.offerable(R), R.rng).slice(0, n);
  const cText = c => `Curse: ${c.name} — ${c.text}`;
  const EVENTS = [
    { id: 'reliquary', w: .3, name: 'The Reliquary', text: 'Three relics on an altar. Take one, free.', ok: () => true,
      choices(R) { return IB.Relics.offer(R, 3).map(id => ({ label: IB.Relics.byId[id].name, relic: id, gain: IB.Relics.byId[id].text, gw: 'run', refs: [{ relic: id }], apply: R => IB.Relics.add(R, id) })); } },
    { id: 'wager', name: 'The Wager', text: 'Bet blood on fortune.', ok: R => R.lives >= 2,
      choices(R) { const [a, b] = IB.Relics.offer(R, 2, true); return [{ label: 'Bet a life', gain: `Relics: ${IB.Relics.byId[a].name} + ${IB.Relics.byId[b].name}`, gw: 'run', cost: '−1 life', cw: 'now', refs: [{ relic: a }, { relic: b }], apply: R => { R.lives--; IB.Relics.add(R, a); IB.Relics.add(R, b); } },
        { label: 'Walk away', gain: '+6 scrap', gw: 'now', apply: R => { R.scrap += 6; } }]; } },
    { id: 'exchange', name: 'The Foundry Exchange', text: 'Melt one upgrade into another.', ok: R => Object.keys(R.upg).length >= 2,
      choices(R) { const own = shuffle(Object.keys(R.upg), R.rng); const out = [];
        for (let i = 0; i + 1 < own.length && out.length < 2; i += 2) { const a = own[i], b = own[i + 1], gain = Math.ceil(R.upg[a] * .75) + 1;
          out.push({ label: `Reforge into ${U.byId[b].name}`, gain: `${U.byId[b].name} +${gain} ranks`, gw: 'now', cost: `Lose ${U.byId[a].name} (all ${R.upg[a]} ranks)`, cw: 'now', refs: [{ fam: b, add: gain }, { fam: a, lose: true }], apply: R => { S.removeUpgrade(R, a); S.addUpgrade(R, b, gain); } }); }
        return out.concat([{ label: 'Leave', apply: () => {} }]); } },
    { id: 'experiment', name: 'The Unstable Experiment', text: 'Safe, or loud.', ok: R => Object.keys(R.upg).length >= 1 && IB.Curses.offerable(R).length > 0,
      choices(R) { const own = Object.keys(R.upg), a = pick(own, R.rng), all = U.list.filter(u => !u.needs || u.needs(R)), b = pick(all, R.rng), [curse] = curseFor(R);
        return [{ label: 'Play it safe', gain: `${U.byId[a].name} +1 rank`, gw: 'now', refs: [{ fam: a, add: 1 }], apply: R => S.addUpgrade(R, a, 1) },
          { label: 'Go big', gain: `${b.name} +3 ranks`, gw: 'now', cost: cText(curse), cw: 'run', refs: [{ fam: b.id, add: 3 }, { curse: curse.id }], apply: R => { S.addUpgrade(R, b.id, 3); IB.Curses.add(R, curse.id); } }]; } },
    { id: 'contract', name: 'The Power Contract', text: 'Power for a curse.', ok: R => IB.Curses.offerable(R).length > 0,
      choices(R) { return curseFor(R, 2).map(c => ({ label: `Sign: ${c.name}`, gain: `+20% damage · +${Math.round(c.pts * 100 * (1 + R.M.risk))}% points`, gw: 'run', cost: cText(c), cw: 'run', refs: [{ curse: c.id }], apply: R => { R.contract = (R.contract || 0) + 1; IB.Curses.add(R, c.id); S.rebuildHooks(R); } }))
          .concat([{ label: 'Decline', apply: () => {} }]); } },
    { id: 'trial', name: 'The Time Trial', text: 'Beat the clock for a big bonus.', ok: () => true,
      choices(R) { return [{ label: 'Accept', gain: '+150% of that level’s points if you clear it before game speed reaches Dangerous (×1.6)', gw: 'next', cost: 'That level only: an Elite (+80% brick health, more armor and enemies)', cw: 'next', apply: R => { R.trial = true; R.nextLevel.kind = 'elite'; } },
        { label: 'Decline', apply: () => {} }]; } },
    { id: 'salvage', name: 'The Salvage Merchant', text: 'Trade resources for parts.', ok: R => Object.keys(R.upg).length >= 1 && (R.energy >= 16 || R.scrap >= 12),
      choices(R) { const own = Object.keys(R.upg), id = pick(own, R.rng), o = [];
        if (R.energy >= 16) o.push({ label: 'Sell energy', gain: `+${Math.floor(R.energy / 8)} scrap`, gw: 'now', cost: `All ${Math.floor(R.energy)} energy (you start the next level empty)`, cw: 'now', apply: R => { R.scrap += Math.floor(R.energy / 8); R.energy = 0; R.noLevelEnergy = true; } });
        o.push({ label: 'Buy parts', gain: `${U.byId[id].name} +2 ranks`, gw: 'now', cost: '12 scrap', cw: 'now', can: R => R.scrap >= 12, refs: [{ fam: id, add: 2 }], apply: R => { R.scrap -= 12; S.addUpgrade(R, id, 2); } });
        return o.concat([{ label: 'Leave', apply: () => {} }]); } },
    { id: 'siege', name: 'The Siege Challenge', text: 'A tougher wall for a double draft.', ok: () => true,
      choices(R) { return [{ label: 'Accept', gain: 'After that level: 2 drafts instead of 1, so you pick 2 upgrades (each from its own set of cards)', gw: 'next', cost: 'That level only: a siege, with elite brick health (+80%) and 20% more bricks', cw: 'next', apply: R => { R.nextLevel.kind = 'siege'; R.bonusDraft = (R.bonusDraft || 0) + 1; } },
        { label: 'Decline', apply: () => {} }]; } },
    { id: 'altar', name: 'The Cursed Altar', text: 'Pay in blood or in curses.', ok: R => IB.Curses.offerable(R).length > 0 || (R.curses.length && R.lives > 1),
      choices(R) { const out = [];
        if (R.curses.length && R.lives > 1) out.push({ label: 'Blood price', gain: `Lift ${IB.Curses.byId[R.curses[0]].name}`, gw: 'now', cost: '−1 life', cw: 'now', refs: [{ curse: R.curses[0], lift: true }], apply: R => { R.lives--; IB.Curses.remove(R, R.curses[0]); } });
        const [c] = curseFor(R), own = Object.keys(R.upg);
        if (c && own.length) { const id = own.sort((a, b) => R.upg[a] - R.upg[b])[0]; out.push({ label: 'Make an offering', gain: `${U.byId[id].name} +3 ranks`, gw: 'now', cost: cText(c), cw: 'run', refs: [{ fam: id, add: 3 }, { curse: c.id }], apply: R => { IB.Curses.add(R, c.id); S.addUpgrade(R, id, 3); } }); }
        out.push({ label: 'Walk away', apply: () => {} }); return out; } },
    { id: 'wheel', name: 'The Gambler’s Wheel', text: 'Half the wheel is gold. Half is rust.', ok: R => IB.Curses.offerable(R).length > 0,
      choices(R) { const [a, b] = IB.Relics.offer(R, 2), [c] = curseFor(R);
        return [{ label: 'Spin', gain: `50%: two relics (${IB.Relics.byId[a].name} + ${IB.Relics.byId[b].name})`, gw: 'run', cost: `50%: ${cText(c)} and lose half your scrap`, cw: 'run', refs: [{ relic: a }, { relic: b }, { curse: c.id }],
          apply: R => { if (R.rng() < .5) { IB.Relics.add(R, a); IB.Relics.add(R, b); R.lastEvent = 'You won: two relics.'; } else { IB.Curses.add(R, c.id); R.scrap = Math.floor(R.scrap / 2); R.lastEvent = `You lost: ${c.name}, half your scrap gone.`; } } },
          { label: 'Walk away', apply: () => {} }]; } },
    { id: 'hunt', name: 'The Hunt', text: 'A marked machine waits ahead.', ok: () => true,
      choices(R) { const id = IB.Relics.roll(R);
        return [{ label: 'Take the contract', gain: `Clear it without losing a life: relic ${IB.Relics.byId[id].name} and +15 scrap`, gw: 'next', cost: 'That level only: an Elite (+80% brick health). Lose a life there and you get nothing', cw: 'next', refs: [{ relic: id }],
          apply: R => { R.hunt = id; R.nextLevel.kind = 'elite'; } },
          { label: 'Pass', apply: () => {} }]; } },
  ];
  function rollEvent(R) { const c = EVENTS.filter(e => e.ok(R)); let t = 0; for (const e of c) t += e.w || 1; let x = R.rng() * t; for (const e of c) { x -= e.w || 1; if (x <= 0) return e; } return c[c.length - 1]; }
  /** Sometimes an event also leaves a relic lying around. Usually it is guarded or costs something; only occasionally is it free. */
  function relicOption(R) {
    const id = IB.Relics.roll(R), d = IB.Relics.byId[id], x = R.rng(), base = { relic: id, gain: `${d.name}: ${d.text}`, gw: 'run', refs: [{ relic: id }] };
    if (x < .1) return Object.assign(base, { label: 'Take the unguarded relic', apply: R => IB.Relics.add(R, id) });
    if (x < .25) return Object.assign(base, { label: 'Take the guarded relic', cost: 'Next level only: an Elite (+80% brick health, more armor and enemies)', cw: 'next', apply: R => { IB.Relics.add(R, id); R.nextLevel.kind = R.nextLevel.kind === 'siege' ? 'siege' : 'elite'; } });
    if (x < .4) return Object.assign(base, { label: 'Buy the relic', cost: '20 scrap', cw: 'now', can: R => R.scrap >= 20, apply: R => { R.scrap -= 20; IB.Relics.add(R, id); } });
    return null;   // no relic this time
  }
  return { NODES, options, merchant, buyItem, recovery, vault, EVENTS, rollEvent, relicOption };
})();

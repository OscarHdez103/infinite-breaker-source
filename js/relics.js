/* Relics: rare pickups that last for the whole run and stack. They fall as gold hexagons, come from bosses,
   strongboxes, events and merchants. Each copy adds the effect again. Relics use the same hooks as upgrades. */
IB.Relics = (() => {
  const S = IB.Sim, St = () => IB.Status;
  const L = [
    { id: 'steelcore', cap: 10, name: 'Steel Core', icon: 'hammer', text: '+12% all damage.', hooks: { mods(R, c, m) { m.dmg *= 1 + .12 * c; } } },
    { id: 'wideframe', cap: 5, name: 'Wide Frame', icon: 'width', text: 'Paddle +18 px wider.', hooks: { mods(R, c, m) { m.paddleW += 18 * c; } } },
    { id: 'sparenet', cap: 3, name: 'Spare Net', icon: 'net', text: '+1 safety net every level.', hooks: { mods(R, c, m) { m.netMax += c; } } },
    { id: 'luckycoin', cap: 5, name: 'Lucky Coin', icon: 'clover', text: '+20% good pickups.', hooks: { mods(R, c, m) { m.pickupGood *= 1 + .2 * c; } } },
    { id: 'cell', cap: 8, name: 'Spare Cell', icon: 'battery2', text: '+25 energy capacity.', hooks: { mods(R, c, m) { m.energyCap = (m.energyCap || 0) + 25 * c; } } },
    { id: 'lens', cap: 5, name: 'Focus Lens', icon: 'crosshair', text: '+5% crit chance.', hooks: { mods(R, c, m) { m.crit += .05 * c; } } },
    { id: 'sandtimer', cap: 5, name: 'Sand Timer', icon: 'hourglass', text: 'Game speed rises 8% slower.', hooks: { mods(R, c, m) { m.escal *= .92 ** c; } } },
    { id: 'ember', cap: 5, name: 'Ember Stone', icon: 'combustion', text: 'Direct hits add 10 heat (100 heat = burning).', hooks: { hit(R, c, ev) { if (ev.direct && ev.t.alive) St().apply(R, ev.t, 'heat', 10 * c, { src: 'ember' }); } } },
    { id: 'frostgem', cap: 5, name: 'Frost Gem', icon: 'frost', text: 'Direct hits add 10 chill (100 chill = frozen).', hooks: { hit(R, c, ev) { if (ev.direct && ev.t.alive) St().apply(R, ev.t, 'chill', 10 * c, { src: 'frostgem' }); } } },
    { id: 'venom', cap: 5, name: 'Venom Vial', icon: 'poison', text: 'Direct hits add poison (5% ball damage per second, stacks).', hooks: { hit(R, c, ev) { if (ev.direct && ev.t.alive) St().apply(R, ev.t, 'poison', .05 * c, { src: 'venom' }); } } },
    { id: 'goldtooth', cap: 10, name: 'Gold Tooth', icon: 'coin', text: '+12% points.', hooks: { mods(R, c, m) { m.pointBonus += .12 * c; } } },
    { id: 'dynamo', cap: 5, name: 'Dynamo', icon: 'bolt', text: '+20% energy gained.', hooks: { mods(R, c, m) { m.energy *= 1 + .2 * c; } } },
    { id: 'twinshot', cap: 5, name: 'Twin Shot', icon: 'replication', text: 'Every 8th paddle rebound (−1 per extra copy, min 3) splits off an extra ball.',
      hooks: { paddle(R, c, ev) { R.counters.twin = (R.counters.twin || 0) + 1; if (R.counters.twin >= Math.max(3, 9 - c)) { R.counters.twin = 0; const b = ev.ball; S.spawnBall(R, b.x, b.y - 10, { power: b.power * .6, vx: -b.vx * .6, vy: b.vy }); } } } },
    { id: 'scraphook', cap: 5, name: 'Scrap Hook', icon: 'cog', text: '+1 scrap every 8 kills.', hooks: { kill(R, c, ev) { if (ev.deep) return; R.counters.hook = (R.counters.hook || 0) + c; if (R.counters.hook >= 8) { R.counters.hook = 0; R.scrap += 1; } } } },
    { id: 'lodestone', cap: 3, name: 'Lodestone', icon: 'magnet', text: 'Good pickups drift toward your paddle.', hooks: { mods(R, c, m) { m.pickupPull = (m.pickupPull || 0) + c; } } },
    { id: 'heart', name: 'Spare Heart', icon: 'reconstruct', text: '+1 life right away (instant, not stacking).', instant: true, apply(R) { R.lives = Math.min(IB.CFG.maxLives, R.lives + 1); } },
  ];
  const byId = {}; for (const r of L) byId[r.id] = r;
  /** Copies beyond a relic's cap still count: each adds +3% damage (via the 'overflow' pseudo-relic in sim.rebuildHooks). */
  const effective = (id, c) => Math.min(c, byId[id].cap || c);
  const overflow = R => { let n = 0; for (const id in R.relics) n += Math.max(0, R.relics[id] - (byId[id].cap || Infinity)); return n; };
  /** Register every relic as a falling pickup (id `r_<relic>`), so collect/render/UI treat them uniformly. */
  for (const r of L) {
    const p = { id: 'r_' + r.id, relic: r.id, good: true, name: r.name, text: r.text + ' Lasts the whole run.', apply: R => add(R, r.id) };
    IB.Pickups.list.push(p); IB.Pickups.byId[p.id] = p;
  }
  function add(R, id) {
    const d = byId[id]; if (!d) return;
    if (d.instant) d.apply(R); else { R.relics[id] = (R.relics[id] || 0) + 1; S.rebuildHooks(R); }
    if (R.save) (R.save.discovered ||= {})['relic:' + id] = true;
    IB.Bus.emit('relic', { id });
  }
  const roll = R => IB.U.pick(L, R.rng).id;
  /** Three different relics to choose from (events, bosses, merchants). */
  const offer = (R, n = 3) => IB.U.shuffle(L.slice(), R.rng).slice(0, n).map(r => r.id);
  return { list: L, byId, add, roll, offer, effective, overflow };
})();

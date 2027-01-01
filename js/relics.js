/* Relics: rare pickups that last for the whole run and stack. They fall as gold hexagons, come from bosses,
   strongboxes, events and merchants. Each copy adds the effect again. Relics use the same hooks as upgrades. */
IB.Relics = (() => {
  const S = IB.Sim, St = () => IB.Status;
  const L = [
    { id: 'steelcore', cap: 10, name: 'Steel Core', icon: 'hammer', text: '+12% all damage.', hooks: { mods(R, c, m) { m.dmg *= 1 + .12 * c; } } },
    { id: 'wideframe', cap: 5, name: 'Wide Frame', icon: 'width', text: 'Paddle 12% wider.', hooks: { mods(R, c, m) { m.paddleW += 18 * c; } } },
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
    { id: 'lodestone', cap: 3, name: 'Lodestone', icon: 'magnet', text: 'Good pickups drift sideways toward your paddle as they fall (+1 magnet strength per copy).', hooks: { mods(R, c, m) { m.pickupPull = (m.pickupPull || 0) + c; } } },
    { id: 'hourglass', cap: 3, name: 'Sand Hourglass', icon: 'timebank', text: 'Game speed starts rising 6 s later in every level (+6 s per copy).', hooks: { mods(R, c, m) { m.grace = (m.grace || 0) + 6 * c; } } },
    { id: 'mirror', cap: 3, name: 'Cracked Mirror', icon: 'reflect', text: '15% of direct hits (+15% per copy) are mirrored: the brick in the mirror-image spot on the other side of the arena takes 60% of the hit.',
      hooks: { hit(R, c, ev) { if (!ev.direct || ev.src === 'mirror' || R.rng() > .15 * c) return; const mx = IB.CFG.W - ev.x, ts = S.query(R, mx - 8, ev.y - 8, mx + 8, ev.y + 8, []).filter(t => t.alive && t !== ev.t); if (!ts.length) return;
        IB.Bus.emit('arc', { x1: ev.x, y1: ev.y, x2: mx, y2: ev.y, col: 'rgba(220,230,240,.8)' }); S.damage(R, ts[0], .6 * (ev.ball ? ev.ball.power * ev.ball.next : 1), { type: 'impact', src: 'mirror', depth: 1, proc: .3 }); } } },
    { id: 'moon', cap: 2, name: 'Pocket Moon', icon: 'orbitals', text: 'A small moon circles the arena, grinding the bricks it passes (60% ball damage per touch, +60% per copy) and gently bending nearby balls.',
      hooks: { levelStart(R) { R.moon = { a: R.rng() * 7, x: 0, y: 0, t: 0 }; }, tick(R, c, dt) { const m = R.moon; if (!m) return; m.a += dt * .45; m.x = IB.CFG.W / 2 + Math.cos(m.a) * IB.CFG.W * .3; m.y = IB.CFG.H * .4 + Math.sin(m.a) * 120; m.t += dt;
        for (const b of R.balls) if (b.alive && !b.stuck && !b.held && (b.x - m.x) ** 2 + (b.y - m.y) ** 2 < 120 * 120) S.steerBall(b, m.x, m.y, .9 * dt);
        if (m.t < .25) return; m.t = 0; for (const t of S.near(R, m.x, m.y, 50)) S.damage(R, t, .6 * c, { type: 'impact', src: 'moon', depth: 1, proc: .2 }); } } },
    { id: 'ironwill', cap: 3, name: 'Iron Will', icon: 'bulwark', text: 'On your last life: +40% damage per copy.', hooks: { preHit(R, c, ev) { if (R.lives === 1) ev.raw *= 1 + .4 * c; } } },
    { id: 'spareparts', cap: 5, name: 'Spare Parts', icon: 'cog', text: 'Each extra ball you lose gives +1 scrap per copy.', hooks: { ballOut(R, c, ev) { if (!ev.ball.main && !ev.ball.ghost) R.scrap += c; } } },
    { id: 'clockheart', cap: 2, name: 'Clockwork Heart', icon: 'second', text: 'Every 30 real seconds in a level (20 s with 2 copies), +1 safety-net charge.',
      hooks: { tick(R, c) { if (R.state !== 'play') return; R.chT = (R.chT || 0) + (R.rdt || 0); if (R.chT >= (c >= 2 ? 20 : 30)) { R.chT = 0; R.net.charges = Math.min(8, R.net.charges + 1); IB.Bus.emit('net', { x: IB.CFG.W / 2 }); } } } },
    { id: 'boots', cap: 3, name: 'Rubber Boots', icon: 'grudge', text: 'Stuns are 15% shorter per copy.', hooks: { mods(R, c, m) { m.stunRes += .15 * c; } } },
    { id: 'heart', name: 'Spare Heart', icon: 'reconstruct', text: '+1 life right away (instant, not stacking).', instant: true, apply(R) { R.lives = Math.min(IB.CFG.maxLives, R.lives + 1); } },
  ];
  /* Resonance: each relic pairs with two upgrades. Owning both gives that upgrade extra effective ranks:
     resoBonus(M) = 1 + Workshop "Resonance Chamber" ranks (applied in sim.rebuildHooks; one place to tune). */
  const resoBonus = M => 1 + ((M && M.resonance) || 0);
  const PAIRS = { steelcore: ['overkill', 'monolith'], wideframe: ['bulwark', 'parry'], sparenet: ['net', 'absorption'], luckycoin: ['charm', 'bounty'], cell: ['battery', 'excess'],
    lens: ['keen', 'weakpoint'], sandtimer: ['timebank', 'race'], ember: ['combustion', 'magma'], frostgem: ['frost', 'permafrost'], venom: ['poison', 'infection'], goldtooth: ['treasure', 'midas'],
    dynamo: ['engine', 'livewire'], twinshot: ['replication', 'splitter'], scraphook: ['dividend', 'forge'], lodestone: ['magnet', 'gravity'], hourglass: ['delayed', 'plating'], mirror: ['reflect', 'echo'],
    moon: ['orbitals', 'tidal'], ironwill: ['lastball', 'bloodpact'], spareparts: ['swarm', 'conversion'], clockheart: ['reconstruct', 'streak'], boots: ['grudge', 'plating'] };
  for (const r of L) r.pairs = (PAIRS[r.id] || []).filter(f => IB.Upgrades.byId[f]);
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
    S.mark(R, 'relic', id);
    if (R.save) (R.save.discovered ||= {})['relic:' + id] = true;
    IB.Bus.emit('relic', { id });
  }
  const roll = R => IB.U.pick(L, R.rng).id;
  /** Three different relics to choose from (events, bosses, merchants). */
  const offer = (R, n = 3, noInstant) => IB.U.shuffle(L.filter(r => !noInstant || !r.instant), R.rng).slice(0, n).map(r => r.id);
  return { list: L, byId, add, roll, offer, effective, overflow, resoBonus };
})();

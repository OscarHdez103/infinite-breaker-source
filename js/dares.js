/* DARES and SHORTCUTS — optional module. Turn off with IB.Features.dares = false (core.js) and the old Pressure tiers return.
     · About every 3rd level the map offers ONE dare next to a normal level: a rule that changes how the level plays,
       1–3 flames and a prize you see beforehand. It is never the only way forward, and its bricks are always weaker.
       Clear it without losing a life = the prize, plus 50/100/200% more points from that level.
     · Shortcut: clear a level you have beaten before very fast and the map offers to skip the next one or two.
       You keep their points AND their upgrade picks, so taking it only saves time.
   Everything a run needs is in R.dare / R.rules.dare. Drawing and screens: dares_ui.js. */
IB.Dares = (() => {
  const S = IB.Sim, C = IB.CFG, add = IB.Ents.add, on = () => IB.Features.dares !== false;
  const cx = t => t.x + t.w / 2, cy = t => t.y + t.h / 2;
  const soft = (R, k) => { for (const b of R.bricks) if (!b.boss) { b.hp *= k; b.maxHp *= k; } };
  const live = R => R.bricks.filter(t => t.alive && !t.indestructible);
  const PAY = [0, .5, 1, 2], RUSH = 40, FAST = [[10, 2], [20, 1]], EVERY = 3;
  const L = [
    { id: 'descent', name: 'Falling Ceiling', flames: 1, hp: .5, icon: 'collapse', text: 'The wall sinks toward you. If it reaches the line, you lose a life. The bricks that touch it are crushed.',
      hooks: { tick(R) { const T = live(R); if (!T.length) return; const v = (C.paddle.y - 420) / 42 * (R.rdt || 0); for (const t of R.bricks) t.y += v; if (Math.max(...T.map(t => t.y + t.h)) > C.paddle.y - 110) { const line = C.paddle.y - 190; for (const t of T) if (t.y + t.h > line) { t.alive = false; IB.Bus.emit('smash', t); } for (const t of R.bricks) t.y -= 90; S.loseLife(R); } } } },
    { id: 'blackout', name: 'Lights Out', flames: 1, hp: .7, icon: 'phase', text: 'Only your balls and paddle give light. A quarter of the bricks are gold.',
      build(R) { for (const b of R.bricks) if (!b.boss && R.dareRng() < .25) gold(b); } },
    { id: 'monoliths', name: 'Eight Giants', flames: 1, hp: .3, icon: 'monolith', text: 'Eight huge blocks instead of a wall. Each one drops a good pickup when it breaks.',
      build(R) { const B = R.bricks.filter(b => !b.boss), hp = B.reduce((a, b) => a + b.hp, 0) / 8, rw = B.reduce((a, b) => a + b.reward, 0) / 8, sc = B.reduce((a, b) => a + b.scrapVal, 0) / 8, top = C.field.top + 10, n = IB.World.tall ? 2 : 4, m = 8 / n, w = (C.W - 80 - (n - 1) * 16) / n, h = IB.World.tall ? 90 : 105;
        R.bricks = Array.from({ length: 8 }, (_, i) => ({ id: i + 1, type: 'stone', x: 40 + (i % n) * (w + 16), y: top + Math.floor(i / n) * (h + 16), w, h, hp, maxHp: hp, alive: true, armor: 0, reward: rw, scrapVal: sc, row: Math.floor(i / n), col: i % n, shade: 3, noDrop: true, giant: true })); void m; },
      hooks: { kill(R, r, ev) { if (ev.t.giant) S.dropPickup(R, cx(ev.t), cy(ev.t), IB.Pickups.roll(R, true)); } } },
    { id: 'gallery', name: 'Shooting Gallery', flames: 1, hp: .65, icon: 'sentry', text: 'Every row glides sideways, each one the other way.',
      build(R) { for (const b of R.bricks) b.mover = null; },
      hooks: { tick(R, r, dt) { for (const t of R.bricks) { if (!t.alive || t.boss) continue; const span = C.W + t.w; t.x += (t.row % 2 ? -1 : 1) * (55 + (t.row % 3) * 18) * dt; if (t.x > C.W) t.x -= span; if (t.x < -t.w) t.x += span; } } } },
    { id: 'powder', name: 'Powder Room', flames: 1, hp: .75, icon: 'charges', text: 'Almost half the bricks are powder kegs. Light one and watch.',
      build(R) { for (const b of R.bricks) if (!b.boss && R.dareRng() < .45) { b.type = 'powder'; b.armor = 0; } } },
    { id: 'thieves', name: 'Thieves', flames: 1, hp: .7, icon: 'treasure', text: 'Five golden thieves hide in the wall and swap places every 4 seconds. Each carries 4 scrap.',
      build(R) { for (const b of IB.U.shuffle(R.bricks.filter(b => !b.boss), R.dareRng).slice(0, 5)) { gold(b); b.thief = true; b.scrapVal = 4; } },
      hooks: { tick(R, r, dt) { const c = R.counters; c.thief = (c.thief || 0) + dt; if (c.thief < 4) return; c.thief = 0; const T = live(R).filter(t => !t.boss), o = IB.U.shuffle(T.filter(t => !t.thief), R.rng);
        for (const t of T.filter(t => t.thief)) { const u = o.pop(); if (!u) break; IB.Bus.emit('portal', { x1: cx(t), y1: cy(t), x2: cx(u), y2: cy(u) }); for (const k of ['x', 'y', 'w', 'h', 'row', 'col', 'mover']) { const v = t[k]; t[k] = u[k]; u[k] = v; } } } } },
    { id: 'wind', name: 'Gale', flames: 1, hp: .75, icon: 'orbitals', text: 'Strong gusts blow your balls sideways and keep changing. Hits deal +50% damage.',
      hooks: { preHit(R, r, ev) { ev.raw *= 1.5; }, tick(R, r, dt) { const f = R.gust = Math.sin(R.realT * .55) + .4 * Math.sin(R.realT * 1.7); for (const b of R.balls) { if (b.stuck || b.held || b.slung) continue; const sp = Math.hypot(b.vx, b.vy); b.vx += f * 330 * dt; if (Math.abs(b.vx) > sp * .88) b.vx = Math.sign(b.vx) * sp * .88; b.vy = Math.sign(b.vy || -1) * Math.sqrt(Math.max(1, sp * sp - b.vx * b.vx)); } } } },
    { id: 'juggler', name: 'Juggler', flames: 2, hp: .7, icon: 'balls3', text: 'You start with 5 balls. The prize only counts if at least 3 are still in play at the end.',
      hooks: { mods(R, r, m) { m.extraBalls += 4; } }, won: R => R.balls.filter(b => b.alive && !b.ghost).length >= 3 },
    { id: 'rush', name: 'Heist', flames: 2, hp: .45, icon: 'race', text: `You have ${RUSH} seconds. Then the level ends, finished or not: unfinished means no prize and no upgrade pick.`,
      hooks: { tick(R) { if (R.playT < RUSH) return; R.dare.timeout = true; for (const t of R.bricks) if (t.alive) { t.alive = false; IB.Bus.emit('smash', t); } } } },
    { id: 'ambush', name: 'Ambush', flames: 2, hp: .42, icon: 'drone', text: 'Five war machines attack you. Each one you shoot down drops a good pickup.',
      build(R) { const rw = R.bricks.length ? R.bricks[0].reward : 1; for (let i = 0; i < 5; i++) { const e = IB.Enemies.make(R, ['bomber', 'bomber', 'warden', 'bomber', 'bomber'][i], 1, rw); e.loot = true; e.cd = 2 + i * .8; R.enemies.push(e); } },
      hooks: { kill(R, r, ev) { if (ev.t.loot) S.dropPickup(R, cx(ev.t), cy(ev.t), IB.Pickups.roll(R, true)); } } },
    { id: 'meteors', name: 'Meteor Shower', flames: 2, hp: .65, icon: 'comet', text: 'Meteors crash down through the wall. They break bricks for you, then come for your paddle.',
      hooks: { tick(R, r, dt) { const c = R.counters; c.met = (c.met || 0) + dt; if (c.met < 1.5) return; c.met = 0; const x = 60 + R.rng() * (C.W - 120);
        add(R, 'rock', { src: 'meteors', x, y: -30, r: 20, life: 6, cap: 8, hit: new Set(), move(R, e, dt) { e.y += 380 * dt; for (const t of S.near(R, e.x, e.y, 60)) if (!e.hit.has(t)) { e.hit.add(t); S.damage(R, t, 2.2, { type: 'explosion', src: 'meteors', depth: 1, proc: .2 }); }
          if (e.y > C.paddle.y - 190) { e.life = 0; S.hostile(R, { x: e.x, y: e.y, vx: 0, vy: 330, r: 13, kind: 'bomb' }); } } }); } } },
    { id: 'needle', name: 'Needle', flames: 2, hp: .6, icon: 'p_shrink', text: 'Your paddle is half as wide, but every rebound is a Perfect hit.',
      hooks: { mods(R, r, m) { m.paddleW -= Math.round(R.paddle.baseW / C.paddle.w * 150 * .48); m.perfectZone = 2; } } },
    { id: 'overdrive', name: 'Full Throttle', flames: 2, hp: .7, icon: 'overdrive', text: 'The level starts at ×1.6 speed and cannot go below it. You deal +60% damage.',
      hooks: { mods(R, r, m) { m.dmg *= 1.6; }, tick(R) { const t0 = Math.log(1.6) / Math.max(.001, R.time.kEff || C.speed.k) + (R.time.gEff || 0); if (R.time.t < t0) R.time.t = t0; } } },
    { id: 'king', name: 'Kill the King', flames: 3, hp: .6, icon: 'crown', text: 'One brick is the King, guarded by cannons. Break him and the whole wall falls with him.',
      build(R) { const B = R.bricks.filter(b => !b.boss), tot = B.reduce((a, b) => a + b.hp, 0), my = Math.min(...B.map(b => b.y)), c = B.slice().sort((a, b) => Math.hypot(cx(a) - C.W / 2, (a.y - my) * 2) - Math.hypot(cx(b) - C.W / 2, (b.y - my) * 2)); const k = c[0]; k.king = true; k.type = 'gold'; k.armor = 0; k.shieldedBy = null; k.partner = null; k.hp = k.maxHp = tot * .12; k.reward *= 4;
        for (const g of c.slice(1, 4)) { g.type = 'cannon'; g.armor = 1; } },
      hooks: { kill(R, r, ev) { if (!ev.t.king) return; const T = live(R).filter(t => !t.boss).sort((a, b) => Math.hypot(cx(a) - ev.x, cy(a) - ev.y) - Math.hypot(cx(b) - ev.x, cy(b) - ev.y)); IB.Bus.emit('wave', {}); T.forEach((t, i) => S.later(R, .1 + i * .02, () => { if (t.alive) S.kill(R, t, { src: 'king', depth: 9 }); })); } } },
    { id: 'sudden', name: 'No Way Back', flames: 3, hp: .55, icon: 'skull', text: 'No safety nets, no absorption, and dropping your last ball costs 2 lives. You deal +75% damage.',
      hooks: { mods(R, r, m) { m.netMax -= 20; m.shieldMax -= 20; m.dmg *= 1.75; }, lifeLost(R) { if (R.lives > 0) R.lives--; } } },
  ];
  const byId = {}; for (const d of L) byId[d.id] = d;
  function gold(b) { b.type = 'gold'; b.reward *= 6; b.scrapVal = 1.5; b.armor = 0; }

  /* Rules shared by every dare. */
  const RULE = { hooks: {
    lifeLost(R) { if (R.dare) R.dare.lost = true; },
    levelClear(R) { const d = R.dare; if (!d) return; const def = byId[d.id]; d.won = !d.lost && !d.timeout && (!def.won || def.won(R));
      const all = IB.News.texts(R, d.prize, true), extra = IB.News.texts(R, d.prize);
      if (d.won) IB.News.during(R, { name: `Dare won: ${def.name}`, icon: def.icon, tone: 'good', flames: def.flames, text: `No life lost. +${Math.round(PAY[def.flames] * 100)}% points from this level, and the prize is yours.`, items: extra }, () => { R.stats.dares = (R.stats.dares || 0) + 1; const b = R.levelPoints * PAY[def.flames]; R.points += b; R.levelPoints += b; for (const e of d.prize) IB.Route.FX[e.t].apply(R, e); });
      else IB.News.push(R, { name: `Dare lost: ${def.name}`, icon: def.icon, tone: 'bad', flames: def.flames, text: d.timeout ? 'The time ran out before the wall was gone.' : d.lost ? 'You lost a life on the way.' : 'You did not meet its condition.', lost: all, nopick: !!d.timeout });
      S.mark(R, d.won ? 'dare' : 'daref', d.id); IB.Bus.emit('dareEnd', { d, def, won: d.won }); },
  } };
  function wire(R) { (R.rules ||= {}).dare = on() ? [RULE].concat(R.dare ? [byId[R.dare.id]] : []) : []; }

  /* Prizes are lists of route effects, so the map shows them with full details. */
  function prize(R, flames) {
    const own = IB.U.shuffle(Object.keys(R.upg), R.rng), relic = () => ({ t: 'relic', id: IB.Relics.offer(R, 1)[0] }), ranks = n => own[0] ? { t: 'ranks', fam: own[0], n } : { t: 'scrap', n: 14 };
    const toward = () => { const need = R.M.evoRank || 3, c = IB.Upgrades.evos.filter(e => !R.evo[e.id] && e.needs.some(k => R.upg[k])).map(e => ({ e, gap: e.needs.reduce((a, k) => a + Math.max(0, need - (R.upg[k] || 0)), 0) })).filter(x => x.gap > 0 && x.gap <= 4).sort((a, b) => a.gap - b.gap)[0];
      return c ? c.e.needs.filter(k => (R.upg[k] || 0) < need).map(k => ({ t: 'ranks', fam: k, n: need - (R.upg[k] || 0), evo: c.e.id })) : [ranks(4)]; };
    const one = [[{ t: 'scrap', n: 16 }], [ranks(2)], [{ t: 'bigpick', n: 1 }]];
    const two = [[relic()], [{ t: 'extrapick', n: 1 }], [{ t: 'bigpick', n: 2 }], [ranks(3)]].concat(R.lives < C.maxLives && !R.curses.includes('blood') ? [[{ t: 'lives', n: 1 }]] : []);
    const three = [toward(), [relic(), { t: 'extrapick', n: 1 }], [{ t: 'bigpick', n: 3 }, { t: 'scrap', n: 20 }]];
    return IB.U.pick([one, two, three][flames - 1], R.rng);
  }
  Object.assign(IB.Route.FX, {
    bigpick: { when: 'after', text: (R, e) => `Next upgrade pick: +${e.n} rank${e.n > 1 ? 's' : ''}`, sub: () => 'Every card you are offered gives that many extra ranks', apply: (R, e) => { R.rankBonus = (R.rankBonus || 0) + e.n; } },
    extrapick: { when: 'after', text: (R, e) => `+${e.n} upgrade pick`, sub: () => 'One more set of cards after this level', apply: (R, e) => { R.prizePicks = (R.prizePicks || 0) + e.n; } },
  });
  /** Add at most one dare to the map (every EVERY levels) and a shortcut when one was earned. A normal level is always there too. */
  function deal(R) {
    if (!on() || R.challenge) return; const next = R.level + 1; if (next % C.scale.bossEvery === 0) return;
    const O = R.routes, greedy = R.curses.includes('greed'); if (!greedy) for (const o of O) if (o.kind === 'elite') o.kind = 'battle';
    const stops = O.filter(o => o.kind !== 'battle'); O.length = 0; O.push({ kind: 'battle' });
    if (next >= 4 && next - (R.lastDare || 0) >= EVERY) { R.lastDare = next; const max = next < 8 ? 1 : next < 13 ? 2 : 3, seen = R.stats.daresSeen ||= [], d = IB.U.shuffle(L.filter(d => d.flames <= max), R.rng).sort((a, b) => seen.lastIndexOf(a.id) - seen.lastIndexOf(b.id))[0]; seen.push(d.id); if (seen.length > 24) seen.shift(); O.push({ kind: 'battle', dare: d.id, prize: prize(R, d.flames) }); }
    const n = shortcut(R); if (n) O.push({ kind: 'battle', skip: n });
    for (const o of stops) if (O.length < 3 + (R.M.routeExtra || 0)) O.push(o);
    if (O.length < 2) O.push({ kind: 'event' });   // the map is always a real choice
  }
  /** How many levels a shortcut may skip: only after a fast clean clear, only levels you have beaten before, never a boss. */
  function shortcut(R) { const h = FAST.find(([t]) => R.playT <= t), B = C.scale.bossEvery; if (!h || R.playT < .5 || R.lifeLostThisLevel || !R.levelInfo || R.levelInfo.kind === 'boss' || (R.dare && R.dare.timeout)) return 0;
    return Math.max(0, Math.min(h[1], (Math.floor(R.level / B) + 1) * B - 1 - R.level, Math.max(0, ((R.save && R.save.stats.bestLevel) || 0) - 1 - R.level))); }
  function choose(R, o) { R.dare = on() && o && o.dare ? { id: o.dare, prize: o.prize } : null; }
  /** Called by startLevel once the bricks exist. */
  function build(R, info) { R.dareRng = IB.U.mulberry32((R.seed ^ (R.level * 7919)) >>> 0); wire(R); if (R.dare) { const d = byId[R.dare.id]; if (info.kind === 'boss' || info.treasure) R.dare = null, wire(R); else { soft(R, d.hp); if (d.build) d.build(R); info.dare = d.id; info.archName = d.name; } } R.gust = 0; S.rebuildHooks(R); }
  /** Take the shortcut: the skipped levels pay their points; their upgrade picks follow (flow.js chooseRoute). */
  function skip(R, n) { let pts = 0; const from = R.level + 1; for (let i = 1; i <= n; i++) pts += IB.Levels.brickCount(R.level + i) * IB.Levels.reward(R.level + i) * R.M.points * R.mod.points;
    R.points += pts; R.level += n; R.scrap += 3 * n; R.stats.skipped = (R.stats.skipped || 0) + n; S.mark(R, 'skip', String(n)); IB.Bus.emit('shortcut', { from, n, pts }); }
  return { list: L, byId, on, deal, choose, build, wire, shortcut, skip, prize, RUSH, FAST, EVERY, PAY };
})();

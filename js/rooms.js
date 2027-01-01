/* ROOMS — every Exploration unlock opens a GROUP of rooms, not a single one. Each map card names the exact room.
     level rooms  { level: true, picks, hp, build(R, info), hooks, x }   the next level itself is special (x = points multiplier, paid on clear)
     stop rooms   { opts(R) }                                            a choice first, then a normal level (options use the effect rows of route.js)
   To add a room: add an entry here (and an icon in cards.js). Groups are unlocked in meta.js (`route(...)`). */
IB.Rooms = (() => {
  const S = IB.Sim, U = IB.Upgrades, C = IB.CFG, Rt = IB.Route, { pick, shuffle } = IB.U;
  const own = R => Object.keys(R.upg), nm = id => U.byId[id].name, best = R => own(R).sort((a, b) => R.upg[b] - R.upg[a])[0];
  const LEAVE = label => ({ label, give: [], take: [] }), relic = R => ({ t: 'relic', id: IB.Relics.roll(R) }), scrap = n => ({ t: 'scrap', n });
  const fresh = R => { const L = U.list.filter(u => !R.upg[u.id] && !R.banished[u.id] && (!u.needs || u.needs(R))); return L.length ? pick(L, R.rng).id : best(R); };
  const curse = R => { const c = shuffle(IB.Curses.offerable(R), R.rng)[0]; return c ? { t: 'curse', id: c.id } : { t: 'lives', n: -1 }; };
  const pay = (R, pts, x, y, text) => { R.points += pts; R.levelPoints += pts; if (text && R.roomWin) { R.roomWin.n++; R.roomWin.pts += pts; } if (text) IB.Bus.emit('pickupText', { x, y, text, good: true }); };

  const AWAY = 4;   // levels a buried upgrade stays away
  /* New effects for the shared vocabulary in route.js */
  Object.assign(Rt.FX, {
    nopick: { when: 'after', text: () => 'No upgrade pick after the next level', apply: R => { R.skipPick = 1; } },
    netsFor: { when: 'run', text: (R, e) => `+2 safety nets in each of the next ${e.n} levels`, apply: (R, e) => { R.bunker = (R.bunker || 0) + e.n; } },
    dbl: { when: 'after', text: () => 'The next level pays 6× its points', apply: () => {} },
    capsule: { when: 'now', text: (R, e) => `${nm(e.fam)} comes back in ${AWAY} levels at rank ${R.upg[e.fam] * 2 + 2}`, sub: (R, e) => `You have rank ${R.upg[e.fam]} now`,
      apply: (R, e) => { const evo = Object.keys(R.evo).filter(k => U.evoById[k].needs.includes(e.fam)); (R.capsules ||= []).push({ lvl: R.level + AWAY + 1, fam: e.fam, from: R.upg[e.fam], n: R.upg[e.fam] * 2 + 2, evo }); S.removeUpgrade(R, e.fam); } },
    dmgUp: { when: 'run', text: () => '+20% damage', apply: R => { R.contract = (R.contract || 0) + 1; S.rebuildHooks(R); } },
  });

  const L = [
    /* ── Treasure: enormous points, but no upgrade pick ── */
    { id: 'treasure', g: 'treasure', level: true, picks: 0, x: 7, name: 'Gold Vault', icon: 'treasure', text: 'A wall full of gold bricks.', give: ['×7 points on top of the gold'], take: ['No upgrade pick after it'] },
    { id: 'dragon', g: 'treasure', level: true, picks: 0, x: 16, hp: 2.6, min: 8, name: 'Dragon’s Hoard', icon: 'rm_dragon', text: 'The richest wall there is, and it is guarded.', give: ['×16 points on top of the gold'], take: ['Tough bricks and 3 Bombers', 'No upgrade pick after it'],
      build(R) { const rw = R.bricks[0].reward; for (let i = 0; i < 3; i++) R.enemies.push(IB.Enemies.make(R, 'bomber', 1.5, rw)); } },
    { id: 'jackpot', g: 'treasure', level: true, picks: 0, name: 'Jackpot', icon: 'rm_jackpot', text: 'Every brick you break pulls the lever.', give: ['Each brick can pay ×15 or even ×120'], take: ['Pure luck', 'No upgrade pick after it'],
      hooks: { kill(R, r, ev) { const t = ev.t; if (t.enemy) return; const q = R.rng(), k = q < .03 ? 120 : q < .2 ? 15 : 0; if (k) pay(R, t.reward * k * R.M.points * R.mod.points, ev.x, ev.y, `×${k}!`); } } },
    { id: 'coins', g: 'treasure', level: true, picks: 0, name: 'Coin Rain', icon: 'rm_coins', text: 'Every brick drops a coin. Catch it to keep it.', give: ['Each coin you catch pays 8× its brick'], take: ['Missed coins are gone', 'No upgrade pick after it'],
      hooks: { kill(R, r, ev) { if (ev.t.enemy || R.pickups.length > 60) return; R.pickups.push({ id: 'coin', x: ev.x, y: ev.y, vy: 120 + R.rng() * 60, alive: true, pts: ev.t.reward * 8 * R.M.points * R.mod.points }); } } },
    { id: 'relics', g: 'treasure', level: true, picks: 0, hp: 1.3, name: 'Relic Chamber', icon: 'rm_relics', text: 'No gold here. Something better.', give: ['3 relics when you clear it'], take: ['Bricks +30% health', 'No upgrade pick after it'],
      hooks: { levelClear(R) { for (let i = 0; i < 3; i++) IB.Relics.add(R, IB.Relics.roll(R)); } } },
    /* ── Merchant ── */
    { id: 'merchant', g: 'merchant', name: 'Merchant', icon: 'coin', text: 'A shop, then a normal level.', give: ['Spend scrap on ranks, upgrades and relics', 'Sell upgrades for scrap'], take: [] },
    { id: 'black', g: 'merchant', name: 'Black Market', icon: 'rm_black', text: 'The best goods in town. They do not take scrap.', give: ['Big deals: 5 ranks, 2 relics or a new upgrade at rank 4'], take: ['You pay with a life or a curse'],
      opts(R) { const o = [], b = best(R); if (b) o.push({ label: 'Under the counter', give: [{ t: 'ranks', fam: b, n: 5 }], take: [curse(R)] }); if (R.lives > 1) o.push({ label: 'Two for one life', give: [relic(R), relic(R)], take: [{ t: 'lives', n: -1 }] }); o.push({ label: 'Smuggled plans', give: [{ t: 'ranks', fam: fresh(R), n: 4 }], take: [curse(R)] }); return o.concat([LEAVE('Walk out')]); } },
    { id: 'pawn', g: 'merchant', name: 'Pawn Shop', icon: 'rm_pawn', text: 'Turn an upgrade you do not need into a pile of scrap.', give: ['Sells for 3× the normal price', 'Or buy a relic for half price'], take: [],
      opts(R) { const o = own(R).sort((a, b) => R.upg[a] - R.upg[b]).slice(0, 3).map(k => ({ label: 'Pawn it', give: [scrap(15 * R.upg[k])], take: [{ t: 'lose', fam: k }] })); o.push({ label: 'Unclaimed relic', give: [relic(R)], take: [scrap(-12)] }); return o.concat([LEAVE('Leave')]); } },
    { id: 'crate', g: 'merchant', name: 'Mystery Crates', icon: 'rm_crate', text: 'Pay first, look inside later.', give: ['Small, big or golden crate'], take: ['You never know what is inside'],
      opts(R) { const a = pick(own(R).length ? own(R) : [fresh(R)], R.rng), n = fresh(R), box = (label, cost, os) => ({ label, take: [scrap(-cost)], can: R => R.scrap >= cost, apply: null, crate: true, outcomes: os.map(x => ({ take: [scrap(-cost)], ...x })) });
        return [box('Small crate', 6, [{ p: .5, give: [{ t: 'ranks', fam: a, n: 2 }], say: 'Inside: more ranks.' }, { p: .3, give: [scrap(18)], say: 'Inside: 18 scrap.' }, { p: .2, give: [], say: 'Inside: dust.' }]),
          box('Big crate', 15, [{ p: .45, give: [{ t: 'ranks', fam: n, n: 4 }], say: 'Inside: a new upgrade.' }, { p: .4, give: [relic(R)], say: 'Inside: a relic.' }, { p: .15, give: [{ t: 'lives', n: 1 }], say: 'Inside: a life!' }]),
          box('Golden crate', 30, [{ p: .6, give: [relic(R), relic(R)], say: 'Inside: two relics.' }, { p: .4, give: [{ t: 'ranks', fam: a, n: 8 }], say: 'Inside: 8 ranks!' }]), LEAVE('Leave')]; } },
    /* ── Recovery ── */
    { id: 'recovery', g: 'recovery', name: 'Recovery Station', icon: 'reconstruct', text: 'Rest, then a normal level.', give: ['Pick one: +1 life, lift a curse, nets or energy'], take: [] },
    { id: 'spring', g: 'recovery', name: 'Hot Spring', icon: 'rm_spring', text: 'Stay as long as you like. The others are not waiting.', give: ['+2 lives, or a quick dip for free'], take: ['The long bath costs your next upgrade pick'],
      opts: R => [{ label: 'Long bath', give: [{ t: 'lives', n: 2 }], take: [{ t: 'nopick' }] }, { label: 'Quick dip', give: [{ t: 'refill' }, { t: 'nets', n: 1 }] }] },
    { id: 'shrine', g: 'recovery', name: 'Shrine', icon: 'rm_shrine', text: 'Leave something behind and walk out stronger.', give: ['Turn a life into 6 ranks', 'Or lift every curse'], take: [],
      opts(R) { const o = [], b = best(R); if (b && R.lives > 1) o.push({ label: 'Sacrifice', give: [{ t: 'ranks', fam: b, n: 6 }], take: [{ t: 'lives', n: -1 }] }); if (R.curses.length) o.push({ label: 'Purify', give: R.curses.map(id => ({ t: 'lift', id })) }); o.push({ label: 'Pray', give: [{ t: 'nets', n: 3 }] }); return o; } },
    { id: 'bunker', g: 'recovery', name: 'Bunker', icon: 'rm_bunker', text: 'Dig in and prepare for what is coming.', give: ['Safety nets for the next levels'], take: [],
      opts: R => [{ label: 'Dig in', give: [{ t: 'netsFor', n: 4 }] }, { label: 'Raid the pantry', give: [scrap(14), { t: 'refill' }] }] },
    /* ── Research ── */
    { id: 'vault', g: 'vault', name: 'Research Vault', icon: 'flask', text: 'Study, then a normal level.', give: ['1 project: evolutions, ranks, new upgrades or trades'], take: [] },
    { id: 'evolab', g: 'vault', name: 'Gene Lab', icon: 'rm_evolab', text: 'Pick an evolution and get both upgrades for it.', give: ['+2 ranks in both upgrades of an evolution'], take: [],
      opts(R) { const ok = k => U.byId[k] && !R.banished[k] && (!U.byId[k].needs || U.byId[k].needs(R) || R.upg[k]), E = shuffle(U.evos.filter(e => !R.evo[e.id] && e.needs.every(ok)), R.rng), sc = e => e.needs.reduce((a, k) => a + Math.min(3, R.upg[k] || 0), 0);
        const near = E.filter(e => sc(e) > 0 && sc(e) < 6).sort((a, b) => sc(b) - sc(a)).slice(0, 2), rest = E.filter(e => !near.includes(e)).slice(0, 3 - near.length); return near.concat(rest).map(e => ({ label: e.name, give: e.needs.map(k => ({ t: 'ranks', fam: k, n: 2, evo: e.id })) })); } },
    { id: 'clone', g: 'vault', name: 'Cloning Lab', icon: 'rm_clone', text: 'Copies one of your upgrades onto itself.', give: ['Doubles the ranks of one upgrade (up to +8)'], take: ['The next level is an Elite'],
      opts(R) { const o = shuffle(own(R), R.rng).sort((a, b) => R.upg[b] - R.upg[a]).slice(0, 3).map(k => ({ label: 'Clone', give: [{ t: 'ranks', fam: k, n: Math.min(8, R.upg[k]) }], take: [{ t: 'elite' }] })); return o.concat([LEAVE('Leave')]); } },
    { id: 'chaoslab', g: 'vault', name: 'Chaos Lab', icon: 'rm_chaos', text: 'One upgrade goes in. Something else comes out.', give: ['A different upgrade, 3 ranks higher'], take: ['Costs one of your upgrades'],
      opts(R) { const seen = new Set(), o = shuffle(own(R), R.rng).slice(0, 3).map(k => { let n = fresh(R), g = 0; while (seen.has(n) && g++ < 9) n = fresh(R); seen.add(n); return { label: 'Throw it in', give: [{ t: 'ranks', fam: n, n: R.upg[k] + 3 }], take: [{ t: 'lose', fam: k }] }; }); return o.concat([LEAVE('Leave')]); } },
    /* ── Arena: special fights with extra rewards ── */
    { id: 'gauntlet', g: 'arena', level: true, picks: 3, hp: 1.7, name: 'Gauntlet', icon: 'rm_gauntlet', text: 'A much tougher wall, a much bigger reward.', give: ['3 upgrade picks after it'], take: ['Bricks +70% health'] },
    { id: 'factory', g: 'arena', level: true, picks: 1, hp: .55, min: 8, name: 'Bot Factory', icon: 'rm_factory', text: 'Weak bricks, but six bots guard them.', give: ['5 scrap for every bot you destroy', 'A relic if you destroy at least 4'], take: ['6 bots at once'],
      build(R) { const rw = R.bricks[0].reward; R.enemies = []; for (const k of ['tinker', 'tinker', 'warden', 'bomber', 'tinker', 'warden']) R.enemies.push(IB.Enemies.make(R, k, 1.1, rw)); R.facN = 0; },
      hooks: { kill(R, r, ev) { if (!ev.t.enemy) return; R.scrap += 5; R.facN++; }, levelClear(R) { const ok = R.facN >= 4; IB.News.during(R, { name: 'Bot Factory', icon: 'rm_factory', tone: ok ? 'good' : 'bad', text: `Bots destroyed: ${R.facN} of 6.${ok ? '' : ' You needed 4.'}`, lost: ok ? null : [{ t: 'fx', e: { t: 'relic' }, text: 'A relic' }] }, () => { if (ok) IB.Relics.add(R, IB.Relics.roll(R)); }); } } },
    { id: 'giant', g: 'arena', level: true, picks: 1, min: 4, name: 'The Colossus', icon: 'rm_giant', text: 'The whole level is one gigantic brick.', give: ['+4 ranks for one of your upgrades', 'And your normal upgrade pick'], take: ['It has half the health of a whole wall'],
      build(R) { const B = R.bricks, tot = B.reduce((a, b) => a + b.maxHp, 0) * .5, rew = B.reduce((a, b) => a + b.reward, 0), b = B[0]; Object.assign(b, { type: 'stone', x: C.W * .22, y: C.field.top + 20, w: C.W * .56, h: 190, hp: tot, maxHp: tot, armor: 0, reward: rew, scrapVal: 6, mover: null, shieldedBy: null, partner: null, reflect: false, elite: false }); R.bricks = [b]; R.enemies = []; },
      hooks: { levelClear(R) { const L = own(R), id = pick(L, R.rng); if (id) IB.News.during(R, { name: 'The Colossus falls', icon: 'rm_giant', tone: 'good', text: 'One of your upgrades absorbs its strength.' }, () => S.addUpgrade(R, id, 4, true)); } } },
    /* ── Wonder: strange places ── */
    { id: 'well', g: 'wonder', name: 'Wishing Well', icon: 'rm_well', text: 'Throw in some scrap and make a wish.', give: ['The more you throw, the better the odds'], take: ['Sometimes it stays silent'],
      opts(R) { const a = best(R) || fresh(R), toss = (n, q) => ({ label: `Throw ${n}`, can: R => R.scrap >= n, outcomes: [{ p: q[0], give: [relic(R)], take: [scrap(-n)], say: 'The well gives you a relic.' }, { p: q[1], give: [{ t: 'ranks', fam: a, n: 4 }], take: [scrap(-n)], say: 'The well makes you stronger.' }, { p: q[2], give: [], take: [scrap(-n)], say: 'Plop. Nothing.' }] });
        return [toss(4, [.15, .3, .55]), toss(12, [.35, .45, .2]), toss(24, [.6, .4, 0]), LEAVE('Walk on')].map(o => { if (o.outcomes) o.outcomes = o.outcomes.filter(x => x.p > 0); return o; }); } },
    { id: 'capsule', g: 'wonder', name: 'Time Capsule', icon: 'rm_capsule', text: 'Bury an upgrade today, dig up a better one later.', give: ['It returns in 4 levels: double ranks, +2'], take: ['You play without it until then'],
      opts: R => shuffle(own(R), R.rng).slice(0, 3).map(k => ({ label: 'Bury it', give: [{ t: 'capsule', fam: k }] })).concat([LEAVE('Keep everything')]) },
    { id: 'mirror', g: 'wonder', name: 'Hall of Mirrors', icon: 'rm_mirror', text: 'Your last choices look back at you.', give: ['Take one of your last 3 picks again, twice'], take: [],
      opts(R) { const last = [...new Set((R.path || []).flatMap(p => p.m).concat(R.pendingMarks || []).filter(m => m[0] === 'upg' && R.upg[m[1]]).map(m => m[1]).reverse())].slice(0, 3), l = last.length ? last : own(R).slice(0, 3); return l.map(k => ({ label: 'Step through', give: [{ t: 'ranks', fam: k, n: 2 }] })); } },
    /* ── Casino ── */
    { id: 'double', g: 'casino', name: 'Double or Nothing', icon: 'rm_double', text: 'Bet the whole next level on yourself.', give: ['The next level pays 6× its points'], take: ['Lose a life there and it pays nothing'],
      opts: () => [{ label: 'I am in', cond: 'clear the next level without losing a life. If you lose one, that level pays no points at all', give: [{ t: 'dbl' }], arm: R => { R.dbl = true; } }, LEAVE('Not today')] },
    { id: 'cardtable', g: 'casino', name: 'Card Table', icon: 'rm_cards', text: 'Three cards, face down. Two are good.', give: ['2 in 3: a relic, or 5 ranks of an upgrade'], take: ['1 in 3: a curse'],
      opts(R) { const b = best(R) || fresh(R), os = () => [{ p: 1 / 3, give: [relic(R)], say: 'The Sun: a relic.' }, { p: 1 / 3, give: [{ t: 'ranks', fam: b, n: 5 }], say: `The Star: ${nm(b)} +5.` }, { p: 1 / 3, take: [curse(R)], say: 'The Tower: a curse.' }]; const one = os(); return [{ label: 'Turn a card', outcomes: one }, LEAVE('Fold')]; } },
    { id: 'slot', g: 'casino', name: 'Slot Machine', icon: 'rm_slot', text: 'Ten scrap a spin.', give: ['Up to 60 scrap or 2 relics'], take: ['Costs 10 scrap'],
      opts(R) { const t = [scrap(-10)]; return [{ label: 'Pull the lever', can: R => R.scrap >= 10, outcomes: [{ p: .4, take: t, give: [], say: 'Nothing this time.' }, { p: .3, take: t, give: [scrap(25)], say: 'Three cherries: 25 scrap.' }, { p: .15, take: t, give: [scrap(60)], say: 'Three bells: 60 scrap!' }, { p: .15, take: t, give: [relic(R), relic(R)], say: 'JACKPOT: two relics!' }] }, LEAVE('Walk away')]; } },
  ];
  const byId = {}; for (const r of L) byId[r.id] = r;
  const GROUPS = ['treasure', 'merchant', 'recovery', 'vault', 'arena', 'wonder', 'casino'], of = g => L.filter(r => r.g === g);
  const isLevel = k => ['battle', 'elite', 'siege', 'boss'].includes(k) || !!(byId[k] && byId[k].level);
  /** Give every special route card a concrete room, the ones you have not seen for longest first. */
  function assign(R) { const seen = R.stats.rooms ||= [], next = R.level + 1; for (const o of R.routes) { if (!GROUPS.includes(o.kind) || o.room) continue; const c = shuffle(of(o.kind).filter(r => !r.min || next >= r.min), R.rng).sort((a, b) => seen.lastIndexOf(a.id) - seen.lastIndexOf(b.id)); let r = c[0]; if (o.then === 'boss') r = byId[o.kind]; o.room = r.id; seen.push(r.id); } if (seen.length > 40) seen.splice(0, seen.length - 40); }
  /** Options of a stop room (null = this room uses its original screen in route.js). */
  function opts(R, id) { const r = byId[id]; if (!r || !r.opts) return null; const o = r.opts(R).filter(Boolean); return o.map(x => { if (x.apply === null) delete x.apply; if (x.outcomes) for (const oc of x.outcomes) { oc.give ||= []; oc.take ||= []; } if (x.crate) x.take = []; return Rt.finish(x); }); }
  /** What a treasure room paid, with the reason you get no upgrade pick. */
  function treasureNews(R, r) { const w = R.roomWin || { n: 0, pts: 0 }, base = R.levelPoints;
    IB.News.during(R, { name: r.name, icon: r.icon, tone: 'good', big: true, items: [], text: r.x ? `Everything in this level paid ×${r.x}.` : r.id === 'jackpot' ? `${w.n} jackpot${w.n === 1 ? '' : 's'} hit.` : r.id === 'coins' ? `${w.n} coin${w.n === 1 ? '' : 's'} caught.` : 'The chamber is yours.', nopick: true },
      () => { if (r.hooks && r.hooks.levelClear) r.hooks.levelClear(R); if (r.x) pay(R, R.levelPoints * (r.x - 1), 0, 0); });
    const e = R.news[R.news.length - 1], it = e.items.find(x => x.t === 'points'), sum = R.levelPoints; if (it) { it.n = sum; it.base = base; } else e.items.unshift({ t: 'points', n: sum, to: R.points }); }
  function wire(R) { const r = R.room && byId[R.room], H = []; if (r) { const own = r.hooks || {}; if (r.g === 'treasure') H.push({ id: 'room', hooks: Object.assign({}, own, { levelClear: R => treasureNews(R, r) }) }); else H.push({ id: 'room', hooks: own }); }
    H.push({ id: 'rooms', hooks: { levelClear(R) { if (!R.dbl) return; R.dbl = false; const lost = R.lifeLostThisLevel;
      IB.News.during(R, { name: 'Double or Nothing', icon: 'rm_double', tone: lost ? 'bad' : 'good', text: lost ? 'You lost a life, so this level pays nothing.' : 'No life lost: this level pays 6×.' }, () => { if (lost) { R.points -= R.levelPoints; R.levelPoints = 0; } else pay(R, R.levelPoints * 5, 0, 0); }); } } });
    (R.rules ||= {}).room = H; }
  /* ── upgrades that are away for a while (Time Capsule) ── */
  /** [{ fam, from, n, left }] — `left` = levels you still have to clear before it is back. */
  function away(R) { const done = R.phase === 'level' && R.state !== 'clear' ? R.level - 1 : R.level; return (R.capsules || []).map(c => ({ fam: c.fam, from: c.from || 0, n: c.n, left: Math.max(1, c.lvl - 1 - done) })); }
  /** Give back what is due. Called after a clear (so the next upgrade pick already counts it) and, as a safety net, when a level starts. */
  function returns(R, next) { if (!R.capsules || !R.capsules.some(c => c.lvl <= next)) return;
    for (const c of R.capsules.filter(c => c.lvl <= next)) IB.News.during(R, { name: 'Time Capsule', icon: 'rm_capsule', tone: 'good', text: `${nm(c.fam)} is back, stronger than before.`, back: c.from || 0 }, () => { S.addUpgrade(R, c.fam, c.n, true); for (const e of c.evo || []) if (!R.evo[e] && U.evoById[e].needs.every(k => R.upg[k])) R.evo[e] = true; S.rebuildHooks(R); });
    R.capsules = R.capsules.filter(c => c.lvl > next); }
  /** Called by the simulation whenever a level starts. */
  function build(R, info) { const r = R.room && byId[R.room]; if (r && r.level && info.kind !== 'boss') { info.room = r.id; info.archName = r.name; if (r.hp) for (const b of R.bricks) { b.hp *= r.hp; b.maxHp *= r.hp; } if (r.build) r.build(R, info); }
    R.roomWin = { n: 0, pts: 0 }; if (R.bunker > 0) { R.bunker--; R.bonusNet = (R.bonusNet || 0) + 2; }
    returns(R, R.level);
    wire(R); S.rebuildHooks(R); }
  return { list: L, byId, GROUPS, of, isLevel, assign, opts, build, wire, away, returns, AWAY };
})();

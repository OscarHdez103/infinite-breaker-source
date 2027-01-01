/* Permanent progression. Every node is owned forever once bought.
   kind: 'scale'  — infinite ranks, multiplicative or additive power
         'cap'    — physical/ratio limit; ranks past the cap convert into a stated alternative bonus
         'unlock' — finite mechanical unlock (starting upgrades, routes, features)
         'cross'  — needs investment in two branches; adds a new interaction
   cost(rank) = base * growth^rank  (rank = ranks already owned). */
IB.Meta = (() => {
  const { fmt, pct } = IB.U;
  const BRANCHES = [
    { id: 'impact', name: 'Impact Engineering', blurb: 'Concentrated physical power for durable formations.' },
    { id: 'manufacturing', name: 'Ball Manufacturing', blurb: 'From one ball to an ecosystem of interacting balls.' },
    { id: 'paddle', name: 'Paddle Engineering', blurb: 'Tools that reward precise play.' },
    { id: 'demolition', name: 'Demolition', blurb: 'Localised destruction becomes controlled cascades.' },
    { id: 'elements', name: 'Elemental Research', blurb: 'Distinct statuses and the reactions between them.' },
    { id: 'automation', name: 'Automation', blurb: 'Machines that fight alongside the ball.' },
    { id: 'bots', name: 'Bot Hunting', blurb: 'Tools against the machines that repair, shield and bomb.' },
    { id: 'defense', name: 'Defensive Infrastructure', blurb: 'Survive what used to end runs.' },
    { id: 'time', name: 'Time & Momentum', blurb: 'Control level pressure without removing it.' },
    { id: 'energy', name: 'Energy & Abilities', blurb: 'Power, capacity and recovery for active abilities.' },
    { id: 'abilities', name: 'Actives', blurb: 'Choose the active you start runs with, and train it.' },
    { id: 'economy', name: 'Economy', blurb: 'Faster permanent progress, at the cost of immediate power.' },
    { id: 'research', name: 'Research', blurb: 'More influence over the build each run.' },
    { id: 'exploration', name: 'Exploration', blurb: 'New routes, encounters and starting points.' },
    { id: 'pickups', name: 'Scavenging', blurb: 'More and better falling pickups, milder hazards.' },
    { id: 'keystones', name: 'Keystones', blurb: 'Rare, game-changing unlocks. Each one needs a record depth first.' },
    { id: 'cross', name: 'Cross-branch', blurb: 'Interactions unlocked by investing in two branches.' },
  ];
  const N = [];
  const node = (o) => { N.push(Object.assign({ kind: 'scale', max: Infinity, growth: 1.16, req: null }, o)); };
  const starter = (id, branch, fam, name, base, max = 5, req = null) => node({ id, branch, kind: 'unlock', name, max, base, growth: 2.1, req,
    desc: r => { const u = IB.Upgrades && IB.Upgrades.byId[fam], nm = name.replace('Starter: ', ''); r = Math.max(1, r);
      return `Every run starts with the ${nm} upgrade already at rank ${r}${u ? `. What it does at rank ${r}: ${u.desc(r)}` : '.'}`; },
    apply: (M, r) => { M.starters[fam] = (M.starters[fam] || 0) + r; } });

  // ---------- Impact ----------
  node({ id: 'imp_dmg', branch: 'impact', name: 'Impact Damage', base: 18, growth: 1.22,
    desc: r => `All damage ×${IB.U.fmtL(r * Math.log(1.08))} (×1.08 per rank, no limit).`, apply: (M, r) => { M.dmgLog += r * Math.log(1.08); M.dmg = Math.exp(Math.min(700, M.dmgLog)); } });
  node({ id: 'imp_crit', branch: 'impact', name: 'Critical Chance', kind: 'cap', base: 40, growth: 1.24, req: { imp_dmg: 2 },
    desc: r => r <= 20 ? `${pct(r * .025, 1)} chance for direct hits to crit (cap 50% at rank 20).` : `50% crit chance (capped). Extra ranks: +${(r - 20) * 6}% crit damage.`,
    apply: (M, r) => { M.critChance += Math.min(r, 20) * .025; M.critMult += Math.max(0, r - 20) * .06; } });
  node({ id: 'imp_critdmg', branch: 'impact', name: 'Critical Severity', base: 60, growth: 1.25, req: { imp_crit: 1 },
    desc: r => `Critical hits deal ×${(2 + r * .15).toFixed(2)} damage.`, apply: (M, r) => { M.critMult += r * .15; } });
  node({ id: 'imp_boss', branch: 'impact', name: 'Siegebreaker', base: 140, growth: 1.24, req: { imp_dmg: 5 },
    desc: r => `Damage to bosses and elite formations ×${fmt(1.1 ** r, 2)}.`, apply: (M, r) => { M.bossDmg *= 1.1 ** r; } });
  node({ id: 'imp_armor', branch: 'impact', kind: 'unlock', name: 'Armor Cracking', max: 3, base: 300, growth: 3, req: { imp_dmg: 3 },
    desc: r => `Direct impacts strip ${1 + r} armor plates instead of 1.`, apply: (M, r) => { M.armorStrip += r; } });
  starter('imp_overkill', 'impact', 'overkill', 'Starter: Overkill Transfer', 380, 5, { imp_dmg: 8 });

  // ---------- Ball manufacturing ----------
  node({ id: 'man_balls', branch: 'manufacturing', kind: 'cap', name: 'Extra Starting Ball', base: 150, growth: 2.6,
    desc: r => r <= 3 ? `Serve ${1 + r} balls at once (cap 4).` : `4 balls (capped). Extra ranks: secondary balls +${(r - 3) * 8}% damage.`,
    apply: (M, r) => { M.startBalls += Math.min(r, 3); M.secondaryDmg += Math.max(0, r - 3) * .08; } });
  node({ id: 'man_secondary', branch: 'manufacturing', name: 'Secondary Alloy', base: 50, growth: 1.25,
    desc: r => `Secondary balls deal ${pct(.5 + r * .06)} of the main ball's damage (+6% per rank).`, apply: (M, r) => { M.secondaryDmg += r * .06; } });
  starter('man_repl', 'manufacturing', 'replication', 'Starter: Ball Replication', 260);
  starter('man_fusion', 'manufacturing', 'fusion', 'Starter: Ball Fusion', 900, 3, { man_repl: 1 });

  // ---------- Paddle ----------
  node({ id: 'pad_width', branch: 'paddle', kind: 'cap', name: 'Paddle Width', base: 30, growth: 1.3,
    desc: r => r <= 10 ? `Paddle ${IB.U.padPct(r * 6)} wider (cap +40% at rank 10).` : `+40% wider (capped). Extra ranks: the paddle's rebound empowers the next hit by +${(r - 10) * 4}%.`,
    apply: (M, r) => { M.paddleW += Math.min(r, 10) * 6; M.reboundDmg += Math.max(0, r - 10) * .04; } });
  node({ id: 'pad_agility', branch: 'paddle', kind: 'cap', name: 'Paddle Drive', base: 25, growth: 1.25,
    desc: r => r <= 10 ? `Keyboard paddle speed +${r * 8}% (cap +80%).` : `+80% (capped). Extra ranks: perfect-hit bonus +${(r - 10) * 3}%.`,
    apply: (M, r) => { M.paddleSpeed += Math.min(r, 10) * .08; M.perfectBonus += Math.max(0, r - 10) * .03; } });
  node({ id: 'pad_perfect', branch: 'paddle', name: 'Precision Tooling', base: 70, growth: 1.25,
    desc: r => `Hitting the centre of the paddle is a Perfect rebound: next brick hit ×${(1.5 + r * .1).toFixed(1)}. Perfect zone ${12 + Math.min(r, 10)}% of the paddle.`,
    apply: (M, r) => { M.perfectBonus += r * .1; M.perfectZone += Math.min(r, 10) * .01; } });
  starter('pad_dash', 'paddle', 'dash', 'Starter: Dash Impact', 480, 3, { pad_agility: 2 });
  starter('pad_charge', 'paddle', 'charge', 'Starter: Charged Rebound', 560, 3, { pad_perfect: 1 });
  starter('pad_magnet', 'paddle', 'magnet', 'Starter: Magnetic Capture', 1400, 3, { pad_charge: 1 });

  // ---------- Demolition ----------
  node({ id: 'dem_blast', branch: 'demolition', name: 'Blast Chemistry', base: 60, growth: 1.23,
    desc: r => `Explosion, shockwave, collapse and debris damage ×${fmt(1.08 ** r, 2)}.`, apply: (M, r) => { M.blastDmg *= 1.08 ** r; } });
  node({ id: 'dem_chain', branch: 'demolition', kind: 'cap', name: 'Chain Budget', base: 110, growth: 1.22,
    desc: r => r <= 10 ? `Secondary effects keep ${pct(.5 + r * .03)} of their trigger chance per link, chains go ${Math.floor(r / 4)} links deeper.` : `Capped at 80% and +2 depth. Extra ranks: all secondary damage +${(r - 10) * 4}%.`,
    apply: (M, r) => { M.procKeep += Math.min(r, 10) * .03; M.depthBonus += Math.floor(Math.min(r, 10) / 4); M.secondaryAll += Math.max(0, r - 10) * .04; } });
  starter('dem_charges', 'demolition', 'charges', 'Starter: Detonation Charges', 340);
  node({ id: 'dem_volatile', branch: 'demolition', kind: 'unlock', name: 'Volatile Formations', max: 1, base: 800, growth: 2, req: { dem_blast: 4 },
    desc: () => `Explosive bricks appear twice as often in levels and their blasts deal double damage.`, apply: (M, r) => { M.volatile = r > 0; } });

  // ---------- Elements ----------
  const pot = (id, name, key, text, req) => node({ id, branch: 'elements', name, base: 70, growth: 1.23, req,
    desc: r => `${text} ×${fmt(1.07 ** r, 2)}.`, apply: (M, r) => { M.element[key] *= 1.07 ** r; } });
  pot('el_fire', 'Combustion Potency', 'fire', 'Heat applied and burning damage');
  pot('el_frost', 'Cryo Potency', 'frost', 'Chill applied and shatter damage');
  pot('el_poison', 'Toxin Potency', 'poison', 'Poison accumulated');
  pot('el_corrode', 'Corrosive Potency', 'corrode', 'Corrosion vulnerability and armor stripping');
  pot('el_shock', 'Conductivity', 'shock', 'Chain arc damage');
  node({ id: 'el_primer', branch: 'elements', kind: 'unlock', name: 'Elemental Primer', max: 3, base: 500, growth: 3, req: { el_fire: 1 },
    desc: r => `Start every run with ${r || 1} random status upgrade${r > 1 ? 's' : ''} at rank 1.`, apply: (M, r) => { M.primer = r; } });
  node({ id: 'el_react', branch: 'elements', name: 'Reaction Theory', base: 400, growth: 1.26, req: { el_fire: 3, el_frost: 3 },
    desc: r => `Status reactions (thermal shock, toxic flare, rot, brittle current) deal ×${fmt(1.1 ** r, 2)}.`, apply: (M, r) => { M.reactDmg *= 1.1 ** r; } });

  // ---------- Automation ----------
  starter('au_turret', 'automation', 'turret', 'Starter: Sentry Turret', 380);
  node({ id: 'au_power', branch: 'automation', name: 'Servo Power', base: 60, growth: 1.23,
    desc: r => `Turret, drone, artillery, missile and mine damage ×${fmt(1.08 ** r, 2)}.`, apply: (M, r) => { M.summonDmg *= 1.08 ** r; } });
  starter('au_drone', 'automation', 'drone', 'Starter: Interceptor Drone', 900, 3, { au_turret: 1 });

  // ---------- Bot hunting ----------
  node({ id: 'bt_dmg', branch: 'bots', name: 'Bot Hunter', base: 45, growth: 1.22, desc: r => `Everything you do deals ×${fmt(1.12 ** r, 2)} damage to bots.`, apply: (M, r) => { M.botDmg *= 1.12 ** r; } });
  node({ id: 'bt_rust', branch: 'bots', kind: 'unlock', name: 'Rusty Welders', max: 5, base: 110, growth: 1.7, desc: r => `Bot repairs heal ${r * 12}% less.`, apply: (M, r) => { M.botRust = Math.min(.6, r * .12); } });
  node({ id: 'bt_nap', branch: 'bots', kind: 'unlock', name: 'Slow Boot', max: 4, base: 160, growth: 1.8, req: { bt_dmg: 2 }, desc: r => `Bots are switched off for the first ${r * 5} seconds of every level.`, apply: (M, r) => { M.botNap = r * 5; } });
  node({ id: 'bt_open', branch: 'bots', name: 'Loose Screws', base: 130, growth: 1.26, req: { bt_dmg: 3 }, desc: r => `Bots that are stunned, harpooned or angry take +${50 + r * 15}% damage (normally +50%).`, apply: (M, r) => { M.botOpen += r * .15; } });
  node({ id: 'bt_crash', branch: 'bots', kind: 'unlock', name: 'Crash Landing', max: 3, base: 300, growth: 2.2, req: { bt_dmg: 4 }, desc: r => `A destroyed bot crashes into the wall: ${(2.5 * r).toFixed(1)}× ball damage around it.`, apply: (M, r) => { M.botCrash = r; } });
  node({ id: 'bt_loot', branch: 'bots', kind: 'unlock', name: 'Spare Parts Dealer', max: 4, base: 120, growth: 1.7, req: { bt_rust: 1 }, desc: r => `Every destroyed bot drops +${r} scrap.`, apply: (M, r) => { M.botLoot = r; } });
  node({ id: 'bt_cross', branch: 'bots', kind: 'unlock', name: 'Crossed Wires', max: 1, base: 1300, growth: 2, req: { bt_nap: 2, bt_open: 2 }, desc: () => 'When your ball hits one bot, all the others are stunned for 0.8 seconds.', apply: M => { M.botCross = true; } });
  starter('bt_flak', 'bots', 'flak', 'Starter: Flak Gun', 340, 5, { bt_dmg: 3 });
  starter('bt_emp', 'bots', 'emp', 'Starter: EMP Pulse', 420, 5, { bt_nap: 1 });
  starter('bt_harpoon', 'bots', 'harpoon', 'Starter: Harpoon', 520, 4, { bt_open: 1 });

  // ---------- Defense ----------
  node({ id: 'def_lives', branch: 'defense', kind: 'cap', name: 'Reserve Hulls', base: 200, growth: 2.4,
    desc: r => r <= 3 ? `Start with ${3 + r} lives (cap 6).` : `6 lives (capped). Extra ranks: start with +${r - 3} absorption charge${r > 4 ? 's' : ''}.`,
    apply: (M, r) => { M.lives += Math.min(r, 3); M.shield += Math.max(0, r - 3); } });
  node({ id: 'def_net', branch: 'defense', kind: 'cap', name: 'Safety Net Foundry', base: 90, growth: 1.35,
    desc: r => r <= 4 ? `Start each level with ${r} safety-net charge${r === 1 ? '' : 's'} (cap 4).` : `4 charges (capped). Extra ranks: nets recharge ${Math.min(50, (r - 4) * 5)}% faster, then their bounce strikes the wall.`,
    apply: (M, r) => { M.netStart += Math.min(r, 4); M.netRegen += Math.min(.5, Math.max(0, r - 4) * .05); M.netShock += Math.max(0, r - 14) * .25; } });
  node({ id: 'def_shield', branch: 'defense', kind: 'cap', name: 'Absorption Plating', base: 80, growth: 1.3,
    desc: r => r <= 5 ? `Absorb ${r} hostile projectile${r === 1 ? '' : 's'} per level before the paddle is stunned (cap 5).` : `5 (capped). Extra ranks: each absorbed projectile gives +${(r - 5) * 2} energy.`,
    apply: (M, r) => { M.shield += Math.min(r, 5); M.absorbEnergy += Math.max(0, r - 5) * 2; } });

  node({ id: 'def_rubber', branch: 'defense', kind: 'cap', name: 'Rubber Soles', base: 65, growth: 1.35, req: { def_shield: 1 },
    desc: r => r <= 8 ? `Shots stun your paddle ${r * 5}% shorter (cap 40%). This adds up with other stun protection, to 80% at most.` : `40% shorter (capped). Extra ranks: every shot that hits you gives +${(r - 8) * 2} energy.`,
    apply: (M, r) => { M.stunRes += Math.min(r, 8) * .05; M.stunEnergy += Math.max(0, r - 8) * 2; } });

  // ---------- Time ----------
  node({ id: 'tm_damp', branch: 'time', kind: 'cap', name: 'Pressure Damping', base: 80, growth: 1.3,
    desc: r => r <= 15 ? `Level speed escalates ${r * 2}% slower (cap 30%).` : `30% slower (capped). Extra ranks: +${(r - 15) * 3}% damage per +1.0× game speed.`,
    apply: (M, r) => { M.escDamp += Math.min(r, 15) * .02; M.overdrive += Math.max(0, r - 15) * .03; } });
  node({ id: 'tm_grace', branch: 'time', kind: 'cap', name: 'Grace Period', base: 60, growth: 1.35,
    desc: r => r <= 10 ? `Speed starts rising ${r}s into each level (cap 10s).` : `10s (capped). Extra ranks: +${(r - 10) * 2}% damage while in the Normal band.`,
    apply: (M, r) => { M.grace += Math.min(r, 10); M.calmDmg += Math.max(0, r - 10) * .02; } });
  starter('tm_bank', 'time', 'timebank', 'Starter: Time Bank', 600, 3, { tm_damp: 3 });
  node({ id: 'tm_eff', branch: 'time', name: 'Efficiency Bonus', base: 100, growth: 1.26,
    desc: r => { const e = Math.min(2, .3 * Math.sqrt(r)); return `Clearing a level in the Normal band pays +${Math.round(e * 100)}% of its points, Accelerated +${Math.round(e * 50)}% (grows with √rank, cap +200%).`; }, apply: (M, r) => { M.effBonus += r * .06; } });

  // ---------- Energy ----------
  node({ id: 'en_gain', branch: 'energy', name: 'Energy Flow', base: 50, growth: 1.23,
    desc: r => `Energy gain ×${(1 + r * .08).toFixed(2)}.`, apply: (M, r) => { M.energyGain *= 1 + r * .08; } });
  node({ id: 'en_cap', branch: 'energy', kind: 'cap', name: 'Capacitor Banks', base: 50, growth: 1.25,
    desc: r => r <= 20 ? `Energy capacity ${100 + r * 10} (cap 300).` : `300 (capped). Extra ranks: ability power +${(r - 20) * 2}%.`,
    apply: (M, r) => { M.energyCap += Math.min(r, 20) * 10; M.abilityPower *= 1 + Math.max(0, r - 20) * .02; } });
  node({ id: 'en_power', branch: 'energy', name: 'Ability Power', base: 80, growth: 1.23,
    desc: r => `Active ability damage and strength ×${fmt(1.08 ** r, 2)}.`, apply: (M, r) => { M.abilityPower *= 1.08 ** r; } });
  node({ id: 'en_cdr', branch: 'energy', kind: 'cap', name: 'Cooldown Tuning', base: 120, growth: 1.25,
    desc: r => r <= 20 ? `Ability cooldowns −${r * 2}% (cap 40%; never zero).` : `−40% (capped). Extra ranks: ability power +${(r - 20) * 3}%.`,
    apply: (M, r) => { M.cdr += Math.min(r, 20) * .02; M.abilityPower *= 1 + Math.max(0, r - 20) * .03; } });
  node({ id: 'en_slots', branch: 'energy', kind: 'unlock', name: 'Ability Slots', max: 2, base: 700, growth: 4, req: { en_gain: 2 },
    desc: r => `Equip ${1 + r} active abilities at once (Q${r >= 1 ? ', E' : ''}${r >= 2 ? ', R' : ''}).`, apply: (M, r) => { M.slots += r; } });

  // ---------- Economy ----------
  node({ id: 'ec_points', branch: 'economy', name: 'Point Yield', base: 40, growth: 1.3,
    desc: r => `All points earned ×${fmt(1.06 ** r, 2)}.`, apply: (M, r) => { M.points *= 1.06 ** r; } });
  node({ id: 'ec_boss', branch: 'economy', name: 'Boss Bounty', base: 180, growth: 1.27, req: { ec_points: 3 },
    desc: r => `Points from boss machinery ×${fmt(1.1 ** r, 2)}.`, apply: (M, r) => { M.bossPoints *= 1.1 ** r; } });
  node({ id: 'ec_scrap', branch: 'economy', name: 'Scrap Salvage', base: 60, growth: 1.27,
    desc: r => `Scrap (run currency for merchants) ×${(1 + r * .1).toFixed(1)}.`, apply: (M, r) => { M.scrap *= 1 + r * .1; } });
  starter('ec_bounty', 'economy', 'bounty', 'Starter: Marked Bounty', 400, 3, { ec_points: 2 });
  node({ id: 'ec_convert', branch: 'economy', kind: 'unlock', name: 'Reward Conversion', max: 1, base: 700, growth: 2, req: { ec_scrap: 3 },
    desc: () => `Scrap left at the end of a run converts into points (worth your deepest level).`, apply: (M, r) => { M.convert = r > 0; } });

  // ---------- Research ----------
  node({ id: 'rs_choices', branch: 'research', kind: 'cap', name: 'Wider Drafts', base: 300, growth: 2.6,
    desc: r => r <= 2 ? `${3 + r} upgrade choices per draft (cap 5).` : `5 (capped). Extra ranks: ${Math.min(60, (r - 2) * 4)}% chance a card grants 2 ranks.`,
    apply: (M, r) => { M.choices += Math.min(r, 2); M.doubleCard += Math.min(.6, Math.max(0, r - 2) * .04); } });
  node({ id: 'rs_reroll', branch: 'research', kind: 'cap', name: 'Rerolls', base: 90, growth: 1.6,
    desc: r => r <= 5 ? `${r} draft reroll${r === 1 ? '' : 's'} per run (cap 5).` : `5 (capped). Extra ranks: +${(r - 5) * 3} starting scrap.`,
    apply: (M, r) => { M.rerolls += Math.min(r, 5); M.startScrap += Math.max(0, r - 5) * 3; } });
  node({ id: 'rs_banish', branch: 'research', kind: 'unlock', name: 'Banishment', max: 3, base: 250, growth: 2.2, req: { rs_reroll: 1 },
    desc: r => `Banish ${r || 1} upgrade famil${(r || 1) === 1 ? 'y' : 'ies'} per run so it is never offered again.`, apply: (M, r) => { M.banishes += r; } });
  node({ id: 'rs_reserve', branch: 'research', kind: 'unlock', name: 'Upgrade Reservation', max: 1, base: 450, growth: 2, req: { rs_reroll: 2 },
    desc: () => `Reserve one offered card; it reappears in a later draft.`, apply: (M, r) => { M.reserve = r > 0; } });
  node({ id: 'rs_focus', branch: 'research', kind: 'cap', name: 'Specialized Draft', base: 120, growth: 1.3,
    desc: r => r <= 10 ? `Upgrades that interact with your build are ${pct(r * .2)} more likely (cap +200%).` : `+200% (capped). Extra ranks: +${(r - 10) * 2}% chance of a second evolution card.`,
    apply: (M, r) => { M.focus += Math.min(r, 10) * .2; M.evoLuck += Math.max(0, r - 10) * .02; } });
  node({ id: 'rs_pick', branch: 'research', kind: 'unlock', name: 'Starter Selection', max: 1, base: 600, growth: 2,
    desc: () => `Choose one of three upgrades to own before the first level of every run.`, apply: (M, r) => { M.starterPick = r > 0; } });
  node({ id: 'rs_evo', branch: 'research', kind: 'cap', name: 'Evolution Discovery', base: 350, growth: 1.5, req: { rs_focus: 2 },
    desc: r => r <= 5 ? `Drafts always offer an evolution you qualify for. This gives a ${pct(r * .12)} chance to offer a second one to choose from.` : `60% (capped). Extra ranks: evolution cards also grant +${r - 5} rank${r > 6 ? 's' : ''}.`,
    apply: (M, r) => { M.evoLuck += Math.min(r, 5) * .12; M.evoBonus += Math.max(0, r - 5); } });

  // ---------- Exploration ----------
  const route = (id, name, key, base, text, req) => node({ id, branch: 'exploration', kind: 'unlock', name, max: 1, base, growth: 2, req,
    desc: () => text, apply: (M, r) => { if (r) M.routes[key] = true; } });
  // Each unlock opens a whole group of rooms (js/rooms.js). Every room has its own name on the map.
  route('ex_merchant', 'Trade Routes', 'merchant', 150, 'Opens 4 rooms on the map: Merchant (spend scrap), Black Market (pay with a life or curse), Pawn Shop (upgrades into scrap) and Mystery Crates.');
  route('ex_treasure', 'Treasure Routes', 'treasure', 350, 'Opens 5 rooms on the map: Gold Vault (×7 points on a wall of gold), Dragon’s Hoard (×16, guarded), Jackpot, Coin Rain and Relic Chamber. None of them gives an upgrade pick.');
  route('ex_recovery', 'Recovery Routes', 'recovery', 450, 'Opens 4 rooms on the map: Recovery Station, Hot Spring (+2 lives), Shrine (a life for 6 ranks) and Bunker (nets for 4 levels).');
  route('ex_arena', 'Arena Routes', 'arena', 650, 'Opens 3 special fights on the map: Gauntlet (3 upgrade picks), Bot Factory (scrap and a relic) and The Colossus (one giant brick, +4 ranks).');
  route('ex_wonder', 'Wonder Routes', 'wonder', 800, 'Opens 3 strange places on the map: Wishing Well, Time Capsule (an upgrade returns doubled) and Hall of Mirrors (repeat a pick twice).', { ex_merchant: 1 });
  route('ex_casino', 'Casino Routes', 'casino', 950, 'Opens 3 gambles on the map: Double or Nothing (6× points), Card Table and Slot Machine.', { ex_treasure: 1 });
  route('ex_vault', 'Research Routes', 'vault', 1100, 'Opens 4 rooms on the map: Research Vault, Gene Lab (both upgrades of an evolution), Cloning Lab (double an upgrade) and Chaos Lab.', { ex_merchant: 1 });
  node({ id: 'ex_start', branch: 'exploration', kind: 'scale', name: 'Forward Camps', base: 500, growth: 1.9,
    desc: r => `Start runs as deep as level ${1 + r * 5} (up to 60% of your best level). Skipped levels pay no points; you get one free draft per 3 skipped.`,
    apply: (M, r) => { M.startLevelMax = 1 + r * 5; } });
  node({ id: 'ex_mut', branch: 'exploration', kind: 'unlock', name: 'Boss Mutations', max: 1, base: 3000, growth: 2, req: { imp_boss: 3 },
    desc: () => `Bosses gain mutations (extra phases, escorts, faster attacks) and pay +60% points.`, apply: (M, r) => { M.mutations = r > 0; } });
  node({ id: 'ex_risk', branch: 'exploration', name: 'Risk Premium', base: 200, growth: 1.27,
    desc: r => `Curses you accept pay +${r * 10}% more points.`, apply: (M, r) => { M.risk += r * .1; } });

  // ---------- Scavenging ----------
  node({ id: 'pk_luck', branch: 'pickups', kind: 'cap', name: 'Lucky Finds', base: 40, growth: 1.35,
    desc: r => r <= 10 ? `+${r * 10}% good pickups (cap +100%).` : `+100% (capped). Extra ranks: good pickups last +${(r - 10) * 5}% longer.`,
    apply: (M, r) => { M.luck += Math.min(r, 10) * .1; M.pickupDur += Math.max(0, r - 10) * .05; } });
  node({ id: 'pk_magnet', branch: 'pickups', kind: 'unlock', name: 'Pickup Magnet', max: 3, base: 180, growth: 2.4, req: { pk_luck: 1 },
    desc: r => `Good pickups drift sideways toward your paddle as they fall, at up to ${IB.U.bw(45 + 40 * (r || 1))} per second (magnet strength ${r || 1}/3).`, apply: (M, r) => { M.pickupMagnet += r; } });
  node({ id: 'pk_hazard', branch: 'pickups', kind: 'cap', name: 'Hazard Training', base: 60, growth: 1.35,
    desc: r => r <= 10 ? `Hazards ${r * 4}% rarer and ${r * 5}% shorter (cap 40% / 50%).` : `Capped. Extra ranks: catching a hazard gives +${(r - 10) * 2} energy.`,
    apply: (M, r) => { M.hazardRare += Math.min(r, 10) * .04; M.hazardDur += Math.min(r, 10) * .05; M.hazardEnergy += Math.max(0, r - 10) * 2; } });
  starter('pk_starter', 'pickups', 'barrage', 'Starter: Rebound Barrage', 450, 3, { pk_luck: 2 });
  starter('dem_rod', 'demolition', 'conductor', 'Starter: Lightning Rod', 420, 3, { dem_blast: 2 });
  starter('el_infect', 'elements', 'infection', 'Starter: Infection', 520, 3, { el_poison: 2 });
  starter('tm_anchor', 'time', 'anchor', 'Starter: Temporal Anchor', 700, 3, { tm_grace: 3 });

  // ---------- Cross-branch ----------
  const cross = (id, name, base, req, text, key) => node({ id, branch: 'cross', kind: 'unlock', name, max: 1, base, growth: 2, req,
    desc: () => text, apply: (M, r) => { if (r) M.cross[key] = true; } });
  // ---------- added: faster progression and opening plays ----------
  node({ id: 'imp_first', branch: 'impact', name: 'Opening Strike', base: 60, growth: 1.28, req: { imp_dmg: 1 },
    desc: r => `The first ball hit of every level deals ×${3 + r} damage.`, apply: (M, r) => { M.opening = 3 + r; } });
  node({ id: 'ec_record', branch: 'economy', kind: 'unlock', name: 'Record Breaker', max: 5, base: 80, growth: 1.9,
    desc: r => `+${(r || 1) * 20}% points on levels deeper than your best.`, apply: (M, r) => { M.record += r * .2; } });
  node({ id: 'def_second', branch: 'defense', kind: 'unlock', name: 'Last Stand', max: 3, base: 700, growth: 2.4, req: { def_lives: 1 },
    desc: r => `Not a spare life: once per run, when your last life would be lost, you fight on with 1 life and the level breaks open: every brick loses ${[50, 50, 65, 80][Math.min(3, r || 1)]}% of its health, a shockwave hits the whole arena and every hit is critical for ${[10, 10, 15, 20][Math.min(3, r || 1)]} real seconds.`,
    apply: (M, r) => { M.secondChance = r > 0; M.lastStand = r; } });
  // ---------- original Workshop mechanics (not just "start with an upgrade") ----------
  node({ id: 'cr_pinball', branch: 'exploration', kind: 'cap', name: 'Pinball Table', max: 3, base: 1200, growth: 3, minBest: 8,
    desc: r => `Every level has ${r || 1} pinball bumper${(r || 1) > 1 ? 's' : ''} above your paddle, even without the run upgrade. A bump powers the ball's next hit by +15%. (The Pinball Bumpers run upgrade adds more and makes them zap bricks.)`, apply: (M, r) => { M.bumpers = r; M.bumpPow = r ? .15 : 0; } });
  node({ id: 'en_overflow', branch: 'energy', kind: 'cap', name: 'Overflow Capacitor', max: 5, base: 900, growth: 2.2, req: { en_gain: 2 },
    desc: r => `Energy you gain while the bar is already full is not wasted: every 10 overflow energy gives +3% damage until the level ends (up to +${15 * (r || 1)}%).`, apply: (M, r) => { M.overflowCap = .15 * r; } });
  node({ id: 'rs_ledger', branch: 'research', kind: 'cap', name: 'Draft Ledger', max: 3, base: 1500, growth: 2.5, minBest: 10,
    desc: r => `Every ${6 - (r || 1)}th draft, one card is stamped ✦ and gives +1 extra rank when you take it.`, apply: (M, r) => { M.ledger = r ? 6 - r : 0; } });
  node({ id: 'def_comeback', branch: 'defense', kind: 'cap', name: 'Comeback Engine', max: 5, base: 500, growth: 1.9, req: { def_lives: 1 },
    desc: r => `After you lose a life, every hit deals +${60 + 20 * (r || 1)}% damage for 8 real seconds.`, apply: (M, r) => { M.comeback = r ? .6 + .2 * r : 0; } });
  node({ id: 'en_start', branch: 'energy', kind: 'cap', name: 'Charged Start', base: 45, growth: 1.3, req: { en_gain: 1 },
    desc: r => r <= 10 ? `Start every level with +${r * 10} energy (cap +100).` : `+100 (capped). Extra ranks: +${(r - 10) * 2}% ability power.`,
    apply: (M, r) => { M.levelEnergy += Math.min(r, 10) * 10; M.abilityPower *= 1 + Math.max(0, r - 10) * .02; } });
  node({ id: 'pk_potency', branch: 'pickups', name: 'Potent Pickups', base: 70, growth: 1.28, req: { pk_luck: 2 },
    desc: r => `Good pickups last +${r * 8}% longer (no limit).`, apply: (M, r) => { M.pickupDur += r * .08; } });
  node({ id: 'pk_reflex', branch: 'pickups', kind: 'unlock', name: 'Quick Hands', max: 1, base: 2500, growth: 2, req: { pk_luck: 2 },
    desc: () => 'Catch bonuses (extra effects some upgrades give when you catch a good pickup) happen twice.', apply: (M, r) => { M.catchTwice = r > 0; } });
  node({ id: 'pk_cache', branch: 'pickups', kind: 'unlock', name: 'Relic Cache', max: 3, base: 260, growth: 3, req: { pk_luck: 1 },
    desc: r => `Start every run with ${r || 1} random relic${(r || 1) > 1 ? 's' : ''} (relics last the whole run).`, apply: (M, r) => { M.relicCache = r; } });
  node({ id: 'pad_serve', branch: 'paddle', kind: 'unlock', name: 'Perfect Serve', max: 1, base: 140, growth: 2, req: { pad_perfect: 1 },
    desc: () => 'The first paddle rebound of every level is always a perfect hit.', apply: (M, r) => { M.servePerfect = r > 0; } });
  node({ id: 'ec_combo', branch: 'economy', kind: 'cap', name: 'Combo Keeper', base: 40, growth: 1.35, req: { ec_points: 1 },
    desc: r => r <= 5 ? `Combos last +${(r * .6).toFixed(1)} s longer before breaking (cap +3 s).` : `+3 s (capped). Extra ranks: +${(r - 5) * 2}% points.`,
    apply: (M, r) => { M.comboTime += Math.min(r, 5) * .6; M.points *= 1 + Math.max(0, r - 5) * .02; } });
  // ---------- Keystones: big, rule-changing unlocks gated by your deepest level ----------
  const ks = o => node(Object.assign({ branch: 'keystones', kind: 'unlock', max: 1, growth: 2.5 }, o));
  ks({ id: 'ks_vault', name: 'Pickup Vault', minBest: 6, base: 1500, desc: () => 'Timed good pickups last until the level ends (Time Stop lasts twice as long instead).', apply: (M, r) => { M.pickupVault = r > 0; } });
  ks({ id: 'ks_relic', name: 'Relic Hunter', minBest: 8, base: 3000, max: 2, desc: r => `Relics drop ${1 + (r || 1)}× as often, and every boss gives +${r || 1} extra relic.`, apply: (M, r) => { M.relicFind += .0025 * r; M.bossRelics = r; } });
  ks({ id: 'ks_twin', name: 'Twin Core', minBest: 10, base: 6000, desc: () => 'Every serve has a second main ball at 70% power.', apply: (M, r) => { M.twinCore = r > 0; } });
  ks({ id: 'ks_carto', name: 'Cartographer', minBest: 12, base: 4000, desc: () => 'One more route option between levels, and events show their name in advance.', apply: (M, r) => { M.routeExtra = r; } });
  ks({ id: 'ks_heirloom', name: 'Heirloom', minBest: 14, base: 8000, max: 3, desc: r => `Start every run with ${r || 1} random upgrade${(r || 1) > 1 ? 's' : ''} at rank 2.`, apply: (M, r) => { M.heirloom = r; } });
  ks({ id: 'ks_overload', name: 'Overload', minBest: 18, base: 25000, desc: () => 'Energy capacity ×2 and abilities cost 25% less energy.', apply: (M, r) => { if (r) { M.overload = true; M.energyCap *= 2; } } });
  ks({ id: 'ks_evolab', name: 'Evolution Lab', minBest: 20, base: 30000, desc: () => 'Evolutions need both upgrades at rank 2 instead of 3.', apply: (M, r) => { if (r) M.evoRank = 2; } });
  ks({ id: 'ks_momentum', name: 'Momentum Core', minBest: 25, base: 80000, max: 3, growth: 2.2,
    desc: r => `All damage +${r || 1}% for every level reached this run, up to +200% (reached at level ${Math.ceil(200 / (r || 1))}).`, apply: (M, r) => { M.momentum = .01 * r; } });
  ks({ id: 'ks_bossbreak', name: 'Boss Breaker', minBest: 30, base: 60000, max: 5, desc: r => `Bosses and elites take +${40 * (r || 1)}% damage.`, apply: (M, r) => { M.bossDmg *= 1 + .4 * r; } });
  ks({ id: 'ks_resonance', name: 'Resonance Chamber', minBest: 15, base: 20000, max: 2, growth: 4, desc: r => `Relic resonance: every relic is paired with 2 upgrades, and while you own both the relic and the upgrade, that upgrade counts as 1 rank higher. With this it counts as ${1 + (r || 1)} ranks higher.`, apply: (M, r) => { M.resonance = r; } });
  ks({ id: 'ks_insight', name: 'Deep Insight', minBest: 40, base: 200000, desc: () => 'Every 5th level grants an extra upgrade pick.', apply: (M, r) => { M.insight = r > 0; } });
  cross('x_netshock', 'Shield Shockwaves', 1000, { def_net: 2, dem_blast: 5 }, 'Safety-net bounces release a shockwave into the wall.', 'netShock');
  cross('x_critelem', 'Elemental Criticals', 1500, { imp_crit: 5, el_fire: 3 }, 'Critical hits apply one of your owned statuses to the target.', 'critElem');
  cross('x_perfturret', 'Kinetic Turrets', 1200, { pad_perfect: 3, au_turret: 1 }, 'Perfect rebounds make every turret fire an extra volley.', 'perfTurret');
  cross('x_overcharge', 'Overcharged Pressure', 1500, { tm_damp: 5, en_gain: 5 }, 'Energy gain rises with each speed band (+25% per band).', 'overcharge');
  cross('x_bountyblast', 'Explosive Bounties', 1500, { ec_bounty: 1, dem_charges: 1 }, 'Bounty bricks detonate when destroyed.', 'bountyBlast');
  cross('x_pickupblast', 'Pickup Detonators', 900, { pk_luck: 3, dem_blast: 3 }, 'Catching a good pickup releases a shockwave into the wall.', 'pickupBlast');
  cross('x_anchortime', 'Anchored Time', 1400, { tm_anchor: 1, tm_damp: 4 }, 'Temporal Anchor rewinds also wind the level timer back 5 seconds.', 'anchorTime');
  cross('x_echoabil', 'Echoing Abilities', 2500, { en_power: 6, tm_bank: 1 }, 'Every active ability repeats at 50% strength 1.2 seconds later.', 'echoAbil');

  // ---------- Abilities (unlock + mastery generated from IB.Abilities list, see abilities.js) ----------
  function addAbilityNodes(list) {
    for (const a of list) {
      node({ id: 'ab_' + a.id, branch: 'abilities', kind: 'unlock', name: a.name, max: 1, base: a.cost, growth: 2, req: a.metaReq || null,
        desc: () => `${a.text} Unlocking it lets you start every run with it. Partner upgrades (+6% strength per rank): ${a.links.map(l => `${IB.Upgrades.byId[l.up].name}: ${l.text}`).join('; ')}.`, apply: (M, r) => { if (r) M.abilities.push(a.id); }, ability: a.id });
      node({ id: 'abm_' + a.id, branch: 'abilities', name: a.name + ' Mastery', base: Math.round(a.cost / 4), growth: 1.3, req: { ['ab_' + a.id]: 1 },
        desc: r => `${a.masteryText(r || 1)}`, apply: (M, r) => { M.mastery[a.id] = r; }, ability: a.id });
    }
  }

  const byId = {};
  const index = () => { for (const n of N) byId[n.id] = n; };
  index();

  function base() {
    return { dmg: 1, dmgLog: 0, critChance: 0, critMult: 2, bossDmg: 1, armorStrip: 1, starters: {}, startBalls: 1, secondaryDmg: .5,
      paddleW: 0, paddleSpeed: 1, reboundDmg: 0, perfectBonus: .5, perfectZone: .12, blastDmg: 1, procKeep: .5, depthBonus: 0,
      secondaryAll: 1, volatile: false, element: { fire: 1, frost: 1, poison: 1, corrode: 1, shock: 1 }, primer: 0, reactDmg: 1,
      summonDmg: 1, lives: IB.CFG.lives, shield: 0, absorbEnergy: 0, stunRes: 0, stunEnergy: 0, netStart: 0, netRegen: 0, netShock: 0, escDamp: 0, overdrive: 0,
      grace: 0, calmDmg: 0, effBonus: 0, energyGain: 1, energyCap: 100, abilityPower: 1, abilityCost: 1, rankMul: 1, cdr: 0, slots: 1, points: 1, bossPoints: 1,
      scrap: 1, convert: false, choices: 3, doubleCard: 0, rerolls: 0, startScrap: 0, banishes: 0, reserve: false, focus: 0, evoLuck: 0,
      evoBonus: 0, starterPick: false, routes: { battle: true, elite: true, event: true }, startLevelMax: 1, mutations: false, risk: 0,
      cross: {}, abilities: [], mastery: {}, resonance: 0, catchTwice: false, bumpers: 0, bumpPow: 0, overflowCap: 0, botDmg: 1, botRust: 0, botNap: 0, botCrash: 0, botLoot: 0, botCross: false, botOpen: 0, ledger: 0, comeback: 0, lastStand: 0, luck: 0, pickupDur: 0, pickupMagnet: 0, hazardRare: 0, hazardDur: 0, hazardEnergy: 0, opening: 0, record: 0, secondChance: false, levelEnergy: 0, comboTime: 0, servePerfect: false, relicCache: 0, relicFind: 0, bossRelics: 0, insight: false, pickupVault: false, twinCore: false, momentum: 0, evoRank: 3, heirloom: 0, routeExtra: 0, bossBreaker: 1, overload: false };
  }
  /* Extension points for optional modules (prestige.js). The defaults do nothing. */
  const ext = { cost: () => 1, closed: () => false, rank: (n, r) => r, post() {} };
  /** Aggregate owned ranks into the stats a run uses. */
  function compute(ranks) {
    const M = base();
    for (const n of N) { const r = ext.closed(n) ? 0 : ext.rank(n, ranks[n.id] || 0); if (r > 0) n.apply(M, r); }
    ext.post(M);
    return M;
  }
  const COST = .6;   // global price scale: faster permanent progress
  /* PRICES. The first ranks of everything are cheap; from a certain price on, prices climb faster than their own growth:
       price above K becomes K × (price / K)^p. One-time unlocks climb much more steeply than endless ranks, so the list of new things
       lasts for a whole playthrough while damage and points can always be bought. Tuned with tests/economy.js. */
  const LATE = { once: [250, 3], keystone: [400, 2.2], endless: [2500, 1.3], cap: 6e6 };
  const plain = (n, r) => n.base * COST * n.growth ** r;
  function price(n, r) { const c = plain(n, r), [K, p] = n.max === Infinity ? LATE.endless : n.branch === 'keystones' ? LATE.keystone : LATE.once; return c <= K ? c : n.max === Infinity ? K * (c / K) ** p : Math.max(c, Math.min(LATE.cap, K * (c / K) ** p)); }
  const cost = (n, r) => Math.ceil(price(n, r) * ext.cost(n));
  /** Points that went into the Workshop since the last prestige: exactly what a prestige gives back.
      Saves from before 31 Dec 2026 did not store it; for them it is worked out once with the prices they paid. */
  function paid(s) { if (s.paid == null) { let t = 0; for (const n of N) { const r = Math.min(s.ranks[n.id] || 0, 5000); for (let i = 0; i < r; i++) t += Math.ceil(plain(n, i) * ext.cost(n)); } s.paid = Number.isFinite(t) ? t : 0; } return s.paid; }
  function available(n, ranks, best = Infinity) {
    if (ext.closed(n) || (n.minBest && best < n.minBest)) return false;
    if (!n.req) return true;
    return Object.entries(n.req).every(([k, v]) => (ranks[k] || 0) >= v);
  }
  /** Buy up to `count` ranks (Infinity = max affordable). Returns ranks bought. Mutates save. */
  function buy(save, id, count = 1) {
    const n = byId[id]; if (!n || !available(n, save.ranks, save.stats ? save.stats.bestLevel || 0 : Infinity)) return 0;
    let bought = 0;
    while (bought < count) {
      const r = save.ranks[id] || 0;
      if (r >= n.max) break;
      const c = cost(n, r);
      if (!(save.points >= c)) break; paid(save);
      save.points -= c; save.ranks[id] = r + 1; save.stats.spent = (save.stats.spent || 0) + c; save.paid += c; bought++;
    }
    return bought;
  }
  /** Cost of buying `count` ranks from current rank (for "buy max" previews). */
  function bulk(save, id) {
    const n = byId[id]; let pts = save.points, r = save.ranks[id] || 0, k = 0, total = 0;
    while (r < n.max && k < 10000) { const c = cost(n, r); if (pts < c) break; pts -= c; total += c; r++; k++; }
    return { count: k, total };
  }
  return { ext, BRANCHES, nodes: N, byId, compute, cost, paid, LATE, available, buy, bulk, addAbilityNodes, index, base };
})();

/* Challenges: special runs with a fixed rule set. Reaching each goal level once grants a permanent reward.
   A challenge is a rule definition with the same hooks as upgrades and curses (see sim.js HOOKS). */
IB.Challenges = (() => {
  const S = IB.Sim;
  const TIERS = [8, 16, 28];
  const L = [
    { id: 'glass', name: 'Glass Cannon', icon: 'p_overcharge', unlock: 6, rules: ['1 life, no safety nets'], perks: ['All damage ×2'],
      reward: { kind: 'dmg', v: .08, text: '+8% damage' },
      start(R) { R.lives = 1; }, hooks: { mods(R, r, m) { m.dmg *= 2; m.netMax -= 8; } } },
    { id: 'rush', name: 'Rush Hour', icon: 'overdrive', unlock: 6, rules: ['Speed rises twice as fast'], perks: ['+60% points'],
      reward: { kind: 'points', v: .08, text: '+8% points' },
      hooks: { mods(R, r, m) { m.escal *= 2; m.pointBonus += .6; } } },
    { id: 'iron', name: 'Iron Age', icon: 'armorcrack', unlock: 8, rules: ['Every brick wears armor plates'], perks: ['Strip +1 plate per hit'],
      reward: { kind: 'dmg', v: .06, text: '+6% damage' },
      hooks: { levelStart(R) { const extra = 1 + Math.floor(R.level / 10); for (const b of R.bricks) if (!b.boss && !b.enemy) b.armor = (b.armor || 0) + extra; },
        mods(R, r, m) { m.armorStripBonus = (m.armorStripBonus || 0) + 1; } } },
    { id: 'lone', name: 'Lone Ball', icon: 'monolith', unlock: 8, rules: ['Extra balls burst into shards'], perks: ['Main ball damage ×1.6'],
      reward: { kind: 'dmg', v: .06, text: '+6% damage' },
      hooks: { spawnBall(R, r, b) { if (!b.main && !b.ghost) { b.life = .02; S.burstFragments(R, b.x, b.y, 3, b.power * .5, 'lone'); } },
        preHit(R, r, ev) { if (ev.ball && ev.ball.main) ev.raw *= 1.6; } } },
    { id: 'cursed', name: 'Cursed Expedition', icon: 'skull', unlock: 10, rules: ['Start with 3 random curses'], perks: ['Curses pay their point bonus'],
      reward: { kind: 'points', v: .12, text: '+12% points' },
      start(R) { const pool = IB.U.shuffle(IB.Curses.list.slice(), R.rng); for (const c of pool.slice(0, 3)) IB.Curses.add(R, c.id); } },
    { id: 'storm', name: 'Hazard Storm', icon: 'p_jinx', unlock: 10, rules: ['Hazards fall 3× as often'], perks: ['Good pickups 2× as often'],
      reward: { kind: 'luck', v: .1, text: '+10% good pickups' },
      hooks: { mods(R, r, m) { m.pickupBad *= 3; m.pickupGood *= 2; } } },
    { id: 'narrow', name: 'Needle Paddle', icon: 'p_shrink', unlock: 12, rules: ['Paddle 40% narrower'], perks: ['Perfect zone doubled', 'Perfect hits ×1.5 more'],
      reward: { kind: 'perfect', v: .05, text: '+5% perfect bonus' },
      hooks: { mods(R, r, m) { m.paddleW -= Math.round((IB.CFG.paddle.w + R.M.paddleW) * .4); m.perfectZone = (m.perfectZone || 0) + R.M.perfectZone; },
        paddle(R, r, ev) { if (ev.perfect) ev.ball.next *= 1.5; } } },
    { id: 'minimal', name: 'Minimalist', icon: 'cards', unlock: 12, rules: ['Drafts offer only 2 cards', 'No rerolls'], perks: ['Every pick gives +2 ranks'],
      reward: { kind: 'choices', v: 0, text: '+1 starting reroll' },
      start(R) { R.rerolls = 0; R.minimal = true; } },
  ];
  const byId = {}; for (const c of L) byId[c.id] = c;
  function tierOf(save, id) { const b = (save.challenges || {})[id] || 0; return TIERS.filter(t => b >= t).length; }
  function unlocked(save, c) { return (save.stats.bestLevel || 0) >= c.unlock; }
  /** Permanent rewards from completed tiers, folded into the meta stats of every run. */
  function applyRewards(M, save) {
    for (const c of L) { const n = tierOf(save, c.id); if (!n) continue; const v = c.reward.v * n;
      if (c.reward.kind === 'dmg') M.dmgLog += Math.log(1 + v);
      if (c.reward.kind === 'points') M.points *= 1 + v;
      if (c.reward.kind === 'luck') M.luck += v;
      if (c.reward.kind === 'perfect') M.perfectBonus += v;
      if (c.reward.kind === 'choices') M.rerolls += n; }
    return M;
  }
  /** Record progress at the end of a challenge run. Returns the newly completed tiers. */
  function record(save, R) {
    if (!R.challenge) return [];
    save.challenges = save.challenges || {}; const before = tierOf(save, R.challenge);
    save.challenges[R.challenge] = Math.max(save.challenges[R.challenge] || 0, R.level);
    const after = tierOf(save, R.challenge); return TIERS.slice(before, after);
  }
  return { list: L, byId, TIERS, tierOf, unlocked, applyRewards, record };
})();

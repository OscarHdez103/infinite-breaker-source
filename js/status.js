/* Status effects — each has its own job, not just a coloured damage-over-time.
   heat    → builds to an ignition threshold; ignited targets burn, then flare-explode and spread heat.
   chill   → builds to freeze; frozen targets are brittle: the next direct impact shatters for bonus damage.
   poison  → long-lasting accumulation (damage per game-second) that transfers to a neighbour on death.
   corrode → strips armor plates and adds permanent (this-level) vulnerability stacks; spreads on death.
   fract   → fracture stacks: +damage taken, spread through neighbours.
   mark    → contagious vulnerability that jumps to neighbours on death.
   charges → explosive charges planted by Detonation Charges (detonated by kills, thresholds or Detonator).
   stored  → Damage Reservoir contents, released on death. */
IB.Status = (() => {
  const S = IB.Sim;
  const set = new Set();
  function ensure(t) { if (!t.st) t.st = { heat: 0, burn: 0, chill: 0, frozen: 0, poison: 0, corro: 0, fract: 0, mark: 0, charges: 0, stored: 0, acc: 0, tickT: 0 }; set.add(t); return t.st; }
  const E = (R) => R.M.element;
  function apply(R, t, kind, amt, o = {}) {
    if (!t || !t.alive || t.immune === kind) return;
    const st = ensure(t);
    switch (kind) {
      case 'heat': st.heat += amt * E(R).fire; if (R.upg.heatsink) R.heat = (R.heat || 0) + amt; if (st.heat >= 100 && st.burn <= 0) { st.burn = 3; IB.Bus.emit('ignite', t); } break;
      case 'chill': if (st.frozen > 0) break; st.chill += amt * E(R).frost; if (st.chill >= 100) { st.chill = 0; st.frozen = R.evo.icecap ? 6 : 3; IB.Bus.emit('freeze', t); } break;
      case 'poison': st.poison += amt * E(R).poison; break;
      case 'corrode': st.corro = Math.min(o.max || 5, st.corro + amt); if (t.armor > 0) t.armor = Math.max(0, t.armor - (o.strip || 1)); break;
      case 'fract': st.fract = Math.min(o.max || 5, st.fract + amt); break;
      case 'mark': st.mark = Math.max(st.mark, amt); break;
      case 'charge': st.charges = Math.min(o.max || 3, st.charges + amt); break;
    }
    if (o.src) st.lastSrc = o.src;
    t.dirty = true;
  }
  /** Damage-taken multiplier from statuses on a target. */
  function vulnerability(R, t) {
    const st = t.st; let m = 1;
    if (st.corro) m += st.corro * .06 * (1 + (R.upg.corrosion || 0) * .25) * E(R).corrode;
    if (st.fract) m += st.fract * .05 * (R.upg.fracture || 1);
    if (st.mark) m += st.mark;
    if (st.frozen > 0 && R.evo.glacier) m += .25;
    if (st.frozen > 0 && R.upg.permafrost) m += Math.min(1, .1 + R.upg.permafrost * .04);
    return Math.min(m, 6);   // vulnerability is strong but bounded
  }
  function tick(R, dt) {
    for (const t of set) {
      if (!t.alive) { set.delete(t); continue; }
      const st = t.st;
      if (st.heat > 0) st.heat = Math.max(0, st.heat - dt * 8);
      if (st.chill > 0) st.chill = Math.max(0, st.chill - dt * 10);
      if (st.frozen > 0) st.frozen -= dt;
      // accumulate DoT and apply in 0.25 s pulses to keep event counts sane
      if (st.burn > 0) {
        st.burn -= dt; st.acc += dt * (.5 + (R.upg.combustion || 0) * .15) * E(R).fire;
        if (st.burn <= 0) { flare(R, t); }
      }
      if (st.poison > 0) { st.acc2 = (st.acc2 || 0) + dt * st.poison * (st.corro >= 3 ? (R.upg.catalyst ? 2 : 1.5) : 1); }
      st.tickT += dt;
      if (st.tickT >= .25) {
        st.tickT = 0;
        if (st.acc > 0) { const a = st.acc; st.acc = 0; S.damage(R, t, a, { type: 'fire', src: 'combustion', depth: 2, proc: .2, element: 'fire' }); }
        if (st.acc2 > 0 && t.alive) { const a = st.acc2; st.acc2 = 0; S.damage(R, t, a, { type: 'poison', src: 'poison', depth: 2, proc: .15, element: 'poison' }); }
        if (t.alive) reactions(R, t, st);
      }
    }
  }
  function flare(R, t) {
    const st = t.st; if (!st) return;
    const r = R.upg.combustion || 1, x = t.x + t.w / 2, y = t.y + t.h / 2;
    st.heat = 0;
    S.later(R, .05, () => {
      S.areaDamage(R, x, y, 60 + r * 4, (.8 + r * .25) * E(R).fire, { type: 'explosion', src: 'combustion', depth: 2, proc: .3, element: 'fire', exclude: null, max: 10 });
      for (const n of S.near(R, x, y, 90, t).slice(0, 4)) apply(R, n, 'heat', 35 + r * 5, { src: 'combustion' });
      if (R.evo.inferno) R.counters.infernoFlares = (R.counters.infernoFlares || 0) + 1;
    });
    IB.Bus.emit('flare', { x, y });
  }
  function reactions(R, t, st) {
    const r = R.upg.catalyst || 0, k = R.M.reactDmg * (r ? 1 + r * .3 : .5);   // reactions always happen; Reaction Catalyst makes them much stronger
    if (st.heat >= 40 && (st.chill >= 40 || st.frozen > 0)) {          // thermal shock
      st.heat = 0; st.chill = 0; st.frozen = 0; if (t.armor) t.armor = Math.max(0, t.armor - 2);
      S.damage(R, t, 3 * k, { type: 'shock', src: 'catalyst', depth: 2, proc: .4 }); IB.Bus.emit('react', { t, kind: 'thermal' });
    } else if (st.poison > 0 && st.burn > 0) {                          // toxic flare: consume poison into a blast
      const used = r ? st.poison : st.poison * .5, p = used * 4 * k; st.poison -= used;
      S.areaDamage(R, t.x + t.w / 2, t.y + t.h / 2, 80, p, { type: 'explosion', src: 'catalyst', depth: 2, proc: .3 });   // poison is stored in raw units
      IB.Bus.emit('react', { t, kind: 'toxic' });
    }
  }
  function onDeath(R, t, ev) {
    const st = t.st; if (!st) return;
    set.delete(t);
    const x = t.x + t.w / 2, y = t.y + t.h / 2;
    if (st.poison > 0) {     // poison is never wasted: it moves on
      const n = S.near(R, x, y, 140, t)[0];
      if (n) { ensure(n).poison += st.poison * (R.evo.toxic ? 1 : .75); IB.Bus.emit('transfer', { from: t, to: n, kind: 'poison' }); }
    }
    if (st.corro >= 2 && R.upg.corrosion) for (const n of S.near(R, x, y, 70, t).slice(0, 2)) apply(R, n, 'corrode', Math.ceil(st.corro / 2), { max: 5 });
    if (st.burn > 0 || st.heat >= 60) flare(R, t);
  }
  function clear() { set.clear(); }
  return { ensure, apply, vulnerability, tick, onDeath, clear, set };
})();

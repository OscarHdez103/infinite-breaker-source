/* Synthesised sound (no audio files): distinct material impacts, blasts, warnings and rewards.
   Rate-limited so dense chain reactions stay readable instead of becoming noise. */
IB.Audio = (() => {
  let ac = null, master = null, sfx = null, vol = { master: .7, sfx: .8 }, last = {}, noiseBuf = null;
  function ensure() {
    if (ac) { if (ac.state === 'suspended') ac.resume().catch(() => {}); return true; }
    try { const A = window.AudioContext || window.webkitAudioContext; if (!A) return false; ac = new A(); } catch (e) { return false; }
    master = ac.createGain(); sfx = ac.createGain(); sfx.connect(master); master.connect(ac.destination); apply();
    noiseBuf = ac.createBuffer(1, ac.sampleRate * .5, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return true;
  }
  function apply() { if (master) { master.gain.value = vol.master; sfx.gain.value = vol.sfx; } }
  function set(v) { vol = Object.assign(vol, v); apply(); }
  const ok = (k, gap) => { if (!ac) return false; const t = ac.currentTime; if (last[k] && t - last[k] < gap) return false; last[k] = t; return true; };
  function tone(f, dur, type = 'sine', g = .2, slide = 0, delay = 0) {
    if (!ac || !sfx) return;
    const t = ac.currentTime + delay, o = ac.createOscillator(), a = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f * slide), t + dur);
    a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(a); a.connect(sfx); o.start(t); o.stop(t + dur + .02);
  }
  function noise(dur, g = .3, freq = 1200, q = 1, type = 'lowpass') {
    if (!ac || !noiseBuf) return;
    const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), a = ac.createGain();
    s.buffer = noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q; a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.0001, t + dur);
    s.connect(f); f.connect(a); a.connect(sfx); s.start(t); s.stop(t + dur + .02);
  }
  const MAT = { stone: () => noise(.06, .25, 900, 1.2), iron: () => tone(520 + Math.random() * 80, .12, 'square', .05, .7), brass: () => tone(880, .2, 'triangle', .07, .98),
    crystal: () => tone(1500 + Math.random() * 300, .18, 'sine', .07), keg: () => noise(.08, .2, 500), copper: () => tone(660, .14, 'triangle', .06), gold: () => tone(1250, .16, 'triangle', .07),
    moss: () => noise(.07, .18, 600), cannon: () => tone(300, .12, 'square', .05, .6), phase: () => tone(400, .1, 'sine', .05, 1.6), relay: () => tone(720, .1, 'square', .04), boss: () => tone(180, .18, 'sawtooth', .06, .7) };
  function hook(Bus) {
    Bus.on('dmg', ev => { if (!ev.direct || !ok('hit', .025)) return; const T = ev.t.type && IB.Bricks.types[ev.t.type]; (MAT[(T && T.mat) || 'stone'] || MAT.stone)(); if (ev.crit && ok('crit', .08)) tone(1800, .08, 'triangle', .06); });
    Bus.on('kill', ev => { if (ok('kill', .03)) noise(.12, .22, 700 + Math.random() * 400); if (ev.t.boss && ev.t.role === 'core') { noise(1.2, .5, 300); tone(110, 1.2, 'sawtooth', .12, .5); } });
    Bus.on('blast', b => { if (b.type === 'shock') { if (ok('shock', .06)) tone(240, .2, 'sine', .08, .5); } else if (ok('blast', .05)) noise(.35, .35, 420); });
    Bus.on('arc', () => { if (ok('arc', .05)) noise(.05, .1, 3000, 3, 'bandpass'); });
    Bus.on('paddle', ev => { if (!ok('pad', .03)) return; tone(ev.perfect ? 660 : 200, ev.perfect ? .25 : .08, ev.perfect ? 'triangle' : 'square', ev.perfect ? .1 : .06, ev.perfect ? 1.5 : .8); });
    Bus.on('wallHit', () => {});
    Bus.on('band', e => { if (e.up && e.band >= 1) { tone(110 + e.band * 30, .5, 'sawtooth', .08, 1.02); tone(165 + e.band * 45, .5, 'sawtooth', .05, 1.02, .05); } });
    Bus.on('pickup', p => { if (p.good) { tone(520, .1, 'triangle', .08); tone(780, .14, 'triangle', .08, 1, .08); } else { tone(300, .25, 'sawtooth', .07, .5); } });
    Bus.on('lifeLost', () => { tone(330, .5, 'triangle', .12, .4); });
    Bus.on('levelClear', () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, .35, 'triangle', .08, 1, i * .09)); });
    Bus.on('ability', () => { noise(.3, .2, 2000, 1, 'bandpass'); tone(300, .3, 'sine', .08, 2); });
    Bus.on('abilityDenied', () => { if (ok('deny', .2)) tone(150, .12, 'square', .05); });
    Bus.on('stun', () => { if (ok('stun', .2)) noise(.25, .25, 2400, 4, 'bandpass'); });
    Bus.on('absorb', () => tone(440, .2, 'triangle', .08, .6));
    Bus.on('net', () => { if (ok('net', .1)) tone(260, .25, 'triangle', .1, 1.4); });
    Bus.on('upgrade', () => tone(700, .18, 'triangle', .07, 1.3));
    Bus.on('evolve', () => [392, 523, 659, 880].forEach((f, i) => tone(f, .5, 'triangle', .08, 1, i * .07)));
    Bus.on('bump', () => { if (ok('bump', .05)) { tone(520, .09, 'triangle', .07, 1.5); noise(.04, .1, 2400, 1, 'highpass'); } });
    Bus.on('beat', e => { if (ok('beat', .1)) tone(880 + Math.min(10, e.n) * 40, .12, 'sine', .07); });
    Bus.on('portal', () => { if (ok('portal', .08)) tone(300, .25, 'sine', .07, 2.2); });
    Bus.on('lance', () => { if (ok('lance', .1)) { tone(180, .2, 'sawtooth', .06, 3); noise(.15, .15, 1800); } });
    Bus.on('gild', () => { if (ok('gild', .06)) tone(1500, .14, 'triangle', .05); });
    Bus.on('news', e => { const bad = e.tone === 'bad', d = e.roll ? 1.35 : 0; if (e.roll) for (let i = 0; i < 12; i++) tone(520 + (i % 3) * 60, .03, 'square', .025, 1, .04 + i * i * .009); (bad ? [294, 247, 196] : [523, 659, 784, 1047]).forEach((f, i) => tone(f, .18, 'triangle', .07, 1, d + i * .09)); });
    Bus.on('abilityReady', () => { tone(880, .07, 'sine', .05); tone(1320, .12, 'sine', .05, 1, .07); });
    Bus.on('relic', () => { tone(660, .1, 'triangle', .07); tone(990, .14, 'triangle', .07, 1, .08); tone(1320, .2, 'triangle', .06, 1, .16); });
    Bus.on('purchase', () => { tone(1200, .08, 'triangle', .07); tone(1600, .1, 'triangle', .06, 1, .06); });
    Bus.on('launch', () => tone(240, .12, 'sine', .07, 1.5));
    Bus.on('relief', () => tone(500, .5, 'sine', .08, .5));
  }
  return { ensure, set, hook };
})();

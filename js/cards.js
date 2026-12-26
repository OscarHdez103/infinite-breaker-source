/* Presentation data: an icon, a one-line summary and short stat lines for every upgrade, evolution, Workshop node,
   ability, pickup, curse and event. Cards show stats as "now → next" so changes are visible at a glance. */
IB.Cards = (() => {
  const { pct } = IB.U, f1 = x => (+x).toFixed(1).replace(/\.0$/, ''), f2 = x => (+x).toFixed(2).replace(/0$/, '').replace(/\.0$/, ''), mx = (a, b) => a > b ? a : b, mn = (a, b) => a < b ? a : b;
  /* ---- icon geometry (24×24). Strings are SVG path data; a leading '*' means filled. Usable as SVG and canvas Path2D. ---- */
  const c = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
  const l = (...p) => 'M' + p.reduce((s, v, i) => s + (i % 2 ? ' ' : i ? 'L' : '') + v, '');
  const pg = (...p) => l(...p) + 'Z';
  const rc = (x, y, w, h) => pg(x, y, x + w, y, x + w, y + h, x, y + h);
  const ar = (x, y, r, a0, a1) => { const p = a => [x + r * Math.cos(a * Math.PI / 180), y + r * Math.sin(a * Math.PI / 180)]; const [sx, sy] = p(a0), [ex, ey] = p(a1); return `M${sx.toFixed(2)} ${sy.toFixed(2)}A${r} ${r} 0 ${Math.abs(a1 - a0) > 180 ? 1 : 0} 1 ${ex.toFixed(2)} ${ey.toFixed(2)}`; };
  const star = (x, y, r, n = 5) => pg(...Array.from({ length: n * 2 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / n, rr = i % 2 ? r * .45 : r; return [+(x + rr * Math.cos(a)).toFixed(2), +(y + rr * Math.sin(a)).toFixed(2)]; }).flat());
  const flame = (x, y, s = 1) => `M${x} ${y - 9 * s}c${2 * s} ${4 * s} ${6 * s} ${5 * s} ${6 * s} ${10 * s}a${6 * s} ${6 * s} 0 0 1 ${-12 * s} 0c0 ${-3 * s} ${2 * s} ${-4 * s} ${2 * s} ${-7 * s}c${1 * s} ${1 * s} ${2 * s} ${2 * s} ${2 * s} ${4 * s}c${1 * s} ${-2 * s} ${2 * s} ${-4 * s} ${2 * s} ${-7 * s}z`;
  const bolt = (x, y, s = 1) => pg(x + 1 * s, y - 9 * s, x - 5 * s, y + 1 * s, x, y + 1 * s, x - 1 * s, y + 9 * s, x + 5 * s, y - 1 * s, x, y - 1 * s);
  const drop = (x, y, s = 1) => `M${x} ${y - 8 * s}c${3 * s} ${4 * s} ${6 * s} ${7 * s} ${6 * s} ${10 * s}a${6 * s} ${6 * s} 0 0 1 ${-12 * s} 0c0 ${-3 * s} ${3 * s} ${-6 * s} ${6 * s} ${-10 * s}z`;
  const snow = (x, y, r) => [l(x, y - r, x, y + r), l(x - r * .87, y - r / 2, x + r * .87, y + r / 2), l(x - r * .87, y + r / 2, x + r * .87, y - r / 2)].join('');
  const brick = (x, y, w = 10, h = 6) => rc(x, y, w, h);
  const paddle = (y = 19) => rc(4, y, 16, 3);
  const I = {
    // ball physics
    replication: [c(7, 14, 3.5), c(17, 14, 3.5), c(12, 7, 3.5), l(9.5, 11.5, 10.5, 10), l(14.5, 11.5, 13.5, 10)],
    pierce: [c(7, 12, 3.5), l(10, 12, 21, 12), l(18, 9, 21, 12, 18, 15), rc(13, 6, 3, 12)],
    elastic: [c(12, 16, 3), l(3, 4, 8, 12, 12, 4, 16, 12, 21, 4)],
    homing: [c(12, 12, 8), c(12, 12, 4), '*' + c(12, 12, 1.5), l(12, 2, 12, 6), l(12, 18, 12, 22), l(2, 12, 6, 12), l(18, 12, 22, 12)],
    orbitals: [c(12, 12, 3.5), ar(12, 12, 8, 200, 340), ar(12, 12, 8, 20, 160), '*' + c(20, 12, 2), '*' + c(4, 12, 2)],
    fusion: [c(7, 12, 3), c(17, 12, 3), l(10, 12, 14, 12), c(12, 12, 6.5)],
    fragmentation: [c(12, 12, 4), l(12, 2, 12, 5), l(12, 19, 12, 22), l(2, 12, 5, 12), l(19, 12, 22, 12), l(5, 5, 7, 7), l(17, 17, 19, 19), l(19, 5, 17, 7), l(5, 19, 7, 17)],
    phase: [ar(12, 12, 7, 0, 120), ar(12, 12, 7, 180, 300), c(12, 12, 3)],
    mass: [c(12, 13, 7), c(5, 6, 2), l(7, 8, 9, 9.5)],
    memory: [c(18, 7, 3), 'M15 8C10 10 6 14 4 20', 'M12 6C8 7 5 11 3 15'],
    steering: [c(12, 6, 3), 'M12 9C12 15 16 15 18 20', l(15, 19, 18, 20, 18, 17), paddle(21)],
    tether: [c(5, 12, 3), c(19, 12, 3), 'M8 12q2 -4 4 0t4 0'],
    gravity: [c(12, 12, 4), ar(12, 12, 9, 200, 300), ar(12, 12, 9, 20, 120), l(3, 17, 7, 15), l(21, 7, 17, 9)],
    splitter: [c(6, 18, 3), 'M8 16L12 10L8 4', 'M12 10L18 4', l(12, 10, 20, 12)],
    monolith: ['*' + c(12, 12, 8), c(12, 12, 8)],
    swarm: [c(5, 6, 2), c(12, 4, 2), c(19, 7, 2), c(7, 13, 2), c(15, 12, 2), c(10, 19, 2), c(18, 18, 2)],
    // destruction
    chain: [bolt(12, 12, 1), l(3, 5, 6, 8), l(21, 19, 18, 16)],
    collapse: [brick(4, 3), brick(13, 3, 7), brick(7, 10), 'M4 21L8 17L12 21L16 17L20 21', l(12, 16, 12, 19)],
    overkill: [c(6, 12, 3), l(9, 12, 15, 12), l(12, 9, 15, 12, 12, 15), brick(16, 8, 5, 8)],
    fracture: [brick(3, 6, 18, 12), 'M10 6L12 11L9 13L12 18', 'M14 11L18 9'],
    charges: [rc(5, 9, 14, 10), '*' + c(9, 14, 2), '*' + c(15, 14, 2), 'M12 9C12 5 15 5 16 3'],
    shockwave: [c(12, 12, 2.5), ar(12, 12, 6, 0, 360), ar(12, 12, 10, 200, 340), ar(12, 12, 10, 20, 160)],
    debris: [pg(4, 6, 9, 4, 10, 9), pg(14, 3, 19, 6, 16, 10), pg(7, 14, 12, 13, 10, 19), pg(16, 14, 20, 17, 15, 20)],
    reservoir: [rc(6, 5, 12, 15), l(6, 12, 18, 12), '*' + rc(6, 12, 12, 8), l(9, 3, 15, 3)],
    cleave: [brick(3, 8, 6, 8), brick(15, 8, 6, 8), l(2, 20, 22, 4)],
    resonance: [brick(8, 9, 8, 6), ar(12, 12, 7, 200, 340), ar(12, 12, 7, 20, 160), ar(12, 12, 10.5, 210, 330), ar(12, 12, 10.5, 30, 150)],
    mark: [pg(12, 3, 20, 12, 12, 21, 4, 12), '*' + c(12, 12, 2.5)],
    capnet: [rc(4, 6, 6, 12), rc(14, 6, 6, 12), l(7, 3, 7, 6), l(17, 3, 17, 6), bolt(12, 12, .5)],
    conductor: [l(12, 2, 12, 6), bolt(12, 13, .9), brick(6, 20, 12, 2)],
    executioner: [pg(5, 19, 15, 9, 18, 6, 15, 3, 12, 6, 9, 9), l(5, 19, 3, 21)],
    // status
    combustion: [flame(12, 13, 1)],
    frost: [snow(12, 12, 8), l(10, 5, 12, 7, 14, 5), l(10, 19, 12, 17, 14, 19)],
    poison: [drop(12, 12, 1), c(12, 15, 1.5)],
    corrosion: [drop(8, 10, .6), drop(16, 14, .6), 'M3 21h18', l(6, 21, 7, 18, 9, 21)],
    weakpoint: [c(12, 12, 7), l(12, 2, 12, 8), l(12, 16, 12, 22), l(2, 12, 8, 12), l(16, 12, 22, 12)],
    catalyst: [pg(9, 3, 15, 3, 15, 9, 20, 20, 4, 20, 9, 9), l(7, 15, 17, 15)],
    chaos: [flame(7, 11, .45), snow(17, 7, 3), drop(17, 17, .45), bolt(7, 18, .4)],
    prism: [pg(12, 3, 20, 10, 16, 21, 8, 21, 4, 10), l(12, 3, 12, 21), l(4, 10, 20, 10)],
    infection: [c(12, 12, 4), l(12, 3, 12, 8), l(12, 16, 12, 21), l(3, 12, 8, 12), l(16, 12, 21, 12), '*' + c(12, 3, 1.4), '*' + c(12, 21, 1.4), '*' + c(3, 12, 1.4), '*' + c(21, 12, 1.4)],
    // paddle
    charge: [paddle(18), bolt(12, 9, .7)],
    timing: [paddle(18), l(12, 15, 12, 22), c(12, 8, 4), '*' + c(12, 8, 1.5)],
    magnet: ['M6 4v8a6 6 0 0 0 12 0V4', l(3, 4, 9, 4), l(15, 4, 21, 4), rc(6, 4, 3, 4), rc(15, 4, 3, 4)],
    kinetic: [paddle(18), l(3, 12, 9, 12), l(6, 9, 9, 12, 6, 15), c(15, 10, 3)],
    dash: [paddle(14), l(2, 10, 6, 10), l(1, 14, 5, 14), l(2, 18, 6, 18)],
    echo: [paddle(12), 'M4 18h16', l(4, 18, 4, 21), l(20, 18, 20, 21)],
    parry: [pg(12, 3, 19, 6, 19, 12, 12, 21, 5, 12, 5, 6), l(9, 15, 15, 9), l(12, 9, 15, 9, 15, 12)],
    bulwark: [rc(4, 16, 16, 4), rc(2, 14, 4, 8), rc(18, 14, 4, 8), l(12, 3, 12, 11), l(9, 8, 12, 11, 15, 8)],
    barrage: [paddle(19), l(12, 17, 12, 4), l(9, 17, 5, 6), l(15, 17, 19, 6)],
    // resource
    battery: [rc(4, 7, 15, 10), rc(19, 10, 2, 4), '*' + rc(6, 9, 6, 6)],
    engine: [c(12, 12, 6), c(12, 12, 2), l(12, 3, 12, 6), l(12, 18, 12, 21), l(3, 12, 6, 12), l(18, 12, 21, 12)],
    excess: [rc(6, 9, 12, 12), bolt(12, 6, .55), l(4, 4, 6, 6), l(20, 4, 18, 6)],
    combo: [l(3, 18, 9, 12, 13, 15, 21, 6), l(16, 6, 21, 6, 21, 11)],
    heatsink: [rc(6, 9, 12, 12), flame(12, 9, .5), l(9, 13, 9, 18), l(12, 13, 12, 18), l(15, 13, 15, 18)],
    // automation
    turret: [rc(6, 15, 12, 6), c(12, 13, 3), l(12, 10, 12, 3)],
    drone: [rc(8, 10, 8, 5), l(3, 8, 9, 8), l(15, 8, 21, 8), l(6, 8, 8, 10), l(18, 8, 16, 10)],
    artillery: [pg(4, 20, 9, 13, 14, 20), l(9, 13, 18, 5), c(19, 4, 1.5)],
    mines: [c(12, 14, 5), l(12, 4, 12, 9), l(5, 9, 8, 11), l(19, 9, 16, 11), '*' + c(12, 14, 1.5)],
    forge: [rc(4, 15, 16, 5), pg(7, 15, 7, 11, 17, 11, 17, 15), l(12, 11, 12, 3), l(9, 5, 12, 3, 15, 5)],
    conversion: [c(12, 12, 8), l(7, 12, 17, 12), l(14, 9, 17, 12, 14, 15), l(10, 7, 7, 10)],
    // time
    timebank: [l(6, 3, 18, 3), l(6, 21, 18, 21), 'M7 3c0 6 10 6 10 9s-10 3-10 9', 'M17 3c0 6-10 6-10 9s10 3 10 9'],
    overdrive: [ar(12, 15, 8, 180, 360), l(12, 15, 18, 9), l(4, 15, 6, 15), l(18, 15, 20, 15)],
    emergency: [pg(12, 3, 21, 20, 3, 20), l(12, 9, 12, 14), c(12, 17, .6)],
    delayed: [c(12, 13, 7), l(12, 13, 12, 9), l(12, 13, 15, 15), l(10, 3, 14, 3)],
    borrowed: [c(12, 12, 8), l(12, 12, 12, 7), 'M8 20l-4 1 1-4'],
    race: [c(12, 13, 7), l(12, 13, 16, 9), l(10, 3, 14, 3), l(12, 3, 12, 6)],
    plating: [pg(12, 3, 19, 6, 19, 12, 12, 21, 5, 12, 5, 6), ar(12, 12, 4, 180, 360)],
    overpressure: [ar(12, 14, 8, 180, 360), l(12, 14, 17, 8), c(12, 14, 1), ar(12, 14, 11, 200, 340)],
    anchor: [c(12, 5, 2), l(12, 7, 12, 21), 'M5 14a7 7 0 0 0 14 0', l(8, 11, 16, 11)],
    // defense
    net: [l(2, 18, 6, 22, 10, 18, 14, 22, 18, 18, 22, 22), l(2, 14, 6, 18, 10, 14, 14, 18, 18, 14, 22, 18), c(12, 8, 3)],
    lastball: [c(12, 12, 6), '*' + c(12, 12, 3), star(12, 12, 10, 8)],
    compensation: [c(7, 8, 3), c(15, 15, 5), l(9, 10, 12, 13), l(12, 10, 12, 13, 9, 13)],
    streak: [l(4, 20, 4, 14), l(9, 20, 9, 10), l(14, 20, 14, 7), l(19, 20, 19, 3)],
    reconstruct: ['M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z', l(10, 11, 12, 13, 15, 9)],
    absorption: [pg(12, 3, 19, 6, 19, 12, 12, 21, 5, 12, 5, 6), c(12, 11, 2.5)],
    reflect: [pg(12, 3, 19, 6, 19, 12, 12, 21, 5, 12, 5, 6), l(9, 9, 12, 13, 15, 9)],
    // economy
    bounty: [c(12, 12, 7), c(12, 12, 3.5), '*' + c(12, 12, 1.2)],
    flawless: [star(12, 12, 8)],
    treasure: [rc(4, 9, 16, 11), l(4, 13, 20, 13), 'M6 9l2-5h8l2 5', rc(10, 12, 4, 3)],
    dividend: [c(9, 14, 5), c(15, 10, 5)],
    // build-defining
    ascension: [l(4, 20, 12, 4, 20, 20), l(8, 14, 16, 14), l(12, 4, 12, 1)],
    recursion: ['M12 4a8 8 0 1 0 8 8', l(17, 4, 20, 7, 23, 4), c(12, 12, 3)],
    adaptive: [c(12, 12, 7), 'M8 12a4 4 0 0 1 8 0', '*' + c(12, 12, 1.5), l(12, 3, 12, 5)],
    evo: [c(9, 12, 5.5), c(15, 12, 5.5)],
  };
  // Workshop node, ability, pickup, curse and misc icons
  Object.assign(I, {
    hammer: [rc(4, 4, 10, 6), l(9, 10, 18, 21)], crosshair: I.homing, critdmg: [star(12, 12, 9, 6)], crown: [pg(3, 18, 3, 7, 8, 12, 12, 5, 16, 12, 21, 7, 21, 18), l(3, 21, 21, 21)],
    armorcrack: [pg(12, 3, 19, 6, 19, 12, 12, 21, 5, 12, 5, 6), l(11, 6, 13, 11, 10, 13, 12, 18)], balls3: I.replication, alloy: [c(10, 12, 6), l(18, 6, 18, 14), l(14, 10, 22, 10)],
    width: [rc(3, 11, 18, 4), l(2, 7, 6, 7), l(18, 7, 22, 7), l(4, 5, 2, 7, 4, 9), l(20, 5, 22, 7, 20, 9)], drive: [paddle(17), l(4, 10, 20, 10), l(16, 7, 20, 10, 16, 13), l(8, 7, 4, 10, 8, 13)],
    perfect: I.timing, blast: [star(12, 12, 9, 8), c(12, 12, 2.5)], chainb: [rc(3, 9, 8, 6), rc(13, 9, 8, 6), l(9, 12, 15, 12)], keg: I.charges,
    flask: [pg(9, 3, 15, 3, 15, 9, 20, 20, 4, 20, 9, 9)], atom: [c(12, 12, 1.5), 'M3 12a9 4 0 1 0 18 0a9 4 0 1 0 -18 0', 'M7.5 4.2a9 4 60 1 0 9 15.6a9 4 60 1 0 -9 -15.6'],
    gear: I.engine, hull: I.reconstruct, shield: I.absorption, gauge: I.overdrive, hourglass: I.timebank, stopwatch: I.race, battery2: I.battery, bolt: [bolt(12, 12, 1)],
    power: [star(12, 12, 9)], cdr: [c(12, 13, 8), l(12, 13, 12, 8), 'M4 5l3 3'], slots: [rc(3, 6, 5, 12), rc(10, 6, 5, 12), rc(17, 6, 4, 12)],
    coin: [c(12, 12, 8), c(12, 12, 4.5), l(12, 4, 12, 7.5)], cog: I.engine, exchange: [l(4, 8, 18, 8), l(15, 5, 18, 8, 15, 11), l(20, 16, 6, 16), l(9, 13, 6, 16, 9, 19)],
    cards: [rc(4, 6, 9, 13), rc(11, 4, 9, 13)], dice: [rc(4, 4, 16, 16), '*' + c(8, 8, 1.3), '*' + c(16, 16, 1.3), '*' + c(12, 12, 1.3)], banish: [rc(5, 4, 14, 16), l(8, 8, 16, 16), l(16, 8, 8, 16)],
    bookmark: [pg(6, 3, 18, 3, 18, 21, 12, 16, 6, 21)], hand: ['M6 12V7a1.5 1.5 0 0 1 3 0v4V5a1.5 1.5 0 0 1 3 0v6V6a1.5 1.5 0 0 1 3 0v6V8a1.5 1.5 0 0 1 3 0v7a6 6 0 0 1-12 0z'],
    signpost: [l(12, 3, 12, 21), pg(12, 5, 19, 5, 21, 7.5, 19, 10, 12, 10), pg(12, 12, 5, 12, 3, 14.5, 5, 17, 12, 17)], flag: [l(5, 21, 5, 3), pg(5, 4, 18, 4, 15, 8, 18, 12, 5, 12)],
    horns: ['M5 4c0 6 3 9 7 9s7-3 7-9', c(12, 16, 4)], skullcoin: [c(12, 12, 8), c(9.5, 11, 1.5), c(14.5, 11, 1.5), l(10, 16, 14, 16)],
    clover: [c(9, 9, 3.5), c(15, 9, 3.5), c(9, 15, 3.5), c(15, 15, 3.5), l(12, 12, 18, 21)], magnetp: I.magnet, warn: I.emergency, sparkle: [star(12, 12, 9, 4)],
    // abilities
    a_detonator: [rc(8, 10, 8, 10), l(12, 10, 12, 6), rc(9, 3, 6, 3), l(4, 6, 6, 8), l(20, 6, 18, 8)], a_rail: [paddle(19), rc(10, 3, 4, 15)], a_singularity: ['M12 12m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0', 'M12 4a8 8 0 0 1 8 8', 'M12 20a8 8 0 0 1 -8 -8', 'M20 12a8 8 0 0 1 -8 8', 'M4 12a8 8 0 0 1 8 -8'],
    a_recall: [paddle(19), 'M12 4v11', l(8, 11, 12, 15, 16, 11)], a_floor: [rc(2, 17, 20, 4), l(5, 13, 5, 17), l(12, 13, 12, 17), l(19, 13, 19, 17)], a_release: [ar(12, 14, 8, 180, 360), l(12, 14, 7, 9)],
    a_fragstorm: I.fragmentation, a_shockfront: ['M2 18q5-6 10 0t10 0', 'M2 12q5-6 10 0t10 0'], a_counter: [pg(12, 3, 19, 6, 19, 12, 12, 21, 5, 12, 5, 6), l(12, 15, 12, 8), l(9, 11, 12, 8, 15, 11)],
    a_overclock: [c(12, 12, 6), l(12, 12, 15, 9), l(3, 21, 7, 17), l(21, 21, 17, 17)], a_transmute: I.flask, a_bountymark: I.bounty, a_timefield: [rc(2, 13, 20, 8), l(12, 3, 12, 10), 'M8 6l4 4 4-4'],
    a_fusionproto: I.fusion, a_storm: [bolt(7, 12, .6), bolt(17, 12, .6), 'M4 4h16'], a_overstrike: [c(7, 14, 3.5), l(10, 12, 20, 4), l(16, 4, 20, 4, 20, 8), star(18, 18, 3, 4)],
    // pickups
    p_multi: I.replication, p_pierceT: I.pierce, p_coolant: [snow(12, 12, 8)], p_patch: I.net, p_cell: I.battery, p_recharge: I.cdr, p_wide: I.width, p_seeker: I.homing, p_incend: I.combustion,
    p_turretT: I.turret, p_cache: I.cog, p_golden: I.coin, p_disrupt: [c(12, 12, 8), l(6, 6, 18, 18)], p_magnetize: I.magnet, p_overcharge: [bolt(12, 12, 1), c(12, 12, 10)], p_frostbite: I.frost,
    p_splitP: I.splitter, p_timestop: I.timebank, p_mend: I.reconstruct,
    p_accelB: [l(3, 18, 9, 12, 13, 15, 21, 6), l(16, 6, 21, 6, 21, 11)], p_sluggish: [paddle(17), l(8, 10, 4, 13, 8, 16)], p_gremlin: ['M4 18c3-12 6 4 8-4s5 6 8-6'], p_ambush: [c(7, 8, 3), c(17, 8, 3), c(12, 15, 3), l(12, 19, 12, 22)],
    p_shrink: [rc(8, 11, 8, 4), l(2, 13, 6, 13), l(22, 13, 18, 13), l(4, 11, 6, 13, 4, 15), l(20, 11, 18, 13, 20, 15)], p_drain: [rc(4, 7, 15, 10), l(7, 12, 16, 12)], p_heavy: I.mass, p_inverted: [l(4, 8, 20, 8), l(7, 5, 4, 8, 7, 11), l(20, 16, 4, 16), l(17, 13, 20, 16, 17, 19)], p_jinx: [c(12, 12, 8), 'M8 15c2-3 6-3 8 0', '*' + c(9, 10, 1), '*' + c(15, 10, 1)],
    skull: [c(12, 10, 7), c(9.5, 10, 1.8), c(14.5, 10, 1.8), l(9, 17, 9, 21), l(12, 17, 12, 21), l(15, 17, 15, 21)],
  });
  Object.assign(I, {
    rowbreak: [brick(2, 9, 6, 6), brick(9, 9, 6, 6), brick(16, 9, 6, 6), 'M2 19l4-3 4 3 4-3 4 3 4-3'],
    charm: [c(9, 9, 3.5), c(15, 9, 3.5), c(9, 15, 3.5), c(15, 15, 3.5), star(19, 4, 2.5, 4)],
    sentry: [rc(2, 8, 5, 9), l(7, 12.5, 14, 12.5), rc(17, 8, 5, 9), l(17, 12.5, 10, 12.5), '*' + c(12, 12.5, 1.4)],
    magma: [brick(4, 3, 16, 6), drop(9, 15, .45), drop(15, 17, .45), l(4, 21, 20, 21)],
    permafrost: [snow(12, 10, 7), l(3, 20, 21, 20), l(6, 20, 8, 17), l(12, 20, 12, 17), l(18, 20, 16, 17)],
    keen: [l(4, 20, 18, 6), l(15, 4, 20, 9), l(6, 13, 11, 18), star(19, 18, 3, 4)],
    livewire: [rc(3, 8, 13, 9), rc(16, 11, 2, 3), 'M8 12.5h2l1-2 1 4 1-2h2', l(19, 6, 22, 3)],
    comet: [c(17, 7, 3.5), 'M14 10L4 20', 'M15 12L8 19', 'M12 9L5 16'],
    p_fury: [star(12, 12, 9, 6), l(12, 8, 12, 13), c(12, 16, .6)], p_deck: [rc(4, 6, 9, 13), rc(11, 4, 9, 13), l(15, 9, 15, 13), l(13, 11, 17, 11)],
    p_secondwind: ['M3 9h11a3 3 0 1 0-3-3', 'M3 14h15a3 3 0 1 1-3 3'], p_tremor: [brick(4, 6, 16, 8), 'M3 19l3-2 3 2 3-2 3 2 3-2 3 2'],
    p_blackout: [c(12, 12, 8), '*M12 4a8 8 0 0 0 0 16z'], p_repel: [paddle(19), l(12, 14, 12, 4), l(9, 7, 12, 4, 15, 7), l(5, 12, 2, 9), l(19, 12, 22, 9)],
    opening: [c(12, 12, 4), l(12, 2, 12, 6), l(12, 18, 12, 22), l(2, 12, 6, 12), l(18, 12, 22, 12), star(12, 12, 2, 4)],
    record: [l(4, 20, 4, 14), l(10, 20, 10, 10), l(16, 20, 16, 6), star(19, 4, 3, 5)], second: ['M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z', l(12, 9, 12, 14), l(9.5, 11.5, 14.5, 11.5)],
    potion: [pg(10, 3, 14, 3, 14, 8, 18, 12, 18, 20, 6, 20, 6, 12, 10, 8), l(6, 14, 18, 14)], trophy: ['M7 4h10v5a5 5 0 0 1-10 0z', 'M7 6H4a3 3 0 0 0 3 4', 'M17 6h3a3 3 0 0 1-3 4', l(12, 14, 12, 18), l(8, 20, 16, 20)],
  });
  I.thunderhead = ['M6 13a4 4 0 0 1 1-7.9A5 5 0 0 1 17 6a3.5 3.5 0 0 1 1 7z', bolt(12, 17, .45)];
  I.bloodpact = [drop(12, 12, 1), l(9, 13, 15, 13)];
  I.bumpers = [c(8, 9, 4), c(16, 15, 4), c(8, 9, 1.5), c(16, 15, 1.5), l(3, 21, 21, 21)];
  I.polarity = ['M7 4v9a5 5 0 0 0 10 0V4', l(4, 4, 10, 4), l(14, 4, 20, 4), l(7, 8, 10, 8), l(14, 8, 17, 8)];
  I.midas = [c(12, 13, 7), 'M9 10l3-4 3 4', l(9, 14, 15, 14)];
  I.lance = [l(12, 2, 12, 18), 'M8.5 6L12 2l3.5 4', l(7, 21, 17, 21), l(9, 18, 15, 18)];
  I.portals = [c(6.5, 12, 4.5), c(17.5, 12, 4.5), c(6.5, 12, 1.5), c(17.5, 12, 1.5), l(11, 12, 13, 12)];
  I.metronome = ['M7 21h10L13.5 3h-3z', l(12, 16, 17, 6), l(9, 17, 15, 17)];
  I.tidal = ['M2 16q3-3 6 0t6 0t6 0', 'M2 20q3-3 6 0t6 0t6 0', 'M5 10q4-6 10-2'];
  I.relic = [pg(12, 2, 20.7, 7, 20.7, 17, 12, 22, 3.3, 17, 3.3, 7), star(12, 12, 4.5, 5)];
  I.keystones = [pg(12, 3, 20, 9, 17, 20, 7, 20, 4, 9), l(12, 3, 12, 20)];
  /* ---- clearer one-liners (kept short; glossary terms are underlined in the game and explained on hover) ---- */
  const SHORT2 = {
    replication: 'Every few kills, an extra ball spawns.', pierce: 'Ball passes through bricks it destroys.', elastic: 'Wall bounces power up the next hit.',
    homing: 'Ball curves gently toward bricks.', orbitals: 'Orbs circle the ball and hit bricks.', fusion: 'Extra balls attract and merge into big ones.',
    fragmentation: 'Big hits spray shards at nearby bricks.', phase: 'Every 5 s the ball passes through bricks.', mass: 'Ball grows heavier with each brick hit.',
    memory: 'Kills send an echo along the ball path.', tether: 'A beam between your balls hurts bricks.', splitter: 'Rebounds split off short-lived ghost balls.',
    monolith: 'One giant, hard-hitting main ball.', swarm: 'Extra small balls that grow with kills.', chain: 'Hits can arc lightning to nearby bricks.',
    collapse: 'Destroyed bricks crush the row above.', overkill: 'Overkill damage jumps to the next brick.', fracture: 'Hits crack bricks; cracks add damage taken.',
    charges: 'Charges build on bricks, then explode.', shockwave: 'Every few hits, a damaging ring expands.', debris: 'Destroyed bricks fling chunks at others.',
    reservoir: 'Bricks store damage, release it on death.', cleave: 'Hits also strike the brick behind.', resonance: 'Kills pulse damage into damaged bricks.',
    mark: 'Marked bricks take more; mark jumps on death.', capnet: 'Shock charges bricks until they discharge.', conductor: 'Ceiling bounces call lightning strikes.',
    executioner: 'Instantly destroy low-health bricks.', combustion: 'Hits add heat: burn, then explode.', frost: 'Hits add chill: freeze, then shatter.',
    poison: 'Hits add poison that stacks forever.', corrosion: 'Hits strip armor and weaken bricks.', weakpoint: 'Weak-point reticles: hit them for huge crits.',
    catalyst: 'Statuses on one brick react far harder.', chaos: 'Ball cycles fire, frost, poison, shock.', prism: 'Crystal bricks split your projectiles.',
    infection: 'Infected bricks burst into spores on death.', charge: 'Hold Space to charge the next rebound.', timing: 'Perfect rebounds blast nearby bricks.',
    magnet: 'Catch the ball (hold Space) and aim it.', kinetic: 'Moving the paddle fast adds hit power.', dash: 'Shift to dash; dash rebounds hit harder.',
    echo: 'A ghost paddle saves a few misses.', parry: 'Move fast into shots to bat them back.', bulwark: 'Paddle ends deflect shots, rebound harder.',
    barrage: 'Rebounds fire a fan of bolts upward.', battery: 'Ball travel charges a big blast.', engine: 'Kills give energy and cut cooldowns.',
    excess: 'Energy beyond the cap fires bolts.', combo: 'Combos pay out damage bursts.', heatsink: 'Heat you apply builds a firestorm.',
    turret: 'A turret on the paddle fires at bricks.', drone: 'A drone shoots down enemy shots.', artillery: 'Shells the densest group of bricks.',
    mines: 'Kills leave mines that blow on contact.', forge: 'Kills build homing missiles.', conversion: 'Destroyed enemies fight for you.',
    timebank: 'Fast kills bank seconds; T rewinds speed.', overdrive: 'Higher game speed = more damage.', emergency: 'Slow-mo when your last ball would be missed.',
    delayed: 'Hits repeat a second later.', borrowed: 'Speed frozen early, rises faster later.', race: 'Clear fast for bonus points and scrap.',
    plating: 'New speed bands give nets and absorbs.', overpressure: 'At high speed, hits burst outward.', anchor: 'Your last ball rewinds instead of being lost.',
    net: 'Floor nets bounce falling balls.', lastball: 'Your last ball hits much harder.', compensation: 'Each lost ball powers up the rest.',
    streak: 'Levels without losing a life stack power.', reconstruct: 'Clears give fragments that rebuild lives.', absorption: 'Plating blocks enemy shots.',
    reflect: 'Blocked shots fire back at bricks.', bounty: 'Bounty bricks pay huge points.', flawless: 'No-life-lost streaks boost points.',
    treasure: 'Overkill damage pays points.', dividend: 'Scrap boosts your damage.', ascension: 'Perfects stack power; edge hits lose it.',
    recursion: 'Chain effects can echo again.', adaptive: 'Hitting the same brick again ramps damage.', gravity: 'Balls pull shards in and boost them.',
    bumpers: 'Pinball bumpers power up the ball.', polarity: 'Match the ball colour to the brick.', midas: 'Kills turn neighbours to gold.',
    lance: 'Hold still, then fire a lance upward.', portals: 'Two linked wormholes power the ball.', metronome: 'Rebounds on the beat hit harder.',
  };
  /* ---- glossary: every term used in descriptions ---- */
  const GLOSS = {
    'ball damage': ['Ball damage', 'How hard your main ball hits. Most effects deal a % of it.'],
    'direct hit': ['Direct hit', 'The ball itself hitting a brick — not explosions, arcs, shards or turrets.'],
    'rebound': ['Rebound', 'The ball bouncing off your paddle.'],
    'perfect': ['Perfect hit', 'A rebound off the light centre band of the paddle: the next brick hit deals ×1.5 and you gain energy.'],
    'crit': ['Critical hit', 'A random chance for ×2 damage (Workshop and upgrades raise both).'],
    'ghost ball': ['Ghost ball', 'A see-through extra ball that lives a few seconds. It deals damage, you never need to catch it, and losing it costs nothing.'],
    'shard': ['Shards', 'Small projectiles that fly to nearby bricks for a % of ball damage.'],
    'heat': ['Heat', 'Builds with each hit. At 100 the brick burns (damage every second), then explodes.'],
    'burn': ['Burning', 'Damage every second after a brick reaches 100 heat.'],
    'chill': ['Chill', 'Builds with each hit. At 100 the brick freezes for 3 s; the next hit shatters it for bonus damage.'],
    'frozen': ['Frozen', 'A brick at 100 chill, for 3 s. The next direct hit shatters it for extra damage.'],
    'poison': ['Poison', 'Damage every second. Stacks forever — every new dose adds up.'],
    'corrosion': ['Corrosion', 'Strips armor plates and makes the brick take more damage per stack.'],
    'crack': ['Cracks', 'Each crack makes a brick take more damage; cracks can spread.'],
    'mark': ['Mark', 'The brick takes extra damage; when it dies the mark jumps to neighbours (the moving dot you see).'],
    'armor': ['Armor', 'Grey plates. While any plate remains, direct hits deal 60% less and everything else 40% less. Each direct hit strips plates.'],
    'energy': ['Energy', 'Charges your abilities (Q / E / R). Earned from kills, perfect hits and over time.'],
    'scrap': ['Scrap', 'Run money for merchants and events. Gone when the run ends.'],
    'combo': ['Combo', 'Kills in quick succession. Each step adds +1% points (max +50%); breaks after 3.5 s without a kill.'],
    'secondary': ['Secondary damage', 'Any damage that isn’t a direct hit: explosions, arcs, shards, turrets, statuses.'],
    'overkill': ['Overkill', 'Damage beyond what was needed to destroy a brick.'],
    'orb': ['Orbs (satellites)', 'Small balls that circle your ball and damage bricks they touch.'],
    'safety net': ['Safety net', 'A net at the floor that bounces a falling ball back up once per charge.'],
    'net': ['Safety net', 'A net at the floor that bounces a falling ball back up once per charge.'],
    'absorb': ['Absorb', 'Plating that blocks one enemy shot per charge.'],
    'relic': ['Relic', 'A rare pickup that lasts the whole run. Copies stack.'],
    'evolution': ['Evolution', 'Own two linked upgrades at rank 3 and an evolution card can appear: a new, stronger effect on top of both.'],
    'synergy': ['Synergy', 'Two linked upgrades. Each owned partner gives an upgrade +10% damage (max +50%), and some pairs react specially.'],
    'rank': ['Rank', 'Picking an upgrade you already own adds a rank: its numbers grow.'],
    'milestone': ['Milestone', 'A rank (★) that unlocks an extra effect for that upgrade.'],
    'game speed': ['Game speed', 'Rises the longer a level takes; resets each level and when you lose a life.'],
    'band': ['Speed band', 'Named game-speed tiers: Normal, Accelerated ×1.25, Dangerous ×1.6, Overdrive ×2.2, Critical ×3.2.'],
    'charge': ['Charges', 'Red studs planted on a brick; when it holds enough, or dies, they explode.'],
    'weak point': ['Weak point', 'A pulsing reticle on a brick: a direct hit there is a huge crit.'],
    'bounty': ['Bounty', 'A gold, pulsing brick worth many times the points.'],
    'spore': ['Spores', 'Green projectiles from infected bricks that infect and damage others.'],
    'infect': ['Infection', 'Green spots on a brick: when it dies it bursts into spores.'],
    'shield coil': ['Shield coil', 'A copper brick that makes linked bricks take only 15% damage until it breaks.'],
    'ability': ['Abilities', 'Active powers on Q / E / R. Unlock them in the Workshop → Abilities, equip them there, use them with energy.'],
    'pickup': ['Pickups', 'Things that fall from bricks. Green round = good, red spiky = hazard, gold hexagon = relic.'],
    'echo': ['Echo', 'A copy that repeats an effect at reduced strength.'],
    'mastery': ['Mastery', 'Permanent per-upgrade levels. Owning an upgrade at the end of a run earns XP equal to its rank; each level gives it +3% damage (max 10).'],
    'pressure': ['Pressure', 'Optional difficulty tiers chosen in the menu: tougher bricks for many more points. Reach level 15 to unlock the next one.'],
    'tremor': ['Tremor', 'A shock along a brick row that damages each brick in it.'],
  };
  Object.assign(GLOSS, {
    'empower': ['Empowered', 'A temporary boost: the next hit(s) of that ball deal extra damage (shown on the card). It is used up when the ball hits a brick.'],
    'energize': ['Energized', 'Same as empowered: a dash rebound charges the ball so its next brick hit(s) deal more and can pierce.'],
    'absorption': ['Absorption', 'Plating on your paddle. Each charge blocks one enemy shot completely, then recharges over time.'],
    'draft': ['Draft', 'The upgrade choice after a level: pick one card. Rerolling shows new cards; banishing removes a card from the run.'],
    'reroll': ['Reroll', 'Replace all cards in the current draft with new ones. Limited per run.'],
    'banish': ['Banish', 'Remove a card from the current run so it is never offered again.'],
    'ring': ['Ring', 'A circle of force that expands from a point and damages every brick it passes (each brick once).'],
    'shockwave': ['Shockwave', 'An expanding ring that damages every brick it passes once.'],
    'release': ['Release', 'Stored damage or charge is let out all at once as a hit or explosion.'],
    'critical': ['Critical hit', 'A random chance for ×2 damage (Workshop and upgrades raise both).'],
    'partner': ['Partner', 'An upgrade linked to another in a synergy. Owning partners gives each of them +10% damage (max +50%).'],
    'main ball': ['Main ball', 'Your original ball (the white one). Extra balls are tinted and usually weaker.'],
    'power': ['Power', 'A ball’s damage per hit, before bonuses. Extra balls usually have a % of the main ball’s power.'],
    'bolt': ['Bolt', 'A small fast projectile fired by turrets, sentries and upgrades; it hits one brick.'],
    'projectile': ['Projectile', 'Anything that flies and hits bricks: shards, bolts, missiles, shells, echoes.'],
    'missile': ['Missile', 'A homing projectile that explodes on impact.'],
    'homing': ['Homing', 'Curves toward the nearest brick on its own.'],
    'shock': ['Shock', 'Electric damage (chain lightning, arcs, storms). Builds charge on bricks with Capacitor Network.'],
    'arc': ['Arc', 'A lightning jump from one brick to a nearby one.'],
    'chain': ['Chain', 'An effect that jumps from brick to brick, weaker each jump.'],
    'neighbour': ['Neighbours', 'Bricks touching or very close to the one being hit.'],
    'stack': ['Stacks', 'Copies of the same effect on a brick or ball; each stack adds more.'],
    'blast': ['Blast / explosion', 'Damage to every brick within the listed radius around a point.'],
    'radius': ['Radius', 'How far an area effect reaches, in arena pixels (the arena is 1280 wide).'],
    'pierce': ['Pierce', 'Passes through a brick instead of bouncing off it.'],
    'cooldown': ['Cooldown', 'Real seconds before something can trigger or be used again.'],
    'real second': ['Real seconds', 'Clock time; not sped up by game speed.'],
    'game-second': ['Game seconds', 'Time that runs faster as game speed rises (×2 speed = 2 game seconds per real second).'],
    'streak': ['Streak', 'A run of levels in a row without losing a life.'],
    'dash': ['Dash', 'Press Shift (or LB/RB) to burst the paddle sideways. With Dash Impact, a rebound during a dash energizes the ball.'],
    'edge': ['Paddle edge', 'The outermost tips of the paddle; rebounds there go sharply sideways.'],
    'turret': ['Turret', 'A gun mounted on your paddle or walls that fires bolts on its own.'],
    'pulse': ['Pulse', 'A one-off burst of damage to several bricks at once.'],
    'enemy': ['Enemies', 'Moving machines among the bricks that shoot or interfere; they count as bricks for damage.'],
    'hostile': ['Hostile shots', 'Enemy and cannon shells aimed at your paddle; a hit stuns it briefly.'],
    'elite': ['Elite', 'A tougher route level: +80% brick health, more armor, 2.5× points and +1 draft choice.'],
    'boss': ['Boss', 'A multi-part machine every 10th level; destroy its core. Pays a relic and an extra draft.'],
    'serve': ['Serve', 'The start of a level or life: the ball waits until you drop it with Space, a click or a tap.'],
    'crystal': ['Crystal', 'A shiny facet on a brick (from Prism): projectiles passing through it split into copies.'],
    'status': ['Status', 'A lasting effect on a brick: heat, chill, poison, corrosion, cracks, mark, charges, infection.'],
    'storey': ['Storey', 'A row of bricks above another; Collapse damage falls through them one storey at a time.'],
    'discharge': ['Discharge', 'A capacitor letting all its charge out as a lightning burst.'],
    'capacity': ['Capacity', 'The most you can hold (e.g. energy capacity = the top of the energy bar).'],
    'family': ['Upgrade family', 'One upgrade line (e.g. Chain Conduction). Picking it again ranks it up.'],
    'curse': ['Curse', 'A run-long drawback taken in exchange for something; each one also adds points.'],
    'route': ['Route', 'The path chosen between levels: battle, elite, event, merchant, recovery, vault, treasure or boss.'],
    'fragment': ['Fragments', 'Reconstruction pieces: collect enough to rebuild a life.'],
    'escalation': ['Escalation', 'How fast game speed rises during a level.'],
    'overflow': ['Overflow', 'Energy or damage beyond the maximum, which some upgrades turn into something useful.'],
    'satellite': ['Orbs (satellites)', 'Small balls that circle your ball and damage bricks they touch.'],
    'tether': ['Tether', 'A beam between two of your balls; bricks it crosses take damage every second.'],
    'momentum': ['Momentum', 'Stored movement energy from your paddle or ball that a later hit spends for damage.'],
    'telegraph': ['Telegraphed', 'Shown in advance (a red marker) before it fires, so you can dodge.'],
    'densest': ['Densest group', 'The spot with the most bricks packed together.'],
    'formation': ['Formation', 'The layout of bricks in a level.'],
    'phase': ['Phasing', 'Passing through bricks without bouncing, while still damaging them.'],
  });
  Object.assign(GLOSS, {
    'target': ['Target', 'Anything you can damage: a brick, an enemy or a boss part.'],
    'kill': ['Kill', 'Destroying a brick or enemy (anything that reaches 0 health).'],
    'shot': ['Shot', 'A projectile fired by an enemy, a boss or a hostile brick. Getting hit stuns the paddle.'],
    'debris': ['Debris', 'Chunks thrown out when a brick is destroyed (with Debris Weaponization). They fly on and damage what they hit.'],
    'column': ['Column', 'A vertical line of bricks (the same x position, all the way up).'],
    'lightning': ['Lightning', 'Shock damage that jumps from target to target. It counts as shock for statuses.'],
    'plate': ['Armor plate', 'One layer of armor. Each plate cuts damage until it is stripped (see Armor).'],
    'cluster': ['Densest cluster', 'The spot with the most living bricks packed together; area effects aim there.'],
    'beam': ['Beam', 'A straight line of damage hitting everything along it.'],
    'stun': ['Stun', 'A stunned paddle can’t move or hit for a moment (from hostile shots).'],
    'weapon': ['Automated weapon', 'Anything that fires on its own: turrets, drones, artillery, mines, sentries.'],
    'infection': ['Infection', 'Poison that spreads: an infected brick passes it to neighbours when it dies.'],
    'lava': ['Lava', 'Burning ground left behind (Molten Core): bricks touching it keep taking fire damage.'],
    'gravity': ['Gravity well', 'A point that pulls balls, debris and fragments toward it.'],
    'drone': ['Drone', 'A small helper that flies around, shooting down hostile shots and striking bricks.'],
    'time bank': ['Time Bank', 'Stores calm time while the game is slow; spend it later to wind the level timer back.'],
    'catch': ['Catch', 'Getting the paddle under a falling ball or pickup.'],
    'points': ['Points', 'Earned by destroying bricks; spent in the Workshop between runs. Higher speed bands and combos give more.'],
    'workshop': ['Workshop', 'Permanent upgrades bought with points between runs. They apply to every future run.'],
    'secondary': ['Secondary ball', 'Any extra ball besides your main ball. Losing one costs nothing.'],
    'trialchip': ['Time Trial (this level)', 'Clear this level before game speed reaches Dangerous (×1.6) to earn +150% of its points.'],
    'huntchip': ['Hunt (this level)', 'Clear this elite level without losing a life to win the promised relic and +15 scrap.'],
    'lost ball': ['Lost ball', 'A ball that falls past the paddle (and past any safety net). Losing your last ball costs a life.'],
    'last ball': ['Last ball', 'Your only ball still in play. When it is lost you lose a life.'],
    'life': ['Life', 'You start with 3. You lose one when your last ball is lost; at 0 the run ends.'],
    'clear': ['Clear', 'Finishing a level by destroying every brick (indestructible ones don’t count). Clears lead to the draft and the route choice.'],
    'fully charged': ['Fully charged', 'A brick holding the maximum number of charges for that upgrade. Reaching it triggers the effect at once.'],
    'charged': ['Charged', 'Holding stored charge, for example from Detonation Charges, Capacitor Network or a held Charged Rebound.'],
    'rewind': ['Rewind', 'Moves something back in time: a ball returns to where it was, or the level timer runs back so game speed drops.'],
    'level timer': ['Level timer', 'Counts real seconds since you served. Game speed rises as it grows; rewinding it lowers the speed again.'],
    'difficult': ['Difficult clear', 'A clear in the Normal speed band (fast), or of an elite or boss level.'],
    'indestructible': ['Indestructible', 'Steel bricks that can’t be destroyed and don’t need to be for a clear.'],
    'gold brick': ['Gold brick', 'Worth extra points when destroyed.'],
    'fuse brick': ['Fuse brick', 'Explodes when destroyed, damaging its neighbours.'],
    'strongbox': ['Strongbox', 'A tough brick that always drops a good pickup.'],
    'hazard': ['Hazard', 'A bad (red) pickup. Dodge it: only catching it with the paddle applies it.'],
    'timed': ['Timed', 'Lasts for a set number of seconds, shown as a chip at the top of the arena.'],
    'whole run': ['Whole run', 'Stays until the run ends (unless something removes it).'],
    'this level': ['This level', 'Ends when the current level is cleared.'],
    'next level': ['Next level', 'Only affects the level right after this choice.'],
    'perfect serve': ['Perfect serve', 'A serve released right as the aim needle is centred.'],
    'reserve': ['Reserve', 'Keep one offered card for a later draft instead of taking it now.'],
    'merchant': ['Merchant', 'A route stop where you spend scrap on ranks, new upgrades and relics, or sell upgrades.'],
    'event': ['Event', 'A route stop with a choice. Most options trade something away: a life, a curse, a tougher next level or an upgrade.'],
    'recovery': ['Recovery', 'A route stop to heal, lift a curse, add nets or refill energy.'],
    'vault': ['Research vault', 'A route stop offering a new family, +2 ranks or an evolution.'],
    'paddle speed': ['Paddle speed', 'How fast the paddle moves with keys or a gamepad (the mouse is always direct).'],
    'slow motion': ['Slow motion', 'Everything in the arena runs slower while your paddle moves at full speed.'],
    'fusion': ['Fusion', 'Two balls merging into one bigger ball that keeps most of both balls’ power.'],
    'fuse': ['Fuse', 'Two balls merging into one bigger ball that keeps most of both balls’ power.'],
  });
  const ALIAS = { targets: 'target', kills: 'kill', killed: 'kill', shots: 'shot', columns: 'column', plates: 'plate', stunned: 'stun', stuns: 'stun', weapons: 'weapon', 'automated weapons': 'weapon', infected: 'infection', drones: 'drone', 'gravity well': 'gravity', 'densest cluster': 'cluster', beams: 'beam', catches: 'catch', caught: 'catch', 'secondary balls': 'secondary', 'extra balls': 'secondary', 'extra ball': 'secondary', 'lost balls': 'lost ball', 'balls lost': 'lost ball', 'ball lost': 'lost ball', clears: 'clear', cleared: 'clear', clearing: 'clear', 'full charge': 'fully charged', 'full charges': 'fully charged', rewinds: 'rewind', rewound: 'rewind', lives: 'life', hazards: 'hazard', fusing: 'fusion', fused: 'fusion', fuses: 'fusion', 'difficult clears': 'difficult', 'gold bricks': 'gold brick', strongboxes: 'strongbox', 'fuse bricks': 'fuse brick', 'level timer': 'level timer', releasing: 'release', energizing: 'energize', empowering: 'empower', empowerment: 'empower', criticals: 'critical', crits: 'crit', partners: 'partner',
    neighbor: 'neighbour', neighbors: 'neighbour', neighbours: 'neighbour', absorbed: 'absorb', absorbs: 'absorb', absorbing: 'absorb', drafts: 'draft', rings: 'ring',
    'game-seconds': 'game-second', 'game seconds': 'game-second', 'game-s': 'game-second', 'real seconds': 'real second', satellites: 'satellite', storeys: 'storey', escalates: 'escalation',
    telegraphed: 'telegraph', formations: 'formation', phased: 'phase', phasing: 'phase', fragments: 'fragment', statuses: 'status', bolts: 'bolt', projectiles: 'projectile', missiles: 'missile', enemies: 'enemy' };
  const GL_KEYS = Object.keys(GLOSS).concat(Object.keys(ALIAS)).sort((a, b) => b.length - a.length);
  const GL_RE = new RegExp('\\b(' + GL_KEYS.map(k => k.replace(/ /g, '[ -]')).join('|') + ')(s|es|ed|d|ing)?\\b', 'i');
  /** Wraps glossary terms in already-escaped text so they can be hovered. Each term is linked once per text. */
  function gloss(html) {
    const seen = new Set(); let out = '', rest = html, guard = 0;
    while (rest && guard++ < 30) { const m = rest.match(GL_RE); if (!m) break;
      let key = GL_KEYS.find(k => new RegExp('^' + k.replace(/ /g, '[ -]') + '$', 'i').test(m[1])); if (key && ALIAS[key.toLowerCase()]) key = ALIAS[key.toLowerCase()];
      out += rest.slice(0, m.index); if (key && !seen.has(key)) { seen.add(key); out += `<span class="term" data-tt="g:${key}">${m[0]}</span>`; } else out += m[0]; rest = rest.slice(m.index + m[0].length); }
    return out + rest;
  }
  /* ---- what specific pairs do together (beyond the shared +10% synergy damage) ---- */
  const SYNTEXT = {
    'bumpers+elastic': 'Pinball Wizard: bumps count as wall bounces and stack Elasticity.', 'bumpers+kinetic': 'Bumped balls carry both bonuses into the next hit.', 'bumpers+portals': 'Bumpers send balls into wormholes for double power-ups.',
    'polarity+timing': 'Perfect rebounds pick your colour on purpose at Polarity rank 10.', 'mark+polarity': 'Marked bricks of your colour take both bonuses.', 'chaos+polarity': 'Two random-colour systems: big swings both ways.',
    'bounty+midas': 'King Midas: gilding spreads and gilded bricks burst into shrapnel.', 'midas+treasure': 'Overkill on gilded bricks pays 4× the points.', 'dividend+midas': 'Gilded bricks drop scrap, and scrap raises your damage.',
    'charge+lance': 'Impaler: lances fire three abreast and ignore armor.', 'lance+pierce': 'The lance clears a column; the ball pierces through what is left.', 'lance+metronome': 'Brace, then release on the beat: two multipliers on one rebound.',
    'homing+portals': 'Event Horizon: wormholes pull balls in; each pass powers 50% more.', 'memory+portals': 'Trajectory echoes replay through the wormholes too.',
    'metronome+timing': 'Syncopation: perfect rebounds always count as on the beat.', 'combo+metronome': 'On-beat rebounds keep the ball hitting, so combos climb.', 'metronome+streak': 'Rhythm and survival: two stacking bonuses for steady play.',
    'combustion+frost': 'Thermal shock: heat and chill on one brick burst for big damage and strip armor.',
    'combustion+poison': 'Toxic flare: poison on a burning brick explodes.',
    'corrosion+poison': 'Rot: 3+ corrosion stacks make poison hit 50% harder.',
    'catalyst+combustion': 'Catalyst triples thermal shock and toxic flare.', 'catalyst+frost': 'Catalyst triples thermal shock.', 'catalyst+poison': 'Catalyst makes toxic flare consume all poison for more.',
    'combustion+magma': 'Molten Core needs burning bricks — Combustion makes them.', 'frost+permafrost': 'Permafrost needs frozen bricks — Frost makes them.',
    'capnet+chain': 'Arcs count as shock and build capacitor charge.', 'replication+tether': 'More balls = more beams.', 'mark+weakpoint': 'Marks and weak-point crits multiply.',
    'gravity+mines': 'Gravity drags shards and mines toward clusters.', 'comet+overdrive': 'Comet Trail scales with game speed; Overdrive makes speed pay.',
    'fusion+replication': 'Spawned balls fuse into big ones.', 'collapse+rowbreak': 'Tremor kills collapse the bricks above.',
    'executioner+mark': 'Marks push bricks under the execute line sooner.', 'chain+keen': 'Crit slashes and lightning arcs both spread a hit to neighbours.',
    'debris+mines': 'Every kill both drops a mine and flings chunks.', 'bounty+executioner': 'Execute bounties for fast points.',
    'drone+turret': 'Drone shoots down shots so the turret keeps firing.', 'ascension+timing': 'Perfect rebounds both blast and stack Ascension.',
    'sentry+turret': 'Two gun lines: walls and paddle.', 'battery+livewire': 'Battery blasts and Live Wire hits both love a full bar.', 'debris+magma': 'Lava kills fling debris chunks too.',
    'catalyst+permafrost': 'Frozen bricks take more from every reaction.', 'combustion+comet': 'Comet trail adds heat as it passes.',
  };
  function synText(a, b) { const k = [a, b].sort().join('+'); return SYNTEXT[k] || null; }
  for (const [k, v] of [['p_recharge', 'cdr'], ['p_wide', 'width'], ['p_cache', 'cog'], ['p_golden', 'coin'], ['a_transmute', 'flask'], ['magnetp', 'magnet'], ['gear', 'engine'], ['cog', 'engine']]) if (!I[k] || !I[k].length) I[k] = I[v];
  for (const k in I) if (!I[k]) delete I[k];
  /* ---- stat lines: [label, value]. Cards show changed values as "now → next". ---- */
  const S = {
    replication: r => [['Every', `${mx(4, 14 - r)} kills`], ['New ball power', pct(.5 * (r >= 10 ? 1.25 : 1) * (1 + r * .03))], ['Ball cap', '16, then shard bursts']],
    pierce: r => [['Punch-through', `${f1(.6 + r * .6)}× own damage`], ['Refills', 'at the paddle']],
    elastic: r => [['Per wall bounce', '+' + pct(.12 + r * .03)], ['Max stacks', 4 + 2 * r]],
    homing: r => [['Turn rate', f2(mn(4, .5 + r * .35)) + ' rad/s'], ['Applies to', r >= 5 ? 'all balls' : 'main ball']],
    orbitals: r => [['Satellites', mn(6, 1 + (r >> 1))], ['Each hits for', pct((.3 + r * .12) * (r > 10 ? 1 + (r - 10) * .15 : 1))]],
    fusion: r => [['Fused gain', pct(1.15 + r * .05)], ['Into main ball', r >= 5 ? 'yes (50%)' : 'from rank 5']],
    fragmentation: r => [['Shards', mn(8, 2 + (r >> 1))], ['Shard damage', pct(.3 + r * .06)]],
    phase: r => [['Phase every', '5 s'], ['Phase lasts', f1(mn(2.5, .6 + r * .15)) + ' s']],
    mass: r => [['Per hit', `+${pct(.05 + r * .02)} dmg`], ['Max stacks', 10]],
    memory: r => [['Echo damage', pct(.4 + r * .1)], ['Cooldown', '1.5 s']],
    steering: r => [['Reserve', f1(1.5 + r * .4) + ' s'], ['Turn', f1(2.4 + r * .3) + ' rad/s'], ['Refill per rebound', f1(.5 + r * .1) + ' s']],
    tether: r => [['Line damage', pct(.5 + r * .25) + '/s']],
    gravity: r => [['Pull range', IB.U.bwShort(mn(320, 160 + r * 15))], ['Shard bonus', '+' + pct(.25 + r * .1)]],
    splitter: r => [['Every', `${mx(3, 8 - (r >> 1))} rebounds`], ['Ghost power', pct(.5 + r * .05)], ['Ghost life', f1(2.5 + r * .2) + ' s']],
    monolith: r => [['Main ball damage', '×' + f1(1.5 + r * .3)], ['Absorbs new balls', '35% each']],
    swarm: r => [['Extra balls', mn(6, 1 + (r >> 1))], ['Ball damage', '60%'], ['Growth per kill', '+' + pct(.01 * r)]],
    chain: r => [['Chance', pct(mn(1, .25 + r * .06))], ['Jumps', mn(6, 1 + (r >> 1))], ['Arc damage', pct((.4 + r * .06) * (r > 10 ? 1 + (r - 10) * .08 : 1))]],
    collapse: r => [['First storey', pct(mn(.9, .6 + r * .2)) + ' of blow'], ['Storeys', mn(6, 1 + Math.floor(r / 3))]],
    overkill: r => [['Carried', pct(mn(.9, .4 + r * .1))], ['Split into', mn(4, r > 5 ? 1 + Math.floor((r - 5) / 3) : 1)]],
    fracture: r => [['Per crack', '+' + pct(.04 + r * .01)], ['Spread chance', pct(mn(1, .3 + r * .05))]],
    charges: r => [['Charges per brick', 3 + Math.floor(r / 3)], ['Blast per charge', f2(.5 + r * .15) + '×'], ['Radius', IB.U.bwShort(mn(160, 60 + r * 5))]],
    shockwave: r => [['Every', `${mx(2, 5 - Math.floor(r / 3))} hits`], ['Ring damage', pct((.4 + r * .1) * (r > 14 ? 1 + (r - 14) * .08 : 1))], ['Radius', IB.U.bwShort(mn(260, 90 + r * 12))]],
    debris: r => [['Chunks', mn(5, 2 + Math.floor(r / 3))], ['Chunk damage', pct(.3 + r * .1)]],
    reservoir: r => [['Stored', pct(mn(.8, .2 + r * .05))], ['Released to', mn(6, 3 + mx(0, Math.floor((r - 12) / 4))) + ' bricks']],
    cleave: r => [['Behind takes', pct(.3 + r * .1)], ['Depth', r >= 5 ? 2 : 1]],
    resonance: r => [['Pulse', pct(mn(1.5, .5 + r * .1))], ['Targets', mn(16, 6 + (r >> 1))]],
    mark: r => [['Damage taken', '+' + pct(.25 + r * .05)], ['Spreads to', 1 + Math.floor(r / 3)]],
    capnet: r => [['Discharge at', mx(2, 5 - (r >> 2)) + ' charge'], ['Arc damage', f1(.6 + r * .2) + '×']],
    conductor: r => [['Targets struck', 2 + Math.floor(r / 3)], ['Strike', f1(.8 + r * .3) + '×']],
    executioner: r => [['Execute below', Math.round(mn(.3, .06 + .03 * Math.sqrt(r)) * 100) + '% hp']],
    combustion: r => [['Heat per hit', 22 + r * 6 + ' / 100'], ['Burn', pct(.5 + r * .15) + '/s'], ['Flare', f2(.8 + r * .25) + '×']],
    frost: r => [['Chill per hit', 25 + r * 6 + ' / 100'], ['Shatter', '×' + f1(1.6 + r * .3)]],
    poison: r => [['Poison per hit', pct(.12 + r * .05) + '/s'], ['Stacks', 'forever']],
    corrosion: r => [['Plates stripped', 1 + Math.floor(r / 4)], ['Per stack', '+' + pct(.06 * (1 + r * .25))], ['Max stacks', 5 + (r >> 1)]],
    weakpoint: r => [['New weak point', f1(mx(2.5, 7 - r * .4)) + ' s'], ['Hit multiplier', '×' + f1(3 + r * .5)], ['At once', 1 + Math.floor(r / 5)]],
    catalyst: r => [['Thermal shock', f1(3 * (1 + r * .3)) + '×'], ['Toxic flare', 'consumes poison']],
    chaos: r => [['Switch', 'every 6 s'], ['Strength', 15 + r * 5]],
    prism: r => [['Split copies', 2], ['Copy power', pct(mn(.9, .5 + r * .08))]],
    infection: r => [['Spores', mn(5, 1 + (r >> 2))], ['Spore damage', f2(.5 + r * .15) + '×']],
    charge: r => [['Max charge', '1.5 s'], ['Per second', '+' + pct(.6 + r * .3)]],
    timing: r => [['Energy', '+' + (4 + r)], ['Perfect blast', f1(.6 + r * .2) + '×']],
    magnet: r => [['Catches', 1 + Math.floor(r / 4)], ['Recharge', f1(mx(2.5, 7 - r * .4)) + ' s'], ['Held bonus', 'up to +' + pct(2 * (.4 + r * .2))]],
    kinetic: r => [['Max bonus', '+' + pct(.35 + r * .15)]],
    dash: r => [['Cooldown', f2(mx(.8, 2.6 - r * .15)) + ' s'], ['Energized hits', 1 + Math.floor(r / 3)], ['Power', '×' + f2(1.5 + r * .25)]],
    echo: r => [['Echo rebounds', (1 + r) + '/level']],
    parry: r => [['Needs speed', IB.U.bwShort(mx(300, 700 - r * 40)) + '/s'], ['Return bolt', (2 + r) + '×']],
    bulwark: r => [['Edge deflects', 'shots, +1 absorb'], ['Edge rebound', '+' + pct(.3 + r * .1)]],
    barrage: r => [['Bolts', mn(7, 2 + Math.floor(r / 3))], ['Bolt damage', pct((.25 + r * .08) * (r > 15 ? 1 + (r - 15) * .05 : 1))]],
    battery: r => [['Charge rate', pct(1 + r * .15)], ['Discharge', f1(2 + r * .8) + '×']],
    engine: r => [['Energy per kill', '+' + f1(.5 * r)], ['Every 15 kills', '−' + f1(.5 + r * .1) + ' s cooldowns']],
    excess: r => [['Every', '8 overflow energy'], ['Bolt', f1(1 + r * .4) + '×']],
    combo: r => [['Burst every', `${mx(4, 12 - r)} combo`], ['Burst', f2(.5 + r * .15) + '× ·√combo']],
    heatsink: r => [['Erupts at', '300 heat'], ['Firestorm', f1(1 + r * .4) + '×']],
    turret: r => [['Fires every', f2(mx(.3, 1.5 - r * .08)) + ' s'], ['Damage', pct(.45 + r * .15)], ['Barrels', r >= 5 ? 2 : 1]],
    drone: r => [['Intercept', f2(mx(.35, 1.2 - r * .08)) + ' s'], ['Strike', f2(.8 + r * .25) + '×']],
    artillery: r => [['Shell every', f1(mx(2.5, 8 - r * .45)) + ' s'], ['Shell', f1(1 + r * .4) + '×'], ['Radius', IB.U.bwShort(85 + r * 4)]],
    mines: r => [['Max mines', 6 + r], ['Blast', f1(.8 + r * .3) + '×']],
    forge: r => [['Material per missile', mx(4, 10 - (r >> 1))], ['Missile', f2(1.2 + r * .45) + '×']],
    conversion: r => [['Ally lasts', 8 + r * 2 + ' s'], ['Ally shots', pct(.4 + r * .15)]],
    timebank: r => [['Max charges', 2 + (r >> 1)], ['Rewind', 6 + r * 2 + ' s']],
    overdrive: r => [['Per +1.0× speed', '+' + pct(.25 + r * .12) + ' dmg']],
    emergency: r => [['Uses per level', '' + mn(3, 1 + Math.floor(r / 4))], ['Slow-mo', f1(mn(2, 1 + r * .1)) + ' s at 25%'], ['Saved rebound', '×' + f1(2 + r * .2)]],
    delayed: r => [['Repeat', pct(mn(1, .25 + r * .08))], ['Repeats', r > 9 ? 2 : 1]],
    borrowed: r => [['Frozen speed for', mn(40, 10 + r * 4) + ' s'], ['Then escalation', '+25%']],
    race: r => [['Normal-band bonus', '+' + pct(2 * mn(.8, .1 + .08 * Math.sqrt(r))) + ' pts'], ['Scrap', 2 * (4 + 2 * r)]],
    plating: r => [['Nets per band', mn(3, 1 + Math.floor(r / 3))], ['Absorb per band', mn(4, 1 + (r >> 1))]],
    overpressure: r => [['Ring per +1.0×', pct(.15 + r * .05)], ['Starts at', '×1.25']],
    anchor: r => [['Rewinds', mn(4, 1 + Math.floor(r / 3)) + '/level']],
    net: r => [['Net charges', '+' + mn(6, r)], ['Regrow', mx(12, 32 - 2 * r) + ' s']],
    lastball: r => [['Solo damage', '×' + f2(1.3 + r * .15)]],
    compensation: r => [['Per lost ball', '+' + pct(.04 + r * .015)], ['Max stacks', 25]],
    streak: r => [['Per streak', '+' + pct(.03 + r * .01)], ['Max streak', 10]],
    reconstruct: r => [['Fragments per life', mx(4, 10 - r)]],
    absorption: r => [['Charges', '+' + mn(6, 1 + r)], ['Recharge', f1(mx(6, 16 - r * .8)) + ' s']],
    reflect: r => [['Return bolt', f1(1.5 + r * .6) + '×']],
    bounty: r => [['Bounties', mn(6, 1 + (r >> 1))], ['Worth', '×' + mn(12, 4 + Math.round(2 * Math.sqrt(r)))]],
    flawless: r => [['Per flawless level', '+' + pct(.05 + .05 * Math.sqrt(r)) + ' pts']],
    treasure: r => [['Overkill pays', 'up to ' + pct(mn(1.5, .2 + .15 * Math.sqrt(r)))]],
    dividend: r => [['Scrap gain', '+' + r * 10 + '%'], ['Damage cap', '+' + Math.round((.25 + r * .05) * 100) + '%']],
    ascension: r => [['Per perfect', '+' + pct(.03 + r * .01)], ['Max stacks', 30]],
    recursion: r => [['Echo chance', pct(mn(.5, .1 + r * .03))], ['Echo power', '50%']],
    rowbreak: r => [['Row bricks shaken', Math.min(8, 2 + (r >> 1))], ['Tremor damage', pct(.2 + r * .06)], ['Column too', r >= 6 ? 'yes' : 'from rank 6']],
    charm: r => [['Good pickups', '+' + (15 + r * 5) + '%'], ['Shards on catch', 3 + Math.floor(r / 3)], ['Shard damage', pct(.4 + r * .1)], ['Points per catch', '+' + r * 2 + '%']],
    sentry: r => [['Fires every', f1(mx(.5, 2.2 - r * .1)) + ' s'], ['Bolt damage', pct(.5 + r * .15)], ['Guns', 2]],
    magma: r => [['Lava every', '0.5 s'], ['Lava damage', pct(.3 + r * .1)], ['Heat added', 10]],
    permafrost: r => [['Frozen take', '+' + Math.round(mn(1, .1 + r * .04) * 100) + '%'], ['Chill on death', 40 + r * 5]],
    keen: r => [['Crit chance', '+' + Math.round(mn(.4, .05 + r * .015) * 100) + '%'], ['Crit damage', '+' + r * 8 + '%'], ['Slash', pct(.4 + r * .05)]],
    livewire: r => [['At full energy', '+' + Math.round((.3 + r * .12) * 100) + '% dmg']],
    comet: r => [['Burn radius', IB.U.bwShort(24 + r * 2)], ['Burn', pct(.15 + r * .05) + ' × speed']],
    thunderhead: r => [['Every', `${mx(5, 12 - (r >> 1))} kills`], ['Strikes', 3 + Math.floor(r / 2)], ['Strike damage', pct(.6 + r * .15)]],
    bloodpact: r => [['Per missing life', '+' + Math.round((.2 + r * .06) * 100) + '% direct']],
    tidal: r => [['Every', `${mx(12, 25 - r)} kills`], ['Bricks hit', 'up to 30'], ['Wave damage', pct(.4 + r * .1)]],
    adaptive: r => [['Per repeat hit', '+' + pct(.2 + r * .1)], ['Max', 5]],
    bumpers: r => [['Bumpers', mn(4, 1 + Math.floor(r / 3))], ['After a bump', '+' + pct(.25 + r * .05) + ' next hit'], ['Zap', pct(.5 + r * .15) + ' ball dmg']],
    polarity: r => [['Matching colour', '×' + f1(mn(3, 1.5 + r * .1))], ['Other colour', '×0.85']],
    midas: r => [['Gild chance per kill', pct(mn(.35, .1 + r * .025))], ['Gilded bricks', '4× points, +1 scrap'], ['Gilded take', '+' + pct(.1 + r * .03) + ' damage']],
    lance: r => [['Hold still for', f2(mx(.3, .8 - r * .04)) + ' s'], ['Lance', f1(1.2 + r * .3) + '× per brick'], ['Bricks hit', 6 + r]],
    portals: r => [['Exit power', '×' + f2(1.3 + r * .05)], ['Shock line', pct(.4 + r * .1) + ' ball dmg']],
    metronome: r => [['On-beat window', '±' + f2(mn(.2, .12 + r * .008)) + ' s'], ['On-beat hit', '×' + f1(1.5 + r * .1)], ['Streak bonus', '+5% per beat']],
  };
  const SHORT = {
    replication: 'Kills spawn extra balls.', pierce: 'Ball punches through bricks it destroys.', elastic: 'Wall bounces charge the next hit.', homing: 'Ball bends toward targets.',
    orbitals: 'Satellites orbit the ball.', fusion: 'Extra balls attract and merge.', fragmentation: 'Big hits shed shards.', phase: 'Ball turns ghostly and tears through.',
    mass: 'Ball grows with each brick hit.', memory: 'Kills leave an echo of the ball.', steering: 'Hold F to bend the ball.', tether: 'A damaging line links your balls.',
    gravity: 'Balls pull and aim shards.', splitter: 'Rebounds branch off ghost balls.', monolith: 'One giant main ball.', swarm: 'Many balls that grow.',
    chain: 'Hits arc lightning.', collapse: 'Destroyed bricks crush the ones above.', overkill: 'Excess damage carries on.', fracture: 'Cracks spread and weaken.',
    charges: 'Plant explosives, then blow them.', shockwave: 'Every few hits send a ring.', debris: 'Bricks explode into chunks.', reservoir: 'Bricks bank damage, release on death.',
    cleave: 'Hits carry into the brick behind.', resonance: 'Kills shake damaged bricks.', mark: 'Mark spreads weakness.', capnet: 'Shock charges bricks to discharge.',
    conductor: 'Ceiling bounces call lightning.', executioner: 'Finish off low-health bricks.', combustion: 'Heat → burn → explosion.', frost: 'Freeze, then shatter.',
    poison: 'Endless stacking poison.', corrosion: 'Strip armor, weaken.', weakpoint: 'Hit weak points for huge crits.', catalyst: 'Statuses react together.',
    chaos: 'Ball cycles through elements.', prism: 'Crystal splits your projectiles.', infection: 'Infected bricks burst into spores.', charge: 'Hold to charge the next rebound.',
    timing: 'Perfect rebounds explode.', magnet: 'Catch and aim the ball.', kinetic: 'Paddle speed adds power.', dash: 'Shift to dash; dash hits energize.', echo: 'A ghost paddle saves misses.',
    parry: 'Bat shots back by moving fast.', bulwark: 'Armoured paddle ends.', barrage: 'Rebounds fire a fan of bolts.', battery: 'Travel charges a blast.', engine: 'Kills fuel abilities.',
    excess: 'Overflow energy fires bolts.', combo: 'Combos pay out bursts.', heatsink: 'Heat erupts as a firestorm.', turret: 'Paddle turret.', drone: 'Drone shoots down shots.',
    artillery: 'Shells the densest cluster.', mines: 'Kills leave mines.', forge: 'Kills forge missiles.', conversion: 'Dead enemies become allies.', timebank: 'Fast kills bank time (T).',
    overdrive: 'Speed becomes damage.', emergency: 'Slow-mo saves near-misses.', delayed: 'Hits repeat a second later.', borrowed: 'Frozen speed early, faster later.', race: 'Fast clears pay out.',
    plating: 'Speed bands grant protection.', overpressure: 'High speed makes hits burst.', anchor: 'Rewind a lost ball.', net: 'Floor net catches balls.', lastball: 'Last ball hits harder.',
    compensation: 'Lost balls empower the rest.', streak: 'Flawless levels stack power.', reconstruct: 'Hard clears rebuild lives.', absorption: 'Plating absorbs shots.', reflect: 'Absorbed shots fire back.',
    bounty: 'Bounty bricks pay huge points.', flawless: 'No-loss streak pays more.', treasure: 'Overkill pays points.', dividend: 'Scrap makes you stronger.', ascension: 'Perfects stack, edges lose.',
    recursion: 'Chain effects echo.', adaptive: 'Repeated hits ramp up.',
    thunderhead: 'Kills summon lightning strikes.', bloodpact: 'Fewer lives left = more damage.', tidal: 'Kills build waves that sweep the wall.',
    rowbreak: 'Hits shake the whole row.', charm: 'More good pickups; catches fire shards.', sentry: 'Wall guns shoot bricks.', magma: 'Burning bricks drip lava below.',
    permafrost: 'Frozen bricks break easier.', keen: 'More crits; crits slash a neighbour.', livewire: 'Full energy bar = more damage.', comet: 'Main ball scorches what it passes.',
  };
  // Workshop node presentation: icon + stats + stacking rule
  const NI = { imp_dmg: 'hammer', imp_crit: 'crosshair', imp_critdmg: 'critdmg', imp_boss: 'crown', imp_armor: 'armorcrack', man_balls: 'balls3', man_secondary: 'alloy', pad_width: 'width', pad_agility: 'drive',
    pad_perfect: 'perfect', dem_blast: 'blast', dem_chain: 'chainb', dem_volatile: 'keg', el_fire: 'combustion', el_frost: 'frost', el_poison: 'poison', el_corrode: 'corrosion', el_shock: 'chain', el_primer: 'flask',
    el_react: 'atom', au_power: 'gear', def_lives: 'hull', def_net: 'net', def_shield: 'shield', tm_damp: 'gauge', tm_grace: 'hourglass', tm_eff: 'stopwatch', en_gain: 'bolt', en_cap: 'battery2', en_power: 'power',
    en_cdr: 'cdr', en_slots: 'slots', ec_points: 'coin', ec_boss: 'crown', ec_scrap: 'cog', ec_convert: 'exchange', rs_choices: 'cards', rs_reroll: 'dice', rs_banish: 'banish', rs_reserve: 'bookmark',
    rs_focus: 'homing', rs_pick: 'hand', rs_evo: 'evo', ex_merchant: 'signpost', ex_treasure: 'treasure', ex_recovery: 'reconstruct', ex_vault: 'flask', ex_start: 'flag', ex_mut: 'horns', ex_risk: 'skullcoin',
    pk_luck: 'clover', pk_magnet: 'magnet', pk_hazard: 'warn', imp_first: 'opening', ec_record: 'record', pk_cache: 'relic', pad_serve: 'perfect', ec_combo: 'combo', ks_vault: 'potion', ks_relic: 'relic', ks_twin: 'balls3', ks_carto: 'signpost', ks_heirloom: 'crown', ks_overload: 'battery2',
    ks_evolab: 'evo', ks_momentum: 'overdrive', ks_bossbreak: 'armorcrack', ks_insight: 'cards', def_second: 'second', cr_pinball: 'bumpers', en_overflow: 'excess', rs_ledger: 'cards', def_comeback: 'bloodpact', en_start: 'battery2', pk_potency: 'potion' };
  const starterFam = n => n.kind === 'unlock' && n.name.startsWith('Starter: ') ? Object.keys(IB.Upgrades.byId).find(k => n.name.slice(9) === IB.Upgrades.byId[k].name) : null;
  function nodeIcon(n) { if (n.ability) return 'a_' + n.ability; const f = starterFam(n); if (f) return f; if (n.branch === 'cross') return 'evo'; return NI[n.id] || 'sparkle'; }
  /** Stacking rule shown in the Workshop detail panel. */
  function nodeRule(n) {
    if (n.minBest && n.kind === 'unlock') return `Keystone: needs a best run of level ${n.minBest}+. ` + (n.max === 1 ? 'One purchase.' : `Up to ${n.max} ranks; each rank strengthens it.`);
    if (n.minBest) return `Keystone: needs a best run of level ${n.minBest}+. Infinite: no rank limit. Price ×${n.growth.toFixed(2)} per rank.`;
    if (n.ability && n.kind === 'unlock') return 'Buy once to own this ability forever. Equip it in an ability slot.';
    if (n.ability) return 'Scales forever: each rank multiplies the ability’s power by ×1.10 and unlocks bonuses at ranks 3, 6 and 10.';
    if (starterFam(n)) return `Each rank adds one starting rank of ${IB.Upgrades.byId[starterFam(n)].name} to every run (max ${n.max}).`;
    if (n.kind === 'cross') return 'One-time unlock that links two branches.';
    if (n.kind === 'unlock') return n.max === 1 ? 'One-time unlock.' : `Unlock with ${n.max} ranks; each rank strengthens it.`;
    const grow = `Price ×${n.growth.toFixed(2)} per rank.`;
    if (n.kind === 'cap') return `Capped: improves each rank up to rank ${nodeCap(n) || '?'}. After that it can still be bought — extra ranks give the bonus listed after the cap. ${grow}`;
    return `Infinite: no rank limit, every rank adds more. ${grow}`;
  }
  /* Workshop nodes: one-line summary, headline value at rank r, and the rank where a capped node hits its limit. */
  const x2 = v => '×' + f2(v), pp = v => '+' + Math.round(v * 100) + '%';
  const NODE = {
    imp_dmg: ['All damage', r => '×' + IB.U.fmtL(r * Math.log(1.08))], imp_crit: ['Crit chance', r => pct(mn(r, 20) * .025) + (r > 20 ? ` · +${(r - 20) * 6}% crit dmg` : ''), 20],
    imp_critdmg: ['Crit damage', r => x2(2 + r * .15)], imp_boss: ['Boss & elite damage', r => x2(1.1 ** r)], imp_armor: ['Armor stripped per hit', r => `${1 + r} plates`],
    man_balls: ['Balls per serve', r => `${1 + mn(r, 3)}` + (r > 3 ? ` · +${(r - 3) * 8}% ball dmg` : ''), 3], man_secondary: ['Extra-ball damage', r => pct(.5 + r * .06)],
    pad_width: ['Paddle width', r => `+${IB.U.padPct(mn(r, 10) * 6)} width` + (r > 10 ? ` · +${(r - 10) * 4}% rebound` : ''), 10], pad_agility: ['Key speed', r => `+${mn(r, 10) * 8}%` + (r > 10 ? ` · +${(r - 10) * 3}% perfect` : ''), 10],
    pad_perfect: ['Perfect hit bonus', r => x2(1.5 + r * .1) + ` · zone ${12 + mn(r, 10)}%`], dem_blast: ['Explosion damage', r => x2(1.08 ** r)],
    dem_chain: ['Chain strength', r => pct(.5 + mn(r, 10) * .03) + (r > 10 ? ` · +${(r - 10) * 4}% secondary` : ''), 10], dem_volatile: ['Explosive bricks', () => '2× as common, 2× blast'],
    el_fire: ['Heat & burn', r => x2(1.07 ** r)], el_frost: ['Chill & shatter', r => x2(1.07 ** r)], el_poison: ['Poison', r => x2(1.07 ** r)], el_corrode: ['Corrosion', r => x2(1.07 ** r)], el_shock: ['Arc damage', r => x2(1.07 ** r)],
    el_primer: ['Free status upgrades', r => `${r || 1} per run`], el_react: ['Reaction damage', r => x2(1.1 ** r)], au_power: ['Machine damage', r => x2(1.08 ** r)],
    def_lives: ['Starting lives', r => `${3 + mn(r, 3)}` + (r > 3 ? ` · +${r - 3} absorb` : ''), 3], def_net: ['Safety nets / level', r => `${mn(r, 4)}` + (r > 4 ? ` · regrow +${mn(50, (r - 4) * 5)}%` : ''), 4],
    def_shield: ['Shots absorbed / level', r => `${mn(r, 5)}` + (r > 5 ? ` · +${(r - 5) * 2} energy` : ''), 5], tm_damp: ['Speed-up slowed', r => `−${mn(r, 15) * 2}%` + (r > 15 ? ` · +${(r - 15) * 3}% dmg/×` : ''), 15],
    tm_grace: ['Calm start', r => `${mn(r, 10)}s` + (r > 10 ? ` · +${(r - 10) * 2}% calm dmg` : ''), 10], tm_eff: ['Fast-clear bonus', r => pp(mn(2, .3 * Math.sqrt(r)))],
    en_gain: ['Energy gain', r => x2(1 + r * .08)], en_cap: ['Energy capacity', r => `${100 + mn(r, 20) * 10}` + (r > 20 ? ` · +${(r - 20) * 2}% power` : ''), 20], en_power: ['Ability power', r => x2(1.08 ** r)],
    en_cdr: ['Cooldowns', r => `−${mn(r, 20) * 2}%` + (r > 20 ? ` · +${(r - 20) * 3}% power` : ''), 20], en_slots: ['Ability slots', r => `${1 + r}`],
    ec_points: ['All points', r => x2(1.06 ** r)], ec_boss: ['Boss points', r => x2(1.1 ** r)], ec_scrap: ['Scrap', r => x2(1 + r * .1)], ec_convert: ['Leftover scrap', () => '→ points'],
    rs_choices: ['Cards per draft', r => `${3 + mn(r, 2)}` + (r > 2 ? ` · ${mn(60, (r - 2) * 4)}% double` : ''), 2], rs_reroll: ['Rerolls / run', r => `${mn(r, 5)}` + (r > 5 ? ` · +${(r - 5) * 3} scrap` : ''), 5],
    rs_banish: ['Banishes / run', r => `${r || 1}`], rs_reserve: ['Reserve a card', () => 'Unlocked'], rs_focus: ['Fitting cards', r => `+${mn(r, 10) * 20}%` + (r > 10 ? ` · evo +${(r - 10) * 2}%` : ''), 10],
    rs_pick: ['Starter choice', () => 'Pick 1 of 3'], rs_evo: ['Evolution offers', r => pct(.25 + mn(r, 5) * .1) + (r > 5 ? ` · +${r - 5} ranks` : ''), 5],
    ex_merchant: ['Route', () => 'Merchants'], ex_treasure: ['Route', () => 'Treasure'], ex_recovery: ['Route', () => 'Recovery'], ex_vault: ['Route', () => 'Research vaults'],
    ex_start: ['Start up to level', r => `${1 + r * 5}`], ex_mut: ['Bosses', () => 'Mutate, +60% pts'], ex_risk: ['Curse points', r => `+${r * 10}%`],
    imp_first: ['First hit each level', r => `×${3 + r}`], ec_record: ['Points past your best', r => `+${r * 20}%`], def_second: ['Last Stand: bricks lose', r => `${[50, 50, 65, 80][Math.min(3, r || 1)]}% health`, 3],
    en_start: ['Energy at level start', r => `+${mn(r, 10) * 10}` + (r > 10 ? ` · +${(r - 10) * 2}% power` : ''), 10], pk_potency: ['Pickup duration', r => `+${r * 8}%`],
    pk_cache: ['Relics at start', r => `${Math.max(1, r)}`], pad_serve: ['First rebound', () => 'always perfect'], ec_combo: ['Combo lasts', r => `+${(Math.min(r, 5) * .6).toFixed(1)}s` + (r > 5 ? ` · +${(r - 5) * 2}% pts` : ''), 5],
    ks_vault: ['Pickups last', () => 'whole level'], ks_relic: ['Relic drops', r => `×${1 + Math.max(1, r)}`], ks_twin: ['Extra main ball', () => '70% power'],
    ks_carto: ['Route options', () => '+1, events named'], ks_heirloom: ['Free upgrades at start', r => `${Math.max(1, r)} at rank 2`], ks_overload: ['Energy', () => 'cap ×2, costs −25%'],
    cr_pinball: ['Bumpers in every level', r => `${r || 1}`, 3], en_overflow: ['Overflow damage cap', r => `+${15 * (r || 1)}%`, 5], rs_ledger: ['Stamped card', r => `every ${6 - Math.min(3, r || 1)}th draft`, 3],
    def_comeback: ['After losing a life', r => `+${60 + 20 * (r || 1)}% for 8 s`, 5],
    ks_evolab: ['Evolutions need', () => 'rank 2'], ks_momentum: ['Damage per level reached', r => `+${Math.max(1, r)}% (max +200%)`], ks_bossbreak: ['Boss damage', r => `+${40 * r}%`], ks_insight: ['Every 5th level', () => '+1 pick'],
    pk_luck: ['Good pickups', r => `+${mn(r, 10) * 10}%` + (r > 10 ? ` · +${(r - 10) * 5}% duration` : ''), 10], pk_magnet: ['Pickup pull', r => `${r || 1}/3`],
    pk_hazard: ['Hazards', r => `−${mn(r, 10) * 4}% · −${mn(r, 10) * 5}% time` + (r > 10 ? ` · +${(r - 10) * 2} energy` : ''), 10],
  };
  function nodeShort(n) {
    if (NODE[n.id]) return NODE[n.id][0];
    if (n.ability) { const a = IB.Abilities.byId[n.ability]; return n.kind === 'unlock' ? (a.text.split(/(?<=\.)\s/)[0]) : `Makes ${a.name} stronger`; }
    if (starterFam(n)) return 'Run upgrade, owned from the start';
    return n.desc(1);
  }
  function nodeValue(n, r) {
    if (NODE[n.id]) return NODE[n.id][1](r);
    if (n.ability && n.kind !== 'unlock') return r ? IB.Abilities.byId[n.ability].masteryText(r).replace(/\s*\(Rank \d+:[^)]*\)/g, '').replace(/\.$/, '') : 'not trained';
    if (starterFam(n)) return `rank ${r || 1} at start`;
    if (n.kind === 'cross' || n.branch === 'cross') return r ? 'Active' : 'Inactive';
    return r ? 'Owned' : '—';
  }
  function nodeCap(n) { return (NODE[n.id] && NODE[n.id][2]) || 0; }
  const ABIL = id => IB.Abilities.byId[id];
  const PICK = id => IB.Pickups.byId[id];
  const CURSE_ICON = 'skull';
  for (const r of (IB.Relics ? IB.Relics.list : [])) I['p_r_' + r.id] = I[r.icon] || I.relic;
  Object.assign(SHORT, SHORT2);
  return { GLOSS, gloss, synText, I, S, SHORT, NODE, nodeIcon, nodeRule, nodeShort, nodeValue, nodeCap, starterFam, icon: k => I[k] || I.sparkle,
    famShort: id => SHORT[id] || (IB.Upgrades.byId[id] && IB.Upgrades.byId[id].text) || '', famStats: (id, r) => (S[id] ? S[id](r) : []),
    pickupIcon: id => I['p_' + id] || I.sparkle, abilityIcon: id => I['a_' + id] || I.sparkle, curseIcon: () => I.skull };
})();

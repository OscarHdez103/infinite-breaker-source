/* Palettes. Each themes both the interface (CSS variables) and the arena (canvas colours). None use neon. */
IB.Theme = (() => {
  const P = {
    nightfall: { name: 'Nightfall', note: 'Deep slate, warm apricot', light: false,
      ui: { bg: '#0f131a', bg2: '#151b25', panel: '#19202b', panel2: '#202836', edge: '#2d3848', edge2: '#3d4b60', acc: '#e39a72', accL: '#f4c4a5', accD: '#8c5a40', accInk: '#2a160c',
        ink: '#e9eef4', mute: '#9aa7b8', dim: '#66748a', danger: '#e2675b', warn: '#e9b44f', good: '#8fc488', goodD: '#2c4a30', badD: '#4e2222' },
      cv: { top: '#141a24', bot: '#0b0f15', plate: 'rgba(255,255,255,.014)', seam: 'rgba(0,0,0,.38)', rivet: '#253042', hi: 'rgba(200,220,255,.035)', vig: 'rgba(0,0,0,.5)', floor: '226,103,91',
        padA: '#f1c8a6', padB: '#9a684e', padCap: '#3a4352', ballA: '#ffffff', ballB: '#c6cfdb', ballC: '#4c5768', secA: '#ffe4cc', secB: '#d59c74', secC: '#5a3826', trail: 'rgba(220,232,248,.18)', net: 'rgba(227,154,114,.6)' } },
    verdigris: { name: 'Verdigris', note: 'Dark green, old gold', light: false,
      ui: { bg: '#0d1513', bg2: '#13201c', panel: '#15221e', panel2: '#1b2b26', edge: '#2b4039', edge2: '#3c564d', acc: '#d9b55e', accL: '#eed492', accD: '#7a6230', accInk: '#231a06',
        ink: '#e7efe9', mute: '#9db1a8', dim: '#66807a', danger: '#de6a52', warn: '#e6b84f', good: '#97c98a', goodD: '#28452c', badD: '#4d2420' },
      cv: { top: '#13211d', bot: '#09110e', plate: 'rgba(255,255,255,.014)', seam: 'rgba(0,0,0,.38)', rivet: '#22382f', hi: 'rgba(220,255,230,.03)', vig: 'rgba(0,0,0,.5)', floor: '222,106,82',
        padA: '#eed492', padB: '#8a6c2e', padCap: '#2f3f39', ballA: '#ffffff', ballB: '#cbd6cf', ballC: '#4a5a52', secA: '#f6e6b8', secB: '#c9a24e', secC: '#4e3a14', trail: 'rgba(220,240,228,.16)', net: 'rgba(217,181,94,.6)' } },
    porcelain: { name: 'Porcelain', note: 'Light parchment, cobalt', light: true,
      ui: { bg: '#e8e3d9', bg2: '#f1ede5', panel: '#faf7f1', panel2: '#f2ede3', edge: '#d3c7b3', edge2: '#bba98f', acc: '#2f5da0', accL: '#4f7fc6', accD: '#1d3c6b', accInk: '#ffffff',
        ink: '#27231f', mute: '#6a6257', dim: '#978e80', danger: '#b8402e', warn: '#a8741a', good: '#3f7d3c', goodD: '#d9ead3', badD: '#f2d6d0' },
      cv: { top: '#e5dfd3', bot: '#d2c9b9', plate: 'rgba(255,255,255,.25)', seam: 'rgba(90,70,40,.16)', rivet: '#bfb39e', hi: 'rgba(255,255,255,.4)', vig: 'rgba(80,60,30,.18)', floor: '184,64,46',
        padA: '#4f7fc6', padB: '#1d3c6b', padCap: '#3b3631', ballA: '#f4f6f9', ballB: '#8a94a3', ballC: '#2a3038', secA: '#f0d3b0', secB: '#b07a48', secC: '#4a2e16', trail: 'rgba(40,50,70,.15)', net: 'rgba(47,93,160,.6)' } },
    dusk: { name: 'Dusk', note: 'Plum grey, rose and gold', light: false,
      ui: { bg: '#151218', bg2: '#1c1820', panel: '#1f1a24', panel2: '#28212e', edge: '#3a3042', edge2: '#4e4158', acc: '#de9299', accL: '#f1bfc4', accD: '#87505a', accInk: '#2a1015',
        ink: '#f1eaee', mute: '#b0a1ad', dim: '#7a6c79', danger: '#e2675b', warn: '#e4b55a', good: '#93c58e', goodD: '#2c4630', badD: '#4e2228' },
      cv: { top: '#1b1720', bot: '#0e0c11', plate: 'rgba(255,255,255,.014)', seam: 'rgba(0,0,0,.4)', rivet: '#2e2636', hi: 'rgba(255,220,235,.03)', vig: 'rgba(0,0,0,.5)', floor: '226,103,91',
        padA: '#f1bfc4', padB: '#93565f', padCap: '#3a3040', ballA: '#ffffff', ballB: '#d2c9d3', ballC: '#56485a', secA: '#f6e2c0', secB: '#d0a560', secC: '#523a1c', trail: 'rgba(245,225,235,.16)', net: 'rgba(222,146,153,.6)' } },
    foundry: { name: 'Foundry', note: 'Umber iron, brass', light: false,
      ui: { bg: '#120e0b', bg2: '#1a140f', panel: '#1d1712', panel2: '#261e17', edge: '#4a3820', edge2: '#6e5124', acc: '#c4934a', accL: '#e2bb72', accD: '#6e5124', accInk: '#1e1408',
        ink: '#efe3c8', mute: '#a89a80', dim: '#6f6452', danger: '#c4503a', warn: '#d9a54a', good: '#9ab35a', goodD: '#33401c', badD: '#4a1c14' },
      cv: { top: '#1d1712', bot: '#100d0a', plate: 'rgba(255,240,220,.012)', seam: 'rgba(0,0,0,.3)', rivet: '#2c241c', hi: 'rgba(255,230,200,.035)', vig: 'rgba(0,0,0,.55)', floor: '179,64,42',
        padA: '#e2bb72', padB: '#80602a', padCap: '#3a3c3f', ballA: '#fbf6ea', ballB: '#b9b3a8', ballC: '#4a4640', secA: '#f3dfb2', secB: '#b08a4c', secC: '#4e3a1c', trail: 'rgba(210,200,180,.16)', net: 'rgba(196,147,74,.55)' } },
  };
  let cur = P.nightfall;
  function apply(id) {
    cur = P[id] || P.nightfall;
    if (typeof document !== 'undefined') {
      const st = document.documentElement.style;
      for (const [k, v] of Object.entries(cur.ui)) st.setProperty('--' + k, v);
      document.documentElement.style.colorScheme = cur.light ? 'light' : 'dark';
      document.documentElement.dataset.palette = id;
    }
    IB.Bus.emit('palette', cur);
    return cur;
  }
  /* Category colours for upgrade emblems: distinct but muted, readable on every palette. */
  const CAT = { ball: '#6f93b8', destruction: '#c9714a', status: '#9b7cc0', paddle: '#c9a44e', resource: '#cf8f45', active: '#d07f66', hunter: '#6fa38c', automation: '#82964f', time: '#4fa3a0',
    defense: '#6a82b8', economy: '#c2a032', build: '#b75468', evolution: '#c78452', curse: '#a8455a', good: '#6aa865', bad: '#c4503e', workshop: '#8e8a80' };
  return { P, apply, get: () => cur, CAT };
})();

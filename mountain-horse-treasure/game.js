// Mountain Horse Treasure
// Sage's game: ride your horse up a Colorado mountain, open chests,
// and feed your horse carrots so it can keep climbing.

(function () {
  'use strict';

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');

  // ---------- Screen size ----------
  let W = 0, H = 0, S = 1; // S = how big one game unit is on screen
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    S = Math.max(0.6, Math.min(H / 620, W / 900));
  }
  window.addEventListener('resize', resize);
  resize();

  // ---------- The mountain trail ----------
  let TRAIL_END = 7000;            // where the top of the mountain is (changes each level)
  let stageIdx = 0;                // which mountain you are on

  // Sage's levels: three mountains, each one longer and steeper.
  // At the very top of each one is a big chest with 10 carrots.
  const STAGES = [
    {
      name: 'Level 1', len: 7000, seed: 0, steep: 1.0, heartChests: [2400, 4750],
      chests: [[500, 'carrots', 1], [900, 'gold', 3], [1700, 'carrots', 1], [2000, 'gold', 5], [2900, 'carrots', 1],
        [3150, 'gem', 1], [4100, 'carrots', 2], [4400, 'gold', 5], [5300, 'carrots', 1], [5650, 'gem', 1]],
      rocks: [700, 2600, 3900, 5150, 6300],
    },
    {
      name: 'Level 2', intro: 'Level 2: the desert! Look for the Castle of Life.', next: 'the desert and the Castle of Life', len: 8000, heartChests: [2900, 5800], seed: 1, steep: 1.1,
      chests: [[600, 'carrots', 1], [1100, 'gold', 4], [1900, 'gem', 1], [2500, 'carrots', 1], [3300, 'gold', 5],
        [4000, 'carrots', 1], [4700, 'gem', 1], [5400, 'carrots', 2], [6200, 'gold', 6], [7000, 'carrots', 1]],
      rocks: [800, 2200, 3600, 5000, 6500],
    },
    {
      name: 'Level 3', intro: 'Level 3: the flower mountain! Look at all the berries.', next: 'the flower mountain with berry bushes', len: 9000, heartChests: [1700, 6900], seed: 2, steep: 1.2,
      chests: [[700, 'carrots', 1], [1300, 'gold', 5], [2100, 'carrots', 1], [2800, 'gem', 1], [3600, 'carrots', 2],
        [4300, 'gold', 6], [5100, 'carrots', 1], [5900, 'gem', 1], [6600, 'carrots', 1], [7400, 'gold', 8], [8100, 'gem', 1]],
      rocks: [900, 2300, 3200, 4600, 6200, 7200],
    },
  ];
  const TOP_CARROTS = 5;
  const REAL_STAGES = STAGES.length;
  // Sage's test track: long and flat-ish, nothing in the way, no chests. Just for trying out galloping.
  // Sage's race: ride against CPU horses to the top
  const RACE_STAGE = STAGES.length;
  STAGES.push({ name: 'Race', intro: 'Race to the top! Beat the other horses!', len: 6000, seed: 3, steep: 1.0, heartChests: [3600], chests: [[1500, 'carrots', 2], [3000, 'carrots', 1], [4600, 'carrots', 1]], rocks: [800, 2100, 3300, 4200, 5300], race: true });
  // how fast the CPU horses go (Sage picks this)
  const RACE_LEVELS = [
    { name: 'Easy', speed: 190, tip: 'The other horses are slow. Easy win!' },
    { name: 'Medium', speed: 245, tip: 'The other horses are pretty quick.' },
    { name: 'Hard', speed: 290, tip: 'Fast horses! Feed carrots and gallop to win.' },
    { name: 'Really hard', speed: 300, tip: 'Super fast horses. For grown-ups and experts!' },
  ];
  const CPU_LOOKS = [
    { name: 'Black', coat: '#2b2522', coatLight: '#453b35', coatDark: '#151110', mane: '#0b0807', shirt: '#3b7dd8', blanket: '#f2c230' },
    { name: 'White', coat: '#ddd7cd', coatLight: '#f3efe8', coatDark: '#a9a196', mane: '#8d857a', shirt: '#8e44ad', blanket: '#e5483c' },
    { name: 'Gold', coat: '#d39a3c', coatLight: '#e8b862', coatDark: '#9a6a22', mane: '#f4e6c4', shirt: '#2e9e5b', blanket: '#3b7dd8' },
  ];
  let raceLevel = 1, cpus = [], raceCount = 0, racePlace = 0, finishOrder = 0, pickFor = 'play', horseLook = null;
  function ordinal(n) { return n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'); }
  function startRace(i) {
    raceLevel = i;
    lives = START_LIVES;
    startStage(RACE_STAGE, 3, { gold: 0, gem: 0 });
    state = 'play';
    sfx.neigh();
  }
  function setupRace() {
    const sp = RACE_LEVELS[raceLevel].speed;
    cpus = CPU_LOOKS.map((look, i) => ({ x: 120, vx: 0, jy: 0, vy: 0, dir: 1, legT: i, z: 16 + i * 16, look, speed: sp * [0.95, 1.0, 1.04][i], ph: i * 2.1, done: false, place: 0 }));
    raceCount = 3.4; racePlace = 0; finishOrder = 0;
    FULL_RIDE = LEVELS[1].ride; // the player's horse gets tired like on Medium
  }
  function updateCpus(dt) {
    for (const c of cpus) {
      if (c.done) { c.vx += (0 - c.vx) * Math.min(1, dt * 2); }
      else {
        const want = c.speed * (1 + 0.07 * Math.sin(time * 0.6 + c.ph)) * (1 - 0.15 * Math.max(0, Math.min(1, (hill(c.x + 20) - hill(c.x - 20)) / 40 - 0.1)));
        c.vx += (want - c.vx) * Math.min(1, dt * 3);
      }
      // CPU horses always jump the rocks
      if (c.jy === 0 && level.rocks.some(r => r.x - c.x > 30 && r.x - c.x < 30 + c.vx * 0.22)) c.vy = JUMP;
      if (c.jy > 0 || c.vy > 0) { c.vy -= GRAVITY * dt; c.jy += c.vy * dt; if (c.jy <= 0) { c.jy = 0; c.vy = 0; } }
      c.x += c.vx * dt;
      c.legT += dt * Math.abs(c.vx) / 22;
      if (!c.done && c.x >= TRAIL_END) { c.done = true; c.place = ++finishOrder; }
    }
  }
  function placeNow() {
    if (racePlace) return racePlace;
    return 1 + cpus.filter(c => c.done || c.x > horse.x).length;
  }
  function drawCpu(c) {
    const h = horse, e = energy, m = munch, p = puffs;
    horse = c; energy = 1; munch = 0; puffs = []; horseLook = c.look;
    drawHorse();
    horse = h; energy = e; munch = m; puffs = p; horseLook = null;
    // name tag
    const x = sx(c.x), y = sy(hill(c.x) + c.z) - (c.jy + 150 + cpus.indexOf(c) * 24) * S;
    if (x > -80 && x < W + 80) {
      ctx.font = `bold ${14 * S}px sans-serif`;
      const w = ctx.measureText(c.look.name).width + 16 * S;
      ctx.fillStyle = 'rgba(255,253,245,0.85)';
      panel(x - w / 2, y - 22 * S, w, 22 * S, 8 * S); ctx.fill();
      ctx.fillStyle = '#3a2410'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(c.look.name, x, y - 11 * S);
      ctx.textAlign = 'left';
    }
  }

  // Sage's Free play: just ride around a meadow of grass. No mountains, nothing in the way.
  const FREE_STAGE = STAGES.length;
  STAGES.push({ name: 'Free play', intro: 'Free play! Explore and dig up treasure. No stamina here.', len: 6000, seed: 0, steep: 0.5, heartChests: [], chests: [], rocks: [], free: true });
  const START_LIVES = 4; // Sage: 4 hearts everywhere (was 6)
  // Sage's idea: pick how hard it is. ride = how far a full horse can go before it is tired out.
  const LEVELS = [
    { name: 'Easy', ride: 3200, start: 2, bonus: 1, rocks: [], tip: 'Lots of carrots. Your horse gets tired slowly.' },
    { name: 'Medium', ride: 2300, start: 1, bonus: 0, rocks: [], tip: 'Your horse gets tired. Find the carrots!' },
    { name: 'Hard', ride: 2000, start: 1, bonus: 0, rocks: [4300], tip: 'More rocks. Your horse gets tired fast.' },
    { name: 'Really hard', ride: 1800, start: 2, bonus: 0, rocks: [2150, 4300, 5500], tip: 'For grown-ups and experts! Try not to miss a chest.' },
  ];
  let diff = 1;
  try { const d = parseInt(localStorage.getItem('mountainHorse.level'), 10); if (d >= 0 && d < LEVELS.length) diff = d; } catch (e) { /* no saved level */ }
  let FULL_RIDE = LEVELS[diff].ride;
  const CARROT_ENERGY = 0.5;       // one carrot fills half the energy bar

  // How high the trail is at any spot. It keeps going up, with bumps.
  function hill(x) {
    if (STAGES[stageIdx].free) return 14 * Math.sin(x / 320) + 6 * Math.sin(x / 120 + 1); // flat meadow, small rolls
    const cx = Math.min(x, TRAIL_END + 400);
    const sd = STAGES[stageIdx].seed;
    let h = 0.11 * cx + 35 * Math.sin(cx / 260 + sd * 1.7) + 15 * Math.sin(cx / 90 + 1 + sd);
    if (x > TRAIL_END) h = hill(TRAIL_END) + (x - TRAIL_END) * 0.01; // flat top
    return h;
  }

  // ---------- Things on the trail ----------
  // Sage's treasure hunt in Free play: treasure buried in the grass, on and off the trail
  const HUNT_SIZE = 6;
  const OFF_TRAIL = 64; // how far back into the grass you can ride
  let huntNumber = 0;
  function makeHunt() {
    const r = rng(31 + huntNumber * 17);
    huntNumber++;
    const kinds = ['gold', 'gold', 'gem', 'gold', 'gem', 'crown'];
    const out = [];
    for (let i = 0; i < HUNT_SIZE; i++) {
      const x = 400 + (i + r() * 0.7) * (TRAIL_END - 800) / HUNT_SIZE;
      const z = [0, OFF_TRAIL * 0.5, OFF_TRAIL][Math.floor(r() * 3)];
      out.push({ x, z, kind: kinds[i], found: false, pop: 0 });
    }
    return out;
  }
  function makeLevel() {
    const st = STAGES[stageIdx];
    const chests = st.chests.map(([x, kind, n]) => ({ x, [kind]: n, open: false, pop: 0 }));
    if (st.free) return { chests: [], rocks: [], treasures: makeHunt() };
    if (!st.race) chests.push({ x: st.len - 160, carrots: TOP_CARROTS, big: true, open: false, pop: 0 });
    // Sage's golden chests: two on each course, and each gives you a heart back
    for (const hx of st.heartChests) chests.push({ x: hx, heart: 1, golden: true, open: false, pop: 0 });
    chests.sort((a, b) => a.x - b.x);
    // extra rocks for harder levels, but never too close to another rock or a chest
    const rocks = st.rocks.slice();
    for (const x0 of (st.race ? [] : LEVELS[diff].rocks)) {
      const x = Math.round(x0 * st.len / 7000);
      if (rocks.every(r => Math.abs(r - x) > 260) && chests.every(c => Math.abs(c.x - x) > 160)) rocks.push(x);
    }
    return { chests, rocks: rocks.sort((a, b) => a - b).map(x => ({ x })) };
  }

  // ---------- Scenery (made once) ----------
  function rng(seed) {
    let s = seed;
    return function () {
      s = (s * 9301 + 49297) % 233280;
      return s / 233280;
    };
  }

  function makePeaks(seed, count, spacing, minH, maxH) {
    const r = rng(seed);
    const peaks = [];
    for (let i = 0; i < count; i++) {
      const pts = [];
      const w = spacing * (1.2 + r() * 0.9);
      const h = minH + r() * (maxH - minH);
      // jagged left side, sharp top, jagged right side
      const steps = 5;
      for (let k = 0; k <= steps; k++) {
        const t = k / steps;
        pts.push([-w / 2 + t * w / 2 + (r() - 0.5) * 14, t * h + (k > 0 && k < steps ? (r() - 0.5) * 22 : 0)]);
      }
      for (let k = 1; k <= steps; k++) {
        const t = k / steps;
        pts.push([t * w / 2 + (r() - 0.5) * 14, (1 - t) * h + (k < steps ? (r() - 0.5) * 22 : 0)]);
      }
      peaks.push({ x: i * spacing + (r() - 0.5) * spacing * 0.4, h, pts });
    }
    return peaks;
  }

  const FAR_PERIOD = 3600, MID_PERIOD = 3000;
  const farPeaks = makePeaks(7, 12, FAR_PERIOD / 12, 230, 360);
  const midPeaks = makePeaks(21, 14, MID_PERIOD / 14, 130, 220);

  const STAGE_LOOKS = [
    null,
    {
      desert: true,
      far: ['#d99a6c', '#b9784f', '#d99a6c', '#b9784f'], mid: ['#c9835a', '#a8653f', '#c9835a', '#a8653f'],
      hill: '#e8c98a', edge: '#d9b36a', trail: '#c9955a', front: '#a8743f',
      lifeHill: '#8cc85a', lifeEdge: '#6fb046',
    },
    {
      meadow: true,
      hill: '#7cc25a', edge: '#5fae44',
    },
    null,
  ];
  // Free play meadow (goes with FREE_STAGE, set after STAGES is ready)
  STAGE_LOOKS[3] = { meadow: true, free: true, hill: '#8ad062', edge: '#69b84a' };
  function makeTrees() {
    const r = rng(99);
    const trees = [];
    const desert = STAGE_LOOKS[stageIdx] && STAGE_LOOKS[stageIdx].desert;
    const open = STAGE_LOOKS[stageIdx] && STAGE_LOOKS[stageIdx].free; // the meadow has only a few trees
    for (let x = -300; x < TRAIL_END + 900; x += desert ? 180 + r() * 260 : open ? 320 + r() * 520 : 55 + r() * 70) {
      const aspen = r() < 0.4 && x < TRAIL_END - 1200; // aspens lower down, pines higher
      if (desert && Math.abs(x - (TRAIL_END - 560)) < 260) continue; // leave room for the castle
      trees.push({ x, back: 18 + r() * 40, size: 0.7 + r() * 0.6, aspen: aspen && !desert, cactus: desert, tint: r() });
    }
    return trees;
  }
  let trees = makeTrees();

  const clouds = (function () {
    const r = rng(5);
    const out = [];
    for (let i = 0; i < 8; i++) out.push({ x: r() * 2400, y: 40 + r() * 120, s: 0.6 + r() * 0.8 });
    return out;
  })();

  // ---------- Looks: an everyday sunset look, and holiday looks (Sage's idea) ----------
  function easterDate(y) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
    const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(y, month - 1, day);
  }
  const THEMES = {
    everyday: {
      sky: ['#f2875c', '#f6a3a0', '#ffe1c4'], sun: 'rgba(255,214,150,0.95)', cloud: 'rgba(255,240,235,0.9)',
      far: ['#8b7fb3', '#6d6396', '#fff3ef', '#e6c8d3'], mid: ['#5c6898', '#465180', '#f3ecf2', '#cdb9cc'],
      hill: '#6f9a4a', edge: '#5f8a3a', trail: '#b98a57', front: '#8a6a48',
      chest: ['#7a4a1e', '#d9a53a', '#8f5826'], shirt: '#d33a3a', blanket: '#2f5fb0',
      leaves: null, extra: null, greeting: '',
    },
    christmas: {
      sky: ['#5f86b8', '#a9c6e2', '#eef5fb'], sun: 'rgba(255,250,230,0.8)', cloud: 'rgba(255,255,255,0.95)',
      far: ['#8496bd', '#6a7ba3', '#ffffff', '#d4def0'], mid: ['#61768f', '#4a5c73', '#ffffff', '#cbd7e8'],
      hill: '#eef3f8', edge: '#ffffff', trail: '#c9b49a', front: '#8a6a48',
      chest: ['#b3242a', '#2e8b3e', '#c8323a'], shirt: '#c62828', blanket: '#2e7d32',
      leaves: [['#f2f6fa', '#d8e2ec']], extra: 'snow', greeting: 'Merry Christmas!',
    },
    valentine: {
      sky: ['#ff7fae', '#ffb3cf', '#ffe4ef'], sun: 'rgba(255,240,245,0.95)', cloud: 'rgba(255,245,250,0.95)',
      far: ['#b07fb0', '#946396', '#fff0f6', '#f2c6da'], mid: ['#8c5a8a', '#74476f', '#ffeaf3', '#e8bcd0'],
      hill: '#7aa95a', edge: '#6a9a48', trail: '#c49a6c', front: '#8a6a48',
      chest: ['#c2185b', '#ff8fb8', '#d81b60'], shirt: '#e91e63', blanket: '#c62828',
      leaves: [['#ff8fb8', '#e9608f'], ['#ffb3cf', '#ff8fb8']], extra: 'hearts', greeting: "Happy Valentine's Day!",
    },
    stpatrick: {
      sky: ['#5fb0d8', '#bfe6d0', '#f4fff6'], sun: 'rgba(255,255,240,0.95)', cloud: 'rgba(255,255,255,0.95)',
      far: ['#7fa39a', '#638a80', '#ffffff', '#d6eadf'], mid: ['#4f8a62', '#3d704e', '#ffffff', '#cfe6d6'],
      hill: '#4caf50', edge: '#3c9a40', trail: '#b98a57', front: '#5d7a3a',
      chest: ['#1b7a35', '#ffffff', '#24963f'], shirt: '#2e9e44', blanket: '#ffffff',
      leaves: [['#5fcf6a', '#3fae4a']], extra: 'shamrocks', greeting: "Happy St. Patrick's Day!",
    },
    easter: {
      sky: ['#9fd0f2', '#d8ecfa', '#fff7fb'], sun: 'rgba(255,248,200,0.95)', cloud: 'rgba(255,255,255,0.95)',
      far: ['#a99ccc', '#8d80b2', '#fffaff', '#e6daf0'], mid: ['#7f93b8', '#677ba0', '#fdfaff', '#d9dff0'],
      hill: '#8cc56a', edge: '#78b356', trail: '#c9a57a', front: '#8a6a48',
      chest: ['#9b7fd1', '#ffe082', '#b39ddb'], shirt: '#ab7fe0', blanket: '#7fc8f8',
      leaves: [['#c7e88a', '#a6d46a'], ['#ffd3e8', '#f7b6d2']], extra: 'bunnies', greeting: 'Happy Easter!',
    },
  };
  function pickTheme() {
    try {
      const q = new URLSearchParams(location.search).get('theme');
      if (q && THEMES[q]) return q;
    } catch (e) { /* ignore */ }
    const d = new Date(), m = d.getMonth() + 1, day = d.getDate();
    if (m === 12) return 'christmas';
    if (m === 2 && day <= 14) return 'valentine';
    if (m === 3 && day >= 10 && day <= 17) return 'stpatrick';
    const e = easterDate(d.getFullYear());
    const diffDays = (new Date(d.getFullYear(), m - 1, day) - e) / 86400000;
    if (diffDays >= -7 && diffDays <= 1) return 'easter';
    return 'everyday';
  }
  const THEME_NAME = pickTheme();
  const T = THEMES[THEME_NAME];
  let L = T;
  const FLOWER_COLORS = ['#ff6fa3', '#ffd54f', '#ba68c8', '#ff8a65', '#ffffff', '#64b5f6', '#f06292'];
  const BERRY_COLORS = ['#d81b60', '#3949ab', '#8e24aa', '#e53935'];
  let flora = { back: [], edge: [], bushes: [] };

  // falling snow, floating hearts or shamrocks
  const floaters = [];
  for (let i = 0; i < (T.extra === 'snow' ? 90 : 18); i++) {
    floaters.push({ x: Math.random(), y: Math.random(), s: 0.5 + Math.random(), sp: 0.3 + Math.random() * 0.7, ph: Math.random() * 6 });
  }
  function drawFloaters(dt) {
    if (!T.extra || T.extra === 'bunnies') return;
    for (const f of floaters) {
      if (T.extra === 'snow') { f.y += dt * 0.06 * f.sp; f.x += Math.sin(time + f.ph) * dt * 0.01; }
      else { f.y -= dt * 0.025 * f.sp; f.x += Math.sin(time * 0.8 + f.ph) * dt * 0.008; }
      if (f.y > 1.05) f.y = -0.05;
      if (f.y < -0.05) f.y = 1.05;
      const x = ((f.x - camX * 0.00004 * f.sp) % 1 + 1) % 1 * W, y = f.y * H;
      if (T.extra === 'snow') {
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.beginPath(); ctx.arc(x, y, (1.5 + f.s * 2) * S, 0, Math.PI * 2); ctx.fill();
      } else if (T.extra === 'hearts') {
        ctx.globalAlpha = 0.75;
        ctx.fillStyle = f.s > 1 ? '#e53935' : '#ff6fa3';
        heart(x, y, (5 + f.s * 4) * S);
        ctx.globalAlpha = 1;
      } else if (T.extra === 'shamrocks') {
        drawShamrock(x, y, (4 + f.s * 3) * S, 0.8);
      }
    }
  }
  function drawShamrock(x, y, r, alpha) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#2e9e44';
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + i * (Math.PI * 2 / 3);
      ctx.beginPath(); ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = '#2e9e44'; ctx.lineWidth = r * 0.4;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + r * 0.6, y + r * 2.2); ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // things on the hillside for each holiday
  function makeProps() {
    const r = rng(42 + stageIdx), out = [];
    for (let x = 300; x < TRAIL_END; x += 260 + r() * 300) out.push({ x, back: 8 + r() * 14, c: r(), ph: r() * 6 });
    return out;
  }
  let PROPS = makeProps();
  const EGG_COLORS = ['#f48fb1', '#81d4fa', '#fff176', '#ce93d8', '#a5d6a7'];
  function drawProps(left, right) {
    for (const p of PROPS) {
      if (p.x < left - 50 || p.x > right + 50) continue;
      const x = sx(p.x), y = sy(hill(p.x) + p.back);
      if (T.extra === 'bunnies') {
        if (p.c > 0.5) drawBunny(x, y - Math.abs(Math.sin(time * 3 + p.ph)) * 10 * S, S);
        else drawEgg(x, y, S, EGG_COLORS[Math.floor(p.c * 10) % EGG_COLORS.length]);
      } else if (T.extra === 'shamrocks') {
        drawShamrock(x, y - 6 * S, 5 * S, 1);
      } else if (T.extra === 'hearts') {
        ctx.fillStyle = p.c > 0.5 ? '#e53935' : '#ff6fa3';
        heart(x, y - 10 * S, 8 * S);
      } else if (T.extra === 'snow') {
        drawSnowman(x, y, S * (0.8 + p.c * 0.3), p.c > 0.6);
      }
    }
  }
  function drawEgg(x, y, s, color) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.ellipse(x, y - 9 * s, 7 * s, 9 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2 * s;
    ctx.beginPath(); ctx.moveTo(x - 6 * s, y - 10 * s); ctx.lineTo(x - 2 * s, y - 13 * s); ctx.lineTo(x + 2 * s, y - 10 * s); ctx.lineTo(x + 6 * s, y - 13 * s); ctx.stroke();
  }
  function drawBunny(x, y, s) {
    ctx.fillStyle = '#fbfbfb';
    ctx.beginPath(); ctx.ellipse(x, y - 10 * s, 12 * s, 9 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 11 * s, y - 18 * s, 7 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + 9 * s, y - 32 * s, 2.5 * s, 9 * s, -0.15, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + 14 * s, y - 31 * s, 2.5 * s, 9 * s, 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f8bbd0';
    ctx.beginPath(); ctx.ellipse(x + 9 * s, y - 32 * s, 1.2 * s, 6 * s, -0.15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(x - 12 * s, y - 12 * s, 4 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#333';
    ctx.beginPath(); ctx.arc(x + 14 * s, y - 19 * s, 1.3 * s, 0, Math.PI * 2); ctx.fill();
  }
  function drawSnowman(x, y, s, hat) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(x, y - 12 * s, 12 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y - 30 * s, 9 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y - 44 * s, 7 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c62828'; ctx.fillRect(x - 8 * s, y - 39 * s, 16 * s, 3 * s);
    ctx.fillStyle = '#ff8a1c';
    ctx.beginPath(); ctx.moveTo(x + 2 * s, y - 44 * s); ctx.lineTo(x + 10 * s, y - 43 * s); ctx.lineTo(x + 2 * s, y - 42 * s); ctx.fill();
    ctx.fillStyle = '#222';
    ctx.beginPath(); ctx.arc(x - 2 * s, y - 46 * s, 1 * s, 0, Math.PI * 2); ctx.arc(x + 3 * s, y - 46 * s, 1 * s, 0, Math.PI * 2); ctx.fill();
    if (hat) { ctx.fillStyle = '#2e7d32'; ctx.fillRect(x - 7 * s, y - 52 * s, 14 * s, 2.5 * s); ctx.fillRect(x - 5 * s, y - 60 * s, 10 * s, 8 * s); }
  }

  // ---------- Sounds (made with code, no files needed) ----------
  let audio = null;
  function initAudio() {
    if (audio) return;
    try {
      audio = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) { audio = null; }
  }
  function tone(freq, start, len, type, vol) {
    if (!audio) return;
    const t = audio.currentTime + start;
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol || 0.08, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(audio.destination);
    o.start(t);
    o.stop(t + len + 0.02);
  }
  const sfx = {
    jump() { tone(330, 0, 0.12, 'square', 0.06); tone(520, 0.06, 0.12, 'square', 0.05); },
    bump() { tone(110, 0, 0.15, 'sawtooth', 0.08); },
    chest() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.08, 0.18, 'triangle', 0.1)); },
    carrot() { tone(200, 0, 0.05, 'square', 0.06); tone(160, 0.07, 0.05, 'square', 0.06); tone(220, 0.14, 0.05, 'square', 0.06); },
    neigh() { for (let i = 0; i < 6; i++) tone(700 - i * 60 + (i % 2) * 120, i * 0.05, 0.08, 'sawtooth', 0.04); },
    nope() { tone(220, 0, 0.18, 'triangle', 0.08); tone(175, 0.18, 0.25, 'triangle', 0.08); },
    win() { [523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.14, 0.3, 'triangle', 0.1)); },
    clop() { tone(900 + Math.random() * 200, 0, 0.03, 'square', 0.015); },
  };

  // ---------- Game state ----------
  let state = 'intro'; // intro, title, difficulty, howto, play, pause, controls, win
  // Sage's opening: the first time, a 5 second horse ride. Then a cute treasure chest flies in, you open it, and the logo pops out.
  let firstTime = true;
  try { firstTime = !localStorage.getItem('mountainHorse.seenIntro'); } catch (e) { /* no storage */ }
  let introPhase = firstTime ? 'ride' : 'chest', introT = 0, introBits = [];
  const RIDE_TIME = 5;
  if (/[?&]nointro/.test(location.search)) state = 'title'; // for testing
  const COVER = /[?&]cover/.test(location.search); // draws the cover picture
  if (COVER) { introPhase = 'ready'; introT = 3; }
  let level, horse, carrots, treasure, message, messageTime, camX, camH, time, clopTimer, sparkles, energy, munch, puffs, puffTimer;
  let castleSeen = false, bumpCooldown = 0, hurtFlash = 0;
  let lives = START_LIVES, rest = 0, stageStart = null, gotTopChest = false;

  function newGame() {
    lives = START_LIVES;
    startStage(0, LEVELS[diff].start, { gold: 0, gem: 0 });
  }

  // start (or try again) one mountain
  function startStage(i, startCarrots, startTreasure) {
    stageIdx = i;
    TRAIL_END = STAGES[i].len;
    setLook();
    trees = makeTrees();
    PROPS = makeProps();
    flora = makeFlora();
    castleSeen = false;
    stageStart = { carrots: startCarrots, treasure: Object.assign({}, startTreasure) };
    FULL_RIDE = LEVELS[diff].ride / STAGES[i].steep;
    level = makeLevel();
    for (const c of level.chests) if (c.carrots && !c.big) c.carrots += LEVELS[diff].bonus;
    horse = { x: 120, vx: 0, jy: 0, vy: 0, dir: 1, legT: 0, z: 0 };
    carrots = startCarrots;
    treasure = Object.assign({}, startTreasure);
    rest = 0;
    gotTopChest = false;
    message = '';
    messageTime = 0;
    camX = horse.x;
    camH = hill(horse.x);
    time = 0;
    clopTimer = 0;
    sparkles = [];
    energy = 1;
    munch = 0;
    puffs = [];
    puffTimer = 0;
    say(i === 0 ? 'Ride up the mountain! Your horse gets tired, so find carrots in the chests.' : STAGES[i].intro, 4.5);
    cpus = [];
    if (STAGES[i].race) setupRace();
  }
  newGame();

  // "the red button", or the new Jump button if it was changed
  function jumpWord(cap) {
    const code = Input.binding('jump');
    const w = code === 'Space' ? 'the red button' : 'the Jump button (' + Input.keyName(code) + ')';
    return cap ? w[0].toUpperCase() + w.slice(1) : w;
  }

  function isTouch() { return document.body.classList.contains('touching'); }

  function say(text, secs) {
    message = text;
    messageTime = secs || 2.5;
  }

  // ---------- Controls ----------
  // All keys come through input.js (keyboard and the family arcade stick).
  const keys = { left: false, right: false };
  let actionQueued = false, feedQueued = false;
  let howtoFrom = 'title', controlsFrom = 'title';
  let titleSel = 0, pauseSel = 0, changeSel = 0;
  const TITLE_ITEMS = ['Play', 'Race', 'Free play', 'Controls'];
  const PAUSE_ITEMS = ['Keep riding', 'How to play', 'Controls', 'Main menu'];
  const ACTION_WORDS = { jump: 'Jump! Open chests!', feed: 'Feed a carrot!' };
  let controlsMode = 'test';   // test, change, capture
  let captureAction = null;
  let skipInput = false;
  let menuRects = [];

  function wakeAudio() {
    initAudio();
    if (audio && audio.state === 'suspended') audio.resume();
  }
  function openHowto(from) { howtoFrom = from; state = 'howto'; }
  function closeHowto(go) {
    if (howtoFrom === 'pause') { state = 'pause'; return; }
    if (go) { newGame(); state = 'play'; sfx.neigh(); }
    else state = 'title';
  }
  function openPause() { keys.left = keys.right = false; pauseSel = 0; state = 'pause'; }
  function resume() { state = 'play'; }
  function openControls(from) { controlsFrom = from; controlsMode = 'test'; Input.resetCounts(); state = 'controls'; }
  function leaveControls() { Input.cancelCapture(); state = controlsFrom; }
  let diffSel = diff;
  function chooseTitle(i) {
    if (i === 0) { pickFor = 'play'; diffSel = diff; state = 'difficulty'; }
    else if (i === 1) { pickFor = 'race'; diffSel = raceLevel; state = 'difficulty'; }
    else if (i === 2) { lives = START_LIVES; startStage(FREE_STAGE, 5, { gold: 0, gem: 0 }); state = 'play'; sfx.neigh(); }
    else openControls('title');
  }
  function chooseDifficulty(i) {
    if (pickFor === 'race') { startRace(i); return; }
    diff = i;
    try { localStorage.setItem('mountainHorse.level', String(i)); } catch (e) { /* ignore */ }
    openHowto('title');
  }
  function choosePause(i) {
    if (i === 0) resume();
    else if (i === 1) openHowto('pause');
    else if (i === 2) openControls('pause');
    else state = 'title';
  }
  const CHANGE_ITEMS = () => [
    'Jump: ' + Input.keyName(Input.binding('jump')),
    'Feed a carrot: ' + Input.keyName(Input.binding('feed')),
    'Go fast: ' + Input.keyName(Input.binding('gallop')),
    'Reset to normal',
    'Done',
  ];
  function chooseChange(i) {
    if (i <= 2) {
      captureAction = ['jump', 'feed', 'gallop'][i];
      controlsMode = 'capture';
      Input.capture((code) => {
        skipInput = true;
        if (code !== 'Escape') Input.setBinding(captureAction, code);
        controlsMode = 'change';
        sfx.chest();
      });
    } else if (i === 3) { Input.resetBindings(); sfx.chest(); }
    else controlsMode = 'test';
  }

  // Called once every frame, before the game moves
  function handleInput() {
    keys.left = Input.held('left');
    keys.right = Input.held('right');
    if (skipInput) { skipInput = false; return; }
    const choose = Input.pressed('jump');
    const back = Input.pressed('back') || Input.pressed('feed');
    const start = Input.pressed('start');
    if (Input.anyPressed()) wakeAudio();

    if (state === 'intro') {
      if (Input.anyPressed()) introPress();
    } else if (state === 'play') {
      const free = STAGES[stageIdx].free;
      if (Input.pressed('jump') || (!free && Input.pressed('up'))) actionQueued = true;
      if (Input.pressed('feed') || (!free && Input.pressed('down'))) feedQueued = true;
      if (start || Input.pressed('back')) openPause();
    } else if (state === 'title') {
      const m = Input.menuMove();
      if (m) { titleSel = (titleSel + m + TITLE_ITEMS.length) % TITLE_ITEMS.length; sfx.clop(); }
      if (choose) chooseTitle(titleSel);
      else if (start) openHowto('title');
      else if (Input.pressed('back')) leaveToArcade();
    } else if (state === 'difficulty') {
      const m = Input.menuMove();
      if (m) { diffSel = (diffSel + m + LEVELS.length) % LEVELS.length; sfx.clop(); }
      if (choose || start) chooseDifficulty(diffSel);
      else if (back) state = 'title';
    } else if (state === 'howto') {
      if (choose || start) closeHowto(true);
      else if (back) closeHowto(false);
    } else if (state === 'pause') {
      const m = Input.menuMove();
      if (m) { pauseSel = (pauseSel + m + PAUSE_ITEMS.length) % PAUSE_ITEMS.length; sfx.clop(); }
      if (choose) choosePause(pauseSel);
      else if (start || back) resume();
    } else if (state === 'win') {
      if (choose || start || back) state = 'title';
    } else if (state === 'raceEnd') {
      if (choose || start) startRace(raceLevel);
      else if (back) state = 'title';
    } else if (state === 'levelup') {
      if (choose || start) nextStage();
    } else if (state === 'gameover') {
      if (choose || start) retryStage();
      else if (back) state = 'title';
    } else if (state === 'controls') {
      if (controlsMode === 'test') {
        // presses here only light up the drawing
        if (Input.heldFor('back') > 0.8) leaveControls();
        else if (Input.heldFor('jump') > 0.8) { controlsMode = 'change'; changeSel = 0; skipInput = false; }
      } else if (controlsMode === 'change') {
        const items = CHANGE_ITEMS();
        const m = Input.menuMove();
        if (m) { changeSel = (changeSel + m + items.length) % items.length; sfx.clop(); }
        if (choose) chooseChange(changeSel);
        else if (back) controlsMode = 'test';
      }
    }
  }

  // Touch buttons (show up on iPad). They press the same buttons as the stick.
  function hold(id, action) {
    const el = document.getElementById(id);
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); el.classList.add('down'); wakeAudio(); Input.touch(action, true); });
    const up = (e) => { e.preventDefault(); el.classList.remove('down'); Input.touch(action, false); };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', up);
  }
  hold('btn-left', 'left');
  hold('btn-right', 'right');
  hold('btn-action', 'jump');
  hold('btn-feed', 'feed');
  hold('btn-gallop', 'gallop');
  hold('btn-up', 'up');
  hold('btn-down', 'down');

  window.addEventListener('touchstart', () => document.body.classList.add('touching'), { passive: true });
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') document.body.classList.add('touching');
    wakeAudio();
    if (state === 'play') {
      if (inPauseButton(e.clientX, e.clientY)) openPause();
    } else tapMenu(e);
  });
  window.addEventListener('blur', () => { if (state === 'play') openPause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') openPause(); });

  function hitMenu(e) {
    return menuRects.findIndex(r => e.clientX >= r.x && e.clientX <= r.x + r.w && e.clientY >= r.y && e.clientY <= r.y + r.h);
  }
  function tapMenu(e) {
    if (state === 'intro') { introPress(); return; }
    const hit = hitMenu(e);
    if (state === 'title') { if (hit >= 0) { titleSel = hit; chooseTitle(hit); } }
    else if (state === 'difficulty') { if (hit >= 0) { diffSel = hit; chooseDifficulty(hit); } }
    else if (state === 'howto') closeHowto(true);
    else if (state === 'win') state = 'title';
    else if (state === 'raceEnd') startRace(raceLevel);
    else if (state === 'levelup') nextStage();
    else if (state === 'gameover') retryStage();
    else if (state === 'pause') { if (hit >= 0) { pauseSel = hit; choosePause(hit); } }
    else if (state === 'controls') {
      if (controlsMode === 'test') { if (hit === 0) { controlsMode = 'change'; changeSel = 0; } else if (hit === 1) leaveControls(); }
      else if (controlsMode === 'change' && hit >= 0) { changeSel = hit; chooseChange(hit); }
    }
  }
  function inPauseButton(x, y) {
    return x > W - 70 * S && y < 70 * S;
  }

  // ---------- Update ----------
  const GALLOP_SPEED = 1.6;   // galloping is this much faster
  const GALLOP_COST = 1.4;    // and uses this much more stamina for the same distance
  let wasGalloping = false, galloped = false;
  const SPEED = 230, BACK_SPEED = 170, GRAVITY = 1500, JUMP = 560;

  function nearest(list, maxDist, test) {
    let best = null, bd = maxDist;
    for (const it of list) {
      if (test && !test(it)) continue;
      const d = Math.abs(it.x - horse.x);
      if (d < bd) { bd = d; best = it; }
    }
    return best;
  }


  function doAction() {
    const chest = nearest(level.chests, 70, c => !c.open);
    if (chest && horse.jy === 0) {
      chest.open = true;
      chest.pop = 1;
      sfx.chest();
      if (chest.golden) {
        if (lives < START_LIVES) {
          lives = Math.min(START_LIVES, lives + 1);
          say(`A golden chest! You got a heart back. Now you have ${livesText()}.`, 3.5);
        } else {
          carrots += 1;
          say('A golden chest! Your hearts are full, so here is a carrot.', 3.5);
        }
        sfx.win();
        burst(chest.x, hill(chest.x) + 30, '#ff5a8a');
        return;
      } else if (chest.big) {
        carrots += chest.carrots;
        gotTopChest = true;
        say(`The big chest at the top! ${chest.carrots} carrots!`, 3.5);
      } else if (chest.carrots) {
        carrots += chest.carrots;
        say(chest.carrots > 1 ? `You found ${chest.carrots} carrots!` : 'You found a carrot!');
      } else if (chest.gold) {
        treasure.gold += chest.gold;
        say(`Treasure! ${chest.gold} gold coins!`);
      } else if (chest.gem) {
        treasure.gem += chest.gem;
        say('Wow! A sparkly gem!');
      }
      burst(chest.x, hill(chest.x) + 30, chest.carrots ? '#ff8a1c' : (chest.gem ? '#7ef0ff' : '#ffd23c'));
      return;
    }
    if (horse.jy === 0) {
      horse.vy = JUMP;
      // a jump always carries you forward enough to clear a rock, even when tired
      if (keys.right && !keys.left) horse.vx = Math.max(horse.vx, 180);
      else if (keys.left && !keys.right) horse.vx = Math.min(horse.vx, -180);
      energy = Math.max(0, energy - 0.02);
      sfx.jump();
    }
  }

  function feedCarrot() {
    if (STAGES[stageIdx].free) { dig(); return; }
    if (carrots <= 0) {
      sfx.nope();
      say('Out of carrots! Look for chests. Ride back if you missed one.', 3.5);
      return;
    }
    if (energy > 0.9) {
      say('Your horse is not hungry yet. Save that carrot!');
      return;
    }
    carrots--;
    energy = Math.min(1, energy + CARROT_ENERGY);
    munch = 1.2;
    sfx.carrot();
    setTimeout(() => sfx.neigh(), 350);
    say('Crunch! Your horse has more energy!');
  }

  // Free play: dig up treasure where you are standing
  function nearTreasure() {
    let best = null;
    for (const t of level.treasures || []) {
      if (t.found) continue;
      const dx = Math.abs(t.x - horse.x), dz = Math.abs(t.z - horse.z);
      if (dx < 45 && dz < 20 && (!best || dx < Math.abs(best.x - horse.x))) best = t;
    }
    return best;
  }
  function huntLeft() { return (level.treasures || []).filter(t => !t.found).length; }
  function dig() {
    const t = nearTreasure();
    if (!t || horse.jy > 0) {
      sfx.nope();
      say('No treasure here. Look for a sparkly X in the grass!');
      return;
    }
    t.found = true; t.pop = 1;
    sfx.chest();
    if (t.kind === 'gold') { treasure.gold += 3; say('You dug up 3 gold coins!'); }
    else if (t.kind === 'gem') { treasure.gem += 1; say('You dug up a sparkly gem!'); }
    else { treasure.gold += 10; treasure.gem += 2; say('A golden crown! 10 coins and 2 gems!', 3.5); }
    burst(t.x, hill(t.x) + t.z + 20, t.kind === 'gem' ? '#7ef0ff' : '#ffd23c');
    if (huntLeft() === 0) {
      sfx.win();
      say('You found all the treasure! A new treasure hunt is starting!', 4.5);
      setTimeout(() => { if (STAGES[stageIdx].free) level.treasures = makeHunt(); }, 2500);
    }
  }

  // the speed limit: a tired horse can only go slow
  function topSpeed() {
    const e = Math.min(1, energy / 0.5);
    return 80 + (SPEED - 80) * e;
  }

  function burst(x, y, color) {
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 80 + Math.random() * 160;
      sparkles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp + 120, life: 0.9, color });
    }
  }

  function update(dt) {
    time += dt;
    if (messageTime > 0) messageTime -= dt;

    // race countdown: 3, 2, 1, Go!
    if (raceCount > 0) {
      const before = Math.ceil(raceCount - 0.4);
      raceCount -= dt;
      const after = Math.ceil(raceCount - 0.4);
      if (after !== before) { if (after > 0) sfx.clop(); else { sfx.neigh(); say('Go!', 1.2); } }
      actionQueued = feedQueued = false;
      if (raceCount > 0.4) return;
    }
    if (cpus.length) updateCpus(dt);

    if (actionQueued) { actionQueued = false; doAction(); }
    if (feedQueued) { feedQueued = false; feedCarrot(); }

    // riding (a tired horse has a lower speed limit)
    // Sage's go-fast button: hold it to gallop. Faster, but it uses lots more stamina.
    const galloping = Input.held('gallop') && rest <= 0 && (keys.left !== keys.right) && energy > 0;
    if (galloping && !wasGalloping && !galloped) { galloped = true; say('Galloping! Fast, and it uses a little more stamina.', 3); }
    wasGalloping = galloping;
    const limit = topSpeed() * (galloping ? GALLOP_SPEED : 1);
    let want = 0;
    if (rest > 0) {
      rest -= dt;
      if (rest <= 0) { energy = Math.max(energy, 0.5); say('Your horse rested. Keep going!'); }
    } else if (keys.right && !keys.left) want = limit;
    if (rest <= 0 && keys.left && !keys.right) want = -Math.min(galloping ? BACK_SPEED * GALLOP_SPEED : BACK_SPEED, limit);
    const flyingOn = horse.jy > 0 && want !== 0 && Math.sign(want) === Math.sign(horse.vx) && Math.abs(want) < Math.abs(horse.vx);
    if (!flyingOn) horse.vx += (want - horse.vx) * Math.min(1, dt * 6);
    if (want > 0) horse.dir = 1;
    if (want < 0) horse.dir = -1;

    let nx = horse.x + horse.vx * dt;

    // riding uses energy. Going uphill fast uses the most.
    const dist = Math.abs(nx - horse.x);
    const uphill = (horse.vx > 0 ? 1.15 : 0.6) * (galloping ? GALLOP_COST : 1);
    const before = energy;
    if (STAGES[stageIdx].free) {
      energy = 1; // Sage: no stamina in Free play
      // ride off the trail into the grass, and back
      const dz = (Input.held('up') ? 1 : 0) - (Input.held('down') ? 1 : 0);
      horse.z = Math.max(0, Math.min(OFF_TRAIL, horse.z + dz * 110 * dt));
    } else energy = Math.max(0, energy - dist * uphill / FULL_RIDE);
    if (before > 0.3 && energy <= 0.3) { sfx.nope(); say('Your horse is getting tired. Feed it a carrot!', 3); }
    if (before > 0 && energy <= 0) loseLife();
    if (munch > 0) munch = Math.max(0, munch - dt);
    if (bumpCooldown > 0) bumpCooldown -= dt;
    if (hurtFlash > 0) hurtFlash -= dt;

    // tired puffs of breath
    if (energy < 0.3 && Math.abs(horse.vx) > 20) {
      puffTimer -= dt;
      if (puffTimer <= 0) {
        puffTimer = 0.25 + energy * 2;
        puffs.push({ x: horse.x + 62 * horse.dir, y: hill(horse.x) + horse.jy + 80, life: 1 });
      }
    }
    for (const p of puffs) { p.x += horse.dir * 12 * dt; p.y += 18 * dt; p.life -= dt; }
    puffs = puffs.filter(p => p.life > 0);

    // rocks: jump over them!
    for (const r of level.rocks) {
      const before = horse.x - r.x, after = nx - r.x;
      if (horse.jy < 26 && Math.abs(after) < 34) {
        if (before <= -34 && after > -34) { nx = r.x - 34; horse.vx = -80; hitRock(); }
        else if (before >= 34 && after < 34) { nx = r.x + 34; horse.vx = 80; hitRock(); }
      }
    }

    // Free play: riding off the left side brings you round to the far side of the meadow
    if (STAGES[stageIdx].free && nx < 60) { horse.x = TRAIL_END - 300; camX = horse.x; camH = hill(horse.x); }
    else horse.x = Math.max(40, Math.min(nx, TRAIL_END + 300));

    // jumping
    if (horse.jy > 0 || horse.vy > 0) {
      horse.vy -= GRAVITY * dt;
      horse.jy += horse.vy * dt;
      if (horse.jy <= 0) { horse.jy = 0; horse.vy = 0; sfx.clop(); }
    }

    // legs and hoof sounds
    const moving = Math.abs(horse.vx) > 20;
    if (moving) {
      horse.legT += dt * Math.abs(horse.vx) / 22;
      clopTimer -= dt;
      if (clopTimer <= 0 && horse.jy === 0) { sfx.clop(); clopTimer = 0.18; }
    }

    // chests and feed animations
    for (const c of level.chests) if (c.pop > 0) c.pop = Math.max(0, c.pop - dt * 1.5);
    for (const t of level.treasures || []) if (t.pop > 0) t.pop = Math.max(0, t.pop - dt * 1.2);

    for (const p of sparkles) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy -= 400 * dt; p.life -= dt;
    }
    sparkles = sparkles.filter(p => p.life > 0);

    // camera
    camX += (horse.x - camX) * Math.min(1, dt * 5);
    camH += (hill(horse.x) + horse.z * 0.5 - camH) * Math.min(1, dt * 4);

    // the Castle of Life
    if (L.desert && !castleSeen && horse.x > castleX() - 700) {
      castleSeen = true;
      say('The Castle of Life! It makes flowers grow in the desert.', 4);
      sfx.chest();
    }

    // top of the mountain!
    if (STAGES[stageIdx].free && horse.x >= TRAIL_END - 200) {
      // Free play goes round and round
      horse.x = 120; camX = horse.x; camH = hill(horse.x);
      say('Round and round the meadow!');
    } else if (horse.x >= TRAIL_END && STAGES[stageIdx].race) {
      racePlace = ++finishOrder;
      state = 'raceEnd';
      if (racePlace === 1) sfx.win(); else sfx.chest();
      burst(TRAIL_END, hill(TRAIL_END) + 80, '#ffd23c');
    } else if (horse.x >= TRAIL_END) {
      state = stageIdx < REAL_STAGES - 1 ? 'levelup' : 'win';
      sfx.win();
      burst(TRAIL_END, hill(TRAIL_END) + 80, '#ffd23c');
    }
  }

  // stamina ran out: lose a life, and the horse has to rest
  // Sage's rule: bumping a rock takes away a quarter of a heart
  function hitRock() {
    sfx.bump();
    if (bumpCooldown > 0) return;
    bumpCooldown = 0.8;
    lives = Math.max(0, lives - 0.25);
    hurtFlash = 0.6;
    if (lives <= 0) { sfx.nope(); state = 'gameover'; return; }
    say(isTouch() ? 'Bonk! You lost a quarter of a heart. Tap the up button to jump!' : `Bonk! You lost a quarter of a heart. Press ${jumpWord()} to jump!`, 3);
  }
  function livesText() {
    const whole = Math.floor(lives), q = Math.round((lives - whole) * 4);
    const parts = { 1: 'a quarter', 2: 'a half', 3: 'three quarters' };
    if (!q) return whole === 1 ? '1 heart' : `${whole} hearts`;
    if (!whole) return `${parts[q]} of a heart`;
    return `${whole} and ${parts[q]} hearts`;
  }

  function loseLife() {
    if (STAGES[stageIdx].free) {
      // no hearts lost in Free play, the horse just rests
      rest = 1.8; horse.vx = 0; sfx.nope();
      say('Out of stamina! In Free play you keep your hearts. Resting...', 3);
      return;
    }
    lives = Math.max(0, lives - 1);
    sfx.nope();
    if (lives <= 0) {
      state = 'gameover';
      return;
    }
    rest = 1.8;
    horse.vx = 0;
    hurtFlash = 0.6;
    say(`Your horse is worn out! You lost a heart. ${livesText()} left.`, 3.5);
  }
  function nextStage() { startStage(stageIdx + 1, carrots, treasure); state = 'play'; sfx.neigh(); }
  function retryStage() { lives = START_LIVES; startStage(stageIdx, stageStart.carrots, stageStart.treasure); state = 'play'; sfx.neigh(); }

  // ---------- Drawing ----------
  function sx(wx) { return W * 0.35 + (wx - camX) * S; }
  function sy(wh) { return H * 0.7 - (wh - camH) * S; }

  function drawSky() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, T.sky[0]);
    g.addColorStop(0.55, T.sky[1]);
    g.addColorStop(1, T.sky[2]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // sun
    ctx.fillStyle = T.sun;
    ctx.beginPath();
    ctx.arc(W * 0.82, H * 0.16, 42 * S, 0, Math.PI * 2);
    ctx.fill();

    // clouds drift slowly
    ctx.fillStyle = T.cloud;
    for (const c of clouds) {
      let x = ((c.x - camX * 0.05 + time * 8) % 2400 + 2400) % 2400 - 200;
      x = x * (W / 2000);
      const y = c.y * S;
      const s = c.s * S;
      for (const [ox, oy, rx, ry] of [[0, 0, 60, 20], [35, -12, 36, 22], [-30, -6, 30, 16]]) {
        ctx.beginPath();
        ctx.ellipse(x + ox * s, y + oy * s, rx * s, ry * s, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawRollingHills(parallax, baseY, color, amp, wave) {
    const off = camX * parallax;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let px = 0; px <= W + 8; px += 8) {
      const wx = px / S + off;
      ctx.lineTo(px, baseY - (amp + amp * Math.sin(wx / wave) * 0.6 + amp * 0.4 * Math.sin(wx / (wave * 0.43) + 2)) * S);
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();
  }
  function drawPeakLayer(peaks, period, parallax, baseY, rock, shade, snow, snowShade, scale) {
    const off = camX * parallax;
    const lift = (camH * parallax * 0.35);
    const k = S * scale;
    for (let rep = -1; rep <= Math.ceil(W / (period * k)) + 1; rep++) {
      for (const p of peaks) {
        const px = (p.x + rep * period) * k - (off * k) % (period * k);
        if (px < -500 * S || px > W + 500 * S) continue;
        const by = baseY + lift * S;
        const top = p.pts[5];
        const shape = (from, to, close) => {
          ctx.beginPath();
          ctx.moveTo(px + p.pts[from][0] * k, by - (from === 0 ? 0 : p.pts[from][1] * k));
          for (let i = from; i <= to; i++) ctx.lineTo(px + p.pts[i][0] * k, by - p.pts[i][1] * k);
          if (close) close();
          ctx.closePath();
        };
        const fullShape = () => { shape(0, p.pts.length - 1); };
        // sunny side and shady side, like real light on a mountain
        ctx.fillStyle = rock;
        fullShape(); ctx.fill();
        ctx.fillStyle = shade;
        shape(5, p.pts.length - 1, () => ctx.lineTo(px + top[0] * k * 0.2 + 8 * k, by));
        ctx.fill();
        // snow cap: the top part of the same shape, with a jagged snow line
        ctx.save();
        ctx.beginPath();
        const snowY = by - p.h * k * 0.66;
        ctx.moveTo(px - 400 * S, 0);
        ctx.lineTo(px + 400 * S, 0);
        ctx.lineTo(px + 400 * S, snowY);
        for (let i = 8; i >= -8; i--) ctx.lineTo(px + i * 18 * k, snowY + ((i * 7919) % 3 === 0 ? 14 : (i % 2 ? 4 : 9)) * k);
        ctx.closePath();
        ctx.clip();
        ctx.fillStyle = snow;
        fullShape(); ctx.fill();
        ctx.fillStyle = snowShade;
        shape(5, p.pts.length - 1, () => ctx.lineTo(px + top[0] * k * 0.2 + 8 * k, by));
        ctx.fill();
        ctx.restore();
      }
    }
    // a little mountain haze at the bottom
    const g = ctx.createLinearGradient(0, baseY - 60 * S, 0, baseY + 10 * S);
    g.addColorStop(0, 'rgba(220,235,250,0)');
    g.addColorStop(1, 'rgba(220,235,250,0.45)');
    ctx.fillStyle = g;
    ctx.fillRect(0, baseY - 60 * S, W, 200 * S);
  }

  function drawPine(x, y, s, tint) {
    ctx.fillStyle = '#4a3220';
    ctx.fillRect(x - 3 * s, y - 16 * s, 6 * s, 16 * s);
    const light = tint > 0.5 ? '#2a6640' : '#327548';
    const dark = tint > 0.5 ? '#173f2a' : '#1d4c31';
    for (let i = 0; i < 4; i++) {
      const w = (24 - i * 5) * s, top = y - (12 + i * 15 + 28) * s, bot = y - (10 + i * 15) * s;
      // left (sunny) half
      ctx.fillStyle = light;
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x - w, bot);
      ctx.lineTo(x - w * 0.6, bot - 3 * s);
      ctx.lineTo(x - w * 0.3, bot + 1 * s);
      ctx.lineTo(x, bot - 2 * s);
      ctx.closePath();
      ctx.fill();
      // right (shady) half
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x, bot - 2 * s);
      ctx.lineTo(x + w * 0.35, bot + 1 * s);
      ctx.lineTo(x + w * 0.65, bot - 3 * s);
      ctx.lineTo(x + w, bot);
      ctx.closePath();
      ctx.fill();
      if (T.extra === 'snow') {
        // snow on the branches and Christmas lights
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x - w * 0.35, top + (bot - top) * 0.4); ctx.lineTo(x + w * 0.3, top + (bot - top) * 0.35); ctx.fill();
        const cols = ['#e53935', '#43a047', '#fdd835', '#e53935'];
        for (let j = 0; j < 3; j++) {
          ctx.fillStyle = cols[(i + j) % cols.length];
          ctx.beginPath(); ctx.arc(x + (j - 1) * w * 0.55, bot - 4 * s, 2.2 * s, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
  }

  function drawAspen(x, y, s, tint) {
    ctx.fillStyle = '#efece4';
    ctx.beginPath();
    ctx.moveTo(x - 3.5 * s, y);
    ctx.lineTo(x - 2 * s, y - 64 * s);
    ctx.lineTo(x + 2 * s, y - 64 * s);
    ctx.lineTo(x + 3.5 * s, y);
    ctx.fill();
    ctx.fillStyle = '#3d3a36';
    ctx.fillRect(x - 3 * s, y - 42 * s, 4 * s, 2 * s);
    ctx.fillRect(x - 1 * s, y - 26 * s, 4 * s, 2 * s);
    ctx.fillRect(x - 2 * s, y - 12 * s, 3 * s, 1.5 * s);
    let leaf = tint > 0.55 ? ['#f4c430', '#d9a21a'] : (tint > 0.25 ? ['#eab324', '#c98e12'] : ['#9cc94a', '#77a535']);
    if (L.leaves) leaf = L.leaves[Math.floor(tint * 10) % L.leaves.length];
    const blobs = [[0, -76, 16, 20], [-12, -64, 12, 13], [12, -66, 12, 13], [-6, -88, 10, 10], [7, -84, 10, 11], [0, -58, 10, 9]];
    blobs.forEach(([ox, oy, rx, ry], i) => {
      ctx.fillStyle = (ox > 3 || i === 5) ? leaf[1] : leaf[0];
      ctx.beginPath();
      ctx.ellipse(x + ox * s, y + oy * s, rx * s, ry * s, 0, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // ---------- Sage's level looks ----------
  // Level 2 is a desert with the Castle of Life. Level 3 is a flower mountain with berry bushes.
  function setLook() {
    L = Object.assign({}, T, STAGE_LOOKS[stageIdx] || {});
  }
  function castleX() { return TRAIL_END - 560; }
  // how much life the Castle of Life brings to this spot (0 = plain desert, 1 = full of flowers)
  function life(x) {
    if (!L.desert) return 1;
    const t = Math.max(0, Math.min(1, 1 - Math.abs(x - castleX()) / 1900));
    return t * t * (3 - 2 * t);
  }
  function mix(a, b, t) {
    const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
    const ch = (sh) => Math.round(((pa >> sh) & 255) * (1 - t) + ((pb >> sh) & 255) * t);
    return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
  }
  // a left-to-right color that turns green near the castle
  function lifeGradient(base, alive, left, right) {
    if (!L.desert) return base;
    const g = ctx.createLinearGradient(sx(left), 0, sx(right), 0);
    for (let i = 0; i <= 8; i++) {
      const x = left + (right - left) * i / 8;
      g.addColorStop(i / 8, mix(base, alive, life(x)));
    }
    return g;
  }

  function makeFlora() {
    const r = rng(7 + stageIdx * 13), back = [], edge = [], bushes = [];
    if (!L.desert && !L.meadow) return { back, edge, bushes };
    for (let x = -200; x < TRAIL_END + 600; x += 14 + r() * 26) {
      const chance = L.meadow ? 0.85 : 0.04 + life(x) * 0.9;
      if (r() < chance) back.push({ x, back: 6 + r() * 60, c: FLOWER_COLORS[Math.floor(r() * FLOWER_COLORS.length)], s: 0.7 + r() * 0.6, ph: r() * 6 });
      if (r() < chance * 0.7) edge.push({ x: x + r() * 10, c: FLOWER_COLORS[Math.floor(r() * FLOWER_COLORS.length)], s: 0.6 + r() * 0.4, ph: r() * 6 });
    }
    if (L.meadow) {
      for (let x = 150; x < TRAIL_END + 400; x += 170 + r() * 220) bushes.push({ x, back: 10 + r() * 30, c: BERRY_COLORS[Math.floor(r() * BERRY_COLORS.length)], s: 0.8 + r() * 0.5 });
    }
    return { back, edge, bushes };
  }

  function drawFlower(x, y, s, color, ph) {
    const sway = Math.sin(time * 2 + ph) * 1.5 * s;
    ctx.strokeStyle = '#3f8f3a'; ctx.lineWidth = 1.6 * s;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + sway, y - 12 * s); ctx.stroke();
    const fx = x + sway, fy = y - 13 * s;
    ctx.fillStyle = color;
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 2 / 5 + ph;
      ctx.beginPath(); ctx.arc(fx + Math.cos(a) * 3.4 * s, fy + Math.sin(a) * 3.4 * s, 2.8 * s, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = color === '#ffd54f' ? '#ff8f00' : '#ffe066';
    ctx.beginPath(); ctx.arc(fx, fy, 2.2 * s, 0, Math.PI * 2); ctx.fill();
  }

  function drawBerryBush(x, y, s, berry) {
    const blobs = [[0, -16, 20, 15], [-16, -10, 13, 11], [16, -10, 13, 11], [-7, -26, 12, 10], [9, -25, 12, 10]];
    blobs.forEach(([ox, oy, rx, ry], i) => {
      ctx.fillStyle = i % 2 ? '#2f7d32' : '#388e3c';
      ctx.beginPath(); ctx.ellipse(x + ox * s, y + oy * s, rx * s, ry * s, 0, 0, Math.PI * 2); ctx.fill();
    });
    const spots = [[-14, -12], [-6, -20], [4, -14], [12, -22], [16, -8], [-2, -28], [8, -6], [-18, -4], [0, -8]];
    for (const [ox, oy] of spots) {
      ctx.fillStyle = berry;
      ctx.beginPath(); ctx.arc(x + ox * s, y + oy * s, 3 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.beginPath(); ctx.arc(x + ox * s - 1 * s, y + oy * s - 1 * s, 1 * s, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawCactus(x, y, s, tint) {
    ctx.fillStyle = tint > 0.5 ? '#3f9a5a' : '#4caf6a';
    ctx.strokeStyle = '#2f7d46'; ctx.lineWidth = 1.5 * s;
    const body = () => { ctx.beginPath(); ctx.moveTo(x - 7 * s, y); ctx.lineTo(x - 7 * s, y - 52 * s); ctx.arc(x, y - 52 * s, 7 * s, Math.PI, 0); ctx.lineTo(x + 7 * s, y); ctx.closePath(); };
    body(); ctx.fill();
    // arms
    ctx.lineCap = 'round';
    ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 9 * s;
    ctx.beginPath(); ctx.moveTo(x - 6 * s, y - 26 * s); ctx.lineTo(x - 18 * s, y - 26 * s); ctx.lineTo(x - 18 * s, y - 40 * s); ctx.stroke();
    if (tint > 0.3) { ctx.beginPath(); ctx.moveTo(x + 6 * s, y - 34 * s); ctx.lineTo(x + 17 * s, y - 34 * s); ctx.lineTo(x + 17 * s, y - 46 * s); ctx.stroke(); }
    // a flower on top when the castle is close
    if (tint > 0.6) drawFlower(x, y - 56 * s, 0.7 * s, '#ff6fa3', tint * 6);
  }

  // The Castle of Life: it brings life to the desert
  function drawCastle() {
    const cx = castleX();
    const left = camX - (W * 0.35) / S - 400, right = camX + (W * 0.65) / S + 400;
    if (cx < left || cx > right) return;
    const x = sx(cx), y = sy(hill(cx) + 70), s = S;
    // soft glow
    const g = ctx.createRadialGradient(x, y - 120 * s, 20 * s, x, y - 120 * s, 260 * s);
    g.addColorStop(0, 'rgba(255,240,170,0.55)');
    g.addColorStop(1, 'rgba(255,240,170,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - 270 * s, y - 390 * s, 540 * s, 400 * s);

    const wall = '#f8c8dc', wallDark = '#eaaecb';
    const tower = (tx, w, h, roof) => {
      ctx.fillStyle = wallDark;
      ctx.fillRect(tx - w / 2, y - h, w, h);
      ctx.fillStyle = wall;
      ctx.fillRect(tx - w / 2, y - h, w * 0.6, h);
      ctx.fillStyle = roof;
      ctx.beginPath(); ctx.moveTo(tx - w / 2 - 8 * s, y - h); ctx.lineTo(tx, y - h - w * 1.1); ctx.lineTo(tx + w / 2 + 8 * s, y - h); ctx.fill();
      // flag with a heart
      ctx.fillStyle = '#6b4a2a'; ctx.fillRect(tx - 1.5 * s, y - h - w * 1.1 - 26 * s, 3 * s, 26 * s);
      const wave = Math.sin(time * 4 + tx) * 3 * s;
      ctx.fillStyle = '#ff5a8a';
      ctx.beginPath(); ctx.moveTo(tx + 1.5 * s, y - h - w * 1.1 - 26 * s); ctx.lineTo(tx + 24 * s, y - h - w * 1.1 - 20 * s + wave); ctx.lineTo(tx + 1.5 * s, y - h - w * 1.1 - 12 * s); ctx.fill();
      // window
      ctx.fillStyle = '#fff3b0';
      ctx.beginPath(); ctx.arc(tx, y - h + 30 * s, 7 * s, Math.PI, 0); ctx.lineTo(tx + 7 * s, y - h + 44 * s); ctx.lineTo(tx - 7 * s, y - h + 44 * s); ctx.fill();
    };
    // main wall with battlements
    ctx.fillStyle = wall;
    ctx.fillRect(x - 120 * s, y - 120 * s, 240 * s, 120 * s);
    for (let i = 0; i < 8; i++) ctx.fillRect(x - 120 * s + i * 31 * s, y - 134 * s, 18 * s, 14 * s);
    tower(x - 130 * s, 56 * s, 190 * s, '#7fd1c7');
    tower(x + 130 * s, 56 * s, 190 * s, '#7fd1c7');
    tower(x, 84 * s, 240 * s, '#b39ddb');
    // big glowing heart window
    ctx.fillStyle = 'rgba(255,90,138,' + (0.75 + 0.25 * Math.sin(time * 3)) + ')';
    heart(x, y - 182 * s, 14 * s);
    // door
    ctx.fillStyle = '#9b6a45';
    ctx.beginPath(); ctx.moveTo(x - 24 * s, y); ctx.lineTo(x - 24 * s, y - 44 * s); ctx.arc(x, y - 44 * s, 24 * s, Math.PI, 0); ctx.lineTo(x + 24 * s, y); ctx.fill();
    ctx.fillStyle = '#ffd54f'; ctx.beginPath(); ctx.arc(x + 12 * s, y - 26 * s, 2.5 * s, 0, Math.PI * 2); ctx.fill();
    // sign
    ctx.fillStyle = '#fffaf0';
    panel(x - 66 * s, y - 104 * s, 132 * s, 26 * s, 8 * s); ctx.fill();
    ctx.fillStyle = '#c2185b'; ctx.font = `bold ${15 * s}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('Castle of Life', x, y - 91 * s);
    // vines with flowers climbing the walls
    ctx.strokeStyle = '#4caf50'; ctx.lineWidth = 3 * s;
    for (const vx of [-150, -100, 60, 105, 150]) {
      ctx.beginPath(); ctx.moveTo(x + vx * s, y);
      for (let k = 1; k <= 6; k++) ctx.lineTo(x + (vx + (k % 2 ? 6 : -6)) * s, y - k * 22 * s);
      ctx.stroke();
      for (let k = 1; k <= 5; k += 2) drawFlower(x + (vx + 6) * s, y - k * 22 * s + 10 * s, 0.6 * s, FLOWER_COLORS[(k + vx) & 3], k);
    }
    // sparkles of life
    for (let i = 0; i < 14; i++) {
      const a = time * 0.6 + i * 0.45, rr = (120 + (i % 4) * 30) * s;
      const px = x + Math.cos(a) * rr, py = y - 130 * s + Math.sin(a * 1.3) * rr * 0.5;
      ctx.fillStyle = i % 2 ? '#fff59d' : '#ffffff';
      ctx.globalAlpha = 0.5 + 0.5 * Math.sin(time * 5 + i);
      ctx.beginPath(); ctx.arc(px, py, 2.5 * s, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawGround() {
    const step = 8;
    const left = camX - (W * 0.35) / S - 20, right = camX + (W * 0.65) / S + 20;

    // back hillside behind the trail (in the desert it turns green near the castle)
    ctx.fillStyle = lifeGradient(L.hill, L.lifeHill, left, right);
    ctx.beginPath();
    ctx.moveTo(sx(left), H);
    for (let x = left; x <= right; x += step) ctx.lineTo(sx(x), sy(hill(x) + 70));
    ctx.lineTo(sx(right), H);
    ctx.fill();

    if (L.desert) drawCastle();

    // trees (or cactuses) on the hillside
    for (const t of trees) {
      if (t.x < left - 60 || t.x > right + 60) continue;
      const x = sx(t.x), y = sy(hill(t.x) + t.back);
      if (t.cactus) drawCactus(x, y, t.size * S, t.tint);
      else if (t.aspen) drawAspen(x, y, t.size * S, t.tint);
      else drawPine(x, y, t.size * S, t.tint);
    }

    // berry bushes and flowers
    for (const b of flora.bushes) {
      if (b.x < left - 60 || b.x > right + 60) continue;
      drawBerryBush(sx(b.x), sy(hill(b.x) + b.back), b.s * S, b.c);
    }
    for (const f of flora.back) {
      if (f.x < left - 20 || f.x > right + 20) continue;
      drawFlower(sx(f.x), sy(hill(f.x) + f.back), f.s * S, f.c, f.ph);
    }

    drawProps(left, right);

    // trail (dirt)
    ctx.fillStyle = L.trail;
    ctx.beginPath();
    ctx.moveTo(sx(left), H);
    for (let x = left; x <= right; x += step) ctx.lineTo(sx(x), sy(hill(x)));
    ctx.lineTo(sx(right), H);
    ctx.fill();

    // grass edge
    ctx.strokeStyle = lifeGradient(L.edge, L.lifeEdge, left, right);
    ctx.lineWidth = 6 * S;
    ctx.beginPath();
    for (let x = left; x <= right; x += step) {
      if (x === left) ctx.moveTo(sx(x), sy(hill(x)) + 2 * S);
      else ctx.lineTo(sx(x), sy(hill(x)) + 2 * S);
    }
    ctx.stroke();

    // little flowers right along the trail
    for (const f of flora.edge) {
      if (f.x < left - 20 || f.x > right + 20) continue;
      drawFlower(sx(f.x), sy(hill(f.x)) + 1 * S, f.s * S, f.c, f.ph);
    }

    // front rocky layer
    ctx.fillStyle = L.front;
    ctx.beginPath();
    ctx.moveTo(sx(left), H);
    for (let x = left; x <= right; x += step) ctx.lineTo(sx(x), sy(hill(x) - 40 - 6 * Math.sin(x / 40)));
    ctx.lineTo(sx(right), H);
    ctx.fill();
  }

  function drawRock(r) {
    const x = sx(r.x), y = sy(hill(r.x));
    ctx.fillStyle = '#8b8f96';
    ctx.beginPath();
    ctx.moveTo(x - 26 * S, y + 2 * S);
    ctx.lineTo(x - 20 * S, y - 18 * S);
    ctx.lineTo(x - 4 * S, y - 28 * S);
    ctx.lineTo(x + 16 * S, y - 22 * S);
    ctx.lineTo(x + 26 * S, y + 2 * S);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#b4b8bf';
    ctx.beginPath();
    ctx.moveTo(x - 16 * S, y - 16 * S);
    ctx.lineTo(x - 4 * S, y - 24 * S);
    ctx.lineTo(x + 6 * S, y - 20 * S);
    ctx.lineTo(x - 8 * S, y - 12 * S);
    ctx.closePath();
    ctx.fill();
  }

  function drawChest(c) {
    const x = sx(c.x), y = sy(hill(c.x));
    const big = c.big ? 1.6 : 1;
    const w = 44 * S * big, h = 30 * S * big;
    // the big top chest and the golden chest always shine
    if ((c.big || c.golden) && !c.open) {
      ctx.fillStyle = 'rgba(255,215,64,' + (0.3 + 0.2 * Math.sin(time * 4)) + ')';
      ctx.beginPath(); ctx.arc(x, y - h / 2, w, 0, Math.PI * 2); ctx.fill();
    }
    // glow if unopened and close
    if (!c.open && Math.abs(c.x - horse.x) < 70) {
      ctx.fillStyle = 'rgba(255,230,120,' + (0.35 + 0.2 * Math.sin(time * 6)) + ')';
      ctx.beginPath();
      ctx.ellipse(x, y - h / 2, w * 0.9, h * 1.1, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = c.golden ? '#f2c230' : (c.big ? '#e07b24' : T.chest[0]);
    ctx.fillRect(x - w / 2, y - h, w, h);
    ctx.fillStyle = c.golden ? '#fff3b0' : T.chest[1];
    ctx.fillRect(x - w / 2, y - h * 0.62, w, 4 * S);
    ctx.fillRect(x - 4 * S, y - h * 0.75, 8 * S, 10 * S);
    if (c.golden) { ctx.fillStyle = '#e53935'; heart(x, y - h * 0.32, 6 * S); }
    // lid
    ctx.save();
    ctx.translate(x - w / 2, y - h);
    if (c.open) ctx.rotate(-1.9);
    ctx.fillStyle = c.golden ? '#ffd54f' : T.chest[2];
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -10 * S);
    ctx.quadraticCurveTo(w / 2, -22 * S, w, -10 * S);
    ctx.lineTo(w, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    // what popped out
    if (c.open && c.pop > 0) {
      const py = y - h - (1 - c.pop) * 60 * S;
      ctx.globalAlpha = Math.min(1, c.pop * 2);
      if (c.golden) { ctx.fillStyle = '#e53935'; heart(x, py, 10 * S); }
      else if (c.carrots) drawCarrot(x, py, 1.2 * S);
      else if (c.gem) drawGem(x, py, 1.2 * S);
      else drawCoin(x, py, 1.2 * S);
      ctx.globalAlpha = 1;
    }
  }

  function drawCarrot(x, y, s) {
    ctx.fillStyle = '#ff8a1c';
    ctx.beginPath();
    ctx.moveTo(x - 7 * s, y - 10 * s);
    ctx.lineTo(x + 7 * s, y - 10 * s);
    ctx.lineTo(x, y + 14 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3fae3a';
    ctx.beginPath();
    ctx.moveTo(x, y - 10 * s);
    ctx.lineTo(x - 7 * s, y - 22 * s);
    ctx.lineTo(x - 1 * s, y - 13 * s);
    ctx.lineTo(x + 2 * s, y - 24 * s);
    ctx.lineTo(x + 3 * s, y - 12 * s);
    ctx.lineTo(x + 9 * s, y - 20 * s);
    ctx.closePath();
    ctx.fill();
  }
  // a buried treasure: a little dirt pile with a red X and a twinkle
  function drawTreasure(t) {
    const x = sx(t.x), y = sy(hill(t.x) + t.z);
    if (x < -60 || x > W + 60) return;
    const s = S;
    if (!t.found) {
      ctx.fillStyle = '#8a5a2b';
      ctx.beginPath(); ctx.ellipse(x, y, 24 * s, 8 * s, 0, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = '#d6302a'; ctx.lineWidth = 4 * s; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - 9 * s, y - 13 * s); ctx.lineTo(x + 9 * s, y - 1 * s);
      ctx.moveTo(x + 9 * s, y - 13 * s); ctx.lineTo(x - 9 * s, y - 1 * s); ctx.stroke();
      const tw = Math.max(0, Math.sin(time * 3 + t.x));
      if (tw > 0.6) {
        const k = (tw - 0.6) * 2.5;
        ctx.fillStyle = '#fff6a8';
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = i * Math.PI / 4, r = (i % 2 ? 3 : 9) * k * s;
          ctx.lineTo(x + 14 * s + Math.cos(a) * r, y - 20 * s + Math.sin(a) * r);
        }
        ctx.closePath(); ctx.fill();
      }
    } else if (t.pop > 0) {
      // the treasure jumps out of the ground
      const up = (1 - t.pop) * 60 * s;
      ctx.globalAlpha = Math.min(1, t.pop * 2);
      if (t.kind === 'gold') drawCoin(x, y - 20 * s - up, 1.4 * s);
      else if (t.kind === 'gem') drawGem(x, y - 20 * s - up, 1.4 * s);
      else drawCrown(x, y - 24 * s - up, 1.3 * s);
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = 'rgba(110,70,30,0.6)';
      ctx.beginPath(); ctx.ellipse(x, y, 18 * s, 5 * s, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  function drawCrown(x, y, s) {
    ctx.fillStyle = '#ffc928';
    ctx.beginPath();
    ctx.moveTo(x - 16 * s, y + 10 * s); ctx.lineTo(x - 16 * s, y - 8 * s); ctx.lineTo(x - 8 * s, y);
    ctx.lineTo(x, y - 12 * s); ctx.lineTo(x + 8 * s, y); ctx.lineTo(x + 16 * s, y - 8 * s); ctx.lineTo(x + 16 * s, y + 10 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e53935'; ctx.beginPath(); ctx.arc(x, y + 3 * s, 3 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#4fc3f7'; ctx.beginPath(); ctx.arc(x - 9 * s, y + 4 * s, 2.4 * s, 0, Math.PI * 2); ctx.arc(x + 9 * s, y + 4 * s, 2.4 * s, 0, Math.PI * 2); ctx.fill();
  }
  function drawCoin(x, y, s) {
    ctx.fillStyle = '#ffd23c';
    ctx.beginPath(); ctx.arc(x, y, 11 * s, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#c99a10'; ctx.lineWidth = 2.5 * s; ctx.stroke();
  }
  function drawGem(x, y, s) {
    ctx.fillStyle = '#56d8f0';
    ctx.beginPath();
    ctx.moveTo(x - 12 * s, y - 4 * s);
    ctx.lineTo(x - 6 * s, y - 12 * s);
    ctx.lineTo(x + 6 * s, y - 12 * s);
    ctx.lineTo(x + 12 * s, y - 4 * s);
    ctx.lineTo(x, y + 12 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath();
    ctx.moveTo(x - 5 * s, y - 10 * s); ctx.lineTo(x, y - 10 * s); ctx.lineTo(x - 4 * s, y - 3 * s); ctx.closePath(); ctx.fill();
  }

  // A round button in its real arcade color, with its key in small letters.
  // On iPad it shows the screen button instead.
  function drawButton(cx, cy, r, action, showKey) {
    const code = Input.binding(action);
    const fill = Input.colorOf(code) || '#8a8a8a';
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.arc(cx, cy + r * 0.15, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = fill;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.beginPath(); ctx.ellipse(cx - r * 0.25, cy - r * 0.35, r * 0.45, r * 0.25, -0.4, 0, Math.PI * 2); ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const light = fill === '#f4f4f4' || fill === '#f2c230';
    if (isTouch() && (action === 'jump' || action === 'feed' || action === 'gallop')) {
      if (action === 'feed' && STAGES[stageIdx].free) { ctx.fillStyle = '#fff'; ctx.font = `bold ${r * 0.62}px sans-serif`; ctx.fillText('dig', cx, cy + 1); }
      else if (action === 'feed') drawCarrot(cx, cy + r * 0.1, r / 26);
      else if (action === 'gallop') { ctx.fillStyle = '#fff'; ctx.font = `bold ${r * 1.1}px sans-serif`; ctx.fillText('\u00BB', cx, cy); }
      else { ctx.fillStyle = '#fff'; ctx.font = `bold ${r * 1.0}px sans-serif`; ctx.fillText('\u2B06', cx, cy + 1); }
    } else if (showKey !== false) {
      const k = Input.keyName(code);
      ctx.fillStyle = light ? '#3a2410' : '#fff';
      ctx.font = `bold ${Math.max(10, r * (k.length > 2 ? 0.5 : 0.8))}px sans-serif`;
      ctx.fillText(k, cx, cy + 1);
    }
  }

  // A little sign that shows which button to press
  function keyHint(x, y, action, text) {
    ctx.font = `bold ${15 * S}px sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    if (!action) {
      const w = ctx.measureText(text).width + 20 * S, h = 30 * S;
      ctx.fillStyle = 'rgba(255,240,235,0.95)';
      panel(x - w / 2, y - h, w, h, 9 * S); ctx.fill();
      ctx.strokeStyle = '#c0392b'; ctx.lineWidth = 2 * S; ctx.stroke();
      ctx.fillStyle = '#8a1f12'; ctx.textAlign = 'center';
      ctx.fillText(text, x, y - h / 2);
      return;
    }
    const r = 12 * S;
    const tw = ctx.measureText(text).width;
    const w = r * 2 + tw + 24 * S, h = 32 * S;
    const bx = x - w / 2, by = y - h;
    ctx.fillStyle = 'rgba(255,253,245,0.95)';
    panel(bx, by, w, h, 10 * S); ctx.fill();
    ctx.strokeStyle = 'rgba(90,60,30,0.6)'; ctx.lineWidth = 2 * S; ctx.stroke();
    ctx.fillStyle = 'rgba(255,253,245,0.95)';
    ctx.beginPath(); ctx.moveTo(x - 6 * S, by + h - 1); ctx.lineTo(x + 6 * S, by + h - 1); ctx.lineTo(x, by + h + 7 * S); ctx.fill();
    drawButton(bx + 8 * S + r, by + h / 2, r, action);
    ctx.font = `bold ${15 * S}px sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#3a2410';
    ctx.fillText(text, bx + 16 * S + r * 2, by + h / 2);
  }

  function drawStick(cx, cy, r, lit) {
    ctx.fillStyle = '#2a2a2a';
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    // the ball leans the way the stick is pushed
    let dx = 0, dy = 0;
    if (lit) {
      if (Input.codeHeld('ArrowLeft')) dx -= 1;
      if (Input.codeHeld('ArrowRight')) dx += 1;
      if (Input.codeHeld('ArrowUp')) dy -= 1;
      if (Input.codeHeld('ArrowDown')) dy += 1;
    }
    ctx.fillStyle = '#e2382f';
    ctx.beginPath(); ctx.arc(cx + dx * r * 0.22, cy + dy * r * 0.22, r * 0.42, 0, Math.PI * 2); ctx.fill();
    const a = r * 0.78, t = r * 0.22;
    const tri = (code, x1, y1, x2, y2, x3, y3) => {
      ctx.fillStyle = lit && Input.codeHeld(code) ? '#ffe14d' : '#fff';
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.fill();
    };
    tri('ArrowLeft', cx - a - t, cy, cx - a + t, cy - t, cx - a + t, cy + t);
    tri('ArrowRight', cx + a + t, cy, cx + a - t, cy - t, cx + a - t, cy + t);
    tri('ArrowUp', cx, cy - a - t, cx - t, cy - a + t, cx + t, cy - a + t);
    tri('ArrowDown', cx, cy + a + t, cx - t, cy + a - t, cx + t, cy + a - t);
  }

  function drawTouchArrows(cx, cy) {
    for (const d of [-1, 1]) {
      const x = cx + d * 22 * S;
      ctx.fillStyle = '#6b4a2a';
      ctx.beginPath(); ctx.arc(x, cy, 19 * S, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.moveTo(x + d * 8 * S, cy); ctx.lineTo(x - d * 5 * S, cy - 8 * S); ctx.lineTo(x - d * 5 * S, cy + 8 * S); ctx.fill();
    }
  }

  function card(bw, bh) {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(0, 0, W, H);
    bw = Math.min(W - 24, bw); bh = Math.min(H - 24, bh);
    const bx = W / 2 - bw / 2, by = H / 2 - bh / 2;
    countryFrame(bx, by, bw, bh);
    return { bx, by, bw, bh };
  }

  // ---------- Sage's country look for every menu ----------
  // a wooden frame with a rope inside, and cowboy hats, boots and horses around it
  function countryFrame(bx, by, bw, bh) {
    const k = Math.min(S, Math.max(0.55 * S, Math.min(bw, bh) / 520));
    const t = 16 * k; // how thick the wood is
    // wood frame
    ctx.fillStyle = '#7a4a22';
    panel(bx - t, by - t, bw + t * 2, bh + t * 2, 30 * k); ctx.fill();
    ctx.save();
    panel(bx - t, by - t, bw + t * 2, bh + t * 2, 30 * k); ctx.clip();
    ctx.strokeStyle = 'rgba(60,30,10,0.35)'; ctx.lineWidth = 2 * k;
    for (let i = 1; i < 4; i++) {
      // wood grain lines
      const yy = by - t + i * (t / 4) * 0.9;
      ctx.beginPath(); ctx.moveTo(bx - t, yy); ctx.lineTo(bx + bw + t, yy + 2 * k); ctx.stroke();
      const yb = by + bh + i * (t / 4) * 0.9;
      ctx.beginPath(); ctx.moveTo(bx - t, yb); ctx.lineTo(bx + bw + t, yb - 2 * k); ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = '#4e2c10'; ctx.lineWidth = 3 * k;
    panel(bx - t, by - t, bw + t * 2, bh + t * 2, 30 * k); ctx.stroke();
    // nails in the corners
    ctx.fillStyle = '#d9c7a0';
    for (const [nx, ny] of [[bx - t / 2, by - t / 2], [bx + bw + t / 2, by - t / 2], [bx - t / 2, by + bh + t / 2], [bx + bw + t / 2, by + bh + t / 2]]) {
      ctx.beginPath(); ctx.arc(nx, ny, 3 * k, 0, Math.PI * 2); ctx.fill();
    }
    // paper inside
    const g = ctx.createLinearGradient(0, by, 0, by + bh);
    g.addColorStop(0, '#fff8e8'); g.addColorStop(1, '#f6e6c4');
    ctx.fillStyle = g;
    panel(bx, by, bw, bh, 20 * k); ctx.fill();
    // rope border
    ctx.save();
    ctx.setLineDash([9 * k, 5 * k]);
    ctx.strokeStyle = '#c79a5b'; ctx.lineWidth = 5 * k;
    panel(bx + 9 * k, by + 9 * k, bw - 18 * k, bh - 18 * k, 14 * k); ctx.stroke();
    ctx.lineDashOffset = 7 * k; ctx.strokeStyle = '#9b6d36'; ctx.lineWidth = 2 * k;
    panel(bx + 9 * k, by + 9 * k, bw - 18 * k, bh - 18 * k, 14 * k); ctx.stroke();
    ctx.restore();
    // a horseshoe on top
    drawHorseshoe(W / 2, by - t - 2 * k, 1.1 * k);
    // cowboy hats on the top corners
    drawCowboyHat(bx - 6 * k, by - 6 * k, 1.25 * k, '#b07a3c', -0.35);
    drawCowboyHat(bx + bw + 6 * k, by - 6 * k, 1.25 * k, '#7a3a1e', 0.35);
    // cowboy boots on the bottom corners
    drawBoot(bx - 10 * k, by + bh + 14 * k, 1.4 * k, 1, '#8b4a24');
    drawBoot(bx + bw + 10 * k, by + bh + 14 * k, 1.4 * k, -1, '#a0522d');
    // horses peeking in from the sides
    const hy = by + bh * 0.55;
    if (bx > 70 * k) drawHorseHead(bx - t + 4 * k, hy, 1.15 * k, -1, '#8b5a2e', '#241509');
    if (W - (bx + bw) > 70 * k) drawHorseHead(bx + bw + t - 4 * k, hy, 1.15 * k, 1, '#d6d0c6', '#7e776d');
  }
  function drawHorseshoe(x, y, k) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = '#9aa0a6'; ctx.lineWidth = 9 * k; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, 18 * k, Math.PI * 0.85, Math.PI * 2.15, false); ctx.stroke();
    ctx.strokeStyle = '#d7dbde'; ctx.lineWidth = 3 * k;
    ctx.beginPath(); ctx.arc(0, -1 * k, 18 * k, Math.PI * 1.1, Math.PI * 1.9, false); ctx.stroke();
    ctx.fillStyle = '#5a5f63';
    for (const a of [1.0, 1.3, 1.7, 2.0]) { ctx.beginPath(); ctx.arc(Math.cos(a * Math.PI) * 18 * k, Math.sin(a * Math.PI) * 18 * k, 1.6 * k, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  function drawCowboyHat(x, y, k, color, tilt) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(tilt || 0);
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath(); ctx.ellipse(2 * k, 6 * k, 46 * k, 11 * k, 0, 0, Math.PI * 2); ctx.fill();
    // brim, curled up at the sides
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-48 * k, -10 * k);
    ctx.quadraticCurveTo(-40 * k, 8 * k, 0, 8 * k);
    ctx.quadraticCurveTo(40 * k, 8 * k, 48 * k, -10 * k);
    ctx.quadraticCurveTo(30 * k, 0, 0, 0);
    ctx.quadraticCurveTo(-30 * k, 0, -48 * k, -10 * k);
    ctx.fill();
    // crown with a dent on top
    ctx.beginPath();
    ctx.moveTo(-24 * k, 0);
    ctx.lineTo(-20 * k, -30 * k);
    ctx.quadraticCurveTo(-10 * k, -38 * k, 0, -30 * k);
    ctx.quadraticCurveTo(10 * k, -38 * k, 20 * k, -30 * k);
    ctx.lineTo(24 * k, 0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath(); ctx.moveTo(-18 * k, -2 * k); ctx.lineTo(-15 * k, -28 * k); ctx.lineTo(-9 * k, -30 * k); ctx.lineTo(-11 * k, -2 * k); ctx.fill();
    // hat band with a star
    ctx.fillStyle = '#3a2410';
    ctx.fillRect(-23 * k, -10 * k, 46 * k, 6 * k);
    star(0, -7 * k, 5 * k, '#f2c230');
    ctx.restore();
  }
  function star(x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r;
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath(); ctx.fill();
  }
  function drawBoot(x, y, k, dir, color) {
    ctx.save();
    ctx.translate(x, y); ctx.scale(dir, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath(); ctx.ellipse(10 * k, 2 * k, 34 * k, 6 * k, 0, 0, Math.PI * 2); ctx.fill();
    // heel
    ctx.fillStyle = '#3a2410';
    ctx.fillRect(-16 * k, -8 * k, 12 * k, 9 * k);
    // boot shape: tall shaft and a pointy toe
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-18 * k, -62 * k);
    ctx.quadraticCurveTo(-8 * k, -68 * k, 4 * k, -62 * k);
    ctx.lineTo(4 * k, -24 * k);
    ctx.quadraticCurveTo(14 * k, -20 * k, 30 * k, -12 * k);
    ctx.quadraticCurveTo(44 * k, -6 * k, 42 * k, -4 * k);
    ctx.lineTo(-4 * k, -6 * k);
    ctx.lineTo(-16 * k, -8 * k);
    ctx.closePath(); ctx.fill();
    // sole
    ctx.fillStyle = '#3a2410';
    ctx.beginPath(); ctx.moveTo(-4 * k, -7 * k); ctx.lineTo(42 * k, -4 * k); ctx.lineTo(40 * k, -1 * k); ctx.lineTo(-4 * k, -3 * k); ctx.fill();
    // fancy stitching
    ctx.strokeStyle = '#f2d38a'; ctx.lineWidth = 2 * k;
    ctx.beginPath();
    ctx.moveTo(-12 * k, -54 * k); ctx.quadraticCurveTo(-6 * k, -44 * k, -12 * k, -34 * k);
    ctx.moveTo(-2 * k, -54 * k); ctx.quadraticCurveTo(-8 * k, -44 * k, -2 * k, -34 * k);
    ctx.stroke();
    star(-7 * k, -44 * k, 4 * k, '#f2d38a');
    // pull strap
    ctx.strokeStyle = '#3a2410'; ctx.lineWidth = 2.5 * k;
    ctx.beginPath(); ctx.arc(-7 * k, -64 * k, 4 * k, Math.PI, 0); ctx.stroke();
    // spur
    ctx.strokeStyle = '#b8bec4'; ctx.lineWidth = 2.5 * k;
    ctx.beginPath(); ctx.moveTo(-16 * k, -12 * k); ctx.lineTo(-26 * k, -14 * k); ctx.stroke();
    star(-29 * k, -14 * k, 5 * k, '#d7dbde');
    ctx.restore();
  }
  function drawHorseHead(x, y, k, dir, coat, mane) {
    ctx.save();
    ctx.translate(x, y); ctx.scale(dir, 1);
    // neck coming in from the side of the screen
    ctx.fillStyle = coat;
    ctx.beginPath();
    ctx.moveTo(0, 40 * k);
    ctx.quadraticCurveTo(14 * k, 6 * k, 18 * k, -24 * k);
    ctx.quadraticCurveTo(26 * k, -44 * k, 40 * k, -40 * k);
    ctx.lineTo(48 * k, -36 * k);
    ctx.lineTo(28 * k, 40 * k);
    ctx.closePath(); ctx.fill();
    // head looking toward the menu (pointing left in this drawing, scaled for each side)
    ctx.save();
    ctx.translate(30 * k, -30 * k); ctx.rotate(-0.55);
    ctx.beginPath();
    ctx.ellipse(-16 * k, 2 * k, 30 * k, 14 * k, 0, 0, Math.PI * 2);
    ctx.fill();
    // muzzle
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(-38 * k, 4 * k, 10 * k, 10 * k, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1d1d1d';
    ctx.beginPath(); ctx.ellipse(-41 * k, 2 * k, 2.4 * k, 1.6 * k, 0, 0, Math.PI * 2); ctx.fill();
    // white blaze
    ctx.fillStyle = '#f4eee2';
    ctx.beginPath(); ctx.ellipse(-20 * k, -9 * k, 13 * k, 3 * k, 0.1, 0, Math.PI * 2); ctx.fill();
    // eye with a sparkle
    ctx.fillStyle = '#111';
    ctx.beginPath(); ctx.arc(-6 * k, -4 * k, 3.2 * k, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(-7 * k, -5 * k, 1.1 * k, 0, Math.PI * 2); ctx.fill();
    // ear
    ctx.fillStyle = coat;
    ctx.beginPath(); ctx.moveTo(4 * k, -10 * k); ctx.lineTo(6 * k, -28 * k); ctx.lineTo(12 * k, -8 * k); ctx.fill();
    ctx.restore();
    // mane down the neck
    ctx.fillStyle = mane;
    ctx.beginPath();
    ctx.moveTo(36 * k, -44 * k);
    ctx.quadraticCurveTo(50 * k, -40 * k, 52 * k, -30 * k);
    for (let i = 0; i <= 6; i++) {
      // wavy hair down the back of the neck
      const t = i / 6;
      ctx.quadraticCurveTo(58 * k - t * 22 * k, -22 * k + t * 62 * k - 4 * k, 48 * k - t * 20 * k, -20 * k + t * 62 * k);
    }
    ctx.lineTo(26 * k, 40 * k);
    ctx.quadraticCurveTo(40 * k, 0, 44 * k, -34 * k);
    ctx.closePath(); ctx.fill();
    // forelock between the ears
    ctx.beginPath(); ctx.ellipse(30 * k, -46 * k, 9 * k, 5 * k, -0.6, 0, Math.PI * 2); ctx.fill();
    // a red bandana
    ctx.fillStyle = '#d6302a';
    ctx.beginPath(); ctx.moveTo(6 * k, 18 * k); ctx.lineTo(32 * k, 22 * k); ctx.lineTo(16 * k, 36 * k); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff';
    for (const [dx, dy] of [[14, 22], [22, 24], [17, 29]]) { ctx.beginPath(); ctx.arc(dx * k, dy * k, 1.3 * k, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  function cardTitle(text, y, size) {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#8a3a1a';
    ctx.font = `bold ${(size || 36) * S}px sans-serif`;
    ctx.fillText(text, W / 2, y);
  }
  function smallText(text, y, color, size) {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = color || '#8a6a48';
    ctx.font = `${(size || 16) * S}px sans-serif`;
    ctx.fillText(text, W / 2, y, W - 60);
  }
  function drawMenuItems(items, sel, top, width) {
    menuRects = [];
    items.forEach((item, i) => {
      const iw = width, ih = 48 * S;
      const ix = W / 2 - iw / 2, iy = top + i * 58 * S;
      menuRects.push({ x: ix, y: iy, w: iw, h: ih });
      const on = i === sel;
      ctx.fillStyle = on ? '#f2b630' : 'rgba(138,90,43,0.12)';
      panel(ix, iy, iw, ih, 14 * S); ctx.fill();
      ctx.fillStyle = '#3a2410';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `bold ${22 * S}px sans-serif`;
      ctx.fillText(item, W / 2, iy + ih / 2, iw - 70 * S);
      if (on && !isTouch()) drawButton(ix + 28 * S, iy + ih / 2, 14 * S, 'jump');
    });
  }

  function drawTitle() {
    const c = card(640 * S, 530 * S);
    drawWordmark(W / 2, c.by + 66 * S, 0.9 * Math.min(S, c.bw / 500), time);
    smallText(T.greeting ? T.greeting + ' Ride up the Colorado mountains!' : 'Ride up the Colorado mountains!', c.by + 166 * S, T.greeting ? T.chest[0] : '#3a2410', 20);
    smallText('Find carrots in chests. Your horse gets tired, so feed it!', c.by + 192 * S, '#3a2410', 16);
    drawMenuItems(TITLE_ITEMS, titleSel, c.by + 218 * S, Math.min(c.bw - 80 * S, 360 * S));
    smallText(isTouch() ? 'Tap Play to start' : `Stick up and down to pick. ${jumpWord(true)} to choose.`, c.by + c.bh - 34 * S);
  }

  function drawHowto() {
    const touch = isTouch();
    const c = card(620 * S, 560 * S);
    cardTitle('How to play', c.by + 42 * S);
    const rowX = c.bx + 70 * S, textX = c.bx + 140 * S;
    const free = STAGES[stageIdx].free && howtoFrom === 'pause';
    const rows = [
      { draw: (y) => touch ? drawTouchArrows(rowX, y) : drawStick(rowX, y, 26 * S, false), key: free ? (touch ? 'arrow buttons. Up and down go off the trail' : 'stick or arrows. Up and down go off the trail') : (touch ? 'left and right buttons' : 'stick or arrow keys'), words: free ? 'Ride and explore!' : 'Ride!' },
      { draw: (y) => drawButton(rowX, y, 24 * S, 'jump', false), key: touch ? 'up button' : Input.keyName(Input.binding('jump')), words: ACTION_WORDS.jump },
      { draw: (y) => drawButton(rowX, y, 24 * S, 'feed', false), key: touch ? (free ? 'dig button' : 'carrot button') : Input.keyName(Input.binding('feed')), words: free ? 'Dig up treasure!' : ACTION_WORDS.feed },
      { draw: (y) => drawButton(rowX, y, 24 * S, 'gallop', false), key: (touch ? 'hold the fast button' : 'hold ' + Input.keyName(Input.binding('gallop'))) + (free ? '' : ' (uses a little more stamina)'), words: 'Go fast!' },
    ];
    if (!touch) rows.push({ draw: (y) => drawButton(rowX, y, 20 * S, 'start', false), key: 'Enter (white Player button)', words: 'Pause' });
    rows.forEach((r, i) => {
      const y = c.by + 105 * S + i * 70 * S;
      r.draw(y);
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#3a2410';
      ctx.font = `bold ${26 * S}px sans-serif`;
      ctx.fillText(r.words, textX, y - 6 * S, c.bx + c.bw - textX - 20 * S);
      ctx.fillStyle = '#8a6a48';
      ctx.font = `${15 * S}px sans-serif`;
      ctx.fillText(r.key, textX, y + 19 * S);
    });
    smallText(free ? 'Free play: no stamina. Look for a red X and dig!' : 'Run out of stamina: lose a heart. Bump a rock: lose a quarter!', c.by + c.bh - 76 * S, '#3a2410', 18);
    const go = howtoFrom === 'pause' ? 'go back' : 'start';
    smallText(touch ? `Tap to ${go}` : `Press ${jumpWord()} to ${go}`, c.by + c.bh - 36 * S, '#2f7a2a', 24);
    ctx.font = `bold ${24 * S}px sans-serif`;
  }

  function drawDifficulty() {
    const c = card(520 * S, 450 * S);
    if (pickFor !== 'race') cardTitle('How hard?', c.by + 42 * S);
    if (pickFor === 'race') {
      cardTitle('How fast are the other horses?', c.by + 42 * S, 26);
      drawMenuItems(RACE_LEVELS.map(l => l.name), diffSel, c.by + 80 * S, c.bw - 80 * S);
      smallText(RACE_LEVELS[diffSel].tip, c.by + c.bh - 60 * S, '#3a2410', 18);
      smallText(isTouch() ? 'Tap how fast they go' : `Stick up and down to pick. ${jumpWord(true)} to choose.`, c.by + c.bh - 28 * S);
      return;
    }
    drawMenuItems(LEVELS.map(l => l.name), diffSel, c.by + 80 * S, c.bw - 80 * S);
    smallText(LEVELS[diffSel].tip, c.by + c.bh - 60 * S, '#3a2410', 18);
    smallText(isTouch() ? 'Tap how hard you want it' : `Stick up and down to pick. ${jumpWord(true)} to choose.`, c.by + c.bh - 28 * S);
  }

  function drawPauseMenu() {
    const c = card(460 * S, 380 * S);
    cardTitle('Paused', c.by + 42 * S);
    drawMenuItems(PAUSE_ITEMS, pauseSel, c.by + 80 * S, c.bw - 80 * S);
    smallText(isTouch() ? 'Tap what you want' : `Stick up and down to pick. ${jumpWord(true)} to choose.`, c.by + c.bh - 28 * S);
  }

  // ---------- Controls screen: test the stick, change a button ----------
  const ACTION_LABEL = {
    jump: 'Jump / Open', feed: 'Feed carrot', start: 'Start / Pause', back: 'Back / Pause',
    gallop: 'Go fast', left: 'Ride left', right: 'Ride right', up: 'Jump', down: 'Feed',
  };
  function drawArcadeButton(x, y, r, code, fill, name) {
    const action = Input.actionFor(code);
    const on = Input.codeHeld(code);
    ctx.globalAlpha = action ? 1 : 0.3;
    if (on) {
      ctx.fillStyle = 'rgba(255,240,120,0.9)';
      ctx.beginPath(); ctx.arc(x, y, r * 1.35, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = fill;
    ctx.beginPath(); ctx.arc(x, y + (on ? 2 * S : 0), r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2 * S; ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = fill === '#f4f4f4' || fill === COLORS_Y ? '#333' : '#fff';
    ctx.font = `bold ${11 * S}px sans-serif`;
    ctx.fillText(name || Input.keyName(code), x, y + (on ? 2 * S : 0));
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${13 * S}px sans-serif`;
    ctx.fillText(action ? ACTION_LABEL[action] : 'not used', x, y + r + 13 * S, r * 3.6);
    ctx.fillStyle = '#c9c9d2';
    ctx.font = `${12 * S}px sans-serif`;
    ctx.fillText('pressed ' + Input.count(code), x, y + r + 28 * S);
    ctx.globalAlpha = 1;
  }
  const COLORS_Y = '#f2c230';

  function drawControls() {
    const c = card(900 * S, 640 * S);
    cardTitle('Controls', c.by + 34 * S, 30);
    // the whole stick, sized so everything fits on the card
    const need = controlsMode === 'change' ? 300 * S : 140 * S;
    const k = Math.max(0.3, Math.min(S, (c.bw - 40) / 860, (c.bh - 60 * S - need - 20 * S) / 350));
    const px = c.bx + c.bw / 2 - 410 * k, py = c.by + 60 * S;
    ctx.fillStyle = '#26262b';
    panel(px, py, 820 * k, 350 * k, 20 * k); ctx.fill();
    // joystick with arrow labels
    const jx = px + 140 * k, jy = py + 180 * k;
    drawStick(jx, jy, 60 * k, true);
    ctx.fillStyle = '#fff';
    ctx.font = `bold ${12 * k}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('\u2191 Jump  ' + Input.count('ArrowUp'), jx, jy - 84 * k);
    ctx.fillText('\u2193 Feed  ' + Input.count('ArrowDown'), jx, jy + 84 * k);
    ctx.textAlign = 'right';
    ctx.fillText('\u2190 Ride ' + Input.count('ArrowLeft'), jx - 70 * k, jy);
    ctx.textAlign = 'left';
    ctx.fillText(Input.count('ArrowRight') + ' Ride \u2192', jx + 70 * k, jy);
    // buttons: white buttons, then top row, then bottom row
    const bx0 = px + 330 * k, gap = 120 * k, r = 26 * k;
    ctx.fillStyle = '#fff';
    const keep = S; S = k; // draw labels at the stick's size
    Input.STICK.white.forEach((b, i) => drawArcadeButton(bx0 + 2 * gap + i * gap, py + 34 * k, 20 * k, b.code, '#f4f4f4', b.name));
    Input.STICK.top.forEach((b, i) => drawArcadeButton(bx0 + i * gap, py + 150 * k, r, b.code, Input.COLORS[b.color]));
    Input.STICK.bottom.forEach((b, i) => drawArcadeButton(bx0 + i * gap, py + 255 * k, r, b.code, Input.COLORS[b.color]));
    S = keep;

    const below = py + 350 * k + 18 * S;
    if (controlsMode === 'test') {
      smallText('Press any button. It lights up and counts.', below + 10 * S, '#3a2410', 20);
      smallText('Buttons do nothing in the game while you are here.', below + 38 * S);
      if (isTouch()) drawMenuItems(['Change a button', 'Go back'], -1, below + 62 * S, Math.min(c.bw - 80 * S, 360 * S));
      else {
        menuRects = [];
        const hb = Input.heldFor('back'), hj = Input.heldFor('jump');
        smallText(`Hold ${jumpWord()} to change a button` + (hj > 0.1 ? ' ' + '\u25CF'.repeat(Math.ceil(hj / 0.2)) : ''), below + 74 * S, '#2f7a2a', 20);
        smallText('Hold Escape (white Coin button) to go back' + (hb > 0.1 ? ' ' + '\u25CF'.repeat(Math.ceil(hb / 0.2)) : ''), below + 106 * S, '#8a3a1a', 20);
      }
    } else if (controlsMode === 'change') {
      drawMenuItems(CHANGE_ITEMS(), changeSel, below, Math.min(c.bw - 80 * S, 420 * S));
      menuRects.length = 5;
    } else {
      smallText(`Press any button to make it "${({ jump: 'Jump', feed: 'Feed a carrot', gallop: 'Go fast' })[captureAction]}"`, below + 30 * S, '#3a2410', 24);
      smallText('Press Escape to cancel', below + 66 * S);
    }
  }

  function drawHints() {
    if (state !== 'play') return;
    // chests close by
    const chest = nearest(level.chests, 260, c => !c.open);
    if (chest) {
      const near = Math.abs(chest.x - horse.x) < 70;
      keyHint(sx(chest.x), sy(hill(chest.x)) - 46 * S, 'jump', near ? (chest.golden ? 'open the golden chest!' : 'open the chest!') : 'open');
    }
    // rocks ahead
    const rock = level.rocks.find(r => (r.x - horse.x) * horse.dir > 30 && (r.x - horse.x) * horse.dir < 260);
    if (rock && (!chest || Math.abs(chest.x - rock.x) > 160)) {
      keyHint(sx(rock.x), sy(hill(rock.x)) - 36 * S, 'jump', 'jump');
    }
    // Free play: dig sign by treasure you are standing on
    if (STAGES[stageIdx].free) {
      const t = nearTreasure();
      if (t) keyHint(sx(t.x), sy(hill(t.x) + t.z) - 40 * S, 'feed', 'dig!');
      else {
        // treasure up in the grass, or down on the trail: show which way to ride
        const close = (level.treasures || []).find(u => !u.found && Math.abs(u.x - horse.x) < 45 && Math.abs(u.z - horse.z) >= 20);
        if (close) keyHint(sx(horse.x), sy(hill(horse.x) + horse.z) - (horse.jy + 150) * S, close.z > horse.z ? 'up' : 'down', close.z > horse.z ? 'up into the grass' : 'down to the trail');
      }
    }
    // tired horse
    if (energy < 0.35) {
      const y = sy(hill(horse.x)) - (horse.jy + 150) * S;
      if (carrots > 0) keyHint(sx(horse.x), y, 'feed', 'feed a carrot');
      else keyHint(sx(horse.x), y, null, 'No carrots! Find a chest.');
    }
  }

  function drawFlag() {
    if (L.free) return; // no top to reach in Free play
    const x = sx(TRAIL_END), y = sy(hill(TRAIL_END));
    ctx.fillStyle = '#555';
    ctx.fillRect(x - 3 * S, y - 150 * S, 6 * S, 150 * S);
    const wave = Math.sin(time * 4) * 6 * S;
    ctx.fillStyle = '#e8413c';
    ctx.beginPath();
    ctx.moveTo(x + 3 * S, y - 150 * S);
    ctx.quadraticCurveTo(x + 35 * S, y - 140 * S + wave, x + 70 * S, y - 135 * S);
    ctx.lineTo(x + 3 * S, y - 112 * S);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = `bold ${14 * S}px sans-serif`;
    ctx.fillText('TOP', x + 10 * S, y - 128 * S);
  }

  function drawHorse() {
    const gx = horse.x;
    const x = sx(gx);
    const ground = sy(hill(gx) + (horse.z || 0));
    const y = ground - horse.jy * S;
    const slope = (hill(gx + 10) - hill(gx - 10)) / 20;
    const ang = -Math.atan(slope) * horse.dir;
    const s = S;
    const moving = Math.abs(horse.vx) > 20 && horse.jy === 0;
    const ph = horse.legT;
    const bob = moving ? Math.abs(Math.sin(ph)) * 2.5 * s : 0;
    const tiredDroop = energy < 0.3 ? 6 : 0;

    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.ellipse(x, ground, 46 * s * Math.max(0.5, 1 - horse.jy / 300), 6 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(x, y - bob);
    ctx.rotate(ang);
    ctx.scale(horse.dir, 1);

    const hl = horseLook;
    const coat = hl ? hl.coat : '#8b5a2e', coatLight = hl ? hl.coatLight : '#a8733f', coatDark = hl ? hl.coatDark : '#5c3a1b', mane = hl ? hl.mane : '#241509';

    // a leg with a knee: upper part, lower part, hoof
    function leg(hx, hy, phase, front, far) {
      let a1, a2;
      if (horse.jy > 0) { a1 = front ? -0.7 : 0.6; a2 = front ? 1.3 : -0.5; }
      else if (moving) {
        const t = ph + phase;
        a1 = -Math.sin(t) * 0.45;   // the hoof swings forward while it is lifted, and pushes back while on the ground
        const lift = Math.max(0, Math.cos(t));
        a2 = front ? lift * 1.1 : -lift * 0.7;
      } else { a1 = 0; a2 = 0; }
      ctx.save();
      ctx.translate(hx * s, hy * s);
      ctx.rotate(a1);
      ctx.strokeStyle = far ? coatDark : coat;
      ctx.lineCap = 'round';
      ctx.lineWidth = (front ? 8 : 11) * s;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 20 * s); ctx.stroke();
      ctx.translate(0, 20 * s);
      ctx.rotate(a2);
      ctx.lineWidth = 5.5 * s;
      ctx.strokeStyle = far ? '#4a2e15' : coatDark;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 22 * s); ctx.stroke();
      // white sock on one leg
      if (!far && front) { ctx.strokeStyle = '#f1ebe0'; ctx.beginPath(); ctx.moveTo(0, 14 * s); ctx.lineTo(0, 22 * s); ctx.stroke(); }
      ctx.fillStyle = '#1d1d1d';
      ctx.beginPath();
      ctx.moveTo(-4 * s, 21 * s); ctx.lineTo(5 * s, 21 * s); ctx.lineTo(6 * s, 27 * s); ctx.lineTo(-4 * s, 27 * s);
      ctx.fill();
      ctx.restore();
    }

    // far legs (behind the body)
    leg(-30, -50, Math.PI, false, true);
    leg(24, -50, 0, true, true);

    // tail: a few flowing strands
    ctx.strokeStyle = mane;
    ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      ctx.lineWidth = (5 - i) * s;
      const sw = Math.sin(time * 6 + i) * (moving ? 4 : 1.5) * s;
      ctx.beginPath();
      ctx.moveTo(-42 * s, -66 * s);
      ctx.quadraticCurveTo((-58 - i * 2) * s, (-60 + i * 2) * s + sw, (-54 - i * 3) * s, (-26 + i * 3) * s + sw);
      ctx.stroke();
    }

    // body, neck and head in one smooth shape
    const neckDrop = tiredDroop * s;
    const grad = ctx.createLinearGradient(0, -80 * s, 0, -44 * s);
    grad.addColorStop(0, coatLight);
    grad.addColorStop(0.55, coat);
    grad.addColorStop(1, coatDark);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-44 * s, -60 * s);                                   // rump
    ctx.quadraticCurveTo(-40 * s, -76 * s, -18 * s, -74 * s);       // top of the rump
    ctx.quadraticCurveTo(0, -70 * s, 16 * s, -74 * s);              // back to withers
    ctx.quadraticCurveTo(28 * s, -82 * s + neckDrop, 36 * s, -100 * s + neckDrop); // neck crest
    ctx.lineTo(42 * s, -106 * s + neckDrop);                        // poll
    ctx.quadraticCurveTo(56 * s, -100 * s + neckDrop, 66 * s, -82 * s + neckDrop * 1.4); // face
    ctx.quadraticCurveTo(70 * s, -74 * s + neckDrop * 1.4, 62 * s, -74 * s + neckDrop * 1.4); // muzzle
    ctx.quadraticCurveTo(54 * s, -78 * s + neckDrop, 46 * s, -84 * s + neckDrop); // jaw
    ctx.quadraticCurveTo(38 * s, -78 * s, 34 * s, -62 * s);         // throat
    ctx.quadraticCurveTo(34 * s, -50 * s, 24 * s, -46 * s);         // chest
    ctx.quadraticCurveTo(-4 * s, -40 * s, -30 * s, -46 * s);        // belly
    ctx.quadraticCurveTo(-46 * s, -48 * s, -44 * s, -60 * s);       // back leg top
    ctx.closePath();
    ctx.fill();

    // muscle shading on the shoulder and hip
    ctx.fillStyle = 'rgba(255,220,170,0.18)';
    ctx.beginPath(); ctx.ellipse(-28 * s, -64 * s, 12 * s, 9 * s, -0.3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(20 * s, -62 * s, 9 * s, 11 * s, 0.4, 0, Math.PI * 2); ctx.fill();

    // ear
    ctx.fillStyle = coat;
    ctx.beginPath();
    ctx.moveTo(38 * s, -102 * s + neckDrop);
    ctx.lineTo(40 * s, -114 * s + neckDrop);
    ctx.lineTo(45 * s, -104 * s + neckDrop);
    ctx.fill();

    // white blaze down the face
    ctx.fillStyle = '#f4eee2';
    ctx.beginPath();
    ctx.moveTo(46 * s, -102 * s + neckDrop);
    ctx.quadraticCurveTo(58 * s, -94 * s + neckDrop, 64 * s, -80 * s + neckDrop * 1.4);
    ctx.lineTo(61 * s, -79 * s + neckDrop * 1.4);
    ctx.quadraticCurveTo(54 * s, -92 * s + neckDrop, 45 * s, -99 * s + neckDrop);
    ctx.fill();

    // eye (sleepy when tired) and nostril
    ctx.fillStyle = '#111';
    if (energy < 0.3) { ctx.fillRect(44 * s, -97 * s + neckDrop, 6 * s, 1.6 * s); }
    else { ctx.beginPath(); ctx.arc(47 * s, -96 * s + neckDrop, 2.3 * s, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#3a220e';
    ctx.beginPath(); ctx.arc(63 * s, -77 * s + neckDrop * 1.4, 1.6 * s, 0, Math.PI * 2); ctx.fill();

    // mane strands along the neck
    ctx.strokeStyle = mane;
    ctx.lineWidth = 3 * s;
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      const mx = (16 + t * 24) * s, my = (-76 - t * 28) * s + neckDrop * t;
      const sw = Math.sin(time * 7 + i) * (moving ? 2 : 0.6) * s;
      ctx.beginPath();
      ctx.moveTo(mx, my);
      ctx.quadraticCurveTo(mx - 7 * s, my + 4 * s, mx - 10 * s + sw, my + 12 * s);
      ctx.stroke();
    }
    // forelock
    ctx.beginPath();
    ctx.moveTo(42 * s, -105 * s + neckDrop);
    ctx.quadraticCurveTo(48 * s, -102 * s + neckDrop, 47 * s, -96 * s + neckDrop);
    ctx.stroke();

    // near legs (in front of the body)
    leg(-28, -52, 0, false, false);
    leg(22, -50, Math.PI, true, false);

    // saddle blanket, saddle and stirrup
    ctx.fillStyle = hl ? hl.blanket : T.blanket;
    ctx.beginPath(); ctx.moveTo(-18 * s, -74 * s); ctx.lineTo(10 * s, -74 * s); ctx.lineTo(8 * s, -60 * s); ctx.lineTo(-16 * s, -60 * s); ctx.fill();
    ctx.fillStyle = '#7a4520';
    ctx.beginPath();
    ctx.moveTo(-16 * s, -76 * s);
    ctx.quadraticCurveTo(-4 * s, -72 * s, 8 * s, -76 * s);
    ctx.lineTo(10 * s, -82 * s);
    ctx.lineTo(4 * s, -78 * s);
    ctx.lineTo(-10 * s, -78 * s);
    ctx.lineTo(-18 * s, -84 * s);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#3a2410'; ctx.lineWidth = 1.5 * s;
    ctx.beginPath(); ctx.moveTo(-3 * s, -74 * s); ctx.lineTo(-1 * s, -54 * s); ctx.stroke();

    // rider
    // leg
    ctx.strokeStyle = '#2d4f8a'; ctx.lineCap = 'round'; ctx.lineWidth = 7 * s;
    ctx.beginPath(); ctx.moveTo(-6 * s, -80 * s); ctx.lineTo(4 * s, -68 * s); ctx.lineTo(0, -56 * s); ctx.stroke();
    ctx.fillStyle = '#5a3418';
    ctx.beginPath(); ctx.moveTo(-4 * s, -58 * s); ctx.lineTo(8 * s, -57 * s); ctx.lineTo(8 * s, -52 * s); ctx.lineTo(-4 * s, -52 * s); ctx.fill();
    // body
    ctx.fillStyle = hl ? hl.shirt : T.shirt;
    ctx.beginPath();
    ctx.moveTo(-11 * s, -82 * s);
    ctx.lineTo(-9 * s, -108 * s);
    ctx.quadraticCurveTo(-2 * s, -112 * s, 6 * s, -108 * s);
    ctx.lineTo(4 * s, -82 * s);
    ctx.closePath();
    ctx.fill();
    // arm holding reins
    ctx.strokeStyle = hl ? hl.shirt : T.shirt; ctx.lineWidth = 5 * s;
    ctx.beginPath(); ctx.moveTo(0, -104 * s); ctx.lineTo(10 * s, -92 * s); ctx.lineTo(20 * s, -90 * s); ctx.stroke();
    ctx.fillStyle = '#f0c49b';
    ctx.beginPath(); ctx.arc(22 * s, -90 * s, 3 * s, 0, Math.PI * 2); ctx.fill();
    // head
    ctx.beginPath(); ctx.arc(-1 * s, -119 * s, 9 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#222';
    ctx.beginPath(); ctx.arc(4 * s, -120 * s, 1.3 * s, 0, Math.PI * 2); ctx.fill();
    // hair (braid)
    ctx.strokeStyle = '#6b3d1d'; ctx.lineWidth = 5 * s;
    ctx.beginPath(); ctx.moveTo(-8 * s, -120 * s); ctx.quadraticCurveTo(-14 * s, -110 * s, -12 * s, -100 * s); ctx.stroke();
    // cowboy hat
    ctx.fillStyle = '#c9965a';
    ctx.beginPath(); ctx.ellipse(-1 * s, -126 * s, 16 * s, 3.5 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-9 * s, -126 * s); ctx.lineTo(-7 * s, -138 * s); ctx.quadraticCurveTo(-1 * s, -134 * s, 5 * s, -138 * s); ctx.lineTo(7 * s, -126 * s);
    ctx.fill();
    ctx.fillStyle = '#8a3a1a'; ctx.fillRect(-8 * s, -129 * s, 15 * s, 2.5 * s);
    // reins
    ctx.strokeStyle = '#3a2410';
    ctx.lineWidth = 1.5 * s;
    ctx.beginPath(); ctx.moveTo(21 * s, -90 * s); ctx.quadraticCurveTo(40 * s, -84 * s + neckDrop, 58 * s, -80 * s + neckDrop * 1.3); ctx.stroke();

    ctx.restore();

    // happy hearts after eating
    if (munch > 0) {
      const t = 1.2 - munch;
      ctx.globalAlpha = Math.min(1, munch);
      ctx.fillStyle = '#ff5a8a';
      heart(x + 40 * s * horse.dir, y - (110 + t * 50) * s, 8 * s);
      heart(x + 20 * s * horse.dir, y - (125 + t * 40) * s, 6 * s);
      ctx.globalAlpha = 1;
    }
    // tired breath puffs
    for (const p of puffs) {
      ctx.globalAlpha = Math.max(0, p.life * 0.7);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sx(p.x), sy(p.y), (6 + (1 - p.life) * 8) * S, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function heart(x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x, y + r);
    ctx.bezierCurveTo(x - r * 2, y - r * 0.5, x - r, y - r * 1.8, x, y - r * 0.6);
    ctx.bezierCurveTo(x + r, y - r * 1.8, x + r * 2, y - r * 0.5, x, y + r);
    ctx.fill();
  }

  function drawSparkles() {
    for (const p of sparkles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(sx(p.x), sy(p.y), 4 * S, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function panel(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawHUD() {
    const pad = 14 * S;
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    panel(pad, pad, 250 * S, 56 * S, 14 * S);
    ctx.fill();
    drawCarrot(pad + 28 * S, pad + 30 * S, 1.1 * S);
    ctx.fillStyle = '#3a2410';
    ctx.font = `bold ${26 * S}px sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('x ' + carrots, pad + 46 * S, pad + 30 * S);
    drawCoin(pad + 122 * S, pad + 28 * S, 1.1 * S);
    ctx.fillStyle = '#3a2410';
    ctx.fillText(treasure.gold, pad + 140 * S, pad + 30 * S);
    drawGem(pad + 192 * S, pad + 28 * S, 1.0 * S);
    ctx.fillStyle = '#3a2410';
    ctx.fillText(treasure.gem, pad + 210 * S, pad + 30 * S);

    // how far up the mountain (Free play has no top, so the bar is hidden)
    const free = STAGES[stageIdx].free;
    const bx = W / 2 - 150 * S, by = pad + 18 * S, bw = 300 * S, bh = 16 * S;
    if (!free) {
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    panel(bx, by, bw, bh, bh / 2); ctx.fill();
    ctx.fillStyle = '#4caf50';
    const prog = Math.max(0, Math.min(1, horse.x / TRAIL_END));
    panel(bx, by, Math.max(bh, bw * prog), bh, bh / 2); ctx.fill();
    // little mountain at the end
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(bx + bw + 6 * S, by + bh);
    ctx.lineTo(bx + bw + 20 * S, by - 8 * S);
    ctx.lineTo(bx + bw + 34 * S, by + bh);
    ctx.fill();
    }

    // horse energy bar (none in Free play, and no hearts either)
    if (!free) {
    const ex = pad, ey = pad + 64 * S, ew = 250 * S, eh = 40 * S;
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    panel(ex, ey, ew, eh, 12 * S); ctx.fill();
    ctx.fillStyle = '#3a2410';
    ctx.font = `bold ${16 * S}px sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText('Stamina', ex + 10 * S, ey + eh / 2);
    const gx = ex + 86 * S, gw = ew - 98 * S, gh = 16 * S, gy = ey + eh / 2 - gh / 2;
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    panel(gx, gy, gw, gh, gh / 2); ctx.fill();
    const low = energy < 0.3;
    ctx.fillStyle = energy > 0.6 ? '#4caf50' : (energy > 0.3 ? '#f2b630' : '#e5483c');
    if (low && Math.sin(time * 8) > 0) ctx.fillStyle = '#ff8a7a';
    if (energy > 0.01) { panel(gx, gy, Math.max(gh, gw * energy), gh, gh / 2); ctx.fill(); }
    }

    // lives (hearts) and which level
    for (let i = 0; i < (free ? 0 : START_LIVES); i++) {
      // each heart can be full, or have quarters missing
      const hx = W - (START_LIVES * 30 + 66) * S + i * 30 * S, hy = pad + 26 * S, hr = 10 * S;
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      heart(hx, hy, hr);
      const fill = Math.max(0, Math.min(1, lives - i));
      if (fill > 0) {
        // the missing quarters are cut out like pieces of a pie
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(hx, hy - hr * 0.3);
        ctx.arc(hx, hy - hr * 0.3, hr * 3, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * fill);
        ctx.closePath();
        ctx.clip();
        ctx.fillStyle = hurtFlash > 0 && Math.sin(time * 30) > 0 ? '#ff9a9a' : '#e53935';
        heart(hx, hy, hr);
        ctx.restore();
      }
    }
    if (cpus.length) {
      // race: where you are, and little dots for the other horses on the bar
      for (const c of cpus) {
        ctx.fillStyle = c.look.coat;
        ctx.beginPath(); ctx.arc(bx + bw * Math.min(1, c.x / TRAIL_END), by + bh / 2, 7 * S, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 * S; ctx.stroke();
      }
      ctx.fillStyle = '#e53935';
      ctx.beginPath(); ctx.arc(bx + bw * Math.min(1, horse.x / TRAIL_END), by + bh / 2, 8 * S, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.stroke();
      ctx.font = `bold ${20 * S}px sans-serif`;
      const txt = `You are ${ordinal(placeNow())}`;
      const tw = ctx.measureText(txt).width + 24 * S;
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      panel(W / 2 - tw / 2, by + bh + 14 * S, tw, 32 * S, 12 * S); ctx.fill();
      ctx.fillStyle = placeNow() === 1 ? '#2f7a2a' : '#3a2410';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(txt, W / 2, by + bh + 30 * S);
      ctx.textAlign = 'left';
    }
    ctx.font = `bold ${18 * S}px sans-serif`;
    const lw = ctx.measureText(STAGES[stageIdx].name).width + 22 * S;
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    panel(bx - 12 * S - lw, by - 8 * S, lw, bh + 16 * S, 14 * S); ctx.fill();
    ctx.fillStyle = '#3a2410';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(STAGES[stageIdx].name, bx - 12 * S - lw / 2, by + bh / 2);
    if (STAGES[stageIdx].free) {
      // treasure hunt: how many found, and which way the next one is
      const left = (level.treasures || []).filter(t => !t.found);
      let txt = `Treasure hunt: ${HUNT_SIZE - left.length} of ${HUNT_SIZE} found`;
      if (left.length) {
        const t = left.reduce((a, b) => Math.abs(b.x - horse.x) < Math.abs(a.x - horse.x) ? b : a);
        const d = t.x - horse.x;
        txt += Math.abs(d) < 60 ? '   Right here! Dig!' : Math.abs(d) < 500 ? (d > 0 ? '   Close! \u2192' : '   \u2190 Close!') : (d > 0 ? '   Next one \u2192' : '   \u2190 Next one');
      }
      const tw = ctx.measureText(txt).width + 24 * S;
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      panel(W / 2 - tw / 2, by + bh + 14 * S, tw, 30 * S, 12 * S); ctx.fill();
      ctx.fillStyle = '#3a2410';
      ctx.fillText(txt, W / 2, by + bh + 29 * S);
    }
    ctx.textAlign = 'left';

    // pause button
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    panel(W - 62 * S, pad, 48 * S, 48 * S, 12 * S); ctx.fill();
    ctx.fillStyle = '#3a2410';
    ctx.fillRect(W - 48 * S, pad + 13 * S, 7 * S, 22 * S);
    ctx.fillRect(W - 35 * S, pad + 13 * S, 7 * S, 22 * S);

    // message
    if (messageTime > 0 && message) {
      ctx.font = `bold ${22 * S}px sans-serif`;
      const tw = ctx.measureText(message).width;
      const mw = Math.min(W - 40, tw + 40 * S);
      ctx.globalAlpha = Math.min(1, messageTime * 2);
      ctx.fillStyle = 'rgba(40,25,10,0.78)';
      panel(W / 2 - mw / 2, pad + 116 * S, mw, 44 * S, 14 * S); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.fillText(message, W / 2, pad + 138 * S, mw - 20);
      ctx.globalAlpha = 1;
    }
  }

  function bigText(lines, boxColor) {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(0, 0, W, H);
    const bw = Math.min(W - 40, 640 * S), bh = 70 * S + lines.length * 46 * S;
    const bx = W / 2 - bw / 2, by = H / 2 - bh / 2;
    countryFrame(bx, by, bw, bh);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    lines.forEach((ln, i) => {
      ctx.fillStyle = ln.color || '#3a2410';
      ctx.font = `bold ${(ln.size || 24) * S}px sans-serif`;
      ctx.fillText(ln.text, W / 2, by + 50 * S + i * 46 * S, bw - 30);
    });
  }

  function draw() {
    document.body.classList.toggle('free', !!STAGES[stageIdx].free); // Free play shows up/down and dig touch buttons
    drawSky();
    if (L.free) {
      // no mountains in Free play, just soft green hills far away
      drawRollingHills(0.08, H * 0.5, '#b5dc8f', 40, 700);
      drawRollingHills(0.2, H * 0.58, '#9bd174', 26, 480);
    } else {
      drawPeakLayer(farPeaks, FAR_PERIOD, 0.08, H * 0.62, L.far[0], L.far[1], L.far[2], L.far[3], 1.0);
      drawPeakLayer(midPeaks, MID_PERIOD, 0.2, H * 0.72, L.mid[0], L.mid[1], L.mid[2], L.mid[3], 1.0);
    }
    drawGround();
    for (const r of level.rocks) drawRock(r);
    for (const c of level.chests) drawChest(c);
    drawFlag();
    for (const t of level.treasures || []) if (t.z > horse.z) drawTreasure(t);
    for (let i = cpus.length - 1; i >= 0; i--) drawCpu(cpus[i]);
    drawHorse();
    for (const t of level.treasures || []) if (t.z <= horse.z) drawTreasure(t);
    drawSparkles();
    drawFloaters(frameDt);
    drawHints();

    if (state === 'play' || state === 'pause' || state === 'levelup' || state === 'gameover' || state === 'raceEnd') drawHUD();
    if (state === 'play' && raceCount > 0) {
      const n = Math.ceil(raceCount - 0.4);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `bold ${130 * S}px sans-serif`;
      ctx.lineWidth = 10 * S; ctx.strokeStyle = '#3a2410';
      const t = n > 0 ? String(n) : 'GO!';
      ctx.strokeText(t, W / 2, H * 0.42); ctx.fillStyle = n > 0 ? '#fff6a8' : '#7ee07e'; ctx.fillText(t, W / 2, H * 0.42);
      ctx.textAlign = 'left';
    }

    const touch = document.body.classList.contains('touching');
    if (state === 'intro') {
      drawIntro();
    } else if (state === 'title') {
      drawTitle();
    } else if (state === 'pause') {
      drawPauseMenu();
    } else if (state === 'howto') {
      drawHowto();
    } else if (state === 'controls') {
      drawControls();
    } else if (state === 'difficulty') {
      drawDifficulty();
    } else if (state === 'levelup') {
      bigText([
        { text: `${STAGES[stageIdx].name} done!`, size: 40, color: '#8a3a1a' },
        { text: gotTopChest ? `You opened the big chest and got ${TOP_CARROTS} carrots!` : 'You missed the big chest at the top. Next time!', size: 20 },
        { text: `Carrots: ${carrots}   Hearts: ${livesText()}`, size: 22 },
        { text: `Next: ${STAGES[stageIdx + 1].name}, ${STAGES[stageIdx + 1].next}!`, size: 20 },
        { text: touch ? 'Tap to keep going' : `Press ${jumpWord()} to keep going`, size: 26, color: '#2f7a2a' },
      ]);
    } else if (state === 'raceEnd') {
      const p = racePlace;
      bigText([
        { text: p === 1 ? 'You won the race!' : `You came in ${ordinal(p)}!`, size: 40, color: p === 1 ? '#2f7a2a' : '#8a3a1a' },
        { text: p === 1 ? 'Your horse is the fastest!' : 'Gallop and feed carrots to go faster. Try again!', size: 20 },
        { text: `Other horses: ${RACE_LEVELS[raceLevel].name}`, size: 20 },
        { text: touch ? 'Tap to race again' : `Press ${jumpWord()} to race again`, size: 24, color: '#2f7a2a' },
        { text: touch ? '' : 'Escape for the main menu', size: 18 },
      ]);
    } else if (state === 'gameover' && STAGES[stageIdx].race) {
      bigText([
        { text: 'Out of hearts!', size: 40, color: '#8a3a1a' },
        { text: 'Jump over the rocks, and feed carrots when your horse is tired.', size: 20 },
        { text: touch ? 'Tap to race again' : `Press ${jumpWord()} to race again`, size: 24, color: '#2f7a2a' },
        { text: touch ? '' : 'Escape for the main menu', size: 18 },
      ]);
    } else if (state === 'gameover') {
      bigText([
        { text: 'Out of lives!', size: 40, color: '#8a3a1a' },
        { text: 'Feed carrots sooner, and jump over the rocks!', size: 20 },
        { text: `You made it to ${STAGES[stageIdx].name} on ${LEVELS[diff].name}.`, size: 20 },
        { text: touch ? 'Tap to try this level again' : `Press ${jumpWord()} to try this level again`, size: 24, color: '#2f7a2a' },
        { text: touch ? '' : 'Escape for the main menu', size: 18 },
      ]);
    } else if (state === 'win') {
      bigText([
        { text: 'You made it to the very top!', size: 38, color: '#8a3a1a' },
        { text: `You climbed all ${REAL_STAGES} mountains on ${LEVELS[diff].name}!`, size: 20 },
        { text: `Treasure: ${treasure.gold} gold coins and ${treasure.gem} gems`, size: 22 },
        { text: `Carrots left: ${carrots}`, size: 22 },
        { text: touch ? 'Tap to play again' : `Press ${jumpWord()} to play again`, size: 26, color: '#2f7a2a' },
      ]);
    }
  }

  // Escape on the start menu goes back to the Williams Arcade (when the game is inside it)
  function leaveToArcade() {
    try { window.parent.postMessage({ type: 'williams-arcade:exit' }, '*'); } catch (e) { /* not in the arcade */ }
  }

  // ---------- The opening ----------
  function introPress() {
    wakeAudio();
    if (introPhase === 'ride') { introPhase = 'chest'; introT = 0; }
    else if (introPhase === 'chest') {
      if (introT < 0.9) introT = 0.9; // let the chest land first
      else openIntroChest();
    } else if (introPhase === 'open') { introPhase = 'ready'; introT = 0; }
    else if (introPhase === 'ready' && introT > 0.25) {
      try { localStorage.setItem('mountainHorse.seenIntro', '1'); } catch (e) { /* ignore */ }
      newGame();
      state = 'title';
      sfx.clop();
    }
  }
  function openIntroChest() {
    introPhase = 'open'; introT = 0;
    sfx.chest(); setTimeout(() => sfx.win(), 250); setTimeout(() => sfx.neigh(), 900);
    const cx = W / 2, cy = H * 0.66;
    const colors = ['#ffd23c', '#ffe680', '#7ef0ff', '#ff7fb0', '#ffffff'];
    for (let i = 0; i < 70; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
      const sp = (250 + Math.random() * 450) * S;
      introBits.push({ x: cx, y: cy - 40 * S, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1.4 + Math.random() * 1.2,
        kind: i % 7 === 0 ? 'gem' : i % 5 === 0 ? 'heart' : i % 3 === 0 ? 'coin' : 'star', c: colors[i % colors.length], spin: Math.random() * 6 });
    }
  }
  function updateIntro(dt) {
    time += dt; introT += dt;
    if (introPhase === 'ride') {
      // the horse gallops up the trail by itself
      horse.vx = 330; horse.dir = 1;
      horse.x += horse.vx * dt;
      horse.legT += dt * horse.vx / 22;
      camX += (horse.x - camX) * Math.min(1, dt * 5);
      camH += (hill(horse.x) - camH) * Math.min(1, dt * 4);
      if (introT >= RIDE_TIME) { introPhase = 'chest'; introT = 0; }
    } else horse.vx = 0;
    if (introPhase === 'open' && introT > 2.6) { introPhase = 'ready'; introT = 0; }
    for (const b of introBits) { b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 520 * S * dt; b.vx *= 0.99; b.life -= dt; b.spin += dt * 5; }
    introBits = introBits.filter(b => b.life > 0);
  }
  const easeOutBack = (t) => { const c = 1.9; t = Math.max(0, Math.min(1, t)) - 1; return 1 + (c + 1) * t * t * t + c * t * t; };
  const easeOutBounce = (t) => {
    t = Math.max(0, Math.min(1, t));
    if (t < 1 / 2.75) return 7.5625 * t * t;
    if (t < 2 / 2.75) { t -= 1.5 / 2.75; return 7.5625 * t * t + 0.75; }
    if (t < 2.5 / 2.75) { t -= 2.25 / 2.75; return 7.5625 * t * t + 0.9375; }
    t -= 2.625 / 2.75; return 7.5625 * t * t + 0.984375;
  };
  function drawIntro() {
    const k = Math.min(W / 1280, H / 720) * 1.0;
    const touch = isTouch();
    if (introPhase === 'ride') {
      // movie bars, and a little note to skip
      const bar = 56 * k;
      ctx.fillStyle = '#1b0f08';
      ctx.fillRect(0, 0, W, bar); ctx.fillRect(0, H - bar, W, bar);
      ctx.globalAlpha = Math.min(1, introT * 1.5) * 0.85;
      smallText(touch ? 'Tap to skip' : 'Press any button to skip', H - bar / 2, '#f6e6c4', 16 * k / S);
      ctx.globalAlpha = 1;
      // fade to the chest at the end
      if (introT > RIDE_TIME - 0.6) { ctx.fillStyle = `rgba(40,20,10,${(introT - (RIDE_TIME - 0.6)) / 0.6 * 0.5})`; ctx.fillRect(0, 0, W, H); }
      return;
    }
    // soft dark sunset glow behind everything
    const g = ctx.createRadialGradient(W / 2, H * 0.5, 40 * k, W / 2, H * 0.5, Math.max(W, H) * 0.75);
    g.addColorStop(0, 'rgba(60,25,10,0.15)'); g.addColorStop(1, 'rgba(40,15,5,0.6)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    const chestX = W / 2, groundY = H * 0.86;
    if (introPhase === 'chest') {
      // the chest flies down and bounces
      const drop = easeOutBounce(introT / 0.9);
      const cy = -200 * k + (groundY + 200 * k) * drop;
      const wiggle = introT > 1.2 ? Math.sin(introT * 9) * 0.05 * (Math.sin(introT * 1.3) > 0.4 ? 1 : 0) : 0;
      drawCuteChest(chestX, cy, 1.25 * k, 0, wiggle, false);
      if (introT > 0.9) {
        const a = Math.min(1, (introT - 0.9) * 2);
        ctx.globalAlpha = a;
        const by = H * 0.3 + Math.sin(time * 3) * 6 * k;
        signText(touch ? 'Tap to open the treasure chest!' : 'Press the red button to open the treasure chest!', W / 2, by, k);
        ctx.globalAlpha = 1;
      }
    } else {
      const t = introPhase === 'open' ? introT : 3;
      // light rays turning behind the logo
      ctx.save();
      ctx.translate(W / 2, H * 0.4);
      ctx.rotate(time * 0.25);
      const rayA = Math.min(1, t * 1.5) * 0.28;
      for (let i = 0; i < 16; i++) {
        ctx.rotate(Math.PI / 8);
        ctx.fillStyle = i % 2 ? `rgba(255,230,140,${rayA})` : `rgba(255,190,110,${rayA * 0.7})`;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-60 * k, -900 * k); ctx.lineTo(60 * k, -900 * k); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
      drawCuteChest(chestX, groundY, 1.05 * k, Math.min(1, t * 3), 0, true);
      // the logo rises out of the chest
      const rise = easeOutBack((t - 0.25) / 1.1);
      if (t > 0.25) {
        const ly = groundY - 60 * k + (H * 0.34 - (groundY - 60 * k)) * rise;
        drawLogo(W / 2, ly, k * (0.25 + 0.75 * rise), time);
      }
      if (introPhase === 'ready' && !COVER) {
        const pulse = 1 + Math.sin(time * 5) * 0.04;
        ctx.save(); ctx.translate(W / 2, H * 0.93); ctx.scale(pulse, pulse);
        signText(touch ? 'Tap to start!' : 'Press the red button to start!', 0, 0, k);
        ctx.restore();
      }
    }
    // coins, gems, hearts and stars flying out
    for (const b of introBits) {
      ctx.globalAlpha = Math.min(1, b.life);
      if (b.kind === 'coin') drawCoin(b.x, b.y, 1.2 * k);
      else if (b.kind === 'gem') drawGem(b.x, b.y, 1.2 * k);
      else if (b.kind === 'heart') { ctx.fillStyle = '#ff5a8a'; heart(b.x, b.y, 9 * k); }
      else { ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.spin); star(0, 0, 8 * k, b.c); ctx.restore(); }
    }
    ctx.globalAlpha = 1;
  }
  // a little wooden sign with words on it
  function signText(text, x, y, k) {
    ctx.font = `bold ${24 * k}px sans-serif`;
    const w = ctx.measureText(text).width + 44 * k, h = 50 * k;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    panel(x - w / 2 + 3 * k, y - h / 2 + 5 * k, w, h, 14 * k); ctx.fill();
    ctx.fillStyle = '#8a5a2b';
    panel(x - w / 2, y - h / 2, w, h, 14 * k); ctx.fill();
    ctx.strokeStyle = '#5a3418'; ctx.lineWidth = 3 * k; ctx.stroke();
    ctx.fillStyle = '#fff3d6'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 1 * k);
  }
  // a big, cute treasure chest with a face
  function drawCuteChest(x, y, k, open, tilt, happy) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(tilt);
    const w = 190 * k, h = 110 * k;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(0, 4 * k, w * 0.6, 14 * k, 0, 0, Math.PI * 2); ctx.fill();
    // glow from inside when open
    if (open > 0) {
      const g = ctx.createRadialGradient(0, -h, 10 * k, 0, -h, 200 * k);
      g.addColorStop(0, `rgba(255,240,160,${0.9 * open})`); g.addColorStop(1, 'rgba(255,200,80,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, -h, 200 * k, 0, Math.PI * 2); ctx.fill();
    }
    // box
    ctx.fillStyle = '#b8642a';
    panel(-w / 2, -h, w, h, 12 * k); ctx.fill();
    ctx.fillStyle = '#9a4f1e';
    for (let i = 1; i < 4; i++) ctx.fillRect(-w / 2 + 6 * k, -h + i * h / 4, w - 12 * k, 2.5 * k);
    // gold bands
    ctx.fillStyle = '#f2c230';
    ctx.fillRect(-w / 2 + 18 * k, -h, 16 * k, h);
    ctx.fillRect(w / 2 - 34 * k, -h, 16 * k, h);
    ctx.strokeStyle = '#6b3410'; ctx.lineWidth = 4 * k;
    panel(-w / 2, -h, w, h, 12 * k); ctx.stroke();
    // cute face
    const blink = !happy && (time % 3.2) < 0.12;
    ctx.fillStyle = '#2a160a'; ctx.strokeStyle = '#2a160a'; ctx.lineWidth = 4 * k; ctx.lineCap = 'round';
    for (const ex of [-28, 28]) {
      if (happy) { ctx.beginPath(); ctx.arc(ex * k, -52 * k, 9 * k, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }
      else if (blink) { ctx.beginPath(); ctx.moveTo((ex - 8) * k, -52 * k); ctx.lineTo((ex + 8) * k, -52 * k); ctx.stroke(); }
      else {
        ctx.beginPath(); ctx.ellipse(ex * k, -54 * k, 8 * k, 10 * k, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc((ex - 3) * k, -58 * k, 3 * k, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#2a160a';
      }
    }
    ctx.fillStyle = 'rgba(255,120,140,0.6)';
    ctx.beginPath(); ctx.ellipse(-48 * k, -38 * k, 10 * k, 6 * k, 0, 0, Math.PI * 2); ctx.ellipse(48 * k, -38 * k, 10 * k, 6 * k, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#2a160a';
    ctx.beginPath();
    if (happy) { ctx.fillStyle = '#7a1f1f'; ctx.arc(0, -36 * k, 12 * k, 0, Math.PI); ctx.fill(); }
    else { ctx.arc(0, -40 * k, 8 * k, 0.2, Math.PI - 0.2); ctx.stroke(); }
    // lock
    if (!happy) {
      ctx.fillStyle = '#f2c230';
      panel(-12 * k, -h - 8 * k, 24 * k, 22 * k, 5 * k); ctx.fill();
      ctx.fillStyle = '#6b3410'; ctx.beginPath(); ctx.arc(0, -h + 2 * k, 3.5 * k, 0, Math.PI * 2); ctx.fill();
    }
    // lid (swings open)
    ctx.save();
    ctx.translate(-w / 2, -h);
    ctx.rotate(-2.1 * open);
    ctx.fillStyle = '#c87434';
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(0, -26 * k);
    ctx.quadraticCurveTo(w / 2, -70 * k, w, -26 * k);
    ctx.lineTo(w, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#6b3410'; ctx.lineWidth = 4 * k; ctx.stroke();
    ctx.fillStyle = '#f2c230';
    ctx.fillRect(18 * k, -40 * k, 16 * k, 40 * k);
    ctx.fillRect(w - 34 * k, -40 * k, 16 * k, 40 * k);
    ctx.restore();
    ctx.restore();
  }

  // ---------- The logo ----------
  // A round badge with mountains, a sun and a horse, a red ribbon, and gold TREASURE letters
  function drawLogo(cx, cy, k, t) {
    if (k <= 0.01) return;
    ctx.save();
    ctx.translate(cx, cy);
    const R = 150 * k;
    // badge picture
    ctx.save();
    ctx.beginPath(); ctx.arc(0, -40 * k, R, 0, Math.PI * 2); ctx.clip();
    const sky = ctx.createLinearGradient(0, -40 * k - R, 0, -40 * k + R);
    sky.addColorStop(0, '#ff9a6b'); sky.addColorStop(0.55, '#ffc58a'); sky.addColorStop(1, '#ffe0a8');
    ctx.fillStyle = sky; ctx.fillRect(-R, -40 * k - R, R * 2, R * 2);
    ctx.fillStyle = '#fff1b8';
    ctx.beginPath(); ctx.arc(55 * k, -95 * k, 34 * k, 0, Math.PI * 2); ctx.fill();
    // mountains with snow caps
    const peak = (px, ph, pw, col, snow) => {
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(px - pw, 60 * k); ctx.lineTo(px, ph); ctx.lineTo(px + pw, 60 * k); ctx.closePath(); ctx.fill();
      ctx.fillStyle = snow;
      const sh = (60 * k - ph) * 0.3;
      ctx.beginPath(); ctx.moveTo(px - pw * 0.3, ph + sh); ctx.lineTo(px, ph); ctx.lineTo(px + pw * 0.3, ph + sh);
      ctx.lineTo(px + pw * 0.12, ph + sh * 0.8); ctx.lineTo(px, ph + sh * 1.1); ctx.lineTo(px - pw * 0.12, ph + sh * 0.8); ctx.closePath(); ctx.fill();
    };
    peak(-70 * k, -120 * k, 110 * k, '#7a6a9e', '#ffffff');
    peak(60 * k, -90 * k, 100 * k, '#5d5487', '#f4f0ff');
    peak(-5 * k, -60 * k, 90 * k, '#4b4578', '#ffffff');
    // pine trees and a green hill
    ctx.fillStyle = '#4f9a45';
    ctx.beginPath(); ctx.moveTo(-R, 20 * k); ctx.quadraticCurveTo(0, -20 * k, R, 25 * k); ctx.lineTo(R, R); ctx.lineTo(-R, R); ctx.fill();
    for (const [tx, ts] of [[-110, 1], [-88, 0.8], [100, 0.9], [122, 1.1]]) {
      ctx.fillStyle = '#245c2a';
      ctx.beginPath(); ctx.moveTo(tx * k, (8 - 44 * ts) * k); ctx.lineTo((tx - 13 * ts) * k, 14 * k); ctx.lineTo((tx + 13 * ts) * k, 14 * k); ctx.fill();
    }
    ctx.restore();
    // the horse peeking up into the badge
    ctx.save();
    ctx.beginPath(); ctx.arc(0, -40 * k, R, 0, Math.PI * 2); ctx.clip();
    drawHorseHead(-22 * k, 10 * k + Math.sin(t * 2) * 2 * k, 1.5 * k, -1, '#8b5a2e', '#241509');
    ctx.restore();
    // gold ring
    const ring = ctx.createLinearGradient(0, -40 * k - R, 0, -40 * k + R);
    ring.addColorStop(0, '#fff2a8'); ring.addColorStop(0.5, '#f2b630'); ring.addColorStop(1, '#b97a12');
    ctx.strokeStyle = ring; ctx.lineWidth = 16 * k;
    ctx.beginPath(); ctx.arc(0, -40 * k, R, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#7a4a10'; ctx.lineWidth = 3 * k;
    ctx.beginPath(); ctx.arc(0, -40 * k, R + 8 * k, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -40 * k, R - 8 * k, 0, Math.PI * 2); ctx.stroke();
    // stars on the ring
    for (let i = 0; i < 8; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 4 + Math.PI / 8;
      if (Math.sin(a) > 0.3) continue;
      star(Math.cos(a) * R, -40 * k + Math.sin(a) * R, 6 * k, '#fff8d0');
    }
    drawWordmark(0, 60 * k, k, t);
    // twinkles around the logo
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05 + 0.4, tw = Math.max(0, Math.sin(t * 2.4 + i * 1.7));
      if (tw < 0.5) continue;
      ctx.save(); ctx.translate(Math.cos(a) * 230 * k, -30 * k + Math.sin(a) * 150 * k); ctx.rotate(t);
      star(0, 0, 12 * k * (tw - 0.5) * 2, '#fffbe0'); ctx.restore();
    }
    ctx.restore();
  }
  // just the words: a red ribbon that says MOUNTAIN HORSE, and gold TREASURE letters under it
  function drawWordmark(cx, cy, k, t) {
    ctx.save();
    ctx.translate(cx, cy);
    // ribbon tails
    ctx.fillStyle = '#9e1f1a';
    for (const d of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(d * 150 * k, -26 * k); ctx.lineTo(d * 215 * k, -16 * k); ctx.lineTo(d * 195 * k, 6 * k); ctx.lineTo(d * 215 * k, 28 * k); ctx.lineTo(d * 150 * k, 18 * k);
      ctx.closePath(); ctx.fill();
    }
    // ribbon (gently curved)
    const rg = ctx.createLinearGradient(0, -40 * k, 0, 30 * k);
    rg.addColorStop(0, '#f0524a'); rg.addColorStop(1, '#c62a24');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(-180 * k, -30 * k); ctx.quadraticCurveTo(0, -62 * k, 180 * k, -30 * k);
    ctx.lineTo(180 * k, 16 * k); ctx.quadraticCurveTo(0, -16 * k, -180 * k, 16 * k);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#7a1612'; ctx.lineWidth = 3 * k; ctx.stroke();
    // ribbon stitches
    ctx.save(); ctx.setLineDash([6 * k, 5 * k]); ctx.strokeStyle = 'rgba(255,230,200,0.6)'; ctx.lineWidth = 1.5 * k;
    ctx.beginPath(); ctx.moveTo(-172 * k, -24 * k); ctx.quadraticCurveTo(0, -54 * k, 172 * k, -24 * k); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-172 * k, 10 * k); ctx.quadraticCurveTo(0, -22 * k, 172 * k, 10 * k); ctx.stroke();
    ctx.restore();
    // MOUNTAIN HORSE along the curve
    const words = 'MOUNTAIN HORSE';
    ctx.font = `bold ${26 * k}px Georgia, 'Times New Roman', serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // letters sit on the middle line of the ribbon and turn with it, centered exactly
    const gap = 2.5 * k;
    const widths = [...words].map(ch => ctx.measureText(ch).width);
    const total = widths.reduce((a, w) => a + w, 0) + gap * (words.length - 1);
    let xx = -total / 2;
    for (let i = 0; i < words.length; i++) {
      const px = xx + widths[i] / 2, u = px / (180 * k);
      const py = -7 * k - 16 * k * (1 - u * u) + 1.5 * k; // the ribbon's middle line
      ctx.save(); ctx.translate(px, py); ctx.rotate(Math.atan(32 * u / 180));
      ctx.fillStyle = '#fff3d6'; ctx.fillText(words[i], 0, 0);
      ctx.restore();
      xx += widths[i] + gap;
    }
    // TREASURE in big gold letters that bounce one after another
    const big = 'TREASURE';
    ctx.font = `900 ${66 * k}px Georgia, 'Times New Roman', serif`;
    const tw = ctx.measureText(big).width * 1.04;
    let bx = -tw / 2;
    ctx.lineJoin = 'round';
    for (let i = 0; i < big.length; i++) {
      const ch = big[i], cw = ctx.measureText(ch).width * 1.04;
      const by = 52 * k - Math.max(0, Math.sin(t * 3 - i * 0.45)) * 6 * k;
      const px = bx + cw / 2;
      ctx.strokeStyle = '#4e2a0c'; ctx.lineWidth = 12 * k; ctx.strokeText(ch, px, by + 4 * k);
      ctx.strokeStyle = '#7a4510'; ctx.lineWidth = 9 * k; ctx.strokeText(ch, px, by);
      const gg = ctx.createLinearGradient(0, by - 30 * k, 0, by + 30 * k);
      gg.addColorStop(0, '#fffbd0'); gg.addColorStop(0.45, '#ffd23c'); gg.addColorStop(0.55, '#f2a91e'); gg.addColorStop(1, '#c97b10');
      ctx.fillStyle = gg; ctx.fillText(ch, px, by);
      bx += cw;
    }
    // a shine that sweeps across the letters
    const sweep = ((t * 0.5) % 2.2 - 0.6) * tw;
    if (sweep > -tw / 2 && sweep < tw / 2) {
      ctx.save();
      ctx.globalAlpha = 0.55;
      star(sweep, 34 * k, 10 * k, '#ffffff');
      ctx.restore();
    }
    ctx.restore();
  }

  // ---------- Main loop ----------
  let last = performance.now();
  let frameDt = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    Input.update(dt);
    handleInput();
    if (state === 'play') update(dt);
    else if (state === 'intro') updateIntro(dt);
    else { time += dt; for (const p of sparkles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy -= 400 * dt; p.life -= dt; } sparkles = sparkles.filter(p => p.life > 0); }
    frameDt = dt;
    draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // for testing
  window.__game = { get state() { return state; }, get horse() { return horse; }, get carrots() { return carrots; }, get level() { return level; }, get energy() { return energy; }, get lives() { return lives; }, get stage() { return stageIdx; }, get cpus() { return cpus; }, get racePlace() { return racePlace; }, setDiff(d) { diff = d; }, setLives(n) { lives = n; }, goStage(i, x) { startStage(i, 3, { gold: 0, gem: 0 }); if (x) { horse.x = x; camX = x; camH = hill(x); } } };
})();

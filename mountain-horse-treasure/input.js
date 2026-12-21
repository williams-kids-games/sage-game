// input.js: all keyboard and arcade stick handling lives here.
// The family arcade stick shows up as a USB keyboard, so it reads key codes.
// The game asks: Input.held('jump'), Input.pressed('jump'), Input.menuMove(), and so on.
// It never reads raw key events itself.

(function () {
  'use strict';

  const DEBOUNCE_MS = 40;          // stick switches "chatter": ignore changes for this long
  const REPEAT_DELAY = 0.4;        // menus: hold the stick this long before it repeats
  const REPEAT_RATE = 0.12;        // then move this often

  // The stick and its buttons, and the keyboard key each one sends.
  const STICK = {
    arrows: ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'],
    bottom: [
      { code: 'Space', color: 'red' },
      { code: 'KeyZ', color: 'blue' },
      { code: 'Digit2', color: 'teal' },
      { code: 'Digit1', color: 'yellow' },
    ],
    top: [
      { code: 'KeyX', color: 'red' },
      { code: 'KeyC', color: 'blue' },
      { code: 'KeyB', color: 'teal' },
      { code: 'KeyV', color: 'yellow' },
    ],
    white: [
      { code: 'Enter', name: 'Player' },
      { code: 'Escape', name: 'Coin' },
    ],
  };

  const COLORS = { red: '#e2382f', blue: '#2f6fe2', teal: '#1fb5a8', yellow: '#f2c230' };

  // Actions this game uses. Only the ones in CHANGEABLE can get a new button.
  const DEFAULT_BINDINGS = {
    left: ['ArrowLeft'],
    right: ['ArrowRight'],
    up: ['ArrowUp'],
    down: ['ArrowDown'],
    jump: ['Space'],     // main action, "choose" in menus
    feed: ['KeyZ'],      // second action, "back" in menus
    gallop: ['Digit2'],  // bottom green (teal) button: hold to go fast
    start: ['Enter'],    // start and pause
    back: ['Escape'],    // go back or pause (can never be changed)
  };
  const CHANGEABLE = ['jump', 'feed', 'gallop'];
  const STORE_KEY = 'mountainHorse.bindings.v1';

  let bindings = loadBindings();

  // Accepted (filtered) key state
  const held = new Set();
  const heldSince = {};
  let pressedQueue = new Set();     // pressed since the last frame
  let pressedNow = new Set();       // pressed this frame (true for exactly one frame)
  const counts = {};                // how many presses each key has had (for the Controls screen)

  // Raw state from the browser, and the bounce filter
  const raw = {};
  const lockedUntil = {};
  const timers = {};

  let captureFn = null;             // when set, the next press goes here (for changing a button)
  const repeatTimers = {};

  function now() { return performance.now(); }

  function loadBindings() {
    const b = JSON.parse(JSON.stringify(DEFAULT_BINDINGS));
    try {
      const saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
      if (saved) for (const a of CHANGEABLE) if (typeof saved[a] === 'string' && saved[a] !== 'Escape') b[a] = [saved[a]];
    } catch (e) { /* no saved choices */ }
    return b;
  }
  function saveBindings() {
    try {
      const out = {};
      for (const a of CHANGEABLE) out[a] = bindings[a][0];
      localStorage.setItem(STORE_KEY, JSON.stringify(out));
    } catch (e) { /* storage not available */ }
  }

  function gameCodes() {
    const set = new Set(STICK.arrows);
    for (const b of STICK.bottom.concat(STICK.top, STICK.white)) set.add(b.code);
    for (const a in bindings) for (const c of bindings[a]) set.add(c);
    return set;
  }

  // The filtered state really changes here
  function accept(code, down) {
    if (down) {
      if (held.has(code)) return;
      held.add(code);
      heldSince[code] = now();
      pressedQueue.add(code);
      counts[code] = (counts[code] || 0) + 1;
      if (captureFn) {
        const fn = captureFn;
        captureFn = null;
        fn(code);
      }
    } else {
      held.delete(code);
      delete heldSince[code];
    }
  }

  // Bounce filter: the first change counts right away. Further changes of the same key
  // are ignored for 40 ms. After that, if the key is now in a different state, that counts.
  function rawChange(code, down) {
    raw[code] = down;
    const t = now();
    if (lockedUntil[code] && t < lockedUntil[code]) return;
    if (held.has(code) === down) return;
    accept(code, down);
    lockedUntil[code] = t + DEBOUNCE_MS;
    scheduleSettle(code);
  }
  function scheduleSettle(code) {
    clearTimeout(timers[code]);
    timers[code] = setTimeout(() => {
      lockedUntil[code] = 0;
      if (raw[code] !== held.has(code)) {
        accept(code, !!raw[code]);
        lockedUntil[code] = now() + DEBOUNCE_MS;
        scheduleSettle(code);
      }
    }, DEBOUNCE_MS + 1);
  }

  function releaseAll() {
    for (const c of Object.keys(timers)) clearTimeout(timers[c]);
    for (const c of Object.keys(raw)) { raw[c] = false; lockedUntil[c] = 0; }
    held.clear();
    for (const k of Object.keys(heldSince)) delete heldSince[k];
    pressedQueue.clear();
  }

  window.addEventListener('keydown', (e) => {
    const c = e.code;
    if (gameCodes().has(c) || captureFn) e.preventDefault();
    if (e.repeat) return;
    rawChange(c, true);
  }, true);
  window.addEventListener('keyup', (e) => {
    if (gameCodes().has(e.code)) e.preventDefault();
    rawChange(e.code, false);
  }, true);
  window.addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });

  // Keep keyboard focus on the game, even inside another page (iframe)
  function grabFocus() {
    try { window.focus(); } catch (e) { /* ignore */ }
    const c = document.getElementById('game');
    if (c && document.activeElement !== c) { try { c.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }
  window.addEventListener('load', grabFocus);
  window.addEventListener('pointerdown', grabFocus, true);

  function codesFor(action) { return bindings[action] || []; }

  const Input = {
    STICK, COLORS, CHANGEABLE,

    // Call once at the start of every game frame
    update(dt) {
      pressedNow = pressedQueue;
      pressedQueue = new Set();
      for (const k of Object.keys(repeatTimers)) {
        if (!Input.held(k)) delete repeatTimers[k];
      }
      Input._dt = dt;
    },

    held(action) { return codesFor(action).some(c => held.has(c)); },
    pressed(action) { return codesFor(action).some(c => pressedNow.has(c)); },
    codeHeld(code) { return held.has(code); },
    codePressed(code) { return pressedNow.has(code); },
    heldFor(action) {
      let best = 0;
      for (const c of codesFor(action)) if (heldSince[c]) best = Math.max(best, (now() - heldSince[c]) / 1000);
      return best;
    },
    anyPressed() { return pressedNow.size > 0; },
    count(code) { return counts[code] || 0; },
    resetCounts() { for (const k of Object.keys(counts)) delete counts[k]; },

    // Menus: one tap moves one spot. Holding moves again after a short pause, then steadily.
    repeat(action) {
      if (Input.pressed(action)) { repeatTimers[action] = REPEAT_DELAY; return true; }
      if (!Input.held(action) || repeatTimers[action] === undefined) return false;
      repeatTimers[action] -= Input._dt || 0;
      if (repeatTimers[action] <= 0) { repeatTimers[action] += REPEAT_RATE; return true; }
      return false;
    },
    menuMove() {
      if (Input.repeat('up')) return -1;
      if (Input.repeat('down')) return 1;
      return 0;
    },

    // Touch buttons on the iPad press the same keys
    touch(action, down) {
      const c = codesFor(action)[0];
      if (c) rawChange(c, down);
    },

    // Changing a button
    binding(action) { return codesFor(action)[0]; },
    actionFor(code) {
      for (const a in bindings) if (bindings[a].includes(code)) return a;
      return null;
    },
    capture(fn) { captureFn = fn; },
    cancelCapture() { captureFn = null; },
    setBinding(action, code) {
      if (!CHANGEABLE.includes(action) || code === 'Escape') return false;
      // if another changeable action had that key, swap them
      for (const a of CHANGEABLE) if (a !== action && bindings[a][0] === code) bindings[a] = [bindings[action][0]];
      bindings[action] = [code];
      saveBindings();
      return true;
    },
    resetBindings() {
      bindings = JSON.parse(JSON.stringify(DEFAULT_BINDINGS));
      try { localStorage.removeItem(STORE_KEY); } catch (e) { /* ignore */ }
    },

    // What a key is called and what color its button is
    keyName(code) {
      if (!code) return '?';
      const names = { Space: 'Space', Enter: 'Enter', Escape: 'Esc', ArrowUp: '\u2191', ArrowDown: '\u2193', ArrowLeft: '\u2190', ArrowRight: '\u2192' };
      if (names[code]) return names[code];
      if (code.startsWith('Key')) return code.slice(3);
      if (code.startsWith('Digit')) return code.slice(5);
      return code;
    },
    colorOf(code) {
      for (const b of STICK.bottom.concat(STICK.top)) if (b.code === code) return COLORS[b.color];
      if (code === 'Enter' || code === 'Escape') return '#f4f4f4';
      return null;
    },

    releaseAll,
    focus: grabFocus,
  };

  window.Input = Input;
})();

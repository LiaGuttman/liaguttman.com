// Keep the hummingbird fed. Distances are in jungle units (the drawing is 760 wide), times in seconds.

// Tune these by playing.
const TANK = 12;            // seconds a full tank lasts
const SIP = 1 / 3;          // tank refilled by one flower
const BUMP = 0.1;           // tank lost by hitting a leaf or vine
const SPEED = 120;          // starting speed...
const SPEED_UP = 1.6;       // ...gained every second...
const SPEED_MAX = 230;      // ...up to this
const GAP = 1.6;            // seconds between flowers at the start...
const GAP_UP = 0.05;        // ...growing every second
const GAP_MAX = 4.6;        // past 4, even a perfect run slowly drains the tank
const GRAVITY = 380;
const LIFT = 520;
const MAX_RISE = 180;
const MAX_FALL = 165;

const NS = 'http://www.w3.org/2000/svg';
const HOME = { x: 490.4, y: 298.4 };   // centre of the bird's body on the resting page
const GROUND = 420;
const BEST = 'liaguttman-best';

const $ = (id) => document.getElementById(id);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const random = (lo, hi) => lo + Math.random() * (hi - lo);
const ease = (t) => 1 - (1 - t) ** 3;

function draw(markup, parent) {
  const g = document.createElementNS(NS, 'g');
  g.innerHTML = markup;
  parent.append(g);
  return g;
}

function readBest() {
  try { return Number(localStorage.getItem(BEST)) || 0; } catch { return 0; }
}
function saveBest(n) {
  try { localStorage.setItem(BEST, n); } catch { /* private window: just don't keep it */ }
}

// Each backdrop layer gets one copy placed after it, so it can scroll forever.
let layers;
function setUpLayers() {
  if (layers) return;
  layers = [['leaves-far', 1750, 0.25], ['leaves-middle', 1750, 0.5], ['leaves-near', 1750, 1], ['ground', 2000, 1]]
    .map(([id, period, rate]) => {
      const el = $(id);
      const wrap = document.createElementNS(NS, 'g');
      const copy = el.cloneNode(true);
      copy.removeAttribute('id');
      copy.classList.add(id);
      copy.setAttribute('transform', `translate(${period} 0)`);
      el.replaceWith(wrap);
      wrap.append(el, copy);
      return { wrap, period, rate };
    });
}

export function play(hero, returnFocus) {
  if (hero.classList.contains('playing')) return;
  setUpLayers();

  const svg = $('jungle');
  const bird = $('bird');
  const home = bird.getAttribute('transform');
  const wingFar = $('bird-wing-far');
  const wingNear = $('bird-wing-near');
  const tail = $('bird-tail');
  const body = $('bird-body');
  const flowersAtRest = $('flowers');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const things = draw('', svg);
  svg.insertBefore(things, bird);

  const hud = document.createElement('div');
  hud.className = 'hud';
  hud.innerHTML = `
    <svg class="energy" viewBox="-18 -5 36 54" aria-hidden="true">
      <clipPath id="energy-clip"><rect x="-18" width="36"/></clipPath>
      <use href="#trumpet" opacity=".25"/>
      <use href="#trumpet" clip-path="url(#energy-clip)"/>
    </svg>
    <span class="count" role="img" aria-label="Flowers visited: 0">0</span>
    <button type="button" class="close" aria-label="Close"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 4L16 16M16 4L4 16"/></svg></button>`;
  const energyEl = hud.querySelector('.energy');
  const level = hud.querySelector('rect');
  const count = hud.querySelector('.count');

  const game = { state: '', hold: false, energy: 1, score: 0, time: 0, bird: { x: 0, y: 0, vy: 0 }, items: [], step, close };
  let view, scrolled, nextFlower, lastHeight, hurt, clock, tilt, sleep, card, frame, last;

  function measure() {
    const s = svg.getBoundingClientRect();
    const h = hero.getBoundingClientRect();
    const k = s.width / 760;
    view = { left: (h.left - s.left) / k, right: (h.right - s.left) / k, top: (h.top - s.top) / k };
    view.birdX = view.left + Math.max(62, (view.right - view.left) * 0.24);
  }

  /* Things in the way, and things to drink from */

  function addFlower(x) {
    const y = clamp(lastHeight + random(-120, 120), view.top + 45, 345);
    lastHeight = y;
    let g, hit;
    if (y > 285) {
      const s = (GROUND - y) / 78 * random(0.95, 1.05);
      const top = GROUND + 6 - 112 * s;
      g = draw(`<use href="#lupine" transform="translate(0 ${top}) scale(${s})"/>`, things);
      hit = { x: 0, y: top + 34 * s, rx: 13 * s, ry: 38 * s };
    } else {
      g = draw(`<path d="M46 ${GROUND + 8}C56 ${y + 110} 50 ${y + 20} 26 ${y + 2}C18 ${y - 5} 8 ${y - 5} 0 ${y}" fill="none" stroke="#1F5C49" stroke-width="3"/>
        <use href="#trumpet" transform="translate(0 ${y}) rotate(42) scale(1.1)"/>`, things);
      hit = { x: -15, y: y + 17, rx: 20, ry: 22 };
    }
    game.items.push({ kind: 'flower', g, x, hit });
  }

  function addObstacle(x) {
    // Leaves grow from the ground, vines hang from the top. There is always room to pass.
    const room = GROUND - view.top;
    if (Math.random() < 0.55) {
      const h = random(0.3, 0.52) * room;
      const lean = random(-9, 9);
      const s = h / 124;
      const g = draw(`<g class="leaves-near"><use href="#leaf" transform="translate(-10 ${GROUND + 6}) rotate(${lean - 26}) scale(${s * 0.55})"/><use href="#leaf" transform="translate(0 ${GROUND + 6}) rotate(${lean}) scale(${s})"/></g>`, things);
      game.items.push({ kind: 'leaf', g, x, h, s, lean: lean * Math.PI / 180 });
    } else {
      const h = random(0.26, 0.48) * room;
      const end = view.top + h;
      let leaves = '';
      for (let y = view.top + 14, side = 1; y < end - 14; y += 21, side = -side) {
        leaves += `<use href="#leaf" transform="translate(0 ${y}) rotate(${side * 122}) scale(.2)"/>`;
      }
      const g = draw(`<g class="leaves-near"><path d="M0 ${view.top - 20}V${end - 20}" fill="none" stroke="#1F5C49" stroke-width="3.5"/>${leaves}<use href="#leaf" transform="translate(0 ${end - 26}) rotate(180) scale(.24)"/></g>`, things);
      game.items.push({ kind: 'vine', g, x, end });
    }
  }

  function fill() {
    while (nextFlower < view.right + 80) {
      const speed = Math.min(SPEED_MAX, SPEED + SPEED_UP * game.time);
      const gap = speed * Math.min(GAP_MAX, GAP + GAP_UP * game.time);
      addFlower(nextFlower);
      if (nextFlower > view.birdX + 380 || game.time > 3) addObstacle(nextFlower + gap * random(0.48, 0.58));
      nextFlower += gap;
    }
  }

  const touchesFlower = (item) => {
    // Anywhere from the chest to the tip of the bill counts as a sip.
    for (let i = 0; i <= 4; i++) {
      const px = game.bird.x + 37 * i / 4;
      const py = game.bird.y - 14 * i / 4;
      if (((px - item.x - item.hit.x) / (item.hit.rx + 7)) ** 2 + ((py - item.hit.y) / (item.hit.ry + 7)) ** 2 < 1) return true;
    }
    return false;
  };

  const touchesObstacle = (item) => {
    const r = 10;
    const dx = game.bird.x - item.x;
    if (item.kind === 'vine') return Math.abs(dx) < 10 + r && game.bird.y - r < item.end;
    const dy = game.bird.y - GROUND - 6;
    const along = -(dy * Math.cos(item.lean) - dx * Math.sin(item.lean)) / item.h;
    const across = Math.abs(dx * Math.cos(item.lean) + dy * Math.sin(item.lean));
    return along > 0 && along < 1.03 && across < 17 * item.s * Math.sin(Math.PI * Math.min(1, along)) + r;
  };

  /* Drawing */

  function showEnergy() {
    const h = 54 * clamp(game.energy, 0, 1);
    level.setAttribute('y', 49 - h);
    level.setAttribute('height', h);
    energyEl.classList.toggle('low', game.energy < 0.25);
  }

  function showScore() {
    count.textContent = game.score;
    count.setAttribute('aria-label', `Flowers visited: ${game.score}`);
  }

  function place() {
    for (const { wrap, period, rate } of layers) wrap.setAttribute('transform', `translate(${-(scrolled * rate % period)} 0)`);
    flowersAtRest.setAttribute('transform', `translate(${-scrolled} 0)`);
    for (const item of game.items) item.g.setAttribute('transform', `translate(${item.x} 0)`);
    bird.setAttribute('transform', `translate(${game.bird.x - 41} ${game.bird.y - 34}) rotate(${tilt} 41 34) scale(.2)`);
    bird.setAttribute('opacity', hurt > 0 && !calm && Math.floor(hurt * 12) % 2 ? 0.45 : 1);
    if (game.state !== 'asleep') {
      const beat = Math.sin(clock * (game.hold ? 85 : 62));
      wingNear.setAttribute('transform', `rotate(${-18 + beat * 34})`);
      wingFar.setAttribute('transform', `rotate(${10 - beat * 28})`);
      tail.setAttribute('transform', `rotate(${game.bird.vy * 0.04})`);
    }
  }

  /* The loop */

  function step(dt) {
    clock += dt;
    hurt = Math.max(0, hurt - dt);

    if (game.state === 'start') {
      // The bird leaves its flower and settles into place.
      const t = Math.min(1, clock / 0.9);
      game.bird.x = HOME.x + (view.birdX - HOME.x) * ease(t);
      scroll(SPEED * t * dt);
      if (t === 1 || game.hold) game.state = 'fly';
    } else if (game.state === 'fly') {
      game.time += dt;
      game.bird.x += (view.birdX - game.bird.x) * Math.min(1, dt * 5);
      game.bird.vy = clamp(game.bird.vy + (game.hold ? -LIFT : GRAVITY) * dt, -MAX_RISE, MAX_FALL);
      game.bird.y += game.bird.vy * dt;
      if (game.bird.y < view.top + 34) { game.bird.y = view.top + 34; game.bird.vy = Math.max(0, game.bird.vy); }
      if (game.bird.y > GROUND - 26) { game.bird.y = GROUND - 26; game.bird.vy = Math.min(0, game.bird.vy); }
      tilt += (game.bird.vy * 0.07 - tilt) * Math.min(1, dt * 10);

      scroll(Math.min(SPEED_MAX, SPEED + SPEED_UP * game.time) * dt);
      game.energy -= dt / TANK;

      for (const item of game.items) {
        if (item.done) continue;
        if (item.kind === 'flower') {
          if (touchesFlower(item)) {
            item.done = true;
            item.g.classList.add('visited');
            game.energy = Math.min(1, game.energy + SIP);
            game.score += 1;
            showScore();
          }
        } else if (hurt === 0 && touchesObstacle(item)) {
          item.done = true;
          hurt = 0.9;
          game.energy -= BUMP;
          game.bird.vy = item.kind === 'vine' ? 110 : -110;
        }
      }
      if (game.energy <= 0) fallAsleep();
      showEnergy();
    } else if (game.state === 'landing') {
      const t = Math.min(1, (clock - sleep.at) / 1);
      game.bird.x = sleep.x + (view.birdX + 12 - sleep.x) * ease(t);
      game.bird.y = sleep.y + (350 - sleep.y) * ease(t);
      tilt *= 1 - Math.min(1, dt * 5);
      scroll(sleep.speed * (1 - t) * dt);
      if (t === 1) rest();
    }
    place();
  }

  function scroll(d) {
    scrolled += d;
    nextFlower -= d;
    for (const item of game.items) item.x -= d;
    game.items = game.items.filter((item) => {
      if (item.x > view.left - 90) return true;
      item.g.remove();
      return false;
    });
    if (game.state === 'start' || game.state === 'fly') fill();
  }

  function tick(now) {
    // Browsers stop calling this in a hidden tab, so the game pauses by itself.
    step(Math.min(0.034, (now - last) / 1000 || 0));
    last = now;
    frame = requestAnimationFrame(tick);
  }

  /* Torpor */

  function fallAsleep() {
    game.energy = 0;
    game.state = 'landing';
    game.hold = false;
    hurt = 0;
    sleep = { at: clock, x: game.bird.x, y: game.bird.y, speed: Math.min(SPEED_MAX, SPEED + SPEED_UP * game.time) };
    things.classList.add('fading');
    const x = view.birdX;
    sleep.branch = draw(`<path d="M${view.left - 20} 384C${x - 50} 376 ${x - 20} 368 ${x + 80} 371" fill="none" stroke="#8A6A4A" stroke-width="7" stroke-linecap="round"/>
      <g class="leaves-middle"><use href="#leaf" transform="translate(${x + 78} 371) rotate(62) scale(.26)"/><use href="#leaf" transform="translate(${x + 56} 370) rotate(150) scale(.24)"/><use href="#leaf" transform="translate(${x - 34} 373) rotate(-160) scale(.22)"/></g>`, svg);
    sleep.branch.classList.add('branch');
    svg.insertBefore(sleep.branch, bird);
  }

  function rest() {
    game.state = 'asleep';
    tilt = 0;
    cancelAnimationFrame(frame);
    frame = 0;
    bird.classList.add('asleep');
    wingNear.setAttribute('transform', 'rotate(-94) scale(.78)');
    wingFar.setAttribute('transform', 'rotate(-112) scale(.6)');
    tail.setAttribute('transform', 'rotate(-6)');
    body.setAttribute('transform', 'scale(1.12)');
    sleep.eye = draw('<path d="M254 99Q262 107 270 99" fill="none" stroke="#0B1512" stroke-width="3" stroke-linecap="round"/>', body);

    const best = Math.max(readBest(), game.score);
    saveBest(best);
    card = document.createElement('div');
    card.className = 'torpor';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-labelledby', 'torpor-text');
    card.innerHTML = `
      <p id="torpor-text">Your hummingbird is in torpor. It ran out of energy, so it’s sleeping deeply to save what’s left. <span>Flowers visited: ${game.score}. Your best: ${best}.</span></p>
      <button type="button">Wake it up</button>
      <a href="https://hummingbirds.world">Meet the real ones</a>`;
    hero.append(card);
    const wake = card.querySelector('button');
    wake.addEventListener('click', () => { reset(); begin(); });
    // Someone still holding Space from the game shouldn't restart it by accident.
    wake.addEventListener('keydown', (e) => { if (e.repeat) e.preventDefault(); });
    wake.focus({ preventScroll: true });
  }

  /* Start, restart, close */

  function reset() {
    cancelAnimationFrame(frame);
    things.replaceChildren();
    things.classList.remove('fading');
    sleep?.branch.remove();
    sleep?.eye?.remove();
    card?.remove();
    sleep = card = null;
    bird.classList.remove('asleep');
    for (const part of [wingNear, wingFar, tail, body, flowersAtRest]) part.removeAttribute('transform');
    for (const { wrap } of layers) wrap.removeAttribute('transform');
    bird.setAttribute('transform', home);
    bird.removeAttribute('opacity');
  }

  function begin() {
    measure();
    Object.assign(game, { state: 'start', hold: false, energy: 1, score: 0, time: 0, items: [], bird: { ...HOME, vy: 0 } });
    scrolled = hurt = clock = tilt = 0;
    lastHeight = 265;
    nextFlower = view.birdX + 330;
    showEnergy();
    showScore();
    fill();
    place();
    last = performance.now();
    frame = requestAnimationFrame(tick);
    hero.focus({ preventScroll: true });
  }

  function close() {
    reset();
    listeners.abort();
    things.remove();
    hud.remove();
    hero.classList.remove('playing');
    hero.removeAttribute('tabindex');
    returnFocus?.focus({ preventScroll: true });
  }

  const listeners = new AbortController();
  const on = (target, type, fn) => target.addEventListener(type, fn, { signal: listeners.signal, passive: false });
  const isControl = (e) => e.target.closest?.('button, a');

  on(hero, 'pointerdown', (e) => {
    if (isControl(e) || game.state === 'asleep') return;
    e.preventDefault();
    game.hold = game.state !== 'landing';
  });
  on(window, 'pointerup', () => { game.hold = false; });
  on(window, 'pointercancel', () => { game.hold = false; });
  on(hero, 'contextmenu', (e) => { if (!isControl(e)) e.preventDefault(); });
  on(window, 'keydown', (e) => {
    if (e.key === 'Escape') { close(); return; }
    if (e.code !== 'Space' || isControl(e) || game.state === 'asleep') return;
    e.preventDefault();
    game.hold = game.state !== 'landing';
  });
  on(window, 'keyup', (e) => { if (e.code === 'Space') game.hold = false; });
  on(window, 'blur', () => { game.hold = false; });
  on(document, 'visibilitychange', () => { game.hold = false; });
  on(window, 'resize', measure);
  hud.querySelector('.close').addEventListener('click', close);

  hero.classList.add('playing');
  hero.tabIndex = -1;
  hero.append(hud);
  hero.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' });
  begin();
  return game;
}

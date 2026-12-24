// What moves on the resting page: the bird, the leaves and the egg. Distances are in jungle units (760 wide).

const $ = (id) => document.getElementById(id);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const hero = document.querySelector('.hero');
const svg = $('jungle');
const bird = $('bird');
const parts = { near: $('bird-wing-near'), far: $('bird-wing-far'), tail: $('bird-tail') };
const atRest = bird.getAttribute('transform');
const narrow = matchMedia('(max-width: 1000px)');
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// Where the middle of the bird goes so its bill meets each flower. face 1 looks right, -1 looks left.
// trumpet: which red flower, if any, opens while the bird drinks.
const trumpets = document.querySelectorAll('#trumpet-vine .trumpet');
const HOME = { x: 490.4, y: 298.4, face: 1, trumpet: trumpets[0] };
const SECOND_TRUMPET = { x: 518, y: 348, face: 1, trumpet: trumpets[1] };
const WIDE_STOPS = [SECOND_TRUMPET, { x: 219, y: 358, face: 1 }, { x: 193, y: 370, face: -1 }];
const NARROW_STOPS = [SECOND_TRUMPET, { x: 494, y: 380, face: -1 }];

const leaves = ['leaves-far', 'leaves-middle', 'leaves-near'].flatMap((id, depth) =>
  [...$(id).children].map((el, i) => {
    const [, place, angle, size] = el.getAttribute('transform').match(/^(translate\(.*?\)) rotate\((.*?)\) (scale\(.*?\))$/);
    return { el, place, angle: Number(angle), size, original: el.getAttribute('transform'), reach: 1.8 - depth * 0.35, pace: 0.5 + (i % 4) * 0.07, start: i * 1.7 + depth };
  }));
const drift = [[$('leaves-far'), 0.12], [$('leaves-middle'), 0.05]];

let button, frame = 0, last = 0, clock = 0, scale = 1, visible = true, wanted = false;
let at = { ...HOME }, stop = HOME, trip = null, leaveAt = 4, stopIndex = 0;
let face = 1, tilt = 0, back = 0, mouse = null;

function measure() { scale = svg.getBoundingClientRect().width / 760; }

function flyTo(next) {
  stop.trumpet?.classList.remove('open');
  const distance = Math.hypot(next.x - at.x, next.y - at.y);
  trip = { from: { ...at }, to: next, start: clock, time: 0.55 + distance / 260 };
  stop = next;
  hero.classList.toggle('bird-away', next !== HOME);
}

function nextStop() {
  if (stop !== HOME) return HOME;
  const stops = narrow.matches ? NARROW_STOPS : WIDE_STOPS;
  return stops[stopIndex++ % stops.length];
}

function tick(now) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0);
  last = now;
  step(dt);
  frame = requestAnimationFrame(tick);
}

export function step(dt) {
  clock += dt;
  let facing = stop.face, lean = 0, backing = 0;

  if (trip) {
    const t = Math.min(1, (clock - trip.start) / trip.time);
    const e = t * t * (3 - 2 * t);
    const dx = trip.to.x - trip.from.x;
    at.x = trip.from.x + dx * e;
    // Rise a little on the way, and back out of the flower before turning.
    at.y = trip.from.y + (trip.to.y - trip.from.y) * e - Math.sin(Math.PI * t) * Math.min(38, 12 + Math.abs(dx) * 0.12);
    if (t < 0.8 && Math.abs(dx) > 60) facing = Math.sign(dx);
    lean = Math.sin(Math.PI * t) * 10;
    if (t === 1) { trip = null; leaveAt = clock + (stop === HOME ? 5 + Math.random() * 2 : 2.6 + Math.random()); }
  } else if (mouse && clock - mouse.at < 2.5) {
    // Someone is moving the cursor: leave the flower for a moment and look at them.
    const dx = mouse.x - at.x, dy = mouse.y - at.y;
    if (Math.hypot(dx, dy) > 45) {
      backing = 1;
      facing = dx < 0 ? -1 : 1;
      lean = clamp(Math.atan2(dy, Math.abs(dx)) * 180 / Math.PI * 0.5, -24, 24);
    } else {
      facing = Math.sign(face) || 1;
    }
    leaveAt = Math.max(leaveAt, clock + 1.5);
  } else if (clock > leaveAt) {
    flyTo(nextStop());
  }

  if (!trip) stop.trumpet?.classList.add('open');

  face += clamp(facing - face, -9 * dt, 9 * dt);
  tilt += (lean - tilt) * Math.min(1, dt * 7);
  back += (backing - back) * Math.min(1, dt * 6);

  const x = at.x - stop.face * 17 * back + Math.sin(clock * 1.9) * 0.7;
  const y = at.y + Math.sin(clock * 3.1) * (1.1 + back * 1.6);
  bird.setAttribute('transform', `translate(${x} ${y}) scale(${face} 1) rotate(${tilt}) scale(.2) translate(-205 -170)`);
  const beat = Math.sin(clock * 62);
  parts.near.setAttribute('transform', `rotate(${-12 + beat * 28})`);
  parts.far.setAttribute('transform', `rotate(${8 - beat * 24})`);
  parts.tail.setAttribute('transform', `rotate(${Math.sin(clock * 3.1 + 1) * 4})`);
  button.style.transform = `translate(${(x - HOME.x) * scale}px, ${(y - HOME.y) * scale}px)`;

  for (const leaf of leaves) {
    const sway = Math.sin(clock * leaf.pace + leaf.start) * leaf.reach;
    leaf.el.setAttribute('transform', `${leaf.place} rotate(${leaf.angle + sway}) ${leaf.size}`);
  }
  for (const [layer, amount] of drift) layer.setAttribute('transform', `translate(0 ${clamp(scrollY, 0, 900) * amount / scale})`);
  where = { x, y };
}
let where = { x: HOME.x, y: HOME.y };

function update() {
  const run = wanted && visible && !calm.matches;
  if (run && !frame) {
    measure();
    last = performance.now();
    frame = requestAnimationFrame(tick);
  } else if (!run && frame) {
    cancelAnimationFrame(frame);
    frame = 0;
  }
  if (calm.matches) settle();
}

// Everything back to exactly how it's drawn in the page.
function settle() {
  bird.setAttribute('transform', atRest);
  for (const part of Object.values(parts)) part.removeAttribute('transform');
  for (const leaf of leaves) leaf.el.setAttribute('transform', leaf.original);
  for (const [layer] of drift) layer.removeAttribute('transform');
  button.style.transform = '';
  hero.classList.remove('bird-away');
  for (const trumpet of trumpets) trumpet.classList.remove('open');
  at = { ...HOME };
  stop = HOME;
  trip = mouse = null;
  leaveAt = clock + 4;
  face = 1;
  tilt = back = 0;
  where = { x: HOME.x, y: HOME.y };
}

// The game borrows the bird: it gets the spot the bird was in, so nothing jumps.
export function pause() {
  const from = { ...where };
  wanted = false;
  update();
  settle();
  return from;
}

export function resume() {
  wanted = true;
  update();
}

export function start(birdButton) {
  button = birdButton;
  hero.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || !frame) return;
    const box = svg.getBoundingClientRect();
    mouse = { x: (e.clientX - box.left) / scale, y: (e.clientY - box.top) / scale, at: clock };
  });
  hero.addEventListener('pointerleave', () => { mouse = null; });
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; update(); }).observe(hero);
  addEventListener('resize', measure);
  calm.addEventListener('change', update);
  narrow.addEventListener('change', () => { if (wanted) settle(); });

  const nest = document.querySelector('.nest');
  const egg = $('egg');
  const wobble = () => {
    if (calm.matches || egg.getAnimations().length) return;
    egg.animate([0, -9, 8, -7, 5, -3, 0].map((d) => ({ transform: `rotate(${d}deg)` })), { duration: 900, easing: 'ease-in-out' });
  };
  nest.addEventListener('pointerenter', wobble);
  nest.addEventListener('pointerdown', wobble);

  resume();
}

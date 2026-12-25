// The gate as a film: four clips, and a lamp board drawn live over the empty sign.
import data from './film.js';
const COLS = 74, ROWS = 31;
const AMBER = '255,122,10', GREEN = '80,240,130', RED = '255,66,44';
const STILL = { refuse: 39, allow: 42 };                       // the frame to show when nothing should move
const $ = (id) => document.getElementById(id);
const road = $('road'), stage = $('stage'), canvas = $('board'), ctx = canvas.getContext('2d');
const clips = Object.fromEntries([...stage.querySelectorAll('video')].map((v) => [v.dataset.clip, v]));
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let on = 'idle', wanted = { tool: '', text: '' }, shown = wanted, color = AMBER, paused = false, visible = true, resting, run = 0;

/* ---- The board ---- */
const FONT = data.font, glyph = (c) => FONT[c] ?? FONT['?'];
const width = (t) => [...t].reduce((w, c) => w + glyph(c).length + 1, -1);
const dots = (t, size) => {
  const lit = new Set(); let x = 0; const key = (a, b) => (a + 4) * 64 + b + 4;
  for (const c of t) { glyph(c).forEach((col, i) => { for (let y = 0; y < 8; y++) if (col >> y & 1) lit.add(key(x + i, y)); }); x += glyph(c).length + 1; }
  const has = (a, b) => lit.has(key(a, b)), out = [];
  for (let i = 0; i <= x; i++) for (let j = 0; j < 8; j++) {
    const p = has(i, j); if (size === 1) { if (p) out.push([i, j]); continue; }
    const u = has(i, j - 1), r = has(i + 1, j), l = has(i - 1, j), d = has(i, j + 1);   // double size with rounded corners
    [l === u && l !== d && u !== r ? u : p, u === r && u !== l && r !== d ? r : p, d === l && d !== r && l !== u ? l : p, r === d && r !== u && d !== l ? d : p]
      .forEach((v, n) => { if (v) out.push([2 * i + n % 2, 2 * j + (n >> 1)]); });
  }
  return out;
};
const lines = () => [[shown.tool.toUpperCase(), 2, 3], [shown.text, 1, 21]].map(([t, size, y]) => ({ y, wide: width(t) * size, lit: dots(t, size) }));
let text = [], place = [], radius = 1, moved = 0, cover = null;
const solve = () => {      // the map from the board to the picture: a flat rectangle seen in perspective
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = data.corners, W = canvas.width, H = canvas.height;
  const sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, ax = x1 - x2, bx = x3 - x2, ay = y1 - y2, by = y3 - y2, k = ax * by - bx * ay;
  const g = (sx * by - bx * sy) / k, h = (ax * sy - sx * ay) / k;
  place = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const u = (c + .5) / COLS, v = (r + .5) / ROWS, w = g * u + h * v + 1;
    place.push([((x1 - x0 + g * x1) * u + (x3 - x0 + h * x3) * v + x0) / w * W, ((y1 - y0 + g * y1) * u + (y3 - y0 + h * y3) * v + y0) / w * H]);
  }
  radius = (x1 - x0) * W / COLS * .4;
};
const unpack = (hex) => [...hex].map((c) => parseInt(c, 16).toString(2).padStart(4, '0')).join('').replace(/^0*1/, '');
const COVERED = Object.fromEntries(Object.entries(data.hidden).map(([k, v]) => [k, unpack(v)]));
const paint = () => {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const lit = new Set();
  for (const l of text) {
    const room = COLS - 4, long = l.wide > room, gap = 22, loop = l.wide + gap, still = calm.matches || paused;
    const shift = long && !still ? Math.max(0, moved - 24) % loop : 0;
    for (const [x, y] of l.lit) for (const again of long && !still ? [0, 1] : [0]) {
      const at = 2 + x - shift + again * loop;
      if (at >= 1 && at < COLS - 1 && y + l.y < ROWS) lit.add((y + l.y) * COLS + at);
    }
  }
  const circle = (i, r) => { const [x, y] = place[i]; ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 7); };
  const each = (want, r) => { ctx.beginPath(); for (let i = 0; i < place.length; i++) if (lit.has(i) === want && cover?.[i] !== '1') circle(i, r); ctx.fill(); };
  ctx.fillStyle = 'rgb(34,26,16)'; each(false, radius);
  if (!lit.size) return;
  ctx.fillStyle = `rgba(${color},.05)`; each(true, radius * 4.2);
  ctx.fillStyle = `rgba(${color},.10)`; each(true, radius * 2.3);
  ctx.fillStyle = `rgb(${color})`; each(true, radius);
  ctx.fillStyle = 'rgba(255,255,255,.22)'; each(true, radius * .55);
};
const board = (what, tone) => { shown = what; color = tone; text = lines(); moved = 0; paint(); };
const size = () => {
  const d = Math.min(devicePixelRatio || 1, 2.5), w = Math.round(stage.clientWidth * d), h = Math.round(stage.clientHeight * d);
  if (w && (w !== canvas.width || h !== canvas.height)) { canvas.width = w; canvas.height = h; solve(); paint(); }
};
setInterval(() => { if (!calm.matches && !paused && visible && text.some((l) => l.wide > COLS - 4)) { moved += 1; paint(); } }, 55);

/* ---- The clips ---- */
const follow = (v, id) => {      // the arm and the robot pass in front of the sign, so the covered lamps go out frame by frame
  const step = (at) => {
    if (id !== run) return;
    const frame = Math.round(at * data.fps[on]), next = COVERED[on + String(frame).padStart(3, '0')] ?? null;
    if (next !== cover) { cover = next; paint(); }
    if (!v.paused && !v.ended) wait();
  };
  const wait = () => v.requestVideoFrameCallback ? v.requestVideoFrameCallback((_, m) => step(m.mediaTime)) : requestAnimationFrame(() => step(v.currentTime));
  wait();
};
const still = $('still');
const front = (v) => { still.hidden = true; for (const other of Object.values(clips)) { other.classList.toggle('front', other === v); if (other !== v) other.pause(); } };
const play = async (name) => {
  const v = clips[name], id = ++run; on = name; cover = null; road.dataset.state = { refuse: 'refused', allow: 'open' }[name] ?? 'closed';
  if (calm.matches || paused) {
    if (name === 'idle' || name === 'close') { on = 'idle'; front(null); board(wanted, AMBER); return; }
    front(null); still.src = `media/${name}.jpg`; still.hidden = false; cover = COVERED[name + String(STILL[name]).padStart(3, '0')] ?? null; paint();
    if (name === 'allow') resting = setTimeout(() => { if (id === run) play('idle'); }, 3200);
    return;
  }
  v.currentTime = 0;
  try { await v.play(); } catch { if (id === run && v.error === null && !v.paused) return; if (id === run && name !== 'idle') resting = setTimeout(() => play('idle'), 3200); return; }
  if (id !== run) return;
  front(v); follow(v, id);
};
clips.allow.onended = () => { if (on === 'allow') { play('close'); board({ tool: '', text: '' }, AMBER); } };
clips.close.onended = () => { if (on === 'close') { play('idle'); board(wanted, AMBER); } };

/** What the agent wants now. While someone is driving out, the sign waits for the next one. */
export const show = (tool, words) => {
  wanted = { tool, text: words };
  clearTimeout(resting);
  resting = setTimeout(() => {
    if (on === 'allow' || on === 'close') { if (calm.matches || paused) play('idle'); return; }
    board(wanted, AMBER); if (on !== 'idle') play('idle');
  });
};
export const answer = (yes) => { clearTimeout(resting); board(wanted, yes ? GREEN : RED); play(yes ? 'allow' : 'refuse'); };

const button = $('pause');
button.onclick = () => {
  paused = !paused; button.setAttribute('aria-pressed', paused); button.textContent = paused ? 'Play motion' : 'Pause motion';
  if (paused) { run += 1; for (const v of Object.values(clips)) v.pause(); if (on !== 'refuse') { on = 'idle'; front(null); board(wanted, AMBER); road.dataset.state = 'closed'; } cover = null; paint(); }
  else if (on !== 'refuse') play('idle');
};
const quiet = () => { button.hidden = calm.matches; if (calm.matches) { front(null); on = 'idle'; for (const v of Object.values(clips)) v.pause(); paint(); } else if (on === 'idle' && !paused) play('idle'); };
calm.onchange = quiet;
new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (on === 'idle' && !paused && !calm.matches) visible ? clips.idle.play().catch(() => {}) : clips.idle.pause(); }).observe(road);
new ResizeObserver(size).observe(stage);
size(); quiet();

/* ---- The two pictures of how it was made ---- */
const slider = $('compare-at'), compare = $('compare');
const split = (at) => compare.style.setProperty('--at', `${at}%`);
const drag = (e) => {
  const box = compare.getBoundingClientRect(), at = Math.min(100, Math.max(0, (e.clientX - box.left) / box.width * 100));
  slider.value = at; split(at);
};
slider.oninput = () => split(slider.value);
compare.onpointerdown = (e) => { if (e.button) return; compare.setPointerCapture(e.pointerId); slider.focus({ preventScroll: true }); drag(e); };
compare.onmousedown = (e) => e.preventDefault();      // keep the focus on the slider, so the arrow keys go on working
compare.onpointermove = (e) => { if (compare.hasPointerCapture(e.pointerId)) drag(e); };

/* ---- The same scene in 3D, loaded only when somebody asks for it ---- */
const turn = $('turn'), tools = $('turn-tools'), note3d = $('turn-note'), hint = note3d.textContent;
let world = null, view = null, live = false;
const glide = (to) => new Promise((done) => {
  const from = Number(slider.value), t0 = performance.now(), long = calm.matches ? 0 : 650;
  const go = (t) => { const k = long ? Math.min(1, (t - t0) / long) : 1, s = from + (to - from) * (1 - (1 - k) ** 3); slider.value = s; split(s); k < 1 ? requestAnimationFrame(go) : done(); };
  requestAnimationFrame(go);
});
if (!window.WebGL2RenderingContext || !window.DecompressionStream) turn.parentElement.hidden = true;
turn.onclick = async () => {
  turn.disabled = true;
  if (live) {
    live = false; tools.hidden = true; await world.to({}, 6); compare.classList.remove('live'); slider.disabled = false; await glide(50);
    turn.textContent = 'Turn the scene around'; note3d.textContent = hint; turn.disabled = false; return;
  }
  note3d.textContent = 'Loading the models.';
  try {
    if (!world) {
      view = document.createElement('canvas'); view.tabIndex = 0; view.setAttribute('role', 'img');
      view.setAttribute('aria-label', 'The grey models in 3D. Arrow keys turn the scene, plus and minus move closer and back.'); compare.append(view);
      world = await (await import('./orbit.js')).open(view, calm.matches);
    }
    await glide(100); live = true; slider.disabled = true; compare.classList.add('live'); tools.hidden = false;
    turn.textContent = 'Back to the pictures'; note3d.textContent = matchMedia('(pointer: coarse)').matches ? 'Drag sideways to turn, pinch to move closer.' : 'Drag to turn.';
    world.to({ yaw: -24, pitch: 9 }, 2.2);
  } catch { view?.remove(); world = null; note3d.textContent = 'The 3D view could not open in this browser.'; }
  turn.disabled = false;
};
for (const b of tools.children) b.onclick = () => world.move({ near: Number(b.dataset.near) }, 6);

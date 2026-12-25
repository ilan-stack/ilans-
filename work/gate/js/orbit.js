// The polygon scene, drawn live. It opens on exactly the camera of media/wire.jpg, so the picture seems to come alive.
const VS = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in uint f; uniform mat4 m; out vec3 w; out vec3 b; flat out uint e;
void main() { w = p * .5; int i = gl_VertexID % 3; b = vec3(i == 0, i == 1, i == 2); e = f; gl_Position = m * vec4(w, 1.); }`;
const FS = `#version 300 es
precision highp float; in vec3 w; in vec3 b; flat in uint e; uniform vec3 eye; uniform float px; out vec4 o;
vec3 show(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
void main() {
  vec3 n = normalize(cross(dFdx(w), dFdy(w))); if (dot(n, eye - w) < 0.) n = -n;
  bool hot = (e & 8u) != 0u; vec3 c = hot ? vec3(.36, .34, .32) : vec3(.30, .31, .33);
  c *= .05 + .83 * max(dot(n, vec3(-.439, .643, .627)), 0.) + .35 * vec3(.8, .88, 1.) * max(dot(n, vec3(.785, .423, .453)), 0.);
  vec3 d = b / fwidth(b);                                  // how many pixels to each edge
  float near = min(min((e & 1u) != 0u ? d.z : 1e3, (e & 2u) != 0u ? d.x : 1e3), (e & 4u) != 0u ? d.y : 1e3);
  vec3 tall = 1. / fwidth(b); float room = min(min(tall.x, tall.y), tall.z) / px;   // small faces get fainter lines, or they would drown in them
  float line = (1. - smoothstep(.22 * px, .8 * px, near)) * mix(hot ? .5 : .24, 1., smoothstep(1.5, hot ? 7. : 12., room));
  o = vec4(mix(show(c), show(hot ? vec3(1., .32, .02) : vec3(.012, .013, .016)), line * (hot ? .85 : .62)), 1.);
}`;
const GV = `#version 300 es
layout(location=0) in vec2 q; uniform mat4 m; out vec3 w; void main() { w = vec3(q.x, 0., q.y); gl_Position = m * vec4(w, 1.); }`;
const GF = `#version 300 es
precision highp float; in vec3 w; uniform vec3 eye; uniform float px; out vec4 o;
float bar(float x, float f) { return 1. - smoothstep(.4 * px, 1.1 * px, abs(x) / f); }
void main() {
  vec2 f = fwidth(w.xz), g = abs(fract(w.xz / 500. - .5) - .5) * 500.; float far = 1. - smoothstep(7000., 17000., distance(w, eye));
  float a = max(bar(g.x, f.x), bar(g.y, f.y)) * .55; vec3 c = vec3(.33);
  float x = bar(w.z, f.y), z = bar(w.x, f.x); if (x > 0.) { c = vec3(.72, .27, .31); a = max(a, x); } if (z > 0.) { c = vec3(.5, .7, .27); a = max(a, z); }
  o = vec4(c, a * far);
}`;

const rad = Math.PI / 180, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => a.map((v) => v / Math.hypot(...a));
const spin = (v, k, a) => { const c = Math.cos(a), s = Math.sin(a), x = cross(k, v), d = dot(k, v) * (1 - c); return v.map((q, i) => q * c + x[i] * s + k[i] * d); };
const EYE = [-330, 640, 5900], FORE = unit(add([60, 975, 0], EYE, -1)), RIGHT = unit(cross(FORE, [0, 1, 0])), UP = cross(RIGHT, FORE), PIVOT = [160, 760, -420];
const HOME = { yaw: 0, pitch: 0, near: 0 }, LIMIT = { yaw: [-50, 62], pitch: [-4, 38], near: [-1800, 3000] };

export async function open(canvas, calm) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false }); if (!gl) throw new Error('no webgl2');
  const reply = await fetch(new URL('../media/scene.bin.gz', import.meta.url)); if (!reply.ok) throw new Error(reply.status);
  const raw = await new Response(reply.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const [nv, nt, hot] = new Uint32Array(raw, 0, 3), xyz = new Int16Array(raw, 12, nv * 3), real = new Uint8Array(raw, 12 + nv * 6, nt);
  const tri = new Uint32Array(raw, Math.ceil((12 + nv * 6 + nt) / 4) * 4, nt * 3), data = new Int16Array(nt * 12);
  for (let i = 0; i < nt * 3; i++) { const v = tri[i] * 3, t = i / 3 | 0; data.set([xyz[v], xyz[v + 1], xyz[v + 2], real[t] | (t >= nt - hot ? 8 : 0)], i * 4); }

  const make = (...src) => {
    const p = gl.createProgram();
    src.forEach((s, i) => { const h = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); });
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'shader');
    return { p, m: gl.getUniformLocation(p, 'm'), eye: gl.getUniformLocation(p, 'eye'), px: gl.getUniformLocation(p, 'px') };
  };
  const buffer = (d) => { const a = gl.createVertexArray(); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); return a; };
  const solid = make(VS, FS), grid = make(GV, GF);
  const body = buffer(data); gl.vertexAttribPointer(0, 3, gl.SHORT, false, 8, 0); gl.enableVertexAttribArray(1); gl.vertexAttribIPointer(1, 1, gl.UNSIGNED_SHORT, 8, 6);
  const floor = buffer(new Float32Array([-20000, -20000, 20000, -20000, -20000, 14000, 20000, 14000])); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.DEPTH_TEST); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(.235, .235, .243, 1);

  let now = { ...HOME }, goal = { ...HOME }, queued = 0, last = 0, ease = 9, then = null;
  const draw = () => {
    const W = canvas.width, H = canvas.height, turn = (v) => spin(spin(v, RIGHT, -now.pitch * rad), [0, 1, 0], now.yaw * rad);
    const f = turn(FORE), r = turn(RIGHT), u = turn(UP), eye = add(add(PIVOT, turn(add(EYE, PIVOT, -1))), f, now.near);
    const t = 2.1 / Math.tan(22.5 * rad), full = 2.1 * H, sx = t * H / W, near = 200, far = 45000, A = (far + near) / (near - far), B = 2 * far * near / (near - far);
    const off = W < full - 2 ? .24 * (full - W) / W : 0;   // a phone shows a part of the picture, a little right of its middle
    const back = f.map((v) => -v), at = (a) => -dot(a, eye), row = (a, k) => [a[0] * k, a[1] * k, a[2] * k, at(a) * k];
    const x = row(r, sx).map((v, i) => v + row(back, off)[i]), y = row(u, t), z = row(back, A).map((v, i) => v + (i === 3 ? B : 0)), w = row(back, -1);
    const m = [0, 1, 2, 3].flatMap((i) => [x[i], y[i], z[i], w[i]]), px = Math.max(1, H / 600);
    gl.viewport(0, 0, W, H); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    for (const [k, vao, mode, n] of [[solid, body, gl.TRIANGLES, nt * 3], [grid, floor, gl.TRIANGLE_STRIP, 4]]) {
      gl.useProgram(k.p); gl.uniformMatrix4fv(k.m, false, m); gl.uniform3fv(k.eye, eye); gl.uniform1f(k.px, px); gl.bindVertexArray(vao);
      k === grid ? gl.enable(gl.BLEND) : gl.disable(gl.BLEND); gl.drawArrays(mode, 0, n);
    }
  };
  const step = (time) => {
    const k = calm ? 1 : 1 - Math.exp(-Math.min(.05, (time - last) / 1000) * ease); last = time; queued = 0; let rest = true;
    for (const a in now) { const d = goal[a] - now[a]; if (Math.abs(d) < (a === 'near' ? 1 : .02)) now[a] = goal[a]; else { now[a] += d * k; rest = false; } }
    draw(); if (!rest) wake(); else if (then) { const go = then; then = null; go(); }
  };
  const wake = () => { if (!queued) { if (performance.now() - last > 100) last = performance.now() - 16; queued = requestAnimationFrame(step); } };
  const move = (by, speed = 9) => { ease = speed; for (const a in by) goal[a] = clamp(goal[a] + by[a], ...LIMIT[a]); wake(); };
  const to = (where, speed = 4) => new Promise((done) => { then?.(); ease = speed; goal = { ...HOME, ...where }; then = done; wake(); });

  const fingers = new Map(); let gap = 0;
  canvas.onpointerdown = (e) => { e.stopPropagation(); if (e.button) return; canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; };
  canvas.onpointermove = (e) => {
    const was = fingers.get(e.pointerId); if (!was) return; fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size === 2) { const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) move({ near: (d - gap) * 14 }); gap = d; return; }
    const k = 130 / Math.max(500, canvas.clientWidth); move({ yaw: (was[0] - e.clientX) * k, pitch: (e.clientY - was[1]) * k }, 14);
  };
  canvas.onpointerup = canvas.onpointercancel = (e) => { fingers.delete(e.pointerId); gap = 0; };
  canvas.onkeydown = (e) => {
    const by = { ArrowLeft: { yaw: -8 }, ArrowRight: { yaw: 8 }, ArrowUp: { pitch: 6 }, ArrowDown: { pitch: -6 }, '+': { near: 500 }, '=': { near: 500 }, '-': { near: -500 } }[e.key];
    if (by) { e.preventDefault(); move(by); }
  };
  const size = () => {
    const d = Math.min(devicePixelRatio || 1, 2), w = Math.round(canvas.clientWidth * d), h = Math.round(canvas.clientHeight * d);
    if (w && (w !== canvas.width || h !== canvas.height)) { canvas.width = w; canvas.height = h; draw(); }
  };
  new ResizeObserver(size).observe(canvas); size(); draw();
  return { move, to, view: () => ({ ...now }) };
}

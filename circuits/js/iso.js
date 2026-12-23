// Board space on screen: cell centres sit at whole numbers, z points up, and one orthographic camera turns it all into
// flat triangles. Everything solid is a rounded footprint pulled up into a prism and lit from the upper left.
import { mix, fade, shade, circleTable, WHITE } from './gfx.js';

export const SLAB = .42, PAD = .3, WIREZ = .075, WIREH = .07, PIT = .1, MAT = -SLAB - .02, ISO = 35.26;

/** The camera of the board being drawn; one board draws at a time. `x`, `y` hold the last projected point. */
export const V = { m: null, k: 1, ox: 0, oy: 0, cx: 0, cy: 0, cosY: 1, sinY: 0, sinP: .5, cosP: .8, lift: 0, fx: 0, fy: 0, px: 0, py: 0, rc: 1, rs: 0, x: 0, y: 0 };

export function P(x, y, z) {
  const dx = x - V.fx, dy = y - V.fy;
  const rx = V.ox + (dx * V.cosY - dy * V.sinY) * V.k - V.px;
  const ry = V.oy + ((dx * V.sinY + dy * V.cosY) * V.sinP + (z + V.lift) * V.cosP) * V.k - V.py;
  V.x = V.px + rx * V.rc - ry * V.rs; V.y = V.py + rx * V.rs + ry * V.rc;
}
const pv = (x, y, z, c) => { P(x, y, z); return V.m.v(V.x, V.y, c); };

export const depth = (x, y) => (x - V.cx) * V.sinY + (y - V.cy) * V.cosY;
/** Light on an upright face with this outward normal; negative when it faces away from the camera. */
export function sideLight(nx, ny) {
  const ru = nx * V.cosY - ny * V.sinY, rv = nx * V.sinY + ny * V.cosY;
  return rv < -.0001 ? .62 - .17 * ru - .1 * rv : -(.62 - .17 * ru - .1 * rv);
}
export const shadowX = a => .55 * a * V.cosY - .8 * a * V.sinY;
export const shadowY = a => -.55 * a * V.sinY - .8 * a * V.cosY;

class Foot { constructor() { this.a = new Float64Array(200); this.n = 0; } }
export const FA = new Foot(), FB = new Foot();
const corners = new Map();
function cornerTable(seg) {
  let t = corners.get(seg);
  if (!t) {
    t = new Float64Array((seg + 1) * 8);
    for (let c = 0, o = 0; c < 4; c++) for (let i = 0; i <= seg; i++) { const a = (-90 + c * 90 + (seg ? 90 * i / seg : 0)) * Math.PI / 180; t[o++] = Math.cos(a); t[o++] = Math.sin(a); }
    corners.set(seg, t);
  }
  return t;
}
/** Rounded rectangle footprint round a centre, its long side along (ax, ay). */
export function foot(F, x, y, ax, ay, along, across, radius, seg) {
  radius = Math.max(0, Math.min(radius, along, across));
  if (!radius) seg = 0;
  const T = cornerTable(seg), A = F.a;
  let n = 0, o = 0;
  for (let c = 0; c < 4; c++) {
    const u = (c < 2 ? 1 : -1) * (along - radius), v = (c === 1 || c === 2 ? 1 : -1) * (across - radius);
    for (let i = 0; i <= seg; i++) {
      const lu = u + T[o++] * radius, lv = v + T[o++] * radius;
      A[n * 2] = x + ax * lu - ay * lv; A[n * 2 + 1] = y + ay * lu + ax * lv; n++;
    }
  }
  F.n = n;
}
export function flat(F, z, col) {
  if (!(col >>> 24)) return;
  const A = F.a, n = F.n, m = V.m;
  let mx = 0, my = 0;
  for (let i = 0; i < n; i++) { mx += A[i * 2]; my += A[i * 2 + 1]; }
  const s = pv(mx / n, my / n, z, col);
  for (let i = 0; i < n; i++) pv(A[i * 2], A[i * 2 + 1], z, col);
  for (let i = 0; i < n; i++) m.t(s, s + 1 + i, s + 1 + (i + 1) % n);
}
export function prism(F, z0, z1, top, side) {
  const A = F.a, n = F.n, m = V.m;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, ax = A[i * 2], ay = A[i * 2 + 1], bx = A[j * 2], by = A[j * 2 + 1], ex = bx - ax, ey = by - ay, l = Math.hypot(ex, ey);
    if (l < 1e-4) continue;
    const light = sideLight(ey / l, -ex / l);
    if (light < 0) continue;
    const c = shade(side, light), s = pv(ax, ay, z1, c);
    pv(bx, by, z1, c); pv(bx, by, z0, c); pv(ax, ay, z0, c);
    m.t(s, s + 1, s + 2); m.t(s, s + 2, s + 3);
  }
  flat(F, z1, top);
}
export function cylinder(x, y, r, z0, z1, top, side) { foot(FB, x, y, 1, 0, r, r, r, 5); prism(FB, z0, z1, top, side); }
export function disc(x, y, z, r, col) { if (!(col >>> 24)) return; foot(FB, x, y, 1, 0, r, r, r, 4); flat(FB, z, col); }

/** Soft light or shadow lying flat at height z. */
export function pool(x, y, z, r, col, n = 32) {
  if (!(col >>> 24)) return;
  const T = circleTable(n), m = V.m, rim = col & 0xffffff, mid = rim | (col >>> 24) * .55 << 24, s = pv(x, y, z, col);
  for (let i = 0; i < n; i++) { const c = T[i * 2] * r, d = T[i * 2 + 1] * r; pv(x + c * .42, y + d * .42, z, mid); pv(x + c, y + d, z, rim); }
  for (let i = 0; i < n; i++) { const a = s + 1 + i * 2, b = s + 1 + (i + 1) % n * 2; m.t(s, a, b); m.t(a, a + 1, b + 1); m.t(a, b + 1, b); }
}
export function strip(ax, ay, az, bx, by, bz, half, col) {
  if (!(col >>> 24)) return;
  const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy);
  if (l < 1e-4) return;
  const nx = -dy / l * half, ny = dx / l * half, m = V.m, s = pv(ax - nx, ay - ny, az, col);
  pv(ax + nx, ay + ny, az, col); pv(bx + nx, by + ny, bz, col); pv(bx - nx, by - ny, bz, col);
  m.t(s, s + 1, s + 2); m.t(s, s + 2, s + 3);
}
/** A strip whose colour runs from one end to the other. */
export function stripFade(ax, ay, bx, by, z, half, ca, cb) {
  const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy);
  if (l < 1e-4) return;
  const nx = -dy / l * half, ny = dx / l * half, m = V.m, s = pv(ax - nx, ay - ny, z, ca);
  pv(ax + nx, ay + ny, z, ca); pv(bx + nx, by + ny, z, cb); pv(bx - nx, by - ny, z, cb);
  m.t(s, s + 1, s + 2); m.t(s, s + 2, s + 3);
}
/** A strip that is bright along its middle and gone at both edges. */
export function softStrip(ax, ay, bx, by, z, half, col) {
  if (!(col >>> 24)) return;
  const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy);
  if (l < 1e-4) return;
  const nx = -dy / l * half, ny = dx / l * half, e = col & 0xffffff, m = V.m, s = pv(ax - nx, ay - ny, z, e);
  pv(ax, ay, z, col); pv(ax + nx, ay + ny, z, e); pv(bx - nx, by - ny, z, e); pv(bx, by, z, col); pv(bx + nx, by + ny, z, e);
  m.t(s, s + 1, s + 4); m.t(s, s + 4, s + 3); m.t(s + 1, s + 2, s + 5); m.t(s + 1, s + 5, s + 4);
}
export function ring3(x, y, z, r, width, col, n = 32) {
  if (!(col >>> 24)) return;
  const T = circleTable(n), m = V.m, e = col & 0xffffff, s = m.nv, inner = Math.max(0, r - width);
  for (let i = 0; i < n; i++) { const c = T[i * 2], d = T[i * 2 + 1]; pv(x + c * inner, y + d * inner, z, e); pv(x + c * r, y + d * r, z, col); pv(x + c * (r + width), y + d * (r + width), z, e); }
  for (let i = 0; i < n; i++) {
    const a = s + i * 3, b = s + (i + 1) % n * 3;
    m.t(a, a + 1, b + 1); m.t(a, b + 1, b); m.t(a + 1, a + 2, b + 2); m.t(a + 1, b + 2, b + 1);
  }
}
/** Any four points in board space. */
export function quad3(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, col) {
  if (!(col >>> 24)) return;
  const m = V.m, s = pv(ax, ay, az, col); pv(bx, by, bz, col); pv(cx, cy, cz, col); pv(dx, dy, dz, col);
  m.t(s, s + 1, s + 2); m.t(s, s + 2, s + 3);
}
export function tri3(ax, ay, az, bx, by, bz, cx, cy, cz, col) { const m = V.m, s = pv(ax, ay, az, col); pv(bx, by, bz, col); pv(cx, cy, cz, col); m.t(s, s + 1, s + 2); }
/** A thin line between two points in board space, `width` in cells. */
export function wire3(ax, ay, az, bx, by, bz, width, col) { P(ax, ay, az); const x = V.x, y = V.y; P(bx, by, bz); V.m.line(x, y, V.x, V.y, V.k * width, col); }
/** A small lamp seen from any side. */
export function lamp3(x, y, z, r, col, on) {
  P(x, y, z);
  const m = V.m, sx = V.x, sy = V.y, k = V.k;
  if (on > 0) m.glow(sx, sy, k * r * 4, fade(col, .35 * on), 16);
  m.circle(sx, sy, k * r, mix(shade(col, .35), col, on), 14);
  m.circle(sx - .3 * k * r, sy + .3 * k * r, k * r * .3, fade(WHITE, .25 + .5 * on), 8);
}
/** The horizontal pool a desk makes: solid in the middle, gone at the rim. */
export function softEllipse(x, y, rx, ry, z, col, n = 56) {
  const T = circleTable(n), m = V.m, a = col >>> 24, base = col & 0xffffff, s = pv(x, y, z, col);
  for (const [r, f] of [[.5, 1], [.78, .5], [1, 0]]) for (let i = 0; i < n; i++) pv(x + T[i * 2] * rx * r, y + T[i * 2 + 1] * ry * r, z, base | a * f << 24);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    m.t(s, s + 1 + i, s + 1 + j);
    for (let q = 0; q < 2; q++) { const p = s + 1 + q * n, w = p + n; m.t(p + i, w + i, w + j); m.t(p + i, w + j, p + j); }
  }
}
/** The sunken floor of a socket: the pit's bottom, clipped by its mouth. */
export function pit(F, down, col) {
  const A = F.a, n = F.n;
  let subject = [], mouth = [];
  for (let i = 0; i < n; i++) { P(A[i * 2], A[i * 2 + 1], 0); mouth.push(V.x, V.y); P(A[i * 2], A[i * 2 + 1], -down); subject.push(V.x, V.y); }
  for (let i = 0; i < n && subject.length; i++) {
    const j = (i + 1) % n, x0 = mouth[i * 2], y0 = mouth[i * 2 + 1], ex = mouth[j * 2] - x0, ey = mouth[j * 2 + 1] - y0;
    if (ex * ex + ey * ey < 1e-6) continue;
    const out = [], c = subject.length / 2;
    let sx = subject[c * 2 - 2], sy = subject[c * 2 - 1], sIn = ex * (sy - y0) - ey * (sx - x0) >= 0;
    for (let p = 0; p < c; p++) {
      const qx = subject[p * 2], qy = subject[p * 2 + 1], qIn = ex * (qy - y0) - ey * (qx - x0) >= 0;
      if (qIn !== sIn) {
        const dx = qx - sx, dy = qy - sy, t = (ex * (y0 - sy) - ey * (x0 - sx)) / (ex * dy - ey * dx);
        out.push(sx + dx * t, sy + dy * t);
      }
      if (qIn) out.push(qx, qy);
      sx = qx; sy = qy; sIn = qIn;
    }
    subject = out;
  }
  const c = subject.length / 2, m = V.m;
  if (c < 3) return;
  let mx = 0, my = 0;
  for (let i = 0; i < c; i++) { mx += subject[i * 2]; my += subject[i * 2 + 1]; }
  const s = m.v(mx / c, my / c, col);
  for (let i = 0; i < c; i++) m.v(subject[i * 2], subject[i * 2 + 1], col);
  for (let i = 0; i < c; i++) m.t(s, s + 1 + i, s + 1 + (i + 1) % c);
}

// ------------------------------------------------------------------ small maths shared by everything that moves

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = t => { t = clamp01(t); return t * t * (3 - 2 * t); };
export const repeat = (v, n) => v - Math.floor(v / n) * n;
export function random(seed) { let a = seed | 0; return () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
/** Smooth noise between 0 and 1. */
export function noise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = smooth(x - ix), fy = smooth(y - iy);
  return lerp(lerp(hash(ix, iy), hash(ix + 1, iy), fx), lerp(hash(ix, iy + 1), hash(ix + 1, iy + 1), fx), fy);
}
/** Damped spring; `s` is { x, v }. */
export function spring(s, target, omega, zeta, dt) {
  const steps = clamp(Math.ceil(dt * 120), 1, 8), h = dt / steps;
  for (let i = 0; i < steps; i++) { s.v += (omega * omega * (target - s.x) - 2 * zeta * omega * s.v) * h; s.x += s.v * h; }
}
export function smoothDamp(s, target, time, dt) {
  time = Math.max(.0001, time);
  const omega = 2 / time, x = omega * dt, e = 1 / (1 + x + .48 * x * x + .235 * x * x * x), change = s.x - target, temp = (s.v + omega * change) * dt;
  s.v = (s.v - omega * temp) * e; s.x = target + (change + temp) * e;
}

// The game draws everything as flat triangles with a colour on every corner, back to front. This is the same idea for
// the browser: one growing mesh, one draw call, and an optional lens (depth of field, shock glitch) over the result.

const clamp01 = t => (t < 0 ? 0 : t > 1 ? 1 : t);
const byte = v => (v <= 0 ? 0 : v >= 1 ? 255 : v * 255 + .5 | 0);

// Colours are packed as RGBA bytes in one integer.
export const rgb = (r, g, b, a = 1) => byte(r) | byte(g) << 8 | byte(b) << 16 | byte(a) << 24;
export const hex = h => { const v = parseInt(h, 16); return v >> 16 & 255 | v & 0xff00 | (v & 255) << 16 | 255 << 24; };
export const alphaOf = c => (c >>> 24) / 255;
export const fade = (c, a) => c & 0xffffff | byte(a) << 24;
export function mix(a, b, t) {
  t = clamp01(t);
  const ar = a & 255, ag = a >> 8 & 255, ab = a >> 16 & 255, aa = a >>> 24;
  return ar + ((b & 255) - ar) * t + .5 | (ag + ((b >> 8 & 255) - ag) * t + .5 | 0) << 8
    | (ab + ((b >> 16 & 255) - ab) * t + .5 | 0) << 16 | (aa + ((b >>> 24) - aa) * t + .5 | 0) << 24;
}
export function shade(c, f) {
  const r = (c & 255) * f, g = (c >> 8 & 255) * f, b = (c >> 16 & 255) * f;
  return (r > 255 ? 255 : r | 0) | (g > 255 ? 255 : g | 0) << 8 | (b > 255 ? 255 : b | 0) << 16 | c & 0xff000000;
}
export const css = (c, a = alphaOf(c)) => `rgba(${c & 255},${c >> 8 & 255},${c >> 16 & 255},${a})`;
export const WHITE = rgb(1, 1, 1), BLACK = rgb(0, 0, 0);

const tables = new Map();
/** Unit circle points for a segment count (cached). */
export function circleTable(n) {
  let t = tables.get(n);
  if (!t) {
    t = new Float64Array(n * 2);
    for (let i = 0; i < n; i++) { t[i * 2] = Math.cos(i * Math.PI * 2 / n); t[i * 2 + 1] = Math.sin(i * Math.PI * 2 / n); }
    tables.set(n, t);
  }
  return t;
}

export class Mesh {
  constructor(vertices = 24000) {
    this.nv = this.ni = 0;
    this.alloc(vertices); this.index = new Uint32Array(vertices * 3);
  }
  alloc(vertices) {
    const old = this.f;
    this.bytes = new ArrayBuffer(vertices * 12);
    this.f = new Float32Array(this.bytes); this.c = new Int32Array(this.bytes);
    if (old) this.f.set(old);
  }
  clear() { this.nv = this.ni = 0; }
  v(x, y, col) {
    const o = this.nv * 3;
    if (o + 3 > this.f.length) this.alloc(this.nv * 2);
    this.f[o] = x; this.f[o + 1] = y; this.c[o + 2] = col;
    return this.nv++;
  }
  t(a, b, c) {
    if (this.ni + 3 > this.index.length) { const old = this.index; this.index = new Uint32Array(old.length * 2); this.index.set(old); }
    this.index[this.ni++] = a; this.index[this.ni++] = b; this.index[this.ni++] = c;
  }
  tri(ax, ay, bx, by, cx, cy, col) { const s = this.v(ax, ay, col); this.v(bx, by, col); this.v(cx, cy, col); this.t(s, s + 1, s + 2); }
  quad(ax, ay, bx, by, cx, cy, dx, dy, col) {
    const s = this.v(ax, ay, col); this.v(bx, by, col); this.v(cx, cy, col); this.v(dx, dy, col);
    this.t(s, s + 1, s + 2); this.t(s, s + 2, s + 3);
  }
  gradient(x0, y0, x1, y1, top, bottom) {
    const s = this.v(x0, y1, top); this.v(x1, y1, top); this.v(x1, y0, bottom); this.v(x0, y0, bottom);
    this.t(s, s + 1, s + 2); this.t(s, s + 2, s + 3);
  }
  circle(x, y, r, col, n = 24) {
    if (!(col >>> 24)) return;
    const T = circleTable(n), s = this.v(x, y, col);
    for (let i = 0; i < n; i++) this.v(x + T[i * 2] * r, y + T[i * 2 + 1] * r, col);
    for (let i = 0; i < n; i++) this.t(s, s + 1 + i, s + 1 + (i + 1) % n);
  }
  /** A light: full in the middle, nothing at the rim. */
  glow(x, y, r, col, n = 32) {
    if (!(col >>> 24)) return;
    const T = circleTable(n), s = this.v(x, y, col), rim = col & 0xffffff;
    const mid = rim | (col >>> 24) * .42 << 24;
    for (let i = 0; i < n; i++) { this.v(x + T[i * 2] * r * .45, y + T[i * 2 + 1] * r * .45, mid); this.v(x + T[i * 2] * r, y + T[i * 2 + 1] * r, rim); }
    for (let i = 0; i < n; i++) {
      const a = s + 1 + i * 2, b = s + 1 + (i + 1) % n * 2;
      this.t(s, a, b); this.t(a, a + 1, b + 1); this.t(a, b + 1, b);
    }
  }
  line(ax, ay, bx, by, width, col, caps = true) {
    if (!(col >>> 24)) return;
    const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1, nx = -dy / l * width / 2, ny = dx / l * width / 2;
    this.quad(ax - nx, ay - ny, ax + nx, ay + ny, bx + nx, by + ny, bx - nx, by - ny, col);
    if (caps) { this.circle(ax, ay, width / 2, col, 10); this.circle(bx, by, width / 2, col, 10); }
  }
  ring(x, y, r, width, col, n = 32) {
    if (!(col >>> 24)) return;
    const T = circleTable(n), s = this.nv, a = r - width / 2, b = r + width / 2;
    for (let i = 0; i < n; i++) { this.v(x + T[i * 2] * a, y + T[i * 2 + 1] * a, col); this.v(x + T[i * 2] * b, y + T[i * 2 + 1] * b, col); }
    for (let i = 0; i < n; i++) { const p = s + i * 2, q = s + (i + 1) % n * 2; this.t(p, p + 1, q + 1); this.t(p, q + 1, q); }
  }
  /** Rounded box round a centre. */
  box(x, y, w, h, r, col) {
    if (!(col >>> 24)) return;
    r = Math.min(r, w / 2, h / 2);
    const s = this.v(x, y, col);
    let n = 0;
    for (let corner = 0; corner < 4; corner++) {
      const cx = x + (corner === 0 || corner === 3 ? 1 : -1) * (w / 2 - r), cy = y + (corner < 2 ? 1 : -1) * (h / 2 - r);
      for (let i = 0; i <= 5; i++) { const a = (corner + i / 5) * Math.PI / 2; this.v(cx + Math.cos(a) * r, cy + Math.sin(a) * r, col); n++; }
    }
    for (let i = 0; i < n; i++) this.t(s, s + 1 + i, s + 1 + (i + 1) % n);
  }
}

const VERTEX = 'attribute vec2 p;attribute vec4 c;uniform vec2 s;varying vec4 v;void main(){gl_Position=vec4(p*s-1.,0.,1.);v=c;}';
const FRAGMENT = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec4 v;void main(){float n=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5;
gl_FragColor=vec4(v.rgb*v.a+n*v.a/160.,v.a);}`;
const LENS_VERTEX = 'attribute vec2 p;varying vec2 u;void main(){gl_Position=vec4(p,0.,1.);u=p*.5+.5;}';
// Tilt-shift: a sharp band where the action is, soft above and below it. A short circuit tears the picture sideways.
const LENS_FRAGMENT = `precision highp float;
uniform sampler2D t;uniform vec2 r;uniform vec4 l;uniform vec4 g;varying vec2 u;
float h(float x){return fract(sin(x*12.9898)*43758.5453);}
void main(){
 vec2 q=u;
 if(g.x>0.){float row=floor(u.y*34.),k=h(row+floor(g.z*24.));q.x+=(k-.5)*.09*g.x*step(.62,k);}
 float d=abs(u.y-l.x),b=smoothstep(l.y,l.y+.34,d)*l.z;
 vec4 c=texture2D(t,q);
 if(b>.35){for(int i=0;i<14;i++){float f=float(i),a=f*2.39996,s=sqrt((f+.5)/14.);c+=texture2D(t,q+vec2(cos(a),sin(a))*s*b/r);}c/=15.;}
 if(g.y>0.){float o=g.y*.012;c.r=texture2D(t,q+vec2(o,0.)).r;c.b=texture2D(t,q-vec2(o,0.)).b;}
 float w=length((u-.5)*vec2(1.,.9));
 c.rgb*=1.-l.w*smoothstep(.38,.86,w);
 c.rgb+=g.w*c.a;
 gl_FragColor=c;
}`;

/** Puts meshes on a canvas. `opaque` canvases hide the page behind them; the others float on it. */
export class Painter {
  constructor(canvas, { opaque = false } = {}) {
    this.canvas = canvas;
    const wants = { alpha: !opaque, antialias: true, premultipliedAlpha: true, powerPreference: 'low-power', preserveDrawingBuffer: false };
    const gl = this.gl = canvas.getContext('webgl2', wants) || canvas.getContext('webgl', wants);
    if (!gl) throw new Error('WebGL is not available');
    this.two = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
    if (!this.two) gl.getExtension('OES_element_index_uint');
    this.setup();
    this.lost = false;
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.setup(); this.lost = false; });
  }
  setup() {
    const gl = this.gl;
    this.program = build(gl, VERTEX, FRAGMENT, ['p', 'c'], ['s']);
    this.vertices = gl.createBuffer(); this.indices = gl.createBuffer();
    this.vsize = this.isize = 0; this.target = null; this.lensProgram = null;
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.clearColor(0, 0, 0, 0);
  }
  /** Matches the canvas to its size on the page. Returns true when it changed. */
  resize(w, h, dpr) {
    const pw = Math.max(1, Math.round(w * dpr)), ph = Math.max(1, Math.round(h * dpr));
    this.w = w; this.h = h; this.dpr = dpr;
    if (this.canvas.width === pw && this.canvas.height === ph) return false;
    this.canvas.width = pw; this.canvas.height = ph;
    return true;
  }
  draw(mesh, lens = null) {
    const gl = this.gl;
    if (this.lost || gl.isContextLost()) return;
    const W = this.canvas.width, H = this.canvas.height;
    const useLens = this.two && lens && (lens.blur > .3 || lens.vignette > 0 || lens.glitch > 0 || lens.flash > 0) && this.prepareTarget(W, H);
    gl.bindFramebuffer(gl.FRAMEBUFFER, useLens ? this.target.multi : null);
    gl.viewport(0, 0, W, H); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.program.id);
    gl.uniform2f(this.program.s, 2 / this.w, 2 / this.h);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vertices);
    const bytes = mesh.nv * 12;
    if (bytes > this.vsize) { this.vsize = Math.max(bytes, mesh.bytes.byteLength); gl.bufferData(gl.ARRAY_BUFFER, this.vsize, gl.DYNAMIC_DRAW); }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Uint8Array(mesh.bytes, 0, bytes));
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.indices);
    if (mesh.ni * 4 > this.isize) { this.isize = mesh.index.byteLength; gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, this.isize, gl.DYNAMIC_DRAW); }
    gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, mesh.index.subarray(0, mesh.ni));
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 12, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, 12, 8);
    gl.drawElements(gl.TRIANGLES, mesh.ni, gl.UNSIGNED_INT, 0);
    if (!useLens) return;
    const t = this.target;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, t.multi); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, t.flat);
    gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.clear(gl.COLOR_BUFFER_BIT);
    const p = this.lensProgram || (this.lensProgram = build(gl, LENS_VERTEX, LENS_FRAGMENT, ['p'], ['t', 'r', 'l', 'g']));
    gl.useProgram(p.id); gl.disableVertexAttribArray(1);
    if (!this.plane) { this.plane = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.plane); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.plane); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t.texture);
    gl.uniform1i(p.t, 0); gl.uniform2f(p.r, W, H);
    gl.uniform4f(p.l, lens.focus, lens.band, lens.blur * this.dpr, lens.vignette);
    gl.uniform4f(p.g, lens.glitch, lens.split, lens.time, lens.flash);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  prepareTarget(W, H) {
    const gl = this.gl;
    if (this.target && this.target.W === W && this.target.H === H) return true;
    if (this.failed) return false;
    this.freeTarget();
    const multi = gl.createFramebuffer(), store = gl.createRenderbuffer(), flat = gl.createFramebuffer(), texture = gl.createTexture();
    gl.bindRenderbuffer(gl.RENDERBUFFER, store);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), gl.RGBA8, W, H);
    gl.bindFramebuffer(gl.FRAMEBUFFER, multi); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, store);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, flat); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    const okFlat = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.target = { multi, store, flat, texture, W, H };
    if (!ok || !okFlat) { this.failed = true; this.freeTarget(); return false; }
    return true;
  }
  freeTarget() {
    if (!this.target) return;
    const gl = this.gl, t = this.target;
    gl.deleteFramebuffer(t.multi); gl.deleteFramebuffer(t.flat); gl.deleteRenderbuffer(t.store); gl.deleteTexture(t.texture);
    this.target = null;
  }
  dispose() { this.freeTarget(); const lose = this.gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); this.lost = true; }
}

function build(gl, vertex, fragment, attributes, uniforms) {
  const id = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(id, s);
  }
  attributes.forEach((name, i) => gl.bindAttribLocation(id, i, name));
  gl.linkProgram(id);
  const out = { id };
  for (const u of uniforms) out[u] = gl.getUniformLocation(id, u);
  return out;
}

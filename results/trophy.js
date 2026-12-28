// Draws the IDL trophy in WebGL2 by following light through it: crystal slab, volt plate, black base.
// Same shape, light, glass and shimmer as the render in Figma, fast enough to turn live.
// Also draws the points of light that float round it.
const { hypot, sin, cos, PI, exp, log2, max: most, min: least } = Math;
const clip = v => least(1, most(0, v));
const N3 = v => { const l = hypot(...v); return v.map(x => x / l); }, dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add3 = (a, b, k = 1) => a.map((x, i) => x + b[i] * k);

// ── Shape: three solids, each a list of planes [normal, distance] ──
const meet = (A, B, C) => add3(add3(cross3(B, C).map(x => x * A[3]), cross3(C, A), B[3]), cross3(A, B), C[3]).map(x => x / dot3(A, cross3(B, C)));
const chamfer = (A, B, ref, c) => { const n = N3(add3(A.slice(0, 3), B.slice(0, 3))); return [...n, dot3(n, meet(A, B, ref)) - c]; };
function block(y0, y1, wb, wt, db, dt, ch, top) {          // tapered block: half width and depth at the bottom and top
  const h = y1 - y0, sx = N3([h, wb - wt, 0]), sz = N3([0, db - dt, h]);
  const R = [...sx, dot3(sx, [wb, y0, 0])], L = [-sx[0], sx[1], 0, R[3]], F = [...sz, dot3(sz, [0, y0, db])], K = [0, sz[1], -sz[2], F[3]];
  const T = top || [0, 1, 0, y1], B = [0, -1, 0, -y0], mid = [0, 1, 0, (y0 + y1) / 2], X = [1, 0, 0, 0], Z = [0, 0, 1, 0];
  return [F, R, L, K, T, B, chamfer(R, F, mid, ch), chamfer(L, F, mid, ch), chamfer(R, K, mid, ch), chamfer(L, K, mid, ch),
    chamfer(T, R, Z, ch), chamfer(T, L, Z, ch), chamfer(T, F, X, ch), chamfer(T, K, X, ch)];
}
const cut = (n, p) => [...n, dot3(n, p)];
const SLAB = block(.70, 3.30, .33, .50, .20, .27, .045, cut(N3([-.42, 1, .10]), [0, 3.12, 0]));
SLAB.push(cut(N3([.30, -.13, 1]), [.02, 1.50, .226]), cut(N3([-.45, .10, -1]), [-.05, 1.9, -.20]));   // the long cuts, front and back
const PLATE = block(.60, .695, .47, .44, .33, .30, .018), BASE = block(.06, .595, .60, .54, .43, .37, .028);
const glsl = (name, p) => `const vec4 ${name}[${p.length}] = vec4[](${p.map(v => `vec4(${v.map(x => x.toFixed(6))})`)});
void hit${name}(vec3 ro, vec3 rd, inout float t, inout vec3 n, inout int id, inout int face, int me){
  float a = -1e9, b = 1e9; vec3 na = vec3(0.); int fa = 0;
  for (int i = 0; i < ${p.length}; i++) {
    float dn = dot(${name}[i].xyz, rd), q = ${name}[i].w - dot(${name}[i].xyz, ro);
    if (abs(dn) < 1e-6) { if (q < 0.) return; continue; }
    float k = q / dn; if (dn < 0.) { if (k > a) { a = k; na = ${name}[i].xyz; fa = i; } } else b = min(b, k);
  }
  if (a < b && a > 1e-4 && a < t) { t = a; n = na; id = me; face = fa; }
}`;

const TROPHY_VERT = `#version 300 es
in vec2 at; void main(){ gl_Position = vec4(at, 0., 1.); }`;
const TROPHY_FRAG = `#version 300 es
precision highp float;
#define GRAIN 2200.              // higher = finer shimmer
uniform vec3 seat;               // centre in device px, device px per scene height
uniform mat3 turn; uniform sampler2D ink; uniform float lod; uniform int rays; uniform float tick;
out vec4 color;
${glsl('SLAB', SLAB)}
${glsl('PLATE', PLATE)}
${glsl('BASE', BASE)}
float panel(vec3 d, vec3 c, vec3 up, vec2 size, float soft){
  c = normalize(c); float f = dot(d, c); if (f <= 0.) return 0.;
  vec3 r = normalize(cross(up, c)), p = d / f; vec2 q = abs(vec2(dot(p, r), dot(p, cross(c, r))));
  return smoothstep(size.x + soft, size.x - soft, q.x) * smoothstep(size.y + soft, size.y - soft, q.y);
}
vec3 studio(vec3 d, float blur){                                              // the light stays put, only the trophy turns
  vec3 c = mix(vec3(.020, .050, .066), vec3(.05, .10, .125), smoothstep(-.3, .9, d.y));
  c += vec3(1., 1., .97) * 3.6 * panel(d, vec3(-1., .35, .55), vec3(0., 1., 0.), vec2(.30, 1.1), .06 + blur);
  c += vec3(.86, .96, 1.) * 2.8 * panel(d, vec3(1., .30, .10), vec3(0., 1., 0.), vec2(.20, 1.2), .05 + blur);
  c += vec3(2.2) * panel(d, vec3(-.1, 1., .25), vec3(0., 0., 1.), vec2(.8, .35), .10 + blur);
  c += vec3(.80, .92, .95) * 1.05 * panel(d, vec3(-.35, .18, -1.), vec3(0., 1., 0.), vec2(.36, 1.), .14 + blur);
  c += vec3(.75, .90, .10) * .55 * panel(d, vec3(.45, -.05, -1.), vec3(0., 1., 0.), vec2(.12, .8), .10 + blur);
  c += vec3(.55, .68, .02) * .9 * smoothstep(-.05, -.7, d.y);
  return min(c, vec3(4.));
}
float stamp(vec2 uv, float side){ return any(greaterThan(abs(uv - .5), vec2(.499))) ? 0. : textureLod(ink, vec2((uv.x + side) * .5, uv.y), lod).r; }
vec3 square;                                                                  // how much the light just returned varies, for the shimmer
vec3 solid(vec3 p, vec3 rd, vec3 n, int id, int face){                        // the plate and the base
  vec3 r = reflect(rd, n);
  if (id == 2) { vec3 v = vec3(.80, .93, .10) * studio(turn * r, .16); square = v * v; return v; }
  float F = .05 + .95 * pow(1. + dot(n, rd), 5.);
  vec3 v = studio(turn * r, .12) * 1.1, c = F * v + vec3(.007, .013, .017) * .5;
  square = F * F / (F + .05) * v * v;
  return face == 0 ? mix(c, vec3(.92, .97, .90), stamp(vec2(p.x, p.y - .30) / .90 + .5, 1.)) : c;
}
vec3 outside(vec3 ro, vec3 rd){                                               // what light leaving the crystal meets
  float t = 1e8; vec3 n; int id = 0, face = 0;
  if (rd.y < 0.) { hitPLATE(ro, rd, t, n, id, face, 2); if (id == 0) hitBASE(ro, rd, t, n, id, face, 3); }
  if (id > 0) return solid(ro + rd * t, rd, n, id, face);
  vec3 v = studio(turn * rd, 0.); square = v * v; return v;
}
float fresnel(float c, float k, float e){ float a = (e * c - k) / (e * c + k), b = (c - e * k) / (c + e * k); return .5 * (a * a + b * b); }
// Where a face shows only a weak reflection of a bright light, the glass shimmers. grain = one random number per pixel.
vec4 finish(vec3 c, vec3 m, float grain){
  c = max(c + sqrt(max(m - c * c, 0.) / GRAIN) * grain, 0.) * 1.08;
  return vec4(pow(clamp((c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14), 0., 1.), vec3(1. / 2.2)), 1.);
}
vec4 look(vec2 at, float grain){
  vec2 uv = (at - seat.xy) / seat.z;
  vec3 ro = vec3(0., 3.6, 14.), f = normalize(vec3(0., 1.64, 0.) - ro), r = normalize(cross(f, vec3(0., 1., 0.)));
  vec3 rd = normalize(f * 3.85 + r * uv.x + cross(r, f) * uv.y) * turn;
  ro = (ro - vec3(0., 1.64, 0.)) * turn + vec3(0., 1.64, 0.);
  float t = 1e8; vec3 n; int id = 0, face = 0;
  hitSLAB(ro, rd, t, n, id, face, 1); hitPLATE(ro, rd, t, n, id, face, 2); hitBASE(ro, rd, t, n, id, face, 3);
  if (id == 0) return vec4(0.);
  vec3 p = ro + rd * t;
  if (id > 1) { vec3 v = solid(p, rd, n, id, face); return finish(v, square, grain); }
  vec3 L = vec3(0.), w = vec3(1.), m = vec3(0.), a = vec3(1.), v; float odds = 1.;  // w = odds of the path × what the glass lets through (a)
  float mark = face == 0 ? stamp(vec2(p.x + .01, p.y - 2.70) / .68 + .5, 0.) : 0.;
  L += mark * vec3(.006, .020, .028); w *= 1. - mark; odds *= 1. - mark;
  float c = -dot(n, rd), k = sqrt(1. - (1. - c * c) / 2.3104), F = fresnel(c, k, 1. / 1.52);
  v = outside(p + n * 2e-4, reflect(rd, n)); L += w * F * v; m += odds * F * square; w *= 1. - F; odds *= 1. - F;
  rd = normalize(rd / 1.52 + (c / 1.52 - k) * n);
  for (int i = 0; i < 9; i++) {                                               // inside: each face lets some light out and keeps the rest
    float b = 1e9; int fb = 0;
    for (int j = 0; j < ${SLAB.length}; j++) { float dn = dot(SLAB[j].xyz, rd); if (dn > 1e-6) { float q = (SLAB[j].w - dot(SLAB[j].xyz, p)) / dn; if (q > 1e-4 && q < b) { b = q; fb = j; } } }
    if (b > 1e8) break;
    vec3 q = p + rd * b; n = SLAB[fb].xyz;
    vec3 pass = exp(-mix(vec3(.30, .10, 1.55), vec3(.12, .05, .09), smoothstep(.7, 2.3, clamp((p.y + q.y) * .5, .7, 3.2))) * b);
    w *= pass; a *= pass;
    p = q;
    if (fb == 0) { mark = stamp(vec2(p.x + .01, p.y - 2.70) / .68 + .5, 0.); L += w * mark * vec3(.006, .020, .028); w *= 1. - mark; odds *= 1. - mark; }
    c = dot(n, rd); float kk = 1. - 2.3104 * (1. - c * c);
    if (kk > 0.) {
      k = sqrt(kk); F = fresnel(c, k, 1.52);
      v = outside(p + n * 2e-4, normalize(1.52 * rd - (1.52 * c - k) * n)); L += w * (1. - F) * v; m += odds * (1. - F) * a * a * square; w *= F; odds *= F;
    }
    rd = reflect(rd, n); p -= n * 2e-4;
    if (max(w.r, max(w.g, w.b)) < .015) break;
  }
  v = studio(turn * rd, .3); L += w * v; m += odds * a * a * v * v;           // whatever is still inside
  return finish(L, m, grain);
}
float dice(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
void main(){
  vec2 f = gl_FragCoord.xy, r = vec2(dice(vec3(f, tick)), dice(vec3(f, tick + 57.)));
  float grain = sqrt(-2. * log(mix(1e-4, 1., r.x))) * cos(6.2832 * r.y);
  color = vec4(0.);
  for (int i = 0; i < rays; i++) color += look(f + fract(vec2(.7549, .5698) * float(i) + vec2(.25, .5)) - .5, grain);
  color /= float(rays);
}`;

const LIGHT_VERT = `#version 300 es
in vec4 spot; in vec4 tint; uniform vec3 screen; out vec4 v; out float r;
void main(){                                                                  // spot: x, y in px · radius · glow size
  gl_Position = vec4(spot.xy * screen.z / screen.xy * 2. - 1., 0., 1.); gl_Position.y *= -1.;
  gl_PointSize = spot.w * 2. * screen.z; v = tint; r = spot.z;
}`;
const LIGHT_FRAG = `#version 300 es
precision highp float; in vec4 v; in float r; out vec4 color;
void main(){
  float d = length(gl_PointCoord - .5) * 2. * v.a, a = r * r;                 // a round point with a soft halo, nothing else
  float s = smoothstep(r + .15, r - .15, d) + 1.5 * (1. - exp(-a / 1.62)) * exp(-d * d / 1.62) + 2.4 * (1. - exp(-a / 13.5)) * exp(-d * d / 13.5);
  // The canvas is see-through, so light needs alpha: browsers drop colour that is brighter than its alpha.
  // That alpha hides a little of the dark page behind, which the first factor gives back.
  vec3 c = min(v.rgb * s * smoothstep(v.a, v.a * .7, d) * vec3(1.03, 1.08, 1.11), 1.);
  color = vec4(c, max(c.r, max(c.g, c.b)));
}`;

// ── Points of light: the same 84 as in Figma, three copies of each a third of a turn apart ──
// distance from the middle, height, start angle, twinkle start, twinkles, wobble, radius, colour
const LIGHT_COLOURS = [[.886, .957, .588], [.745, .878, .925], [1, 1, 1]];
const POINTS = [[55.44,0.0,0.4189,1.483,1,4.529,0.377,2],[86.46,-46.0,0.8378,0.566,1,2.522,0.447,2],[37.19,46.0,1.2566,5.029,1,1.394,0.386,1],[65.42,-69.0,1.6755,1.738,2,5.193,0.66,2],[97.41,23.0,0.0838,1.644,1,5.206,0.429,2],[45.96,-23.0,0.5027,5.029,2,1.035,0.346,0],[75.78,69.0,0.9215,5.45,2,0.545,0.397,2],[108.6,-80.5,1.3404,4.22,2,1.117,0.66,2],[32.03,11.5,1.7593,2.976,1,5.932,0.431,1],[58.72,-34.5,0.1676,5.92,2,0.045,0.347,2],[90.08,57.5,0.5864,4.429,2,5.326,0.381,2],[40.01,-57.5,1.0053,2.601,2,2.707,0.66,0],[68.83,34.5,1.4242,1.014,2,1.631,0.428,2],[101.11,-11.5,1.8431,0.509,3,3.933,1.0,2],[49.06,80.5,0.2513,1.762,3,4.402,0.323,1],[79.31,-86.25,0.6702,4.233,1,2.592,0.66,2],[112.38,5.75,1.0891,1.273,3,1.735,0.357,2],[34.51,-40.25,1.508,4.693,2,3.984,0.332,0],[62.05,51.75,1.9268,2.033,1,4.447,0.344,2],[93.73,-63.25,0.3351,3.658,2,0.767,0.66,2],[42.94,28.75,0.754,5.872,2,2.883,0.307,1],[72.29,-17.25,1.1729,4.381,2,4.615,0.454,2],[104.84,74.75,1.5917,0.114,2,2.02,0.324,2],[52.22,-74.75,2.0106,4.096,1,1.843,0.66,0],[82.87,17.25,0.0168,1.203,3,1.834,0.34,2],[116.18,-28.75,0.4356,3.762,2,2.081,0.302,2],[30.57,63.25,0.8545,0.281,2,2.293,0.429,1],[56.53,-51.75,1.2734,6.265,1,2.759,1.0,2],[87.66,40.25,1.6923,1.302,2,0.714,0.31,2],[38.12,-5.75,0.1005,4.631,2,3.809,0.387,0],[66.55,86.25,0.5194,3.661,2,6.265,0.32,2],[98.64,-89.12,0.9383,3.325,3,4.092,0.66,2],[46.98,2.88,1.3572,1.258,2,1.519,0.366,1],[76.95,-43.12,1.776,0.232,3,2.785,0.404,2],[109.86,48.88,0.1843,2.688,2,3.131,0.305,2],[32.83,-66.12,0.6032,1.598,2,3.301,0.66,0],[59.82,25.88,1.0221,4.853,3,5.462,0.323,2],[91.3,-20.12,1.4409,0.322,2,3.55,0.458,2],[40.98,71.88,1.8598,2.532,1,3.104,0.315,1],[69.98,-77.62,0.2681,1.325,2,2.114,0.66,2],[102.36,14.38,0.687,4.127,2,5.117,0.384,2],[50.1,-31.62,1.1058,4.114,2,2.126,1.0,0],[80.49,60.38,1.5247,2.464,3,0.467,0.455,2],[113.64,-54.62,1.9436,6.043,2,0.28,0.66,2],[35.39,37.38,0.3519,5.648,2,4.816,0.343,1],[63.17,-8.62,0.7707,5.38,2,4.32,0.374,2],[94.96,83.38,1.1896,2.967,3,5.825,0.335,2],[43.94,-83.38,1.6085,0.021,2,0.082,0.66,0],[73.45,8.62,2.0274,5.507,1,2.486,0.423,2],[106.09,-37.38,0.0335,2.394,2,3.458,0.441,2],[53.29,54.62,0.4524,1.267,2,5.14,0.39,1],[84.06,-60.38,0.8713,4.928,3,0.166,0.66,2],[117.45,31.62,1.2901,0.215,1,3.07,0.438,2],[31.28,-14.38,1.709,3.821,2,0.26,0.313,0],[57.62,77.62,0.1173,5.523,1,1.865,0.356,2],[88.87,-71.88,0.5362,0.47,3,2.394,1.0,2],[39.06,20.12,0.955,4.947,2,2.441,0.421,1],[67.69,-25.88,1.3739,5.375,3,0.597,0.318,2],[99.88,66.12,1.7928,3.902,2,3.218,0.369,2],[48.02,-48.88,0.2011,5.39,3,0.42,0.66,0],[78.13,43.12,0.6199,5.538,2,4.0,0.449,2],[111.12,-2.88,1.0388,3.008,1,5.014,0.327,2],[33.66,89.12,1.4577,5.493,2,4.438,0.352,1],[60.93,-90.56,1.8766,5.402,2,3.403,0.66,2],[92.51,1.44,0.2848,5.68,2,0.035,0.35,2],[41.95,-44.56,0.7037,3.424,3,4.937,0.396,0],[71.13,47.44,1.1226,3.307,2,2.582,0.347,2],[103.6,-67.56,1.5415,1.44,2,6.191,0.66,2],[51.16,24.44,1.9604,3.938,1,3.828,0.35,1],[81.68,-21.56,0.3686,5.735,3,4.914,1.0,2],[114.91,70.44,0.7875,3.571,3,3.85,0.371,2],[36.28,-79.06,1.2064,0.884,2,6.191,0.66,0],[64.29,12.94,1.6253,2.137,3,0.518,0.323,2],[96.18,-33.06,2.0441,5.083,2,1.792,0.45,2],[44.95,58.94,0.0503,1.241,2,4.239,0.441,1],[74.61,-56.06,0.4691,0.484,2,2.07,0.66,2],[107.34,35.94,0.888,2.337,2,1.888,0.304,2],[54.36,-10.06,1.3069,0.126,1,5.031,0.429,0],[85.26,81.94,1.7258,5.99,2,1.145,0.458,2],[118.72,-84.81,0.134,4.153,1,4.774,0.66,2],[30.16,7.19,0.5529,6.085,1,1.08,0.377,1],[55.8,-38.81,0.9718,5.569,2,3.88,0.433,2],[86.86,53.19,1.3907,1.903,3,5.533,0.338,2],[37.5,-61.81,1.8096,3.078,2,1.945,1.0,0]].map(([r, y, a, t, m, p, s, c]) => ({ r, y, a, t, m, p, s, c: LIGHT_COLOURS[c] }));

function createTrophy(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, premultipliedAlpha: true });
  if (!gl) return null;
  let body, light, inkSource, tri, dots, view = { w: 1, h: 1, x: 0, y: 0, k: 1 };
  const data = new Float32Array(POINTS.length * 3 * 8);

  function program(vert, frag, inputs, names) {
    const prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]]) {
      const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(sh));
      gl.attachShader(prog, sh);
    }
    inputs.forEach((n, i) => gl.bindAttribLocation(prog, i, n)); gl.linkProgram(prog);
    return { prog, ...Object.fromEntries(names.map(n => [n, gl.getUniformLocation(prog, n)])) };
  }
  function init() {
    body = program(TROPHY_VERT, TROPHY_FRAG, ['at'], ['seat', 'turn', 'ink', 'lod', 'rays', 'tick']);
    light = program(LIGHT_VERT, LIGHT_FRAG, ['spot', 'tint'], ['screen']);
    tri = gl.createVertexArray(); gl.bindVertexArray(tri); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    dots = gl.createVertexArray(); gl.bindVertexArray(dots); dots.buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, dots.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
    for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); }
    gl.enable(gl.BLEND);
    if (inkSource) paint();
  }
  function paint() {                                       // IDL's logo on the crystal, 1ST on the base
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, inkSource); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE);
  }
  init();
  return {
    async load(logoPaths, label, font) {
      await document.fonts.load(font);
      const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 2048; c.height = 1024;
      g.fillRect(0, 0, 2048, 1024); g.fillStyle = '#fff';
      g.save(); g.translate(20, 369); g.scale(41, 41); for (const d of logoPaths) g.fill(new Path2D(d)); g.restore();
      g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, 1536, 520);
      inkSource = c; paint();
    },
    restore: init,
    // how long one picture takes, in ms, waiting until the graphics chip is really done
    time(draw) { const from = performance.now(); draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); return performance.now() - from; },
    // x, y = centre of the trophy in the canvas, in px · k = device px per px
    resize(w, h, x, y, k) { canvas.width = Math.round(w * k); canvas.height = Math.round(h * k); view = { w: canvas.width, h: canvas.height, x, y, k }; },
    // yaw in radians · swirl = where the points of light are, 1 = a third of a turn · rays = how finely it is drawn
    draw({ yaw, swirl, rays }) {
      gl.viewport(0, 0, view.w, view.h); gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      if (!inkSource) return;
      // points: behind first, then the trophy, then in front
      let back = 0, front = POINTS.length * 3;
      for (const p of POINTS) for (let i = 0; i < 3; i++) {
        const a = p.a + (i + swirl) * 2 * PI / 3, z = sin(a);
        const x = p.r * cos(a), y = p.y + z * p.r * .14 + 2.5 * sin(3 * a + p.p);
        const catchLight = (.5 + .5 * cos(3 * p.m * a + p.t)) ** 3;
        const edge = exp(-(((x / 92) ** 2 + (y / 84) ** 2) ** 1.6)) * clip((y + 96) / 14) * clip((104 - y) / 14);
        const b = (.24 + .76 * catchLight) * (.66 + .34 * z) * clip(edge * 1.25), r = p.s * (1 + .25 * z) * (.55 + .75 * catchLight) + .05, glow = r + 8;   // + .05: the render in Figma draws every point that much larger
        data.set([view.x + x, view.y + y, r, glow, ...p.c.map(v => v * b), glow], (z <= 0 ? back++ : --front) * 8);
      }
      gl.useProgram(light.prog); gl.bindVertexArray(dots); gl.bindBuffer(gl.ARRAY_BUFFER, dots.buffer); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
      gl.uniform3f(light.screen, view.w, view.h, view.k); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArrays(gl.POINTS, 0, back);

      const cx = view.x * view.k, cy = view.h - view.y * view.k, scale = 148 * view.k, half = scale * .52;
      gl.useProgram(body.prog); gl.bindVertexArray(tri); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.SCISSOR_TEST);
      gl.scissor(Math.floor(cx - half * .72), Math.floor(cy - half), Math.ceil(half * 1.44), Math.ceil(half * 2));
      gl.uniform3f(body.seat, cx, cy, scale); gl.uniform1i(body.rays, rays); gl.uniform1f(body.tick, Math.floor(swirl * 96) % 960);   // new grain 16 times a second, as in Figma
      gl.uniform1f(body.lod, most(0, log2(1506 / (.275 * scale)) - 1.4));
      gl.uniformMatrix3fv(body.turn, false, [cos(yaw), 0, sin(yaw), 0, 1, 0, -sin(yaw), 0, cos(yaw)]);
      gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST);

      gl.useProgram(light.prog); gl.bindVertexArray(dots); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArrays(gl.POINTS, front, data.length / 8 - front);
    },
  };
}
const IDL_MARK = ['M21.5403 2.98103L22.5399 0H18.0297L17.03 2.98103H21.5403Z', 'M23.6475 4.03125H16.6802L15.6985 6.95618H23.652L23.6475 4.03125Z', 'M6.16289 1.98698L6.62513 1.9881V1.98698V0H0V1.98698H6.16289Z', 'M6.63074 2.98159H6.62513L0 2.98047V6.95555H5.29899L6.62962 2.98159H6.63074Z', 'M11.8041 2.97766L15.9777 2.98215C15.9688 1.334 14.6247 0 12.9653 0H8.68168L8.01636 1.99035L12.135 1.99483L11.8041 2.97879V2.97766Z', 'M11.4698 3.97198L11.8007 2.98803L7.68318 2.98242L6.35254 6.95638H12.0005C13.2974 6.95638 14.4497 6.33818 15.1745 5.3834C15.4875 4.9694 15.7231 4.49369 15.8555 3.97759L11.4709 3.97198H11.4698Z'];

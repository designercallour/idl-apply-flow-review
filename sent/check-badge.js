// Draws the steel badge with the check in WebGL2. Same badge as Payment complete.
// Units are Figma px, y goes down, z comes towards the viewer. z = 0 is the screen and maps 1:1.
const STUDIO = `// A dark studio: one large softbox up left, a thin strip light on the right. Flat faces mirror them, so light slides over the metal as it turns.
float studio(vec3 p, vec3 r, float rough){
  float up = .5 - .5 * r.y, base = mix(.10, .42, up * up);
  if (r.z <= .02) return base * .6;
  vec2 s = p.xy + r.xy / r.z * 260.;
  float q = dot(s, vec2(.72, .69)), w = 14. + rough * 90.;
  float key = smoothstep(-190. - w, -190. + w, q) - smoothstep(-74. - w, -74. + w, q);
  float rim = smoothstep(150. - w, 150. + w, q) - smoothstep(196. - w, 196. + w, q);
  return base + key * 1.05 + rim * .55;
}
`;
const BADGE_VERT = `#version 300 es
in vec2 at; void main(){ gl_Position = vec4(at, 0., 1.); }`;
const BADGE_FRAG = `#version 300 es
precision highp float;
uniform vec3 screen;             // canvas height in device px, device px per Figma px, eye distance
uniform vec2 seat;               // where the badge rests
uniform vec3 pos; uniform mat3 turn;
out vec4 color;

float hex(vec2 p, float r){                          // pointy-top hexagon, r = centre to flat side
  p = abs(p.yx); const vec3 k = vec3(-.8660254, .5, .5773503);
  p -= 2. * min(dot(k.xy, p), 0.) * k.xy;
  p -= vec2(clamp(p.x, -k.z * r, k.z * r), r);
  return length(p) * sign(p.y);
}
float ring(vec2 p){ return hex(p, 36.5) + 36.5; }       // 0 in the middle, 36.5 on the outline
float bar(vec2 p, vec2 a, vec2 b, float w){          // square-ended stroke
  float l = length(b - a); vec2 d = (b - a) / l; p -= (a + b) * .5;
  vec2 q = abs(vec2(dot(p, d), dot(p, vec2(-d.y, d.x)))) - vec2(l * .5, w);
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.);
}
float check(vec2 p){ return min(bar(p, vec2(-13.52, .8), vec2(-4.36, 9.97), 1.5), bar(p, vec2(-6.7, 9.97), vec2(13.3, -10.03), 1.5)); }
float slab(float d2, float z, float h, float r){ vec2 w = vec2(d2 + r, abs(z) - h + r); return min(max(w.x, w.y), 0.) + length(max(w, 0.)) - r; }
float carve(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return max(a, b) + h * h * k * .25; }
float map(vec3 p){
  float side = abs(p.z), o = ring(p.xy);
  float d = slab(o - 36.5, p.z, 5., 1.3);
  if (d > 6.) return d;
  d = carve(d, -carve(o - 31.4 + (5. - side) * .55, 2.4 - side, 1.6), 1.4);          // sunken panel with sloped walls
  if (p.z > 0.) d = min(d, slab(check(p.xy), p.z - 3., 1.7, .55));
  return d;
}
vec3 normal(vec3 p){ vec2 e = vec2(.2, -.2); return normalize(e.xyy * map(p + e.xyy) + e.yyx * map(p + e.yyx) + e.yxy * map(p + e.yxy) + e.xxx * map(p + e.xxx)); }
${STUDIO}vec4 look(vec2 at){
  vec2 px = vec2(at.x, screen.x - at.y) / screen.y - seat;
  vec3 eye = vec3(0., 0., screen.z), dir = normalize(vec3(px, 0.) - eye);
  // shadow on the screen behind: tight and dark when it sits, wide and faint when it is high
  float high = max(pos.z - 5., 0.), wide = 7. + high * .32;
  vec2 sq = px - pos.xy - vec2(high * .16, 7. + high * .42);
  float cover = max(length(turn[0].xy), .3);
  float dark = .62 / (1. + high * .022) * (1. - smoothstep(-wide, wide * 1.25, hex(vec2(sq.x / cover, sq.y), 34.)));
  vec4 back = vec4(0., 0., 0., dark);

  vec3 ro = (eye - pos) * turn, rd = dir * turn;                             // the ray, seen from the badge
  float b = dot(ro, rd), c = dot(ro, ro) - 1900., disc = b * b - c;
  if (disc < 0.) return back;
  float t = -b - sqrt(disc), end = -b + sqrt(disc), near = 1e3, best = t, pixel = 1. / screen.y;
  bool hit = false;
  for (int i = 0; i < 64; i++) {
    float d = map(ro + rd * t);
    if (d < near) { near = d; best = t; }
    if (d < .012) { hit = true; break; }
    t += d * .85; if (t > end) break;
  }
  float solid = hit ? 1. : 1. - smoothstep(0., pixel * 1.1, near);            // soft silhouette
  if (solid <= 0.) return back;
  vec3 p = ro + rd * best, n = normal(p);
  float side = abs(p.z), o = ring(p.xy), rough = .32, glaze = 0.;
  float slope = p.y / 84. + .5;
  vec3 metal = mix(vec3(.13, .34, .54), vec3(.05, .14, .23), slope);         // Figma's steel: #4E7A98 down to #1C3244
  metal = mix(metal, mix(vec3(.035, .105, .18), vec3(.09, .235, .37), slope), smoothstep(4.9, 3., side) * smoothstep(33., 31., o));
  if (p.z > 0. && side < 4.3) metal *= 1. + .28 * smoothstep(.3, -.3, o - 21.5);      // Figma's lighter inner hexagon
  vec3 body = metal * .20;
  if (p.z > 0. && check(p.xy) < .3 && side > 2.95) { metal = vec3(.02, .03, 0.); body = vec3(.42, .66, .0); glaze = 1.; rough = .12; }
  vec3 wp = turn * p + pos, wn = turn * n, wr = reflect(dir, wn), sun = normalize(vec3(-.5, -.62, .72));
  float shade = 0.; for (int i = 1; i <= 4; i++) { float h = float(i) * .8; shade += max(0., h - map(p + n * h)) / h; }
  shade = clamp(1. - shade * .30, 0., 1.);
  vec3 so = sun * turn; float lit = 1., st = .25;
  for (int i = 0; i < 12; i++) { float d = map(p + n * .05 + so * st); lit = min(lit, 5. * d / st); st += clamp(d, .15, 1.2); if (lit < .01) break; }
  lit = clamp(lit, 0., 1.);
  float diff = max(dot(wn, sun), 0.) * lit, light = studio(wp, wr, rough);
  float edge = pow(1. - max(dot(wn, -dir), 0.), 5.);
  vec3 col = body * (.42 * shade + 1.05 * diff) + metal * light * mix(.45, 1., lit) * shade * 1.55 + (.012 * glaze + edge * .35) * light * shade;
  col = mix(col, 1. - exp(-(col - .6) / .4) * .4, step(.6, col));             // soft highlights
  vec3 srgb = pow(clamp(col, 0., 1.), vec3(1. / 2.2));
  return vec4(srgb * solid, solid + dark * (1. - solid));
}
// At rest it is small, so every pixel looks four times: thin bevels stay clean. In the air it is large and moving, once is enough.
void main(){
  vec2 f = gl_FragCoord.xy;
  color = (pos.z > 60. ? look(f) : (look(f + vec2(-.125, -.375)) + look(f + vec2(.375, -.125)) + look(f + vec2(.125, .375)) + look(f + vec2(-.375, .125))) * .25);
}`;

function createBadge(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, premultipliedAlpha: true });
  if (!gl) return null;
  const EYE = 620, RAD = Math.PI / 180;
  let U, k = 1;

  function init() {
    const prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, BADGE_VERT], [gl.FRAGMENT_SHADER, BADGE_FRAG]]) {
      const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(sh));
      gl.attachShader(prog, sh);
    }
    gl.bindAttribLocation(prog, 0, 'at'); gl.linkProgram(prog); gl.useProgram(prog);
    U = Object.fromEntries(['screen', 'seat', 'pos', 'turn'].map(n => [n, gl.getUniformLocation(prog, n)]));
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
  init();
  return {
    restore: init,
    // size = the square canvas in Figma px, badge in the middle · ratio = device px per Figma px
    resize(size, ratio) { canvas.width = canvas.height = Math.round(size * ratio); k = canvas.width / size; },
    clear() { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); },
    draw(rx, ry, z) {
      const [a, b] = [rx * RAD, ry * RAD], [sa, ca, sb, cb] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b)], mid = canvas.width / k / 2;
      this.clear(); gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform3f(U.screen, canvas.height, k, EYE); gl.uniform2f(U.seat, mid, mid); gl.uniform3f(U.pos, 0, 0, z + 5);
      gl.uniformMatrix3fv(U.turn, false, [cb, sa * sb, -ca * sb, 0, ca, sa, sb, -sa * cb, ca * cb]);     // turn round y, then x
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}

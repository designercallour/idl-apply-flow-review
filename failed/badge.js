// Draws the metal in WebGL2: IDL's wall of frames, the team's gold badge, and the steel badge.
// Same file as in Payment complete, with a crossed-out card on the steel badge instead of the check.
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
uniform bool gold;               // true = the team's badge, false = the check
uniform float fade;
uniform vec3 pos; uniform mat3 turn; uniform sampler2D crest; uniform float bump;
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
float box(vec2 p, vec2 lo, vec2 hi, float r){ vec2 q = abs(p - (lo + hi) * .5) - (hi - lo) * .5 + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
float check(vec2 p){                                 // Figma's "card off": a card with two windows, a cut, and the line through it
  float card = box(p, vec2(-17.1, -13.8), vec2(16.2, 12.9), 3.3);
  card = max(card, -min(box(p, vec2(-13.8, -10.5), vec2(12.9, -7.2), .1), box(p, vec2(-13.8, -.5), vec2(12.9, 9.5), .1)));
  card = max(card, 1.5 - abs((p.x - p.y) * .7071 - .67));
  return min(card, bar(p, vec2(-17.8, -14.5), vec2(11.8, 15.1), 1.5));
}
float slab(float d2, float z, float h, float r){ vec2 w = vec2(d2 + r, abs(z) - h + r); return min(max(w.x, w.y), 0.) + length(max(w, 0.)) - r; }
float carve(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return max(a, b) + h * h * k * .25; }
float map(vec3 p){
  float side = abs(p.z), o = ring(p.xy);
  float d = slab(o - 36.5, p.z, 5., 1.3);
  if (d > 6.) return d;
  d = carve(d, -carve(o - 31.4 + (5. - side) * .55, 2.4 - side, 1.6), 1.4);          // sunken panel with sloped walls
  if (!gold && p.z > 0.) d = min(d, slab(check(p.xy), p.z - 3., 1.7, .55));
  return d;
}
vec3 normal(vec3 p){ vec2 e = vec2(.2, -.2); return normalize(e.xyy * map(p + e.xyy) + e.yyx * map(p + e.yyx) + e.yxy * map(p + e.yxy) + e.xxx * map(p + e.xxx)); }
float lum(vec2 uv){ return texture(crest, uv).b; }
${STUDIO}vec4 look(vec2 at){
  vec2 px = vec2(at.x, screen.x - at.y) / screen.y - seat;
  vec3 eye = vec3(0., 0., screen.z), dir = normalize(vec3(px, 0.) - eye);
  // shadow on the screen behind: tight and dark when it sits, wide and faint when it is high
  float high = max(pos.z - 5., 0.), wide = (gold ? 4. : 7.) + high * .32;
  vec2 sq = px - pos.xy - vec2(high * .16, (gold ? 2.5 : 7.) + high * .42);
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
  if (!gold && p.z > 0. && side < 4.3) metal *= 1. + .28 * smoothstep(.3, -.3, o - 21.5);      // Figma's lighter inner hexagon
  vec3 body = metal * .20;
  if (!gold && p.z > 0. && check(p.xy) < .3 && side > 2.95) { metal = vec3(.02); body = vec3(.92); glaze = 1.; rough = .12; }
  if (gold) {                                                                // the team's colour all over, its emblem raised on the front
    vec2 uv = p.xy / 54. + .5; float e = 1. / 170.; bool face = p.z > 0. && side < 4.3 && o < 31.;
    vec3 ink = pow(face ? texture(crest, uv).rgb : textureLod(crest, vec2(.5, .06), 5.).rgb, vec3(2.2));
    if (face) n = normalize(n - vec3(lum(uv + vec2(e, 0.)) - lum(uv - vec2(e, 0.)), lum(uv + vec2(0., e)) - lum(uv - vec2(0., e)), 0.) * bump);
    metal = ink * 1.05; body = ink * .26; rough = .2;
  }
  vec3 wp = turn * p + pos, wn = turn * n, wr = reflect(dir, wn), sun = normalize(vec3(-.5, -.62, .72));
  float shade = 0.; for (int i = 1; i <= 4; i++) { float h = float(i) * .8; shade += max(0., h - map(p + n * h)) / h; }
  shade = clamp(1. - shade * .30, 0., 1.);
  vec3 so = sun * turn; float lit = 1., st = .25;
  for (int i = 0; i < 12; i++) { float d = map(p + n * .05 + so * st); lit = min(lit, 5. * d / st); st += clamp(d, .15, 1.2); if (lit < .01) break; }
  lit = clamp(lit, 0., 1.);
  float diff = max(dot(wn, sun), 0.) * lit, light = studio(gold ? wp - vec3(36., 36., 0.) : wp, wr, rough);   // the team sits in the light
  float edge = pow(1. - max(dot(wn, -dir), 0.), 5.);
  vec3 col = body * (.42 * shade + 1.05 * diff) + metal * light * mix(.45, 1., lit) * shade * 1.55 + (.012 * glaze + edge * .35) * light * shade;
  float top = max(col.r, max(col.g, col.b));                                  // soft highlights: held back together, so gold stays gold
  if (top > .6) col = mix(mix(col, 1. - exp(-(col - .6) / .4) * .4, step(.6, col)), col * (1. - .4 * exp(-(top - .6) / .4)) / top, gold ? .55 : 0.);
  vec3 srgb = pow(clamp(col, 0., 1.), vec3(1. / 2.2));
  return vec4(srgb * solid, solid + dark * (1. - solid));
}
// At rest it is small, so every pixel looks four times: thin bevels stay clean. In the air it is large and moving, once is enough.
void main(){
  vec2 f = gl_FragCoord.xy;
  color = fade * (pos.z > 60. ? look(f) : (look(f + vec2(-.125, -.375)) + look(f + vec2(.375, -.125)) + look(f + vec2(.125, .375)) + look(f + vec2(-.375, .125))) * .25);
}`;

// The wall: a honeycomb of steel frames, IDL's logo pressed into every empty floor. Seen straight on, so no 3D search is needed.
const WALL_FRAG = `#version 300 es
precision highp float;
uniform vec3 screen; uniform vec2 seat; uniform float zoom, wave, fade; uniform sampler2D mark; uniform vec2 room;
out vec4 color;
const float A = 42.5;                                 // centre of a frame to the middle of its rim
${STUDIO}
float cell(vec2 p){ p = abs(p); return max(p.x, dot(p, vec2(.5, .8660254))); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }
vec3 look(vec2 at){
  vec2 p = (vec2(at.x, screen.x - at.y) / screen.y - seat) / zoom, r = vec2(2., 3.4641016) * A, h = r * .5;
  vec2 a = mod(p + h, r) - h, b = mod(p, r) - h, g = dot(a, a) < dot(b, b) ? a : b, id = round((p - g) / h), q = abs(g);        // whole numbers, so every pixel of a frame agrees
  float d = cell(g), far = length(p - g);
  vec2 dir = q.x > dot(q, vec2(.5, .8660254)) ? vec2(sign(g.x), 0.) : sign(g) * vec2(.5, .8660254);
  float wall = smoothstep(36.9, 37.7, d) * (1. - smoothstep(39.6, 40.6, d)), floorAt = 1. - smoothstep(36.6, 37.4, d);
  vec3 n = vec3(-dir * wall * 1.1 + dir * .7 * smoothstep(A - .7, A, d), 1.);
  vec2 loose = (vec2(hash(id + .5), hash(id + 7.)) - .5) * .10;               // no two frames hang exactly alike
  float hit = exp(-pow((far - wave) / 40., 2.)) * smoothstep(900., 60., wave) * step(1., wave);
  n = normalize(n + vec3(loose + normalize(p - g + 1e-3) * hit * .42, 0.));
  float shade = mix(1., .30 + .70 * (1. - smoothstep(29., 41., cell(g + vec2(-.5, -.62) * 9.))), floorAt);
  vec2 uv = g / vec2(40., -11.43) + .5; float m = 0., lip = 0., lod = max(0., log2(512. / 40. / (screen.y * zoom)));
  if (all(lessThan(abs(uv - .5), vec2(.6)))) {                                // pressed in: dark, with light on its lower edge
    m = textureLod(mark, uv, lod).a; lip = max(0., textureLod(mark, uv + vec2(.4 / 40., .5 / 11.43), lod).a - m);
    shade *= 1. - .55 * m;
  }
  vec3 metal = mix(vec3(.05, .125, .20), vec3(.014, .042, .07), floorAt);
  float diff = max(dot(n, normalize(vec3(-.5, -.62, .72))), 0.);
  vec3 dirIn = normalize(vec3(p * zoom, -620.));
  return metal * (.10 + .30 * diff + studio(vec3(p * zoom, 0.), reflect(dirIn, n), .3) * (1.15 + hit * 2.2)) * shade + vec3(.02, .05, .075) * lip;
}
void main(){
  vec2 f = gl_FragCoord.xy, s = (vec2(f.x, screen.x - f.y) / screen.y - seat) / room;
  vec3 c = (look(f + vec2(-.125, -.375)) + look(f + vec2(.375, -.125)) + look(f + vec2(.125, .375)) + look(f + vec2(-.375, .125))) * .25;
  float near = fade * (1. - smoothstep(.35, 1., length(s)));                  // falls off into the dark
  color = vec4(pow(c, vec3(1. / 2.2)) * near, near);
}`;

function createBadge(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, premultipliedAlpha: true });
  if (!gl) return null;
  const EYE = 620, RAD = Math.PI / 180;
  let badge, wall, crest, mark, view = { x: 0, y: 0, k: 1, h: 1 };

  function program(frag, names) {
    const prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, BADGE_VERT], [gl.FRAGMENT_SHADER, frag]]) {
      const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(sh));
      gl.attachShader(prog, sh);
    }
    gl.bindAttribLocation(prog, 0, 'at'); gl.linkProgram(prog);
    return { prog, ...Object.fromEntries(names.map(n => [n, gl.getUniformLocation(prog, n)])) };
  }
  function init() {
    badge = program(BADGE_FRAG, ['screen', 'seat', 'pos', 'turn', 'crest', 'bump', 'gold', 'fade']);
    wall = program(WALL_FRAG, ['screen', 'seat', 'zoom', 'wave', 'fade', 'mark', 'room']);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (mark) paint();
  }
  function texture(unit, w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'));
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  }
  function paint() {
    // the logo's own background colour runs on to the badge's edge; its middle 72% is what shows
    texture(0, 512, 512, g => {
      g.drawImage(crest, -100, -108, 712, 712 * 34 / 33);
      const [r, gr, b] = g.getImageData(256, 482, 1, 1).data, blend = g.createRadialGradient(256, 256, 190, 256, 256, 232);
      blend.addColorStop(0, `rgba(${r},${gr},${b},0)`); blend.addColorStop(1, `rgb(${r},${gr},${b})`);
      g.fillStyle = blend; g.fillRect(0, 0, 512, 512);
    });
    texture(1, 512, 512, g => { g.setTransform(1, 0, 0, -1, 0, 512); g.drawImage(mark, 8, 8, 496, 496); });
    gl.useProgram(badge.prog); gl.uniform1i(badge.crest, 0); gl.uniform1f(badge.bump, 1.5);
    gl.useProgram(wall.prog); gl.uniform1i(wall.mark, 1);
  }
  init();
  return {
    async load(crestUrl, markUrl) {
      [crest, mark] = await Promise.all([crestUrl, markUrl].map(async src => { const i = new Image(); i.src = src; await i.decode(); return i; }));
      paint();
    },
    restore: init,
    // x, y = centre of the seat in the canvas · k = device px per Figma px
    resize(w, h, x, y, k) { canvas.width = Math.round(w); canvas.height = Math.round(h); view = { x, y, k, h: canvas.height }; },
    clear() { gl.viewport(0, 0, canvas.width, canvas.height); gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); },
    drawWall(seatY, zoom, wave, fade) {
      if (!mark || fade <= 0) return;
      gl.disable(gl.SCISSOR_TEST); gl.useProgram(wall.prog);
      gl.uniform3f(wall.screen, view.h, view.k, 0); gl.uniform2f(wall.seat, view.x, view.y + seatY); gl.uniform2f(wall.room, view.x * 1.5, view.x * 1.45);
      gl.uniform1f(wall.zoom, zoom); gl.uniform1f(wall.wave, wave); gl.uniform1f(wall.fade, fade);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    // s.y is what the eye sees, so a badge that flies high keeps its place on the screen
    draw(s, seatY, { gold = false, zoom = 1, fade = 1 } = {}) {
      if (!mark || fade <= 0) return;
      const [a, b, c] = [s.rx, s.ry, s.rz].map(d => d * RAD), [sa, ca, sb, cb, sc, cc] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b), Math.sin(c), Math.cos(c)];
      const spin = ([x, y, z]) => { [x, z] = [x * cb + z * sb, -x * sb + z * cb]; [y, z] = [y * ca - z * sa, y * sa + z * ca]; return [x * cc - y * sc, x * sc + y * cc, z]; };
      const z = s.z + (gold ? 1 : 5), far = (EYE - z) / EYE, k = view.k * zoom, x = view.x / zoom, y = (view.y + seatY) / zoom;
      gl.useProgram(badge.prog);
      gl.uniform3f(badge.screen, view.h, k, EYE); gl.uniform2f(badge.seat, x, y); gl.uniform1i(badge.gold, gold); gl.uniform1f(badge.fade, fade);
      gl.uniform3f(badge.pos, 0, s.y / zoom * far, z);
      gl.uniformMatrix3fv(badge.turn, false, [...spin([1, 0, 0]), ...spin([0, 1, 0]), ...spin([0, 0, 1])]);
      // only touch the pixels around the badge and its shadow
      const r = 46 / far + 8, blur = 20 + s.z * .9;
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(Math.floor((x - r - blur) * k), Math.floor(view.h - (y + s.y / zoom + r + blur) * k), Math.ceil((r + blur) * 2 * k), Math.ceil((r + blur) * 2 * k));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}

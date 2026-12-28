// A cloth banner that hangs from a steel bar: the cloth is simulated, then drawn in WebGL2.
// All sizes are in banner units: 1 unit = 1 px at full size, x = 0 is the middle, y runs down.
const BANNER = { w: 232, h: 400, point: 44 };             // point = how far the tip hangs below the corners
const NX = 17, NY = 30;

// ── The cloth: points joined by threads that cannot stretch ───────────────
function createCloth() {
  const n = NX * NY, p = new Float64Array(n * 3), old = new Float64Array(n * 3), links = [];
  const sx = BANNER.w / (NX - 1), sy = BANNER.h / (NY - 1), at = (i, j) => (j * NX + i) * 3;
  // top to bottom, so a pull travels down the whole cloth in one pass. [a, b, length, stiffness, bend?]
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    if (j) links.push([at(i, j - 1), at(i, j), sy, 1, 0]);
    if (i) links.push([at(i - 1, j), at(i, j), sx, 1, 0]);
    if (i && j) links.push([at(i - 1, j - 1), at(i, j), Math.hypot(sx, sy), .35, 0], [at(i, j - 1), at(i - 1, j), Math.hypot(sx, sy), .35, 0]);
    if (j > 1) links.push([at(i, j - 2), at(i, j), sy * 2, .06, 1]);
    if (i > 1) links.push([at(i - 2, j), at(i, j), sx * 2, .03, 1]);
  }
  let age = 0;
  const cloth = {
    p, sx, sy,
    // gathered up in folds under the bar
    fold(barY) {
      age = 0;
      for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
        const k = at(i, j);
        p[k] = (i / (NX - 1) - .5) * BANNER.w; p[k + 1] = barY - 4 + j * .9; p[k + 2] = j ? (j % 2 ? 6 : -6) + Math.sin(i * 2.3 + j) * .8 : 0;
      }
      old.set(p);
    },
    // free = let go of the folds · wind = air towards the viewer, units/s · finger = {x, y, r, z} or null
    step(dt, barY, { free, wind, finger, time }) {
      if (free) age += dt;
      const bend = Math.min(1, age / .7), drag = 1 - .55 * dt;
      for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
        const k = at(i, j);
        if (!j || !free) { const dy = barY - 4 + j * .9 - p[k + 1]; for (let c = 0; c < 3; c++) old[k + c] = p[k + c]; p[k + 1] += dy; if (j) old[k + 1] = p[k + 1] - dy; continue; }
        // air pushes a face that stands square to it, so the cloth fills and spills by itself
        const l = at(Math.max(0, i - 1), j), r = at(Math.min(NX - 1, i + 1), j), u = at(i, j - 1), d = at(i, Math.min(NY - 1, j + 1));
        const ax = p[r] - p[l], ay = p[r + 1] - p[l + 1], az = p[r + 2] - p[l + 2], bx = p[d] - p[u], by = p[d + 1] - p[u + 1], bz = p[d + 2] - p[u + 2];
        let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const len = Math.hypot(nx, ny, nz) || 1; nx /= len; ny /= len; nz /= len;
        const gust = wind * (Math.sin(time * 1.5 - j * .13 + i * .52) + .75 * Math.sin(time * 2.3 - i * .74 - j * .19));   // soft folds that wander sideways
        const vx = (p[k] - old[k]) / dt, vy = (p[k + 1] - old[k + 1]) / dt, vz = (p[k + 2] - old[k + 2]) / dt;
        const push = (-vx * nx - vy * ny + (gust - vz) * nz) * 2.6 * dt * dt;
        const heavy = j === NY - 1 ? 1.25 : 1;
        for (const [c, f] of [[0, nx * push], [1, ny * push + 2600 * heavy * dt * dt], [2, nz * push]]) { const now = p[k + c]; p[k + c] += (now - old[k + c]) * drag + f; old[k + c] = now; }
      }
      if (!free) return;
      for (let pass = 0; pass < 3; pass++) {
        for (const [a, b, rest, stiff, soft] of links) {
          const dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
          const pin = a < NX * 3 ? (b < NX * 3 ? 0 : 1) : .5, f = (d - rest) / d * stiff * (soft ? bend : 1), fb = b < NX * 3 ? 0 : f * pin, fa = a < NX * 3 ? 0 : f * .5;
          p[a] += dx * fa; p[a + 1] += dy * fa; p[a + 2] += dz * fa; p[b] -= dx * fb; p[b + 1] -= dy * fb; p[b + 2] -= dz * fb;
        }
        if (finger) for (let k = NX * 3; k < p.length; k += 3) {   // a fingertip pressed into the cloth
          const dx = p[k] - finger.x, dy = p[k + 1] - finger.y, dz = p[k + 2] - finger.z, d = Math.hypot(dx, dy, dz);
          if (d < finger.r) { const f = finger.r / (d || 1) - 1; p[k] += dx * f * .3; p[k + 1] += dy * f * .3; p[k + 2] += dz * f; }
        }
      }
    },
    hem() { let y = 0; for (let i = 0; i < NX; i++) y += p[at(i, NY - 1) + 1] / NX; return y; },
  };
  return cloth;
}

// ── The look: satin with a woven IDL pattern and a stitched crest ─────────
const CLOTH_VERT = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 at; uniform sampler2D net; uniform vec4 view; uniform vec2 size;       // view = middle x, top y, units → clip x, y
out vec2 uv; out vec3 across, down, pos;
void main(){                                                                  // a smooth surface through the simulated points
  ivec2 n = textureSize(net, 0) - 2; vec2 s = at * vec2(n - 1), i = min(floor(s), vec2(n - 2)), f = s - i, g = 1. - f;
  vec4 wx = vec4(g.x*g.x*g.x, 4. - 6.*f.x*f.x + 3.*f.x*f.x*f.x, 4. - 6.*g.x*g.x + 3.*g.x*g.x*g.x, f.x*f.x*f.x) / 6.;
  vec4 wy = vec4(g.y*g.y*g.y, 4. - 6.*f.y*f.y + 3.*f.y*f.y*f.y, 4. - 6.*g.y*g.y + 3.*g.y*g.y*g.y, f.y*f.y*f.y) / 6.;
  vec4 dx = vec4(-g.x*g.x, f.x*(3.*f.x - 4.), -g.x*(3.*g.x - 4.), f.x*f.x) / 2.;
  vec4 dy = vec4(-g.y*g.y, f.y*(3.*f.y - 4.), -g.y*(3.*g.y - 4.), f.y*f.y) / 2.;
  pos = across = down = vec3(0.);
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) {
    vec3 q = texelFetch(net, ivec2(i) + ivec2(x, y), 0).xyz;
    pos += q * wx[x] * wy[y]; across += q * dx[x] * wy[y]; down += q * wx[x] * dy[y];
  }
  uv = at;
  float k = 900. / (900. - pos.z);                                            // a little perspective
  gl_Position = vec4((view.x + pos.x * k) * view.z - 1., 1. - (view.y + 200. + (pos.y - 200.) * k) * view.w, -pos.z / 900., 1.);
}`;
const CLOTH_FRAG = `#version 300 es
precision highp float;
in vec2 uv; in vec3 across, down, pos; out vec4 color;
uniform sampler2D print, relief; uniform vec2 size; uniform float point, fine;
vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }
void main(){
  vec2 q = uv * size;
  float hem = size.y - point * abs(uv.x * 2. - 1.) - q.y, cut = clamp(hem / max(fwidth(hem), 1e-4) + .5, 0., 1.);
  if (cut <= 0.) discard;
  vec3 T = normalize(across), B = normalize(down), N = normalize(cross(across, down));
  bool front = N.z > 0.; if (!front) N = -N;
  vec2 e = vec2(1.) / vec2(textureSize(relief, 0)); vec4 m = texture(relief, uv);   // r = stitched height, g = woven pattern, b = printed dark
  float stitched = front ? m.r : 0.;
  vec2 rise = front ? vec2(texture(relief, uv + vec2(e.x * 3., 0.)).r - texture(relief, uv - vec2(e.x * 3., 0.)).r, texture(relief, uv + vec2(0., e.y * 3.)).r - texture(relief, uv - vec2(0., e.y * 3.)).r) : vec2(0.);
  // threads: a fine diagonal twill in the cloth, slanted satin stitches in the crest
  float twill = sin((q.x + q.y * .55) * 3.4), stitch = sin((q.x * .35 + q.y) * 4.2);
  float thread = mix(twill, stitch, stitched) * fine;
  N = normalize(N - (T * rise.x + B * rise.y) * .42 + (T * .035 + B * .02) * thread);
  vec3 base = lin(texture(print, uv).rgb); if (!front) base = lin(vec3(.86, .60, .05)) * .55;

  vec3 V = vec3(0., 0., 1.), key = normalize(vec3(-.72, -.42, .62)), rim = normalize(vec3(.92, -.1, .25));
  float d = max((dot(N, key) + .3) / 1.3, 0.), r = max(dot(N, rim), 0.);
  float depth = smoothstep(-70., 30., pos.z);                                 // folds that fall back are in shade
  float sleeve = smoothstep(0., 9., q.y), under = mix(.55, 1., smoothstep(9., 26., q.y));   // the tunnel for the bar, and its shadow
  vec3 c = base * (vec3(1.9, 1.84, 1.74) * d * d + vec3(.13, .15, .18) + vec3(.30, .36, .42) * r * r * .5) * mix(.5, 1., depth);
  // satin: the light runs along the threads, stronger where the pattern is woven the other way
  vec3 H = normalize(key + V); float along = dot(normalize(B + N * .04 * thread), H), side = dot(T, H);
  float shine = pow(max(1. - along * along, 0.), 26.) * .5 + pow(max(1. - side * side, 0.), 60.) * .18;
  float gloss = mix(.20 + .26 * m.g, .16, stitched) * (1. - .55 * m.b);
  c += shine * gloss * max(dot(N, key), 0.) * mix(vec3(1.), base * 1.6 + .25, .55);
  c *= 1. + .05 * thread * (1. - m.b * .5);
  c *= mix(.62 + .5 * sin(q.y / 9. * 3.1416), under, sleeve);
  c = c * (1. + c * .16) / (1. + c * .24);
  color = vec4(pow(max(c, 0.), vec3(1. / 2.2)), 1.) * cut;
}`;
// the bar and its two cables: long cylinders
const BAR_VERT = `#version 300 es
in vec2 at; uniform vec4 box, view; out vec2 q; void main(){ q = at * 2. - 1.; vec2 p = box.xy + at * box.zw; gl_Position = vec4((view.x + p.x) * view.z - 1., 1. - (view.y + p.y) * view.w, .4, 1.); }`;
const BAR_FRAG = `#version 300 es
precision highp float; in vec2 q; uniform vec4 box; uniform float upright; out vec4 color;
void main(){
  float a = upright > .5 ? q.x : q.y, z = sqrt(max(1. - a * a, 0.)), l = upright > .5 ? 0. : (1. - abs(q.x)) * box.z * .5;
  float edge = clamp((1. - abs(a)) / max(fwidth(a), 1e-4), 0., 1.);
  vec3 c = vec3(.10, .13, .15) + vec3(.62, .68, .72) * pow(max(dot(vec2(a, z), normalize(vec2(-.62, .78))), 0.), 5.) + vec3(.20, .26, .30) * smoothstep(.55, .95, a);
  if (upright < .5) c *= mix(.45, 1., smoothstep(0., 2.5, l));                 // rounded ends
  color = vec4(c, 1.) * edge;
}`;

function createBanner(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: true, premultipliedAlpha: true });
  const cloth = createCloth(), net = new Float32Array((NX + 2) * (NY + 2) * 4), COLS = 48, ROWS = 96;
  let face, bar, mesh, quad, sheets, view = { x: 0, y: 0, k: 1, w: 1, h: 1 };

  function program(vert, frag, names) {
    const prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]]) {
      const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(sh));
      gl.attachShader(prog, sh);
    }
    gl.bindAttribLocation(prog, 0, 'at'); gl.linkProgram(prog);
    return { prog, ...Object.fromEntries(names.map(n => [n, gl.getUniformLocation(prog, n)])) };
  }
  function grid(cols, rows) {
    const at = [], order = [], vao = gl.createVertexArray();
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) at.push(i / cols, j / rows);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = j * (cols + 1) + i, b = a + cols + 1; order.push(a, b, a + 1, a + 1, b, b + 1); }
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(at), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(order), gl.STATIC_DRAW);
    return { vao, count: order.length };
  }
  function upload() {
    sheets.forEach((c, i) => {
      gl.activeTexture(gl.TEXTURE1 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    });
  }
  function init() {
    face = program(CLOTH_VERT, CLOTH_FRAG, ['net', 'view', 'size', 'print', 'relief', 'point', 'fine']);
    bar = program(BAR_VERT, BAR_FRAG, ['box', 'view', 'upright']);
    mesh = grid(COLS, ROWS); quad = grid(1, 1);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    gl.useProgram(face.prog); gl.uniform1i(face.net, 0); gl.uniform1i(face.print, 1); gl.uniform1i(face.relief, 2);
    gl.uniform2f(face.size, BANNER.w, BANNER.h); gl.uniform1f(face.point, BANNER.point);
    if (sheets) upload();
  }
  if (gl) init();
  function box(x, y, w, h, upright) { gl.uniform4f(bar.box, x, y, w, h); gl.uniform1f(bar.upright, upright); gl.drawElements(gl.TRIANGLES, quad.count, gl.UNSIGNED_SHORT, 0); }

  return {
    cloth, works: !!gl,
    // logo = the team's round logo · mark = the IDL logo · event = the words on the hem. Returns the flat print.
    async load(logoUrl, markUrl, event) {
      const [logo, mark] = await Promise.all([logoUrl, markUrl].map(async src => { const i = new Image(); i.src = src; await i.decode(); return i; }));
      sheets = printBanner(logo, mark, event);
      if (gl) upload();
      return sheets[0];
    },
    restore: init,
    resize(w, h, x, k) { canvas.width = Math.round(w * k); canvas.height = Math.round(h * k); view = { x: x, k, w, h }; },
    draw(barY, scale) {
      if (!gl || !sheets) return;
      const W = view.w / scale, H = view.h / scale, v = [view.x / scale, 0, 2 / W, 2 / H];
      gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const reach = BANNER.w / 2 + 11;
      gl.useProgram(bar.prog); gl.bindVertexArray(quad.vao); gl.uniform4f(bar.view, ...v);
      for (const s of [-1, 1]) box(s * (reach - 5) - .7, -40, 1.4, barY + 40, 1);
      box(-reach, barY - 3.5, reach * 2, 8, 0);
      // the net, with one row more on every side so the edges stay where they are
      const p = cloth.p, get = (i, j, c) => p[(j * NX + i) * 3 + c];
      const out = (i, j, c) => i < 0 ? 2 * out(0, j, c) - out(1, j, c) : i >= NX ? 2 * out(NX - 1, j, c) - out(NX - 2, j, c) : j < 0 ? 2 * get(i, 0, c) - get(i, 1, c) : j >= NY ? 2 * get(i, NY - 1, c) - get(i, NY - 2, c) : get(i, j, c);
      for (let j = -1, k = 0; j <= NY; j++) for (let i = -1; i <= NX; i++, k += 4) for (let c = 0; c < 3; c++) net[k + c] = out(i, j, c);
      gl.useProgram(face.prog); gl.bindVertexArray(mesh.vao); gl.activeTexture(gl.TEXTURE0);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, NX + 2, NY + 2, 0, gl.RGBA, gl.FLOAT, net);
      gl.uniform4f(face.view, ...v); gl.uniform1f(face.fine, Math.min(1, Math.max(0, view.k * scale - .9)));
      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
    },
  };
}

// ── The print: colours on one sheet, stitching and weave on the other ─────
// shortcut: takes a light logo on a one-colour disc; a dark or many-coloured logo needs its own artwork
function printBanner(logo, mark, event) {
  const K = 4, { w, h } = BANNER, sheet = () => { const c = document.createElement('canvas'); c.width = w * K; c.height = h * K; const g = c.getContext('2d', { willReadFrequently: true }); g.scale(K, K); return [c, g]; };
  const [color, g] = sheet(), [relief, r] = sheet(), INK = '#0c0f13';
  // the light parts of the logo become the stitched crest, the disc's colour becomes the cloth
  const cut = document.createElement('canvas'), s = 1200; cut.width = cut.height = s;
  const q = cut.getContext('2d', { willReadFrequently: true }); q.drawImage(logo, 0, 0, s, s * logo.height / logo.width);
  const px = q.getImageData(0, 0, s, s), d = px.data, spot = (Math.round(s * .9) * s + s / 2) * 4, cloth = [d[spot], d[spot + 1], d[spot + 2]], low = Math.min(...cloth);
  let top = s, bottom = 0;
  for (let i = 0; i < d.length; i += 4) {
    const x = i / 4 % s, y = Math.floor(i / 4 / s), inside = Math.hypot(x - s / 2, y - s / 2) < s * .38;
    const light = inside ? Math.min(1, Math.max(0, (Math.min(d[i], d[i + 1], d[i + 2]) - low - 40) / (175 - low))) : 0;
    d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = light * 255; if (light > .5) { top = Math.min(top, y); bottom = Math.max(bottom, y); }
  }
  q.putImageData(px, 0, 0);
  const tall = 196, size = tall * s / (bottom - top), cx = w / 2 - size / 2, cy = 186 - tall / 2 - top * size / s;

  g.fillStyle = `rgb(${cloth})`; g.fillRect(0, 0, w, h);
  r.fillStyle = '#000'; r.fillRect(0, 0, w, h);
  // the IDL checker, woven into the cloth: only the shine shows it
  r.fillStyle = 'rgb(0,255,0)';
  for (let row = 0; row < 16; row++) for (let col = -3; col < 8; col++) if ((row + col) % 2) { const x = col * 40 - row * 10.3, y = row * 28.3; r.beginPath(); r.moveTo(x + 10.3, y); r.lineTo(x + 50.3, y); r.lineTo(x + 40, y + 28.3); r.lineTo(x, y + 28.3); r.fill(); }
  // hem: a dark panel along the point
  const panel = c => { c.beginPath(); c.moveTo(0, 306); c.lineTo(w, 306); c.lineTo(w, h); c.lineTo(0, h); c.fill(); };
  g.fillStyle = INK; panel(g); r.fillStyle = 'rgb(0,0,255)'; panel(r);
  const word = (c, fill) => { c.fillStyle = fill; c.font = '900 27px Haas'; c.textAlign = 'center'; c.letterSpacing = '-.3px'; c.fillText(event, w / 2, 346); };
  word(g, '#fff'); word(r, 'rgb(150,0,255)');
  const idl = (c, tint) => { c.save(); c.translate(w / 2 - 33, 32); const m = document.createElement('canvas'); m.width = 264; m.height = 264 * mark.height / mark.width; const t = m.getContext('2d'); t.drawImage(mark, 0, 0, m.width, m.height); t.globalCompositeOperation = 'source-in'; t.fillStyle = tint; t.fillRect(0, 0, m.width, m.height); c.drawImage(m, 0, 0, 66, 66 * mark.height / mark.width); c.restore(); };
  idl(g, INK); idl(r, 'rgb(150,0,255)');
  // a seam all round, then the crest on top
  for (const c of [g, r]) { c.lineWidth = 1; c.setLineDash([4, 2.6]); c.strokeStyle = c === g ? 'rgba(120,70,0,.55)' : 'rgb(170,0,0)'; c.beginPath(); c.moveTo(6, 13); c.lineTo(6, h - BANNER.point - 7); c.lineTo(w / 2, h - 9); c.lineTo(w - 6, h - BANNER.point - 7); c.lineTo(w - 6, 13); c.closePath(); c.stroke(); c.setLineDash([]); }
  g.save(); g.shadowColor = 'rgba(120,60,0,.55)'; g.shadowBlur = 5 * K; g.shadowOffsetY = 1.6 * K; g.drawImage(cut, cx, cy, size, size); g.restore();
  const tint = document.createElement('canvas'); tint.width = tint.height = s; const t = tint.getContext('2d'); t.drawImage(cut, 0, 0); t.globalCompositeOperation = 'source-in'; t.fillStyle = '#f00'; t.fillRect(0, 0, s, s); r.drawImage(tint, cx, cy, size, size);
  return [color, relief];
}

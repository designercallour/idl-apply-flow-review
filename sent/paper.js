// Draws the application and its envelope as bendable paper in WebGL2. Same paper as the invitation envelope.
// Units are Figma px, y goes down, z comes towards the viewer. z = 0 maps 1:1 to the screen.
const ENV = { y: 132, w: 336, h: 209, flap: 119 };
const SHEET = { x: 12, y: 144, w: 312, h: 327, crease: 176 };   // y = where the crease sits once the sheet is in the envelope
const SEAL = { x: 136, y: 85, w: 64, h: 66, pad: 10 };
const RAD = Math.PI / 180, MID = ENV.y + ENV.h / 2;

const VERT = `#version 300 es
in vec3 pos; in vec3 nor; in vec3 uv; uniform vec3 view; uniform vec4 place; // view: canvas w, h, eye distance · place: x, y, scale
out vec3 vPos; out vec3 vNor; out vec3 vUv;
void main(){
  vPos = pos; vNor = nor; vUv = uv;
  vec2 eye = vec2(168., 236.);
  float w = 1. - pos.z / view.z;
  vec2 p = (eye * w + (pos.xy - eye)) * place.z + place.xy * w;
  gl_Position = vec4((p / view.xy * 2. - w) * vec2(1., -1.), 0., w);
}`;
const FRAG = `#version 300 es
precision highp float;
in vec3 vPos; in vec3 vNor; in vec3 vUv; uniform sampler2D front, back; uniform float shadow, ambient, sheen, alpha, tone; uniform float eyeZ;
out vec4 color;
const vec3 L = vec3(-.2, -.25, .947);              // key light: in front, a little above and left
void main(){
  if (shadow > 0.) {                                  // height above the envelope softens and lightens the shadow
    float h = clamp(vNor.x / 70., 0., 1.);
    float a = mix(texture(front, vUv.xy).a, texture(back, vUv.xy).a, h);
    color = vec4(0., 0., 0., a * shadow * (1. - .6 * h)); return;
  }
  vec3 n = normalize(vNor), eye = normalize(vec3(168., 236., eyeZ) - vPos);
  bool behind = dot(n, eye) < 0.;
  if (behind) n = -n;
  vec4 c = behind ? texture(back, vUv.xz) : texture(front, vUv.xy);
  float lit = ambient + (1. - ambient) * max(dot(n, L), 0.) / L.z;
  vec3 hv = normalize(L + eye);
  float gloss = max(0., pow(max(dot(n, hv), 0.), 24.) - pow(hv.z, 24.)) * sheen;
  color = vec4(c.rgb * min(lit, 1.35) * tone + gloss * c.a, c.a) * alpha;
}`;

function createPaper(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: true, premultipliedAlpha: true });
  if (!gl) return null;
  const D = 1300, ROWS = 28;
  let U, buffer, T = {}, images, view = { w: 1, h: 1, x: 0, y: 0, s: 1 };

  function init() {
    const prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
      const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(sh));
      gl.attachShader(prog, sh);
    }
    ['pos', 'nor', 'uv'].forEach((n, i) => gl.bindAttribLocation(prog, i, n));
    gl.linkProgram(prog); gl.useProgram(prog);
    U = Object.fromEntries(['view', 'place', 'front', 'back', 'shadow', 'ambient', 'sheen', 'alpha', 'tone', 'eyeZ'].map(n => [n, gl.getUniformLocation(prog, n)]));
    gl.uniform1i(U.back, 1); gl.uniform1f(U.eyeZ, D);
    buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12); }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    T = {};
  }

  function upload(name, source) {
    const old = T[name], t = T[name] = gl.createTexture();
    if (old) gl.deleteTexture(old);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const af = gl.getExtension('EXT_texture_filter_anisotropic');
    if (af) gl.texParameterf(gl.TEXTURE_2D, af.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  }
  function picture(w, h, scale, draw) {
    const c = document.createElement('canvas'); c.width = Math.round(w * scale); c.height = Math.round(h * scale);
    const g = c.getContext('2d'); g.scale(c.width / w, c.height / h); draw(g); return c;
  }

  // Blurred silhouettes for shadows, PAD px larger on every side.
  const PAD = 48;
  function silhouette(name, w, h, draw) {
    for (const [suffix, blur] of [['Near', 5], ['Far', 26]]) {
      upload(name + suffix, picture(w + PAD * 2, h + PAD * 2, 1, g => {
        g.shadowColor = '#000'; g.shadowBlur = blur; g.shadowOffsetX = 4000;   // draw off-canvas, keep only the blur
        g.translate(PAD - 4000, PAD); draw(g);
      }));
    }
  }
  function paint() {
    const im = images;
    for (const n of ['inside', 'pocket', 'flapFront', 'flapInside']) upload(n, im[n]);
    silhouette('flapShade', ENV.w, ENV.flap, g => g.drawImage(im.flapFront, 0, 0, ENV.w, ENV.flap));
    silhouette('pocketShade', ENV.w, ENV.h, g => g.drawImage(im.pocket, 0, 0, ENV.w, ENV.h));
    silhouette('sheetShade', SHEET.w, SHEET.crease, g => g.fillRect(0, 0, SHEET.w, SHEET.crease));
    const seal = (name, draw) => upload(name, picture(SEAL.w + SEAL.pad * 2, SEAL.h + SEAL.pad * 2, 5, g => { g.translate(SEAL.pad, SEAL.pad); draw(g); }));
    seal('wax', g => g.drawImage(im.wax, 0, 0, SEAL.w, SEAL.h));
    seal('waxRest', g => {                                    // its shadow once it lies on the paper
      for (const [blur, y, a] of [[34, 22, .5], [9, 6, .7]]) { g.shadowColor = `rgba(0,0,0,${a})`; g.shadowBlur = blur; g.shadowOffsetY = y; g.drawImage(im.wax, 0, 0, SEAL.w, SEAL.h); }
    });
    silhouette('waxShade', SEAL.w, SEAL.h, g => g.drawImage(im.wax, 0, 0, SEAL.w, SEAL.h));
    const fibre = picture(128, 128, 2, g => {                 // fine, even tooth: seen as paper, never as marks
      const d = g.getImageData(0, 0, 256, 256);
      for (let i = 0; i < d.data.length; i += 4) { d.data[i + 3] = Math.random() * 11; }
      g.putImageData(d, 0, 0);
    });
    const grain = g => { g.fillStyle = g.createPattern(fibre, 'repeat'); g.save(); g.scale(.5, .5); g.fillRect(0, 0, 800, 800); g.restore(); };
    upload('blank', picture(SHEET.w, SHEET.crease, 2, g => { g.fillStyle = '#eef0f1'; g.fillRect(0, 0, 400, 400); grain(g); }));
    printLetter(grain);
  }

  // Prints the HTML letter onto the sheet: reads each word's place and style from the page.
  function printLetter(grain) {
    const el = canvas.parentNode.querySelector('.letter'), box = el.getBoundingClientRect(), k = box.width / SHEET.w;
    upload('print', picture(SHEET.w, SHEET.h, view.s * view.ratio, g => {
      g.fillStyle = '#eef0f1'; g.fillRect(0, 0, 400, 400); grain(g);
      // the crease: paper turns slightly away from the light above it and towards it below
      const y = SHEET.crease;
      for (const [from, to, tone] of [[y - 16, y, '70,80,88'], [y, y + 12, '255,255,255']]) {
        const f = g.createLinearGradient(0, from, 0, to), dark = to === y;
        f.addColorStop(0, `rgba(${tone},${dark ? 0 : .4})`); f.addColorStop(1, `rgba(${tone},${dark ? .065 : 0})`);
        g.fillStyle = f; g.fillRect(0, from, 400, to - from);
      }
      const place = r => [(r.left - box.left) / k, (r.top - box.top) / k, r.width / k, r.height / k];
      for (const n of el.querySelectorAll('*')) {
        const css = getComputedStyle(n), [x, y, w, h] = place(n.getBoundingClientRect());
        if (n.tagName === 'IMG') { g.save(); if (css.borderRadius !== '0px') { g.beginPath(); g.arc(x + w / 2, y + h / 2, w / 2, 0, 7); g.clip(); } g.drawImage(n, x, y, w, h); g.restore(); }
        if (n.tagName === 'I') { g.fillStyle = css.color; g.fillRect(x, y, w, h); }
        if (parseFloat(css.borderTopWidth)) { g.fillStyle = css.borderTopColor; g.fillRect(x, y, w, 1); }
        for (const t of n.childNodes) if (t.nodeType === 3) for (const m of t.data.matchAll(/\S+/g)) {
          const range = document.createRange(); range.setStart(t, m.index); range.setEnd(t, m.index + m[0].length);
          const [wx, wy, , wh] = place(range.getBoundingClientRect());
          g.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`; g.fillStyle = css.color;
          const f = g.measureText(m[0]);
          g.fillText(m[0], wx, wy + (wh - f.fontBoundingBoxAscent - f.fontBoundingBoxDescent) / 2 + f.fontBoundingBoxAscent);
        }
      }
    }));
  }

  // One strip of paper that bends along its height. angle(u) is its slope u px from the start, in degrees.
  function strip(o) {
    const { x = 0, w, from, to, angle = () => 0, origin = 0, z = 0, move, front, back = front, vFront, vBack = vFront, shadow = 0, pad = 0, bend = 0, ambient = .72, sheen = 0, alpha = 1, tone = 1 } = o;
    const data = [], step = (to - from) / ROWS;
    let y = origin, h = z;
    if (from) { const a = angle(0) * RAD; y += Math.cos(a) * from; h += Math.sin(a) * from; }
    for (let i = 0; i <= ROWS; i++) {
      const u = from + step * i, a = angle(clamp(u, 0, o.length || to)) * RAD;
      for (const side of [0, 1]) {
        const at = x - pad + side * (w + pad * 2), up = Math.max(0, h), q = (y - MID) / ENV.h * 2, warp = bend * q * q;
        const p = move(shadow ? [at + up * .2, y + 2.5 + up * .5, warp] : [at, y, h + warp], 1);          // shadows lie on the paper and travel with it
        const n = shadow ? [up, 0, 0] : move([0, -Math.sin(a) - bend * q * 4 / ENV.h * Math.cos(a), Math.cos(a)], 0);
        data.push(...p, ...n, side, vFront(u), vBack(u));
      }
      const mid = angle(clamp(u + step / 2, 0, o.length || to)) * RAD;
      y += Math.cos(mid) * step; h += Math.sin(mid) * step;
    }
    [front, back].forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, T[t]); });
    gl.uniform1f(U.shadow, shadow); gl.uniform1f(U.ambient, ambient); gl.uniform1f(U.sheen, sheen); gl.uniform1f(U.alpha, alpha); gl.uniform1f(U.tone, tone);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STREAM_DRAW);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, data.length / 9);
  }

  // Turns points (w = 1) or normals (w = 0) around a pivot, then shifts them.
  const turn = (rx, ry, rz, [px, py], [dx, dy, dz]) => {
    const [a, b, c] = [rx, ry, rz].map(d => d * RAD), [sa, ca, sb, cb, sc, cc] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b), Math.sin(c), Math.cos(c)];
    return ([x, y, z], w) => {
      x -= px * w; y -= py * w;
      [y, z] = [y * ca - z * sa, y * sa + z * ca];
      [x, z] = [x * cb + z * sb, -x * sb + z * cb];
      [x, y] = [x * cc - y * sc, x * sc + y * cc];
      return [x + (px + dx) * w, y + (py + dy) * w, z + dz * w];
    };
  };

  function draw(s) {
    if (!T.print) return;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform3f(U.view, view.w, view.h, D); gl.uniform4f(U.place, view.x, view.y, view.s, 0);
    const env = turn(s.tx, s.ty, s.spin, [168, MID], [s.ex, s.ey, s.ez]), top = ENV.y;
    const sheetAt = turn(s.lean, 0, s.sway, [168, SHEET.y], [0, s.sy, 0]);
    const inside = clamp(1 - (s.ey - s.sy) / SHEET.crease, 0, 1);              // how far the sheet is in the envelope

    const flapAngle = u => Math.max(0, s.flap + s.flapBend * (u / ENV.flap));
    const drawFlap = () => {
      const base = { w: ENV.w, origin: top, angle: flapAngle, length: ENV.flap, move: env, bend: s.flex };
      if (s.flap < 90) strip({ ...base, from: -PAD, to: ENV.flap + PAD, pad: PAD, shadow: .85, front: 'flapShadeNear', back: 'flapShadeFar', vFront: u => (u + PAD) / (ENV.flap + PAD * 2) });
      strip({ ...base, from: 0, to: ENV.flap, z: .5, front: 'flapFront', back: 'flapInside', vFront: u => u / ENV.flap, vBack: u => 1 - u / ENV.flap, sheen: .025 });
    };
    const flat = front => strip({ w: ENV.w, from: 0, to: ENV.h, origin: top, move: env, bend: s.flex, front, vFront: u => u / ENV.h, sheen: .025 });
    // One sheet. Below the crease it hangs straight, above it swings and bends.
    const crease = { x: SHEET.x, w: SHEET.w, origin: SHEET.y, move: sheetAt, ambient: .5, tone: .16 + .84 * clamp((s.flap - 25) / 100, 0, 1) ** 1.5 };   // the closing flap shuts out the light
    const low = SHEET.h - SHEET.crease;
    const lower = () => strip({ ...crease, from: s.unfold > 175 ? -.7 : 0, to: low, front: 'print', back: 'blank', vFront: u => (SHEET.crease + u) / SHEET.h });
    const upper = () => {
      const base = { ...crease, angle: u => Math.max(0, s.unfold + s.sheetBend * (u / SHEET.crease)), length: SHEET.crease };
      if (s.unfold < 120) strip({ ...base, from: -PAD, to: SHEET.crease + PAD, pad: PAD, shadow: .5 * clamp(s.unfold / 12, 0, 1), front: 'sheetShadeNear', back: 'sheetShadeFar', vFront: u => (u + PAD) / (SHEET.crease + PAD * 2) });
      strip({ ...base, from: 0, to: SHEET.crease, z: .6, front: 'blank', back: 'print', vFront: u => u / SHEET.crease, vBack: u => (SHEET.crease - u) / SHEET.h });
    };

    flat('inside');
    if (s.flap >= 90) drawFlap();
    if (s.flap > 2) {
      if (inside) strip({ ...crease, from: -PAD, to: SHEET.crease + PAD, pad: PAD, front: 'sheetShadeNear', back: 'sheetShadeFar', vFront: u => (u + PAD) / (SHEET.crease + PAD * 2), shadow: .7 * inside });
      lower(); upper();
      if (inside) strip({ w: ENV.w, from: -PAD, to: ENV.h + PAD, pad: PAD, origin: top - 5, move: env, front: 'pocketShadeNear', back: 'pocketShadeFar', shadow: .34 * inside, vFront: u => (u + PAD) / (ENV.h + PAD * 2) });
    }
    flat('pocket');
    if (s.flap < 90) drawFlap();
    // Wax: s.wax = height above the paper, s.waxY and s.waxTurn = how far it still is from its place.
    if (s.waxed) {
      const spin = turn(0, 0, s.waxTurn, [SEAL.x + SEAL.w / 2, top + SEAL.y + SEAL.h / 2], [0, s.waxY, 0]), place = (p, w) => env(spin(p, w), w);
      const p = SEAL.pad, h = SEAL.h + p * 2, wax = { x: SEAL.x - p, w: SEAL.w + p * 2, from: 0, to: h, origin: top + SEAL.y - p, move: place, bend: s.flex, vFront: u => u / h };
      if (s.wax > 1) strip({ x: SEAL.x, w: SEAL.w, from: -PAD, to: SEAL.h + PAD, pad: PAD, origin: top + SEAL.y, z: s.wax, move: place, front: 'waxShadeNear', back: 'waxShadeFar', shadow: .8 * clamp(1 - s.waxY / 60, 0, 1), vFront: u => (u + PAD) / (SEAL.h + PAD * 2) });
      strip({ ...wax, z: 1, front: 'waxRest', alpha: clamp(1 - s.wax / 40, 0, 1) * (s.waxY < 60) });
      strip({ ...wax, z: 2 + s.wax, front: 'wax', sheen: .12 });
    }
  }

  init();
  return {
    draw,
    clear() { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); },
    async load(urls) {
      images = Object.fromEntries(await Promise.all(Object.entries(urls).map(async ([k, src]) => { const i = new Image(); i.src = src; await i.decode(); return [k, i]; })));
      await document.fonts.ready;
      await Promise.all([...canvas.parentNode.querySelectorAll('.letter img')].map(i => i.decode()));
      paint(); upload('none', picture(1, 1, 1, () => {}));
    },
    resize(w, h, x, y, s, ratio) {
      const reprint = T.print && (s !== view.s || ratio !== view.ratio);
      view = { w, h, x, y, s, ratio };
      canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
      if (reprint) paint();
    },
    restore() { init(); paint(); upload('none', picture(1, 1, 1, () => {})); },
  };
}

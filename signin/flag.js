// IDL's checker pattern as live cloth, drawn in WebGL2: the tiles, lean and faint colours of Figma, soft folds.
// Units are Figma px, y goes down. After the flag on the merch page, but without its video.
const FLAG_FRAG = `#version 300 es
precision highp float;
uniform vec2 room; uniform float lift, ratio, time, gust, glow;
out vec4 color;
const vec2 SIZE = vec2(56.15, 39.6);                                  // one tile as in Figma

float hash(vec2 p){ return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
float cloth(vec2 p){                                                   // height of the cloth: three folds that never meet in the same beat
  float a = sin(dot(p, vec2(.0118, .0142)) - time * 1.0), b = sin(dot(p, vec2(-.0092, .0265)) + time * .72 + 1.3), c = sin(dot(p, vec2(.0300, .0105)) - time * 1.2 + .4 * a);
  float h = (9.5 * a + 5. * b + 1.3 * c) * (1. + .22 * gust);
  return h;
}
void main(){
  vec2 p = vec2(gl_FragCoord.x, room.y * ratio - gl_FragCoord.y) / ratio;
  float h = cloth(p); vec2 slope = vec2(cloth(p + vec2(1.5, 0.)) - h, cloth(p + vec2(0., 1.5)) - h) / 1.5;
  vec2 q = p + slope * 38. + vec2(0., lift - 40.);                      // the folds carry the pattern with them; it starts 40 px down
  vec2 u = vec2(q.x + q.y * .3636 - 47.4, q.y), cell = floor(u / SIZE), in_ = fract(u / SIZE) * SIZE; bool volt = mod(cell.x + cell.y, 2.) < .5;
  float soft = min(min(in_.x, SIZE.x - in_.x), min(in_.y, SIZE.y - in_.y)), y = p.y + lift;

  float sun = dot(normalize(vec3(-slope * 2.3, 1.)), normalize(vec3(-.42, -.62, .66)));
  float shade = clamp(1. + 2.1 * (sun - .66), .4, 1.6);                 // 1 on flat cloth: slopes away from the light are darker, so the folds show
  float thread = .92 + .11 * noise(u * vec2(.45, 2.6)) + .05 * noise(u * vec2(2.4, .5));              // the weave
  const vec3 NIGHT = vec3(.012, .035, .047), VOLT = vec3(.753, .906, 0.);
  float light = max(0., 1. - length((vec2(p.x, y) - vec2(80., 20.)) / vec2(280., 210.)));             // the glow at the top left
  vec3 c = mix(NIGHT, vec3(.80, .91, .10), light * (.28 + .16 * glow) * shade * thread);
  c = mix(c, mix(vec3(.035, .082, .106), vec3(.451, .608, .137), .5 + (volt ? .5 : -.5) * smoothstep(0., .7, soft)), .09 * shade * thread);

  c = mix(c, NIGHT, clamp((y - 200.) / 182., 0., 1.)) + (hash(gl_FragCoord.xy) - .5) / 255.;          // it ends in the dark, without steps
  color = vec4(c, 1.);
}`;
function createFlag(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false }); if (!gl) return null;
  let at, size = [1, 1, 1];
  const names = ['room', 'ratio', 'time', 'gust', 'glow', 'lift'];
  function init() {
    const prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, '#version 300 es\nin vec2 at; void main(){ gl_Position = vec4(at, 0., 1.); }'], [gl.FRAGMENT_SHADER, FLAG_FRAG]]) {
      const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(sh));
      gl.attachShader(prog, sh);
    }
    gl.bindAttribLocation(prog, 0, 'at'); gl.linkProgram(prog); gl.useProgram(prog);
    at = Object.fromEntries(names.map(n => [n, gl.getUniformLocation(prog, n)]));
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  }
  init();
  return {
    restore: init,
    resize(w, h, ratio) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); size = [w, canvas.height / ratio, ratio]; gl.viewport(0, 0, canvas.width, canvas.height); },
    draw({ time, gust, glow, lift }) {
      gl.uniform2f(at.room, size[0], size[1]); gl.uniform1f(at.ratio, size[2]);
      for (const [k, v] of Object.entries({ time, gust, glow, lift })) gl.uniform1f(at[k], v);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}

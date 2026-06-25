import { useEffect, useRef } from 'react'

// "Ember Flow" interactive wallpaper.
// A domain-warped molten field: move to stir the flow and leave a glowing heat
// trail; click to send a shockwave. Implemented with a two-pass WebGL engine —
// a ping-pong framebuffer accumulates + decays the mouse heat trail, then the
// scene pass renders the ember field sampling that trail.
//
// Ported from the Ember Flow shader (emberRamp + scene). Renders via rAF and
// also on interaction so it appears in webviews that throttle rAF.

const VERT = `
attribute vec2 a_pos;
varying vec2 vUv;
void main(){ vUv = a_pos * 0.5 + 0.5; gl_Position = vec4(a_pos, 0.0, 1.0); }
`

// Pass 1 — update the heat-trail buffer: decay previous heat (with upward
// drift) and deposit along the segment the pointer travelled this frame.
const TRAIL_FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uPrev;
uniform vec2  uRes;
uniform vec2  uMouse;     // 0..1, y-up
uniform vec2  uPrevMouse;
uniform float uPresent;
uniform float uDecay;
uniform float uDeposit;
uniform float uRadius;    // px
uniform vec2  uDrift;     // uv / frame
float segDist(vec2 p, vec2 a, vec2 b){
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-4), 0.0, 1.0);
  return length(pa - ba * h);
}
void main(){
  float prev = texture2D(uPrev, vUv - uDrift).r * uDecay;
  float d = segDist(vUv * uRes, uMouse * uRes, uPrevMouse * uRes);
  float dep = uPresent * uDeposit * exp(-(d * d) / (2.0 * uRadius * uRadius));
  gl_FragColor = vec4(min(prev + dep, 1.0), 0.0, 0.0, 1.0);
}
`

// Pass 2 — the Ember Flow scene. Provides fbm/ripples/trailAt like the source
// engine, then runs emberRamp + scene.
const SCENE_FRAG = `
precision highp float;
varying vec2 vUv;
uniform vec2  iResolution;
uniform float iTime;
uniform float iMotion;
uniform vec2  iMouse;
uniform float iMousePresent;
uniform sampler2D uTrail;
uniform vec3  uRipples[6];   // x, y, age (s); age < 0 = inactive

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i + vec2(0.0,0.0)), hash(i + vec2(1.0,0.0)), u.x),
             mix(hash(i + vec2(0.0,1.0)), hash(i + vec2(1.0,1.0)), u.x), u.y);
}
float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 3; i++){ v += a * noise(p); p *= 2.0; a *= 0.5; } return v; }
float trailAt(vec2 uv){ return texture2D(uTrail, uv).r; }
float ripples(vec2 uv, out vec2 rd){
  float sum = 0.0; rd = vec2(0.0);
  for (int i = 0; i < 6; i++){
    vec3 r = uRipples[i];
    if (r.z < 0.0) continue;
    vec2 d = uv - r.xy;
    float dist = length(d);
    float radius = r.z * 0.42;                       // slower, gentler expansion
    float ring = exp(-pow((dist - radius) * 3.4, 2.0)); // wider, softer ring
    float fade = clamp(1.0 - r.z / 2.0, 0.0, 1.0);
    sum += ring * fade;
    rd += normalize(d + 1e-5) * ring * fade;
  }
  return sum;
}

vec3 emberRamp(float t){
  t = clamp(t, 0.0, 1.0);
  vec3 c0 = vec3(0.020, 0.008, 0.004);
  vec3 c1 = vec3(0.32, 0.05, 0.02);
  vec3 c2 = vec3(0.80, 0.20, 0.04);
  vec3 c3 = vec3(1.0, 0.50, 0.12);
  vec3 c4 = vec3(1.0, 0.80, 0.40);
  vec3 c5 = vec3(1.0, 0.95, 0.82);
  vec3 c = mix(c0, c1, smoothstep(0.0, 0.30, t));
  c = mix(c, c2, smoothstep(0.26, 0.52, t));
  c = mix(c, c3, smoothstep(0.48, 0.70, t));
  c = mix(c, c4, smoothstep(0.66, 0.86, t));
  c = mix(c, c5, smoothstep(0.85, 1.0, t));
  return c;
}
vec3 scene(vec2 uv){
  float asp = iResolution.x / iResolution.y;
  vec2 q = (uv - 0.5); q.x *= asp;
  float t = iTime * (0.05 + 0.12 * iMotion);
  vec2 mq = vec2((iMouse.x - 0.5) * asp, (iMouse.y - 0.5));
  vec2 toM = q - mq;
  float md = length(toM);
  float stir = iMousePresent * exp(-md * 2.6);
  vec2 p = uv * 2.4;
  vec2 w1 = vec2(fbm(p + vec2(0.0, t)), fbm(p + vec2(5.2, -t)));
  w1 += stir * 0.9 * vec2(-toM.y, toM.x);
  vec2 w2 = vec2(fbm(p + w1 * 1.7 + vec2(1.7, t * 1.25)), fbm(p + w1 * 1.7 + vec2(8.3, -t * 0.9)));
  float v = fbm(p + w2 * 2.1 + vec2(0.0, t * 1.3));
  vec2 rd; float rp = ripples(uv, rd);
  v += rp * 0.07;
  float heat = trailAt(uv);
  v += heat * 0.30;
  float e = smoothstep(0.34, 1.0, v);
  vec3 col = emberRamp(e);
  col *= 0.42 + 0.90 * e;
  col += vec3(1.0, 0.58, 0.24) * rp * 0.16;   // way calmer shockwave
  col += vec3(1.0, 0.50, 0.20) * heat * 0.34; // calmer trail glow
  col += vec3(0.04, 0.015, 0.005);
  return col;
}
void main(){
  // Tame brightness + vignette so app content stays readable (~5/10).
  vec3 col = scene(vUv) * 0.7;
  col *= 1.0 - 0.30 * pow(distance(vUv, vec2(0.5)), 2.0);
  gl_FragColor = vec4(col, 1.0);
}
`

// trail config — softer + faster-fading than the source for a calm trail
const TRAIL = { decay: 0.95, deposit: 0.26, radius: 34, drift: [0.0, 0.05] as const }
const MOTION = 0.35

interface Ripple { x: number; y: number; start: number }

export default function ShaderBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, depth: false })
    if (!gl) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const RENDER_SCALE = 0.5
    const FRAME_MS = 1000 / 30

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type)!
      gl.shaderSource(sh, src)
      gl.compileShader(sh)
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) console.error('[EmberFlow]', gl.getShaderInfoLog(sh))
      return sh
    }
    const link = (frag: string) => {
      const p = gl.createProgram()!
      gl.attachShader(p, compile(gl.VERTEX_SHADER, VERT))
      gl.attachShader(p, compile(gl.FRAGMENT_SHADER, frag))
      gl.linkProgram(p)
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) console.error('[EmberFlow link]', gl.getProgramInfoLog(p))
      return p
    }
    const trailProg = link(TRAIL_FRAG)
    const sceneProg = link(SCENE_FRAG)

    const vbo = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const aTrail = gl.getAttribLocation(trailProg, 'a_pos')
    const aScene = gl.getAttribLocation(sceneProg, 'a_pos')
    const bindPos = (loc: number) => {
      gl.enableVertexAttribArray(loc)
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    }

    // ping-pong heat-trail targets
    let W = 2
    let H = 2
    const makeTarget = (w: number, h: number) => {
      const tex = gl.createTexture()!
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      const fbo = gl.createFramebuffer()!
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
      return { tex, fbo }
    }
    let pa = makeTarget(W, H)
    let pb = makeTarget(W, H)

    const allocTargets = (w: number, h: number) => {
      gl.bindTexture(gl.TEXTURE_2D, pa.tex)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      gl.bindTexture(gl.TEXTURE_2D, pb.tex)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      // clear both
      for (const t of [pa, pb]) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo)
        gl.clearColor(0, 0, 0, 1)
        gl.clear(gl.COLOR_BUFFER_BIT)
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    }

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      const cw = rect.width > 2 ? rect.width : window.innerWidth
      const ch = rect.height > 2 ? rect.height : window.innerHeight
      const w = Math.max(2, Math.floor(cw * RENDER_SCALE))
      const h = Math.max(2, Math.floor(ch * RENDER_SCALE))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
        W = w
        H = h
        allocTargets(w, h)
      }
    }

    // pointer state (normalized, y-up)
    const mouse = { x: 0.5, y: 0.55, tx: 0.5, ty: 0.55, px: 0.5, py: 0.55 }
    let lastMoveAt = -1e9
    let ripples: Ripple[] = []
    const t0 = performance.now()
    const rippleBuf = new Float32Array(18)

    // uniforms
    const tU = {
      prev: gl.getUniformLocation(trailProg, 'uPrev'),
      res: gl.getUniformLocation(trailProg, 'uRes'),
      mouse: gl.getUniformLocation(trailProg, 'uMouse'),
      prevMouse: gl.getUniformLocation(trailProg, 'uPrevMouse'),
      present: gl.getUniformLocation(trailProg, 'uPresent'),
      decay: gl.getUniformLocation(trailProg, 'uDecay'),
      deposit: gl.getUniformLocation(trailProg, 'uDeposit'),
      radius: gl.getUniformLocation(trailProg, 'uRadius'),
      drift: gl.getUniformLocation(trailProg, 'uDrift'),
    }
    const sU = {
      res: gl.getUniformLocation(sceneProg, 'iResolution'),
      time: gl.getUniformLocation(sceneProg, 'iTime'),
      motion: gl.getUniformLocation(sceneProg, 'iMotion'),
      mouse: gl.getUniformLocation(sceneProg, 'iMouse'),
      present: gl.getUniformLocation(sceneProg, 'iMousePresent'),
      trail: gl.getUniformLocation(sceneProg, 'uTrail'),
      ripples: gl.getUniformLocation(sceneProg, 'uRipples[0]'),
    }

    let lastFrame = performance.now()
    const draw = (now: number) => {
      resize()
      const dt = Math.min(0.05, (now - lastFrame) / 1000) || 0.016
      lastFrame = now

      mouse.px = mouse.x
      mouse.py = mouse.y
      mouse.x += (mouse.tx - mouse.x) * 0.12
      mouse.y += (mouse.ty - mouse.y) * 0.12
      const present = reducedMotion ? 0 : Math.exp(-(now - lastMoveAt) / 1200)

      // ---- Pass 1: trail update (read pa -> write pb) ----
      gl.bindFramebuffer(gl.FRAMEBUFFER, pb.fbo)
      gl.viewport(0, 0, W, H)
      gl.useProgram(trailProg)
      bindPos(aTrail)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, pa.tex)
      gl.uniform1i(tU.prev, 0)
      gl.uniform2f(tU.res, W, H)
      gl.uniform2f(tU.mouse, mouse.x, mouse.y)
      gl.uniform2f(tU.prevMouse, mouse.px, mouse.py)
      gl.uniform1f(tU.present, present > 0.02 ? 1.0 : 0.0)
      gl.uniform1f(tU.decay, TRAIL.decay)
      gl.uniform1f(tU.deposit, TRAIL.deposit)
      gl.uniform1f(tU.radius, TRAIL.radius)
      gl.uniform2f(tU.drift, TRAIL.drift[0] * dt, TRAIL.drift[1] * dt)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      const tmp = pa
      pa = pb
      pb = tmp

      // ---- Pass 2: scene (samples pa) -> screen ----
      for (let i = 0; i < 6; i++) {
        const r = ripples[ripples.length - 6 + i]
        if (r) {
          const age = (now - r.start) / 1000
          rippleBuf[i * 3] = r.x
          rippleBuf[i * 3 + 1] = r.y
          rippleBuf[i * 3 + 2] = age > 1.6 ? -1 : age
        } else rippleBuf[i * 3 + 2] = -1
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, W, H)
      gl.useProgram(sceneProg)
      bindPos(aScene)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, pa.tex)
      gl.uniform1i(sU.trail, 0)
      gl.uniform2f(sU.res, W, H)
      gl.uniform1f(sU.time, (now - t0) / 1000)
      gl.uniform1f(sU.motion, reducedMotion ? 0 : MOTION)
      gl.uniform2f(sU.mouse, mouse.x, mouse.y)
      gl.uniform1f(sU.present, present)
      gl.uniform3fv(sU.ripples, rippleBuf)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }

    let last = 0
    const kick = () => {
      const n = performance.now()
      if (n - last >= FRAME_MS) {
        last = n
        draw(n)
      }
    }
    const onMove = (cx: number, cy: number) => {
      mouse.tx = cx / window.innerWidth
      mouse.ty = 1 - cy / window.innerHeight
      lastMoveAt = performance.now()
      kick()
    }
    const onMouseMove = (e: MouseEvent) => onMove(e.clientX, e.clientY)
    const onTouchMove = (e: TouchEvent) => e.touches[0] && onMove(e.touches[0].clientX, e.touches[0].clientY)
    const addRipple = (cx: number, cy: number) => {
      ripples.push({ x: cx / window.innerWidth, y: 1 - cy / window.innerHeight, start: performance.now() })
      if (ripples.length > 6) ripples = ripples.slice(-6)
      lastMoveAt = performance.now()
      kick()
    }
    const onClick = (e: MouseEvent) => addRipple(e.clientX, e.clientY)
    const onTouchStart = (e: TouchEvent) => e.touches[0] && addRipple(e.touches[0].clientX, e.touches[0].clientY)

    window.addEventListener('mousemove', onMouseMove, { passive: true })
    window.addEventListener('touchmove', onTouchMove, { passive: true })
    window.addEventListener('click', onClick, { passive: true })
    window.addEventListener('touchstart', onTouchStart, { passive: true })
    window.addEventListener('resize', kick)

    let raf = 0
    const render = (now: number) => {
      raf = requestAnimationFrame(render)
      if (now - last < FRAME_MS) return
      last = now
      draw(now)
    }
    raf = requestAnimationFrame(render)
    const kicks = [60, 180, 400, 900].map((ms) => window.setTimeout(() => draw(performance.now()), ms))

    const onVisibility = () => {
      cancelAnimationFrame(raf)
      if (!document.hidden) raf = requestAnimationFrame(render)
    }
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      cancelAnimationFrame(raf)
      kicks.forEach(clearTimeout)
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('click', onClick)
      window.removeEventListener('touchstart', onTouchStart)
      window.removeEventListener('resize', kick)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-10"
      style={{ width: '100vw', height: '100dvh' }}
    />
  )
}

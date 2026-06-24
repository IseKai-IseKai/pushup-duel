import { useEffect, useRef } from 'react'

// Interactive WebGL wallpaper behind the whole app. Five selectable styles
// (?wp=1..5); each shares the same pointer-glow + tap-ripple interaction at a
// calm ~5/10 intensity. Renders via rAF, and also on interaction so it appears
// and responds in webviews that throttle requestAnimationFrame.

const DEFAULT_VARIANT = 1 // which style ships by default (1..5)

// Shared GLSL: uniforms, noise helpers, and the interaction layer (glow + ripples).
const HEADER = `
precision highp float;
uniform vec2  u_res;
uniform float u_time;
uniform vec2  u_mouse;
uniform float u_motion;
uniform vec3  u_ripples[6];

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i + vec2(0.0,0.0)), hash(i + vec2(1.0,0.0)), u.x),
             mix(hash(i + vec2(0.0,1.0)), hash(i + vec2(1.0,1.0)), u.x), u.y);
}
float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i=0;i<5;i++){ v += a*noise(p); p*=2.0; a*=0.5; } return v; }

// Pointer glow + click ripples — the interactive layer, ~5/10 intensity.
vec3 interact(vec2 p, float agp, vec3 col){
  vec2 m = vec2(u_mouse.x * agp, u_mouse.y);
  float d = distance(p, m);
  col += vec3(0.92, 0.42, 0.18) * exp(-d * 4.6) * 0.65;
  col += vec3(0.12, 0.45, 0.55) * exp(-d * 7.2) * 0.28;
  for (int i = 0; i < 6; i++){
    vec3 r = u_ripples[i];
    if (r.z < 0.0) continue;
    vec2 rp = vec2(r.x * agp, r.y);
    float rd = distance(p, rp);
    float radius = r.z * 0.55;
    float ring = exp(-pow((rd - radius) * 7.0, 2.0));
    float fade = clamp(1.0 - r.z / 1.6, 0.0, 1.0);
    col += vec3(0.35, 0.75, 0.9) * ring * fade * 0.7;
  }
  return col;
}
float vign(vec2 uv){ return 1.0 - 0.33 * pow(distance(uv, vec2(0.5)), 2.0); }
`

// 1 — Mesh gradient: smooth drifting color blobs (clean, modern).
const V1 = `
void main(){
  vec2 uv = gl_FragCoord.xy / u_res.xy; float agp = u_res.x/u_res.y; vec2 p = vec2(uv.x*agp, uv.y);
  float t = u_time * 0.06 * u_motion;
  vec2 a = vec2(0.25 + 0.18*sin(t*1.1), 0.32 + 0.16*cos(t*0.9));
  vec2 b = vec2(0.80 + 0.15*cos(t*0.8), 0.66 + 0.15*sin(t));
  vec2 c = vec2(0.55 + 0.22*sin(t*0.6), 0.16 + 0.15*cos(t*1.3));
  float wa = 1.0/(0.05 + pow(distance(uv,a),1.7));
  float wb = 1.0/(0.05 + pow(distance(uv,b),1.7));
  float wc = 1.0/(0.05 + pow(distance(uv,c),1.7));
  float s = wa+wb+wc;
  vec3 col = (vec3(0.13,0.10,0.32)*wa + vec3(0.03,0.20,0.27)*wb + vec3(0.24,0.07,0.20)*wc)/s;
  col = mix(vec3(0.03,0.03,0.06), col, 0.92);
  col = interact(p, agp, col);
  gl_FragColor = vec4(col * vign(uv), 1.0);
}`

// 2 — Aurora ribbons: flowing horizontal light bands.
const V2 = `
void main(){
  vec2 uv = gl_FragCoord.xy / u_res.xy; float agp = u_res.x/u_res.y; vec2 p = vec2(uv.x*agp, uv.y);
  float t = u_time * 0.12 * u_motion;
  vec3 col = vec3(0.03,0.03,0.06);
  for (int i = 0; i < 3; i++){
    float fi = float(i);
    float wob = fbm(vec2(uv.x*2.0 + fi, t*0.6 + fi)) * 0.22;
    float yy = 0.40 + 0.18*fi + wob + 0.05*sin(uv.x*6.0 + t + fi*2.0);
    float band = smoothstep(0.16, 0.0, abs(uv.y - yy));
    vec3 ac = i==0 ? vec3(0.0,0.55,0.42) : i==1 ? vec3(0.10,0.32,0.62) : vec3(0.32,0.10,0.52);
    col += ac * band * 0.45;
  }
  col = interact(p, agp, col);
  gl_FragColor = vec4(col * vign(uv), 1.0);
}`

// 3 — Nebula: deep space, soft clouds + twinkling stars.
const V3 = `
void main(){
  vec2 uv = gl_FragCoord.xy / u_res.xy; float agp = u_res.x/u_res.y; vec2 p = vec2(uv.x*agp, uv.y);
  vec3 col = vec3(0.02,0.02,0.045);
  float n  = fbm(p*3.0 + vec2(u_time*0.015*u_motion, 0.0));
  float n2 = fbm(p*6.0 - vec2(0.0, u_time*0.02*u_motion));
  col += vec3(0.11,0.04,0.24) * smoothstep(0.45,1.0,n);
  col += vec3(0.02,0.11,0.22) * smoothstep(0.50,1.0,n2);
  // round, soft stars (distance-to-cell-centre, not blocky cells)
  vec2 gv = uv*vec2(agp,1.0)*70.0;
  vec2 id = floor(gv); vec2 fv = fract(gv) - 0.5;
  float h = hash(id);
  float star = smoothstep(0.986,1.0,h) * smoothstep(0.38,0.0,length(fv)) * (0.55 + 0.45*sin(u_time*2.0 + h*40.0));
  col += vec3(0.8,0.85,1.0) * star;
  col = interact(p, agp, col);
  gl_FragColor = vec4(col * vign(uv), 1.0);
}`

// 4 — Synthwave grid: glowing perspective floor + horizon sun.
const V4 = `
void main(){
  vec2 uv = gl_FragCoord.xy / u_res.xy; float agp = u_res.x/u_res.y; vec2 p = vec2(uv.x*agp, uv.y);
  float horizon = 0.6;
  vec3 col = vec3(0.03,0.02,0.05);
  if (uv.y < horizon){
    float depth = horizon - uv.y;
    float z = 0.18 / (depth + 0.03);
    float speed = u_time * 0.3 * u_motion;
    float gx = abs(fract((uv.x-0.5)*z*1.2) - 0.5) * 2.0;
    float gz = abs(fract(z - speed) - 0.5) * 2.0;
    float lx = pow(1.0 - gx, 10.0);
    float lz = pow(1.0 - gz, 10.0);
    col += (vec3(0.85,0.10,0.55)*lz + vec3(0.10,0.65,0.95)*lx) * smoothstep(0.0,0.5,depth) * 0.8;
  } else {
    float sky = (uv.y - horizon)/(1.0 - horizon);
    col = mix(vec3(0.16,0.03,0.13), vec3(0.02,0.02,0.06), sky);
    float sun = smoothstep(0.16, 0.0, distance(uv*vec2(agp,1.0), vec2(0.5*agp, horizon+0.10)));
    col += vec3(0.95,0.35,0.45) * sun * 0.6;
  }
  col = interact(p, agp, col);
  gl_FragColor = vec4(col * vign(uv), 1.0);
}`

// 5 — Topographic: clean flowing contour lines over a dark gradient.
const V5 = `
void main(){
  vec2 uv = gl_FragCoord.xy / u_res.xy; float agp = u_res.x/u_res.y; vec2 p = vec2(uv.x*agp, uv.y);
  float t = u_time * 0.07 * u_motion;
  float v = fbm(p*2.6 + vec2(t, t*0.4));
  float c = abs(fract(v*8.0) - 0.5) * 2.0;
  float lines = pow(1.0 - c, 6.0);
  vec3 base = mix(vec3(0.03,0.04,0.08), vec3(0.05,0.11,0.17), v);
  vec3 col = base + vec3(0.10,0.42,0.52) * lines * 0.35;
  col = interact(p, agp, col);
  gl_FragColor = vec4(col * vign(uv), 1.0);
}`

const VARIANTS = [V1, V2, V3, V4, V5]
const VERT = `attribute vec2 a_pos; void main(){ gl_Position = vec4(a_pos, 0.0, 1.0); }`

interface Ripple {
  x: number
  y: number
  start: number
}

function pickVariant(): number {
  if (typeof window === 'undefined') return DEFAULT_VARIANT
  const wp = parseInt(new URLSearchParams(window.location.search).get('wp') ?? '', 10)
  return wp >= 1 && wp <= VARIANTS.length ? wp : DEFAULT_VARIANT
}

export default function ShaderBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, depth: false })
    if (!gl) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const RENDER_SCALE = 0.6
    const FRAME_MS = 1000 / 30
    const FRAG = HEADER + VARIANTS[pickVariant() - 1]

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type)!
      gl.shaderSource(sh, src)
      gl.compileShader(sh)
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        console.error('[ShaderBackground]', gl.getShaderInfoLog(sh))
      }
      return sh
    }
    const program = gl.createProgram()!
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERT))
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAG))
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return
    gl.useProgram(program)

    const vbo = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const aPos = gl.getAttribLocation(program, 'a_pos')
    gl.enableVertexAttribArray(aPos)
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)

    const uRes = gl.getUniformLocation(program, 'u_res')
    const uTime = gl.getUniformLocation(program, 'u_time')
    const uMouse = gl.getUniformLocation(program, 'u_mouse')
    const uMotion = gl.getUniformLocation(program, 'u_motion')
    const uRipples = gl.getUniformLocation(program, 'u_ripples[0]')

    const mouse = { x: 0.5, y: 0.55, tx: 0.5, ty: 0.55 }
    let ripples: Ripple[] = []
    const t0 = performance.now()
    const rippleBuf = new Float32Array(18)

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      const cw = rect.width > 2 ? rect.width : window.innerWidth
      const ch = rect.height > 2 ? rect.height : window.innerHeight
      const w = Math.max(2, Math.floor(cw * RENDER_SCALE))
      const h = Math.max(2, Math.floor(ch * RENDER_SCALE))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
        gl.viewport(0, 0, w, h)
      }
    }

    const draw = (now: number) => {
      resize()
      mouse.x += (mouse.tx - mouse.x) * 0.12
      mouse.y += (mouse.ty - mouse.y) * 0.12
      for (let i = 0; i < 6; i++) {
        const r = ripples[ripples.length - 6 + i]
        if (r) {
          const age = (now - r.start) / 1000
          rippleBuf[i * 3] = r.x
          rippleBuf[i * 3 + 1] = r.y
          rippleBuf[i * 3 + 2] = age > 1.6 ? -1 : age
        } else rippleBuf[i * 3 + 2] = -1
      }
      gl.uniform2f(uRes, canvas.width, canvas.height)
      gl.uniform1f(uTime, (now - t0) / 1000)
      gl.uniform2f(uMouse, mouse.x, mouse.y)
      gl.uniform1f(uMotion, reducedMotion ? 0 : 1)
      gl.uniform3fv(uRipples, rippleBuf)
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
      kick()
    }
    const onMouseMove = (e: MouseEvent) => onMove(e.clientX, e.clientY)
    const onTouchMove = (e: TouchEvent) => e.touches[0] && onMove(e.touches[0].clientX, e.touches[0].clientY)
    const addRipple = (cx: number, cy: number) => {
      ripples.push({ x: cx / window.innerWidth, y: 1 - cy / window.innerHeight, start: performance.now() })
      if (ripples.length > 6) ripples = ripples.slice(-6)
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
    const kicks = [50, 150, 400, 900].map((ms) => window.setTimeout(() => draw(performance.now()), ms))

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

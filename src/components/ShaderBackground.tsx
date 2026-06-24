import { useEffect, useRef } from 'react'

// A subtle, interactive WebGL wallpaper that sits behind the whole app.
//  - a slow flowing dark field (futuristic-OS feel)
//  - a soft glow that trails the pointer
//  - gentle ripples on click / tap
// Deliberately low-contrast and low-res so it never competes with the UI.
// Renders via rAF when available, and also redraws on interaction so it still
// appears + responds in webviews that throttle requestAnimationFrame.

const FRAG = `
precision highp float;
uniform vec2  u_res;
uniform float u_time;
uniform vec2  u_mouse;        // normalized 0..1, y up
uniform float u_motion;       // 0 = reduced motion, 1 = full
uniform vec3  u_ripples[6];   // x, y (normalized), age (s); age < 0 = inactive

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p){
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++){ v += a * noise(p); p *= 2.0; a *= 0.5; }
  return v;
}

void main(){
  vec2 uv = gl_FragCoord.xy / u_res.xy;
  float agp = u_res.x / u_res.y;
  vec2 p = vec2(uv.x * agp, uv.y);

  vec3 col = vec3(0.05, 0.05, 0.085);

  float t = u_time * 0.05 * u_motion;
  float f = fbm(p * 2.1 + vec2(t, -t * 0.6));
  f += 0.5 * fbm(p * 4.2 - vec2(t * 0.7, t));
  // flowing aurora — visible but calm so text stays readable
  col += vec3(0.05, 0.30, 0.40) * smoothstep(0.42, 1.0, f) * 0.6;
  col += vec3(0.30, 0.11, 0.04) * smoothstep(0.68, 1.08, f) * 0.4;

  // pointer glow — the fidget element: a focused orb that trails your finger
  vec2 m = vec2(u_mouse.x * agp, u_mouse.y);
  float d = distance(p, m);
  col += vec3(0.92, 0.40, 0.15) * exp(-d * 4.3) * 1.0;
  col += vec3(0.10, 0.45, 0.55) * exp(-d * 6.5) * 0.42;

  for (int i = 0; i < 6; i++){
    vec3 r = u_ripples[i];
    if (r.z < 0.0) continue;
    vec2 rp = vec2(r.x * agp, r.y);
    float rd = distance(p, rp);
    float radius = r.z * 0.55;
    float ring = exp(-pow((rd - radius) * 7.0, 2.0));
    float fade = clamp(1.0 - r.z / 1.6, 0.0, 1.0);
    col += vec3(0.35, 0.75, 0.9) * ring * fade * 1.0;
  }

  col *= 1.0 - 0.34 * pow(distance(uv, vec2(0.5)), 2.0); // vignette keeps text legible
  gl_FragColor = vec4(col, 1.0);
}`

const VERT = `attribute vec2 a_pos; void main(){ gl_Position = vec4(a_pos, 0.0, 1.0); }`

interface Ripple {
  x: number
  y: number
  start: number
}

export default function ShaderBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, depth: false })
    if (!gl) return // graceful fallback: the CSS body color shows instead

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const RENDER_SCALE = 0.6
    const FRAME_MS = 1000 / 30

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type)!
      gl.shaderSource(sh, src)
      gl.compileShader(sh)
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
        } else {
          rippleBuf[i * 3 + 2] = -1
        }
      }
      gl.uniform2f(uRes, canvas.width, canvas.height)
      gl.uniform1f(uTime, (now - t0) / 1000)
      gl.uniform2f(uMouse, mouse.x, mouse.y)
      gl.uniform1f(uMotion, reducedMotion ? 0 : 1)
      gl.uniform3fv(uRipples, rippleBuf)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }

    let last = 0
    // Event-driven redraw (throttled) so interaction works even without rAF.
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

    // Paint initial frames once layout has settled (covers throttled-rAF cases).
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
      // No loseContext(): StrictMode re-runs this effect on the same canvas.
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

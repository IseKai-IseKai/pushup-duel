// Synthesized sound effects (WebAudio, no asset files) + haptics.
// Preferences persist per device in localStorage; both default on.

const SOUND_KEY = 'pd-sound'
const HAPTICS_KEY = 'pd-haptics'

const pref = (key: string) => {
  try { return localStorage.getItem(key) !== 'off' } catch { return true }
}
const setPref = (key: string, on: boolean) => {
  try { localStorage.setItem(key, on ? 'on' : 'off') } catch { /* ignore */ }
}

export const soundEnabled = () => pref(SOUND_KEY)
export const hapticsEnabled = () => pref(HAPTICS_KEY)
export const setSoundEnabled = (on: boolean) => setPref(SOUND_KEY, on)
export const setHapticsEnabled = (on: boolean) => setPref(HAPTICS_KEY, on)

let ctx: AudioContext | null = null
function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null
  try {
    if (!ctx) ctx = new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    return ctx
  } catch {
    return null
  }
}

function tone(freq: number, dur: number, type: OscillatorType = 'sine', gain = 0.05, delay = 0) {
  const a = audio()
  if (!a) return
  const t = a.currentTime + delay
  const osc = a.createOscillator()
  const g = a.createGain()
  osc.type = type
  osc.frequency.value = freq
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(gain, t + 0.012)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  osc.connect(g).connect(a.destination)
  osc.start(t)
  osc.stop(t + dur + 0.03)
}

export type Sfx = 'tap' | 'success' | 'win'

export function feedback(kind: Sfx, vibrateMs = 10) {
  if (soundEnabled()) {
    switch (kind) {
      case 'tap': tone(420, 0.05, 'sine', 0.03); break
      case 'success': tone(523.25, 0.12, 'sine', 0.05); tone(783.99, 0.16, 'sine', 0.045, 0.09); break
      case 'win': [523.25, 659.25, 783.99].forEach((f, i) => tone(f, 0.18, 'triangle', 0.05, i * 0.09)); break
    }
  }
  if (hapticsEnabled()) {
    try { navigator.vibrate?.(vibrateMs) } catch { /* unsupported */ }
  }
}

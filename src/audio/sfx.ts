/**
 * Звуковые эффекты на Web Audio API — без внешних файлов.
 * Громкость умеренная, звук синтезируется на лету.
 */

type Ctx = AudioContext & { __unlocked?: boolean }

let ctx: Ctx | null = null
let master: GainNode | null = null
let muted = false

function getCtx(): Ctx | null {
  if (typeof window === 'undefined') return null
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AC) return null
    ctx = new AC() as Ctx
    master = ctx.createGain()
    master.gain.value = 0.55
    master.connect(ctx.destination)
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

export function unlockAudio(): void {
  const c = getCtx()
  if (c && !c.__unlocked) {
    c.__unlocked = true
    const o = c.createOscillator()
    const g = c.createGain()
    g.gain.value = 0.0001
    o.connect(g)
    g.connect(master!)
    o.start()
    o.stop(c.currentTime + 0.02)
  }
}

export function setMuted(v: boolean): void {
  muted = v
  if (master) master.gain.value = v ? 0 : 0.55
}

export function isMuted(): boolean {
  return muted
}

type ToneOpts = {
  freq: number
  dur?: number
  type?: OscillatorType
  gain?: number
  delay?: number
  slideTo?: number
}

function tone({ freq, dur = 0.16, type = 'sine', gain = 0.2, delay = 0, slideTo }: ToneOpts): void {
  const c = getCtx()
  if (!c || !master || muted) return
  const t0 = c.currentTime + delay
  const osc = c.createOscillator()
  const g = c.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t0)
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur)
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  osc.connect(g)
  g.connect(master)
  osc.start(t0)
  osc.stop(t0 + dur + 0.05)
}

function noise(dur = 0.12, gain = 0.12, hp = 1200, delay = 0): void {
  const c = getCtx()
  if (!c || !master || muted) return
  const t0 = c.currentTime + delay
  const len = Math.floor(c.sampleRate * dur)
  const buf = c.createBuffer(1, len, c.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len)
  const src = c.createBufferSource()
  src.buffer = buf
  const filter = c.createBiquadFilter()
  filter.type = 'highpass'
  filter.frequency.value = hp
  const g = c.createGain()
  g.gain.setValueAtTime(gain, t0)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  src.connect(filter)
  filter.connect(g)
  g.connect(master)
  src.start(t0)
}

type SfxName =
  | 'click'
  | 'hover'
  | 'select'
  | 'tick'
  | 'tickUrgent'
  | 'timeout'
  | 'win'
  | 'correct'
  | 'wrong'
  | 'plus'
  | 'minus'
  | 'coin'
  | 'spin'
  | 'whoosh'
  | 'confettiPop'
  | 'drumroll'

/**
 * Анти-спам для коротких эффектов: один и тот же звук не запускается чаще,
 * чем раз в `minGap` мс (защита от двойных кликов и StrictMode).
 */
const lastPlayed: Partial<Record<SfxName, number>> = {}

function allow(name: SfxName, minGap: number): boolean {
  const now = Date.now()
  const prev = lastPlayed[name] ?? 0
  if (now - prev < minGap) return false
  lastPlayed[name] = now
  return true
}

/** Сброс анти-спама (используется в тестах). */
export function resetSfxForTests(): void {
  for (const k of Object.keys(lastPlayed)) delete lastPlayed[k as SfxName]
}

export const sfx = {
  click(): void {
    if (!allow('click', 80)) return
    tone({ freq: 520, dur: 0.07, type: 'triangle', gain: 0.14, slideTo: 760 })
  },
  hover(): void {
    if (!allow('hover', 60)) return
    tone({ freq: 880, dur: 0.04, type: 'sine', gain: 0.05 })
  },
  select(): void {
    if (!allow('select', 120)) return
    tone({ freq: 440, dur: 0.09, type: 'triangle', gain: 0.16, slideTo: 660 })
    tone({ freq: 660, dur: 0.1, type: 'sine', gain: 0.1, delay: 0.06 })
  },
  tick(): void {
    if (!allow('tick', 300)) return
    tone({ freq: 1200, dur: 0.035, type: 'square', gain: 0.05 })
  },
  tickUrgent(): void {
    if (!allow('tickUrgent', 250)) return
    tone({ freq: 1500, dur: 0.05, type: 'square', gain: 0.09 })
  },
  timeout(): void {
    if (!allow('timeout', 1000)) return
    tone({ freq: 220, dur: 0.4, type: 'sawtooth', gain: 0.14, slideTo: 110 })
  },
  /** Фанфары победы: восходящее арпеджио. */
  win(): void {
    if (!allow('win', 1200)) return
    const notes = [523.25, 659.25, 783.99, 1046.5]
    notes.forEach((f, i) => {
      tone({ freq: f, dur: 0.34, type: 'triangle', gain: 0.16, delay: i * 0.11 })
      tone({ freq: f * 2, dur: 0.3, type: 'sine', gain: 0.06, delay: i * 0.11 })
    })
    tone({ freq: 1046.5, dur: 0.7, type: 'triangle', gain: 0.12, delay: 0.46 })
  },
  /** Короткий «правильный ответ». */
  correct(): void {
    if (!allow('correct', 400)) return
    tone({ freq: 659.25, dur: 0.14, type: 'triangle', gain: 0.16 })
    tone({ freq: 880, dur: 0.2, type: 'triangle', gain: 0.16, delay: 0.12 })
  },
  /** Провал: нисходящий аккорд. */
  wrong(): void {
    if (!allow('wrong', 400)) return
    tone({ freq: 311.13, dur: 0.22, type: 'sawtooth', gain: 0.12, slideTo: 233.08 })
    tone({ freq: 233.08, dur: 0.34, type: 'triangle', gain: 0.12, delay: 0.16, slideTo: 155.56 })
  },
  plus(): void {
    if (!allow('plus', 300)) return
    tone({ freq: 880, dur: 0.12, type: 'sine', gain: 0.14 })
    tone({ freq: 1320, dur: 0.18, type: 'sine', gain: 0.1, delay: 0.09 })
  },
  minus(): void {
    if (!allow('minus', 300)) return
    tone({ freq: 392, dur: 0.18, type: 'triangle', gain: 0.14, slideTo: 196 })
  },
  /** Звук подбрасывания монетки. */
  coin(): void {
    if (!allow('coin', 900)) return
    for (let i = 0; i < 9; i++) {
      tone({ freq: 1400 + Math.random() * 600, dur: 0.05, type: 'sine', gain: 0.07, delay: i * 0.09 })
    }
  },
  /** Крутящаяся рулетка. */
  spin(): void {
    if (!allow('spin', 1500)) return
    for (let i = 0; i < 16; i++) {
      const decay = 1 - i / 22
      tone({ freq: 700 + (i % 4) * 130, dur: 0.05, type: 'triangle', gain: 0.09 * decay, delay: i * 0.11 })
    }
  },
  whoosh(): void {
    if (!allow('whoosh', 250)) return
    noise(0.35, 0.1, 700)
  },
  confettiPop(): void {
    if (!allow('confettiPop', 250)) return
    noise(0.25, 0.16, 900)
    tone({ freq: 1200, dur: 0.1, type: 'sine', gain: 0.08, delay: 0.05 })
  },
  drumroll(): void {
    if (!allow('drumroll', 700)) return
    for (let i = 0; i < 12; i++) {
      noise(0.05, 0.05 + (i / 24), 300, i * 0.06)
    }
  },
}

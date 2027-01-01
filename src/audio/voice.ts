/**
 * Голос ведущего.
 * 1) Локальные mp3 из public/audio (сгенерированы edge-tts, ru-RU-DmitryNeural).
 * 2) Фолбэк — только мужские русские голоса браузера (Dmitry / Pavel / Yuri).
 * Скорость воспроизведения всегда 1.0.
 */

export const VOICE_VERSION = '?v=2'

/** Ключи реплик (соответствуют scripts/voice_lines.json). */
export type VoiceKey =
  | 'welcome'
  | 'rules'
  | 'start'
  | 'turn'
  | 'col1'
  | 'col2'
  | 'col3'
  | 'col4'
  | 'col5'
  | 'col6'
  | 'question'
  | 'timer15'
  | 'timeup'
  | 'reveal'
  | 'correct'
  | 'wrong'
  | 'plus'
  | 'zero'
  | 'next'
  | 'double_q'
  | 'double_x2'
  | 'double_x1'
  | 'noopen'
  | 'bonus_plus'
  | 'bonus_minus'
  | 'coin'
  | 'coin_toss'
  | 'heads'
  | 'tails'
  | 'coin_win'
  | 'coin_lose'
  | 'tax'
  | 'tax_pay'
  | 'tax_gain'
  | 'reverse'
  | 'hand'
  | 'rob_ok'
  | 'rob_all'
  | 'boxes'
  | 'box_open'
  | 'heist'
  | 'roulette'
  | 'rl_plus'
  | 'rl_zero'
  | 'rl_swap'
  | 'allin'
  | 'allin_win'
  | 'allin_lose'
  | 'allin_safe'
  | 'final'
  | 'applause'
  | 'winner'
  | 'thanks'
  | 'kick'

const BASE = import.meta.env.BASE_URL || '/'
const audioUrl = (key: VoiceKey): string => `${BASE}audio/${key}.mp3${VOICE_VERSION}`

/** Адрес озвучки конкретного вопроса (генерируется из текста вопроса). */
export const questionAudioUrl = (id: string): string => `${BASE}audio/q/${id}.mp3${VOICE_VERSION}`

let current: HTMLAudioElement | null = null
let speaking = false
let onStateChange: ((speaking: boolean) => void) | null = null
let voiceEnabled = true
let volume = 0.95

/** Мужские русские голоса для фолбэка. */
const MALE_HINTS = ['dmitry', 'dmitriy', 'pavel', 'yuri', 'yuriy', 'иван', 'пётр']
const FEMALE_HINTS = ['svetlana', 'irina', 'elena', 'alena', 'наталья', 'милена', 'kseniya', 'polina', 'katya', 'anna']

const FEMALE_HINTS_LOWER = [...FEMALE_HINTS, 'female', 'женск']

function pickRussianMaleVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null
  const voices = window.speechSynthesis.getVoices()
  const ru = voices.filter((v) => v.lang?.toLowerCase().startsWith('ru'))
  const males = ru.filter((v) => {
    const n = v.name.toLowerCase()
    if (FEMALE_HINTS_LOWER.some((f) => n.includes(f))) return false
    return MALE_HINTS.some((m) => n.includes(m))
  })
  if (males.length) return males[0]
  return null
}

function speakFallback(text: string): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false
  const voice = pickRussianMaleVoice()
  if (!voice) return false
  window.speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.voice = voice
  u.lang = 'ru-RU'
  u.rate = 0.97
  u.pitch = 1.0
  u.volume = volume
  setSpeaking(true)
  u.onend = () => setSpeaking(false)
  u.onerror = () => setSpeaking(false)
  window.speechSynthesis.speak(u)
  return true
}

function setSpeaking(v: boolean): void {
  speaking = v
  onStateChange?.(v)
}

/** Подписка на «говорит ли ведущий» (для анимации рта). */
export function subscribeSpeaking(cb: (speaking: boolean) => void): () => void {
  onStateChange = cb
  cb(speaking)
  return () => {
    if (onStateChange === cb) onStateChange = null
  }
}

export function isSpeaking(): boolean {
  return speaking
}

export function setVoiceEnabled(v: boolean): void {
  voiceEnabled = v
  if (!v) stopVoice()
}

export function isVoiceEnabled(): boolean {
  return voiceEnabled
}

export function setVoiceVolume(v: number): void {
  volume = Math.max(0, Math.min(1, v))
}

export function stopVoice(): void {
  if (current) {
    try {
      current.pause()
      current.currentTime = 0
    } catch {
      /* noop */
    }
    current = null
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel()
  }
  setSpeaking(false)
}

/** Тексты для фолбэка (если mp3 недоступен). */
const FALLBACK_TEXT: Partial<Record<VoiceKey, string>> = {
  welcome: 'Добро пожаловать на семейный квиз!',
  rules: 'Правила простые: выбирайте ячейку, отвечайте на вопрос и зарабатывайте очки.',
  start: 'Итак, начинаем нашу игру!',
  turn: 'Твой ход! Выбирай ячейку на поле!',
  question: 'Внимание, вопрос!',
  timer15: 'У тебя пятнадцать секунд на раздумье!',
  timeup: 'Время вышло!',
  reveal: 'Смотрите, правильный ответ!',
  correct: 'Отлично, верный ответ!',
  wrong: 'Увы, ответ неверный.',
  plus: 'Очки начислены!',
  zero: 'Очки не начисляются.',
  next: 'Ход переходит следующему игроку!',
  final: 'Финал! Подводим итоги!',
  winner: 'Победитель определён!',
  thanks: 'Спасибо за игру, вы все молодцы!',
}

export type PlayOptions = {
  /** Прервать текущую реплику. */
  interrupt?: boolean
  /** Колбэк по завершении (или сразу при ошибке). */
  onEnd?: () => void
}

/** Проигрывает реплику ведущего. Возвращает true, если удалось запустить. */
export function playVoice(key: VoiceKey, opts: PlayOptions = {}): boolean {
  if (!voiceEnabled) {
    opts.onEnd?.()
    return false
  }
  const { interrupt = true, onEnd } = opts
  if (interrupt) stopVoice()
  const el = new Audio(audioUrl(key))
  el.playbackRate = 1.0
  el.volume = volume
  el.preload = 'auto'
  current = el
  const finish = () => {
    if (current === el) {
      setSpeaking(false)
      current = null
    }
    onEnd?.()
  }
  el.onplaying = () => setSpeaking(true)
  el.onended = finish
  el.onerror = () => {
    // mp3 не загрузился — пробуем мужской русский голос браузера
    const text = FALLBACK_TEXT[key]
    if (text && speakFallback(text)) {
      const check = window.setInterval(() => {
        if (!window.speechSynthesis.speaking) {
          window.clearInterval(check)
          finish()
        }
      }, 120)
    } else {
      finish()
    }
  }
  el.play().catch(() => {
    const text = FALLBACK_TEXT[key]
    if (text && speakFallback(text)) {
      const check = window.setInterval(() => {
        if (!window.speechSynthesis.speaking) {
          window.clearInterval(check)
          finish()
        }
      }, 120)
    } else {
      finish()
    }
  })
  return true
}

/** Озвучивает текст вопроса голосом ведущего (файл public/audio/q/<id>.mp3). */
export function playQuestionVoice(questionId: string, opts: PlayOptions = {}): boolean {
  if (!voiceEnabled) {
    opts.onEnd?.()
    return false
  }
  const { interrupt = true, onEnd } = opts
  if (interrupt) stopVoice()
  const el = new Audio(questionAudioUrl(questionId))
  el.playbackRate = 1.0
  el.volume = volume
  current = el
  const finish = () => {
    if (current === el) {
      setSpeaking(false)
      current = null
    }
    onEnd?.()
  }
  el.onplaying = () => setSpeaking(true)
  el.onended = finish
  el.onerror = finish
  el.play().catch(finish)
  return true
}

/** Произвольная реплика (для событий, где текст собирается на лету). */
export function playVoiceArtifact(key: VoiceKey, fallbackText?: string, opts: PlayOptions = {}): boolean {
  if (!voiceEnabled) {
    opts.onEnd?.()
    return false
  }
  const { interrupt = true, onEnd } = opts
  if (interrupt) stopVoice()
  const el = new Audio(audioUrl(key))
  el.playbackRate = 1.0
  el.volume = volume
  current = el
  const finish = () => {
    if (current === el) {
      setSpeaking(false)
      current = null
    }
    onEnd?.()
  }
  el.onplaying = () => setSpeaking(true)
  el.onended = finish
  el.onerror = () => {
    if (fallbackText && speakFallback(fallbackText)) {
      const check = window.setInterval(() => {
        if (!window.speechSynthesis.speaking) {
          window.clearInterval(check)
          finish()
        }
      }, 120)
    } else finish()
  }
  el.play().catch(() => {
    if (fallbackText && speakFallback(fallbackText)) {
      const check = window.setInterval(() => {
        if (!window.speechSynthesis.speaking) {
          window.clearInterval(check)
          finish()
        }
      }, 120)
    } else finish()
  })
  return true
}

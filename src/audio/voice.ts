/**
 * Голос ведущего.
 * 1) Локальные mp3 из public/audio (сгенерированы edge-tts, ru-RU-DmitryNeural).
 * 2) Фолбэк — только мужские русские голоса браузера (Dmitry / Pavel / Yuri).
 * Скорость воспроизведения всегда 1.0.
 *
 * Вся низкоуровневая работа (один HTMLAudioElement, остановка предыдущей
 * реплики, очередь без наложений, защита от двойного запуска) живёт в
 * singleton-менеджере `audioManager` (см. ./manager.ts).
 */

import { audioManager } from './manager'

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
  | 'col7'
  | 'col8'
  | 'col9'
  | 'col10'
  | 'pot'
  | 'crown'

const BASE = import.meta.env.BASE_URL || '/'
const audioUrl = (key: VoiceKey): string => `${BASE}audio/${key}.mp3${VOICE_VERSION}`

/** Адрес озвучки конкретного вопроса (генерируется из текста вопроса). */
export const questionAudioUrl = (id: string): string => `${BASE}audio/q/${id}.mp3${VOICE_VERSION}`

/**
 * Тексты для фолбэка (если mp3 недоступен).
 * Мужские русские голоса браузера: Dmitry / Pavel / Yuri (см. MALE_HINTS в manager.ts).
 */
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
  kick: 'Игрок выбывает из игры, остальные продолжают!',
  col7: 'Колонка «Кино и мультфильмы»!',
  col8: 'Колонка «Чудеса света»! География!',
  col9: 'Колонка «Наука и изобретения»!',
  col10: 'Колонка «Книги и сказки»!',
  pot: 'Банк для всех! Тебе сто очков, а каждый соперник получает по пятьдесят!',
  crown: 'Корона снимается с лидера! Сто пятьдесят очков переходят к тебе!',
}

export type PlayOptions = {
  /** Колбэк по завершении реплики (или сразу при ошибке/отмене). */
  onEnd?: () => void
  /**
   * Не перебивать звучащую сейчас реплику, а встать сразу после неё.
   * Нужно, когда новая фраза логически продолжает предыдущую
   * (приветствие колонки → вопрос, реакция → передача хода).
   */
  afterCurrent?: boolean
}

/** Подписка на «говорит ли ведущий» (для анимации рта). */
export function subscribeSpeaking(cb: (speaking: boolean) => void): () => void {
  return audioManager.subscribe(cb)
}

export function isSpeaking(): boolean {
  return audioManager.isSpeaking()
}

export function setVoiceEnabled(v: boolean): void {
  audioManager.setEnabled(v)
}

export function isVoiceEnabled(): boolean {
  return audioManager.isEnabled()
}

export function setVoiceVolume(v: number): void {
  audioManager.setVolume(v)
}

/**
 * Мгновенная остановка: пауза, сброс позиции, отмена очереди таймеров и
 * speechSynthesis. Вызывается, когда игрок закрывает окно/нажимает другую
 * карточку.
 */
export function stopVoice(): void {
  audioManager.stop()
}

/**
 * Отложенная остановка — для размонтирования компонентов: в StrictMode
 * эффект снимается и сразу монтируется заново, поэтому глушим звук только
 * если за delay не началась новая реплика.
 */
export function stopVoiceSoon(delay = 90): void {
  audioManager.stopSoon(delay)
}

/** Отменить отложенную остановку (реплика продолжает играть). */
export function keepVoiceAlive(): void {
  audioManager.keepAlive()
}

/** Проигрывает реплику ведущего. Предыдущая реплика глушится. */
export function playVoice(key: VoiceKey, opts: PlayOptions = {}): boolean {
  return audioManager.play(
    {
      key,
      url: audioUrl(key),
      fallbackText: FALLBACK_TEXT[key],
      onEnd: opts.onEnd,
    },
    { afterCurrent: opts.afterCurrent },
  )
}

/**
 * Проигрывает цепочку реплик строго последовательно: вторая начнётся только
 * по onended первой. `opts.onEnd` вызывается по завершении последней.
 */
export function playVoiceChain(keys: VoiceKey[], opts: PlayOptions = {}): boolean {
  return audioManager.play(
    keys.map((key, i) => ({
      key,
      url: audioUrl(key),
      fallbackText: FALLBACK_TEXT[key],
      onEnd: i === keys.length - 1 ? opts.onEnd : undefined,
    })),
    { afterCurrent: opts.afterCurrent },
  )
}

/**
 * Планирует реплику через delay. Таймер отменяется при любом stop()/play(),
 * поэтому отложенная фраза не перебьёт новое действие игрока.
 */
export function scheduleVoice(key: VoiceKey, delay: number, opts: PlayOptions = {}): { cancel: () => void } {
  return audioManager.schedule(delay, () => playVoice(key, opts))
}

/** Планирует цепочку реплик (вторая — строго по onended первой). */
export function scheduleVoiceChain(
  keys: VoiceKey[],
  delay: number,
  opts: PlayOptions = {},
): { cancel: () => void } {
  return audioManager.schedule(delay, () => playVoiceChain(keys, opts))
}

/** Планирует произвольное действие (не голос) с отменой при stop()/play(). */
export function schedule(delay: number, fn: () => void): { cancel: () => void } {
  return audioManager.schedule(delay, fn)
}

/**
 * Добавляет реплику в очередь: она зазвучит после текущей (не перебивая её).
 * Удобно для цепочек «реакция → передача хода».
 */
export function enqueueVoice(key: VoiceKey, opts: PlayOptions = {}): boolean {
  return audioManager.enqueue({
    key,
    url: audioUrl(key),
    fallbackText: FALLBACK_TEXT[key],
    onEnd: opts.onEnd,
  })
}

/**
 * Озвучивает текст вопроса голосом ведущего (файл public/audio/q/<id>.mp3).
 * `fallbackText` — текст вопроса для фолбэка через speechSynthesis.
 */
export function playQuestionVoice(
  questionId: string,
  opts: PlayOptions & { fallbackText?: string; afterCurrent?: boolean } = {},
): boolean {
  return audioManager.play(
    {
      key: `q:${questionId}`,
      url: questionAudioUrl(questionId),
      fallbackText: opts.fallbackText,
      onEnd: opts.onEnd,
    },
    { afterCurrent: opts.afterCurrent },
  )
}

/** Состояние менеджера (для тестов и отладки). */
export function voiceState(): { key: string; queued: number; speaking: boolean; plays: number } {
  return {
    key: audioManager.currentKey(),
    queued: audioManager.queued(),
    speaking: audioManager.isSpeaking(),
    plays: audioManager.playCount,
  }
}

/**
 * Персональная фраза похвалы: имя игрока приходит из пользовательского ввода,
 * поэтому готового mp3 для неё нет — фраза читается голосом ведущего
 * через тот же AudioManager (та же очередь, без наложений).
 */
export function playPraise(text: string, opts: PlayOptions & { playerId?: string } = {}): boolean {
  return audioManager.play(
    {
      key: `praise:${opts.playerId ?? ''}:${text}`,
      fallbackText: text,
      onEnd: opts.onEnd,
    },
    { afterCurrent: opts.afterCurrent },
  )
}

/** Шаг сценария озвучки: готовая реплика или персональная фраза с именем. */
export type VoiceStep =
  | { kind: 'key'; key: VoiceKey }
  | { kind: 'praise'; text: string; playerId?: string }

/**
 * Проигрывает сценарий из нескольких шагов строго последовательно:
 * каждая следующая реплика стартует по onended предыдущей.
 * Удобно для цепочек вида «верно» → «похвала с именем» → «очки начислены».
 */
export function playVoiceSequence(steps: VoiceStep[], opts: PlayOptions = {}): boolean {
  return audioManager.play(
    steps.map((step, i) => {
      const last = i === steps.length - 1
      if (step.kind === 'praise') {
        return {
          key: `praise:${step.playerId ?? ''}:${step.text}`,
          fallbackText: step.text,
          onEnd: last ? opts.onEnd : undefined,
        }
      }
      return {
        key: step.key,
        url: audioUrl(step.key),
        fallbackText: FALLBACK_TEXT[step.key],
        onEnd: last ? opts.onEnd : undefined,
      }
    }),
    { afterCurrent: opts.afterCurrent },
  )
}

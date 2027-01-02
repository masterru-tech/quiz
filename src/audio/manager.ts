/**
 * Единый менеджер озвучки (singleton).
 *
 * Задачи:
 *  1) Один переиспользуемый HTMLAudioElement на весь голос ведущего —
 *     старые треки не доигрывают поверх новых.
 *  2) Перед запуском любой реплики предыдущая глушится: pause() +
 *     currentTime = 0 + speechSynthesis.cancel() (для фолбэка).
 *  3) Строгая очередь: в моменте звучит ровно одна реплика, следующая
 *     стартует только по onended предыдущей (никаких наложений).
 *  4) Защита от двойного запуска (StrictMode / двойной клик): одинаковый
 *     запрос в течение DEDUPE_WINDOW_MS игнорируется.
 */

export type VoiceItem = {
  /** Логический ключ реплики (для дедупликации). */
  key: string
  /** URL mp3. Нет url — реплика читается речью браузера (текст с именем игрока). */
  url?: string
  /** Текст для фолбэка через speechSynthesis (если mp3 недоступен). */
  fallbackText?: string
  /** Колбэк по завершении реплики (или сразу при ошибке/отмене). */
  onEnd?: () => void
  /**
   * Сначала попробовать прочитать `fallbackText` речью (например, похвала
   * с именем игрока), а если русского голоса в браузере нет — сыграть mp3.
   */
  speechFirst?: boolean
}

type Listener = (speaking: boolean) => void

/** Окно дедупликации: одинаковый ключ в этот интервал не запускается дважды. */
const DEDUPE_WINDOW_MS = 400

/** Запланированная реплика/действие: таймер, который снимается при stop(). */
export type VoiceTimer = { cancel: () => void }

/** Мужские русские голоса для фолбэка (женские отсеиваются). */
const MALE_HINTS = ['dmitry', 'dmitriy', 'pavel', 'yuri', 'yuriy', 'иван', 'пётр']
const FEMALE_HINTS = ['svetlana', 'irina', 'elena', 'alena', 'наталья', 'милена', 'kseniya', 'polina', 'katya', 'anna', 'female', 'женск']

function pickRussianMaleVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null
  const voices = window.speechSynthesis.getVoices()
  const ru = voices.filter((v) => v.lang?.toLowerCase().startsWith('ru'))
  const males = ru.filter((v) => {
    const n = v.name.toLowerCase()
    if (FEMALE_HINTS.some((f) => n.includes(f))) return false
    return MALE_HINTS.some((m) => n.includes(m))
  })
  return males.length ? males[0] : null
}

export class AudioManager {
  /** Единственный элемент для голоса. */
  private el: HTMLAudioElement | null = null
  /** Токен текущего воспроизведения: старые колбэки игнорируются. */
  private token = 0
  private speakingFlag = false
  private listeners = new Set<Listener>()
  private queue: VoiceItem[] = []
  private current: VoiceItem | null = null
  private lastKey = ''
  private lastKeyAt = 0
  private enabled = true
  private volume = 0.95
  private timers = new Set<number>()
  private pendingStop: number | null = null
  private fallbackPoll: number | null = null
  private onChange: ((speaking: boolean) => void) | null = null
  /** Счётчик запусков — используется в тестах. */
  playCount = 0

  setOnChange(fn: ((speaking: boolean) => void) | null): void {
    this.onChange = fn
  }

  subscribe(cb: Listener): () => void {
    this.listeners.add(cb)
    cb(this.speakingFlag)
    return () => {
      this.listeners.delete(cb)
    }
  }

  isSpeaking(): boolean {
    return this.speakingFlag
  }

  currentKey(): string {
    return this.current?.key ?? ''
  }

  queued(): number {
    return this.queue.length
  }

  setEnabled(v: boolean): void {
    this.enabled = v
    if (!v) this.stop()
  }

  isEnabled(): boolean {
    return this.enabled
  }

  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v))
    if (this.el) this.el.volume = this.volume
  }

  private setSpeaking(v: boolean): void {
    if (this.speakingFlag === v) return
    this.speakingFlag = v
    this.onChange?.(v)
    this.listeners.forEach((l) => l(v))
  }

  /** Ленивое создание единственного аудио-элемента. */
  private audio(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio !== 'function') return null
    if (!this.el) {
      const el = new Audio()
      el.preload = 'auto'
      el.playbackRate = 1.0
      el.volume = this.volume
      this.el = el
    }
    return this.el
  }

  private clearTimers(): void {
    this.timers.forEach((t) => clearTimeout(t))
    this.timers.clear()
  }

  private cancelPendingStop(): void {
    if (this.pendingStop !== null) {
      clearTimeout(this.pendingStop)
      this.pendingStop = null
    }
  }

  private stopFallback(): void {
    if (this.fallbackPoll !== null) {
      clearInterval(this.fallbackPoll)
      this.fallbackPoll = null
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel()
      } catch {
        /* noop */
      }
    }
  }

  /**
   * Полная остановка: пауза, сброс позиции, отмена очереди, таймеров
   * и синтезатора речи. После вызова не звучит ничего.
   */
  stop(): void {
    this.token += 1
    this.clearTimers()
    this.cancelPendingStop()
    this.queue = []
    this.current = null
    const el = this.el
    if (el) {
      el.onplaying = null
      el.onended = null
      el.onerror = null
      try {
        el.pause()
      } catch {
        /* noop */
      }
      try {
        el.currentTime = 0
      } catch {
        /* noop */
      }
      try {
        if (typeof el.removeAttribute === 'function') el.removeAttribute('src')
        if (typeof el.load === 'function') el.load()
      } catch {
        /* noop */
      }
    }
    this.stopFallback()
    this.setSpeaking(false)
  }

  /**
   * Отложенная остановка. Нужна для размонтирования компонента: в StrictMode
   * эффект снимается и монтируется заново, поэтому «настоящий» уход
   * определяется по отсутствию нового запуска в течение delay.
   */
  stopSoon(delay = 90): void {
    this.cancelPendingStop()
    if (typeof window === 'undefined') {
      this.stop()
      return
    }
    this.pendingStop = window.setTimeout(() => {
      this.pendingStop = null
      this.stop()
    }, delay)
  }

  /** Отменяет отложенную остановку (началась новая реплика / ремаунт). */
  keepAlive(): void {
    this.cancelPendingStop()
  }

  /**
   * Запускает реплику (или цепочку), прерывая всё, что звучало до этого.
   *
   * `afterCurrent: true` — не перебивать звучащую сейчас реплику, а встать
   * сразу после неё (нужно для озвучки вопроса: сначала ведущий объявляет
   * колонку, затем читает вопрос). Дубликаты при этом отбрасываются.
   */
  play(items: VoiceItem | VoiceItem[], opts: { afterCurrent?: boolean } = {}): boolean {
    const list = Array.isArray(items) ? items : [items]
    // Любая попытка запуска отменяет отложенную остановку: если компонент
    // перемонтировался (StrictMode) и снова просит звук — глушить нельзя.
    this.keepAlive()
    if (!this.enabled) {
      list.forEach((i) => i.onEnd?.())
      return false
    }
    if (!list.length) return false

    // Дедупликация: тот же звук уже играет (StrictMode, двойной клик).
    const first = list[0]
    if (this.current && this.current.key === first.key && Date.now() - this.lastKeyAt < DEDUPE_WINDOW_MS) {
      return false
    }

    if (opts.afterCurrent && this.current) {
      // Не перебиваем: встаём в очередь сразу после текущей реплики.
      return this.enqueue(list)
    }

    this.stop()
    this.queue = [...list]
    this.runNext()
    return true
  }

  /**
   * Добавляет реплики в конец очереди: они зазвучат строго после окончания
   * текущей (по onended), не перебивая её.
   *
   * Дубликаты отбрасываются: в StrictMode эффект монтируется дважды, и одна и
   * та же реплика не должна попасть в очередь два раза.
   */
  enqueue(items: VoiceItem | VoiceItem[]): boolean {
    const list = Array.isArray(items) ? items : [items]
    this.keepAlive()
    if (!this.enabled) {
      list.forEach((i) => i.onEnd?.())
      return false
    }
    const fresh = list.filter(
      (i) =>
        i.key !== this.current?.key &&
        !this.queue.some((q) => q.key === i.key) &&
        // только что закончившаяся реплика не должна повторяться
        !(i.key === this.lastKey && Date.now() - this.lastKeyAt < DEDUPE_WINDOW_MS),
    )
    if (!fresh.length) return false
    this.keepAlive()
    this.queue.push(...fresh)
    if (!this.current) this.runNext()
    return true
  }

  /**
   * Планирует действие через delay. Таймер хранится в тех же «прерываемых»
   * таймерах: любой stop()/play() его снимет, поэтому отложенные реплики
   * не «выстреливают» поверх нового действия.
   */
  schedule(delay: number, fn: () => void): VoiceTimer {
    if (typeof window === 'undefined') {
      fn()
      return { cancel: () => {} }
    }
    const id = window.setTimeout(() => {
      this.timers.delete(id)
      fn()
    }, Math.max(0, delay))
    this.timers.add(id)
    return {
      cancel: () => {
        clearTimeout(id)
        this.timers.delete(id)
      },
    }
  }

  private runNext(): void {
    const next = this.queue.shift()
    if (!next) {
      this.current = null
      this.setSpeaking(false)
      return
    }
    this.current = next
    this.start(next)
  }

  private start(item: VoiceItem): void {
    const el = this.audio()
    const my = ++this.token
    this.lastKey = item.key
    this.lastKeyAt = Date.now()
    this.playCount += 1

    let settled = false
    const done = () => {
      if (settled || my !== this.token) return
      settled = true
      this.current = null
      item.onEnd?.()
      this.runNext()
    }

    // Похвала с именем игрока: сначала пробуем речь (имя приходит из ввода,
    // готового mp3 для него нет). Если русского голоса нет — играем mp3.
    if (item.speechFirst && item.fallbackText) {
      const spoken = this.speakNow(item.fallbackText, my, done)
      if (spoken) return
      if (!item.url) {
        done()
        return
      }
      // иначе падаем на обычное воспроизведение mp3 ниже
    }

    // Реплика без файла: читаем речью того же ведущего — через тот же токен
    // и ту же очередь, без наложений.
    if (!item.url) {
      if (item.fallbackText && this.speakNow(item.fallbackText, my, done)) return
      done()
      return
    }

    if (!el) {
      // Нет аудио-элемента (SSR) — сразу передаём ход дальше.
      this.current = null
      item.onEnd?.()
      this.runNext()
      return
    }

    el.onplaying = () => {
      if (my === this.token && !settled) this.setSpeaking(true)
    }
    el.onended = done
    el.onerror = () => {
      if (settled || my !== this.token) return
      if (item.fallbackText && this.speakFallback(item.fallbackText, my, done)) return
      done()
    }

    el.src = item.url
    el.volume = this.volume
    el.playbackRate = 1.0
    try {
      el.currentTime = 0
    } catch {
      /* noop */
    }

    const started = el.play()
    if (started && typeof started.catch === 'function') {
      started.catch(() => {
        if (settled || my !== this.token) return
        if (item.fallbackText && this.speakFallback(item.fallbackText, my, done)) return
        done()
      })
    }
  }

  /**
   * Читает текст речью ведущего (тот же мужской русский голос).
   * Используется для персональных фраз с именами игроков: имя приходит из
   * пользовательского ввода, поэтому готового mp3 для него нет.
   * Работает через ту же очередь и тот же токен — наложений нет.
   */
  private speakNow(text: string, my: number, done: () => void): boolean {
    return this.speakWithVoice(text, my, done, true)
  }

  /** Фолбэк на мужской русский голос браузера (только если mp3 не заиграл). */
  private speakFallback(text: string, my: number, done: () => void): boolean {
    return this.speakWithVoice(text, my, done, false)
  }

  private speakWithVoice(text: string, my: number, done: () => void, allowAnyRu: boolean): boolean {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false
    const synth = window.speechSynthesis
    let voice = pickRussianMaleVoice()
    // Для персональных фраз допустим любой русский голос, если мужского нет:
    // лучше произнести имя, чем промолчать.
    if (!voice && allowAnyRu) {
      voice = synth.getVoices().find((v) => v.lang?.toLowerCase().startsWith('ru')) ?? null
    }
    // Голоса в браузере подгружаются асинхронно: если список ещё пуст,
    // ждём события voiceschanged и только потом читаем фразу.
    if (!voice && !synth.getVoices().length && typeof window.addEventListener === 'function') {
      const startedAt = Date.now()
      const onVoices = () => {
        window.removeEventListener('voiceschanged', onVoices)
        if (my !== this.token) return
        if (Date.now() - startedAt > 1500) {
          done()
          return
        }
        if (!this.speakWithVoice(text, my, done, allowAnyRu)) done()
      }
      window.addEventListener('voiceschanged', onVoices)
      // Страховка: если события так и не будет, не подвешиваем очередь.
      this.schedule(1500, () => {
        window.removeEventListener('voiceschanged', onVoices)
        if (my === this.token) {
          this.setSpeaking(false)
          done()
        }
      })
      return true
    }
    if (!voice) return false
    try {
      synth.cancel()
    } catch {
      /* noop */
    }
    const u = new SpeechSynthesisUtterance(text)
    u.voice = voice
    u.lang = 'ru-RU'
    u.rate = 0.97
    u.pitch = 1.0
    u.volume = this.volume
    this.setSpeaking(true)
    u.onend = () => {
      if (my !== this.token) return
      this.setSpeaking(false)
      done()
    }
    u.onerror = () => {
      if (my !== this.token) return
      this.setSpeaking(false)
      done()
    }
    try {
      synth.speak(u)
    } catch {
      return false
    }
    return true
  }

  /** Сброс для тестов. */
  resetForTests(): void {
    this.stop()
    this.el = null
    this.playCount = 0
    this.lastKey = ''
    this.lastKeyAt = 0
  }
}

/** Единственный экземпляр на всё приложение. */
export const audioManager = new AudioManager()

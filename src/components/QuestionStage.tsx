import { useEffect, useMemo, useRef, useState } from 'react'
import type { CurrentCell, GameState, Player, Question } from '../types'
import { sfx } from '../audio/sfx'
import { keepVoiceAlive, playQuestionVoice, playVoice, playVoiceChain, stopVoiceSoon } from '../audio/voice'
import { Host, useSpeaking } from '../ui/Ornaments'
import { columnMeta } from '../content'

type Props = {
  state: GameState
  current: CurrentCell
  question: Question
  player: Player
  /** Показан ли правильный ответ (фаза reveal). */
  reveal: boolean
  /** Начислены ли уже очки. */
  scored: boolean
  onPick: (choiceId: string) => void
  onSubmitText: (text: string) => void
  onScore: (correct: boolean) => void
  /** Время вышло: ведущий показывает правильный ответ и кнопки начисления. */
  onTimeout: () => void
  timerKey: number
}

const TIMER_SECONDS = 15

export default function QuestionStage({
  state,
  current,
  question,
  player,
  reveal,
  scored,
  onPick,
  onSubmitText,
  onScore,
  onTimeout,
  timerKey,
}: Props) {
  const speaking = useSpeaking()
  const [text, setText] = useState(current.typed ?? '')
  const [secondsLeft, setSecondsLeft] = useState(TIMER_SECONDS)
  const [running, setRunning] = useState(true)
  const inputRef = useRef<HTMLInputElement>(null)
  const timedRef = useRef(false)
  const timeouts = useRef<number[]>([])
  // Замок от повторного спама: ответ и начисление срабатывают один раз.
  const answeredRef = useRef(false)
  const scoreLock = useRef(false)

  useEffect(() => {
    answeredRef.current = false
    scoreLock.current = false
  }, [timerKey])

  useEffect(() => {
    const list = timeouts.current
    return () => list.forEach((t) => window.clearTimeout(t))
  }, [])

  const isInput = question.kind === 'input'
  const options = question.kind === 'choice' ? question.options : []
  const col = columnMeta(question.column)

  // Смена ячейки: таймер встаёт на паузу до окончания озвучки вопроса.
  // Ведущий читает вопрос ровно одной репликой; для колонки «Да или Нет»
  // следом (строго по onended) звучит «У тебя пятнадцать секунд…».
  const startedFor = useRef('')

  useEffect(() => {
    setSecondsLeft(TIMER_SECONDS)
    timedRef.current = false
    timeouts.current.forEach((t) => window.clearTimeout(t))
    timeouts.current = []
    setRunning(false)

    // Защита от StrictMode/двойного монтирования: один и тот же вопрос
    // озвучивается ровно один раз.
    const runKey = `${question.id}#${timerKey}`
    if (startedFor.current === runKey) {
      // Повторный заход (StrictMode): реплика уже играет — не глушим её.
      keepVoiceAlive()
      return
    }
    startedFor.current = runKey

    let startTimer: number | undefined
    let guard: number | undefined
    let begun = false
    const begin = () => {
      if (begun) return
      begun = true
      if (guard) window.clearTimeout(guard)
      startTimer = window.setTimeout(() => setRunning(true), 150)
    }
    // Страховка: если озвучка недоступна или зависла, таймер всё равно запустится
    guard = window.setTimeout(begin, 12000)

    // Вопрос читается ПОСЛЕ приветствия колонки (afterCurrent), не перебивая его.
    // Для «Да или Нет» следом, строго по onended вопроса, звучит «У тебя
    // пятнадцать секунд…» — и только после неё стартует таймер.
    const started = playQuestionVoice(question.id, {
      afterCurrent: true,
      fallbackText: question.prompt,
      onEnd: () => {
        if (question.column === 'facts') {
          playVoice('timer15', { onEnd: begin })
        } else {
          begin()
        }
      },
    })
    if (!started) {
      if (question.column === 'facts') {
        playVoice('timer15', { onEnd: begin })
      } else {
        begin()
      }
    }
    return () => {
      if (startTimer) window.clearTimeout(startTimer)
      if (guard) window.clearTimeout(guard)
      // Ушли с экрана вопроса — глушим озвучку (в StrictMode ремаунт
      // отменит отложенную остановку и реплика продолжится).
      stopVoiceSoon()
    }
  }, [timerKey, question.id, question.column, question.prompt])

  useEffect(() => {
    if (reveal || !running) return
    const id = window.setInterval(() => {
      setSecondsLeft((s) => Math.max(0, s - 1))
    }, 1000)
    return () => window.clearInterval(id)
  }, [reveal, running, timerKey])

  // Звуковые тики и сигнал «время вышло» — вне обновления состояния.
  // Когда время истекает, ведущий показывает правильный ответ и кнопки
  // «Засчитать / Неверно», чтобы засчитать ответ, сказанный вслух.
  useEffect(() => {
    if (reveal || !running) return
    if (secondsLeft === 0) {
      setRunning(false)
      if (!timedRef.current) {
        timedRef.current = true
        sfx.timeout()
        playVoice('timeup')
        const t = window.setTimeout(() => onTimeout(), 900)
        timeouts.current.push(t)
      }
      return
    }
    if (secondsLeft <= 5) sfx.tickUrgent()
    else if (secondsLeft < TIMER_SECONDS) sfx.tick()
  }, [secondsLeft, reveal, running, onTimeout])

  useEffect(() => {
    if (isInput && inputRef.current) inputRef.current.focus()
  }, [isInput, timerKey])

  const correctLabel = useMemo(() => {
    if (question.kind === 'choice') {
      return question.options.find((o) => o.id === question.correct)?.label ?? ''
    }
    return question.answers[0] ?? ''
  }, [question])

  const timeUp = secondsLeft === 0 && !reveal
  const showHostPanel = true

  return (
    <div className="flex h-full min-h-0 gap-3 lg:gap-5">
      {/* Ведущий слева в окне вопроса */}
      <div className="relative hidden w-[30%] max-w-[340px] shrink-0 flex-col gap-3 md:flex">
        <div className="relative min-h-0 flex-1">
          <Host speaking={speaking} />
        </div>
        <div className="rounded-2xl border border-gold-300/20 bg-abyss/60 p-3 text-center">
          <p className="font-display text-[11px] uppercase tracking-widest text-gold-300">Ведущий</p>
          <p className="mt-1 text-xs leading-snug text-ice/70">
            {reveal ? 'Смотрите на правильный ответ!' : 'Внимание, вопрос!'}
          </p>
        </div>
      </div>

      {/* Вопрос */}
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-wider"
              style={{ borderColor: `${col.accent}55`, color: col.accent, background: `${col.accent}14` }}
            >
              <span>{col.icon}</span>
              {col.title}
            </span>
            <span className="rounded-full border border-gold-300/35 bg-gold-300/10 px-3 py-1 font-display text-xs font-bold text-gold-300">
              {current.kind === 'double'
                ? `${current.multiplier === 2 ? '×2' : '×1'} · ${current.value}`
                : `${current.value} очков`}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-ice/50">Отвечает:</span>
            <span className="flex items-center gap-1.5 rounded-full border border-white/10 bg-abyss/50 px-3 py-1 text-xs font-semibold text-ice">
              <span
                className={`h-4 w-4 rounded bg-gradient-to-br ${player.color ?? 'from-teal-400 to-emerald-600'} text-[9px] grid place-items-center font-bold text-abyss`}
              >
                {player.name.slice(0, 1).toUpperCase()}
              </span>
              {player.name}
            </span>
          </div>
        </div>

        <div className="glass relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl p-4 sm:p-6">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(242,201,76,0.12),transparent_60%)]" />

          {!reveal && (
            <div className="mb-3 flex items-center gap-3">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-abyss/70">
                <div
                  className={`h-full rounded-full transition-all duration-1000 ease-linear ${
                    secondsLeft <= 5 ? 'bg-gradient-to-r from-rose-500 to-rose-300' : 'bg-gradient-to-r from-gold-500 to-gold-300'
                  }`}
                  style={{ width: `${(secondsLeft / TIMER_SECONDS) * 100}%` }}
                />
              </div>
              <span
                className={`font-display text-lg font-bold tabular-nums ${
                  secondsLeft <= 5 ? 'text-rose-300' : 'text-gold-300'
                }`}
              >
                {secondsLeft}
              </span>
            </div>
          )}

          <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center gap-4 text-center">
            {question.kind === 'input' && question.emoji && (
              <div className="animate-pop-in text-5xl leading-none sm:text-6xl lg:text-7xl">{question.emoji}</div>
            )}
            <p className="max-w-3xl text-balance font-display text-lg leading-snug text-ice sm:text-xl lg:text-2xl">
              {question.prompt}
            </p>
          </div>

          {/* Ответы */}
          {!reveal && (
            <div className="relative mt-4">
              {isInput ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (!text.trim() || answeredRef.current) return
                    answeredRef.current = true
                    sfx.select()
                    onSubmitText(text.trim())
                  }}
                  className="flex flex-col gap-2 sm:flex-row"
                >
                  <input
                    ref={inputRef}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Введите ответ"
                    className="min-w-0 flex-1 rounded-2xl border border-white/15 bg-abyss/60 px-5 py-3.5 text-lg text-ice outline-none transition-colors placeholder:text-ice/35 focus:border-gold-300/60"
                  />
                  <button
                    type="submit"
                    disabled={!text.trim()}
                    className="rounded-2xl bg-gradient-to-r from-gold-300 to-gold-500 px-7 py-3.5 font-display font-bold text-abyss transition-transform hover:scale-[1.02] disabled:opacity-40"
                  >
                    Ответить
                  </button>
                </form>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {options.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => {
                        if (answeredRef.current) return
                        answeredRef.current = true
                        sfx.select()
                        onPick(o.id)
                      }}
                      className="group relative overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br from-teal-800/70 to-abyss/70 px-5 py-4 font-display text-lg font-bold text-ice transition-all hover:-translate-y-0.5 hover:border-gold-300/60 hover:shadow-[0_0_28px_rgba(242,201,76,0.28)]"
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              )}
              {timeUp && (
                <p className="mt-3 text-center text-sm font-semibold text-rose-300">
                  Время вышло! Сейчас ведущий покажет правильный ответ.
                </p>
              )}
            </div>
          )}

          {/* Показ правильного ответа */}
          {reveal && (
            <div className="relative mt-2 flex flex-col items-center gap-3">
              <div className="animate-pop-in rounded-2xl border border-emerald-400/40 bg-emerald-400/10 px-5 py-3 text-center">
                <p className="text-[11px] uppercase tracking-widest text-emerald-300/80">Правильный ответ</p>
                <p className="font-display text-xl font-bold text-emerald-200 sm:text-2xl">{correctLabel}</p>
              </div>
              {question.explain && (
                <p className="max-w-2xl text-balance text-center text-sm text-ice/70">{question.explain}</p>
              )}
              {isInput && current.typed && (
                <p className="text-sm text-ice/60">
                  Ответ игрока: <span className="font-semibold text-ice/90">{current.typed}</span>
                </p>
              )}
              {question.kind === 'choice' && current.picked && (
                <p className="text-sm text-ice/60">
                  Выбор игрока:{' '}
                  <span className="font-semibold text-ice/90">
                    {question.options.find((o) => o.id === current.picked)?.label}
                  </span>
                </p>
              )}

              {!scored && (
                <div className="mt-2 grid w-full gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (scoreLock.current) return
                      scoreLock.current = true
                      sfx.correct()
                      onScore(true)
                    }}
                    className="rounded-2xl border border-emerald-400/50 bg-gradient-to-r from-emerald-500/25 to-emerald-400/10 px-5 py-4 font-display text-lg font-bold text-emerald-200 transition-all hover:-translate-y-0.5 hover:shadow-[0_0_30px_rgba(52,211,153,0.35)]"
                  >
                    ✅ Засчитать (+
                    {current.kind === 'double' && current.multiplier === 2 ? current.value * 2 : current.value})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (scoreLock.current) return
                      scoreLock.current = true
                      sfx.wrong()
                      onScore(false)
                    }}
                    className="rounded-2xl border border-rose-400/50 bg-gradient-to-r from-rose-500/25 to-rose-400/10 px-5 py-4 font-display text-lg font-bold text-rose-200 transition-all hover:-translate-y-0.5 hover:shadow-[0_0_30px_rgba(251,113,133,0.3)]"
                  >
                    ❌ Неверно (
                    {current.kind === 'double' && current.multiplier === 2 ? `−${current.value}` : '0'})
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Мини-подсказка снизу */}
        <div className="flex items-center justify-between gap-2 text-[11px] text-ice/40">
          <span>
            {showHostPanel && !reveal ? 'Очки начисляются после показа правильного ответа' : 'Ход передаётся следующему игроку'}
          </span>
          <span>Раунд {Object.keys(state.used).length}</span>
        </div>
      </div>
    </div>
  )
}

/** Хук озвучки вопроса (отдельно, чтобы не мешать рендеру). */
export function useQuestionVoice(key: number, emojiMode: boolean) {
  useEffect(() => {
    // Одна цепочка: «Внимание, вопрос!» → (для эмодзи-колонки) «Эмодзи-шифры!»
    playVoiceChain(emojiMode ? ['question', 'col6'] : ['question'])
  }, [key, emojiMode])
}

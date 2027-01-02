import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ChaosOutcome, CurrentCell, GameState, Player, Question } from './types'
import { COLUMNS, VALUES, getCell } from './content'
import {
  MAX_PLAYERS,
  advanceTurn,
  allCellsUsed,
  answerMatches,
  applyDeltas,
  createInitialState,
  markCellUsed,
  removePlayerFromState,
  resolveChaos,
  uid,
} from './game/engine'
import { clearState, loadState, saveState } from './game/storage'
import SetupScreen from './components/SetupScreen'
import Board, { PlayerChip } from './components/Board'
import QuestionStage from './components/QuestionStage'
import DoubleChoice from './components/DoubleChoice'
import ChaosStage from './components/ChaosStage'
import MysteryStage from './components/MysteryStage'
import FinalScreen from './components/FinalScreen'
import { BackgroundOrnaments, Host, LightMotes, preloadHostFrames, useSpeaking } from './ui/Ornaments'
import { playVoice, playVoiceChain, playVoiceSequence, stopVoice } from './audio/voice'
import { isMuted, setMuted, sfx, unlockAudio } from './audio/sfx'
import { praiseFor, praiseIndexFor } from './game/praise'

const COLUMN_LABEL: Record<string, string> = Object.fromEntries(COLUMNS.map((c) => [c.id, c.title]))

export default function App() {
  const [state, setState] = useState<GameState | null>(() => {
    try {
      return loadState()
    } catch {
      return null
    }
  })
  const [muted, setMutedState] = useState(false)
  const [confirmKick, setConfirmKick] = useState<Player | null>(null)
  const [scored, setScored] = useState(false)
  const scoringRef = useRef(false)
  /** Таймер передачи хода после начисления очков (чтобы его можно было отменить). */
  const handoffRef = useRef<number | null>(null)
  const [timerKey, setTimerKey] = useState(0)
  const speaking = useSpeaking()
  const [toast, setToast] = useState<string | null>(null)
  const toastTimer = useRef<number | null>(null)

  // Сохранение в localStorage
  useEffect(() => {
    if (state) saveState(state)
  }, [state])

  /** Отмена запланированной передачи хода (новая игра / исключение игрока). */
  const clearHandoff = useCallback(() => {
    if (handoffRef.current !== null) {
      window.clearTimeout(handoffRef.current)
      handoffRef.current = null
    }
  }, [])

  useEffect(() => {
    setMutedState(isMuted())
    preloadHostFrames()
  }, [])

  // Снимаем отложенную передачу хода при размонтировании приложения.
  useEffect(() => clearHandoff, [clearHandoff])

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 2600)
  }, [])

  const active = state ? state.players[state.turn] : undefined
  const current = state?.current ?? null

  const cellDef = useMemo(() => (current ? getCell(current.id) : undefined), [current])
  const question = useMemo<Question | null>(() => {
    if (!cellDef) return null
    if (cellDef.kind === 'chaos' || cellDef.kind === 'mystery') return null
    if (cellDef.kind === 'double') {
      const def = cellDef.def as unknown as { inner?: Question } & Question
      return (def?.inner ?? (cellDef.def as unknown as Question)) ?? null
    }
    return (cellDef.def as Question) ?? null
  }, [cellDef])

  // ---------- Действия ----------
  const startGame = useCallback((players: Player[]) => {
    unlockAudio()
    const fresh = createInitialState(players)
    scoringRef.current = false
    setState(fresh)
    setScored(false)
    setTimerKey((k) => k + 1)
    // Одна цепочка: «Итак, начинаем!» → «Твой ход!» (вторая строго по onended).
    playVoiceChain(['start', 'turn'])
  }, [])

  const openCell = useCallback(
    (cellId: string) => {
      if (!state) return
      const cell = getCell(cellId)
      if (!cell || state.used[cellId]) return
      unlockAudio()
      sfx.select()
      const player = state.players[state.turn]

      // Приветствие колонки (для «НЕ ОТКРЫВАТЬ!» — своя реплика).
      // Вопрос озвучивается отдельно внутри QuestionStage, строго после этого.
      if (cell.column !== 'mystery') {
        const col = COLUMNS.find((c) => c.id === cell.column)
        if (col) playVoice(col.voiceKey as Parameters<typeof playVoice>[0])
      }

      let next: GameState = markCellUsed(state, cellId, player.id)
      const base: CurrentCell = {
        id: cellId,
        column: cell.column as CurrentCell['column'],
        value: cell.value,
        kind: cell.kind,
        question: question ?? undefined,
        chaos: cell.kind === 'chaos' ? (cell.def as { chaos?: CurrentCell['chaos'] })?.chaos : undefined,
        answered: false,
        startedAt: Date.now(),
      }

      if (cell.kind === 'mystery') {
        // Мгновенный бонус: +200 или −400 (игрок не знает заранее)
        const bonus: 200 | -400 = state.mysteryPlus === cellId ? 200 : -400
        const outcome: ChaosOutcome = {
          text: bonus > 0 ? 'Невероятная удача!' : 'Ох, не повезло…',
          delta: bonus,
          detail: bonus > 0 ? 'Внутри был плюс 200 очков!' : 'Внутри был минус 400 очков.',
        }
        next = applyDeltas(next, [{ id: player.id, delta: bonus }])
        next = {
          ...next,
          phase: 'event',
          current: { ...base, answered: true, outcome, startedAt: Date.now() },
          log: [
            ...next.log,
            {
              id: uid('log'),
              round: Object.keys(next.used).length,
              playerId: player.id,
              playerName: player.name,
              cell: 'НЕ ОТКРЫВАТЬ!',
              columnLabel: 'Бонусная ячейка',
              delta: bonus,
              detail: outcome.detail ?? '',
            },
          ],
        }
        setState(next)
        sfx[bonus > 0 ? 'plus' : 'minus']()
        // «Ячейка „Не открывать“!» → итог бонуса: строго по onended.
        playVoiceChain(['noopen', bonus > 0 ? 'bonus_plus' : 'bonus_minus'])
        return
      }

      if (cell.kind === 'double') {
        // Сначала выбор ×1 / ×2, вопрос откроется после
        next = {
          ...next,
          phase: 'question',
          current: { ...base, kind: 'double', question: undefined, answered: false },
        }
        setState(next)
        setScored(false)
        setTimerKey((k) => k + 1)
        return
      }

      if (cell.kind === 'chaos') {
        next = { ...next, phase: 'event', current: { ...base, kind: 'chaos', answered: false } }
        setState(next)
        return
      }

      next = { ...next, phase: 'question', current: { ...base, question: question ?? undefined } }
      setState(next)
      setScored(false)
      setTimerKey((k) => k + 1)
      // Озвучку вопроса запускает QuestionStage (ровно одна реплика в моменте).
    },
    [state, question],
  )

  /** Выбор множителя в колонке «Удвоить или оставить». */
  const chooseMultiplier = useCallback(
    (mult: 1 | 2) => {
      if (!state || !state.current) return
      const cell = getCell(state.current.id)
      if (!cell) return
      let q: Question | null = null
      if (cell.kind === 'double') {
        const def = cell.def as unknown as { inner?: Question } & Question
        q = (def?.inner ?? (cell.def as unknown as Question)) ?? null
      }
      playVoice(mult === 2 ? 'double_x2' : 'double_x1')
      setState({
        ...state,
        current: { ...state.current, multiplier: mult, question: q ?? undefined, answered: false },
      })
      setTimerKey((k) => k + 1)
    },
    [state],
  )

  /** Игрок выбрал вариант ответа. */
  const pickAnswer = useCallback(
    (choiceId: string) => {
      if (!state || !state.current) return
      playVoice('reveal')
      setState({
        ...state,
        phase: 'reveal',
        current: { ...state.current, picked: choiceId, answered: true },
      })
    },
    [state],
  )

  /** Время вышло — показываем правильный ответ, чтобы ведущий засчитал устный ответ. */
  const timeoutReveal = useCallback(() => {
    if (!state || !state.current) return
    if (state.phase === 'reveal') return
    playVoice('reveal')
    setState({
      ...state,
      phase: 'reveal',
      current: { ...state.current, answered: true },
    })
  }, [state])

  /** Игрок ввёл текстовый ответ. */
  const submitText = useCallback(
    (text: string) => {
      if (!state || !state.current || !question) return
      const correct = question.kind === 'input' && answerMatches(text, question.answers)
      playVoice('reveal')
      setState({
        ...state,
        phase: 'reveal',
        current: { ...state.current, typed: text, answered: true, correct },
      })
    },
    [state, question],
  )

  /** Начисление очков после показа правильного ответа. */
  const applyScore = useCallback(
    (correct: boolean) => {
      if (!state || !state.current) return
      if (scoringRef.current) return
      scoringRef.current = true

      const cur = state.current
      const mult = cur.kind === 'double' && cur.multiplier === 2 ? 2 : 1
      let delta = 0
      if (cur.kind === 'double') {
        delta = correct ? cur.value * mult : mult === 2 ? -cur.value : 0
      } else {
        delta = correct ? cur.value : 0
      }

      if (correct) sfx.correct()
      else sfx.wrong()
      setScored(true)

      // Личная похвала игроку: у каждого своя фраза с обращением по имени.
      // Цепочка идёт строго по onended предыдущей реплики, поэтому ничего
      // не накладывается: «Отлично, верный ответ!» → «Молодчина, Аня!» →
      // «Очки начислены!».
      const praised = state.players[state.turn]
      if (correct && praised) {
        // «Отлично, верный ответ!» → «Молодчина, Аня!» → «Очки начислены!»
        playVoiceSequence([
          { kind: 'key', key: 'correct' },
          {
            kind: 'praise',
            text: praiseFor(praised.name, state.turn),
            playerId: praised.id,
            index: praiseIndexFor(state.turn),
          },
          { kind: 'key', key: delta > 0 ? 'plus' : 'zero' },
        ])
      } else {
        // Одна цепочка, каждая реплика стартует по onended предыдущей.
        playVoiceChain(['wrong', delta > 0 ? 'plus' : 'zero'])
      }

      // Очки меняются сразу после нажатия кнопки
      setState((prev) => {
        if (!prev || !prev.current) return prev
        const p = prev.players[prev.turn]
        const scoredState = applyDeltas(prev, delta ? [{ id: p.id, delta }] : [])
        const colLabel =
          (cur.column as string) === 'mystery'
            ? 'Бонусная ячейка'
            : (COLUMN_LABEL[cur.column as string] ?? '')
        return {
          ...scoredState,
          current: { ...cur, correct },
          log: [
            ...scoredState.log,
            {
              id: uid('log'),
              round: Object.keys(scoredState.used).length,
              playerId: p.id,
              playerName: p.name,
              cell: (cur.column as string) === 'mystery' ? 'НЕ ОТКРЫВАТЬ!' : `${cur.value}`,
              columnLabel: colLabel,
              delta,
              detail: correct ? 'верный ответ' : 'неверный ответ',
            },
          ],
        }
      })

      // ...а ход передаётся следующему игроку после короткой паузы
      clearHandoff()
      handoffRef.current = window.setTimeout(() => {
        handoffRef.current = null
        setState((prev) => {
          if (!prev) return prev
          const advanced = advanceTurn(prev)
          if (allCellsUsed(advanced)) {
            return { ...advanced, phase: 'final' }
          }
          return advanced
        })
        scoringRef.current = false
        setScored(false)
        // «Ход переходит…» → «Твой ход!» — строго последовательно и
        // только после того, как ведущий договорит реакцию.
        playVoiceChain(['next', 'turn'], { afterCurrent: true })
      }, 1900)
    },
    [state, clearHandoff],
  )

  /** Разрешение события «Колеса хаоса». */
  const resolveEvent = useCallback(
    (opts: {
      coinPick?: 'heads' | 'tails'
      boxIndex?: number
      targetId?: string
      allinChoice?: 'safe' | 'risk'
      voteChoice?: 'minus' | 'plus' | 'zero'
    }) => {
      if (!state || !state.current) return
      const cur = state.current
      const player = state.players[state.turn]
      let chaos = cur.chaos
      const cell = getCell(cur.id)
      if (!chaos && cell && cell.kind === 'chaos') {
        chaos = (cell.def as { chaos?: CurrentCell['chaos'] })?.chaos
      }
      if (!chaos) return

      // «Ва-банк судьбы» — исход по выбору игрока
      if (chaos === 'allin') {
        const choice = opts.allinChoice ?? 'safe'
        const win = Math.random() < 0.5
        const delta = choice === 'safe' ? 300 : win ? 800 : -300
        const outcome: ChaosOutcome = {
          text: choice === 'safe' ? 'Гарантированные очки' : win ? 'Риск удался!' : 'Не повезло…',
          delta,
          detail:
            choice === 'safe'
              ? 'Ты забираешь гарантированные 300 очков!'
              : win
                ? 'Риск по-крупному: плюс 800 очков!'
                : 'Риск по-крупному: минус 300 очков.',
          boxIndex: choice === 'safe' ? 2 : win ? 0 : 1,
        }
        let next = applyDeltas(state, [{ id: player.id, delta }])
        next = {
          ...next,
          current: { ...cur, outcome, answered: true },
          log: [
            ...next.log,
            {
              id: uid('log'),
              round: Object.keys(next.used).length,
              playerId: player.id,
              playerName: player.name,
              cell: `${cur.value}`,
              columnLabel: 'Колесо хаоса',
              delta,
              detail: outcome.detail ?? '',
            },
          ],
        }
        if (delta > 0) {
          sfx.win()
          sfx.plus()
        } else {
          sfx.minus()
        }
        setState(next)
        return
      }

      const res = resolveChaos(state, chaos, player.id, {
        coinPick: opts.coinPick,
        boxIndex: opts.boxIndex,
        targetId: opts.targetId,
        voteChoice: opts.voteChoice,
      })
      let next = applyDeltas(state, res.deltas)
      if (res.reverse) {
        next = { ...next, direction: (next.direction === 1 ? -1 : 1) as 1 | -1 }
      }
      next = {
        ...next,
        current: { ...cur, outcome: res.outcome, answered: true },
        log: [
          ...next.log,
          {
            id: uid('log'),
            round: Object.keys(next.used).length,
            playerId: player.id,
            playerName: player.name,
            cell: `${cur.value}`,
            columnLabel: 'Колесо хаоса',
            delta: res.outcome.delta,
            detail: res.outcome.detail ?? '',
          },
        ],
      }
      if (res.outcome.zeroAll) sfx.whoosh()
      else if (res.outcome.delta > 0) sfx.plus()
      else if (res.outcome.delta < 0) sfx.minus()
      setState(next)
    },
    [state],
  )

  /** Завершение события и передача хода. */
  const continueAfterEvent = useCallback(() => {
    if (!state) return
    const advanced = advanceTurn(state)
    if (allCellsUsed(advanced)) {
      setState({ ...advanced, phase: 'final' })
      return
    }
    setState(advanced)
    playVoiceChain(['next', 'turn'], { afterCurrent: true })
  }, [state])

  /** Исключение игрока во время партии. */
  const kickPlayer = useCallback(
    (playerId: string) => {
      if (!state) return
      const next = removePlayerFromState(state, playerId)
      if (next === state) {
        showToast('В игре должно остаться минимум 2 игрока')
        return
      }
      sfx.click()
      playVoice('kick')
      // Если выбыл активный игрок или он был в вопросе — возвращаемся к полю
      const wasActive = state.players[state.turn]?.id === playerId
      // Отменяем запланированную передачу хода: иначе она перетрёт новый расклад.
      clearHandoff()
      setScored(false)
      scoringRef.current = false
      setState(
        wasActive || state.current
          ? { ...next, current: null, phase: 'board' }
          : next,
      )
      setConfirmKick(null)
    },
    [state, showToast, clearHandoff],
  )

  const newGame = useCallback(() => {
    stopVoice()
    clearHandoff()
    scoringRef.current = false
    clearState()
    setState(null)
    setScored(false)
    setConfirmKick(null)
  }, [clearHandoff])

  const toggleMute = useCallback(() => {
    const v = !muted
    setMuted(v)
    setMutedState(v)
  }, [muted])

  // ---------- Рендер ----------
  if (!state) {
    return <SetupScreen onStart={startGame} />
  }

  if (state.phase === 'final') {
    return (
      <>
        <BackgroundOrnaments />
        <FinalScreen state={state} onRestart={newGame} onNewGame={newGame} />
      </>
    )
  }

  const players = state.players
  const isQuestion = state.phase === 'question' || state.phase === 'reveal'
  const isEvent = state.phase === 'event'
  const cellKind = state.current?.kind

  return (
    <div className="relative min-h-screen w-full overflow-hidden">
      <BackgroundOrnaments />
      <LightMotes count={12} />

      {/* На 16:9 поле 10×10 должно помещаться целиком: в фазе поля ограничиваем
          высоту экраном и даём сетке сжиматься (min-h-0), без горизонтального скролла.
          Вопросы и события не ограничиваем — они могут быть выше экрана. */}
      <div
        className={`mx-auto flex w-full max-w-[1600px] flex-col gap-3 px-3 py-3 lg:px-6 lg:py-4 ${
          state.phase === 'board' ? 'min-h-screen lg:h-screen lg:min-h-0 lg:overflow-hidden' : 'min-h-screen'
        }`}
      >
        {/* Верхняя панель */}
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h1 className="font-display text-lg leading-none sm:text-xl">
              <span className="text-gold-gradient">СЕМЕЙНЫЙ</span> <span className="text-ice/90">КВИЗ</span>
            </h1>
            <span className="hidden rounded-full border border-white/10 bg-abyss/50 px-3 py-1 text-[11px] text-ice/60 sm:inline">
              Раунд {Object.keys(state.used).length} из {VALUES.length * COLUMNS.length + 2}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleMute}
              className="rounded-xl border border-white/10 bg-abyss/50 px-3 py-1.5 text-xs text-ice/70 transition-colors hover:border-gold-300/40 hover:text-gold-300"
              title={muted ? 'Включить звук' : 'Выключить звук'}
            >
              {muted ? '🔇' : '🔊'} {muted ? 'Звук выкл' : 'Звук вкл'}
            </button>
            <button
              type="button"
              onClick={newGame}
              className="rounded-xl border border-white/10 bg-abyss/50 px-3 py-1.5 text-xs text-ice/70 transition-colors hover:border-rose-400/50 hover:text-rose-300"
            >
              Новая игра
            </button>
          </div>
        </header>

        {/* Основная сцена 16:9 */}
        <main className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[300px_minmax(0,1fr)]">
          {/* Игроки */}
          <aside className="glass order-2 flex flex-col gap-2 overflow-hidden rounded-2xl p-3 lg:order-1">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm text-gold-300">Игроки</h2>
              <span className="text-[11px] text-ice/40">
                {players.length} из {MAX_PLAYERS}
              </span>
            </div>
            {/* Компактная сетка: до 13 карточек в два ряда, активный игрок подсвечен. */}
            <div
              className={`scrollbar-thin grid max-h-[46vh] gap-1.5 overflow-y-auto pr-1 lg:max-h-none lg:flex-1 ${
                players.length > MAX_PLAYERS / 2 ? 'grid-cols-2 content-start' : 'grid-cols-1 content-start'
              }`}
            >
              {players.map((p, i) => (
                <PlayerChip
                  key={p.id}
                  player={p}
                  active={i === state.turn && !p.eliminated}
                  onKick={() => setConfirmKick(p)}
                />
              ))}
            </div>
            <div className="rounded-xl border border-gold-300/20 bg-abyss/50 p-2.5 text-center">
              <p className="text-[10px] uppercase tracking-widest text-ice/40">Ходит</p>
              <p className="font-display text-base font-bold text-gold-300">{active?.name ?? '—'}</p>
              {active && (
                <p className="text-[11px] text-ice/50">
                  Очки: <span className="font-semibold text-ice/80">{active.score}</span>
                </p>
              )}
            </div>
          </aside>

          {/* Центр */}
          <section className="order-1 flex min-h-0 flex-col lg:order-2">
            {state.phase === 'board' && <Board state={state} onOpen={openCell} />}

            {isQuestion && current && question && active && !(cellKind === 'double' && !current.multiplier) && (
              <QuestionStage
                state={state}
                current={current}
                question={question}
                player={active}
                reveal={state.phase === 'reveal'}
                scored={scored}
                onPick={pickAnswer}
                onSubmitText={submitText}
                onScore={applyScore}
                onTimeout={timeoutReveal}
                timerKey={timerKey}
              />
            )}

            {isQuestion && current && cellKind === 'double' && !current.question && !current.multiplier && active && (
              <DoubleChoice current={current} player={active} onChoose={chooseMultiplier} />
            )}

            {isEvent && current && active && current.kind === 'mystery' && current.outcome && (
              <MysteryStage
                current={current}
                player={active}
                outcome={current.outcome}
                onContinue={continueAfterEvent}
              />
            )}

            {isEvent && current && active && current.kind !== 'mystery' && (
              <ChaosStage
                state={state}
                current={current}
                chaos={(current.chaos ?? (cellDef?.def as { chaos?: CurrentCell['chaos'] })?.chaos ?? 'coin') as never}
                player={active}
                onResolve={resolveEvent}
                outcome={current.outcome ?? null}
                onContinue={continueAfterEvent}
              />
            )}

            {!isQuestion && !isEvent && state.phase !== 'board' && (
              <div className="glass flex flex-1 items-center justify-center rounded-3xl p-6 text-center">
                <div className="flex flex-col items-center gap-3">
                  <div className="h-40 w-40">
                    <Host speaking={speaking} />
                  </div>
                  <p className="font-display text-lg text-gold-300">Готовим следующий раунд…</p>
                </div>
              </div>
            )}
          </section>
        </main>
      </div>

      {/* Подтверждение исключения */}
      {confirmKick && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-abyss/80 p-4 backdrop-blur-sm">
          <div className="glass animate-pop-in w-full max-w-md rounded-3xl p-6 text-center">
            <h3 className="font-display text-lg text-gold-300">Исключить игрока?</h3>
            <p className="mt-2 text-sm text-ice/75">
              {confirmKick.name} выйдет из игры. Ход перейдёт следующему, а активные механики пересчитаются.
            </p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => kickPlayer(confirmKick.id)}
                className="rounded-2xl border border-rose-400/50 bg-rose-500/15 px-4 py-3 font-display font-bold text-rose-200 transition-colors hover:bg-rose-500/25"
              >
                ✕ Исключить
              </button>
              <button
                type="button"
                onClick={() => setConfirmKick(null)}
                className="rounded-2xl border border-white/15 px-4 py-3 font-display font-bold text-ice/80 transition-colors hover:border-gold-300/40"
              >
                Отмена
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Тост */}
      {toast && (
        <div className="animate-pop-in fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-2xl border border-gold-300/40 bg-abyss/90 px-5 py-3 text-sm font-semibold text-gold-200 shadow-[0_0_30px_rgba(242,201,76,0.25)]">
          {toast}
        </div>
      )}
    </div>
  )
}

import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChaosId, ChaosOutcome, CurrentCell, GameState, Player } from '../types'
import { leaderOf, poorestOther } from '../game/engine'
import { sfx } from '../audio/sfx'
import { keepVoiceAlive, playVoice, stopVoiceSoon } from '../audio/voice'
import { Host, useSpeaking } from '../ui/Ornaments'

type Props = {
  state: GameState
  current: CurrentCell
  chaos: ChaosId
  player: Player
  onResolve: (opts: {
    coinPick?: 'heads' | 'tails'
    boxIndex?: number
    targetId?: string
    allinChoice?: 'safe' | 'risk'
    voteChoice?: 'minus' | 'plus' | 'zero'
  }) => void
  outcome: ChaosOutcome | null
  onContinue: () => void
}

const TITLES: Record<ChaosId, string> = {
  coin: 'Счастливая монетка',
  tax: 'Налог на роскошь',
  reverse: 'Разворот хода',
  hand: 'Рука из кустов',
  boxes: 'Две шкатулки',
  heist: 'Ограбление века',
  roulette: 'Рулетка судьбы',
  allin: 'Ва-банк судьбы',
  pot: 'Банк для всех',
  vote: 'Компания решает',
}

const ICONS: Record<ChaosId, string> = {
  coin: '🪙',
  tax: '💰',
  reverse: '🔄',
  hand: '🕶️',
  boxes: '🎁',
  heist: '🦹',
  roulette: '🎯',
  allin: '🎲',
  pot: '🏦',
  vote: '🗳️',
}

export default function ChaosStage({ state, current, chaos, player, onResolve, outcome, onContinue }: Props) {
  const speaking = useSpeaking()
  const [phase, setPhase] = useState<'intro' | 'choice' | 'anim' | 'result'>('intro')
  const [coinSide, setCoinSide] = useState<'heads' | 'tails' | null>(null)
  const [boxPick, setBoxPick] = useState<number | null>(null)
  const [targetId, setTargetId] = useState<string | null>(null)
  const [, setAllinPick] = useState<'safe' | 'risk' | null>(null)
  const [spinDeg, setSpinDeg] = useState(0)
  const [votePick, setVotePick] = useState<'minus' | 'plus' | 'zero' | null>(null)
  const timers = useRef<number[]>([])

  useEffect(() => {
    const list = timers.current
    return () => {
      list.forEach((t) => window.clearTimeout(t))
      // Ушли с экрана события — глушим ведущего (в StrictMode ремаунт
      // отменит отложенную остановку).
      stopVoiceSoon()
    }
  }, [])

  const introFor = useRef('')

  useEffect(() => {
    // Приветственная реплика события — ровно один раз на событие.
    const voiceMap: Record<ChaosId, Parameters<typeof playVoice>[0]> = {
      coin: 'coin',
      tax: 'tax',
      reverse: 'reverse',
      hand: 'hand',
      boxes: 'boxes',
      heist: 'heist',
      roulette: 'roulette',
      allin: 'allin',
      pot: 'pot',
      vote: 'vote',
    }
    if (introFor.current !== chaos) {
      introFor.current = chaos
      // Событие объявляется после приветствия колонки, не перебивая его.
      playVoice(voiceMap[chaos], { afterCurrent: true })
    } else {
      // Повторный заход (StrictMode) — не глушим уже звучащую реплику.
      keepVoiceAlive()
    }
    const t = window.setTimeout(
      () => setPhase(['coin', 'boxes', 'roulette', 'allin', 'hand', 'tax', 'reverse', 'heist', 'pot', 'vote'].includes(chaos) ? 'choice' : 'anim'),
      200,
    )
    timers.current.push(t)
    return () => window.clearTimeout(t)
  }, [chaos])

  const others = useMemo(() => state.players.filter((p) => p.id !== player.id && !p.eliminated), [state.players, player.id])

  // ---- Автоматические события (tax / reverse / heist) ----
  useEffect(() => {
    if (outcome) {
      setPhase('result')
    }
  }, [outcome])

  useEffect(() => {
    if (phase !== 'anim') return
    if (chaos === 'heist') {
      sfx.drumroll()
      const t = window.setTimeout(() => onResolve({}), 900)
      timers.current.push(t)
      return () => window.clearTimeout(t)
    }
    if (chaos === 'tax' || chaos === 'reverse') {
      const t = window.setTimeout(() => onResolve({}), 500)
      timers.current.push(t)
      return () => window.clearTimeout(t)
    }
  }, [phase, chaos, onResolve])

  /** Запуск вращения рулетки (по кнопке). */
  function spinRoulette() {
    sfx.spin()
    setSpinDeg(2880 + Math.floor(Math.random() * 360))
    setPhase('anim')
    const t = window.setTimeout(() => onResolve({}), 3500)
    timers.current.push(t)
  }

  const outcomeSaid = useRef('')

  // Озвучка результата — один раз на событие.
  useEffect(() => {
    if (!outcome) return
    if (outcomeSaid.current === chaos) return
    outcomeSaid.current = chaos
    const map: Partial<Record<ChaosId, Parameters<typeof playVoice>[0]>> = {}
    if (chaos === 'coin') map.coin = outcome.delta > 0 ? 'coin_win' : 'coin_lose'
    if (chaos === 'tax') map.tax = outcome.delta > 0 ? 'tax_gain' : 'tax_pay'
    // Вступление уже сказало «Разворот хода! Очередь меняет направление!»,
    // поэтому в результате — только про плату: без повтора и без наложения.
    if (chaos === 'reverse') map.reverse = 'reverse_pay'
    if (chaos === 'hand') map.hand = outcome.delta >= 200 ? 'rob_ok' : 'rob_all'
    if (chaos === 'boxes') map.boxes = 'box_open'
    if (chaos === 'heist') map.heist = 'heist'
    if (chaos === 'roulette')
      map.roulette =
        outcome.boxIndex === 0 ? 'rl_plus' : outcome.boxIndex === 1 ? 'rl_zero' : outcome.boxIndex === 3 ? 'rl_all_zero' : 'rl_swap'
    if (chaos === 'allin')
      map.allin = outcome.boxIndex === 0 ? 'allin_win' : outcome.boxIndex === 1 ? 'allin_lose' : 'allin_safe'
    // Для «Банка» вступление уже всё объяснило, поэтому в конце — короткая
    // реплика про начисление (без повтора длинной фразы).
    if (chaos === 'pot') map.pot = outcome.delta > 0 ? 'plus' : 'zero'
    // «Компания решает»: вступление объявляет голосование, а результат
    // называет выбранный компанией исход.
    if (chaos === 'vote')
      map.vote = outcome.boxIndex === 0 ? 'vote_minus' : outcome.boxIndex === 1 ? 'vote_plus' : 'vote_zero'
    const key = map[chaos]
    // Результат объявляется строго после того, как ведущий договорит
    // вступление («Монетка в воздухе!», «Открываем шкатулку!» и т. д.).
    if (key) playVoice(key, { afterCurrent: true })
  }, [outcome, chaos])

  function startCoin(pick: 'heads' | 'tails') {
    setCoinSide(pick)
    setPhase('anim')
    sfx.coin()
    playVoice('coin_toss')
    const t = window.setTimeout(() => onResolve({ coinPick: pick }), 1900)
    timers.current.push(t)
  }

  function pickBox(i: number) {
    setBoxPick(i)
    setPhase('anim')
    sfx.drumroll()
    const t = window.setTimeout(() => onResolve({ boxIndex: i }), 1100)
    timers.current.push(t)
  }

  function pickTarget(id: string) {
    setTargetId(id)
    setPhase('anim')
    sfx.whoosh()
    const t = window.setTimeout(() => onResolve({ targetId: id }), 900)
    timers.current.push(t)
  }

  function pickAllin(choice: 'safe' | 'risk') {
    setAllinPick(choice)
    setPhase('anim')
    sfx.drumroll()
    const t = window.setTimeout(() => onResolve({ allinChoice: choice }), 1400)
    timers.current.push(t)
  }

  /** «Компания решает»: голосование всей компании за один из трёх исходов. */
  function pickVote(choice: 'minus' | 'plus' | 'zero') {
    setVotePick(choice)
    setPhase('anim')
    sfx.click()
    const t = window.setTimeout(() => onResolve({ voteChoice: choice }), 900)
    timers.current.push(t)
  }

  const coinResult = outcome ? (outcome.boxIndex === 0 ? 'heads' : 'tails') : null
  const leader = leaderOf(state)
  const poor = poorestOther(state, player.id)

  return (
    <div className="flex h-full min-h-0 gap-3 lg:gap-5">
      <div className="relative hidden w-[30%] max-w-[340px] shrink-0 flex-col gap-3 md:flex">
        <div className="relative min-h-0 flex-1">
          <Host speaking={speaking} />
        </div>
        <div className="rounded-2xl border border-gold-300/20 bg-abyss/60 p-3 text-center">
          <p className="font-display text-[11px] uppercase tracking-widest text-gold-300">Колесо хаоса</p>
          <p className="mt-1 text-xs leading-snug text-ice/70">{TITLES[chaos]}</p>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/40 bg-rose-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-rose-200">
            🎡 Колесо хаоса · {current.value}
          </span>
          <span className="flex items-center gap-1.5 rounded-full border border-white/10 bg-abyss/50 px-3 py-1 text-xs font-semibold text-ice">
            <span
              className={`grid h-4 w-4 place-items-center rounded bg-gradient-to-br ${player.color ?? 'from-teal-400 to-emerald-600'} text-[9px] font-bold text-abyss`}
            >
              {player.name.slice(0, 1).toUpperCase()}
            </span>
            {player.name}
          </span>
        </div>

        <div className="glass relative flex min-h-0 flex-1 flex-col items-center justify-center gap-5 overflow-hidden rounded-3xl p-5 text-center sm:p-7">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(251,113,133,0.14),transparent_60%)]" />

          <div className="relative flex flex-col items-center gap-2">
            <span className="animate-float-slow text-5xl leading-none sm:text-6xl">{ICONS[chaos]}</span>
            <h2 className="font-display text-2xl text-gold-300 sm:text-3xl">{TITLES[chaos]}</h2>
          </div>

          {/* СЧАСТЛИВАЯ МОНЕТКА */}
          {chaos === 'coin' && (
            <div className="relative flex flex-col items-center gap-4">
              <div className="relative grid h-32 w-32 place-items-center sm:h-40 sm:w-40" style={{ perspective: '900px' }}>
                <div
                  className={`grid h-full w-full place-items-center rounded-full border-4 border-gold-300/70 bg-gradient-to-br from-gold-300 to-gold-600 font-display text-2xl font-black text-abyss shadow-[0_0_40px_rgba(242,201,76,0.45)] ${
                    phase === 'anim' ? 'animate-coin-flip' : ''
                  }`}
                >
                  {coinResult === 'heads' || (!coinResult && !coinSide) ? 'ОРЁЛ' : coinResult === 'tails' ? 'РЕШКА' : coinSide === 'heads' ? 'ОРЁЛ' : 'РЕШКА'}
                </div>
              </div>
              {phase === 'choice' && !outcome && (
                <div className="grid w-full gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => startCoin('heads')}
                    className="rounded-2xl border border-gold-300/50 bg-gold-300/10 px-6 py-4 font-display text-lg font-bold text-gold-200 transition-all hover:-translate-y-0.5 hover:shadow-[0_0_28px_rgba(242,201,76,0.3)]"
                  >
                    Орёл
                  </button>
                  <button
                    type="button"
                    onClick={() => startCoin('tails')}
                    className="rounded-2xl border border-sky-300/50 bg-sky-400/10 px-6 py-4 font-display text-lg font-bold text-sky-200 transition-all hover:-translate-y-0.5 hover:shadow-[0_0_28px_rgba(56,189,248,0.3)]"
                  >
                    Решка
                  </button>
                </div>
              )}
              {coinSide && phase !== 'choice' && !outcome && (
                <p className="text-sm text-ice/70">Монетка в воздухе…</p>
              )}
            </div>
          )}

          {/* ДВЕ ШКАТУЛКИ */}
          {chaos === 'boxes' && (
            <div className="relative flex flex-col items-center gap-4">
              <div className="grid w-full max-w-xl grid-cols-2 gap-4">
                {[0, 1].map((i) => {
                  const opened = phase === 'anim' || phase === 'result'
                  const picked = boxPick === i
                  // Открытая шкатулка выигрышная тогда и только тогда, когда итог положительный.
                  const isWin = !!outcome && outcome.delta > 0
                  return (
                    <button
                      key={i}
                      type="button"
                      disabled={phase !== 'choice' || !!outcome}
                      onClick={() => pickBox(i)}
                      className={`relative flex aspect-square flex-col items-center justify-center gap-2 overflow-hidden rounded-3xl border-2 transition-all ${
                        phase === 'choice'
                          ? 'border-gold-300/50 bg-gradient-to-br from-teal-800/70 to-abyss/70 hover:-translate-y-1 hover:border-gold-300 hover:shadow-[0_0_34px_rgba(242,201,76,0.35)]'
                          : picked
                            ? 'border-gold-300/80 bg-gold-300/10'
                            : 'border-white/10 bg-abyss/50 opacity-50'
                      }`}
                    >
                      <span className={`text-5xl ${phase === 'choice' ? 'animate-float-slow' : ''}`}>
                        {opened && picked ? (isWin ? '💎' : '💣') : '🗝️'}
                      </span>
                      <span className="font-display text-sm text-ice/80">
                        {phase !== 'choice' && picked ? (isWin ? '+500' : '−250') : `Шкатулка ${i + 1}`}
                      </span>
                    </button>
                  )
                })}
              </div>
              {phase === 'choice' && !outcome && (
                <p className="max-w-md text-sm text-ice/70">
                  В одной шкатулке <span className="font-bold text-emerald-300">+500</span> очков, в другой —{' '}
                  <span className="font-bold text-rose-300">−250</span>. Выбирай!
                </p>
              )}
            </div>
          )}

          {/* РУКА ИЗ КУСТОВ */}
          {chaos === 'hand' && (
            <div className="relative flex w-full max-w-2xl flex-col items-center gap-4">
              {phase === 'choice' && !outcome ? (
                <>
                  <p className="text-sm text-ice/75">Выбери соперника и забери у него 200 очков!</p>
                  <div className="scrollbar-thin grid max-h-[46vh] w-full gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                    {others.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => pickTarget(o.id)}
                        className="flex items-center justify-between gap-2 rounded-2xl border border-white/15 bg-gradient-to-r from-rose-500/15 to-abyss/60 px-4 py-3 text-left transition-all hover:-translate-y-0.5 hover:border-rose-300/70"
                      >
                        <span className="flex items-center gap-2 font-semibold text-ice">
                          <span
                            className={`grid h-7 w-7 place-items-center rounded-lg bg-gradient-to-br ${o.color ?? 'from-teal-400 to-emerald-600'} text-xs font-bold text-abyss`}
                          >
                            {o.name.slice(0, 1).toUpperCase()}
                          </span>
                          {o.name}
                        </span>
                        <span className="font-display text-sm text-gold-300">{o.score}</span>
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-sm text-ice/75">
                  {targetId ? `Забираем очки у игрока ${state.players.find((p) => p.id === targetId)?.name}…` : 'Выбираем жертву…'}
                </p>
              )}
            </div>
          )}

          {/* РУЛЕТКА СУДЬБЫ */}
          {chaos === 'roulette' && (
            <div className="relative flex flex-col items-center gap-4">
              <div className="relative h-44 w-44 sm:h-52 sm:w-52">
                <div
                  className={`absolute inset-0 rounded-full border-4 border-gold-300/60 shadow-[0_0_40px_rgba(242,201,76,0.35)] ${phase === 'anim' ? 'animate-roulette-spin' : ''}`}
                  style={{
                    transform: `rotate(${spinDeg}deg)`,
                    background:
                      'conic-gradient(from 0deg, rgba(52,211,153,0.75) 0deg 120deg, rgba(251,113,133,0.75) 120deg 240deg, rgba(242,201,76,0.75) 240deg 360deg)',
                  }}
                />
                <div className="absolute inset-[22%] grid place-items-center rounded-full border-2 border-white/20 bg-abyss/90 text-center font-display text-[10px] leading-tight text-ice/80">
                  Судьба
                </div>
              </div>
              <div className="grid w-full max-w-xl gap-1.5 text-xs text-ice/70 sm:grid-cols-4">
                <span className="rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-2 py-1">+700 очков</span>
                <span className="rounded-lg border border-rose-400/30 bg-rose-400/10 px-2 py-1">Обнуление игрока</span>
                <span className="rounded-lg border border-gold-300/30 bg-gold-300/10 px-2 py-1">Обмен с лидером</span>
                <span className="rounded-lg border border-amber-300/40 bg-amber-400/15 px-2 py-1 font-semibold text-amber-200">
                  Обнуление у всех
                </span>
              </div>
              {phase === 'choice' && !outcome && (
                <p className="max-w-md text-sm text-ice/70">
                  Четыре исхода: <span className="font-bold text-emerald-300">+700</span>, обнуление игрока, обмен с
                  лидером или <span className="font-bold text-amber-200">обнуление у всех</span> — тогда очки
                  сбрасываются у всей компании!
                </p>
              )}
              {phase === 'choice' && !outcome && (
                <button
                  type="button"
                  onClick={spinRoulette}
                  className="rounded-2xl border border-gold-300/60 bg-gradient-to-r from-gold-300/20 to-rose-500/15 px-8 py-3.5 font-display text-lg font-bold text-gold-200 transition-all hover:-translate-y-0.5 hover:shadow-[0_0_30px_rgba(242,201,76,0.4)]"
                >
                  Крутить рулетку
                </button>
              )}
              {phase === 'anim' && !outcome && <p className="text-sm text-ice/70">Рулетка крутится…</p>}
            </div>
          )}

          {/* ВА-БАНК СУДЬБЫ */}
          {chaos === 'allin' && (
            <div className="relative flex w-full max-w-xl flex-col items-center gap-4">
              {phase === 'choice' && !outcome ? (
                <>
                  <p className="text-sm text-ice/75">
                    Забери гарантированные <span className="font-bold text-emerald-300">+300</span> или рискни
                    по-крупному: <span className="font-bold text-gold-300">+800</span> или{' '}
                    <span className="font-bold text-rose-300">−300</span>.
                  </p>
                  <div className="grid w-full gap-3 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => pickAllin('safe')}
                      className="rounded-2xl border border-emerald-400/50 bg-emerald-400/10 px-5 py-4 font-display text-lg font-bold text-emerald-200 transition-all hover:-translate-y-0.5 hover:shadow-[0_0_28px_rgba(52,211,153,0.3)]"
                    >
                      Забрать +300
                    </button>
                    <button
                      type="button"
                      onClick={() => pickAllin('risk')}
                      className="rounded-2xl border border-gold-300/60 bg-gold-300/15 px-5 py-4 font-display text-lg font-bold text-gold-200 transition-all hover:-translate-y-0.5 hover:shadow-[0_0_30px_rgba(242,201,76,0.4)]"
                    >
                      Рискнуть по-крупному
                    </button>
                  </div>
                </>
              ) : (
                <p className="text-sm text-ice/75">Барабан судьбы крутится…</p>
              )}
            </div>
          )}

          {/* КОМПАНИЯ РЕШАЕТ (1000) — голосование всей компании */}
          {chaos === 'vote' && (
            <div className="relative flex w-full max-w-2xl flex-col items-center gap-4">
              {phase === 'choice' && !outcome ? (
                <>
                  <div className="flex flex-col items-center gap-1">
                    <p className="font-display text-lg font-bold text-gold-200 sm:text-xl">
                      Вы зарабатываете 1000 очков! Всё было очень просто!
                    </p>
                    <p className="animate-pop-in font-display text-base italic text-rose-200 sm:text-lg">
                      Или… почти…
                    </p>
                  </div>
                  <p className="max-w-lg text-sm text-ice/75">
                    Распоряжается призом вся компания! Голосуйте: один из трёх исходов для активного игрока.
                  </p>
                  <div className="grid w-full gap-2.5 sm:grid-cols-3">
                    <button
                      type="button"
                      onClick={() => pickVote('minus')}
                      className="rounded-2xl border border-rose-400/50 bg-rose-500/10 px-4 py-4 font-display text-base font-bold text-rose-200 transition-all hover:-translate-y-0.5 hover:shadow-[0_0_28px_rgba(251,113,133,0.3)]"
                    >
                      Игроку −300 очков
                    </button>
                    <button
                      type="button"
                      onClick={() => pickVote('plus')}
                      className="rounded-2xl border border-emerald-400/50 bg-emerald-400/10 px-4 py-4 font-display text-base font-bold text-emerald-200 transition-all hover:-translate-y-0.5 hover:shadow-[0_0_28px_rgba(52,211,153,0.3)]"
                    >
                      Игроку +1000 очков
                    </button>
                    <button
                      type="button"
                      onClick={() => pickVote('zero')}
                      className="rounded-2xl border border-gold-300/60 bg-gold-300/15 px-4 py-4 font-display text-base font-bold text-gold-200 transition-all hover:-translate-y-0.5 hover:shadow-[0_0_30px_rgba(242,201,76,0.4)]"
                    >
                      Обнуление у всех
                    </button>
                  </div>
                  <p className="text-xs text-ice/50">
                    Голосует вся компания: {state.players.filter((p) => !p.eliminated).length} игроков — один общий выбор.
                  </p>
                </>
              ) : (
                <p className="text-sm text-ice/75">
                  {votePick === 'minus' && 'Компания выбрала: минус 300 очков…'}
                  {votePick === 'plus' && 'Компания выбрала: плюс 1000 очков…'}
                  {votePick === 'zero' && 'Компания выбрала: обнуление у всех…'}
                  {!votePick && 'Компания совещается…'}
                </p>
              )}
            </div>
          )}

          {/* ТАКС / РЕВЕРС / ОГРАБЛЕНИЕ — запускаются кнопкой */}
          {['tax', 'reverse', 'heist', 'pot'].includes(chaos) && !outcome && phase === 'choice' && (
            <button
              type="button"
              onClick={() => {
                if (chaos === 'tax' || chaos === 'pot') sfx.plus()
                else if (chaos === 'reverse') sfx.whoosh()
                else sfx.drumroll()
                setPhase('anim')
                const t = window.setTimeout(() => onResolve({}), chaos === 'heist' || chaos === 'pot' ? 1100 : 700)
                timers.current.push(t)
              }}
              className="rounded-2xl border border-rose-300/60 bg-gradient-to-r from-rose-500/20 to-gold-300/15 px-8 py-3.5 font-display text-lg font-bold text-rose-100 transition-all hover:-translate-y-0.5 hover:shadow-[0_0_30px_rgba(251,113,133,0.35)]"
            >
              {chaos === 'tax' && 'Проверить баланс'}
              {chaos === 'reverse' && 'Развернуть ход'}
              {chaos === 'heist' && 'Начать ограбление'}
              {chaos === 'pot' && 'Открыть банк'}
            </button>
          )}
          {['tax', 'reverse', 'heist', 'pot'].includes(chaos) && !outcome && phase !== 'choice' && (
            <p className="text-sm text-ice/70">
              {chaos === 'tax' && 'Проверяем баланс…'}
              {chaos === 'reverse' && 'Разворачиваем очередь…'}
              {chaos === 'heist' && 'Соперники скидываются по 100 очков…'}
              {chaos === 'pot' && 'Делим банк…'}
            </p>
          )}

          {/* РЕЗУЛЬТАТ */}
          {outcome && (
            <div className="animate-pop-in flex flex-col items-center gap-3">
              <div
                className={`rounded-2xl border px-6 py-4 ${
                  outcome.delta > 0
                    ? 'border-emerald-400/50 bg-emerald-400/10'
                    : outcome.delta < 0
                      ? 'border-rose-400/50 bg-rose-400/10'
                      : 'border-white/20 bg-white/5'
                }`}
              >
                <p className="font-display text-xl font-bold text-ice sm:text-2xl">{outcome.text}</p>
                <p className="mt-1 text-sm text-ice/75">{outcome.detail}</p>
                <p
                  className={`mt-2 font-display text-3xl font-black ${
                    outcome.delta > 0 ? 'text-emerald-300' : outcome.delta < 0 ? 'text-rose-300' : 'text-gold-300'
                  }`}
                >
                  {outcome.zeroAll ? 'У всех 0' : `${outcome.delta > 0 ? '+' : ''}${outcome.delta}`}
                </p>
              </div>
              <button
                type="button"
                onClick={onContinue}
                className="rounded-2xl bg-gradient-to-r from-gold-300 to-gold-500 px-8 py-3.5 font-display text-lg font-bold text-abyss transition-transform hover:scale-[1.03]"
              >
                Продолжить игру
              </button>
            </div>
          )}

          {/* Подсказка о механике */}
          {!outcome && phase === 'choice' && chaos === 'reverse' && (
            <p className="max-w-md text-sm text-ice/70">
              Разворот хода! Очередь пойдёт в обратную сторону, но за разворот придётся заплатить:{' '}
              <span className="font-bold text-rose-300">−500 очков</span>.
            </p>
          )}
          {!outcome && phase === 'choice' && chaos === 'heist' && (
            <p className="max-w-md text-sm text-ice/70">
              Каждый соперник отдаст по 100 очков (в пределах своего баланса), и весь фонд достанется тебе!
            </p>
          )}
          {!outcome && phase === 'choice' && chaos === 'tax' && (
            <p className="max-w-md text-sm text-ice/70">
              {player.score > 1000
                ? `Баланс ${player.score} — больше 1000. Налог 200 очков уйдёт самому бедному игроку${poor ? ` (${poor.name})` : ''}.`
                : `Баланс ${player.score} — меньше 1000. Ты получишь 200 очков из банка.`}
            </p>
          )}
          {!outcome && phase === 'choice' && chaos === 'pot' && (
            <p className="max-w-md text-sm text-ice/70">
              Банк открывается для всех: тебе <span className="font-bold text-emerald-300">+100 очков</span>, а каждый
              соперник получает по <span className="font-bold text-emerald-300">+50 очков</span>.
            </p>
          )}

          {!outcome && chaos === 'roulette' && phase === 'choice' && leader && (
            <p className="text-xs text-ice/50">Лидер сейчас: {leader.name} ({leader.score})</p>
          )}
        </div>
      </div>
    </div>
  )
}

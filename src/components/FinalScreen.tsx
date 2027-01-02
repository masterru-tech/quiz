import { useEffect, useMemo } from 'react'
import type { GameState, Player } from '../types'
import { scoreBoard } from '../game/engine'
import { sfx } from '../audio/sfx'
import { playVoiceChain, stopVoice } from '../audio/voice'
import { Host, useSpeaking } from '../ui/Ornaments'

type Props = {
  state: GameState
  onRestart: () => void
  onNewGame: () => void
}

/** Конфетти в стиле современного шоу (без зимних мотивов). */
function Confetti({ count = 90 }: { count?: number }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        id: i,
        left: Math.random() * 100,
        delay: Math.random() * 3,
        dur: 2.6 + Math.random() * 2.6,
        size: 7 + Math.random() * 10,
        drift: (Math.random() - 0.5) * 260,
        spin: 360 + Math.random() * 900,
        color: ['#f2c94c', '#19c7a8', '#38bdf8', '#fb7185', '#a78bfa', '#fdf3d0'][i % 6],
        round: i % 3 === 0,
      })),
    [count],
  )
  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {pieces.map((p) => (
        <span
          key={p.id}
          className="absolute top-0 block"
          style={{
            left: `${p.left}%`,
            width: p.size,
            height: p.round ? p.size : p.size * 0.55,
            background: p.color,
            borderRadius: p.round ? '999px' : '2px',
            opacity: 0.9,
            boxShadow: `0 0 10px ${p.color}80`,
            ['--drift' as string]: `${p.drift}px`,
            ['--spin' as string]: `${p.spin}deg`,
            animation: `confetti-fall ${p.dur}s linear ${p.delay}s infinite`,
          }}
        />
      ))}
    </div>
  )
}

const PLACE_STYLES = [
  { h: 'h-40', grad: 'from-gold-300 to-gold-600', label: 'Победитель', medal: '🥇', glow: 'shadow-[0_0_50px_rgba(242,201,76,0.5)]' },
  { h: 'h-28', grad: 'from-slate-200 to-slate-500', label: '2 место', medal: '🥈', glow: 'shadow-[0_0_34px_rgba(226,232,240,0.35)]' },
  { h: 'h-20', grad: 'from-amber-600 to-amber-800', label: '3 место', medal: '🥉', glow: 'shadow-[0_0_30px_rgba(217,119,6,0.35)]' },
]

export default function FinalScreen({ state, onNewGame }: Props) {
  const speaking = useSpeaking()
  const ranked = useMemo(() => scoreBoard(state), [state])
  const podium = ranked.slice(0, 3)
  const rest = ranked.slice(3)
  const winner = ranked[0]

  useEffect(() => {
    sfx.win()
    sfx.confettiPop()
    // Одна последовательная цепочка: «Финал!» → «Победитель определён!» →
    // «Бурные аплодисменты!» → «Спасибо за игру!». Каждая реплика стартует
    // строго по onended предыдущей, наложений нет.
    playVoiceChain(['final', 'winner', 'applause', 'thanks'])
    return () => {
      // Уходим с экрана — глушим всё, что ещё говорит ведущий.
      stopVoice()
    }
  }, [])

  return (
    <div className="relative min-h-screen w-full overflow-hidden px-4 py-6 lg:px-8">
      <Confetti />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(242,201,76,0.18),transparent_60%)]" />

      <div className="relative mx-auto flex max-w-[1400px] flex-col gap-6">
        <header className="text-center">
          <span className="rounded-full border border-gold-300/30 bg-teal-900/60 px-4 py-1 text-xs font-semibold uppercase tracking-[0.32em] text-gold-300">
            Финал шоу
          </span>
          <h1 className="mt-3 font-display text-4xl sm:text-5xl lg:text-6xl">
            <span className="text-gold-gradient">ПОБЕДИТЕЛЬ</span>
          </h1>
          {winner && (
            <p className="mt-2 font-display text-2xl text-ice sm:text-3xl">
              {winner.name} — <span className="text-gold-300">{winner.score} очков</span>
            </p>
          )}
        </header>

        {/* Пьедестал */}
        <div className="flex items-end justify-center gap-4 sm:gap-8">
          {[1, 0, 2].map((idx) => {
            const p = podium[idx]
            if (!p) return <div key={idx} className="w-24 sm:w-32" />
            const st = PLACE_STYLES[idx]
            return (
              <div key={p.id} className="flex w-24 flex-col items-center gap-2 sm:w-36">
                <div
                  className={`grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br ${p.color ?? 'from-teal-400 to-emerald-600'} font-display text-xl font-black text-abyss sm:h-16 sm:w-16`}
                >
                  {p.name.slice(0, 1).toUpperCase()}
                </div>
                <span className="w-full truncate text-center font-display text-sm font-bold text-ice sm:text-base">
                  {p.name}
                </span>
                <span className="font-display text-lg font-black text-gold-300 sm:text-xl">{p.score}</span>
                <div
                  className={`animate-rise flex w-full flex-col items-center justify-end rounded-t-2xl bg-gradient-to-t ${st.grad} ${st.h} ${st.glow} p-2`}
                >
                  <span className="text-2xl">{st.medal}</span>
                  <span className="font-display text-[10px] font-bold uppercase tracking-wide text-abyss/80">
                    {st.label}
                  </span>
                </div>
              </div>
            )
          })}
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          {/* Таблица всех участников */}
          <section className="glass overflow-hidden rounded-3xl p-4 sm:p-5">
            <h2 className="mb-3 font-display text-lg text-gold-300">Итоговая таблица</h2>
            <div className="scrollbar-thin max-h-[min(42vh,420px)] overflow-y-auto pr-1">
              <table className="w-full text-left text-sm">
                <thead className="text-[11px] uppercase tracking-wider text-ice/45">
                  <tr>
                    <th className="pb-2 pl-1">#</th>
                    <th className="pb-2">Игрок</th>
                    <th className="pb-2 text-right">Очки</th>
                    <th className="pb-2 pr-1 text-right">Раундов</th>
                  </tr>
                </thead>
                <tbody>
                  {ranked.map((p, i) => {
                    const rounds = state.log.filter((l) => l.playerId === p.id).length
                    return (
                      <tr key={p.id} className="border-t border-white/5">
                        <td className="py-2 pl-1 font-display text-ice/60">{i + 1}</td>
                        <td className="py-2">
                          <span className="flex items-center gap-2">
                            <span
                              className={`grid h-7 w-7 place-items-center rounded-lg bg-gradient-to-br ${p.color ?? 'from-teal-400 to-emerald-600'} text-xs font-bold text-abyss`}
                            >
                              {p.name.slice(0, 1).toUpperCase()}
                            </span>
                            <span className="font-semibold text-ice">{p.name}</span>
                            {p.eliminated && (
                              <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] text-rose-300">
                                выбыл
                              </span>
                            )}
                          </span>
                        </td>
                        <td className="py-2 text-right font-display font-bold text-gold-300">{p.score}</td>
                        <td className="py-2 pr-1 text-right text-ice/50">{rounds}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {rest.length > 0 && (
              <p className="mt-3 text-xs text-ice/45">
                Участников вне пьедестала: {rest.length}. Спасибо за игру!
              </p>
            )}
          </section>

          <aside className="glass flex flex-col items-center gap-3 rounded-3xl p-4">
            <div className="relative h-[220px] w-full max-w-[220px]">
              <Host speaking={speaking} size="md" />
            </div>
            <p className="text-center text-sm text-ice/70">
              «Спасибо за игру, вы все молодцы!»
            </p>
            <button
              type="button"
              onClick={() => {
                sfx.confettiPop()
                onNewGame()
              }}
              className="mt-1 w-full rounded-2xl bg-gradient-to-r from-gold-300 to-gold-500 px-6 py-3 font-display font-bold text-abyss transition-transform hover:scale-[1.02]"
            >
              Новая игра
            </button>
          </aside>
        </div>

        {/* Лента раундов */}
        {state.log.length > 0 && (
          <section className="glass rounded-3xl p-4">
            <h2 className="mb-2 font-display text-sm text-gold-300">Хроника партии</h2>
            <div className="scrollbar-thin flex max-h-[160px] flex-col gap-1 overflow-y-auto pr-1 text-xs text-ice/70">
              {[...state.log].reverse().map((l) => (
                <div key={l.id} className="flex items-center justify-between gap-2 border-b border-white/5 py-1">
                  <span className="min-w-0 flex-1 truncate">
                    <span className="text-ice/45">#{l.round}</span> {l.playerName} · {l.columnLabel} · {l.cell}
                    {l.detail ? ` — ${l.detail}` : ''}
                  </span>
                  <span
                    className={`font-display font-bold ${
                      l.delta > 0 ? 'text-emerald-300' : l.delta < 0 ? 'text-rose-300' : 'text-ice/40'
                    }`}
                  >
                    {l.delta > 0 ? '+' : ''}
                    {l.delta}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}

export type { Player }

import { useEffect } from 'react'
import type { ChaosOutcome, CurrentCell, Player } from '../types'
import { Host, useSpeaking } from '../ui/Ornaments'
import { stopVoiceSoon } from '../audio/voice'

type Props = {
  current: CurrentCell
  player: Player
  outcome: ChaosOutcome
  onContinue: () => void
}

/** Результат бонусной ячейки «НЕ ОТКРЫВАТЬ!»: +200 или −400. */
export default function MysteryStage({ current, player, outcome, onContinue }: Props) {
  const speaking = useSpeaking()

  // Уходим с экрана бонуса — глушим ведущего (StrictMode отменит остановку).
  useEffect(() => () => stopVoiceSoon(), [])
  const win = outcome.delta > 0
  return (
    <div className="flex h-full min-h-0 gap-3 lg:gap-5">
      <div className="relative hidden w-[30%] max-w-[340px] shrink-0 flex-col gap-3 md:flex">
        <div className="relative min-h-0 flex-1">
          <Host speaking={speaking} />
        </div>
        <div className="rounded-2xl border border-gold-300/20 bg-abyss/60 p-3 text-center">
          <p className="font-display text-[11px] uppercase tracking-widest text-gold-300">Бонусная ячейка</p>
          <p className="mt-1 text-xs leading-snug text-ice/70">НЕ ОТКРЫВАТЬ!</p>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/40 bg-rose-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-rose-200">
            ❓ НЕ ОТКРЫВАТЬ!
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

        <div className="glass relative flex min-h-0 flex-1 flex-col items-center justify-center gap-5 overflow-hidden rounded-3xl p-6 text-center">
          <div
            className={`pointer-events-none absolute inset-0 ${
              win
                ? 'bg-[radial-gradient(circle_at_50%_0%,rgba(242,201,76,0.22),transparent_60%)]'
                : 'bg-[radial-gradient(circle_at_50%_0%,rgba(251,113,133,0.22),transparent_60%)]'
            }`}
          />
          <div className="animate-pop-in flex flex-col items-center gap-3">
            <span className="animate-float-slow text-6xl sm:text-7xl">{win ? '💎' : '💥'}</span>
            <h2 className={`font-display text-2xl sm:text-3xl ${win ? 'text-gold-300' : 'text-rose-300'}`}>
              {outcome.text}
            </h2>
            <p className="max-w-md text-sm text-ice/75">{outcome.detail}</p>
            <p className={`font-display text-4xl font-black sm:text-5xl ${win ? 'text-emerald-300' : 'text-rose-300'}`}>
              {win ? '+' : ''}
              {outcome.delta}
            </p>
            <p className="text-xs text-ice/50">
              Ячейка {current.value > 0 ? 'с сюрпризом' : 'с ловушкой'} · всего их две на поле
            </p>
            <button
              type="button"
              onClick={onContinue}
              className="mt-2 rounded-2xl bg-gradient-to-r from-gold-300 to-gold-500 px-8 py-3.5 font-display text-lg font-bold text-abyss transition-transform hover:scale-[1.03]"
            >
              Продолжить игру
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

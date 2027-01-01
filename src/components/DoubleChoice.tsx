import { useEffect, useRef } from 'react'
import type { CurrentCell, Player } from '../types'
import { playVoice, stopVoiceSoon } from '../audio/voice'
import { sfx } from '../audio/sfx'
import { Host, useSpeaking } from '../ui/Ornaments'

type Props = {
  current: CurrentCell
  player: Player
  onChoose: (mult: 1 | 2) => void
}

/** Выбор перед вопросом колонки «Удвоить или оставить». */
export default function DoubleChoice({ current, player, onChoose }: Props) {
  const speaking = useSpeaking()

  const chosen = useRef(false)

  useEffect(() => {
    // Реплика «Рискнёшь удвоить…» — один раз (защита от StrictMode)
    // и только после приветствия колонки, не перебивая его.
    playVoice('double_q', { afterCurrent: true })
    return () => stopVoiceSoon()
  }, [])

  return (
    <div className="flex h-full min-h-0 gap-3 lg:gap-5">
      <div className="relative hidden w-[30%] max-w-[340px] shrink-0 flex-col gap-3 md:flex">
        <div className="relative min-h-0 flex-1">
          <Host speaking={speaking} />
        </div>
        <div className="rounded-2xl border border-gold-300/20 bg-abyss/60 p-3 text-center">
          <p className="font-display text-[11px] uppercase tracking-widest text-gold-300">Удвоить или оставить</p>
          <p className="mt-1 text-xs leading-snug text-ice/70">Решение за тобой!</p>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-400/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-emerald-200">
            ⚖️ Удвоить или оставить · {current.value}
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

        <div className="glass relative flex min-h-0 flex-1 flex-col items-center justify-center gap-6 overflow-hidden rounded-3xl p-6 text-center">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(52,211,153,0.16),transparent_60%)]" />
          <div className="relative flex flex-col items-center gap-2">
            <span className="animate-float-slow text-5xl">⚖️</span>
            <h2 className="font-display text-2xl text-gold-300 sm:text-3xl">Ставка на ячейку {current.value}</h2>
            <p className="max-w-md text-sm text-ice/75">
              Рискнёшь удвоить очки или сыграешь спокойно?
            </p>
          </div>

          <div className="grid w-full max-w-2xl gap-4 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => {
                if (chosen.current) return
                chosen.current = true
                sfx.select()
                onChoose(2)
              }}
              className="group relative overflow-hidden rounded-3xl border-2 border-gold-300/60 bg-gradient-to-br from-gold-300/20 to-rose-500/10 p-6 transition-all hover:-translate-y-1 hover:shadow-[0_0_38px_rgba(242,201,76,0.4)]"
            >
              <span className="block font-display text-3xl font-black text-gold-200">×2</span>
              <span className="mt-1 block font-display text-base font-bold text-ice">Рискнуть и удвоить</span>
              <span className="mt-2 block text-xs text-ice/70">
                Верно: <span className="font-bold text-emerald-300">+{current.value * 2}</span> · Неверно:{' '}
                <span className="font-bold text-rose-300">−{current.value}</span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (chosen.current) return
                chosen.current = true
                sfx.select()
                onChoose(1)
              }}
              className="group relative overflow-hidden rounded-3xl border-2 border-emerald-400/50 bg-gradient-to-br from-emerald-500/15 to-abyss/60 p-6 transition-all hover:-translate-y-1 hover:shadow-[0_0_38px_rgba(52,211,153,0.32)]"
            >
              <span className="block font-display text-3xl font-black text-emerald-200">×1</span>
              <span className="mt-1 block font-display text-base font-bold text-ice">Оставить как есть</span>
              <span className="mt-2 block text-xs text-ice/70">
                Верно: <span className="font-bold text-emerald-300">+{current.value}</span> · Неверно:{' '}
                <span className="font-bold text-rose-300">0</span>
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

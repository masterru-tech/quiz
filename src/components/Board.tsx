import { COLUMNS, VALUES } from '../content'
import type { GameState } from '../types'
import type { Player } from '../types'

type Props = {
  state: GameState
  onOpen: (cellId: string) => void
  disabled?: boolean
}

/** Цветовые схемы колонок. */
const COLUMN_STYLES: Record<string, { from: string; to: string; ring: string; text: string }> = {
  facts: { from: 'from-sky-500/25', to: 'to-teal-700/20', ring: 'ring-sky-400/30', text: 'text-sky-200' },
  riddles: { from: 'from-violet-500/25', to: 'to-indigo-800/20', ring: 'ring-violet-400/30', text: 'text-violet-200' },
  truefalse: { from: 'from-amber-400/25', to: 'to-yellow-700/20', ring: 'ring-amber-300/30', text: 'text-amber-200' },
  double: { from: 'from-emerald-500/25', to: 'to-green-800/20', ring: 'ring-emerald-400/30', text: 'text-emerald-200' },
  chaos: { from: 'from-rose-500/25', to: 'to-pink-800/20', ring: 'ring-rose-400/30', text: 'text-rose-200' },
  emoji: { from: 'from-yellow-400/25', to: 'to-amber-700/20', ring: 'ring-yellow-300/30', text: 'text-yellow-200' },
  movies: { from: 'from-pink-500/25', to: 'to-fuchsia-800/20', ring: 'ring-pink-400/30', text: 'text-pink-200' },
  geo: { from: 'from-cyan-500/25', to: 'to-sky-800/20', ring: 'ring-cyan-400/30', text: 'text-cyan-200' },
  science: { from: 'from-slate-400/25', to: 'to-slate-700/20', ring: 'ring-slate-300/30', text: 'text-slate-200' },
  books: { from: 'from-purple-500/25', to: 'to-indigo-800/20', ring: 'ring-purple-400/30', text: 'text-purple-200' },
}

export default function Board({ state, onOpen, disabled }: Props) {
  const active = state.players[state.turn]
  const mysteryPlus = state.mysteryPlus

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      {/* Заголовки колонок */}
      <div className="grid grid-cols-10 gap-1 sm:gap-1.5">
        {COLUMNS.map((col) => {
          const st = COLUMN_STYLES[col.id]
          return (
            <div
              key={col.id}
              className={`relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 overflow-hidden rounded-lg border border-white/10 bg-gradient-to-b ${st.from} ${st.to} px-0.5 py-1 text-center ring-1 ${st.ring}`}
              title={`${col.title} — ${col.subtitle}`}
            >
              <span className="text-sm leading-none sm:text-base">{col.icon}</span>
              <span className={`line-clamp-2 font-display text-[8px] leading-[1.1] sm:text-[9px] lg:text-[10px] ${st.text}`}>
                {col.title}
              </span>
              <span className="hidden text-[8px] leading-none text-ice/45 xl:block">{col.subtitle}</span>
            </div>
          )
        })}
      </div>

      {/* Сетка 10×10: 100 ячеек (стоимости 100…1000) */}
      <div className="grid min-h-0 flex-1 grid-cols-10 grid-rows-10 gap-1 sm:gap-1.5">
        {VALUES.map((value) =>
          COLUMNS.map((col) => {
            const id = `${col.id}-${value}`
            const used = !!state.used[id]
            const st = COLUMN_STYLES[col.id]
            return (
              <button
                key={id}
                type="button"
                disabled={used || disabled}
                onClick={() => onOpen(id)}
                className={`cell-btn group relative overflow-hidden rounded-xl border text-center font-display font-bold ${
                  used
                    ? 'cursor-default border-white/5 bg-abyss/50 text-ice/25'
                    : `border-white/15 bg-gradient-to-br ${st.from} ${st.to} text-ice shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_6px_18px_rgba(0,0,0,0.35)] hover:border-gold-300/60 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_0_26px_rgba(242,201,76,0.3)]`
                }`}
              >
                {used ? (
                  <span className="flex h-full w-full items-center justify-center">
                    <span className="grid h-5 w-5 place-items-center rounded-full bg-emerald-400/15 text-[10px] text-emerald-300/70 sm:h-6 sm:w-6 sm:text-xs">
                      ✓
                    </span>
                  </span>
                ) : (
                  <span className="flex h-full w-full items-center justify-center">
                    <span className="font-display text-[11px] leading-none sm:text-[13px] lg:text-base xl:text-lg">
                      {value}
                    </span>
                  </span>
                )}
                {!used && (
                  <span className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-white/0 to-white/10 opacity-0 transition-opacity group-hover:opacity-100" />
                )}
              </button>
            )
          }),
        )}
      </div>

      {/* Нижний ряд «НЕ ОТКРЫВАТЬ!» — вписан в общую сетку 10 колонок */}
      <div className="grid grid-cols-10 items-stretch gap-1 sm:gap-1.5">
        <div className="col-span-2 relative flex items-center justify-center overflow-hidden rounded-lg border border-rose-400/30 bg-gradient-to-br from-rose-500/20 to-abyss/60 px-1 py-2 text-center">
          <span className="font-display text-[9px] font-bold leading-tight text-rose-200 sm:text-[10px] lg:text-xs">
            НЕ ОТКРЫВАТЬ!
          </span>
        </div>
        <div className="col-span-8 grid grid-cols-2 gap-1 sm:gap-1.5">
          {['mystery-a', 'mystery-b'].map((id) => {
            const used = !!state.used[id]
            return (
              <button
                key={id}
                type="button"
                disabled={used || disabled}
                onClick={() => onOpen(id)}
                className={`cell-btn relative overflow-hidden rounded-lg border px-1 py-2 font-display text-[9px] font-bold leading-tight sm:text-[10px] lg:text-xs ${
                  used
                    ? 'cursor-default border-white/5 bg-abyss/50 text-ice/25'
                    : 'border-rose-300/50 bg-gradient-to-br from-rose-500/30 via-rose-700/20 to-amber-500/20 text-rose-50 shadow-[0_0_26px_rgba(251,113,133,0.22)] hover:border-gold-300/70 hover:shadow-[0_0_34px_rgba(242,201,76,0.35)]'
                }`}
              >
                {used ? (
                  <span className="flex items-center justify-center gap-1.5">
                    <span className="grid h-5 w-5 place-items-center rounded-full bg-emerald-400/15 text-[10px] text-emerald-300/70">
                      ✓
                    </span>
                    <span className="text-[10px] uppercase tracking-wide text-ice/30">открыто</span>
                  </span>
                ) : (
                  <span className="relative z-10 flex items-center justify-center gap-1">
                    <span className="text-sm leading-none">❓</span>
                    <span className="uppercase tracking-wide">НЕ ОТКРЫВАТЬ!</span>
                  </span>
                )}
                {!used && <span className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent opacity-60" />}
              </button>
            )
          })}
        </div>
      </div>

      {/* Служебная строка состояния */}
      <div className="flex items-center justify-between gap-3 text-[11px] text-ice/45">
        <span>
          Ход: <span className="font-semibold text-gold-300">{active?.name ?? '—'}</span>
        </span>
        <span>
          Открыто ячеек: {Object.keys(state.used).length} из {VALUES.length * COLUMNS.length + 2}
          {mysteryPlus ? ' · бонусные ячейки перемешаны' : ''}
        </span>
      </div>
    </div>
  )
}

export function PlayerChip({ player, active, onKick }: { player: Player; active: boolean; onKick: () => void }) {
  return (
    <div
      className={`group flex items-center gap-2 rounded-xl border px-2 py-1.5 transition-all ${
        active
          ? 'border-gold-300/70 bg-gradient-to-r from-gold-300/15 to-transparent shadow-[0_0_22px_rgba(242,201,76,0.25)]'
          : 'border-white/10 bg-abyss/40'
      } ${player.eliminated ? 'opacity-40' : ''}`}
    >
      <span
        className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-gradient-to-br ${
          player.color ?? 'from-teal-400 to-emerald-600'
        } font-display text-xs font-bold text-abyss`}
      >
        {player.name.slice(0, 1).toUpperCase()}
      </span>
      <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ice">{player.name}</span>
      <span className="font-display text-sm font-bold text-gold-300">{player.score}</span>
      {!player.eliminated && (
        <button
          type="button"
          onClick={onKick}
          title="Исключить игрока"
          className="grid h-6 w-6 shrink-0 place-items-center rounded-md border border-white/10 bg-abyss/40 text-[11px] text-rose-300/60 transition-colors hover:border-rose-400/60 hover:bg-rose-500/15 hover:text-rose-200 focus-visible:border-rose-400/60"
        >
          ✕
        </button>
      )}
    </div>
  )
}

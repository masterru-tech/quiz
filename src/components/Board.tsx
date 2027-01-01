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
}

export default function Board({ state, onOpen, disabled }: Props) {
  const active = state.players[state.turn]
  const mysteryPlus = state.mysteryPlus

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      {/* Заголовки колонок */}
      <div className="grid grid-cols-6 gap-1.5 sm:gap-2">
        {COLUMNS.map((col) => {
          const st = COLUMN_STYLES[col.id]
          return (
            <div
              key={col.id}
              className={`relative flex min-h-[58px] flex-col items-center justify-center gap-0.5 overflow-hidden rounded-xl border border-white/10 bg-gradient-to-b ${st.from} ${st.to} px-1 py-1.5 text-center ring-1 ${st.ring}`}
            >
              <span className="text-base leading-none sm:text-lg">{col.icon}</span>
              <span className={`font-display text-[10px] leading-tight sm:text-[11px] lg:text-xs ${st.text}`}>
                {col.title}
              </span>
              <span className="hidden text-[10px] leading-none text-ice/50 lg:block">{col.subtitle}</span>
            </div>
          )
        })}
      </div>

      {/* Сетка 6×8 */}
      <div className="grid min-h-0 flex-1 grid-cols-6 grid-rows-8 gap-1.5 sm:gap-2">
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
                    <span className="grid h-6 w-6 place-items-center rounded-full bg-emerald-400/15 text-[11px] text-emerald-300/70 sm:h-7 sm:w-7 sm:text-sm">
                      ✓
                    </span>
                  </span>
                ) : (
                  <span className="flex h-full w-full flex-col items-center justify-center gap-0.5">
                    <span className="text-[15px] leading-none sm:text-lg lg:text-2xl">{value}</span>
                    <span className="text-[9px] leading-none text-ice/45 sm:text-[10px]">очков</span>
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

      {/* Панель «НЕ ОТКРЫВАТЬ!» */}
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] items-stretch gap-2">
        <div className="relative flex items-center justify-center overflow-hidden rounded-xl border border-rose-400/30 bg-gradient-to-br from-rose-500/20 to-abyss/60 px-2 py-2 text-center">
          <span className="font-display text-[11px] leading-tight text-rose-200 sm:text-xs lg:text-sm">
            НЕ ОТКРЫВАТЬ!
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {['mystery-a', 'mystery-b'].map((id) => {
            const used = !!state.used[id]
            return (
              <button
                key={id}
                type="button"
                disabled={used || disabled}
                onClick={() => onOpen(id)}
                className={`cell-btn relative overflow-hidden rounded-xl border px-2 py-2 font-display text-[11px] font-bold leading-tight sm:text-xs lg:text-sm ${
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
                    <span className="text-base leading-none">❓</span>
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
          Открыто ячеек: {Object.keys(state.used).length} из 50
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
          className="grid h-6 w-6 shrink-0 place-items-center rounded-md border border-white/10 text-[11px] text-rose-300/70 opacity-0 transition-colors hover:border-rose-400/60 hover:bg-rose-500/15 hover:text-rose-200 group-hover:opacity-100 focus:opacity-100"
        >
          ✕
        </button>
      )}
    </div>
  )
}

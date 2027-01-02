import { useEffect, useMemo, useRef, useState } from 'react'
import { BackgroundOrnaments, Host, LightMotes, preloadHostFrames, useSpeaking } from '../ui/Ornaments'
import { playVoice, stopVoice, stopVoiceSoon } from '../audio/voice'
import { sfx, unlockAudio } from '../audio/sfx'
import { MAX_PLAYERS, MIN_PLAYERS, uid } from '../game/engine'
import type { Player } from '../types'

const DEFAULT_COUNT = 6

const SUGGESTIONS = [
  'Мама', 'Папа', 'Бабушка', 'Дедушка', 'Аня', 'Миша', 'Соня', 'Тимур',
  'Оля', 'Костя', 'Лиза', 'Дима', 'Катя', 'Никита', 'Вера', 'Артём',
  'Полина', 'Лёша', 'Марина', 'Серёжа',
]

/** Цвета аватаров: 13 разных, чтобы даже большой компании было не запутаться. */
const AVATAR_COLORS = [
  'from-sky-400 to-teal-500',
  'from-amber-300 to-orange-500',
  'from-violet-400 to-fuchsia-500',
  'from-emerald-400 to-green-600',
  'from-rose-400 to-pink-600',
  'from-cyan-300 to-blue-500',
  'from-lime-300 to-emerald-500',
  'from-yellow-300 to-amber-600',
  'from-fuchsia-400 to-purple-600',
  'from-teal-300 to-cyan-600',
  'from-orange-400 to-red-600',
  'from-indigo-400 to-sky-600',
  'from-pink-400 to-rose-600',
]

type Row = { id: string; name: string }

export default function SetupScreen({ onStart }: { onStart: (players: Player[]) => void }) {
  const [rows, setRows] = useState<Row[]>(() =>
    Array.from({ length: DEFAULT_COUNT }, () => ({ id: uid('row'), name: '' })),
  )
  const [error, setError] = useState<string | null>(null)
  const speaking = useSpeaking()
  const started = useRef(false)

  const filled = useMemo(() => rows.filter((r) => r.name.trim().length > 0), [rows])

  useEffect(() => {
    preloadHostFrames()
    const t = window.setTimeout(() => {
      if (!started.current) {
        started.current = true
        playVoice('welcome')
      }
    }, 400)
    return () => {
      window.clearTimeout(t)
      // Ушли со старта в игру — приветствие больше не нужно.
      stopVoiceSoon()
    }
  }, [])

  function update(id: string, value: string) {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, name: value } : r)))
    if (error) setError(null)
  }

  function addRow() {
    unlockAudio()
    sfx.click()
    if (rows.length >= MAX_PLAYERS) {
      setError(`Максимум ${MAX_PLAYERS} игроков`)
      return
    }
    setRows((prev) => [...prev, { id: uid('row'), name: '' }])
  }

  function removeRow(id: string) {
    unlockAudio()
    sfx.click()
    if (rows.length <= MIN_PLAYERS) {
      setError(`Минимум ${MIN_PLAYERS} игрока`)
      return
    }
    setRows((prev) => prev.filter((r) => r.id !== id))
    setError(null)
  }

  function fillSuggestion(id: string) {
    unlockAudio()
    sfx.hover()
    setRows((prev) => {
      const used = new Set(prev.map((r) => r.name.trim().toLowerCase()))
      const free = SUGGESTIONS.find((s) => !used.has(s.toLowerCase())) ?? SUGGESTIONS[Math.floor(Math.random() * SUGGESTIONS.length)]
      return prev.map((r) => (r.id === id ? { ...r, name: free } : r))
    })
  }

  function start() {
    unlockAudio()
    const players: Player[] = filled.map((r, i) => ({
      id: uid('p'),
      name: r.name.trim().slice(0, 18),
      score: 0,
      color: AVATAR_COLORS[i % AVATAR_COLORS.length],
    }))
    if (players.length < MIN_PLAYERS) {
      setError(`Нужно минимум ${MIN_PLAYERS} игрока с именем`)
      sfx.wrong()
      return
    }
    stopVoice()
    sfx.select()
    onStart(players)
  }

  return (
    <div className="relative min-h-screen w-full overflow-hidden">
      <BackgroundOrnaments />
      <LightMotes />
      <div className="mx-auto flex min-h-screen w-full max-w-[1500px] flex-col gap-6 px-4 py-6 lg:px-8">
        <header className="flex flex-col items-center gap-2 text-center">
          <span className="rounded-full border border-gold-300/30 bg-teal-900/50 px-4 py-1 text-xs font-semibold uppercase tracking-[0.32em] text-gold-300">
            Семейное шоу эрудитов
          </span>
          <h1 className="font-display text-4xl leading-none sm:text-5xl lg:text-6xl">
            <span className="text-gold-gradient">СЕМЕЙНЫЙ</span> <span className="text-ice">КВИЗ</span>
          </h1>
          <p className="max-w-2xl text-sm text-ice/70 sm:text-base">
            10 колонок, 100 ячеек и колесо хаоса. От 2 до 13 игроков — играйте всей семьёй!
          </p>
        </header>

        <div className="grid flex-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(320px,420px)]">
          <section className="glass relative overflow-hidden rounded-3xl p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="font-display text-lg text-gold-300 sm:text-xl">Игроки</h2>
              <span className="rounded-full bg-teal-700/40 px-3 py-1 text-xs font-semibold text-ice/80">
                {rows.length} из {MAX_PLAYERS}
              </span>
            </div>

            <div className="scrollbar-thin grid max-h-[min(46vh,520px)] gap-2 overflow-y-auto pr-1 sm:grid-cols-2 xl:grid-cols-3">
              {rows.map((row, i) => (
                <div
                  key={row.id}
                  className="group relative flex items-center gap-2 rounded-2xl border border-white/10 bg-abyss/40 p-2 transition-colors hover:border-gold-300/40"
                >
                  <span
                    className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br ${
                      AVATAR_COLORS[i % AVATAR_COLORS.length]
                    } font-display text-sm font-bold text-abyss shadow-inner`}
                  >
                    {i + 1}
                  </span>
                  <input
                    value={row.name}
                    onChange={(e) => update(row.id, e.target.value)}
                    onFocus={() => unlockAudio()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') start()
                    }}
                    placeholder={`Имя игрока ${i + 1}`}
                    maxLength={18}
                    className="min-w-0 flex-1 bg-transparent px-1 text-base text-ice outline-none placeholder:text-ice/35"
                    aria-label={`Имя игрока ${i + 1}`}
                  />
                  <button
                    type="button"
                    onClick={() => fillSuggestion(row.id)}
                    title="Подставить имя"
                    className="hidden h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/10 text-ice/60 transition-colors hover:border-gold-300/50 hover:text-gold-300 sm:grid"
                  >
                    🎲
                  </button>
                  <button
                    type="button"
                    onClick={() => removeRow(row.id)}
                    title="Удалить игрока"
                    disabled={rows.length <= MIN_PLAYERS}
                    className="grid h-8 shrink-0 place-items-center rounded-lg border border-white/10 px-2 text-xs font-semibold text-rose-300/90 transition-colors hover:border-rose-400/60 hover:bg-rose-500/10 disabled:cursor-not-allowed disabled:opacity-30"
                  >
                    ✕ Удалить
                  </button>
                </div>
              ))}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={addRow}
                disabled={rows.length >= MAX_PLAYERS}
                className="rounded-xl border border-gold-300/40 bg-gold-300/10 px-4 py-2 text-sm font-semibold text-gold-300 transition-all hover:bg-gold-300/20 disabled:cursor-not-allowed disabled:opacity-35"
              >
                + Добавить игрока
              </button>
              {error && <span className="text-sm font-semibold text-rose-300">{error}</span>}
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-white/10 pt-5">
              <button
                type="button"
                onClick={start}
                className="shine relative overflow-hidden rounded-2xl bg-gradient-to-r from-gold-300 to-gold-500 px-8 py-3.5 font-display text-lg font-bold text-abyss shadow-[0_10px_30px_rgba(242,201,76,0.35)] transition-transform hover:scale-[1.03] active:scale-[0.98]"
              >
                Начать игру
              </button>
              <button
                type="button"
                onClick={() => {
                  unlockAudio()
                  playVoice('rules')
                }}
                className="rounded-2xl border border-white/15 px-5 py-3 text-sm font-semibold text-ice/80 transition-colors hover:border-gold-300/40 hover:text-gold-300"
              >
                🔊 Как играть
              </button>
            </div>

            <ul className="mt-6 grid gap-2 text-sm text-ice/70 sm:grid-cols-2">
              <li className="flex gap-2">
                <span className="text-gold-300">◆</span> Ход идёт по кругу: выбирайте ячейку и отвечайте.
              </li>
              <li className="flex gap-2">
                <span className="text-gold-300">◆</span> Очки начисляются после показа правильного ответа.
              </li>
              <li className="flex gap-2">
                <span className="text-gold-300">◆</span> В колонке «Колесо хаоса» — сюрпризы без вопросов.
              </li>
            </ul>
          </section>

          <aside className="glass relative flex min-h-[320px] flex-col items-center justify-between gap-4 overflow-hidden rounded-3xl p-5">
            <div className="relative h-[300px] w-full max-w-[300px] lg:h-full lg:max-w-none lg:flex-1">
              <Host speaking={speaking} />
            </div>
            <div className="w-full rounded-2xl border border-gold-300/20 bg-abyss/50 p-4 text-center">
              <p className="font-display text-sm text-gold-300">Ведущий</p>
              <p className="mt-1 text-sm text-ice/75">
                «{speaking ? 'Добро пожаловать на семейный квиз!' : 'Готовы? Тогда начинаем!'}»
              </p>
            </div>
          </aside>
        </div>
      </div>
    </div>
  )
}

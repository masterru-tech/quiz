import { useEffect, useMemo, useState } from 'react'
import { playVoice, subscribeSpeaking } from '../audio/voice'

/** Декоративные геометрические орнаменты фона (без новогодних мотивов). */
export function BackgroundOrnaments() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="ornament-grid absolute inset-0 opacity-70" />
      {/* Световые блики */}
      <div className="animate-glow-breathe absolute -left-24 top-[-10%] h-[520px] w-[520px] rounded-full bg-[radial-gradient(circle,rgba(25,199,168,0.22),transparent_65%)] blur-2xl" />
      <div className="animate-glow-breathe absolute right-[-12%] top-[8%] h-[560px] w-[560px] rounded-full bg-[radial-gradient(circle,rgba(242,201,76,0.16),transparent_62%)] blur-2xl [animation-delay:1.4s]" />
      <div className="animate-glow-breathe absolute bottom-[-18%] left-1/3 h-[600px] w-[600px] rounded-full bg-[radial-gradient(circle,rgba(56,189,248,0.14),transparent_65%)] blur-2xl [animation-delay:2.6s]" />
      {/* Геометрические ромбы */}
      <svg className="absolute inset-0 h-full w-full opacity-[0.16]" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="orn-gold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f2c94c" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#19c7a8" stopOpacity="0.25" />
          </linearGradient>
          <linearGradient id="orn-teal" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#19c7a8" stopOpacity="0.8" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.15" />
          </linearGradient>
        </defs>
        <g fill="none" stroke="url(#orn-gold)" strokeWidth="1.2">
          <path d="M-80 200 L180 0 L440 200 L180 400 Z" />
          <path d="M120 240 L260 120 L400 240 L260 360 Z" opacity="0.7" />
          <path d="M1180 120 L1440 -80 L1700 120 L1440 320 Z" />
          <path d="M1260 150 L1380 40 L1500 150 L1380 260 Z" opacity="0.6" />
        </g>
        <g fill="none" stroke="url(#orn-teal)" strokeWidth="1">
          <path d="M-60 700 L220 470 L500 700 L220 930 Z" />
          <path d="M1100 760 L1360 540 L1620 760 L1360 980 Z" />
          <circle cx="800" cy="450" r="330" opacity="0.35" />
          <circle cx="800" cy="450" r="430" opacity="0.2" />
          <circle cx="800" cy="450" r="180" opacity="0.25" />
        </g>
        <g fill="#f2c94c" opacity="0.5">
          <circle cx="180" cy="200" r="3" />
          <circle cx="1440" cy="120" r="3" />
          <circle cx="220" cy="700" r="2.5" />
          <circle cx="1360" cy="760" r="2.5" />
        </g>
      </svg>
    </div>
  )
}

/** Плавающие частицы света. */
export function LightMotes({ count = 18 }: { count?: number }) {
  const motes = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        id: i,
        left: Math.random() * 100,
        top: Math.random() * 100,
        size: 2 + Math.random() * 4,
        dur: 6 + Math.random() * 7,
        delay: Math.random() * 5,
        gold: Math.random() > 0.5,
      })),
    [count],
  )
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {motes.map((m) => (
        <span
          key={m.id}
          className="absolute rounded-full"
          style={{
            left: `${m.left}%`,
            top: `${m.top}%`,
            width: m.size,
            height: m.size,
            background: m.gold ? 'rgba(242,201,76,0.85)' : 'rgba(25,199,168,0.8)',
            boxShadow: m.gold ? '0 0 12px rgba(242,201,76,0.8)' : '0 0 12px rgba(25,199,168,0.75)',
            animation: `float-slow ${m.dur}s ease-in-out ${m.delay}s infinite`,
          }}
        />
      ))}
    </div>
  )
}

/**
 * Ведущий: молодой парень 20–25 лет, смарт-кэжуал.
 * Анимация рта: подменяем кадр «закрытый рот» на «открытый», пока идёт речь.
 */
export function Host({ speaking, size = 'lg' }: { speaking: boolean; size?: 'sm' | 'md' | 'lg' }) {
  const base = import.meta.env.BASE_URL || '/'
  const isLg = size === 'lg'
  return (
    <div className={`relative ${isLg ? 'h-full w-full' : 'h-full w-40'}`}>
      <div className="absolute inset-0 rounded-[26px] bg-[radial-gradient(circle_at_50%_30%,rgba(25,199,168,0.35),transparent_68%)] blur-xl" />
      <div
        className={`relative h-full w-full overflow-hidden rounded-[26px] border border-gold-300/25 bg-gradient-to-b from-teal-800/60 to-abyss shadow-[0_16px_44px_rgba(0,0,0,0.55)] ${
          speaking ? 'animate-talk-bob' : ''
        }`}
      >
        <img
          src={`${base}img/host.jpg`}
          alt="Ведущий"
          className="absolute inset-0 h-full w-full object-cover object-[52%_12%] transition-opacity duration-100"
          style={{ opacity: speaking ? 0 : 1 }}
          draggable={false}
        />
        <img
          src={`${base}img/host-talk.jpg`}
          alt="Ведущий говорит"
          className="absolute inset-0 h-full w-full object-cover object-[52%_12%] transition-opacity duration-100"
          style={{ opacity: speaking ? 1 : 0 }}
          draggable={false}
        />
        {/* Лёгкий световой блик по краю */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-white/5 to-transparent" />
        {speaking && (
          <div className="pointer-events-none absolute bottom-3 left-1/2 flex -translate-x-1/2 items-end gap-1">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className="w-1.5 rounded-full bg-gold-300"
                style={{
                  height: 6 + i * 4,
                  animation: `talk-bob ${0.5 + i * 0.12}s ease-in-out ${i * 0.08}s infinite`,
                }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

/** Предзагрузка обоих кадров ведущего, чтобы анимация рта не мигала. */
export function preloadHostFrames(): void {
  if (typeof window === 'undefined' || typeof window.Image !== 'function') return
  const base = import.meta.env.BASE_URL || '/'
  for (const name of ['host.jpg', 'host-talk.jpg']) {
    const img = new window.Image()
    img.src = `${base}img/${name}`
  }
}

/** Хук: следит, говорит ли ведущий (для анимации). */
export function useSpeaking(): boolean {
  const [speaking, setSpeaking] = useState(false)
  useEffect(() => subscribeSpeaking(setSpeaking), [])
  return speaking
}

/** Произнести реплику с автоматической подменой (для событий). */
export function say(key: Parameters<typeof playVoice>[0]): void {
  playVoice(key, { interrupt: true })
}

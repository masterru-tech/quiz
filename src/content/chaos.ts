import type { ChaosCell } from '../types'

/**
 * Колонка 5. «Колесо хаоса».
 * Смешные события и сюрпризы без проверки знаний.
 * 100 — монетка, 200 — налог на роскошь, 300 — разворот хода (−500),
 * 400 — рука из кустов, 500 — две шкатулки, 600 — ограбление века,
 * 700 — рулетка судьбы, 800 — ва-банк судьбы, 900 — банк для всех,
 * 1000 — корона снимается. Сложность сюрпризов растёт от 100 к 1000.
 */
export const chaosColumn: ChaosCell[] = [
  {
    id: 'chaos-100',
    column: 'chaos',
    value: 100,
    kind: 'chaos',
    chaos: 'coin',
    prompt: 'Счастливая монетка',
  },
  {
    id: 'chaos-200',
    column: 'chaos',
    value: 200,
    kind: 'chaos',
    chaos: 'tax',
    prompt: 'Налог на роскошь',
  },
  {
    id: 'chaos-300',
    column: 'chaos',
    value: 300,
    kind: 'chaos',
    chaos: 'reverse',
    prompt: 'Разворот хода',
  },
  {
    id: 'chaos-400',
    column: 'chaos',
    value: 400,
    kind: 'chaos',
    chaos: 'hand',
    prompt: 'Рука из кустов',
  },
  {
    id: 'chaos-500',
    column: 'chaos',
    value: 500,
    kind: 'chaos',
    chaos: 'boxes',
    prompt: 'Две шкатулки',
  },
  {
    id: 'chaos-600',
    column: 'chaos',
    value: 600,
    kind: 'chaos',
    chaos: 'heist',
    prompt: 'Ограбление века',
  },
  {
    id: 'chaos-700',
    column: 'chaos',
    value: 700,
    kind: 'chaos',
    chaos: 'roulette',
    prompt: 'Рулетка судьбы',
  },
  {
    id: 'chaos-800',
    column: 'chaos',
    value: 800,
    kind: 'chaos',
    chaos: 'allin',
    prompt: 'Ва-банк судьбы',
  },
  {
    id: 'chaos-900',
    column: 'chaos',
    value: 900,
    kind: 'chaos',
    chaos: 'pot',
    prompt: 'Банк для всех',
  },
  {
    id: 'chaos-1000',
    column: 'chaos',
    value: 1000,
    kind: 'chaos',
    chaos: 'crown',
    prompt: 'Корона снимается',
  },
]

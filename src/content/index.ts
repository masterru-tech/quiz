import type { CellDef, ColumnId } from '../types'
import { facts } from './facts'
import { riddles } from './riddles'
import { trueFalse } from './truefalse'
import { doubleColumn } from './double'
import { chaosColumn } from './chaos'
import { emojiColumn } from './emoji'
import { moviesColumn } from './movies'
import { geoColumn } from './geo'
import { scienceColumn } from './science'
import { booksColumn } from './books'

export type ColumnMeta = {
  id: ColumnId
  title: string
  subtitle: string
  accent: string
  icon: string
  /** Аудиоключ приветствия колонки. */
  voiceKey: string
}

export const COLUMNS: ColumnMeta[] = [
  {
    id: 'facts',
    title: 'Необычные факты',
    subtitle: 'Да или Нет',
    accent: '#38bdf8',
    icon: '🌍',
    voiceKey: 'col1',
  },
  {
    id: 'riddles',
    title: 'Загадки и логика',
    subtitle: 'Числа и ребусы',
    accent: '#a78bfa',
    icon: '🧩',
    voiceKey: 'col2',
  },
  {
    id: 'truefalse',
    title: 'Правда или ложь',
    subtitle: 'Верить или нет',
    accent: '#f0b429',
    icon: '🎭',
    voiceKey: 'col3',
  },
  {
    id: 'double',
    title: 'Удвоить или оставить',
    subtitle: 'Ставка и риск',
    accent: '#34d399',
    icon: '⚖️',
    voiceKey: 'col4',
  },
  {
    id: 'chaos',
    title: 'Колесо хаоса',
    subtitle: 'Сюрпризы и события',
    accent: '#fb7185',
    icon: '🎡',
    voiceKey: 'col5',
  },
  {
    id: 'emoji',
    title: 'Эмодзи-шифры',
    subtitle: 'И перевёртыши',
    accent: '#facc15',
    icon: '🔤',
    voiceKey: 'col6',
  },
  {
    id: 'movies',
    title: 'Кино и мультфильмы',
    subtitle: 'Герои и цитаты',
    accent: '#f472b6',
    icon: '🎬',
    voiceKey: 'col7',
  },
  {
    id: 'geo',
    title: 'Чудеса света',
    subtitle: 'География',
    accent: '#22d3ee',
    icon: '🗺️',
    voiceKey: 'col8',
  },
  {
    id: 'science',
    title: 'Наука и изобретения',
    subtitle: 'Почему и как',
    accent: '#94a3b8',
    icon: '🔬',
    voiceKey: 'col9',
  },
  {
    id: 'books',
    title: 'Книги и сказки',
    subtitle: 'Читаем вместе',
    accent: '#c084fc',
    icon: '📚',
    voiceKey: 'col10',
  },
]

export const VALUES = [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000] as const

export type BoardCell = {
  /** Уникальный id ячейки на поле: `${column}-${value}` или `mystery-a` / `mystery-b`. */
  id: string
  column: ColumnId | 'mystery'
  value: number
  kind: 'question' | 'double' | 'chaos' | 'mystery'
  /** Внутренний вопрос для `double`. */
  def?: CellDef
  /** Для бонусных ячеек: +200 или −400. */
  bonus?: 200 | -400
}

/** 100 основных ячеек: 10 колонок × 10 строк (100…1000). */
/** Вопросы/события по колонкам (по 10 уровней сложности в каждой). */
export const COLUMN_QUESTIONS: Record<ColumnId, CellDef[]> = {
  facts,
  riddles,
  truefalse: trueFalse,
  double: doubleColumn,
  chaos: chaosColumn,
  emoji: emojiColumn,
  movies: moviesColumn,
  geo: geoColumn,
  science: scienceColumn,
  books: booksColumn,
}

const boardCells: BoardCell[] = []
for (const col of COLUMNS) {
  for (const value of VALUES) {
    const list: CellDef[] = COLUMN_QUESTIONS[col.id]
    const def = list.find((q) => q.value === value)
    if (!def) throw new Error(`Нет вопроса для ${col.id}-${value}`)
    boardCells.push({
      id: `${col.id}-${value}`,
      column: col.id,
      value,
      kind: col.id === 'chaos' ? 'chaos' : col.id === 'double' ? 'double' : 'question',
      def,
    })
  }
}

/** Две бонусные ячейки «НЕ ОТКРЫВАТЬ!»: +200 и −400 (порядок случайный при старте партии). */
export const MYSTERY_CELLS: BoardCell[] = [
  { id: 'mystery-a', column: 'mystery', value: 200, kind: 'mystery', bonus: 200 },
  { id: 'mystery-b', column: 'mystery', value: -400, kind: 'mystery', bonus: -400 },
]

export const BOARD_CELLS: BoardCell[] = boardCells
export const ALL_CELL_IDS: string[] = [...boardCells.map((c) => c.id), ...MYSTERY_CELLS.map((c) => c.id)]

export function getCell(id: string): BoardCell | undefined {
  return boardCells.find((c) => c.id === id) ?? MYSTERY_CELLS.find((c) => c.id === id)
}

export function columnMeta(id: ColumnId): ColumnMeta {
  return COLUMNS.find((c) => c.id === id)!
}

export {
  facts,
  riddles,
  trueFalse,
  doubleColumn,
  chaosColumn,
  emojiColumn,
  moviesColumn,
  geoColumn,
  scienceColumn,
  booksColumn,
}

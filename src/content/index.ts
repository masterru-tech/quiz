import type { CellDef, ColumnId } from '../types'
import { facts } from './facts'
import { riddles } from './riddles'
import { trueFalse } from './truefalse'
import { doubleColumn } from './double'
import { chaosColumn } from './chaos'
import { emojiColumn } from './emoji'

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
]

export const VALUES = [100, 200, 300, 400, 500, 600, 700, 800] as const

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

/** 48 основных ячеек: 6 колонок × 8 строк (100…800). */
const boardCells: BoardCell[] = []
for (const col of COLUMNS) {
  for (const value of VALUES) {
    const list: CellDef[] =
      col.id === 'facts'
        ? facts
        : col.id === 'riddles'
          ? riddles
          : col.id === 'truefalse'
            ? trueFalse
            : col.id === 'double'
              ? doubleColumn
              : col.id === 'chaos'
                ? chaosColumn
                : emojiColumn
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

export { facts, riddles, trueFalse, doubleColumn, chaosColumn, emojiColumn }

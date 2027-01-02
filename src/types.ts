/** Базовые типы игры «Семейный квиз». */

export type Player = {
  id: string
  name: string
  score: number
  /** Выбыл из игры (исключён во время партии). */
  eliminated?: boolean
  /** Цветовой градиент аватара. */
  color?: string
}

export type ColumnId =
  | 'facts'
  | 'riddles'
  | 'truefalse'
  | 'double'
  | 'chaos'
  | 'emoji'
  | 'movies'
  | 'geo'
  | 'science'
  | 'books'

export type CellKind = 'question' | 'double' | 'chaos' | 'mystery'

/** Идентификатор варианта ответа: 'yes'/'no', 'true'/'false' или произвольный. */
export type ChoiceId = string

export type ChaosId =
  | 'coin'
  | 'tax'
  | 'reverse'
  | 'hand'
  | 'boxes'
  | 'heist'
  | 'roulette'
  | 'allin'
  | 'pot'
  | 'vote'

export type BaseQuestion = {
  id: string
  column: ColumnId
  value: number
  prompt: string
}

export type ChoiceQuestion = BaseQuestion & {
  kind: 'choice'
  options: { id: ChoiceId; label: string }[]
  correct: ChoiceId
  explain?: string
}

export type InputQuestion = BaseQuestion & {
  kind: 'input'
  /** Принимаемые ответы (в нижнем регистре, без «ё»). */
  answers: string[]
  /** Показывать крупные эмодзи над вопросом. */
  emoji?: string
  explain?: string
}

export type Question = ChoiceQuestion | InputQuestion

export type ChaosCell = BaseQuestion & {
  kind: 'chaos'
  chaos: ChaosId
}

/** Ячейка поля: вопрос, «удвоить или оставить» или колесо хаоса. */
export type CellDef = Question | ChaosCell | (BaseQuestion & { kind: 'double'; inner: Question })

export type CellState = {
  used: boolean
  /** Кто открыл (id игрока) на момент открытия. */
  openedBy?: string
}

/** Фаза игры. */
export type Phase = 'setup' | 'board' | 'question' | 'reveal' | 'event' | 'final'

export type GameState = {
  version: number
  phase: Phase
  players: Player[]
  /** Индекс активного игрока в массиве players. */
  turn: number
  /** Направление хода: 1 — по часовой (вправо), -1 — реверс. */
  direction: 1 | -1
  /** Состояние 100 обычных ячеек (10×10) + 2 бонусных «НЕ ОТКРЫВАТЬ!». */
  used: Record<string, boolean>
  openedBy: Record<string, string>
  /** Текущая ячейка. */
  current: CurrentCell | null
  /** История раундов (для финала/статистики). */
  log: LogEntry[]
  createdAt: number
  /** id бонусной ячейки, в которой +200 (вторая — минус 400). */
  mysteryPlus: string
}

export type CurrentCell =
  | {
      id: string
      column: ColumnId
      value: number
      kind: 'question' | 'double' | 'chaos' | 'mystery'
      question?: Question
      chaos?: ChaosId
      /** Для double: множитель, выбранный игроком. */
      multiplier?: 1 | 2
      /** Выбранный вариант ответа. */
      picked?: string
      /** Введённый текст. */
      typed?: string
      /** Ответ зафиксирован. */
      answered: boolean
      correct?: boolean
      /** Для хаоса: выбранная цель. */
      targetId?: string
      /** Для хаоса: результат. */
      outcome?: ChaosOutcome
      /** Для хаоса: выбранная сторона монетки. */
      coinPick?: 'heads' | 'tails'
      /** Для «Ва-банка»: выбор игрока. */
      allinChoice?: 'safe' | 'risk'
      /** Для «Двух шкатулок» и «Рулетки»: анимация запущена. */
      animation?: boolean
      startedAt: number
    }

export type ChaosOutcome = {
  text: string
  delta: number
  /** Дополнительные изменения балансов других игроков. */
  others?: { id: string; delta: number }[]
  /** Итоговое сообщение для экрана. */
  detail?: string
  /** Спецфлаги. */
  swapWithLeader?: boolean
  reverseDirection?: boolean
  zeroSelf?: boolean
  /** Обнуление у всех: очки всех игроков сбрасываются в 0. */
  zeroAll?: boolean
  /** Для «Две шкатулки» — какая открыта. */
  boxIndex?: number
}

export type LogEntry = {
  id: string
  round: number
  playerId: string
  playerName: string
  cell: string
  columnLabel: string
  delta: number
  detail: string
}

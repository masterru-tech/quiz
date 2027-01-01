/**
 * Дымовой тест рендера: собирает все экраны через renderToString.
 * Запуск: npm run smoke (сборка через vite --ssr и запуск в node).
 */
import { renderToString } from 'react-dom/server'
import App from './App'
import SetupScreen from './components/SetupScreen'
import Board from './components/Board'
import QuestionStage from './components/QuestionStage'
import DoubleChoice from './components/DoubleChoice'
import ChaosStage from './components/ChaosStage'
import FinalScreen from './components/FinalScreen'
import { createInitialState, markCellUsed, applyDeltas } from './game/engine'
import { BOARD_CELLS, getCell, chaosColumn, facts, riddles, emojiColumn, trueFalse, doubleColumn } from './content'
import type { ChaosId, CurrentCell, GameState, Player, Question } from './types'

const players: Player[] = [
  { id: 'p1', name: 'Мама', score: 1200, color: 'from-sky-400 to-teal-500' },
  { id: 'p2', name: 'Папа', score: 800, color: 'from-amber-300 to-orange-500' },
  { id: 'p3', name: 'Аня', score: 400, color: 'from-violet-400 to-fuchsia-500' },
  { id: 'p4', name: 'Миша', score: 100, color: 'from-emerald-400 to-green-600' },
  { id: 'p5', name: 'Бабушка', score: 1500, color: 'from-rose-400 to-pink-600' },
  { id: 'p6', name: 'Дедушка', score: 0, color: 'from-cyan-300 to-blue-500' },
]

const failures: string[] = []

/** React SSR вставляет комментарии-разделители между текстовыми узлами. */
function plain(html: string): string {
  return html.replace(/<!--.*?-->/g, '')
}

function check(label: string, html: string, mustContain: string[]): void {
  html = plain(html)
  for (const needle of mustContain) {
    if (!html.includes(needle)) failures.push(`${label}: не найден фрагмент «${needle}»`)
  }
  if (html.length < 200) failures.push(`${label}: подозрительно короткий HTML (${html.length})`)
}

function must(name: string, fn: () => string): string {
  try {
    return fn()
  } catch (e) {
    failures.push(`${name}: исключение при рендере — ${(e as Error).message}`)
    return ''
  }
}

// 1. Стартовый экран
const setupHtml = must('SetupScreen', () => renderToString(<SetupScreen onStart={() => {}} />))
check('SetupScreen', setupHtml, ['СЕМЕЙНЫЙ', 'Игроки', 'Добавить игрока', 'Удалить', 'Начать игру'])

// 2. Поле: 50 ячеек
const base = createInitialState(players)
const boardHtml = must('Board', () => renderToString(<Board state={base} onOpen={() => {}} />))
check('Board', boardHtml, ['Необычные факты', 'Загадки и логика', 'Правда или ложь', 'Удвоить или оставить', 'Колесо хаоса', 'Эмодзи-шифры', 'НЕ ОТКРЫВАТЬ!'])
const cellCount = (plain(boardHtml).match(/cell-btn/g) ?? []).length
if (cellCount !== 50) failures.push(`Board: ожидалось 50 ячеек, получено ${cellCount}`)

// 3. Ячейки: стоимость без значков-подсказок типов
for (const value of [100, 200, 300, 400, 500, 600, 700, 800]) {
  const n = (plain(boardHtml).match(new RegExp(`>${value}<`, 'g')) ?? []).length
  if (n < 6) failures.push(`Board: стоимость ${value} встречается ${n} раз, ожидалось 6`)
}

// 4. Экран вопроса (choice) — до показа ответа
const factsQ = facts[0] as Question
const curChoice: CurrentCell = {
  id: 'facts-100',
  column: 'facts',
  value: 100,
  kind: 'question',
  question: factsQ,
  answered: false,
  startedAt: Date.now(),
}
const qHtml = must('QuestionStage', () =>
  renderToString(
    <QuestionStage
      state={{ ...base, phase: 'question', current: curChoice }}
      current={curChoice}
      question={factsQ}
      player={players[0]}
      reveal={false}
      scored={false}
      onPick={() => {}}
      onSubmitText={() => {}}
      onScore={() => {}}
      onTimeout={() => {}}
      timerKey={0}
    />,
  ),
)
check('QuestionStage(choice)', qHtml, ['Да', 'Нет', 'Ведущий'])
if (plain(qHtml).includes('Засчитать')) failures.push('QuestionStage: кнопки начисления не должны быть видны до показа ответа')

// 5. Экран вопроса (reveal) — кнопки начисления
const revealed: CurrentCell = { ...curChoice, picked: 'yes', answered: true }
const rHtml = must('QuestionStage(reveal)', () =>
  renderToString(
    <QuestionStage
      state={{ ...base, phase: 'reveal', current: revealed }}
      current={revealed}
      question={factsQ}
      player={players[0]}
      reveal
      scored={false}
      onPick={() => {}}
      onSubmitText={() => {}}
      onScore={() => {}}
      onTimeout={() => {}}
      timerKey={0}
    />,
  ),
)
check('QuestionStage(reveal)', rHtml, ['Правильный ответ', 'Засчитать', 'Неверно'])

// 6. Вопрос с вводом текста
const riddleQ = riddles[0] as Question
const curInput: CurrentCell = {
  id: 'riddles-100',
  column: 'riddles',
  value: 100,
  kind: 'question',
  question: riddleQ,
  answered: false,
  startedAt: Date.now(),
}
const iHtml = must('QuestionStage(input)', () =>
  renderToString(
    <QuestionStage
      state={{ ...base, phase: 'question', current: curInput }}
      current={curInput}
      question={riddleQ}
      player={players[1]}
      reveal={false}
      scored={false}
      onPick={() => {}}
      onSubmitText={() => {}}
      onScore={() => {}}
      onTimeout={() => {}}
      timerKey={0}
    />,
  ),
)
check('QuestionStage(input)', iHtml, ['Введите ответ', 'Ответить'])

// 7. Выбор ×1 / ×2
const curDouble: CurrentCell = {
  id: 'double-300',
  column: 'double',
  value: 300,
  kind: 'double',
  answered: false,
  startedAt: Date.now(),
}
const dHtml = must('DoubleChoice', () =>
  renderToString(<DoubleChoice current={curDouble} player={players[0]} onChoose={() => {}} />),
)
check('DoubleChoice', dHtml, ['Рискнуть и удвоить', 'Оставить как есть', '+600', '−300'])

// 8. Все 8 событий колеса хаоса
const chaosIds: ChaosId[] = ['coin', 'tax', 'reverse', 'hand', 'boxes', 'heist', 'roulette', 'allin']
for (const chaos of chaosIds) {
  const def = chaosColumn.find((c) => c.chaos === chaos)!
  const cur: CurrentCell = {
    id: def.id,
    column: 'chaos',
    value: def.value,
    kind: 'chaos',
    chaos,
    answered: false,
    startedAt: Date.now(),
  }
  const html = must(`ChaosStage(${chaos})`, () =>
    renderToString(
      <ChaosStage
        state={{ ...base, phase: 'event', current: cur }}
        current={cur}
        chaos={chaos}
        player={players[0]}
        onResolve={() => {}}
        outcome={null}
        onContinue={() => {}}
      />,
    ),
  )
  if (html.length < 200) failures.push(`ChaosStage(${chaos}): пустой рендер`)
}

// 9. Финал
const played: GameState = applyDeltas(
  {
    ...base,
    phase: 'final',
    used: Object.fromEntries(BOARD_CELLS.map((c) => [c.id, true])),
    log: [
      { id: 'l1', round: 1, playerId: 'p1', playerName: 'Мама', cell: '100', columnLabel: 'Необычные факты', delta: 100, detail: 'верный ответ' },
      { id: 'l2', round: 2, playerId: 'p2', playerName: 'Папа', cell: '200', columnLabel: 'Колесо хаоса', delta: -100, detail: 'ограбление века' },
    ],
  },
  [],
)
const fHtml = must('FinalScreen', () => renderToString(<FinalScreen state={played} onRestart={() => {}} onNewGame={() => {}} />))
check('FinalScreen', fHtml, ['ПОБЕДИТЕЛЬ', 'Итоговая таблица', 'Новая игра', 'Хроника партии'])

// 10. App целиком (без сохранённого состояния — стартовый экран)
const appHtml = must('App', () => renderToString(<App />))
check('App', appHtml, ['СЕМЕЙНЫЙ', 'КВИЗ', 'Начать игру'])

// 11. Отыгранные ячейки затемняются и помечаются галочкой
const usedState: GameState = markCellUsed(markCellUsed(base, 'facts-100', 'p1'), 'chaos-200', 'p2')
const usedHtml = must('Board(used)', () => renderToString(<Board state={usedState} onOpen={() => {}} />))
if (!plain(usedHtml).includes('✓')) failures.push('Board: отыгранные ячейки должны помечаться галочкой')

// 12. Контент: эмодзи-колонка и «правда или ложь» отрисовались
for (const q of [...emojiColumn, ...trueFalse, ...doubleColumn]) {
  const def = getCell(`${q.column}-${q.value}`)
  if (!def) failures.push(`content: нет ячейки для ${q.id}`)
}

if (failures.length) {
  console.error('SMOKE FAILED:')
  for (const f of failures) console.error(' -', f)
  process.exit(1)
}
console.log('SMOKE OK: все экраны рендерятся, поле 50 ячеек, очки начисляются после показа ответа')

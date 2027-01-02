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
import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  advanceTurn,
  applyDeltas,
  createInitialState,
  leaderOf,
  markCellUsed,
  poorestOther,
  removePlayerFromState,
  resolveChaos,
} from './game/engine'
import {
  ALL_CELL_IDS,
  BOARD_CELLS,
  COLUMNS,
  VALUES,
  getCell,
  chaosColumn,
  facts,
  riddles,
  emojiColumn,
  trueFalse,
  doubleColumn,
} from './content'
import type { ChaosId, CurrentCell, GameState, Player, Question } from './types'
import { praiseFor } from './game/praise'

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

// 2. Поле: 100 ячеек (10×10) + 2 бонусных
const base = createInitialState(players)
const boardHtml = must('Board', () => renderToString(<Board state={base} onOpen={() => {}} />))
check('Board', boardHtml, [
  'Необычные факты', 'Загадки и логика', 'Правда или ложь', 'Удвоить или оставить', 'Колесо хаоса', 'Эмодзи-шифры',
  'Кино и мультфильмы', 'Чудеса света', 'Наука и изобретения', 'Книги и сказки', 'НЕ ОТКРЫВАТЬ!',
])
const cellCount = (plain(boardHtml).match(/cell-btn/g) ?? []).length
if (cellCount !== 102) failures.push(`Board: ожидалось 100 ячеек + 2 бонусных = 102, получено ${cellCount}`)

// 3. Ячейки: стоимость без значков-подсказок типов
for (const value of [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000]) {
  const n = (plain(boardHtml).match(new RegExp(`>${value}<`, 'g')) ?? []).length
  if (n < 10) failures.push(`Board: стоимость ${value} встречается ${n} раз, ожидалось 10`)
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

// 13. Лимит игроков и механики на 13 участниках
if (MAX_PLAYERS !== 13) failures.push(`engine: MAX_PLAYERS = ${MAX_PLAYERS}, ожидалось 13`)
if (MIN_PLAYERS !== 2) failures.push(`engine: MIN_PLAYERS = ${MIN_PLAYERS}, ожидалось 2`)

const thirteen: Player[] = Array.from({ length: 13 }, (_, i) => ({
  id: `t${i}`,
  name: `Игрок ${i + 1}`,
  score: i === 0 ? 1500 : i * 100,
  color: 'from-sky-400 to-teal-500',
}))
const many = createInitialState(thirteen)

// 13.1 Ход по кругу: 13 шагов возвращают к первому
let walk = many
const order: number[] = []
for (let i = 0; i < 13; i++) {
  order.push(walk.turn)
  walk = { ...walk, turn: advanceTurn(walk).turn }
}
if (order.length !== 13) failures.push('13 игроков: круг должен состоять из 13 ходов')
if (walk.turn !== 0) failures.push(`13 игроков: после круга ход вернулся к ${walk.turn}, ожидался 0`)
if (new Set(order).size !== 13) failures.push('13 игроков: в круге должны участвовать все 13')

// 13.2 Реверс: следующий — сосед слева (у первого игрока это 13-й)
const reversed = advanceTurn({ ...many, turn: 0, direction: -1 }, -1)
if (reversed.turn !== 12) failures.push(`13 игроков: реверс с 0 даёт ${reversed.turn}, ожидалось 12`)

// 13.3 Пропуск выбывшего игрока
const withOut = {
  ...many,
  players: many.players.map((p, i) => (i === 1 ? { ...p, eliminated: true } : p)),
}
if (advanceTurn(withOut).turn !== 2) failures.push('13 игроков: выбывший игрок должен пропускаться')

// 13.4 «Ограбление века» собирает по 100 со всех 12 соперников
const heistState = {
  ...many,
  players: many.players.map((p, i) => ({ ...p, score: i === 0 ? 0 : 250 })),
}
const heist = resolveChaos(heistState, 'heist', 't0')
if (heist.outcome.delta !== 1200) {
  failures.push(`13 игроков: «Ограбление века» собрало ${heist.outcome.delta}, ожидалось 1200 (12 × 100)`)
}
if (heist.deltas.length !== 13) failures.push('13 игроков: в «Ограблении века» должны участвовать все 13')

// 13.5 Налог на роскошь: самый бедный среди 12 остальных
const poor = poorestOther(many, 't0')
if (!poor || poor.id === 't0') failures.push('13 игроков: «Налог на роскошь» не нашёл самого бедного соперника')
if (poor && poor.score !== 100) failures.push(`13 игроков: беднейший должен иметь 100, а не ${poor.score}`)

// 13.6 Лидер считается по всем 13
const leader = leaderOf({ ...many, players: many.players.map((p, i) => ({ ...p, score: i === 9 ? 5000 : 10 })) })
if (!leader || leader.id !== 't9') failures.push('13 игроков: лидер определён неверно')

// 13.7 Исключение игрока пересчитывает ход
const kicked = removePlayerFromState({ ...many, turn: 5 }, 't5')
if (kicked.players.length !== 12) failures.push('13 игроков: после исключения должно остаться 12')
if (kicked.turn >= 12) failures.push(`13 игроков: ход ${kicked.turn} выходит за список из 12`)

// 13.8 Финал показывает всех 13 участников
const finalHtml = must('FinalScreen(13)', () =>
  renderToString(
    <FinalScreen
      state={{ ...many, phase: 'final', used: Object.fromEntries(BOARD_CELLS.map((c) => [c.id, true])) }}
      onRestart={() => {}}
      onNewGame={() => {}}
    />,
  ),
)
const finalPlain = plain(finalHtml)
const missingNames = thirteen.filter((p) => !finalPlain.includes(p.name))
if (missingNames.length) {
  failures.push(`FinalScreen(13): в итоговой таблице нет игроков: ${missingNames.map((p) => p.name).join(', ')}`)
}

// 14. Сетка 10×10 и новые события «Колеса хаоса»
if (VALUES.length !== 10) failures.push(`content: VALUES = ${VALUES.length}, ожидалось 10 уровней`)
if (COLUMNS.length !== 10) failures.push(`content: COLUMNS = ${COLUMNS.length}, ожидалось 10 тем`)
if (BOARD_CELLS.length !== 100) failures.push(`content: BOARD_CELLS = ${BOARD_CELLS.length}, ожидалось 100`)
if (ALL_CELL_IDS.length !== 102) failures.push(`content: ALL_CELL_IDS = ${ALL_CELL_IDS.length}, ожидалось 102`)

for (const value of [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000]) {
  for (const col of COLUMNS) {
    if (!getCell(`${col.id}-${value}`)) failures.push(`content: нет ячейки ${col.id}-${value}`)
  }
}

// 14.1 «Банк для всех»: банк одаривает всю компанию — активному +100, каждому сопернику +50
const potState = {
  ...many,
  players: many.players.map((p, i) => ({ ...p, score: i === 0 ? 0 : 300 })),
}
const pot = resolveChaos(potState, 'pot', 't0')
if (pot.outcome.delta !== 100) failures.push(`«Банк для всех»: активный получил ${pot.outcome.delta}, ожидалось 100`)
if (pot.deltas.length !== 13) failures.push('«Банк для всех»: должны участвовать все 13 игроков')
const potTotal = pot.deltas.reduce((a, d) => a + d.delta, 0)
// 100 активному + 12 соперников × 50 = 700 очков из банка
if (potTotal !== 700) failures.push(`«Банк для всех»: сумма дельт ${potTotal}, ожидалось 700 (100 + 12×50)`)
const potOther = pot.deltas.find((d) => d.id === 't5')
if (!potOther || potOther.delta !== 50) failures.push('«Банк для всех»: соперник должен получить +50')

// 14.1b «Разворот хода» (300): −500 активному и смена направления очереди
const revState = {
  ...many,
  players: many.players.map((p, i) => ({ ...p, score: i === 0 ? 700 : 100 })),
}
const rev = resolveChaos(revState, 'reverse', 't0')
if (rev.outcome.delta !== -500) failures.push(`«Разворот хода»: получено ${rev.outcome.delta}, ожидалось −500`)
if (!rev.reverse) failures.push('«Разворот хода»: направление должно смениться')
if (!rev.deltas.some((d) => d.id === 't0' && d.delta === -500)) {
  failures.push('«Разворот хода»: у активного должно списаться 500')
}
// баланс может уходить в минус
const revNeg = resolveChaos(
  { ...revState, players: revState.players.map((p, i) => ({ ...p, score: i === 0 ? 200 : 100 })) },
  'reverse',
  't0',
)
if (revNeg.outcome.delta !== -500) failures.push('«Разворот хода»: в минус тоже списывается 500')
// после разворота ход идёт в обратную сторону: с 0 к 12-му игроку
const manyRev = { ...many, turn: 0, direction: -1 as 1 | -1 }
const afterRev = advanceTurn(manyRev, -1)
if (afterRev.turn !== 12) failures.push(`«Разворот хода»: следующий ход ${afterRev.turn}, ожидалось 12`)

// 14.2 «Компания решает» (1000): три исхода голосования компании
const voteState = {
  ...many,
  players: many.players.map((p, i) => ({ ...p, score: i === 0 ? 600 : 400 + i })),
}
const voteMinus = resolveChaos(voteState, 'vote', 't0', { voteChoice: 'minus' })
if (voteMinus.outcome.delta !== -300) failures.push(`«Компания решает»: минус даёт ${voteMinus.outcome.delta}, ожидалось −300`)
if (!voteMinus.deltas.some((d) => d.id === 't0' && d.delta === -300)) failures.push('«Компания решает»: −300 должно списаться активному')
const votePlus = resolveChaos(voteState, 'vote', 't0', { voteChoice: 'plus' })
if (votePlus.outcome.delta !== 1000) failures.push(`«Компания решает»: плюс даёт ${votePlus.outcome.delta}, ожидалось 1000`)
if (!votePlus.deltas.some((d) => d.id === 't0' && d.delta === 1000)) failures.push('«Компания решает»: +1000 должно начислиться активному')
const voteZero = resolveChaos(voteState, 'vote', 't0', { voteChoice: 'zero' })
if (!voteZero.outcome.zeroAll) failures.push('«Компания решает»: обнуление должно помечаться zeroAll')
if (voteZero.deltas.length !== 13) failures.push(`«Компания решает»: обнуление должно затронуть всех 13 игроков, затронуто ${voteZero.deltas.length}`)
const voteZeroApplied = applyDeltas(voteState, voteZero.deltas)
if (voteZeroApplied.players.some((p) => p.score !== 0)) failures.push('«Компания решает»: после обнуления у всех должно быть 0')

// 14.2b «Рулетка судьбы» (700): среди исходов есть «обнуление у всех»
const rouletteDist: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0 }
for (let i = 0; i < 4000; i++) {
  const r = resolveChaos(voteState, 'roulette', 't0')
  const idx = r.outcome.boxIndex ?? 0
  rouletteDist[idx] = (rouletteDist[idx] ?? 0) + 1
  if (idx === 3) {
    if (!r.outcome.zeroAll) failures.push('«Рулетка»: исход обнуления у всех должен помечаться zeroAll')
    if (r.deltas.length !== 13) failures.push('«Рулетка»: обнуление у всех должно затронуть 13 игроков')
  }
}
for (const idx of [0, 1, 2, 3]) {
  if (!rouletteDist[idx]) failures.push(`«Рулетка»: исход №${idx} ни разу не выпал за 4000 прокруток`)
}

// 14.3 «Колесо хаоса»: все 10 событий разыгрываются на 13 игроках
for (const chaos of ['coin', 'tax', 'reverse', 'hand', 'boxes', 'heist', 'roulette', 'allin', 'pot', 'vote'] as ChaosId[]) {
  const opts: { coinPick?: 'heads' | 'tails'; boxIndex?: number; targetId?: string; voteChoice?: 'minus' | 'plus' | 'zero' } = {}
  if (chaos === 'hand') opts.targetId = 't3'
  if (chaos === 'coin') opts.coinPick = 'heads'
  if (chaos === 'boxes') opts.boxIndex = 0
  if (chaos === 'vote') opts.voteChoice = 'plus'
  try {
    const res = resolveChaos(many, chaos, 't0', opts)
    if (!res.outcome) failures.push(`хаос ${chaos}: нет исхода`)
  } catch (e) {
    failures.push(`хаос ${chaos}: исключение — ${(e as Error).message}`)
  }
}

// 14.4 Экран каждого нового события рисуется
for (const chaos of ['pot', 'vote'] as ChaosId[]) {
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
        state={{ ...many, phase: 'event', current: cur }}
        current={cur}
        chaos={chaos}
        player={many.players[0]}
        onResolve={() => {}}
        outcome={null}
        onContinue={() => {}}
      />,
    ),
  )
  if (html.length < 200) failures.push(`ChaosStage(${chaos}): пустой рендер`)
}

// 14.5 Персональные фразы: у 13 игроков все разные
const phrases = many.players.map((p, i) => praiseFor(p.name, i))
if (new Set(phrases).size !== 13) {
  failures.push(`похвала: у 13 игроков должно быть 13 разных фраз, получено ${new Set(phrases).size}`)
}
for (const [i, phrase] of phrases.entries()) {
  if (!phrase.includes(many.players[i].name)) {
    failures.push(`похвала: в фразе «${phrase}» нет имени ${many.players[i].name}`)
  }
}

if (failures.length) {
  console.error('SMOKE FAILED:')
  for (const f of failures) console.error(' -', f)
  process.exit(1)
}
console.log('SMOKE OK: все экраны рендерятся, поле 10×10 (100 ячеек), очки начисляются после показа ответа, 13 игроков поддержаны')

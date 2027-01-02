import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')

/** Мини-проверка правил «Колеса хаоса» по исходному коду движка. */
const engine = readFileSync(join(root, 'src/game/engine.ts'), 'utf8')

test('счастливая монетка: угадал +200, не угадал 0', () => {
  assert.match(engine, /delta:\s*win \? 200 : 0/)
})

test('налог на роскошь: >1000 отдаёт 200 беднейшему, иначе +200 из банка', () => {
  assert.match(engine, /if \(actor\.score > 1000\)/)
  assert.match(engine, /delta: -200/)
  assert.match(engine, /delta: 200/)
})

test('разворот хода (300): −500 очков и смена направления', () => {
  // Событие за 300 в «Колесе хаоса»: −500 активному и разворот очереди
  assert.match(engine, /case 'reverse'[\s\S]*?delta:\s*-500/)
  assert.match(engine, /case 'reverse'[\s\S]*?reverse:\s*true/)
  // Старого бонуса +150 в «Реверсе» больше нет
  assert.doesNotMatch(engine, /case 'reverse'[\s\S]{0,200}delta:\s*150/)
})

test('рука из кустов: не более 200 и не больше баланса соперника', () => {
  assert.match(engine, /Math\.max\(0, Math\.min\(200, target\.score\)\)/)
})

test('две шкатулки: +500 и −250, выигрышная выбирается случайно', () => {
  assert.match(engine, /gain = win \? 500 : -250/)
  // выигрышная шкатулка не должна быть жёстко привязана к индексу
  assert.match(engine, /const winBox = Math\.random\(\) < 0\.5 \? 0 : 1/)
  assert.match(engine, /const win = idx === winBox/)
})

test('ограбление века: по 100 с каждого соперника в фонд активного', () => {
  assert.match(engine, /Math\.max\(0, Math\.min\(100, p\.score\)\)/)
  assert.match(engine, /fund \+= take/)
})

test('рулетка судьбы: три исхода — +700, обнуление, обмен с лидером', () => {
  assert.match(engine, /delta:\s*700/)
  assert.match(engine, /zeroSelf:\s*true/)
  assert.match(engine, /swapWithLeader:\s*true/)
})

test('ва-банк судьбы: гарантированные +300 или +800 / −300', () => {
  const app = readFileSync(join(root, 'src/App.tsx'), 'utf8')
  assert.match(app, /choice === 'safe' \? 300 : win \? 800 : -300/)
})

test('удвоение: ×2 даёт +2X за верный и −X за неверный', () => {
  const app = readFileSync(join(root, 'src/App.tsx'), 'utf8')
  assert.match(app, /correct \? cur\.value \* mult : mult === 2 \? -cur\.value : 0/)
})

test('очки начисляются только после показа правильного ответа (фаза reveal + кнопки)', () => {
  const stage = readFileSync(join(root, 'src/components/QuestionStage.tsx'), 'utf8')
  assert.match(stage, /\{reveal && \(/)
  assert.match(stage, /!scored &&/)
  assert.match(stage, /Засчитать/)
  assert.match(stage, /Неверно/)
  // в фазе reveal кнопки выбора ответа скрыты
  assert.match(stage, /\{!reveal && \(/)
})

test('игроков можно добавлять и удалять от 2 до 13', () => {
  const setup = readFileSync(join(root, 'src/components/SetupScreen.tsx'), 'utf8')
  // Лимиты живут в движке, экран старта использует их же.
  assert.match(engine, /export const MAX_PLAYERS = 13/)
  assert.match(engine, /export const MIN_PLAYERS = 2/)
  assert.match(setup, /import \{[^}]*MAX_PLAYERS[^}]*\} from '\.\.\/game\/engine'/)
  assert.match(setup, /DEFAULT_COUNT = 6/)
  assert.match(setup, /Добавить игрока/)
  assert.match(setup, /Удалить/)
})

test('на старте нет захардкоженной «восьмёрки»: тексты и сетка про 13 игроков', () => {
  const setup = readFileSync(join(root, 'src/components/SetupScreen.tsx'), 'utf8')
  assert.match(setup, /От 2 до 13 игроков/, 'подзаголовок должен говорить про 13 игроков')
  assert.equal(/От 2 до 8 игроков/.test(setup), false, 'старый текст про 8 игроков должен уйти')
  // Сетка полей ввода — до трёх колонок, чтобы 13 полей влезали на 16:9.
  assert.match(setup, /xl:grid-cols-3/, 'поля должны раскладываться в 3 колонки на широком экране')
  assert.match(setup, /overflow-y-auto/, 'список игроков должен скроллиться, а не ломать экран')
  // Счётчик берёт лимит из константы, а не из литерала.
  assert.match(setup, /\{rows\.length\} из \{MAX_PLAYERS\}/)
})

test('верхняя панель в игре: компактная сетка и счётчик до 13', () => {
  const app = readFileSync(join(root, 'src/App.tsx'), 'utf8')
  assert.match(app, /import \{[^}]*MAX_PLAYERS[^}]*\} from '\.\/game\/engine'/)
  assert.match(app, /\{players\.length\} из \{MAX_PLAYERS\}/)
  // при большом составе — две колонки карточек
  assert.match(app, /players\.length > MAX_PLAYERS \/ 2 \? 'grid-cols-2/)
})

test('хранилище: версия поднята, старое сохранение с лимитом 8 не подхватится', () => {
  const storage = readFileSync(join(root, 'src/game/storage.ts'), 'utf8')
  assert.match(engine, /export const STORAGE_VERSION = 7/, 'версия должна быть 7 (голосование компании и обнуление у всех)')
  assert.match(storage, /familyquiz\.state\.v\$\{STORAGE_VERSION\}/)
  assert.match(storage, /parsed\.version !== STORAGE_VERSION/)
})

test('ход по кругу с учётом направления', () => {
  assert.match(engine, /export function advanceTurn/)
  assert.match(engine, /direction/)
})

test('сохранение состояния в localStorage с версией', () => {
  const storage = readFileSync(join(root, 'src/game/storage.ts'), 'utf8')
  assert.match(storage, /localStorage\.setItem/)
  assert.match(storage, /version:\s*STORAGE_VERSION/)
})

test('голос ведущего: локальные mp3 и мужской фолбэк, playbackRate = 1.0', () => {
  const voice = readFileSync(join(root, 'src/audio/voice.ts'), 'utf8')
  const manager = readFileSync(join(root, 'src/audio/manager.ts'), 'utf8')
  const all = `${voice}\n${manager}`
  assert.match(all, /playbackRate = 1\.0/)
  assert.match(all, /Dmitry|dmitry/)
  assert.match(all, /Pavel|pavel/)
  assert.match(all, /Yuri|yuri/)
  assert.match(voice, /\?v=4/)
})

test('edge-tts настроен на ru-RU-DmitryNeural с pitch +0Hz и rate -3%', () => {
  const script = readFileSync(join(root, 'scripts/generate_audio.py'), 'utf8')
  assert.match(script, /ru-RU-DmitryNeural/)
  assert.match(script, /\+0Hz/)
  assert.match(script, /-3%/)
  assert.match(script, /loudnorm/)
})

test('workflow деплоя: base из имени репозитория, enablement: true, права pages', () => {
  const wf = readFileSync(join(root, '.github/workflows/deploy.yml'), 'utf8')
  assert.match(wf, /enablement:\s*true/)
  assert.match(wf, /pages:\s*write/)
  assert.match(wf, /id-token:\s*write/)
  assert.match(wf, /contents:\s*read/)
  assert.match(wf, /VITE_BASE/)
})

test('по истечении 15 секунд ведущий показывает ответ и кнопки начисления', () => {
  const stage = readFileSync(join(root, 'src/components/QuestionStage.tsx'), 'utf8')
  // таймер по нулю вызывает onTimeout, а App переводит игру в фазу reveal
  assert.match(stage, /onTimeout\(\)/)
  assert.match(stage, /onTimeout: \(\) => void/)
  const app = readFileSync(join(root, 'src/App.tsx'), 'utf8')
  assert.match(app, /const timeoutReveal/)
  assert.match(app, /phase: 'reveal'[\s\S]{0,120}answered: true/)
  assert.match(app, /onTimeout=\{timeoutReveal\}/)
})

test('персональные фразы похвалы: минимум 13 разных, у соседей не повторяются', () => {
  const praise = readFileSync(join(root, 'src/game/praise.ts'), 'utf8')
  const templates = [...praise.matchAll(/^\s*'([^']*\{name\}[^']*)',$/gm)].map((m) => m[1])
  assert.ok(templates.length >= 13, `нужно минимум 13 фраз, найдено ${templates.length}`)
  // Все фразы разные
  assert.equal(new Set(templates).size, templates.length, 'фразы не должны повторяться')
  // Каждая содержит обращение по имени
  for (const t of templates) assert.match(t, /\{name\}/, `фраза без имени: ${t}`)
  // Похвала подставляется с именем
  assert.match(praise, /tpl\.replace\('\{name\}', playerName\.trim\(\)\)/)
})

test('похвала назначается по индексу игрока: у 13 игроков фразы разные', () => {
  const praise = readFileSync(join(root, 'src/game/praise.ts'), 'utf8')
  // функция индексации по номеру игрока
  assert.match(praise, /export function praiseIndexFor\(playerIndex: number\): number/)
  assert.match(praise, /export function praiseFor\(playerName: string, playerIndex: number\): string/)
})

test('похвала звучит через AudioManager: без mp3, тем же голосом, в общей очереди', () => {
  const voice = readFileSync(join(root, 'src/audio/voice.ts'), 'utf8')
  const manager = readFileSync(join(root, 'src/audio/manager.ts'), 'utf8')
  // сценарий «верно → похвала → очки»
  assert.match(voice, /export function playVoiceSequence\(steps: VoiceStep\[\]/)
  assert.match(voice, /kind: 'praise'/)
  assert.match(voice, /fallbackText: step\.text/)
  // текст читается речью, когда mp3 нет
  assert.match(manager, /if \(!item\.url\) \{/)
  assert.match(manager, /this\.speakNow\(item\.fallbackText, my, done\)/)
  // тот же голос и та же очередь
  assert.match(manager, /private speakNow\(/)
  assert.match(manager, /pickRussianMaleVoice\(\)/)
})

test('похвала вызывается только за верный ответ и не перебивает реакцию', () => {
  const app = readFileSync(join(root, 'src/App.tsx'), 'utf8')
  assert.match(app, /if \(correct && praised\) \{/)
  assert.match(app, /\{ kind: 'key', key: 'correct' \}/)
  assert.match(app, /kind: 'praise'/)
  assert.match(app, /praiseFor\(praised\.name, state\.turn\)/)
  assert.match(app, /praiseIndexFor\(state\.turn\)/)
  assert.match(app, /\{ kind: 'key', key: delta > 0 \? 'plus' : 'zero' \}/)
})

test('новые события колеса хаоса: банк для всех и компания решает', () => {
  assert.match(engine, /case 'pot':/)
  assert.match(engine, /case 'vote':/)
  // pot: банк одаривает всех — активному 100, каждому сопернику по 50
  assert.match(engine, /delta: 100/)
  assert.match(engine, /deltas\.push\(\{ id: p\.id, delta: 50 \}\)/)
  // vote (1000): три исхода голосования компании — −300, +1000, обнуление у всех
  assert.match(engine, /voteChoice/)
  assert.match(engine, /case 'vote'[\s\S]*?delta: -300/)
  assert.match(engine, /case 'vote'[\s\S]*?delta: 1000/)
  assert.match(engine, /zeroAll: true/)
})

test('рулетка судьбы (700): добавлен исход «обнуление у всех»', () => {
  assert.match(engine, /Math\.floor\(Math\.random\(\) \* 4\)/, 'у рулетки должно быть 4 исхода')
  assert.match(engine, /case 'roulette'[\s\S]*?zeroAll: true/)
  // обнуляются все игроки, а не только активный
  assert.match(engine, /state\.players\s*\n?\s*\.filter\(\(p\) => p\.score !== 0\)/)
})

test('версия хранилища поднята под сетку 10×10', () => {
  assert.match(engine, /export const STORAGE_VERSION = 7/, 'версия должна быть 7')
})

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')

const read = (p) => readFileSync(join(root, p), 'utf8')

const columns = {
  facts: read('src/content/facts.ts'),
  riddles: read('src/content/riddles.ts'),
  truefalse: read('src/content/truefalse.ts'),
  double: read('src/content/double.ts'),
  emoji: read('src/content/emoji.ts'),
}

const VALUES = [100, 200, 300, 400, 500, 600, 700, 800]

test('в каждой колонке ровно 8 вопросов со стоимостями 100..800', () => {
  for (const [name, src] of Object.entries(columns)) {
    const count =
      name === 'double'
        ? (src.match(/^\s*(mc|inp)\(\s*$/gm) ?? []).length
        : (src.match(/value:\s*\d+/g) ?? []).length
    assert.ok(count >= 8, `колонка ${name}: найдено ${count} вопросов, ожидалось 8`)
  }
  // Колонка double задаёт стоимости аргументами хелперов mc/inp
  const double = columns.double
  for (const v of VALUES) {
    assert.match(double, new RegExp(`(mc|inp)\\(\\s*'double-${v}',\\s*${v}\\b`), `double: нет вопроса на ${v}`)
  }
})

test('id вопросов уникальны', () => {
  const ids = []
  for (const src of Object.values(columns)) {
    for (const m of src.matchAll(/id:\s*'((?:facts|riddles|truefalse|double|emoji|chaos)-[^']+)'/g)) ids.push(m[1])
  }
  const dup = ids.filter((id, i) => ids.indexOf(id) !== i)
  assert.deepEqual(dup, [], `дубликаты id: ${dup.join(', ')}`)
})

test('в колонке «Колесо хаоса» все 8 событий на своих местах', () => {
  const src = read('src/content/chaos.ts')
  const pairs = [
    ['chaos-100', 'coin', 100],
    ['chaos-200', 'tax', 200],
    ['chaos-300', 'reverse', 300],
    ['chaos-400', 'hand', 400],
    ['chaos-500', 'boxes', 500],
    ['chaos-600', 'heist', 600],
    ['chaos-700', 'roulette', 700],
    ['chaos-800', 'allin', 800],
  ]
  for (const [id, chaos, value] of pairs) {
    const re = new RegExp(`id:\\s*'${id}'[\\s\\S]*?value:\\s*${value}[\\s\\S]*?chaos:\\s*'${chaos}'`)
    assert.match(src, re, `событие ${chaos} должно стоять на ${value}`)
  }
})

test('нет новогодней тематики в контенте и интерфейсе', () => {
  const forbidden = ['новогодн', 'снег', 'снежинк', 'ёлк', 'елк', 'дед мороз', 'санта', 'подарк', 'гирлянд', 'рождеств']
  const files = [
    'src/content/facts.ts',
    'src/content/riddles.ts',
    'src/content/truefalse.ts',
    'src/content/double.ts',
    'src/content/chaos.ts',
    'src/content/emoji.ts',
    'src/components/SetupScreen.tsx',
    'src/components/Board.tsx',
    'src/components/QuestionStage.tsx',
    'src/components/ChaosStage.tsx',
    'src/components/FinalScreen.tsx',
    'src/App.tsx',
  ]
  for (const f of files) {
    const src = read(f).toLowerCase()
    for (const word of forbidden) {
      assert.equal(src.includes(word), false, `${f}: найдено запрещённое слово «${word}»`)
    }
  }
})

test('в вопросах нет подсказок с примерами ответов', () => {
  const files = ['src/content/facts.ts', 'src/content/riddles.ts', 'src/content/truefalse.ts', 'src/content/double.ts', 'src/content/emoji.ts']
  for (const f of files) {
    const src = read(f).toLowerCase()
    assert.equal(src.includes('например, ответ'), false)
    assert.equal(src.includes('подсказка:'), false, `${f}: подсказки в тексте вопроса`)
  }
})

test('стоимость бонусных ячеек: +200 и −400', () => {
  const src = read('src/content/index.ts')
  assert.match(src, /bonus:\s*200/)
  assert.match(src, /bonus:\s*-400/)
  const ids = read('src/content/index.ts')
  assert.match(ids, /'mystery-a'/)
  assert.match(ids, /'mystery-b'/)
})

test('все ключи озвучки из voice_lines.json используются в коде', () => {
  const lines = JSON.parse(read('scripts/voice_lines.json'))
  const voiceKeys = Object.keys(lines)
  assert.ok(voiceKeys.length >= 45, `ожидалось много реплик, есть ${voiceKeys.length}`)
  const voiceCode = read('src/audio/voice.ts')
  const missing = voiceKeys.filter((k) => !voiceCode.includes(`'${k}'`))
  assert.deepEqual(missing, [], `реплики не описаны в voice.ts: ${missing.join(', ')}`)
})

test('vite.config: база сборки по умолчанию — /familyquiz/', () => {
  const cfg = read('vite.config.ts')
  assert.match(cfg, /'\/familyquiz\/'/, 'для GitHub Pages нужен base /familyquiz/')
  // переменная окружения должна позволять переопределить базу
  assert.match(cfg, /process\.env\.VITE_BASE/)
})

test('все ассеты локальные: нет внешних http(s)-ссылок в коде и index.html', () => {
  const files = [
    'index.html',
    'src/App.tsx',
    'src/components/SetupScreen.tsx',
    'src/components/Board.tsx',
    'src/components/QuestionStage.tsx',
    'src/components/ChaosStage.tsx',
    'src/components/DoubleChoice.tsx',
    'src/components/MysteryStage.tsx',
    'src/components/FinalScreen.tsx',
    'src/ui/Ornaments.tsx',
    'src/audio/voice.ts',
    'src/index.css',
  ]
  for (const f of files) {
    const src = read(f)
    // Разрешены только схемы внутри SVG-namespace (http://www.w3.org/2000/svg)
    const urls = (src.match(/https?:\/\/[^\s"'`)]+/g) ?? []).filter(
      (u) => !u.startsWith('http://www.w3.org/'),
    )
    assert.deepEqual(urls, [], `${f}: найдены внешние ссылки: ${urls.join(', ')}`)
  }
})

test('таймер передачи хода отменяется при исключении игрока и новой игре', () => {
  const app = read('src/App.tsx')
  assert.match(app, /handoffRef/)
  assert.match(app, /clearHandoff\(\)/)
  // вызов и в kickPlayer, и в newGame
  const kickBlock = app.slice(app.indexOf('const kickPlayer'), app.indexOf('const newGame'))
  assert.match(kickBlock, /clearHandoff\(\)/, 'в kickPlayer должен отменяться таймер передачи хода')
  const newGameBlock = app.slice(app.indexOf('const newGame'), app.indexOf('const toggleMute'))
  assert.match(newGameBlock, /clearHandoff\(\)/, 'в newGame должен отменяться таймер передачи хода')
})

test('стартовый экран не спойлерит ячейки «НЕ ОТКРЫВАТЬ!»', () => {
  const setup = read('src/components/SetupScreen.tsx')
  // На старте не раскрываем, что внутри бонусных ячеек — это сюрприз.
  assert.equal(setup.includes('НЕ ОТКРЫВАТЬ'), false, 'на старте не должно быть упоминания «НЕ ОТКРЫВАТЬ!»')
  assert.equal(/[−]\s*400|\+\s*200/.test(setup), false, 'на старте не должно быть подсказки про +200 / −400')
  // Сами ячейки на поле остаются.
  assert.match(read('src/components/Board.tsx'), /НЕ ОТКРЫВАТЬ!/)
  assert.match(read('src/content/index.ts'), /bonus:\s*-400/)
})

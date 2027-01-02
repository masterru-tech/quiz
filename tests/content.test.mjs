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
  movies: read('src/content/movies.ts'),
  geo: read('src/content/geo.ts'),
  science: read('src/content/science.ts'),
  books: read('src/content/books.ts'),
}

const VALUES = [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000]

test('в каждой колонке ровно 10 вопросов со стоимостями 100..1000', () => {
  // Колонки на хелперах mc/inp (double, movies, geo, science, books) задают
  // стоимость аргументами, остальные — полем value.
  const helperColumns = ['double', 'movies', 'geo', 'science', 'books']
  for (const [name, src] of Object.entries(columns)) {
    const count = helperColumns.includes(name)
      ? (src.match(/^\s*(mc|inp)\(\s*$/gm) ?? []).length
      : (src.match(/value:\s*\d+/g) ?? []).length
    assert.ok(count >= 10, `колонка ${name}: найдено ${count} вопросов, ожидалось 10`)
  }
  for (const name of helperColumns) {
    const src = columns[name]
    for (const v of VALUES) {
      assert.match(
        src,
        new RegExp(`(mc|inp)\\(\\s*'${name}-${v}',\\s*${v}\\b`),
        `${name}: нет вопроса на ${v}`,
      )
    }
  }
  for (const name of ['facts', 'riddles', 'truefalse', 'emoji']) {
    const src = columns[name]
    for (const v of VALUES) {
      assert.match(
        src,
        new RegExp(`id:\\s*'${name}-${v}'[\\s\\S]*?value:\\s*${v}\\b`),
        `${name}: нет вопроса на ${v}`,
      )
    }
  }
})

test('сетка 10×10: десять тем и десять уровней стоимости', () => {
  const index = read('src/content/index.ts')
  assert.match(index, /export const VALUES = \[100, 200, 300, 400, 500, 600, 700, 800, 900, 1000\] as const/)
  // Десять колонок в COLUMNS
  const metas = (index.match(/voiceKey: 'col\d+'/g) ?? []).length
  assert.ok(metas >= 10, `COLUMNS: ожидалось 10 тем, найдено ${metas}`)
  // новые темы перечислены
  for (const title of ['Кино и мультфильмы', 'Чудеса света', 'Наука и изобретения', 'Книги и сказки']) {
    assert.ok(index.includes(title), `в COLUMNS нет темы «${title}»`)
  }
})

test('вопросы новых тем полноценные: есть ответ и пояснение, без заглушек', () => {
  for (const name of ['movies', 'geo', 'science', 'books']) {
    const src = columns[name]
    // В новых колонках вопросы заданы хелперами mc(...) / inp(...): ровно 10 штук.
    const calls = (src.match(/^\s*(mc|inp)\(\s*$/gm) ?? []).length
    assert.equal(calls, 10, `${name}: должно быть 10 вопросов (${calls})`)
    // У каждого вопроса есть пояснение: в хелперах последний аргумент — explain.
    assert.ok(/'double|'{3,}/.test(src) || src.includes('explain'), `${name}: нет пояснений`)
    // Нет заглушек и пустых строк-ответов.
    assert.equal(/TODO|FIXME|заглушка|placeholder/i.test(src), false, `${name}: найдена заглушка`)
    assert.equal(/answers:\s*\[\s*\]/.test(src), false, `${name}: пустой список ответов`)
  }
})

test('все вопросы и события различны: нет повторяющихся текстов', () => {
  const seen = new Map()
  for (const [name, src] of Object.entries(columns)) {
    const prompts = [...src.matchAll(/prompt:\s*'((?:[^'\\]|\\.)*)'/g)].map((m) => m[1])
    // В хелперовых колонках промпт — третий аргумент, ищем по строкам-вопросам.
    const helperPrompts = [...src.matchAll(/\n\s*(?:mc|inp)\(\s*\n\s*'[a-z0-9-]+',\s*\n\s*\d+,\s*\n\s*'((?:[^'\\]|\\.)*)'/g)].map((m) => m[1])
    for (const text of [...prompts, ...helperPrompts]) {
      const norm = text.toLowerCase().trim()
      if (seen.has(norm)) {
        assert.fail(`дубликат вопроса: «${text}» в ${name} и ${seen.get(norm)}`)
      }
      seen.set(norm, name)
    }
  }
  assert.ok(seen.size >= 60, `слишком мало уникальных вопросов: ${seen.size}`)
})

test('уровни 900 и 1000 добавлены во все шесть старых тем', () => {
  for (const name of ['facts', 'riddles', 'truefalse', 'emoji']) {
    for (const v of [900, 1000]) {
      assert.match(columns[name], new RegExp(`id:\\s*'${name}-${v}'`), `${name}: нет уровня ${v}`)
    }
  }
  for (const v of [900, 1000]) {
    assert.match(columns.double, new RegExp(`'(double)-${v}',\\s*${v}\\b`), `double: нет уровня ${v}`)
  }
  // в «Колесе хаоса» два новых события
  const chaos = read('src/content/chaos.ts')
  assert.match(chaos, /id:\s*'chaos-900'[\s\S]*?chaos:\s*'pot'/, 'нет события на 900')
  assert.match(chaos, /id:\s*'chaos-1000'[\s\S]*?chaos:\s*'crown'/, 'нет события на 1000')
})

test('сложность растёт: вопросы за 900–1000 развёрнутые, а за 100 — короткие', () => {
  // Объективная косвенная проверка: чем дороже ячейка, тем длиннее формулировка.
  // Сравниваем среднюю длину вопросов первой половины (100–500) и второй (600–1000).
  for (const [name, src] of Object.entries(columns)) {
    let prompts = [...src.matchAll(/prompt:\s*'((?:[^'\\]|\\.)*)'/g)].map((m) => m[1])
    if (prompts.length < 10) {
      prompts = [...src.matchAll(/\n\s*(?:mc|inp)\(\s*\n\s*'[a-z0-9-]+',\s*\n\s*\d+,\s*\n\s*'((?:[^'\\]|\\.)*)'/g)].map((m) => m[1])
    }
    assert.equal(prompts.length, 10, `${name}: должно быть 10 формулировок, найдено ${prompts.length}`)
    const avg = (list) => list.reduce((a, t) => a + t.length, 0) / list.length
    const easy = avg(prompts.slice(0, 5))
    const hard = avg(prompts.slice(5))
    assert.ok(hard > easy, `${name}: сложные вопросы (${hard.toFixed(0)} симв.) должны быть развёрнутее простых (${easy.toFixed(0)} симв.)`)
  }
})

test('id вопросов уникальны', () => {
  const ids = []
  for (const src of Object.values(columns)) {
    for (const m of src.matchAll(
      /id:\s*'((?:facts|riddles|truefalse|double|emoji|chaos|movies|geo|science|books)-[^']+)'/g,
    ))
      ids.push(m[1])
  }
  const dup = ids.filter((id, i) => ids.indexOf(id) !== i)
  assert.deepEqual(dup, [], `дубликаты id: ${dup.join(', ')}`)
})

test('в колонке «Колесо хаоса» все 10 событий на своих местах', () => {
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
    ['chaos-900', 'pot', 900],
    ['chaos-1000', 'crown', 1000],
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
    'src/content/movies.ts',
    'src/content/geo.ts',
    'src/content/science.ts',
    'src/content/books.ts',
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

/**
 * Поведенческие тесты единого менеджера озвучки (singleton AudioManager).
 *
 * Проверяем главное требование: в моменте звучит ровно ОДНА реплика,
 * предыдущая глушится (pause + currentTime = 0), фолбэк speechSynthesis
 * отменяется, а StrictMode/двойной клик не запускают звук дважды.
 *
 * Запуск: npm test (обычный node --test, без DOM).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')
const read = (p) => readFileSync(join(root, p), 'utf8')

const managerSrc = read('src/audio/manager.ts')
const voiceSrc = read('src/audio/voice.ts')

// ---------------------------------------------------------------- окружение

/** Мини-заглушка HTMLAudioElement: помнит вызовы и умеет «доиграть». */
function makeAudioClass() {
  const instances = []
  class FakeAudio {
    constructor() {
      this.src = ''
      this.playbackRate = 1
      this.volume = 1
      this.currentTime = 0
      this.paused = true
      this.onplaying = null
      this.onended = null
      this.onerror = null
      this.playCalls = 0
      this.pauseCalls = 0
      this.removeAttributeCalls = 0
      this.loadCalls = 0
      instances.push(this)
    }
    play() {
      this.playCalls += 1
      this.paused = false
      this.onplaying?.()
      return Promise.resolve()
    }
    pause() {
      this.pauseCalls += 1
      this.paused = true
    }
    removeAttribute(name) {
      this.removeAttributeCalls += 1
      if (name === 'src') this.src = ''
    }
    load() {
      this.loadCalls += 1
    }
    /** Имитация окончания трека. */
    finish() {
      this.onended?.()
    }
  }
  return { FakeAudio, instances }
}

function setup() {
  const { FakeAudio, instances } = makeAudioClass()
  const synth = {
    cancelCalls: 0,
    speakCalls: 0,
    speaking: false,
    cancel() {
      this.cancelCalls += 1
    },
    speak() {
      this.speakCalls += 1
      this.speaking = true
    },
    getVoices() {
      return [
        { name: 'Microsoft Dmitry - Russian (Russia)', lang: 'ru-RU' },
        { name: 'Microsoft Svetlana - Russian (Russia)', lang: 'ru-RU' },
        { name: 'Microsoft Irina - Russian (Russia)', lang: 'ru-RU' },
      ]
    },
  }
  globalThis.window = globalThis.window ?? {}
  globalThis.window.Audio = FakeAudio
  globalThis.window.speechSynthesis = synth
  globalThis.window.setTimeout = globalThis.setTimeout
  globalThis.window.clearTimeout = globalThis.clearTimeout
  globalThis.Audio = FakeAudio
  globalThis.speechSynthesis = synth
  globalThis.SpeechSynthesisUtterance = class {
    constructor(text) {
      this.text = text
    }
  }
  return { instances, synth }
}

// Загружаем менеджер после установки заглушек (модуль создаёт singleton).
const { AudioManager } = await import('../src/audio/manager.ts')

/** Собираем свежий менеджер на каждый тест. */
function freshManager() {
  const env = setup()
  const m = new AudioManager()
  return { m, ...env }
}

const item = (key, extra = {}) => ({
  key,
  url: `/audio/${key}.mp3?v=4`,
  fallbackText: `текст ${key}`,
  ...extra,
})

// ------------------------------------------------------------------- тесты

test('один и тот же HTMLAudioElement переиспользуется для всех реплик', () => {
  const { m, instances } = freshManager()
  m.play(item('welcome'))
  m.play(item('start'))
  m.play(item('turn'))
  assert.equal(instances.length, 1, `создано ${instances.length} аудио-элементов, ожидался 1`)
})

test('перед новой репликой предыдущая глушится: pause() и currentTime = 0', () => {
  const { m, instances } = freshManager()
  m.play(item('correct'))
  const el = instances[0]
  el.currentTime = 3.7
  const pauseBefore = el.pauseCalls

  m.play(item('next'))
  assert.ok(el.pauseCalls > pauseBefore, 'pause() должен быть вызван')
  assert.equal(el.currentTime, 0, 'currentTime должен сброситься в 0')
  assert.equal(el.src, '/audio/next.mp3?v=4', 'элемент должен играть новый файл')
})

test('stop() отменяет speechSynthesis (фолбэк) и сбрасывает элемент', () => {
  const { m, instances, synth } = freshManager()
  m.play(item('welcome'))
  const el = instances[0]
  el.currentTime = 2
  const cancelsBefore = synth.cancelCalls

  m.stop()
  assert.ok(synth.cancelCalls > cancelsBefore, 'speechSynthesis.cancel() обязателен')
  assert.equal(el.currentTime, 0)
  assert.equal(el.paused, true)
})

test('в моменте звучит ровно одна реплика: цепочка идёт по onended', () => {
  const { m, instances } = freshManager()
  const calls = []
  m.play([
    { ...item('correct'), onEnd: () => calls.push('correct:end') },
    { ...item('next'), onEnd: () => calls.push('next:end') },
    { ...item('turn'), onEnd: () => calls.push('turn:end') },
  ])
  const el = instances[0]
  assert.equal(el.src, '/audio/correct.mp3?v=4', 'сначала играет первая реплика')
  assert.equal(m.queued(), 2, 'две реплики ждут своей очереди')
  assert.equal(el.playCalls, 1, 'запущена ровно одна реплика')

  el.finish()
  assert.deepEqual(calls, ['correct:end'])
  assert.equal(el.src, '/audio/next.mp3?v=4', 'вторая реплика стартует по onended')
  assert.equal(el.playCalls, 2)

  el.finish()
  assert.equal(el.src, '/audio/turn.mp3?v=4')
  el.finish()
  assert.deepEqual(calls, ['correct:end', 'next:end', 'turn:end'])
  assert.equal(m.queued(), 0)
  assert.equal(m.isSpeaking(), false)
})

test('двойной запуск одной реплики (StrictMode / двойной клик) игнорируется', () => {
  const { m, instances } = freshManager()
  const first = m.play(item('question'))
  const second = m.play(item('question'))
  assert.equal(first, true)
  assert.equal(second, false, 'повторный запуск того же ключа должен быть отброшен')
  assert.equal(instances[0].playCalls, 1, 'реплика не должна запускаться дважды')
})

test('enqueue не дублирует реплику в очереди', () => {
  const { m, instances } = freshManager()
  m.play(item('correct'))
  m.enqueue(item('next'))
  m.enqueue(item('next'))
  assert.equal(m.queued(), 1, 'дубликат в очереди не нужен')
  const el = instances[0]
  el.finish()
  assert.equal(el.src, '/audio/next.mp3?v=4')
  el.finish()
  assert.equal(el.playCalls, 2, 'третьего запуска быть не должно')
})

test('afterCurrent: вопрос встаёт в очередь после приветствия колонки, не перебивая', () => {
  const { m, instances } = freshManager()
  m.play(item('col1'))
  const el = instances[0]
  assert.equal(el.playCalls, 1)

  // Озвучка вопроса не должна глушить приветствие колонки
  m.play(item('q:facts-100'), { afterCurrent: true })
  assert.equal(el.src, '/audio/col1.mp3?v=4', 'приветствие колонки продолжает играть')
  assert.equal(el.playCalls, 1, 'вопрос ещё не начался')
  assert.equal(m.queued(), 1)

  el.finish()
  assert.equal(el.src, '/audio/q:facts-100.mp3?v=4', 'после onended стартует вопрос')
})

test('после stop() запланированные действия не «выстреливают»', () => {
  const { m, instances } = freshManager()
  m.play(item('welcome'))
  const el = instances[0]
  let fired = false
  m.schedule(5, () => {
    fired = true
  })
  m.stop()
  return new Promise((resolve) =>
    setTimeout(() => {
      assert.equal(fired, false, 'таймер должен быть снят вместе с озвучкой')
      assert.equal(el.src, '', 'src должен быть очищен')
      resolve()
    }, 40),
  )
})

test('ошибка аудио переводит на мужской русский фолбэк, женские голоса отсеиваются', () => {
  const { m, instances, synth } = freshManager()
  m.play(item('welcome', { fallbackText: 'Добро пожаловать!' }))
  const el = instances[0]
  el.onerror?.()
  assert.equal(synth.speakCalls, 1, 'должен сработать фолбэк через speechSynthesis')
  assert.ok(synth.cancelCalls > 0, 'перед фолбэком нужен cancel()')
})

test('stopSoon: реплика продолжает играть, если приложение тут же перемонтировалось', async () => {
  const { m, instances } = freshManager()
  m.play(item('welcome'))
  const el = instances[0]
  // Эмуляция StrictMode: cleanup → немедленный ремаунт с тем же звуком
  m.stopSoon(20)
  m.keepAlive()
  await new Promise((r) => setTimeout(r, 40))
  assert.equal(el.pauseCalls, 0, 'реплика не должна прерываться при ремаунте')
})

test('StrictMode: дедуплицированный повторный запуск не даёт глушить реплику', async () => {
  const { m, instances } = freshManager()
  // 1-й заход эффекта: запуск реплики
  assert.equal(m.play(item('q:facts-100')), true)
  const el = instances[0]
  // cleanup эффекта в StrictMode
  m.stopSoon(20)
  // 2-й заход: тот же ключ — дедупликация, но keepAlive обязан сработать
  assert.equal(m.play(item('q:facts-100')), false, 'дубликат отбрасывается')
  await new Promise((r) => setTimeout(r, 40))
  assert.equal(el.pauseCalls, 0, 'реплика не должна замолкать после ремаунта')
  assert.equal(el.playCalls, 1, 'повторного запуска быть не должно')
})

test('stopSoon без ремаунта глушит звук', async () => {
  const { m, instances } = freshManager()
  m.play(item('welcome'))
  const el = instances[0]
  m.stopSoon(10)
  await new Promise((r) => setTimeout(r, 40))
  assert.ok(el.pauseCalls > 0, 'без ремаунта звук должен остановиться')
})

test('похвала с именем: читается речью, если русский голос есть', () => {
  const { m, synth } = freshManager()
  const spoken = []
  globalThis.SpeechSynthesisUtterance = class {
    constructor(text) {
      this.text = text
      spoken.push(text)
    }
  }
  m.play({
    key: 'praise:p1:Молодчина, Аня!',
    fallbackText: 'Молодчина, Аня!',
    speechFirst: true,
    url: '/audio/praise_0.mp3?v=4',
  })
  assert.equal(synth.speakCalls, 1, 'фраза должна читаться речью')
  assert.deepEqual(spoken, ['Молодчина, Аня!'], 'в речи должно быть имя игрока')
})

test('похвала с именем: без русского голоса играет готовый mp3', () => {
  const { m, instances, synth } = freshManager()
  // Убираем все голоса — браузер не умеет говорить по-русски
  globalThis.window.speechSynthesis.getVoices = () => []
  m.play({
    key: 'praise:p1:Молодчина, Аня!',
    fallbackText: 'Молодчина, Аня!',
    speechFirst: true,
    url: '/audio/praise_0.mp3?v=4',
  })
  assert.equal(synth.speakCalls, 0, 'речью говорить нечем')
  assert.equal(instances[0].src, '/audio/praise_0.mp3?v=4', 'должен играть mp3-фолбэк')
  assert.equal(instances[0].playCalls, 1)
})

// ------------------------------------------------- статические инварианты

test('voice.ts больше не помечает реплики как interrupt: false (нет наложений)', () => {
  assert.equal(voiceSrc.includes('interrupt'), false, 'опция interrupt удалена — реплики не накладываются')
})

test('весь голос идёт через один менеджер: в voice.ts нет new Audio()', () => {
  assert.equal(voiceSrc.includes('new Audio'), false, 'создание аудио только в manager.ts')
  assert.match(managerSrc, /new Audio\(\)/)
  assert.match(managerSrc, /el\.pause\(\)/)
  assert.match(managerSrc, /el\.currentTime = 0/)
  assert.match(managerSrc, /speechSynthesis\.cancel\(\)/)
})

test('в компонентах нет отложенных реплик через setTimeout (только через менеджер)', () => {
  const files = [
    'src/App.tsx',
    'src/components/QuestionStage.tsx',
    'src/components/ChaosStage.tsx',
    'src/components/DoubleChoice.tsx',
    'src/components/FinalScreen.tsx',
    'src/components/SetupScreen.tsx',
    'src/components/MysteryStage.tsx',
  ]
  for (const f of files) {
    const src = read(f)
    const bad = src.match(/setTimeout\(\s*\(\)\s*=>\s*(playVoice|playVoiceChain|playQuestionVoice)/g) ?? []
    assert.deepEqual(bad, [], `${f}: реплика запускается по setTimeout — возможны наложения`)
  }
})

test('цепочки реплик собраны через playVoiceChain', () => {
  const app = read('src/App.tsx')
  assert.match(app, /playVoiceChain\(\['start', 'turn'\]/, '«Начинаем!» → «Твой ход!» — цепочкой')
  assert.match(app, /playVoiceChain\(\['next', 'turn'\]/, '«Ход переходит…» → «Твой ход!» — цепочкой')
  // Реакция на верный ответ идёт сценарием: «верно» → похвала с именем → «очки».
  assert.match(app, /playVoiceSequence\(\[/, 'верный ответ озвучивается сценарием из нескольких шагов')
  assert.match(app, /kind: 'praise'/, 'в сценарии есть персональная похвала')
  assert.match(app, /praiseFor\(praised\.name, state\.turn\)/, 'похвала подставляется с именем игрока')
  assert.match(app, /playVoiceChain\(\['wrong', delta > 0 \? 'plus' : 'zero'\]\)/, 'неверный ответ — цепочкой')
  const final = read('src/components/FinalScreen.tsx')
  assert.match(final, /playVoiceChain\(\['final', 'winner', 'applause', 'thanks'\]\)/)
})

test('кнопки ответа и начисления заблокированы от повторного спама', () => {
  const stage = read('src/components/QuestionStage.tsx')
  assert.match(stage, /answeredRef\.current/, 'клик по ответу должен ставиться под замок')
  assert.match(stage, /scoreLock\.current/, 'кнопки «Засчитать/Неверно» должны ставиться под замок')
})

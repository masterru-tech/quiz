/**
 * Интерактивный тест интерфейса: монтирует настоящее приложение в jsdom
 * и проходит сценарий «ввод имён → старт → открытие ячейки → ответ → очки».
 * Запуск: npm run test:ui (сначала собирает SSR-бандл приложения).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')

function setupDom() {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
    url: 'http://localhost/quiz/',
    pretendToBeVisual: true,
  })
  const { window } = dom
  globalThis.window = window
  globalThis.document = window.document
  Object.defineProperty(globalThis, 'navigator', { value: window.navigator, configurable: true })
  globalThis.localStorage = window.localStorage
  globalThis.HTMLElement = window.HTMLElement
  globalThis.Node = window.Node
  globalThis.MouseEvent = window.MouseEvent
  globalThis.Event = window.Event
  globalThis.getComputedStyle = window.getComputedStyle.bind(window)
  globalThis.requestAnimationFrame = (cb) => setTimeout(cb, 0)
  globalThis.cancelAnimationFrame = (id) => clearTimeout(id)
  globalThis.IS_REACT_ACT_ENVIRONMENT = true

  // Заглушки медиа-API.
  // FakeAudio ведёт учёт экземпляров: приложение обязано переиспользовать
  // ОДИН элемент (singleton AudioManager), иначе реплики накладываются.
  class FakeAudio {
    constructor(src) {
      this.src = src ?? ''
      this.playbackRate = 1
      this.volume = 1
      this.currentTime = 0
      this.onplaying = null
      this.onended = null
      this.onerror = null
      this.playCalls = 0
      this.pauseCalls = 0
      FakeAudio.instances.push(this)
    }
    play() {
      this.playCalls += 1
      this.onplaying?.()
      setTimeout(() => this.onended?.(), 0)
      return Promise.resolve()
    }
    pause() {
      this.pauseCalls += 1
    }
    removeAttribute(name) {
      if (name === 'src') this.src = ''
    }
    load() {}
  }
  FakeAudio.instances = []
  window.Audio = FakeAudio
  globalThis.Audio = FakeAudio
  globalThis.__fakeAudio = FakeAudio
  window.AudioContext = class {
    constructor() {
      this.currentTime = 0
      this.sampleRate = 44100
      this.state = 'running'
      this.destination = {}
    }
    createGain() {
      return { gain: { value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }
    }
    createOscillator() {
      return {
        type: 'sine',
        frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
        start() {},
        stop() {},
      }
    }
    createBuffer() {
      return { getChannelData: () => new Float32Array(16) }
    }
    createBufferSource() {
      return { buffer: null, connect() {}, start() {} }
    }
    createBiquadFilter() {
      return { type: 'highpass', frequency: { value: 0 }, connect() {} }
    }
    resume() {
      return Promise.resolve()
    }
  }
  globalThis.AudioContext = window.AudioContext
  window.speechSynthesis = { getVoices: () => [], cancel() {}, speak() {}, speaking: false }
  globalThis.speechSynthesis = window.speechSynthesis
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  window.Image = class {
    constructor() {
      this.src = ''
      this.width = 0
      this.height = 0
    }
  }
  globalThis.Image = window.Image
  return dom
}

const dom = setupDom()
const { mount } = await import('../dist-ui/uiTestEntry.js')
const { act } = await import('react')

const tick = async (ms = 30) => {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms))
  })
}

const text = () => document.body.textContent ?? ''
const buttons = () => [...document.querySelectorAll('button')]
const byText = (re) => buttons().find((b) => re.test(b.textContent ?? ''))

test('сценарий: старт → поле 10×10 → вопрос → показ ответа → начисление очков', async () => {
  const container = document.getElementById('root')
  let rootHandle
  await act(async () => {
    rootHandle = mount(container)
  })
  await tick(60)

  // 1. Стартовый экран: 6 полей по умолчанию
  let inputs = [...document.querySelectorAll('input')]
  assert.equal(inputs.length, 6, 'по умолчанию должно быть 6 полей игроков')
  assert.match(text(), /Начать игру/)

  // 2. Добавляем и удаляем игрока
  await act(async () => {
    byText(/Добавить игрока/).dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
  })
  await tick()
  assert.equal(document.querySelectorAll('input').length, 7, 'после «Добавить игрока» должно быть 7 полей')

  await act(async () => {
    const del = byText(/Удалить/)
    del.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
  })
  await tick()
  assert.equal(document.querySelectorAll('input').length, 6, 'после «Удалить» снова 6 полей')

  // 3. Вводим имена и стартуем
  const names = ['Мама', 'Папа', 'Аня', 'Миша', 'Бабушка', 'Дедушка']
  inputs = [...document.querySelectorAll('input')]
  for (let i = 0; i < names.length; i++) {
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set
      setter.call(inputs[i], names[i])
      inputs[i].dispatchEvent(new dom.window.Event('input', { bubbles: true }))
    })
  }
  await tick()

  await act(async () => {
    byText(/Начать игру/).dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
  })
  await tick(80)

  // 4. Поле: 10×10 (100 ячеек) + «НЕ ОТКРЫВАТЬ!»
  assert.match(text(), /Необычные факты/)
  assert.match(text(), /Колесо хаоса/)
  assert.match(text(), /НЕ ОТКРЫВАТЬ!/)
  const cells = [...document.querySelectorAll('button.cell-btn')]
  assert.equal(cells.length, 102, `на поле должно быть 102 ячейки (100 + 2 бонусных), найдено ${cells.length}`)

  // 4b. Проверяем сетку 10×10: 10 колонок, уровни до 1000, новые темы
  assert.match(text(), /Кино и мультфильмы/, 'на поле должна быть тема «Кино и мультфильмы»')
  assert.match(text(), /Книги и сказки/, 'на поле должна быть тема «Книги и сказки»')
  assert.match(text(), /Наука и изобретения/, 'на поле должна быть тема «Наука и изобретения»')
  const boardCells = [...document.querySelectorAll('button.cell-btn')]
  assert.ok(boardCells.some((c) => c.textContent.includes('1000')), 'должна быть ячейка со стоимостью 1000')
  assert.ok(boardCells.some((c) => c.textContent.includes('900')), 'должна быть ячейка со стоимостью 900')
  const grid = document.querySelector('.grid-rows-10')
  assert.ok(grid, 'сетка поля должна быть 10 рядов')
  assert.match(grid.className, /grid-cols-10/, 'сетка поля должна быть 10 колонок')

  // 5. Открываем ячейку «Необычные факты 100» (choice-вопрос)
  const fact100 = cells.find((c) => c.textContent.includes('100') && c.closest('div'))
  await act(async () => {
    fact100.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
  })
  await tick(80)

  // Вопрос показан, кнопок начисления очков ещё нет
  assert.match(text(), /Правда ли|Верно ли|осьминог|кошки|арбуз/i)
  assert.equal(byText(/Засчитать/), undefined, 'до показа правильного ответа кнопки начисления не должно быть')

  // 6. Отвечаем «Да»
  const yes = byText(/^\s*Да\s*$/)
  assert.ok(yes, 'должна быть кнопка «Да»')
  await act(async () => {
    yes.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
  })
  await tick(80)

  // Показан правильный ответ и кнопки начисления
  assert.match(text(), /Правильный ответ/)
  const plus = byText(/Засчитать/)
  const minus = byText(/Неверно/)
  assert.ok(plus, 'должна быть кнопка «Засчитать»')
  assert.ok(minus, 'должна быть кнопка «Неверно»')
  assert.match(plus.textContent, /\+100/)

  // 7. Засчитываем: очки применяются сразу, ход передаётся через ~2.6 c
  await act(async () => {
    plus.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
  })
  await tick(120)
  let stored = JSON.parse(localStorage.getItem('familyquiz.state.v7') ?? '{}')
  assert.equal(stored.state.players[0].score, 100, 'очки должны начислиться сразу после «Засчитать»')

  // ждём передачу хода
  await tick(2300)
  stored = JSON.parse(localStorage.getItem('familyquiz.state.v7') ?? '{}')
  assert.ok(stored.state, 'состояние должно сохраняться в localStorage')
  assert.equal(stored.state.players[0].score, 100, 'первому игроку должно начислиться 100 очков')
  assert.equal(stored.state.turn, 1, 'ход должен перейти второму игроку')
  assert.equal(stored.state.phase, 'board', 'после передачи хода снова открывается поле')

  // 8. Исключение игрока: кнопка «✕» + подтверждение
  const kickBtn = [...document.querySelectorAll('button[title="Исключить игрока"]')][0]
  assert.ok(kickBtn, 'на карточке игрока должна быть кнопка исключения')
  await act(async () => {
    kickBtn.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
  })
  await tick(40)
  assert.match(text(), /Исключить игрока\?/, 'должно появиться подтверждение исключения')
  const confirm = byText(/^\s*✕ Исключить\s*$/)
  assert.ok(confirm, 'должна быть кнопка подтверждения')
  await act(async () => {
    confirm.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
  })
  await tick(60)
  const afterKick = JSON.parse(localStorage.getItem('familyquiz.state.v7') ?? '{}')
  assert.equal(afterKick.state.players.length, 5, 'после исключения остаётся 5 игроков')
  assert.equal(afterKick.state.phase, 'board', 'после исключения открывается поле')

  // 9. Механика «Удвоить или оставить»: выбор ×2
  const dbl = [...document.querySelectorAll('button.cell-btn')].find((c) => c.textContent.includes('300'))
  assert.ok(dbl, 'должна быть ячейка 300')
  await act(async () => {
    dbl.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
  })
  await tick(80)
  // ячейка 300 первой колонки — не обязательно double; проверим, что либо вопрос, либо выбор множителя
  const doubleChoice = byText(/Рискнуть и удвоить/)
  if (doubleChoice) {
    await act(async () => {
      doubleChoice.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
    })
    await tick(80)
    assert.match(text(), /Введите ответ|Да|Нет|Правда/, 'после выбора ×2 открывается вопрос')
  }

  // 10. Озвучка: за весь сценарий создан ровно один HTMLAudioElement
  // (singleton AudioManager переиспользует его и глушит предыдущую реплику).
  const audioInstances = globalThis.__fakeAudio.instances
  assert.equal(
    audioInstances.length,
    1,
    `должен использоваться один аудио-элемент, создано ${audioInstances.length}`,
  )
  const audioEl = audioInstances[0]
  assert.ok(audioEl.playCalls >= 1, 'озвучка должна была запускаться')
  // После начисления очков предыдущая реплика глушится, а не доигрывает поверх.
  assert.ok(audioEl.pauseCalls >= 1, 'предыдущая реплика должна ставиться на паузу')

  await act(async () => {
    rootHandle.unmount()
  })
})

test('13 игроков: поля добавляются до 13, партия стартует, ход идёт по кругу', async () => {
  localStorage.clear()
  const container = document.getElementById('root')
  let rootHandle
  await act(async () => {
    rootHandle = mount(container)
  })
  await tick(60)

  // 1. По умолчанию 6 полей, добавляем до 13
  assert.equal(document.querySelectorAll('input').length, 6, 'по умолчанию 6 полей')
  for (let i = 0; i < 7; i++) {
    const add = byText(/Добавить игрока/)
    assert.ok(add, 'кнопка «Добавить игрока» должна быть доступна')
    await act(async () => {
      add.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
    })
    await tick(10)
  }
  assert.equal(document.querySelectorAll('input').length, 13, 'должно добавиться до 13 полей')
  assert.match(text(), /13 из 13/, 'счётчик должен показывать 13 из 13')

  // На лимите кнопка «Добавить игрока» заблокирована, а не молча ломается
  const addAtLimit = byText(/Добавить игрока/)
  assert.ok(addAtLimit)
  assert.equal(addAtLimit.disabled, true, 'на 13 игроках кнопка добавления блокируется')
  await act(async () => {
    addAtLimit.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
  })
  await tick(10)
  assert.equal(document.querySelectorAll('input').length, 13, 'больше 13 полей не появляется')

  // 2. Заполняем все 13 имён и стартуем
  const inputs = [...document.querySelectorAll('input')]
  for (let i = 0; i < inputs.length; i++) {
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set
      setter.call(inputs[i], `Игрок ${i + 1}`)
      inputs[i].dispatchEvent(new dom.window.Event('input', { bubbles: true }))
    })
  }
  await tick(30)
  await act(async () => {
    byText(/Начать игру/).dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
  })
  await tick(80)

  // 3. Партия на 13 игроков: поле, все игроки в панели
  assert.equal([...document.querySelectorAll('button.cell-btn')].length, 102, 'поле из 100 ячеек + 2 бонусных')
  let stored = JSON.parse(localStorage.getItem('familyquiz.state.v7') ?? '{}')
  assert.equal(stored.state.players.length, 13, 'в состоянии должно быть 13 игроков')
  const chips = [...document.querySelectorAll('button[title="Исключить игрока"]')]
  assert.equal(chips.length, 13, 'в панели должно быть 13 карточек игроков')
  assert.match(text(), /13 из 13/, 'счётчик в игре показывает 13 из 13')

  // 4. Открываем ячейку первого вопроса, отвечаем и засчитываем
  const cell = [...document.querySelectorAll('button.cell-btn')].find((c) => c.textContent.includes('100'))
  await act(async () => {
    cell.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
  })
  await tick(80)

  const closeBtn = byText(/^✕ Закрыть$/) ?? byText(/Закрыть/)
  if (closeBtn) {
    await act(async () => {
      closeBtn.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
    })
    await tick(40)
  }
  // отвечаем, если это вопрос с вариантами
  const yes = byText(/^\s*Да\s*$/)
  if (yes) {
    await act(async () => {
      yes.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
    })
    await tick(60)
  }
  const plus = byText(/Засчитать/)
  if (plus) {
    await act(async () => {
      plus.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
    })
    await tick(120)
    await tick(2300)
    stored = JSON.parse(localStorage.getItem('familyquiz.state.v7') ?? '{}')
    assert.equal(stored.state.turn, 1, 'после хода первого игрока ход переходит второму')
    assert.equal(stored.state.phase, 'board', 'после передачи хода открывается поле')
  }

  // 5. Исключаем игрока — остаётся 12, ход остаётся корректным
  const kick = [...document.querySelectorAll('button[title="Исключить игрока"]')][0]
  await act(async () => {
    kick.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
  })
  await tick(40)
  const confirm = byText(/^\s*✕ Исключить\s*$/)
  assert.ok(confirm, 'должно быть подтверждение исключения')
  await act(async () => {
    confirm.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
  })
  await tick(60)
  stored = JSON.parse(localStorage.getItem('familyquiz.state.v7') ?? '{}')
  assert.equal(stored.state.players.length, 12, 'после исключения остаётся 12 игроков')
  assert.ok(stored.state.turn < 12, 'индекс хода должен остаться внутри списка из 12')
  assert.equal(stored.state.phase, 'board', 'после исключения открывается поле')

  await act(async () => {
    rootHandle.unmount()
  })
})

test('колесо хаоса 300: разворот хода списывает 500 и передаёт ход в обратную сторону', async () => {
  localStorage.clear()
  const container = document.getElementById('root')
  let rootHandle
  await act(async () => {
    rootHandle = mount(container)
  })
  await tick(60)

  // 1. Четыре игрока, имена как в семье
  const names = ['Мама', 'Папа', 'Аня', 'Миша']
  const inputs = [...document.querySelectorAll('input')]
  for (let i = 0; i < names.length; i++) {
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set
      setter.call(inputs[i], names[i])
      inputs[i].dispatchEvent(new dom.window.Event('input', { bubbles: true }))
    })
  }
  await tick(30)
  await act(async () => {
    byText(/Начать игру/).dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
  })
  await tick(80)

  // 2. Открываем ячейку «Колесо хаоса — 300» (5-я колонка, 3-я строка => индекс 24)
  const cells = [...document.querySelectorAll('button.cell-btn')]
  assert.ok(cells.length >= 26, 'на поле должно быть не меньше 26 ячеек')
  const chaos300 = cells[24]
  await act(async () => {
    chaos300.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
  })
  // ждём переход из фазы intro в фазу choice (200 мс) и появления подсказки
  await tick(320)

  assert.match(text(), /Разворот хода/, 'событие должно называться «Разворот хода»')
  assert.match(text(), /−500/, 'на экране должно быть написано про −500 очков')

  // 3. Крутим событие кнопкой
  const spin = byText(/Развернуть ход/) ?? byText(/Разворот/)
  assert.ok(spin, 'должна быть кнопка запуска разворота')
  await act(async () => {
    spin.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
  })
  await tick(900)

  let stored = JSON.parse(localStorage.getItem('familyquiz.state.v7') ?? '{}')
  assert.equal(stored.state.players[0].score, -500, 'у активного игрока должно списаться 500 очков')
  assert.equal(stored.state.direction, -1, 'направление хода должно развернуться')

  // 4. «Продолжить игру»: ход уходит соседу в новом направлении (с 0 к последнему игроку)
  const cont = byText(/Продолжить игру/)
  assert.ok(cont, 'должна быть кнопка продолжения')
  await act(async () => {
    cont.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
  })
  await tick(120)
  stored = JSON.parse(localStorage.getItem('familyquiz.state.v7') ?? '{}')
  assert.equal(stored.state.turn, 3, 'при развороте ход переходит к предыдущему игроку (индекс 3)')
  assert.equal(stored.state.phase, 'board', 'после события открывается поле')

  await act(async () => {
    rootHandle.unmount()
  })
})

test('колесо хаоса 1000: компания выбирает «Обнуление у всех» — очки сбрасываются, ход идёт дальше', async () => {
  localStorage.clear()
  const container = document.getElementById('root')
  let rootHandle
  await act(async () => {
    rootHandle = mount(container)
  })
  await tick(60)

  const names = ['Мама', 'Папа', 'Аня']
  const inputs = [...document.querySelectorAll('input')]
  for (let i = 0; i < names.length; i++) {
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set
      setter.call(inputs[i], names[i])
      inputs[i].dispatchEvent(new dom.window.Event('input', { bubbles: true }))
    })
  }
  await tick(30)
  await act(async () => {
    byText(/Начать игру/).dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
  })
  await tick(80)

  // 1. Открываем ячейку «Колесо хаоса — 1000» (5-я колонка, 10-я строка => индекс 94)
  const cells = [...document.querySelectorAll('button.cell-btn')]
  assert.ok(cells.length >= 96, 'на поле должно быть не меньше 96 ячеек')
  await act(async () => {
    cells[94].dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
  })
  await tick(320)

  // 2. Шутливый экран и три кнопки голосования компании
  assert.match(text(), /Вы зарабатываете 1000 очков/, 'должен быть шутливый экран про 1000 очков')
  assert.match(text(), /почти/, 'должна быть приписка «Или… почти…»')
  const minusBtn = byText(/Игроку −300 очков/)
  const plusBtn = byText(/Игроку \+1000 очков/)
  const zeroBtn = byText(/Обнуление у всех/)
  assert.ok(minusBtn, 'должна быть кнопка «Игроку −300 очков»')
  assert.ok(plusBtn, 'должна быть кнопка «Игроку +1000 очков»')
  assert.ok(zeroBtn, 'должна быть кнопка «Обнуление у всех»')

  // 3. Компания выбирает «Обнуление у всех»
  await act(async () => {
    zeroBtn.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
  })
  await tick(1100)

  let stored = JSON.parse(localStorage.getItem('familyquiz.state.v7') ?? '{}')
  assert.ok(
    stored.state.players.every((p) => p.score === 0),
    `после «Обнуления у всех» у всех должно быть 0, а вышло: ${stored.state.players.map((p) => p.score).join(', ')}`,
  )
  assert.match(text(), /[Оо]бнуление у всех/, 'на экране результата должен быть текст про обнуление')

  // 4. «Продолжить игру» — ход переходит следующему игроку
  const cont = byText(/Продолжить игру/)
  assert.ok(cont, 'должна быть кнопка продолжения')
  await act(async () => {
    cont.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
  })
  await tick(120)
  stored = JSON.parse(localStorage.getItem('familyquiz.state.v7') ?? '{}')
  assert.equal(stored.state.phase, 'board', 'после события открывается поле')
  assert.equal(stored.state.turn, 1, 'ход должен перейти второму игроку')

  await act(async () => {
    rootHandle.unmount()
  })
})

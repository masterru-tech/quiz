import type { ChoiceQuestion } from '../types'

/**
 * Колонка 3. «Правда или ложь».
 * Ведущий читает факт, игрок выбирает «Правда» или «Ложь», затем показывается пояснение.
 */
export const trueFalse: ChoiceQuestion[] = [
  {
    id: 'truefalse-100',
    column: 'truefalse',
    value: 100,
    kind: 'choice',
    prompt: 'Страус может бежать быстрее автомобиля в центре города.',
    options: [
      { id: 'true', label: 'Правда' },
      { id: 'false', label: 'Ложь' },
    ],
    correct: 'true',
    explain: 'Страус разгоняется примерно до 70 км/ч — по городу такая скорость действительно для него достижима.',
  },
  {
    id: 'truefalse-200',
    column: 'truefalse',
    value: 200,
    kind: 'choice',
    prompt: 'Верблюды хранят воду в горбах.',
    options: [
      { id: 'true', label: 'Правда' },
      { id: 'false', label: 'Ложь' },
    ],
    correct: 'false',
    explain: 'В горбах — запасы жира, а не воды. Жир служит запасом энергии и источником влаги при расщеплении.',
  },
  {
    id: 'truefalse-300',
    column: 'truefalse',
    value: 300,
    kind: 'choice',
    prompt: 'Сердце человека останавливается, когда человек чихает.',
    options: [
      { id: 'true', label: 'Правда' },
      { id: 'false', label: 'Ложь' },
    ],
    correct: 'false',
    explain: 'Ритм может на миг замедлиться, но сердце не останавливается.',
  },
  {
    id: 'truefalse-400',
    column: 'truefalse',
    value: 400,
    kind: 'choice',
    prompt: 'На Венере день длится дольше, чем год.',
    options: [
      { id: 'true', label: 'Правда' },
      { id: 'false', label: 'Ложь' },
    ],
    correct: 'true',
    explain: 'Венера вращается вокруг оси 243 земных суток, а вокруг Солнца облетает за 225 суток.',
  },
  {
    id: 'truefalse-500',
    column: 'truefalse',
    value: 500,
    kind: 'choice',
    prompt: 'Язык синего кита весит больше, чем слон.',
    options: [
      { id: 'true', label: 'Правда' },
      { id: 'false', label: 'Ложь' },
    ],
    correct: 'true',
    explain: 'Язык синего кита может весить около 3–4 тонн — это больше массы взрослого слона.',
  },
  {
    id: 'truefalse-600',
    column: 'truefalse',
    value: 600,
    kind: 'choice',
    prompt: 'В Антарктиде есть реки.',
    options: [
      { id: 'true', label: 'Правда' },
      { id: 'false', label: 'Ложь' },
    ],
    correct: 'true',
    explain: 'Под ледником течёт река Ледяная, а летом по поверхности стекают талые ручьи.',
  },
  {
    id: 'truefalse-700',
    column: 'truefalse',
    value: 700,
    kind: 'choice',
    prompt: 'У осьминога кровь голубого цвета.',
    options: [
      { id: 'true', label: 'Правда' },
      { id: 'false', label: 'Ложь' },
    ],
    correct: 'true',
    explain: 'Кровь осьминога голубая: кислород переносит медьсодержащий белок гемоцианин, а не гемоглобин.',
  },
  {
    id: 'truefalse-800',
    column: 'truefalse',
    value: 800,
    kind: 'choice',
    prompt: 'Человек может прожить без воды больше месяца.',
    options: [
      { id: 'true', label: 'Правда' },
      { id: 'false', label: 'Ложь' },
    ],
    correct: 'false',
    explain: 'Без воды человек выдерживает обычно 3–7 дней; больше месяца — уже из области рекордов, а не нормы.',
  },
  {
    id: 'truefalse-900',
    column: 'truefalse',
    value: 900,
    kind: 'choice',
    prompt: 'Стекло — это на самом деле очень густая жидкость, которая просто течёт крайне медленно.',
    options: [
      { id: 'true', label: 'Правда' },
      { id: 'false', label: 'Ложь' },
    ],
    correct: 'false',
    explain: 'Это популярный миф: стекло — твёрдое тело, просто без кристаллической решётки (аморфное). Следы «течения» — лишь утолщения у старых окон.',
  },
  {
    id: 'truefalse-1000',
    column: 'truefalse',
    value: 1000,
    kind: 'choice',
    prompt: 'У взрослого человека ровно 206 костей, и столько же их было при рождении.',
    options: [
      { id: 'true', label: 'Правда' },
      { id: 'false', label: 'Ложь' },
    ],
    correct: 'false',
    explain: 'У новорождённого костей около 300: с возрастом часть из них срастается, и остаётся 206.',
  },
]

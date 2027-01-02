/** Экспортирует тексты вопросов для генерации озвучки (см. scripts/extract_questions.mjs). */
import {
  facts,
  riddles,
  trueFalse,
  doubleColumn,
  emojiColumn,
  moviesColumn,
  geoColumn,
  scienceColumn,
  booksColumn,
} from './content'

const all = [
  ...facts,
  ...riddles,
  ...trueFalse,
  ...doubleColumn,
  ...emojiColumn,
  ...moviesColumn,
  ...geoColumn,
  ...scienceColumn,
  ...booksColumn,
]

const out: Record<string, string> = {}
for (const q of all) {
  // Только текст вопроса: эмодзи-подсказка лежит отдельным полем и читается как «эмодзи»
  out[q.id] = q.prompt.replace(/\s+/g, ' ').trim()
}

console.log(JSON.stringify(out, null, 1))

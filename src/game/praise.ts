/**
 * Персональные фразы похвалы.
 *
 * Игроков может быть до 13, поэтому фраз больше — 16. Каждому игроку
 * назначается своя фраза по его порядку в списке: соседи по кругу никогда
 * не получают одинаковую похвалу. Текст подставляется с именем игрока.
 */

/** 16 разных фраз; `{name}` заменяется на имя игрока. */
export const PRAISE_TEMPLATES = [
  'Молодчина, {name}!',
  'Моя умница, {name}!',
  'Красава, {name}!',
  'Ну ты голова, {name}!',
  'Блестяще, {name}!',
  'Вот это да, {name}!',
  'Умница и гений, {name}!',
  'Великолепно, {name}!',
  'Ты просто супер, {name}!',
  'Гордость команды, {name}!',
  'Как по учебнику, {name}!',
  'Точный ответ, {name}!',
  'Победа за тобой, {name}!',
  'Здорово придумано, {name}!',
  'Вот это знания, {name}!',
  'Так держать, {name}!',
] as const

export const PRAISE_COUNT = PRAISE_TEMPLATES.length

/**
 * Номер фразы для игрока по его месту в списке.
 * Пока игроков не больше, чем фраз (а их максимум 13), все получают
 * разные похвалы — у соседей по кругу фразы не совпадают.
 */
export function praiseIndexFor(playerIndex: number): number {
  const n = PRAISE_TEMPLATES.length
  return ((playerIndex % n) + n) % n
}

/** Готовая фраза для конкретного игрока. */
export function praiseFor(playerName: string, playerIndex: number): string {
  const tpl = PRAISE_TEMPLATES[praiseIndexFor(playerIndex)]
  return tpl.replace('{name}', playerName.trim())
}

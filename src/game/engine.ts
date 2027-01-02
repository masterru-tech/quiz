import type { ChaosId, ChaosOutcome, GameState, Player } from '../types'
import { ALL_CELL_IDS, MYSTERY_CELLS } from '../content'

/**
 * Версия формата сохранения. Поднята до 7: в v6 на 1000 стояла «Корона снимается»,
 * в v7 — «Компания решает» (голосование компании: −300 / +1000 / обнуление у всех),
 * а в «Рулетке судьбы» (700) появился исход «обнуление у всех».
 * Старые сохранения не должны смешиваться с новой механикой.
 */
export const STORAGE_VERSION = 7

/** Лимит игроков: от 2 до 13 человек. */
export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 13

export function uid(prefix = 'p'): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`
}

/** Нормализация ответа: регистр, «ё», знаки препинания. */
export function normalizeAnswer(s: string): string {
  return s
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^a-zа-я0-9\s-]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Совпадение введённого ответа с одним из допустимых. */
export function answerMatches(typed: string, answers: string[]): boolean {
  const t = normalizeAnswer(typed)
  if (!t) return false
  return answers.some((a) => {
    const n = normalizeAnswer(a)
    if (!n) return false
    return t === n || t.includes(n) || n.includes(t)
  })
}

export function createInitialState(players: Player[]): GameState {
  return {
    version: STORAGE_VERSION,
    phase: 'board',
    players,
    turn: 0,
    direction: 1,
    used: {},
    openedBy: {},
    current: null,
    log: [],
    createdAt: Date.now(),
    mysteryPlus: MYSTERY_CELLS[Math.random() < 0.5 ? 0 : 1].id,
  }
}

export function activePlayer(state: GameState): Player | undefined {
  return state.players[state.turn]
}

export function alivePlayers(state: GameState): Player[] {
  return state.players.filter((p) => !p.eliminated)
}

/** Следующий индекс с учётом направления хода и выбывших игроков. */
export function nextIndex(state: GameState, from = state.turn, dir: 1 | -1 = state.direction): number {
  const n = state.players.length
  if (n <= 1) return 0
  let i = from
  for (let step = 0; step < n; step++) {
    i = (i + dir + n) % n
    if (!state.players[i].eliminated) return i
  }
  return from
}

/** Передача хода. Если играть больше некому — финал. */
export function advanceTurn(state: GameState, dir: 1 | -1 = state.direction): GameState {
  if (alivePlayers(state).length <= 1) {
    return { ...state, phase: 'final', current: null }
  }
  return { ...state, turn: nextIndex(state, state.turn, dir), current: null, phase: 'board' }
}

export function allCellsUsed(state: GameState): boolean {
  return ALL_CELL_IDS.every((id) => state.used[id])
}

/** Исключение игрока из игры: ход передаётся корректно, механики пересчитываются. */
export function removePlayerFromState(state: GameState, playerId: string): GameState {
  const idx = state.players.findIndex((p) => p.id === playerId)
  if (idx < 0) return state
  const players = state.players.filter((p) => p.id !== playerId)
  if (players.length < 2) return state

  const n = players.length
  let turn = state.turn
  if (idx < state.turn) {
    // выбыл игрок из уже пройденной части круга — сдвигаем индекс
    turn = state.turn - 1
  } else if (idx === state.turn) {
    // выбыл активный игрок: при движении вправо на его место сдвигается следующий,
    // при реверсе — предыдущий
    turn = state.direction === 1 ? idx % n : (idx - 1 + n) % n
  }
  turn = ((turn % n) + n) % n

  // пропускаем выбывших
  let guard = 0
  while (players[turn].eliminated && guard < n) {
    turn = (turn + state.direction + n) % n
    guard++
  }
  if (players[turn].eliminated) {
    turn = Math.max(0, players.findIndex((p) => !p.eliminated))
  }
  return { ...state, players, turn }
}

export type ScoreDelta = { id: string; delta: number }

/** Применяет изменения балансов. */
export function applyDeltas(state: GameState, deltas: ScoreDelta[]): GameState {
  const map = new Map<string, number>()
  for (const d of deltas) map.set(d.id, (map.get(d.id) ?? 0) + d.delta)
  const players = state.players.map((p) => {
    const d = map.get(p.id) ?? 0
    return d ? { ...p, score: p.score + d } : p
  })
  return { ...state, players }
}

/** Закрывает ячейку поля. */
export function markCellUsed(state: GameState, cellId: string, playerId: string): GameState {
  return {
    ...state,
    used: { ...state.used, [cellId]: true },
    openedBy: { ...state.openedBy, [cellId]: playerId },
  }
}

export function roundNumber(state: GameState): number {
  return Object.keys(state.used).length
}

/** Самый бедный из остальных игроков (для «Налога на роскошь»). */
export function poorestOther(state: GameState, exceptId: string): Player | undefined {
  const others = state.players.filter((p) => p.id !== exceptId && !p.eliminated)
  if (!others.length) return undefined
  return others.reduce((a, b) => (b.score < a.score ? b : a))
}

/** Текущий лидер (для «Рулетки судьбы»). */
export function leaderOf(state: GameState): Player | undefined {
  const alive = alivePlayers(state)
  if (!alive.length) return undefined
  return alive.reduce((a, b) => (b.score > a.score ? b : a))
}

export type ChaosResult = {
  outcome: ChaosOutcome
  deltas: ScoreDelta[]
  /** Меняет ли событие направление хода. */
  reverse?: boolean
}

/**
 * Расчёт исхода события «Колеса хаоса».
 * Все суммы — по правилам из ТЗ.
 */
export function resolveChaos(
  state: GameState,
  chaos: ChaosId,
  actorId: string,
  opts: {
    coinPick?: 'heads' | 'tails'
    boxIndex?: number
    targetId?: string
    voteChoice?: 'minus' | 'plus' | 'zero'
  } = {},
): ChaosResult {
  const actor = state.players.find((p) => p.id === actorId)
  if (!actor) throw new Error('Нет активного игрока')
  const others = state.players.filter((p) => p.id !== actorId && !p.eliminated)

  switch (chaos) {
    case 'coin': {
      const side: 'heads' | 'tails' = Math.random() < 0.5 ? 'heads' : 'tails'
      const win = opts.coinPick === side
      const sideLabel = side === 'heads' ? 'Орёл' : 'Решка'
      return {
        outcome: {
          text: win ? 'Монетка на твоей стороне!' : 'Монетка не угадана',
          delta: win ? 200 : 0,
          detail: `Выпало: ${sideLabel}. ${win ? 'Плюс 200 очков!' : 'Очков нет.'}`,
          boxIndex: side === 'heads' ? 0 : 1,
        },
        deltas: win ? [{ id: actorId, delta: 200 }] : [],
      }
    }
    case 'tax': {
      if (actor.score > 1000) {
        const poor = poorestOther(state, actorId)
        if (!poor) {
          return {
            outcome: { text: 'Налог на роскошь', delta: 200, detail: 'Соперников нет, поэтому ты получаешь 200 очков из банка.' },
            deltas: [{ id: actorId, delta: 200 }],
          }
        }
        return {
          outcome: {
            text: 'Налог на роскошь',
            delta: -200,
            others: [{ id: poor.id, delta: 200 }],
            detail: `Баланс больше 1000: 200 очков уходят самому бедному игроку — ${poor.name}.`,
          },
          deltas: [
            { id: actorId, delta: -200 },
            { id: poor.id, delta: 200 },
          ],
        }
      }
      return {
        outcome: {
          text: 'Налог на роскошь',
          delta: 200,
          detail: 'Баланс меньше 1000: банк начисляет тебе 200 очков!',
        },
        deltas: [{ id: actorId, delta: 200 }],
      }
    }
    case 'reverse': {
      return {
        outcome: {
          text: 'Разворот хода',
          delta: -500,
          detail: 'Очередь развернулась в обратную сторону. Но за разворот придётся заплатить: минус 500 очков!',
        },
        deltas: [{ id: actorId, delta: -500 }],
        reverse: true,
      }
    }
    case 'hand': {
      const target = state.players.find((p) => p.id === opts.targetId && p.id !== actorId)
      if (!target) throw new Error('Не выбран соперник')
      const take = Math.max(0, Math.min(200, target.score))
      return {
        outcome: {
          text: `Рука из кустов: ${target.name}`,
          delta: take,
          others: [{ id: target.id, delta: -take }],
          detail:
            take >= 200
              ? `Ты забираешь 200 очков у игрока ${target.name}!`
              : `У ${target.name} нашлось только ${take} очков — забираешь всё!`,
        },
        deltas: [
          { id: actorId, delta: take },
          { id: target.id, delta: -take },
        ],
      }
    }
    case 'boxes': {
      // Какая шкатулка выигрышная — решает случай: игрок не может запомнить,
      // что «первая всегда с золотом».
      const idx = opts.boxIndex === 1 ? 1 : 0
      const winBox = Math.random() < 0.5 ? 0 : 1
      const win = idx === winBox
      const gain = win ? 500 : -250
      return {
        outcome: {
          text: win ? 'Шкатулка с золотом!' : 'Шкатулка со штрафом',
          delta: gain,
          detail: win ? 'Внутри было плюс 500 очков!' : 'Внутри был минус 250 очков.',
          boxIndex: idx,
        },
        deltas: [{ id: actorId, delta: gain }],
      }
    }
    case 'heist': {
      const deltas: ScoreDelta[] = [{ id: actorId, delta: 0 }]
      const othersDelta: { id: string; delta: number }[] = []
      let fund = 0
      for (const p of others) {
        const take = Math.max(0, Math.min(100, p.score))
        if (take > 0) {
          fund += take
          othersDelta.push({ id: p.id, delta: -take })
          deltas.push({ id: p.id, delta: -take })
        }
      }
      deltas[0] = { id: actorId, delta: fund }
      return {
        outcome: {
          text: 'Ограбление века',
          delta: fund,
          others: othersDelta,
          detail: `В общий призовой фонд ушло ${fund} очков — и все они достаются тебе!`,
        },
        deltas,
      }
    }
    case 'roulette': {
      const roll = Math.floor(Math.random() * 4)
      if (roll === 3) {
        // «Обнуление у всех»: рулетка сбрасывает очки всей компании в 0.
        const deltas: ScoreDelta[] = state.players
          .filter((p) => p.score !== 0)
          .map((p) => ({ id: p.id, delta: -p.score }))
        return {
          outcome: {
            text: 'Обнуление у всех!',
            delta: 0,
            detail: 'Рулетка судьбы обнулила очки всех игроков до 0!',
            zeroAll: true,
            boxIndex: 3,
          },
          deltas,
        }
      }
      if (roll === 0) {
        return {
          outcome: { text: 'Плюс 700 очков!', delta: 700, detail: 'Рулетка судьбы: +700 очков!', boxIndex: 0 },
          deltas: [{ id: actorId, delta: 700 }],
        }
      }
      if (roll === 1) {
        return {
          outcome: {
            text: 'Обнуление',
            delta: -actor.score,
            detail: 'Рулетка судьбы: обнуление активного игрока до 0!',
            zeroSelf: true,
            boxIndex: 1,
          },
          deltas: [{ id: actorId, delta: -actor.score }],
        }
      }
      const leader = leaderOf(state)
      if (!leader || leader.id === actorId) {
        return {
          outcome: {
            text: 'Ты и так лидер!',
            delta: 0,
            detail: 'Рулетка хотела поменять тебя с лидером, но лидер — это ты сам. Очки не меняются.',
            boxIndex: 2,
          },
          deltas: [],
        }
      }
      return {
        outcome: {
          text: `Обмен с ${leader.name}`,
          delta: leader.score - actor.score,
          others: [{ id: leader.id, delta: actor.score - leader.score }],
          detail: `Рулетка судьбы: очки игроков поменялись местами — ${actor.name} и ${leader.name} обменялись балансами!`,
          swapWithLeader: true,
          boxIndex: 2,
        },
        deltas: [
          { id: actorId, delta: leader.score - actor.score },
          { id: leader.id, delta: actor.score - leader.score },
        ],
      }
    }
    case 'pot': {
      // «Банк для всех»: банк открывается и одаривает всю компанию —
      // активному 100 очков, каждому сопернику по 50.
      const deltas: ScoreDelta[] = [{ id: actorId, delta: 100 }]
      for (const p of others) deltas.push({ id: p.id, delta: 50 })
      return {
        outcome: {
          text: 'Банк для всех',
          delta: 100,
          detail: `Банк открылся для всех: тебе 100 очков, а каждый из ${others.length} соперников получает по 50!`,
        },
        deltas,
      }
    }
    case 'vote': {
      // «Компания решает» (1000 очков): судьбу приза определяет голосование
      // всей компании — минус 300, плюс 1000 или обнуление у всех.
      const choice = opts.voteChoice
      if (choice === 'minus') {
        return {
          outcome: {
            text: 'Компания решила: минус 300!',
            delta: -300,
            detail: `${actor.name} получает минус 300 очков. Такое решение компании!`,
            boxIndex: 0,
          },
          deltas: [{ id: actorId, delta: -300 }],
        }
      }
      if (choice === 'plus') {
        return {
          outcome: {
            text: 'Компания решила: плюс 1000!',
            delta: 1000,
            detail: `${actor.name} получает плюс 1000 очков. Щедрое решение компании!`,
            boxIndex: 1,
          },
          deltas: [{ id: actorId, delta: 1000 }],
        }
      }
      if (choice === 'zero') {
        // Обнуление у всех: баланс каждого игрока сбрасывается в 0.
        const deltas: ScoreDelta[] = state.players
          .filter((p) => p.score !== 0)
          .map((p) => ({ id: p.id, delta: -p.score }))
        return {
          outcome: {
            text: 'Компания решила: обнуление у всех!',
            delta: 0,
            detail: 'Очки всех игроков сброшены в 0. Начинаем с чистого листа!',
            zeroAll: true,
            boxIndex: 2,
          },
          deltas,
        }
      }
      return { outcome: { text: 'Компания решает…', delta: 0, detail: '' }, deltas: [] }
    }
    case 'allin': {
      // Исход определяется заранее; выбор игрока обрабатывается отдельно
      return { outcome: { text: 'Ва-банк судьбы', delta: 0, detail: '' }, deltas: [] }
    }
    default:
      return { outcome: { text: '', delta: 0, detail: '' }, deltas: [] }
  }
}

export function scoreBoard(state: GameState): Player[] {
  return [...state.players].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, 'ru'))
}

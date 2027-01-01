import type { GameState, Player } from '../types'
import { STORAGE_VERSION, createInitialState, uid } from './engine'

const KEY = `familyquiz.state.v${STORAGE_VERSION}`

export type StoredState = {
  version: number
  state: GameState | null
  players: Player[]
}

export function loadState(): GameState | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as StoredState
    if (!parsed || parsed.version !== STORAGE_VERSION) return null
    if (!parsed.state) return null
    const s = parsed.state
    if (!Array.isArray(s.players) || s.players.length < 1) return null
    return s
  } catch {
    return null
  }
}

export function saveState(state: GameState): void {
  try {
    const payload: StoredState = { version: STORAGE_VERSION, state, players: state.players }
    localStorage.setItem(KEY, JSON.stringify(payload))
  } catch {
    /* приватный режим / переполнение — игра продолжает работать в памяти */
  }
}

export function clearState(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* noop */
  }
}

export function saveRoster(players: Player[]): void {
  try {
    localStorage.setItem(`${KEY}.roster`, JSON.stringify(players))
  } catch {
    /* noop */
  }
}

export function loadRoster(): Player[] | null {
  try {
    const raw = localStorage.getItem(`${KEY}.roster`)
    if (!raw) return null
    const arr = JSON.parse(raw) as Player[]
    if (!Array.isArray(arr) || !arr.length) return null
    return arr
  } catch {
    return null
  }
}

export function newPlayer(name: string): Player {
  return { id: uid('p'), name: name.trim(), score: 0 }
}

export { createInitialState }

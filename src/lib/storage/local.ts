import type { JournalEntry, Repositories, Settings } from './types'

const JOURNAL = 'pitchquant:journal:v1'
const CODES = 'pitchquant:codes:v1'
const SETTINGS = 'pitchquant:settings:v1'

function read<T>(key: string, fallback: T): T {
  const text = localStorage.getItem(key)
  if (!text) return fallback
  try {
    return JSON.parse(text) as T
  } catch {
    return fallback
  }
}

export const localRepositories: Repositories = {
  codes: {
    async list() {
      return read<Record<string, string>>(CODES, {}) ?? {}
    },
    async save(matchId, code) {
      const all = await this.list()
      if (code) all[matchId] = code
      else delete all[matchId]
      localStorage.setItem(CODES, JSON.stringify(all))
    },
  },
  journal: {
    async list() {
      const rows = read<JournalEntry[]>(JOURNAL, [])
      return Array.isArray(rows) ? rows : []
    },
    async save(entry) {
      const rows = await this.list()
      const i = rows.findIndex((r) => r.id === entry.id)
      localStorage.setItem(JOURNAL, JSON.stringify(i < 0 ? [...rows, entry] : rows.with(i, entry)))
    },
    async remove(id) {
      localStorage.setItem(JOURNAL, JSON.stringify((await this.list()).filter((r) => r.id !== id)))
    },
  },
  settings: {
    async load() {
      return read<Partial<Settings>>(SETTINGS, {})
    },
    async save(settings) {
      localStorage.setItem(SETTINGS, JSON.stringify(settings))
    },
  },
}

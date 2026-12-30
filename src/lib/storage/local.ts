import type { JournalEntry, Repositories, Settings, SlipMarks } from './types'

const JOURNAL = 'pitchquant:journal:v1'
const CODES = 'pitchquant:codes:v1'
const SLIPS = 'pitchquant:slips:v1'
/** Slips are made anew each day, one per league and color, so only the latest are kept. */
const SLIPS_KEPT = 120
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
  slips: {
    async load(id) {
      return read<Record<string, SlipMarks>>(SLIPS, {})[id] ?? { off: [], added: [] }
    },
    async save(id, marks) {
      const rest = Object.entries(read<Record<string, SlipMarks>>(SLIPS, {})).filter(([key]) => key !== id)
      localStorage.setItem(SLIPS, JSON.stringify(Object.fromEntries([...rest, [id, marks]].slice(-SLIPS_KEPT))))
    },
  },
  codes: {
    async list() {
      return read<Record<string, string>>(CODES, {}) ?? {}
    },
    async save(id, code) {
      const all = await this.list()
      if (code) all[id] = code
      else delete all[id]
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

import type { NbaState, TennisMemory } from './state'
import { writeJson } from './store'

const rows = (x: Record<string, unknown>) => `{\n${Object.entries(x).map(([k, v]) => `"${k}": ${JSON.stringify(v)}`).join(',\n')}\n}`
const round = (x: number) => Math.round(x * 1000) / 1000

export const writeNba = (s: NbaState) =>
  writeJson('nba', 'state.json', `{ "through": "${s.through}", "rated": ${JSON.stringify(s.rated)}, "boxes": ${JSON.stringify(s.boxes)},\n"ratings": { "average": ${round(s.ratings.average)}, "teams": ${rows(Object.fromEntries(Object.entries(s.ratings.teams).map(([k, t]) => [k, { off: round(t.off), def: round(t.def) }])))} },\n"teams": ${rows(s.teams)},\n"players": ${rows(s.players)} }\n`)
export const writeTennis = (s: TennisMemory) =>
  writeJson('tennis', 'state.json', `{ "through": "${s.through}", "rated": ${JSON.stringify(s.rated)},\n"players": ${rows(s.players)} }\n`)

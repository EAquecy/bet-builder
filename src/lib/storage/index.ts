import { localRepositories } from './local'
import type { Repositories } from './types'

/** Swap this line for a cloud implementation to add accounts and sync. */
export const repositories: Repositories = localRepositories

export * from './types'

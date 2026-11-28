import { en } from './locales/en'
import { fr } from './locales/fr'
import type { Language } from './languages'

/**
 * Every catalog, bundled: the first render already has its strings. English is the source and the fallback.
 * One entry per language of `LANGUAGES`: a language without its catalog fails tsc instead of falling back to English.
 */
export const resources = { en, fr } as const satisfies Record<Language, unknown>

export const defaultNS = 'common'
export const namespaces = Object.keys(en) as (keyof typeof en)[]

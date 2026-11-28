export const LANGUAGES = ['en', 'fr'] as const
export type Language = (typeof LANGUAGES)[number]

export const DEFAULT_LANGUAGE: Language = 'en'

/** Each language in its own name, as a picker shows it. */
export const LANGUAGE_LABELS: Record<Language, string> = {
  en: 'English',
  fr: 'Français',
}

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && (LANGUAGES as readonly string[]).includes(value)
}

/** The shipped language written as `tag`, ignoring case (`pt-br` finds `pt-BR`), or `null`. */
function shipped(tag: string): Language | null {
  const wanted = tag.toLowerCase()
  return LANGUAGES.find((language) => language.toLowerCase() === wanted) ?? null
}

/**
 * The first supported language among BCP 47 tags in order of preference. A tag matches its exact language first, so
 * a regional variant can ship on its own (`pt-BR` next to `pt`), then its base language (`en-GB` matches `en`).
 */
export function matchLanguage(tags: readonly string[]): Language | null {
  for (const tag of tags) {
    const match = shipped(tag) ?? shipped(tag.split('-')[0] ?? '')
    if (match) return match
  }
  return null
}

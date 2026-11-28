import i18next from 'i18next'
import { initReactI18next } from 'react-i18next'
import { DEFAULT_LANGUAGE, isLanguage, LANGUAGES, matchLanguage, type Language } from '@orbit/i18n/languages'
import { defaultNS, namespaces, resources } from '@orbit/i18n/resources'

import { storage } from '../storage'

export { LANGUAGE_LABELS, LANGUAGES, type Language } from '@orbit/i18n/languages'

const STORAGE_KEY = 'orbit.language'

/** The device's language, read through Hermes' `Intl`, which follows the system setting. */
function deviceLanguage(): Language | null {
  try {
    return matchLanguage([Intl.DateTimeFormat().resolvedOptions().locale])
  } catch {
    return null
  }
}

// Catalogs are bundled, so initialise synchronously with the device language: the first render already has its strings.
void i18next.use(initReactI18next).init({
  resources,
  lng: deviceLanguage() ?? DEFAULT_LANGUAGE,
  fallbackLng: DEFAULT_LANGUAGE,
  supportedLngs: LANGUAGES,
  defaultNS,
  ns: namespaces,
  initAsync: false,
  interpolation: { escapeValue: false },
  returnNull: false,
})

/** The language picked in Settings → Appearance, or `null` when Orbit follows the device (Automatic). */
let chosen: Language | null = null

/** The choice made in Settings → Appearance; `null` is Automatic. */
export function chosenLanguage(): Language | null {
  return chosen
}

/** The device's language when Orbit has it, else English: what Automatic uses. */
export function automaticLanguage(): Language {
  return deviceLanguage() ?? DEFAULT_LANGUAGE
}

/** Applies the choice made in Settings → Appearance, if any. Runs with `loadAppearance`, before the splash screen hides. */
export async function loadLanguage(): Promise<void> {
  const stored = await storage.get(STORAGE_KEY).catch(() => null)
  if (!isLanguage(stored)) return
  chosen = stored
  if (stored !== i18next.language) await i18next.changeLanguage(stored)
}

/** Switches the UI and remembers the choice on this device, like the appearance settings. */
export function setLanguage(language: Language) {
  chosen = language
  void storage.set(STORAGE_KEY, language).catch(() => {})
  void i18next.changeLanguage(language)
}

/** Forgets the choice: Orbit follows the device's language again (Automatic). */
export function followDeviceLanguage() {
  chosen = null
  void storage.remove(STORAGE_KEY).catch(() => {})
  void i18next.changeLanguage(automaticLanguage())
}

export const i18n = i18next

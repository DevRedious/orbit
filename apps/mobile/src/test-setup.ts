import i18next from 'i18next'
import { defaultNS, namespaces, resources } from '@orbit/i18n/resources'

// `bun test` preload (bunfig.toml). The app's `src/i18n` reads the device language and the secure store, which need
// React Native; tests start the same i18next instance in English instead, whatever the machine's language.
void i18next.init({
  resources,
  lng: 'en',
  fallbackLng: 'en',
  defaultNS,
  ns: namespaces,
  initAsync: false,
  interpolation: { escapeValue: false },
  returnNull: false,
})

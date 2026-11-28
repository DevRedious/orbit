# @orbit/i18n

The UI strings of Orbit, shared by the web app (`apps/web`) and the mobile app (`apps/mobile`). One key covers both
apps. English (`src/locales/en`) is the source and the fallback; every other language mirrors it.

- `src/languages.ts`: the shipped languages, their names in their own language, and the matching of browser or device
  language tags.
- `src/resources.ts`: every catalog, bundled, and the namespaces (one per top-level file of `en/`).
- `src/types.ts`: `Translation<T>`, the shape a translated file must have.
- `src/problem.ts`: the `errors` key of a server Problem Details `code` and `detail`.

Each app starts i18next with these catalogs (`apps/web/src/i18n`, `apps/mobile/src/i18n`), and `tsc` checks every
`t('…')` key against the English catalogs.

## Using a string

Add the English text to the right namespace in `src/locales/en/`, then the same key to every other language. In a
component, `useTranslation('<namespace>')`; in a module that is not a component, `i18n.t('<namespace>:<key>')` when
the function runs, never when the module loads (the language can change). Plurals use i18next's suffixes with a
`count` (`tasks_one`, `tasks_other`).

## Adding a language

Use the BCP 47 tag people's browsers and phones send: `de`, `es`, `ja`, or a regional variant such as `pt-BR` when
it needs its own catalog. Detection tries the exact tag first, then the base language (`de-AT` finds `de`).

1. **Catalog.** Copy `src/locales/en/` to `src/locales/<tag>/` and translate every value. Each file ends with
   `satisfies Translation<typeof source>`, as in `src/locales/fr/`, so a missing or invented key fails `tsc`. Keep
   every `{{placeholder}}` and `<tag>` of the English text.
2. **Plurals.** Give each `x_one` / `x_other` pair the forms the language needs (`x_few`, `x_many`, `x_two`,
   `x_zero`; see the CLDR plural rules). `Translation` and the tests accept them next to an `x_other` key only.
3. **Register it.** In `src/languages.ts`, add the tag to `LANGUAGES` and its own name to `LANGUAGE_LABELS`
   (`Deutsch`, `Español`, `日本語`). In `src/resources.ts`, import the catalog and add it to `resources`.
4. **Per-language assets.** `tsc` lists each one until it is set:
   - `apps/web/src/i18n/dateLocale.ts`: the date picker's locale (`react-day-picker/locale`).
   - `apps/web/src/features/docs/comments/dictionary.ts`: BlockNote's dictionary (`@blocknote/core/locales`).
   - `apps/mobile/src/components/docs/PageEditor.dom.tsx`: the same BlockNote dictionary for the mobile editor.
5. **Check.** `bun test src` here: same keys as English (plus extra plural forms), same placeholders, no empty
   string. Then `bunx tsc --noEmit -p .` in `apps/mobile` and `bunx tsc -b` in `apps/web`.

The language picker (Profile → Appearance on the web, Settings → Appearance on mobile) lists Automatic, then every
language in `LANGUAGES` in its own name. It stays hidden while only English ships.

Not handled yet: right-to-left languages (Arabic, Hebrew) also need the layout direction (`dir` on the web,
`I18nManager` on mobile).

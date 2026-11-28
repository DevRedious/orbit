/**
 * What the native page screen and the page editor (a DOM component, `components/docs/PageEditor.dom.tsx`) say to each
 * other: the toolbar's commands, the editor's formatting state, and the screen's answer to a collab problem. No React.
 */
import type { CollabProblem } from '@orbit/editor/collab/session'
import i18next from 'i18next'

export type InlineStyle = 'bold' | 'italic' | 'underline' | 'strike' | 'code'
export const INLINE_STYLES: readonly InlineStyle[] = ['bold', 'italic', 'underline', 'strike', 'code']

/** The block types the toolbar turns a block into, as BlockNote `type` + the props that tell them apart; `label` is a `docs:turnInto` key. */
export const BLOCK_KINDS = {
  paragraph: { label: 'text', type: 'paragraph' },
  heading1: { label: 'heading1', type: 'heading', props: { level: 1 } },
  heading2: { label: 'heading2', type: 'heading', props: { level: 2 } },
  heading3: { label: 'heading3', type: 'heading', props: { level: 3 } },
  bullet: { label: 'bulletedList', type: 'bulletListItem' },
  numbered: { label: 'numberedList', type: 'numberedListItem' },
  check: { label: 'todoList', type: 'checkListItem' },
  toggle: { label: 'toggleList', type: 'toggleListItem' },
  quote: { label: 'quote', type: 'quote' },
  code: { label: 'code', type: 'codeBlock' },
  callout: { label: 'callout', type: 'callout' },
} as const satisfies Record<string, { label: string; type: string; props?: Record<string, unknown> }>

export type BlockKind = keyof typeof BLOCK_KINDS

/** The toolbar's name of a block kind, in the UI language. */
export const blockLabel = (kind: BlockKind) => i18next.t(`docs:turnInto.${BLOCK_KINDS[kind].label}`)

/** The toolbar entry of a block; `null` for blocks it does not offer (images, tables, page cards…). */
export function blockKindOf(block: { type: string; props?: Record<string, unknown> }): BlockKind | null {
  for (const [kind, spec] of Object.entries(BLOCK_KINDS) as [BlockKind, (typeof BLOCK_KINDS)[BlockKind]][]) {
    if (spec.type !== block.type) continue
    const props: Record<string, unknown> = 'props' in spec ? spec.props : {}
    if (Object.entries(props).every(([name, value]) => block.props?.[name] === value)) return kind
  }
  return null
}

export type EditorCommand =
  | { type: 'style'; style: InlineStyle }
  | { type: 'block'; kind: BlockKind }
  | { type: 'indent' }
  | { type: 'outdent' }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'image'; url: string; name: string }
  | { type: 'divider' }
  | { type: 'blur' }

/** A command from the native side (it crosses the bridge as JSON); `null` when it is not one. */
export function parseCommand(value: unknown): EditorCommand | null {
  if (typeof value !== 'object' || value === null) return null
  const command = value as Record<string, unknown>
  switch (command.type) {
    case 'style':
      return INLINE_STYLES.includes(command.style as InlineStyle) ? { type: 'style', style: command.style as InlineStyle } : null
    case 'block':
      return typeof command.kind === 'string' && Object.hasOwn(BLOCK_KINDS, command.kind) ? { type: 'block', kind: command.kind as BlockKind } : null
    case 'image':
      return typeof command.url === 'string' && typeof command.name === 'string' ? { type: 'image', url: command.url, name: command.name } : null
    case 'indent':
    case 'outdent':
    case 'undo':
    case 'redo':
    case 'divider':
    case 'blur':
      return { type: command.type }
    default:
      return null
  }
}

/** The editor's selection, for the toolbar and for keeping the caret above the keyboard. */
export interface FormatState {
  focused: boolean
  styles: Record<InlineStyle, boolean>
  block: BlockKind | null
  canIndent: boolean
  canOutdent: boolean
  /** The caret's line in px from the top of the editor; `null` without a text selection. */
  caret: { top: number; bottom: number } | null
}

export const IDLE_FORMAT: FormatState = {
  focused: false,
  styles: { bold: false, italic: false, underline: false, strike: false, code: false },
  block: null,
  canIndent: false,
  canOutdent: false,
  caret: null,
}

/**
 * What the page screen does when the server closes the editor's socket for good:
 * - `notice`: shown above the page
 * - `refetch`: load the page again (epoch, lock, and access: a 401 there signs out)
 * - `reconnect`: open a new document once the page is loaded again
 * - `readOnly`: stop editing until the page is opened again
 * - `stop`: close the editor (the page is out of reach)
 */
export interface ProblemResponse {
  notice: string | null
  refetch: boolean
  reconnect: boolean
  readOnly: boolean
  stop: boolean
}

const quiet: ProblemResponse = { notice: null, refetch: false, reconnect: false, readOnly: false, stop: false }

/** `quiet` with a notice read in the UI language whenever it is shown. */
const noticed = (key: 'readOnly' | 'forbidden' | 'gone' | 'session' | 'tooLarge' | 'protocol', response: Omit<ProblemResponse, 'notice'>): ProblemResponse => ({
  ...response,
  get notice() {
    return i18next.t(`docs:mobile.problem.${key}`)
  },
})

export const PROBLEM_RESPONSES: Record<CollabProblem, ProblemResponse> = {
  // the server's document was reset (new epoch) or the page was locked or unlocked
  reset: { ...quiet, refetch: true, reconnect: true },
  'read-only': noticed('readOnly', { ...quiet, refetch: true, reconnect: true, readOnly: true }),
  forbidden: noticed('forbidden', { ...quiet, stop: true }),
  gone: noticed('gone', { ...quiet, refetch: true, stop: true }),
  session: noticed('session', { ...quiet, refetch: true, stop: true }),
  'too-large': noticed('tooLarge', { ...quiet, readOnly: true }),
  protocol: noticed('protocol', { ...quiet, readOnly: true }),
  // the session reconnects by itself
  'rate-limited': quiet,
}

/**
 * The page editor's own words: it runs in a web view, without the app's i18next, so the screen sends them in the UI
 * language. `rows_one` and `rows_other` keep `{{count}}`, which the editor formats in `language`.
 */
export interface PageEditorStrings {
  language: string
  untitled: string
  missingPage: string
  pageInTrash: string
  linkedView: string
  formula: string
  unknownUser: string
  loadingPage: string
  /** What an empty block shows while it has focus. */
  placeholders: { text: string; heading: string; list: string }
  rows_one: string
  rows_other: string
  database: { loading: string; trashed: string; missing: string; 'no-access': string; 'link-gone': string; failed: string }
}

/** `PageEditorStrings` in the current UI language. */
export function pageEditorStrings(): PageEditorStrings {
  return {
    language: i18next.language,
    untitled: i18next.t('common:untitled'),
    missingPage: i18next.t('docs:pageBlock.missing'),
    pageInTrash: i18next.t('docs:pageBlock.trashed'),
    linkedView: i18next.t('database:block.linkedView'),
    formula: i18next.t('docs:mobile.page.formula'),
    unknownUser: i18next.t('docs:mentions.unknownUser'),
    loadingPage: i18next.t('docs:mobile.page.loadingPage'),
    placeholders: { text: i18next.t('docs:mobile.page.placeholder'), heading: i18next.t('docs:editor.placeholders.heading'), list: i18next.t('docs:editor.placeholders.list') },
    // the templates, `{{count}}` left in: the editor fills it
    rows_one: i18next.t('docs:mobile.page.rows', { count: 1, skipInterpolation: true }),
    rows_other: i18next.t('docs:mobile.page.rows', { count: 2, skipInterpolation: true }),
    database: {
      loading: i18next.t('common:loadingText'),
      trashed: i18next.t('database:block.trashed'),
      missing: i18next.t('database:block.notFound'),
      'no-access': i18next.t('database:block.noAccess'),
      'link-gone': i18next.t('database:block.viewNotFound'),
      failed: i18next.t('docs:mobile.page.databaseLoadFailed'),
    },
  }
}

/** "1 row", "1,234 rows": a database card's row count with the strings of `PageEditorStrings`. */
export function rowCountText(strings: Pick<PageEditorStrings, 'language' | 'rows_one' | 'rows_other'>, count: number): string {
  const template = new Intl.PluralRules(strings.language).select(count) === 'one' ? strings.rows_one : strings.rows_other
  return template.replace('{{count}}', count.toLocaleString(strings.language))
}

const DOCS_LINK = /^\/docs\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:[?#].*)?$/i

/** The page id of an in-app `/docs/<uuid>` link (or the same on the Orbit server), else `null`. */
export function docsLinkPageId(href: string, server: string): string | null {
  const path = href.startsWith(server.replace(/\/+$/, '') + '/') ? href.slice(server.replace(/\/+$/, '').length) : href
  return DOCS_LINK.exec(path)?.[1]?.toLowerCase() ?? null
}

/**
 * A native action of the DOM editor that never settles once the editor is gone. Expo sends an action's result back
 * with `injectJavaScript` on the editor's web view; after that view unmounted (the page was left while a ticket or a
 * file was still loading) the send rejects with "Unable to find the 'DomWebView' view". Nobody waits for the result
 * any more, so it is dropped instead.
 */
export function whileMounted<Args extends unknown[], Result>(
  mounted: { readonly current: boolean },
  action: (...args: Args) => Promise<Result>,
): (...args: Args) => Promise<Result> {
  const never = new Promise<never>(() => {})
  return (...args) =>
    action(...args).then(
      (result) => (mounted.current ? result : never),
      (error: unknown) => (mounted.current ? Promise.reject(error) : never),
    )
}

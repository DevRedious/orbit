/**
 * The workspace imports (Notion and Obsidian into Docs; Asana, Linear and Trello into Tasks; Orbit into all three) over the SDK,
 * with the web's error sentences, report notes, and the pure tree logic of the "Choose pages" step. No React.
 */
import {
  cancelAsanaImport,
  cancelLinearImport,
  cancelNotionImport,
  cancelObsidianImport,
  cancelOrbitImport,
  cancelTrelloImport,
  createAsanaImport,
  createLinearImport,
  createNotionImport,
  createObsidianImport,
  createOrbitImport,
  createTrelloImport,
  getAsanaImport,
  getLinearImport,
  getNotionImport,
  getObsidianImport,
  getOrbitImport,
  getTrelloImport,
  listImportPeople,
  listAsanaImports,
  listLinearImports,
  listNotionImports,
  listObsidianImports,
  listOrbitImports,
  listTrelloImports,
  startAsanaImport,
  startLinearImport,
  startNotionImport,
  startObsidianImport,
  startOrbitImport,
  startTrelloImport,
  updateImportPerson,
  uploadOrbitImport,
} from '@orbit/api/generated/sdk.gen'
import { notionDatabaseNotes } from '@orbit/database/notionImport'
import type {
  AsanaImport,
  CreateTrelloImportBody,
  ImportPerson,
  ImportSource,
  LinearImport,
  NotionImport,
  NotionImportDestination,
  NotionImportStatus,
  ObsidianImport,
  ObsidianSkippedFiles,
  OrbitImport,
  StartAsanaImportBody,
  StartLinearImportBody,
  StartNotionImportBody,
  StartObsidianImportBody,
  StartOrbitImportBody,
  StartTrelloImportBody,
  TrelloImport,
} from '@orbit/api/generated/types.gen'
import { orbitImportProblemMessage } from '@orbit/api/orbitImports'
import { ApiProblem } from '@orbit/api/problem'
import i18next from 'i18next'

import type { OrbitClient, PageSummary, Teamspace } from './orbit'

export type ImportKind = 'notion' | 'obsidian' | 'asana' | 'linear' | 'trello' | 'orbit'

interface Records {
  notion: NotionImport
  obsidian: ObsidianImport
  asana: AsanaImport
  linear: LinearImport
  trello: TrelloImport
  orbit: OrbitImport
}
interface StartBodies {
  notion: StartNotionImportBody
  obsidian: StartObsidianImportBody
  asana: StartAsanaImportBody
  linear: StartLinearImportBody
  trello: StartTrelloImportBody
  orbit: StartOrbitImportBody
}

export type ImportRecord<K extends ImportKind> = Records[K]
export type ImportTree<K extends ImportKind> = NonNullable<Records[K]['tree']>
export type StartBody<K extends ImportKind> = StartBodies[K]
/** Every import goes through the same states. */
export type ImportStatus = NotionImportStatus

/** How often an import that is still working is polled (the list: twice as long). */
export const IMPORT_POLL_MS = 2000

export const importKeys = {
  list: (workspaceId: string, kind: ImportKind) => ['imports', workspaceId, kind] as const,
  detail: (workspaceId: string, kind: ImportKind, id: string) => ['imports', workspaceId, kind, id] as const,
  tree: (workspaceId: string, kind: ImportKind, id: string) => ['imports', workspaceId, kind, id, 'tree'] as const,
  people: (workspaceId: string) => ['imports', workspaceId, 'people'] as const,
}

/** Into Docs (pages) or into Tasks (projects). */
export const docsImport = (kind: ImportKind) => kind === 'notion' || kind === 'obsidian'

// The SDK's six families have the same shape; one loose signature serves them all, typed again per kind below.
type Call = (options: { client: OrbitClient; path: Record<string, string>; query?: { include: 'tree' }; body?: unknown; throwOnError: true }) => Promise<{ data: unknown }>
interface Calls {
  list: Call
  get: Call
  start: Call
  cancel: Call
}
const SDK = {
  notion: { list: listNotionImports, get: getNotionImport, start: startNotionImport, cancel: cancelNotionImport },
  obsidian: { list: listObsidianImports, get: getObsidianImport, start: startObsidianImport, cancel: cancelObsidianImport },
  asana: { list: listAsanaImports, get: getAsanaImport, start: startAsanaImport, cancel: cancelAsanaImport },
  linear: { list: listLinearImports, get: getLinearImport, start: startLinearImport, cancel: cancelLinearImport },
  trello: { list: listTrelloImports, get: getTrelloImport, start: startTrelloImport, cancel: cancelTrelloImport },
  // the Orbit list is `{ imports }`, not `{ items }`
  orbit: {
    list: async (options: Parameters<typeof listOrbitImports<true>>[0]) => ({ data: { items: (await listOrbitImports(options)).data.imports } }),
    get: getOrbitImport,
    start: startOrbitImport,
    cancel: cancelOrbitImport,
  },
} as unknown as Record<ImportKind, Calls>

const importPath = (workspaceId: string, importId: string) => ({ workspace_id: workspaceId, import_id: importId })

/** The member's 20 most recent imports of this kind in the workspace (without trees). */
export async function listImports<K extends ImportKind>(client: OrbitClient, kind: K, workspaceId: string): Promise<ImportRecord<K>[]> {
  const { data } = await SDK[kind].list({ client, path: { workspace_id: workspaceId }, throwOnError: true })
  return (data as { items: ImportRecord<K>[] }).items
}

export async function getImport<K extends ImportKind>(client: OrbitClient, kind: K, workspaceId: string, importId: string): Promise<ImportRecord<K>> {
  return (await SDK[kind].get({ client, path: importPath(workspaceId, importId), throwOnError: true })).data as ImportRecord<K>
}

/** The scan tree of a `ready` import (`?include=tree`); it does not change any more. */
export async function getImportTree<K extends ImportKind>(client: OrbitClient, kind: K, workspaceId: string, importId: string): Promise<ImportTree<K> | null> {
  const { data } = await SDK[kind].get({ client, path: importPath(workspaceId, importId), query: { include: 'tree' }, throwOnError: true })
  return (data as ImportRecord<K>).tree as ImportTree<K> | null
}

export async function startImport<K extends ImportKind>(client: OrbitClient, kind: K, workspaceId: string, importId: string, body: StartBody<K>): Promise<ImportRecord<K>> {
  return (await SDK[kind].start({ client, path: importPath(workspaceId, importId), body, throwOnError: true })).data as ImportRecord<K>
}

export async function cancelImport<K extends ImportKind>(client: OrbitClient, kind: K, workspaceId: string, importId: string): Promise<ImportRecord<K>> {
  return (await SDK[kind].cancel({ client, path: importPath(workspaceId, importId), throwOnError: true })).data as ImportRecord<K>
}

export type { ImportPerson }

export const IMPORT_SOURCE_NAMES: Record<ImportSource, string> = { asana: 'Asana', linear: 'Linear', trello: 'Trello' }

/** People that Asana, Linear and Trello imports could not assign (no member had their email). Admins only. */
export async function listPeople(client: OrbitClient, workspaceId: string): Promise<ImportPerson[]> {
  return (await listImportPeople({ client, path: { workspace_id: workspaceId }, throwOnError: true })).data.items
}

/** Gives all tasks of a person to a member (`null` takes them off again). */
export async function mapPerson(client: OrbitClient, workspaceId: string, personId: string, userId: string | null): Promise<ImportPerson> {
  return (await updateImportPerson({ client, path: { workspace_id: workspaceId, person_id: personId }, body: { user_id: userId }, throwOnError: true })).data
}

// The token is sent once and never kept: these are plain calls, not mutations (whose state keeps the variables).

export async function createNotion(client: OrbitClient, workspaceId: string, token: string): Promise<NotionImport> {
  return (await createNotionImport({ client, path: { workspace_id: workspaceId }, body: { token }, throwOnError: true })).data
}

export async function createAsana(client: OrbitClient, workspaceId: string, token: string): Promise<AsanaImport> {
  return (await createAsanaImport({ client, path: { workspace_id: workspaceId }, body: { token }, throwOnError: true })).data
}

export async function createLinear(client: OrbitClient, workspaceId: string, key: string): Promise<LinearImport> {
  return (await createLinearImport({ client, path: { workspace_id: workspaceId }, body: { token: key }, throwOnError: true })).data
}

export async function createTrello(client: OrbitClient, workspaceId: string, credentials: CreateTrelloImportBody): Promise<TrelloImport> {
  return (await createTrelloImport({ client, path: { workspace_id: workspaceId }, body: credentials, throwOnError: true })).data
}

/** Uploads the vault zip as the `file` part under its own name (a bare Blob has none), and starts the scan. */
export async function uploadObsidian(client: OrbitClient, workspaceId: string, file: Blob, name: string, signal: AbortSignal): Promise<ObsidianImport> {
  const form = () => {
    const body = new FormData()
    body.append('file', file, name)
    return body
  }
  return (await createObsidianImport({ client, path: { workspace_id: workspaceId }, body: { file }, bodySerializer: form, signal, throwOnError: true })).data
}

/** Uploads an Orbit export zip as the `file` part under its own name, and starts reading it. */
export async function uploadOrbit(client: OrbitClient, workspaceId: string, file: Blob, name: string, signal: AbortSignal): Promise<OrbitImport> {
  const form = () => {
    const body = new FormData()
    body.append('file', file, name)
    return body
  }
  return (await uploadOrbitImport({ client, path: { workspace_id: workspaceId }, body: { file }, bodySerializer: form, signal, throwOnError: true })).data
}

export async function createOrbit(client: OrbitClient, workspaceId: string, url: string, token: string): Promise<OrbitImport> {
  return (await createOrbitImport({ client, path: { workspace_id: workspaceId }, body: { url, token }, throwOnError: true })).data
}

/** A job is working on it: poll. */
export function isActiveImport(status: ImportStatus | undefined): boolean {
  return status === 'scanning' || status === 'queued' || status === 'importing'
}

/** Nothing will change any more. */
export function isFinalImport(status: ImportStatus | undefined): boolean {
  return status === 'completed' || status === 'failed' || status === 'cancelled' || status === 'expired'
}

export const isImportInProgress = (error: unknown) => error instanceof ApiProblem && error.code === 'import_in_progress'
export const isImportMissing = (error: unknown) => error instanceof ApiProblem && error.status === 404

/** The status badge's label. */
export const importStatusLabel = (status: ImportStatus) => i18next.t(`tasks:import.common.status.${status}`)

/** The web's badge variant of a status. */
export function importStatusTone(status: ImportStatus): 'primary' | 'secondary' | 'destructive' | 'outline' {
  if (status === 'failed') return 'destructive'
  if (status === 'completed') return 'secondary'
  if (isActiveImport(status) || status === 'ready') return 'primary'
  return 'outline'
}

export function importHeadline(status: ImportStatus): string {
  return i18next.t(`tasks:import.common.headline.${status === 'completed' || status === 'failed' || status === 'cancelled' ? status : 'expired'}`)
}

const SOURCE: Record<ImportKind, string> = { notion: 'Notion', obsidian: 'Obsidian', asana: 'Asana', linear: 'Linear', trello: 'Trello', orbit: 'Orbit' }

/** A user-facing sentence for a failed import request, as each web import page words it. */
export function importErrorMessage(kind: ImportKind, error: unknown): string {
  if (error instanceof ApiProblem) {
    const orbit = kind === 'orbit' ? orbitImportProblemMessage(error.code) : null
    if (orbit) return ORBIT_PROBLEMS[error.code]?.() ?? orbit
    const provider = SOURCE[kind]
    switch (error.code) {
      case 'app_key_missing':
        return i18next.t('tasks:import.common.errors.appKeyMissing', { provider })
      case 'import_in_progress':
        return i18next.t('tasks:import.common.errors.inProgress')
      case `${kind}_unavailable`:
        return i18next.t('tasks:import.common.errors.unavailable', { provider })
      case `${kind}_import_state_conflict`:
        return i18next.t('tasks:import.common.errors.stateConflict')
      case `${kind}_import_not_found`:
        return i18next.t('tasks:import.common.errors.notFound')
      case 'notion_token_invalid':
        return i18next.t('docs:notionImport.errors.tokenInvalid')
      case 'notion_import_too_large':
        return i18next.t('docs:notionImport.errors.tooLarge')
      case 'obsidian_archive_too_large':
        return i18next.t('docs:obsidianImport.errors.archiveTooLarge')
      case 'obsidian_archive_invalid':
        return i18next.t('docs:obsidianImport.errors.archiveInvalid')
      case 'obsidian_import_too_large':
        return i18next.t('docs:obsidianImport.errors.tooLarge')
      case 'asana_token_invalid':
        return i18next.t('tasks:import.asana.tokenInvalid')
      case 'linear_token_invalid':
        return i18next.t('tasks:import.linear.keyInvalid')
      // the detail carries Trello's own reason (invalid key, expired token…)
      case 'trello_key_invalid':
        return error.detail || i18next.t('tasks:import.trello.keyInvalid')
      case 'trello_token_invalid':
        return error.detail || i18next.t('tasks:import.trello.tokenInvalid')
      case 'page_not_found':
        return i18next.t('docs:notionImport.errors.pageNotFound')
      case 'teamspace_not_found':
        return i18next.t('docs:notionImport.errors.teamspaceNotFound')
    }
    if ((kind === 'obsidian' || kind === 'orbit') && error.status === 413) return i18next.t('docs:obsidianImport.errors.uploadTooLarge')
    if (error.status === 422) return i18next.t('tasks:import.common.errors.invalid')
  }
  if ((kind === 'obsidian' || kind === 'orbit') && error instanceof TypeError) return i18next.t('docs:obsidianImport.errors.unreachable')
  return i18next.t('tasks:import.common.errors.generic')
}

/** The Orbit importer's problem sentences (`orbitImportProblemMessage`, which stays English), translated. */
const ORBIT_PROBLEMS: Partial<Record<string, () => string>> = {
  app_key_missing: () => i18next.t('settings:importMobile.orbit.errors.appKeyMissing'),
  orbit_url_invalid: () => i18next.t('settings:importMobile.orbit.errors.urlInvalid'),
  orbit_token_invalid: () => i18next.t('settings:importMobile.orbit.errors.tokenInvalid'),
  orbit_scope_missing: () => i18next.t('settings:importMobile.orbit.errors.scopeMissing'),
  orbit_unreachable: () => i18next.t('settings:importMobile.orbit.errors.unreachable'),
  orbit_export_too_large: () => i18next.t('settings:importMobile.orbit.errors.exportTooLarge'),
  orbit_format_unsupported: () => i18next.t('settings:importMobile.orbit.errors.formatUnsupported'),
  import_in_progress: () => i18next.t('tasks:import.common.errors.inProgress'),
  orbit_import_state_conflict: () => i18next.t('tasks:import.common.errors.stateConflict'),
  forbidden: () => i18next.t('settings:importMobile.orbit.errors.forbidden'),
}

/** What the waiting step of an Orbit import says while it is `scanning` (`orbitImportPhaseText`, translated). */
export function orbitImportPhase(item: Pick<OrbitImport, 'phase'>): { headline: string; text: string } {
  switch (item.phase) {
    case 'exporting':
      return { headline: i18next.t('settings:importMobile.orbit.phase.exporting'), text: i18next.t('settings:importMobile.orbit.phase.exportingText') }
    case 'downloading':
      return { headline: i18next.t('settings:importMobile.orbit.phase.downloading'), text: i18next.t('settings:importMobile.orbit.phase.downloadingText') }
    default:
      return { headline: i18next.t('settings:importMobile.orbit.phase.reading'), text: i18next.t('settings:importMobile.orbit.phase.readingText') }
  }
}

/** Which Trello field an error belongs to (shown under it), or null. */
export function trelloCredentialField(error: unknown): 'key' | 'token' | null {
  if (!(error instanceof ApiProblem)) return null
  if (error.code === 'trello_key_invalid') return 'key'
  if (error.code === 'trello_token_invalid') return 'token'
  return null
}

/** Trello's authorization page for a read-only token that expires in a day, for the given API key. */
export const trelloTokenUrl = (key: string) =>
  `https://trello.com/1/authorize?expiration=1day&scope=read&response_type=token&name=Orbit&key=${encodeURIComponent(key)}`

const SKIPPED_KINDS: readonly (keyof ObsidianSkippedFiles)[] = ['system', 'canvas', 'csv', 'unreferenced', 'too_large', 'duplicates']

/** The skipped files as "2 canvases" parts (zero counts left out) and their total. */
export function skippedSummary(skipped: ObsidianSkippedFiles): { total: number; parts: string[] } {
  const entries = SKIPPED_KINDS.filter((kind) => skipped[kind] > 0)
  return {
    total: entries.reduce((sum, kind) => sum + skipped[kind], 0),
    parts: entries.map((kind) => i18next.t(`docs:obsidianImport.skipped.${kind}`, { count: skipped[kind] })),
  }
}

/** Kinds with a count, most first: "toggle (3), embed (1)". */
export function countList(map: Record<string, number>): string {
  return Object.entries(map)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([kind, count]) => `${kind.replaceAll('_', ' ')} (${count})`)
    .join(', ')
}

/** The conversion notes of a finished import, in the web's words. */
export function importNotes<K extends ImportKind>(kind: K, item: ImportRecord<K>): string[] {
  const notes: string[] = []
  const push = (count: number, text: string) => {
    if (count > 0) notes.push(text)
  }
  if (kind === 'notion') {
    const report = (item as NotionImport).report
    if (!report) return notes
    push(report.missing_files, i18next.t('docs:notionImport.noteMissingFiles', { count: report.missing_files }))
    push(report.unresolved_page_links, i18next.t('docs:notionImport.noteUnresolvedLinks', { count: report.unresolved_page_links }))
    push(report.truncated_blocks, i18next.t('docs:notionImport.noteTruncatedBlocks', { count: report.truncated_blocks }))
    push(report.previously_imported, i18next.t('docs:notionImport.notePreviouslyImported', { count: report.previously_imported }))
    push(report.unfilled_pages_trashed, i18next.t('docs:notionImport.noteUnfilledTrashed', { count: report.unfilled_pages_trashed }))
    // the shared database sentences stay English, as on the web
    notes.push(...notionDatabaseNotes(report).notes)
  } else if (kind === 'obsidian') {
    const report = (item as ObsidianImport).report
    if (!report) return notes
    const { missing_files: missing, unresolved_links: unresolved, truncated_blocks: truncated, unfilled_pages_trashed: trashed } = report
    push(missing, i18next.t('docs:obsidianImport.noteMissingFiles', { count: missing }))
    push(unresolved, i18next.t('docs:obsidianImport.noteUnresolvedLinks', { count: unresolved }))
    push(truncated, i18next.t('docs:obsidianImport.noteTruncatedBlocks', { count: truncated }))
    push(trashed, i18next.t('docs:obsidianImport.noteUnfilledTrashed', { count: trashed }))
  } else if (kind === 'asana') {
    const report = (item as AsanaImport).report
    if (!report) return notes
    push(report.dependencies_linked, i18next.t('tasks:import.asana.notes.dependencies', { count: report.dependencies_linked }))
    push(report.links_added, i18next.t('tasks:import.asana.notes.links', { count: report.links_added }))
    push(report.unmatched_assignees, i18next.t('tasks:import.asana.notes.unmatchedAssignees', { count: report.unmatched_assignees }))
    push(report.missing_files, i18next.t('tasks:import.asana.notes.missingFiles', { count: report.missing_files }))
    push(report.skipped_subtasks, i18next.t('tasks:import.asana.notes.skippedSubtasks', { count: report.skipped_subtasks }))
    push(report.time_entries_imported, i18next.t('tasks:import.asana.notes.timeEntriesImported', { count: report.time_entries_imported }))
    push(report.skipped_time_entries, i18next.t('tasks:import.asana.notes.skippedTimeEntries', { count: report.skipped_time_entries }))
  } else if (kind === 'linear') {
    const report = (item as LinearImport).report
    if (!report) return notes
    push(report.relations_linked, i18next.t('tasks:import.linear.notes.relationsLinked', { count: report.relations_linked }))
    push(report.relations_skipped, i18next.t('tasks:import.linear.notes.relationsSkipped', { count: report.relations_skipped }))
    push(report.links_added, i18next.t('tasks:import.linear.notes.links', { count: report.links_added }))
    push(report.unmatched_assignees, i18next.t('tasks:import.linear.notes.unmatchedAssignees', { count: report.unmatched_assignees }))
    push(report.missing_files, i18next.t('tasks:import.linear.notes.missingFiles', { count: report.missing_files }))
    push(report.detached_sub_issues, i18next.t('tasks:import.linear.notes.detachedSubIssues', { count: report.detached_sub_issues }))
  } else if (kind === 'orbit') {
    const report = (item as OrbitImport).report
    if (!report) return notes
    push(report.skipped_existing, i18next.t('settings:orbitImport.result.skipped', { count: report.skipped_existing }))
  } else {
    const report = (item as TrelloImport).report
    if (!report) return notes
    push(report.checklists_added, i18next.t('tasks:import.trello.notes.checklists', { count: report.checklists_added }))
    push(report.links_added, i18next.t('tasks:import.trello.notes.links', { count: report.links_added }))
    push(report.unmatched_members, i18next.t('tasks:import.trello.notes.unmatchedMembers', { count: report.unmatched_members }))
    push(report.archived_lists_skipped, i18next.t('tasks:import.trello.notes.archivedLists', { count: report.archived_lists_skipped }))
    push(report.archived_cards_skipped, i18next.t('tasks:import.trello.notes.archivedCards', { count: report.archived_cards_skipped }))
    push(report.refused_files, i18next.t('tasks:import.trello.notes.refusedFiles', { count: report.refused_files }))
    push(report.missing_files, i18next.t('tasks:import.trello.notes.missingFiles', { count: report.missing_files }))
  }
  return notes
}

// Docs destination: a space (a teamspace or Private), optionally inside one of its pages.

export type SpaceKey = 'private' | `teamspace:${string}`
export const PRIVATE_SPACE: SpaceKey = 'private'
/** The "Inside page" value for the space's top level. */
export const TOP_LEVEL = '__top__'

export const teamspaceSpace = (teamspaceId: string): SpaceKey => `teamspace:${teamspaceId}`
const spaceOf = (page: PageSummary): SpaceKey => (page.private || !page.teamspace_id ? PRIVATE_SPACE : teamspaceSpace(page.teamspace_id))
const byPosition = (a: PageSummary, b: PageSummary) => a.position - b.position || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

/** The `destination` body of a Docs import's start. */
export type DestinationBody = { parent_page_id: string } | { teamspace_id: string } | { private: true }

export function spaceBody(space: SpaceKey): { teamspace_id: string } | { private: true } {
  return space === PRIVATE_SPACE ? { private: true } : { teamspace_id: space.slice('teamspace:'.length) }
}

/** Where new root pages go by default: the teamspace flagged `is_default`, else the first by position. */
export function defaultTeamspace(teamspaces: readonly Teamspace[] | undefined): Teamspace | null {
  if (!teamspaces?.length) return null
  return teamspaces.find((teamspace) => teamspace.is_default) ?? [...teamspaces].sort((a, b) => a.position - b.position)[0]
}

/** Pages of one space in tree order, with their depth (the "Inside page" options). */
export function spacePages(pages: readonly PageSummary[], space: SpaceKey): { page: PageSummary; depth: number }[] {
  const out: { page: PageSummary; depth: number }[] = []
  const walk = (list: PageSummary[], depth: number) => {
    for (const page of list) {
      out.push({ page, depth })
      walk(pages.filter((child) => child.parent_id === page.id).sort(byPosition), depth + 1)
    }
  }
  walk(pages.filter((page) => page.parent_id === null && spaceOf(page) === space).sort(byPosition), 0)
  return out
}

/** Where an import's pages went, for the summary ("General", "Private", or "Inside “Roadmap”"). */
export function destinationLabel(destination: NotionImportDestination | null, teamspaces: readonly Teamspace[] | undefined, pages: readonly PageSummary[] | undefined): string | null {
  if (!destination) return null
  if (destination.parent_page_id) {
    const page = pages?.find((item) => item.id === destination.parent_page_id)
    return page ? i18next.t('docs:notionImport.destinationInside', { title: page.title.trim() || i18next.t('common:untitled') }) : i18next.t('docs:notionImport.destinationInsidePage')
  }
  if (destination.private) return i18next.t('docs:space.private')
  return teamspaces?.find((teamspace) => teamspace.id === destination.teamspace_id)?.name ?? i18next.t('docs:space.teamspace')
}

// The tri-state tree of the Docs imports' "Choose pages" step (the web's `docs/import/selection.ts`). A checked node
// always means "this node and everything under it", so the selected set stays closed under descendants.

export interface TreeNode {
  title: string
}

export interface SelectionTree<T extends TreeNode = TreeNode> {
  /** Node ids in tree order (parents before children). */
  ids: string[]
  byId: Map<string, T>
  /** Child ids per parent id; `null` holds the roots (no parent, or a parent missing from the list). */
  children: Map<string | null, string[]>
  parents: Map<string, string | null>
}

export type CheckState = 'checked' | 'unchecked' | 'indeterminate'

export function buildSelectionTree<T extends TreeNode>(nodes: readonly T[], identify: (node: T) => readonly [id: string, parentId: string | null]): SelectionTree<T> {
  const byId = new Map<string, T>()
  const declared = new Map<string, string | null>()
  for (const node of nodes) {
    const [id, parentId] = identify(node)
    if (byId.has(id)) continue
    byId.set(id, node)
    declared.set(id, parentId)
  }
  const children = new Map<string | null, string[]>()
  const parents = new Map<string, string | null>()
  for (const [id, parentId] of declared) {
    const parent = parentId !== null && parentId !== id && byId.has(parentId) ? parentId : null
    parents.set(id, parent)
    const list = children.get(parent)
    if (list) list.push(id)
    else children.set(parent, [id])
  }
  return { ids: [...byId.keys()], byId, children, parents }
}

const childIds = (tree: SelectionTree, id: string | null) => tree.children.get(id) ?? []

function subtreeIds(tree: SelectionTree, id: string): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  const stack = [id]
  while (stack.length > 0) {
    const current = stack.pop()!
    if (seen.has(current) || !tree.byId.has(current)) continue
    seen.add(current)
    out.push(current)
    const kids = childIds(tree, current)
    for (let index = kids.length - 1; index >= 0; index -= 1) stack.push(kids[index])
  }
  return out
}

function ancestorIds(tree: SelectionTree, id: string): string[] {
  const out: string[] = []
  const seen = new Set<string>([id])
  let parent = tree.parents.get(id) ?? null
  while (parent !== null && !seen.has(parent)) {
    seen.add(parent)
    out.push(parent)
    parent = tree.parents.get(parent) ?? null
  }
  return out
}

export const selectAll = (tree: SelectionTree) => new Set(tree.byId.keys())

/** Checks `id` with its subtree, or (when it is already checked) unchecks its subtree and its ancestors. */
export function toggleNode(tree: SelectionTree, selected: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(selected)
  if (!tree.byId.has(id)) return next
  if (selected.has(id)) {
    for (const item of subtreeIds(tree, id)) next.delete(item)
    for (const item of ancestorIds(tree, id)) next.delete(item)
  } else {
    for (const item of subtreeIds(tree, id)) next.add(item)
  }
  return next
}

/** Checked, indeterminate (something below is selected) or unchecked, for every node in one bottom-up pass. */
export function checkStates(tree: SelectionTree, selected: ReadonlySet<string>): Map<string, CheckState> {
  const states = new Map<string, CheckState>()
  const anyBelow = new Map<string, boolean>()
  for (let index = tree.ids.length - 1; index >= 0; index -= 1) {
    const id = tree.ids[index]
    const below = childIds(tree, id).some((child) => selected.has(child) || anyBelow.get(child) === true)
    anyBelow.set(id, below)
    states.set(id, selected.has(id) ? 'checked' : below ? 'indeterminate' : 'unchecked')
  }
  return states
}

export function selectedCount(tree: SelectionTree, selected: ReadonlySet<string>): number {
  let count = 0
  for (const id of tree.byId.keys()) if (selected.has(id)) count += 1
  return count
}

/** What `start` imports: `{ all: true }` when every node is checked, else the minimal roots; null when empty. */
export function importSelection(tree: SelectionTree, selected: ReadonlySet<string>): { all: true } | { roots: string[] } | null {
  const count = selectedCount(tree, selected)
  if (count === 0) return null
  if (count === tree.byId.size) return { all: true }
  return {
    roots: tree.ids.filter((id) => {
      if (!selected.has(id)) return false
      const parent = tree.parents.get(id) ?? null
      return parent === null || !selected.has(parent)
    }),
  }
}

export interface VisibleRow<T extends TreeNode = TreeNode> {
  id: string
  node: T
  depth: number
  hasChildren: boolean
  expanded: boolean
  /** The row's title matches the filter. */
  match: boolean
}

export const nodeTitle = (node: TreeNode) => (node.title.trim() ? node.title : i18next.t('common:untitled'))

/** Without a query: roots plus the children of expanded nodes. With one: the matches and their ancestors, opened. */
export function visibleRows<T extends TreeNode>(tree: SelectionTree<T>, expanded: ReadonlySet<string>, query = ''): VisibleRow<T>[] {
  const needle = query.trim().toLowerCase()
  const rows: VisibleRow<T>[] = []
  if (!needle) {
    const walk = (parent: string | null, depth: number, seen: Set<string>) => {
      for (const id of childIds(tree, parent)) {
        if (seen.has(id)) continue
        seen.add(id)
        const hasChildren = childIds(tree, id).length > 0
        const open = hasChildren && expanded.has(id)
        rows.push({ id, node: tree.byId.get(id)!, depth, hasChildren, expanded: open, match: false })
        if (open) walk(id, depth + 1, seen)
      }
    }
    walk(null, 0, new Set())
    return rows
  }
  const matches = new Set<string>()
  const shown = new Set<string>()
  for (const [id, node] of tree.byId) {
    if (!nodeTitle(node).toLowerCase().includes(needle)) continue
    matches.add(id)
    shown.add(id)
    for (const ancestor of ancestorIds(tree, id)) shown.add(ancestor)
  }
  const walk = (parent: string | null, depth: number) => {
    for (const id of childIds(tree, parent)) {
      if (!shown.has(id)) continue
      shown.delete(id)
      const kids = childIds(tree, id)
      rows.push({ id, node: tree.byId.get(id)!, depth, hasChildren: kids.length > 0, expanded: kids.some((child) => shown.has(child)), match: matches.has(id) })
      walk(id, depth + 1)
    }
  }
  walk(null, 0)
  return rows
}


/** What the progress step of a running import shows. */
export interface ImportProgressView {
  label: string
  /** 1–4 while a stage runs, else null. */
  step: number | null
  done: number
  total: number
  detail: string
}

const count = (value: number) => value.toLocaleString(i18next.language)

/** The web's `linearImportProgress`: each stage of a queued or importing Linear import with its own count. */
export function linearImportProgress(item: LinearImport): ImportProgressView {
  const { done, total, failed, expected, read, created, stage } = item.progress
  const imported = i18next.t('tasks:import.linear.detail.imported', { done: count(done), total: count(total) })
  if (item.status === 'queued') return { label: i18next.t('tasks:import.common.waiting'), step: null, done: 0, total: 0, detail: '' }
  switch (stage) {
    case 'reading':
      return {
        label: i18next.t('tasks:import.linear.stage.reading'),
        step: 1,
        done: read,
        total: Math.max(expected, read),
        detail:
          done > 0
            ? i18next.t('tasks:import.linear.detail.readAndImported', { read: count(read), expected: count(expected), done: count(done) })
            : i18next.t('tasks:import.linear.detail.read', { read: count(read), expected: count(expected) }),
      }
    case 'creating':
      return { label: i18next.t('tasks:import.linear.stage.creating'), step: 2, done: created, total, detail: i18next.t('tasks:import.linear.detail.created', { created: count(created), total: count(total) }) }
    case 'details':
      return { label: i18next.t('tasks:import.linear.stage.details'), step: 3, done: done + failed, total, detail: imported }
    case 'linking':
      return { label: i18next.t('tasks:import.linear.stage.linking'), step: 4, done: done + failed, total, detail: imported }
    default:
      return { label: i18next.t('tasks:import.linear.stage.importing'), step: null, done: done + failed, total, detail: imported }
  }
}

/** The rate-limit notice while Linear makes the import wait, else null. */
export function linearRateLimitNotice(waitingUntil: string | null, now: number): string | null {
  const until = waitingUntil ? Date.parse(waitingUntil) : NaN
  if (!(until > now)) return null
  const minutes = Math.max(1, Math.ceil((until - now) / 60_000))
  const time = new Date(until).toLocaleTimeString(i18next.language, { hour: '2-digit', minute: '2-digit' })
  return i18next.t('tasks:import.linear.rateLimit', { time, minutes })
}

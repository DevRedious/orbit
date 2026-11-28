/** The workspace's GitHub App, API tokens and exports (the web's GitHub, API tokens and Export pages). No React. */
import { createApiToken, createWorkspaceExport, githubWorkspaceSettings, listApiTokens, listWorkspaceExports, revokeApiToken, saveGithubAppClient, startGithubManifest } from '@orbit/api/generated/sdk.gen'
import type { ApiTokenRecord, ApiTokenScope, GithubManifestStart, GithubWorkspaceSettings, IssuedApiToken, WorkspaceExport } from '@orbit/api/generated/types.gen'
import i18next from 'i18next'

import type { OrbitClient } from './orbit'

export const workspaceSettingsKeys = {
  github: (workspaceId: string) => ['github-workspace', workspaceId] as const,
  apiTokens: (workspaceId: string) => ['api-tokens', workspaceId] as const,
  exports: (workspaceId: string) => ['workspace-exports', workspaceId] as const,
}

export async function githubSettings(client: OrbitClient, workspaceId: string): Promise<GithubWorkspaceSettings> {
  return (await githubWorkspaceSettings({ client, path: { workspace_id: workspaceId }, throwOnError: true })).data
}

/** The GitHub form to post for a new App; a blank `organization` registers a personal App. */
export async function githubManifest(client: OrbitClient, workspaceId: string, organization: string): Promise<GithubManifestStart> {
  return (await startGithubManifest({ client, path: { workspace_id: workspaceId }, body: { organization: organization || null }, throwOnError: true })).data
}

/** Upgrades an app from before PR review in place with the OAuth client from its settings on GitHub. */
export async function githubAppClient(client: OrbitClient, workspaceId: string, body: { client_id: string; client_secret: string }): Promise<void> {
  await saveGithubAppClient({ client, path: { workspace_id: workspaceId }, body, throwOnError: true })
}

export async function apiTokens(client: OrbitClient, workspaceId: string): Promise<ApiTokenRecord[]> {
  return (await listApiTokens({ client, path: { workspace_id: workspaceId }, throwOnError: true })).data
}

export interface NewApiToken {
  name: string
  projectIds: string[]
  allProjects: boolean
  scopes: ApiTokenScope[]
  serviceAccount: boolean
  expiresInDays: number | null
}

export async function issueApiToken(client: OrbitClient, workspaceId: string, token: NewApiToken): Promise<IssuedApiToken> {
  const body = { name: token.name, project_ids: token.projectIds, all_projects: token.allProjects, scopes: token.scopes, service_account: token.serviceAccount, expires_in_days: token.expiresInDays }
  return (await createApiToken({ client, path: { workspace_id: workspaceId }, body, throwOnError: true })).data
}

export async function revokeToken(client: OrbitClient, workspaceId: string, tokenId: string): Promise<void> {
  await revokeApiToken({ client, path: { workspace_id: workspaceId, token_id: tokenId }, throwOnError: true })
}

/** An option whose label (and description) follow the UI language: they are read when shown. */
function option<V extends string>(value: V, label: () => string, description?: () => string) {
  return description
    ? {
        value,
        get label() {
          return label()
        },
        get description() {
          return description()
        },
      }
    : {
        value,
        get label() {
          return label()
        },
      }
}

export const EXPIRATION_OPTIONS = [
  option('never', () => i18next.t('settings:apiTokens.expirationOptions.never')),
  option('7', () => i18next.t('settings:apiTokens.expirationOptions.days7')),
  option('30', () => i18next.t('settings:apiTokens.expirationOptions.days30')),
  option('90', () => i18next.t('settings:apiTokens.expirationOptions.days90')),
  option('365', () => i18next.t('settings:apiTokens.expirationOptions.year1')),
] as const

export type ExpirationValue = (typeof EXPIRATION_OPTIONS)[number]['value']

/** An export scope stands alone on a personal token, so it is a kind of token, not an access level. */
export const TOKEN_KINDS = [
  option('access', () => i18next.t('settings:apiTokens.kinds.access.label'), () => i18next.t('settings:apiTokens.kinds.access.description')),
  option('workspace:export', () => i18next.t('settings:apiTokens.kinds.workspaceExport.label'), () => i18next.t('settings:apiTokens.kinds.workspaceExport.description')),
  option('workspace:export:personal', () => i18next.t('settings:apiTokens.kinds.personalExport.label'), () => i18next.t('settings:apiTokens.kinds.personalExport.description')),
] as const

export type TokenKind = (typeof TOKEN_KINDS)[number]['value']

export const isExpired = (expiresAt: string | null | undefined, now = Date.now()) => expiresAt != null && new Date(expiresAt).getTime() <= now

/** A row of the access picker; a level without a scope is unavailable, except `read` with no `read` scope, which is always granted. */
export interface ScopeResource {
  id: 'tasks' | 'docs' | 'chat' | 'mail'
  name: string
  hint: string
  read?: ApiTokenScope
  write?: ApiTokenScope
  disabled?: boolean
}

export type AccessLevel = 'none' | 'read' | 'write'

/** The token form's resources; a service account has task access only. */
export function tokenResources(serviceAccount: boolean): ScopeResource[] {
  return [
    { id: 'tasks', name: i18next.t('settings:apiTokens.resources.tasks'), hint: i18next.t('settings:apiTokens.resources.tasksHint'), read: 'tasks:read', write: 'tasks:write' },
    { id: 'docs', name: i18next.t('settings:apiTokens.resources.docs'), hint: i18next.t('settings:apiTokens.resources.docsHint'), read: 'docs:read', write: 'docs:write', disabled: serviceAccount },
    { id: 'chat', name: i18next.t('settings:apiTokens.resources.chat'), hint: i18next.t('settings:apiTokens.resources.chatHint'), read: 'chat:read', disabled: serviceAccount },
    { id: 'mail', name: i18next.t('settings:apiTokens.resources.mail'), hint: i18next.t('settings:apiTokens.resources.mailHint'), read: 'mail:read', write: 'mail:write', disabled: serviceAccount },
  ]
}

export function accessLevel(resource: ScopeResource, scopes: readonly ApiTokenScope[]): AccessLevel {
  if (resource.write && scopes.includes(resource.write)) return 'write'
  return !resource.read || scopes.includes(resource.read) ? 'read' : 'none'
}

export function withAccessLevel(resource: ScopeResource, scopes: readonly ApiTokenScope[], level: AccessLevel): ApiTokenScope[] {
  return [
    ...scopes.filter((scope) => scope !== resource.read && scope !== resource.write),
    ...(level !== 'none' && resource.read ? [resource.read] : []),
    ...(level === 'write' && resource.write ? [resource.write] : []),
  ]
}

/** Whether `level` can be picked for `resource` (the web's disabled toggle items). */
export function levelEnabled(resource: ScopeResource, level: AccessLevel): boolean {
  if (resource.disabled) return level === 'none'
  if (level === 'none') return Boolean(resource.read)
  if (level === 'write') return Boolean(resource.write)
  return true
}

/** A token row's second line: owner, prefix, projects, expiry and age. */
export function tokenSummary(token: ApiTokenRecord, projectNames: ReadonlyMap<string, string>, created: string, expiry: string): string {
  const owner = token.service_account_name ? i18next.t('settings:apiTokens.active.serviceAccount', { name: token.service_account_name }) : i18next.t('settings:apiTokens.active.personal')
  const projects = token.all_projects
    ? `${i18next.t('settings:apiTokens.active.allProjects')} · `
    : token.project_ids.length
      ? `${token.project_ids.map((id) => projectNames.get(id) ?? i18next.t('settings:apiTokens.active.unavailableProject')).join(', ')} · `
      : ''
  return `${owner} · ${token.token_prefix}… · ${projects}${expiry} · ${i18next.t('settings:apiTokens.active.created', { time: created })}`
}

export async function workspaceExports(client: OrbitClient, workspaceId: string): Promise<WorkspaceExport[]> {
  return (await listWorkspaceExports({ client, path: { workspace_id: workspaceId }, throwOnError: true })).data.items
}

export async function startWorkspaceExport(client: OrbitClient, workspaceId: string): Promise<WorkspaceExport> {
  return (await createWorkspaceExport({ client, path: { workspace_id: workspaceId }, throwOnError: true })).data
}

export const isActiveExport = (item: WorkspaceExport) => item.status === 'queued' || item.status === 'running'

export const exportDownloadPath = (workspaceId: string, exportId: string) => `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/exports/${encodeURIComponent(exportId)}/download`

/** The web's `formatSize`: `512 B`, `1.5 KB`, `2.0 MB`. */
export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`
}

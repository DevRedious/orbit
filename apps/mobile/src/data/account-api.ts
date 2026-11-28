/**
 * The account and workspace settings calls (profile picture, status, password, two-factor, sessions, notification choices,
 * workspace name, storage, members and invitations) over the generated SDK, with the pure rules the screens share. No
 * React.
 */
import {
  authOptions as authOptionsRequest,
  changeMemberRole,
  changePassword as changePasswordRequest,
  createFcmDevice,
  createInvitation,
  createRole,
  deleteRole,
  listProjectGrants,
  listRoles,
  revokeProjectGrant,
  setProjectGrant,
  setMemberCustomRole,
  updateRole,
  deleteAccount as deleteAccountRequest,
  deleteFcmDevice,
  deletePasskey as deletePasskeyRequest,
  deletePushSubscription,
  deleteWorkspace as deleteWorkspaceRequest,
  deleteStorageFile as deleteStorageFileRequest,
  disableTwoFactor,
  enableTotp,
  getNotificationPreferences,
  getTwoFactor,
  getWorkspaceBucket,
  getWorkspaceStorage,
  listFcmDevices,
  listInvitations,
  listPasskeys,
  listPushSubscriptions,
  listSessions,
  putStatus,
  putNotificationPreferences,
  regenerateRecoveryCodes,
  sendTestPush as sendTestPushRequest,
  removeAvatar,
  removeMember,
  removeWorkspaceBucket,
  renameWorkspace as renameWorkspaceRequest,
  requestEmailChange as requestEmailChangeRequest,
  revokeInvitation as revokeInvitationRequest,
  revokeSession as revokeSessionRequest,
  saveWorkspaceBucket,
  setTaskProperties,
  setupTotp,
  transferOwnership as transferOwnershipRequest,
  uploadAvatar,
} from '@orbit/api/generated/sdk.gen'
import type {
  AuthOptions,
  OptionalTaskProperty,
  AuthProblem,
  FcmDeviceRecord,
  OwnedWorkspace,
  InvitationRecord,
  MemberProjectGrant,
  NotificationPrefs,
  PasskeyRecord,
  Permission,
  ProjectGrantBody,
  PushSubscriptionRecord,
  RoleProjectGrant,
  RolesResponse,
  S3Body,
  SessionRecord,
  StorageFile,
  StorageFileUse,
  TotpSetup,
  TwoFactorStatus,
  UserStatus,
  WorkspaceBucketView,
  WorkspaceRole,
  WorkspaceRoleRecord,
  WorkspaceStorage,
} from '@orbit/api/generated/types.gen'

import { ApiProblem } from '@orbit/api/problem'
import type { resources } from '@orbit/i18n/resources'
import i18next from 'i18next'

import type { MemberRecord, OrbitClient, User, WorkspaceRecord } from './orbit'
import type { OAuthConnection } from '@orbit/api/mcp'
import { STORAGE_FILES_PAGE } from '@orbit/api/storage'
import { relativeTime } from './format'
import type { ProjectPermission } from './permissions'

export type { InvitationRecord, MemberProjectGrant, NotificationPrefs, OwnedWorkspace, PasskeyRecord, PushSubscriptionRecord, RoleProjectGrant, RolesResponse, SessionRecord, TotpSetup, TwoFactorStatus, WorkspaceBucketView, WorkspaceRoleRecord, WorkspaceStorage }

/** Query keys of the account (not per workspace) and of the workspace settings. */
export const accountKeys = {
  notificationPrefs: ['account', 'notification-prefs'] as const,
  sessions: ['account', 'sessions'] as const,
  passkeys: ['account', 'passkeys'] as const,
  pushDevices: ['account', 'push-devices'] as const,
  apnsDevices: ['account', 'apns-devices'] as const,
  fcmDevices: ['account', 'fcm-devices'] as const,
  twoFactor: ['account', 'two-factor'] as const,
  connectedAccounts: ['account', 'connected-accounts'] as const,
  oauthConnections: ['account', 'oauth-connections'] as const,
  /** Under the `members` prefix, so the workspace events socket refreshes it with the members. */
  invitations: (workspaceId: string) => ['members', workspaceId, 'invitations'] as const,
  /** Under the `members` prefix too: a member's custom role changes the role's member count. */
  roles: (workspaceId: string) => ['members', workspaceId, 'roles'] as const,
  /** Under the `members` prefix too: a member who leaves takes their project grants along. */
  projectGrants: (workspaceId: string) => ['members', workspaceId, 'project-grants'] as const,
  storage: (workspaceId: string) => ['workspace-storage', workspaceId] as const,
  bucket: (workspaceId: string) => ['workspace-bucket', workspaceId] as const,
  authOptions: ['auth-options'] as const,
}

/** A file for a multipart upload: a `Blob` in a browser or Bun, an expo-file-system `File` in the app (`src/upload-part.ts`). */
export type UploadFile = Blob

/** The form with the file. A plain Blob has no name, so it is sent as "upload"; the app's `File` brings its own. */
export function multipart(file: UploadFile) {
  return () => {
    const form = new FormData()
    if (file instanceof Blob) form.append('file', file, 'upload')
    else form.append('file', file)
    return form
  }
}

/** The name a picked photo is uploaded under: the picker's file name, else one from its type. */
export function pickedImageName(asset: { uri: string; fileName?: string | null; mimeType?: string | null }): string {
  const type = asset.mimeType ?? (/\.png$/i.test(asset.uri) ? 'image/png' : 'image/jpeg')
  const extension = type.split('/')[1] ?? 'jpg'
  return asset.fileName ?? `picture.${extension === 'jpeg' ? 'jpg' : extension}`
}

// ---- profile picture and password

export async function uploadProfilePicture(client: OrbitClient, file: UploadFile): Promise<User> {
  return (await uploadAvatar({ client, body: { file: file as Blob }, bodySerializer: multipart(file), throwOnError: true })).data
}

export async function removeProfilePicture(client: OrbitClient): Promise<User> {
  return (await removeAvatar({ client, throwOnError: true })).data
}

export async function changePassword(client: OrbitClient, currentPassword: string, newPassword: string): Promise<void> {
  await changePasswordRequest({ client, body: { current_password: currentPassword, new_password: newPassword }, throwOnError: true })
}

/** The web's check before the request: the problem to show, or `null` to send it. */
export function passwordProblem(current: string, next: string, confirm: string): string | null {
  if (!current || !next || !confirm) return i18next.t('profile:password.fillAll')
  if (next !== confirm) return i18next.t('profile:password.mismatch')
  return null
}

// ---- email and deleting the account

/**
 * Emails a link to the new address; the email changes when it is opened (on the web). `password` is left out for an
 * account without one (see `withReauthentication`).
 */
export async function requestEmailChange(client: OrbitClient, email: string, password?: string): Promise<void> {
  await requestEmailChangeRequest({ client, body: { email, password }, throwOnError: true })
}

/** Deletes the account for good; `email` is the typed confirmation. Every session ends. */
export async function deleteAccount(client: OrbitClient, email: string, password?: string): Promise<void> {
  await deleteAccountRequest({ client, body: { email, password }, throwOnError: true })
}

/** The typed confirmation matches the account's email, as the server compares them (case and spaces aside). */
export const confirmsEmail = (typed: string, email: string) => typed.trim().toLowerCase() === email.trim().toLowerCase()

/** 409 `owns_workspaces` lists the workspaces to delete first in the problem body; `null` for any other error. */
export function ownedWorkspaces(error: unknown): OwnedWorkspace[] | null {
  if (!(error instanceof ApiProblem) || error.code !== 'owns_workspaces') return null
  const { workspaces } = error.problem as AuthProblem
  return Array.isArray(workspaces) ? workspaces : []
}

// ---- status

/** Sets the presence and the custom status; answers with the user. */
export async function setStatus(client: OrbitClient, status: UserStatus): Promise<User> {
  return (await putStatus({ client, body: status, throwOnError: true })).data
}

// ---- two-factor sign-in

export async function twoFactor(client: OrbitClient): Promise<TwoFactorStatus> {
  return (await getTwoFactor({ client, throwOnError: true })).data
}

/** `password` is left out for an account without one (see `withReauthentication`). */
export async function startTotpSetup(client: OrbitClient, password?: string): Promise<TotpSetup> {
  return (await setupTotp({ client, body: { password }, throwOnError: true })).data
}

/** Turns the authenticator app on; answers with the recovery codes. */
export async function turnOnTotp(client: OrbitClient, code: string): Promise<string[]> {
  return (await enableTotp({ client, body: { code }, throwOnError: true })).data.recovery_codes
}

export async function turnOffTwoFactor(client: OrbitClient, password?: string): Promise<void> {
  await disableTwoFactor({ client, body: { password }, throwOnError: true })
}

export async function newRecoveryCodes(client: OrbitClient, password?: string): Promise<string[]> {
  return (await regenerateRecoveryCodes({ client, body: { password }, throwOnError: true })).data.recovery_codes
}

/** `On · 3 recovery codes left` or the web's off wording. */
export function twoFactorSummary(status: TwoFactorStatus): string {
  if (!status.totp_enabled) return i18next.t('settings:security.authenticator.passwordOnly')
  return i18next.t('settings:security.authenticator.codesLeft', { count: status.recovery_codes_left })
}

// ---- sessions

export async function sessions(client: OrbitClient): Promise<SessionRecord[]> {
  return (await listSessions({ client, throwOnError: true })).data
}

export async function revokeSession(client: OrbitClient, id: string): Promise<void> {
  await revokeSessionRequest({ client, path: { id }, throwOnError: true })
}

// ---- passkeys and push devices (the app lists and removes them; adding needs a browser)

export async function passkeys(client: OrbitClient): Promise<PasskeyRecord[]> {
  return (await listPasskeys({ client, throwOnError: true })).data
}

export async function deletePasskey(client: OrbitClient, id: string): Promise<void> {
  await deletePasskeyRequest({ client, path: { id }, throwOnError: true })
}

/** The browsers that get push notifications. */
export async function pushDevices(client: OrbitClient): Promise<PushSubscriptionRecord[]> {
  return (await listPushSubscriptions({ client, throwOnError: true })).data
}

export async function removePushDevice(client: OrbitClient, id: string): Promise<void> {
  await deletePushSubscription({ client, path: { id }, throwOnError: true })
}

/** An iPhone or iPad that gets notifications through APNs. Not in the generated SDK yet, so the calls are by hand. */
export interface ApnsDevice {
  id: string
  label: string
  environment: ApnsEnvironment
  created_at: string
}

/** `sandbox` for a development build, `production` for TestFlight and the App Store. */
export type ApnsEnvironment = 'production' | 'sandbox'

/** Adds this device, or updates it when the server knows the token. It stops with the session. */
export async function registerApnsDevice(client: OrbitClient, body: { token: string; environment: ApnsEnvironment; label: string }): Promise<ApnsDevice> {
  return (await client.post<{ 200: ApnsDevice }, unknown, true>({ url: '/api/v1/push/apns', body, headers: { 'Content-Type': 'application/json' }, throwOnError: true })).data
}

/** The user's iOS devices. A server without the route has none. */
export async function apnsDevices(client: OrbitClient): Promise<ApnsDevice[]> {
  try {
    return (await client.get<{ 200: ApnsDevice[] }, unknown, true>({ url: '/api/v1/push/apns', throwOnError: true })).data
  } catch (error) {
    if (error instanceof ApiProblem && error.status === 404) return []
    throw error
  }
}

export async function removeApnsDevice(client: OrbitClient, id: string): Promise<void> {
  await client.delete({ url: '/api/v1/push/apns/{id}', path: { id }, throwOnError: true })
}

/** An Android phone that gets notifications through FCM. */
export type FcmDevice = FcmDeviceRecord

/** Adds this phone, or updates it when the server knows the token. It stops with the session. */
export async function registerFcmDevice(client: OrbitClient, body: { token: string; label: string }): Promise<FcmDevice> {
  return (await createFcmDevice({ client, body, throwOnError: true })).data
}

/** The user's Android phones. A server without the route has none. */
export async function fcmDevices(client: OrbitClient): Promise<FcmDevice[]> {
  try {
    return (await listFcmDevices({ client, throwOnError: true })).data
  } catch (error) {
    if (error instanceof ApiProblem && error.status === 404) return []
    throw error
  }
}

export async function removeFcmDevice(client: OrbitClient, id: string): Promise<void> {
  await deleteFcmDevice({ client, path: { id }, throwOnError: true })
}

/** Sends a test notification to all the user's devices; resolves to how many took it. */
export async function sendTestPush(client: OrbitClient): Promise<number> {
  return (await sendTestPushRequest({ client, throwOnError: true })).data.sent
}

/** 503 `push_not_configured`: the server has no APNs key (iOS) or no FCM service account (Android). */
export const pushNotConfigured = (error: unknown) => error instanceof ApiProblem && error.code === 'push_not_configured'

/** The web's `ago`: `just now`, `5m ago`, then `on Sep 4`. */
export function passkeyAgo(iso: string, now: Date = new Date()): string {
  const diff = now.getTime() - new Date(iso).getTime()
  // `relativeTime`'s steps: under a minute, then minutes, hours and days for a week, then the date
  if (diff < 60_000) return i18next.t('settings:security.justNow')
  const relative = relativeTime(iso, now)
  return diff < 7 * 24 * 60 * 60_000 ? i18next.t('settings:security.ago', { time: relative }) : i18next.t('settings:security.on', { date: relative })
}

/** The MCP clients this person approved. The OAuth routes are not in the OpenAPI contract, so they have no SDK function. */
export async function oauthConnections(client: OrbitClient): Promise<OAuthConnection[]> {
  return (await client.get<{ 200: { items: OAuthConnection[] } }, unknown, true>({ url: '/api/v1/oauth/grants', throwOnError: true })).data.items
}

/** Stops the client's access and refresh tokens. */
export async function disconnectOAuth(client: OrbitClient, id: string): Promise<void> {
  await client.delete({ url: '/api/v1/oauth/grants/{id}', path: { id }, throwOnError: true })
}

/** The current session first, then the most recently active. */
export function sortedSessions(list: readonly SessionRecord[]): SessionRecord[] {
  return [...list].sort((a, b) => Number(b.current) - Number(a.current) || b.last_activity_at.localeCompare(a.last_activity_at))
}

// ---- notifications

export async function notificationPrefs(client: OrbitClient): Promise<NotificationPrefs> {
  return (await getNotificationPreferences({ client, throwOnError: true })).data
}

export async function saveNotificationPrefs(client: OrbitClient, prefs: NotificationPrefs): Promise<NotificationPrefs> {
  return (await putNotificationPreferences({ client, body: prefs, throwOnError: true })).data
}

/** The web's rows, in its order. `chat`: also shown to a guest, who has only chat. */
export const NOTIFICATION_CHOICES: readonly { field: keyof NotificationPrefs; readonly label: string; chat?: true }[] = (
  [
    { field: 'direct_messages', chat: true },
    { field: 'chat_mentions', chat: true },
    { field: 'thread_replies', chat: true },
    { field: 'channel_messages', chat: true },
    { field: 'task_assigned' },
    { field: 'mentions' },
    { field: 'github' },
  ] as const
).map((choice) => ({
  ...choice,
  get label() {
    return i18next.t(`settings:notifications.preferences.${choice.field}`)
  },
}))

// ---- workspace

export async function renameWorkspace(client: OrbitClient, workspace: Pick<WorkspaceRecord, 'id' | 'version'>, name: string): Promise<WorkspaceRecord> {
  return (await renameWorkspaceRequest({ client, path: { workspace_id: workspace.id }, body: { name, expected_version: workspace.version }, throwOnError: true })).data
}

/** Replaces the built-in task properties the workspace hides (Settings, Task fields). */
export async function setHiddenTaskProperties(client: OrbitClient, workspaceId: string, hidden: OptionalTaskProperty[]): Promise<WorkspaceRecord> {
  return (await setTaskProperties({ client, path: { workspace_id: workspaceId }, body: { hidden }, throwOnError: true })).data
}

/** Moves the workspace to the trash (the owner can restore it for 30 days). */
export async function deleteWorkspace(client: OrbitClient, workspace: Pick<WorkspaceRecord, 'id' | 'version'>): Promise<void> {
  await deleteWorkspaceRequest({ client, path: { workspace_id: workspace.id }, query: { expected_version: workspace.version }, throwOnError: true })
}

/** Admins also get one page of the largest files, from `offset`. */
export async function workspaceStorage(client: OrbitClient, workspaceId: string, offset: number): Promise<WorkspaceStorage> {
  return (await getWorkspaceStorage({ client, path: { workspace_id: workspaceId }, query: { files: STORAGE_FILES_PAGE, offset }, throwOnError: true })).data
}

/** Deletes a stored file for an admin; where it was used, it then shows as a deleted file. */
export async function deleteStorageFile(client: OrbitClient, workspaceId: string, fileId: string): Promise<void> {
  await deleteStorageFileRequest({ client, path: { workspace_id: workspaceId, file_id: fileId }, throwOnError: true })
}

/** The File storage page: the workspace's own S3 bucket for attachments. */
export async function workspaceBucket(client: OrbitClient, workspaceId: string): Promise<WorkspaceBucketView> {
  return (await getWorkspaceBucket({ client, path: { workspace_id: workspaceId }, throwOnError: true })).data
}

/** Orbit tests the bucket before it saves; an empty secret key keeps the saved one. */
export async function saveBucket(client: OrbitClient, workspaceId: string, body: S3Body): Promise<WorkspaceBucketView> {
  return (await saveWorkspaceBucket({ client, path: { workspace_id: workspaceId }, body, throwOnError: true })).data
}

/** The bucket's files move back to Orbit's storage; the bucket goes away when none are left. */
export async function removeBucket(client: OrbitClient, workspaceId: string): Promise<WorkspaceBucketView> {
  return (await removeWorkspaceBucket({ client, path: { workspace_id: workspaceId }, throwOnError: true })).data
}

/** Polls while files move either way, as the admin Storage page does. */
export function bucketPollInterval(view: WorkspaceBucketView | undefined): number | false {
  if (view?.checking) return 1000
  return view && (view.files_to_move > 0 || view.removing) ? 5000 : false
}

/** The File storage page's progress line, or `null` when no file waits to move. */
export function bucketMovingText(view: Pick<WorkspaceBucketView, 'checking' | 'files_to_move' | 'removing'>): string | null {
  if (view.checking) return i18next.t('settings:fileStorage.checking')
  if (view.files_to_move <= 0) return null
  return i18next.t(view.removing ? 'settings:fileStorage.leftToMoveBack' : 'settings:fileStorage.leftToMove', { count: view.files_to_move })
}

/** The line shown once a move the admin started (by a save or a removal) is done, or `null` while it runs or
    after it failed. */
export function bucketMovedText(view: Pick<WorkspaceBucketView, 'checking' | 'files_to_move' | 'removing' | 'move_error'>, started: 'save' | 'remove' | null): string | null {
  if (!started || bucketMovingText(view) || view.removing || view.move_error) return null
  return started === 'remove' ? i18next.t('settings:fileStorage.movedBack') : i18next.t('settings:fileStorage.moved')
}

/** The web's `formatBytes`: `512 B`, `12 KB`, `1.5 MB`, `2 GB`. */
export function formatBytes(bytes: number): string {
  if (bytes >= 1_000_000_000) return `${Number((bytes / 1_000_000_000).toFixed(1))} GB`
  if (bytes >= 1_000_000) return `${Number((bytes / 1_000_000).toFixed(1))} MB`
  if (bytes >= 1000) return `${Math.round(bytes / 1000)} KB`
  return `${bytes} B`
}

/** The Storage card's line and how full the bar is (`null` without a quota). */
export function storageUse(storage: WorkspaceStorage): { label: string; fraction: number | null } {
  const quota = storage.quota_bytes ?? null
  if (!quota) return { label: i18next.t('settings:fileStorage.usedNoLimit', { used: formatBytes(storage.used_bytes) }), fraction: null }
  return { label: i18next.t('settings:fileStorage.usedOf', { used: formatBytes(storage.used_bytes), quota: formatBytes(quota) }), fraction: Math.min(1, storage.used_bytes / quota) }
}

/**
 * The name and the "where" line of a file in the Storage card's largest files, in the UI language: the web's
 * `storageFileText` (`storageFileLabel` in `@orbit/api/storage` stays English).
 */
export function storageFileText(file: StorageFile): { name: string; where: string } {
  if (file.uses.length === 0) return { name: file.name ?? i18next.t('settings:fileStorage.deletedFile'), where: i18next.t('settings:fileStorage.deletedWhere') }
  const places = [...new Set(file.uses.map(storageUsePlace))]
  return { name: file.name ?? i18next.t('settings:fileStorage.privateFile'), where: places.join(', ') }
}

/** The "11–20 of 34" label of a page of the largest files. */
export function storagePageText(offset: number, shown: number, total: number): string {
  return i18next.t('settings:fileStorage.pageRange', { from: offset + 1, to: offset + shown, total })
}

function storageUsePlace(use: StorageFileUse): string {
  const title = use.title || i18next.t('settings:fileStorage.untitled')
  switch (use.kind) {
    case 'task': return i18next.t('settings:fileStorage.uses.task', { title })
    case 'page': return i18next.t('settings:fileStorage.uses.page', { title })
    // a channel name is data
    case 'channel': return `#${use.title ?? ''}`
    case 'emoji': return i18next.t('settings:fileStorage.uses.emoji')
    case 'sticker': return i18next.t('settings:fileStorage.uses.sticker')
    case 'private': return i18next.t('settings:fileStorage.uses.private')
  }
}

// ---- members and invitations

/** What the server offers: `email_enabled` decides whether an invitation can go by email. */
export async function authOptions(client: OrbitClient): Promise<AuthOptions> {
  return (await authOptionsRequest({ client, throwOnError: true })).data
}

const ROLES = ['owner', 'admin', 'member', 'guest'] as const

/** A base role's name in the UI language; another value, capitalized. */
export const roleLabel = (role: WorkspaceRole | string) => ((ROLES as readonly string[]).includes(role) ? i18next.t(`settings:members.roles.${role as (typeof ROLES)[number]}`) : role.charAt(0).toUpperCase() + role.slice(1))

export type MemberAction = { kind: 'role'; role: 'admin' | 'member' } | { kind: 'customRole' } | { kind: 'transfer' } | { kind: 'remove' }

/**
 * What the Manage menu offers on a member's row: none on your own row; the server decides the rest. A guest can only
 * become a member ("Convert to member"); nobody becomes a guest. Only an ordinary member takes a custom role, and only
 * from someone who manages roles (`canManageRoles`).
 */
export function memberActions(member: MemberRecord, myUserId: string, canManageRoles = false): MemberAction[] {
  if (member.user_id === myUserId) return []
  const choices = member.role === 'guest' ? (['member'] as const) : (['admin', 'member'] as const)
  const roles = member.can_change_role ? choices.filter((role) => role !== member.role) : []
  return [
    ...roles.map((role): MemberAction => ({ kind: 'role', role })),
    ...(canManageRoles && member.role === 'member' ? [{ kind: 'customRole' } as const] : []),
    ...(member.can_transfer_ownership ? [{ kind: 'transfer' } as const] : []),
    ...(member.can_remove ? [{ kind: 'remove' } as const] : []),
  ]
}

/** Members matching a search over name, email, role and custom role, by name. */
export function filterMembers(members: readonly MemberRecord[], search: string): MemberRecord[] {
  const query = search.trim().toLowerCase()
  return members
    .filter((member) => !query || [member.display_name, member.email, member.role, member.custom_role?.name ?? ''].some((value) => value.toLowerCase().includes(query)))
    .sort((a, b) => a.display_name.localeCompare(b.display_name))
}

/** Gives an ordinary member a custom role, or takes it away with `null`. */
export async function setCustomRole(client: OrbitClient, workspaceId: string, member: Pick<MemberRecord, 'id' | 'version'>, roleId: string | null): Promise<void> {
  await setMemberCustomRole({ client, path: { workspace_id: workspaceId, membership_id: member.id }, body: { role_id: roleId, expected_version: member.version }, throwOnError: true })
}

// ---- custom roles

/** The roles and the permissions a role may carry, in the server's display order. */
export async function workspaceRoles(client: OrbitClient, workspaceId: string): Promise<RolesResponse> {
  return (await listRoles({ client, path: { workspace_id: workspaceId }, throwOnError: true })).data
}

export interface RoleDraft {
  name: string
  /** Workspace-wide: they apply in every project too. */
  permissions: Permission[]
  /** Every project grant the role keeps; an edit replaces the role's grants with these. */
  projectGrants: RoleProjectGrant[]
}

/** The body fields of a draft; a grant with no permission on is dropped. */
function roleBody(draft: RoleDraft) {
  return {
    name: draft.name.trim(),
    permissions: draft.permissions,
    project_grants: draft.projectGrants.filter((grant) => grant.permissions.length > 0).map(({ project_id, permissions }) => ({ project_id, permissions })),
  }
}

export async function createWorkspaceRole(client: OrbitClient, workspaceId: string, draft: RoleDraft): Promise<WorkspaceRoleRecord> {
  return (await createRole({ client, path: { workspace_id: workspaceId }, body: roleBody(draft), throwOnError: true })).data
}

export async function updateWorkspaceRole(client: OrbitClient, workspaceId: string, role: Pick<WorkspaceRoleRecord, 'id' | 'version'>, draft: RoleDraft): Promise<WorkspaceRoleRecord> {
  return (await updateRole({ client, path: { workspace_id: workspaceId, role_id: role.id }, body: { expected_version: role.version, ...roleBody(draft) }, throwOnError: true })).data
}

/** The server sends each grant's project name, which the generated `RoleProjectGrant` does not list yet. */
type NamedGrant = RoleProjectGrant & { project_name?: string }

/** A granted project's name: the project list's, else the grant's own, for a project the list does not show. */
export function grantProjectName(grant: NamedGrant, projects: readonly { id: string; name: string }[]): string {
  return projects.find((project) => project.id === grant.project_id)?.name ?? grant.project_name ?? i18next.t('settings:roles.unknownProject')
}

/** The role list's per-project lines: `Website: Moderate comments, Permanently delete tasks`. */
export function projectGrantLines(role: Pick<WorkspaceRoleRecord, 'project_grants'>, projects: readonly { id: string; name: string }[]): string[] {
  return role.project_grants.map((grant) => i18next.t('settings:roles.projectGrant', { project: grantProjectName(grant, projects), permissions: grant.permissions.map((permission) => PERMISSION_LABELS[permission].label).join(', ') }))
}

/** Its members become ordinary members. */
export async function deleteWorkspaceRole(client: OrbitClient, workspaceId: string, roleId: string): Promise<void> {
  await deleteRole({ client, path: { workspace_id: workspaceId, role_id: roleId }, throwOnError: true })
}

/** The permissions members hold directly in single projects, outside any role: a project's creator manages it this way. */
export async function memberProjectGrants(client: OrbitClient, workspaceId: string): Promise<MemberProjectGrant[]> {
  return (await listProjectGrants({ client, path: { workspace_id: workspaceId }, throwOnError: true })).data
}

/** Replaces what the member holds directly in the project. The server takes project-scoped permissions only, for a member whose base role is Member. */
export async function setMemberProjectGrant(client: OrbitClient, workspaceId: string, grant: ProjectGrantBody): Promise<void> {
  await setProjectGrant({ client, path: { workspace_id: workspaceId }, body: { project_id: grant.project_id, user_id: grant.user_id, permissions: grant.permissions }, throwOnError: true })
}

/** Takes away every permission the member holds directly in the project. */
export async function revokeMemberProjectGrant(client: OrbitClient, workspaceId: string, grant: Pick<MemberProjectGrant, 'project_id' | 'user_id'>): Promise<void> {
  await revokeProjectGrant({ client, path: { workspace_id: workspaceId, project_id: grant.project_id, user_id: grant.user_id }, throwOnError: true })
}

/** What each permission lets a member do, in words; `help` shows behind the info icon. */
/** The catalog key of a permission: `settings:roles.mobilePermissions.<id with _ for .>`. */
const permissionKey = (permission: ProjectPermission) => permission.replaceAll('.', '_') as keyof (typeof resources)['en']['settings']['roles']['mobilePermissions']

/** What each permission lets a member do, in words (in the UI language); `help` shows behind the info icon. */
export const PERMISSION_LABELS: Record<ProjectPermission, { readonly label: string; readonly help: string }> = Object.fromEntries(
  (['workspace.update', 'workspace.delete', 'workspace.transfer', 'members.manage', 'audit.view', 'api_tokens.manage', 'integrations.manage', 'teamspaces.delete', 'pages.purge', 'views.manage_shared', 'comments.moderate', 'time.manage', 'chat.manage', 'mail.manage', 'billing.manage', 'storage.manage', 'workspace.export', 'workspace.export_personal', 'roles.manage', 'projects.view_private', 'tasks.purge', 'projects.manage'] as const).map((permission) => [
    permission,
    {
      get label() {
        return i18next.t(`settings:roles.mobilePermissions.${permissionKey(permission)}.label`)
      },
      get help() {
        return i18next.t(`settings:roles.mobilePermissions.${permissionKey(permission)}.help`)
      },
    },
  ]),
) as Record<ProjectPermission, { readonly label: string; readonly help: string }>

/** The role list's line: `3 members · 2 permissions`, and `· 1 project` with project grants. */
export function roleSummary(role: Pick<WorkspaceRoleRecord, 'member_count' | 'permissions' | 'project_grants'>): string {
  const members = i18next.t('settings:roles.memberCount', { count: role.member_count })
  const count = role.permissions.length
  const projects = role.project_grants.length
  const grants = projects === 0 ? '' : ` · ${i18next.t('settings:roles.projectCount', { count: projects })}`
  return `${members} · ${count === 0 && projects === 0 ? i18next.t('settings:roles.noExtraPermissionsLower') : i18next.t('settings:roles.permissionCount', { count })}${grants}`
}

export async function changeRole(client: OrbitClient, workspaceId: string, member: MemberRecord, role: 'admin' | 'member'): Promise<void> {
  await changeMemberRole({ client, path: { workspace_id: workspaceId, membership_id: member.id }, body: { role, expected_version: member.version }, throwOnError: true })
}

/** Removes a member; on your own membership, leaves the workspace. */
export async function removeMembership(client: OrbitClient, workspaceId: string, member: Pick<MemberRecord, 'id' | 'version'>): Promise<void> {
  await removeMember({ client, path: { workspace_id: workspaceId, membership_id: member.id }, query: { expected_version: member.version }, throwOnError: true })
}

export async function transferOwnership(client: OrbitClient, workspace: Pick<WorkspaceRecord, 'id' | 'version'>, member: MemberRecord): Promise<void> {
  await transferOwnershipRequest({
    client,
    path: { workspace_id: workspace.id },
    body: { membership_id: member.id, membership_version: member.version, expected_version: workspace.version },
    throwOnError: true,
  })
}

export async function pendingInvitations(client: OrbitClient, workspaceId: string): Promise<InvitationRecord[]> {
  const { data } = await listInvitations({ client, path: { workspace_id: workspaceId }, throwOnError: true })
  return data.items.filter((invitation) => invitation.status === 'pending')
}

/** `manual` answers with the link to share; `smtp` emails it. */
export type InviteRole = 'admin' | 'member' | 'guest'

/** Why an invitation cannot be sent yet: a guest needs one or more private channels. */
export function invitationProblem(role: InviteRole, channelIds: readonly string[]): string | null {
  return role === 'guest' && channelIds.length === 0 ? i18next.t('settings:members.guestChannels.required') : null
}

/** Invites `email`. A guest invitation names its private channels; the other roles send none. */
export async function invite(client: OrbitClient, workspaceId: string, email: string, role: InviteRole, channelIds: readonly string[], delivery: 'manual' | 'smtp'): Promise<{ invitation: InvitationRecord; url: string | null }> {
  const body = role === 'guest' ? { email, role, delivery, conversation_ids: [...channelIds] } : { email, role, delivery }
  const { data } = await createInvitation({ client, path: { workspace_id: workspaceId }, body, throwOnError: true })
  return { invitation: data.invitation, url: data.url ?? null }
}

export async function revokeInvitation(client: OrbitClient, workspaceId: string, invitationId: string): Promise<void> {
  await revokeInvitationRequest({ client, path: { workspace_id: workspaceId, invitation_id: invitationId }, throwOnError: true })
}

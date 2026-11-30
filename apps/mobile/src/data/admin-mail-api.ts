/**
 * The web's Admin → Mail and Admin → Limits → Email calls (root user only) and their pure rules: the health checks of
 * this server's mail and the send limit forms. No React.
 */
import {
  cancelMailCertificateOrder,
  clearMailDnsProvider,
  setMailDnsProvider,
  setMailHostname,
  createMailTestAddress,
  getMailAdmin,
  getMailCertificate,
  getMailSendTiers,
  getMailTestAddress,
  listMailSendPolicies,
  resumeMailSending,
  setMailAdmin,
  setMailSendPolicy,
  setMailSendTiers,
  startMailCertificate,
  verifyMailCertificate,
} from '@orbit/api/generated/sdk.gen'
import type {
  Limits,
  MailAdmin,
  MailCertificate,
  MailCertificateMethod,
  MailSendPolicy,
  MailTestAddress,
  MailTestResult,
  PtrStatus,
  SetMailAdminBody,
  SetMailSendPolicyBody,
  TierLimits,
} from '@orbit/api/generated/types.gen'
// the instance `src/i18n` initialises, imported straight from i18next so that bun tests of this module need no React Native
import i18n from 'i18next'

import { dateTime } from './mail-settings'
import type { OrbitClient } from './orbit'

export type { Limits, MailAdmin, MailCertificate, MailCertificateMethod, MailSendPolicy, MailTestAddress, MailTestResult, TierLimits }

/** The web's `queryKeys.adminMail*`. */
export const adminMailKeys = {
  admin: ['admin', 'mail'] as const,
  certificate: ['admin', 'mail', 'certificate'] as const,
  sendPolicies: ['admin', 'mail', 'send-policies'] as const,
  sendTiers: ['admin', 'mail', 'send-tiers'] as const,
  test: (testId: string) => ['admin', 'mail', 'test', testId] as const,
}

/** The certificate and a test address are asked for again every 3 s while they wait. */
export const POLL_MS = 3000

export async function mailAdmin(client: OrbitClient): Promise<MailAdmin> {
  return (await getMailAdmin({ client, throwOnError: true })).data
}

/** An absent field stays. */
export async function saveMailAdmin(client: OrbitClient, body: SetMailAdminBody): Promise<MailAdmin> {
  return (await setMailAdmin({ client, body, throwOnError: true })).data
}

export async function mailCertificate(client: OrbitClient): Promise<MailCertificate> {
  return (await getMailCertificate({ client, throwOnError: true })).data
}

/** `http` validates and issues in the request (up to about a minute); `dns` answers with the TXT record to add. */
export async function startCertificate(client: OrbitClient, method: MailCertificateMethod): Promise<MailCertificate> {
  return (await startMailCertificate({ client, body: { method }, throwOnError: true })).data
}

export async function verifyCertificate(client: OrbitClient): Promise<MailCertificate> {
  return (await verifyMailCertificate({ client, throwOnError: true })).data
}

export async function cancelCertificate(client: OrbitClient): Promise<MailCertificate> {
  return (await cancelMailCertificateOrder({ client, throwOnError: true })).data
}

/** The server checks the token on the zone before it stores it. */
export async function connectCloudflare(client: OrbitClient, zoneId: string, token: string): Promise<MailCertificate> {
  return (await setMailDnsProvider({ client, body: { provider: 'cloudflare', zone_id: zoneId, api_token: token }, throwOnError: true })).data
}

/** `null` removes the name. Refused when ORBIT_MAIL_HOSTNAME sets it. */
export async function saveHostname(client: OrbitClient, hostname: string | null): Promise<MailCertificate> {
  return (await setMailHostname({ client, body: { hostname }, throwOnError: true })).data
}

export async function removeDnsProvider(client: OrbitClient): Promise<MailCertificate> {
  return (await clearMailDnsProvider({ client, throwOnError: true })).data
}

/** A one-time address `check-…@<domain>`, valid for an hour. */
export async function createTestAddress(client: OrbitClient, domainId: string): Promise<MailTestAddress> {
  return (await createMailTestAddress({ client, body: { domain_id: domainId }, throwOnError: true })).data
}

export async function testAddress(client: OrbitClient, testId: string): Promise<MailTestResult> {
  return (await getMailTestAddress({ client, path: { test_id: testId }, throwOnError: true })).data
}

export async function sendTiers(client: OrbitClient): Promise<TierLimits> {
  return (await getMailSendTiers({ client, throwOnError: true })).data
}

export async function saveSendTiers(client: OrbitClient, body: TierLimits): Promise<TierLimits> {
  return (await setMailSendTiers({ client, body, throwOnError: true })).data
}

/** Every workspace's tier, use, rates and pause, paused ones first. */
export async function sendPolicies(client: OrbitClient): Promise<MailSendPolicy[]> {
  return (await listMailSendPolicies({ client, throwOnError: true })).data.items
}

export async function saveSendPolicy(client: OrbitClient, workspaceId: string, body: SetMailSendPolicyBody): Promise<MailSendPolicy> {
  return (await setMailSendPolicy({ client, path: { workspace_id: workspaceId }, body, throwOnError: true })).data
}

export async function resumeSending(client: OrbitClient, workspaceId: string): Promise<MailSendPolicy> {
  return (await resumeMailSending({ client, path: { workspace_id: workspaceId }, throwOnError: true })).data
}

// Health

export type HealthState = 'ok' | 'warning' | 'error' | 'info'

export interface HealthItem {
  label: string
  state: HealthState
  detail: string
  /** What to do about it; shown when the item is not OK. */
  fix?: string
  /** The dialog shows the Get certificate button under the fix. */
  getsCertificate?: boolean
}

/** The words are getters: they follow the language at render. */
export const STATE_WORDS: Record<HealthState, string> = {
  get ok() {
    return i18n.t('admin:mail.states.ok')
  },
  get warning() {
    return i18n.t('admin:mail.states.warning')
  },
  get error() {
    return i18n.t('admin:mail.states.error')
  },
  get info() {
    return i18n.t('admin:mail.states.info')
  },
}

function ptrItem(ptr: PtrStatus, hostname: string | null | undefined): HealthItem {
  const label = i18n.t('admin:mail.health.ptr.label')
  const addresses = ptr.addresses.map((address) => i18n.t('admin:mail.health.ptr.address', { ip: address.ip, names: address.names.join(', ') || i18n.t('admin:mail.health.ptr.noPtr') })).join('; ')
  switch (ptr.status) {
    case 'ok':
      return { label, state: 'ok', detail: i18n.t('admin:mail.health.ptr.ok', { hostname: hostname ?? '', addresses }) }
    case 'mismatch':
      return { label, state: 'warning', detail: addresses, fix: i18n.t('admin:mail.health.ptr.mismatchFix', { hostname: hostname ?? '' }) }
    case 'no_address':
      return { label, state: 'error', detail: i18n.t('admin:mail.health.ptr.noAddress', { hostname: hostname ?? '' }), fix: i18n.t('admin:mail.health.ptr.noAddressFix', { hostname: hostname ?? '' }) }
    case 'unknown':
      return { label, state: 'warning', detail: i18n.t('admin:mail.health.ptr.unknown'), fix: i18n.t('admin:mail.health.ptr.unknownFix') }
    case 'no_hostname':
      return { label, state: 'error', detail: i18n.t('admin:mail.health.ptr.noHostname'), fix: i18n.t('admin:mail.health.ptr.noHostnameFix') }
  }
}

/** The web's Health dialog: this server's listener, certificate, client address and reverse DNS. */
export function healthItems(admin: MailAdmin, hasProviders: boolean): HealthItem[] {
  // only directly sent mail leaves from this server's address, so only then do receivers check its PTR
  const ptr = admin.direct_sending ? ptrItem(admin.ptr, admin.hostname) : null
  if (!admin.enabled && hasProviders) {
    return [{
      label: i18n.t('admin:mail.health.server.label'),
      state: 'info',
      detail: i18n.t('admin:mail.health.server.providers'),
    }, ...(ptr ? [ptr] : [])]
  }
  if (!admin.enabled) {
    return [{
      label: i18n.t('admin:mail.health.server.label'),
      state: 'info',
      detail: i18n.t('admin:mail.health.server.off'),
      fix: i18n.t('admin:mail.health.server.offFix'),
    }, ...(ptr ? [ptr] : [])]
  }
  const { listener } = admin
  const listenerLabel = i18n.t('admin:mail.health.listener.label')
  const items: HealthItem[] = [
    listener.running
      ? { label: listenerLabel, state: 'ok', detail: i18n.t('admin:mail.health.listener.running', { address: listener.address ?? i18n.t('admin:mail.health.listener.itsPort') }) }
      : { label: listenerLabel, state: 'error', detail: i18n.t('admin:mail.health.listener.stopped'), fix: i18n.t('admin:mail.health.listener.stoppedFix') },
  ]
  if (!admin.hostname) {
    items.push({ label: i18n.t('admin:mail.health.hostname.label'), state: 'error', detail: i18n.t('admin:mail.health.hostname.missing'), fix: i18n.t('admin:mail.health.hostname.missingFix') })
  }
  const cert = listener.cert
  const certLabel = i18n.t('admin:mail.health.certificate.label')
  if (!cert) {
    items.push(admin.mode === 'direct'
      ? { label: certLabel, state: 'error', detail: i18n.t('admin:mail.health.certificate.missing'), fix: i18n.t('admin:mail.health.certificate.missingFix'), getsCertificate: true }
      : { label: certLabel, state: 'info', detail: i18n.t('admin:mail.health.certificate.relay'), fix: i18n.t('admin:mail.health.certificate.relayFix'), getsCertificate: true })
  } else if (!cert.covers_hostname) {
    items.push({ label: certLabel, state: 'error', detail: i18n.t('admin:mail.health.certificate.wrongName', { names: cert.names.join(', '), hostname: admin.hostname ?? '' }), fix: i18n.t('admin:mail.health.certificate.wrongNameFix', { hostname: admin.hostname ?? '' }), getsCertificate: true })
  } else if (cert.expires_soon) {
    items.push({ label: certLabel, state: 'warning', detail: i18n.t('admin:mail.health.certificate.expiresSoon', { date: dateTime(cert.expires_at) }), fix: i18n.t('admin:mail.health.certificate.expiresSoonFix'), getsCertificate: true })
  } else {
    items.push({ label: certLabel, state: 'ok', detail: i18n.t('admin:mail.health.certificate.ok', { hostname: admin.hostname ?? '', date: dateTime(cert.expires_at) }) })
  }
  const clientLabel = i18n.t('admin:mail.health.client.label')
  if (listener.bridge_peers > 0) {
    items.push({
      label: clientLabel,
      state: 'error',
      detail: i18n.t('admin:mail.health.client.bridge', { count: listener.bridge_peers }),
      fix: i18n.t('admin:mail.health.client.bridgeFix'),
    })
  } else if (listener.loopback_peers > 0) {
    items.push({
      label: clientLabel,
      state: 'error',
      detail: i18n.t('admin:mail.health.client.loopback', { count: listener.loopback_peers }),
      fix: i18n.t('admin:mail.health.client.loopbackFix'),
    })
  } else if (listener.last_peer_ip) {
    items.push({ label: clientLabel, state: 'ok', detail: i18n.t('admin:mail.health.client.last', { ip: listener.last_peer_ip }) })
  } else {
    items.push({ label: clientLabel, state: 'info', detail: i18n.t('admin:mail.health.client.none'), fix: i18n.t('admin:mail.health.client.noneFix') })
  }
  items.push(ptr ?? { label: i18n.t('admin:mail.health.ptr.label'), state: 'info', detail: i18n.t('admin:mail.health.ptr.notNeeded') })
  return items
}

const STATE_ORDER: HealthState[] = ['error', 'warning', 'info', 'ok']

/** The Health button shows the worst state. */
export const worstState = (items: HealthItem[]): HealthState => STATE_ORDER.find((state) => items.some((item) => item.state === state)) ?? 'ok'

// Send limits

/** The labels are getters: they follow the language at render. */
export const LIMIT_FIELDS: { name: keyof Limits; label: string }[] = (['per_user_hour', 'per_user_day', 'per_ws_hour', 'per_ws_day', 'max_recipients'] as const).map((name) => ({
  name,
  get label() {
    return i18n.t(`admin:mail.sending.fields.${name}`)
  },
}))

const MAX_LIMIT = 10_000_000

export type LimitTexts = Record<keyof Limits, string>

/** The numbers a custom policy starts from when the workspace has no limits (the Standard defaults). */
export const STANDARD_LIMITS: Limits = { per_user_hour: 500, per_user_day: 2_000, per_ws_hour: 2_000, per_ws_day: 10_000, max_recipients: 100 }

export const limitTexts = (limits: Limits): LimitTexts => ({
  per_user_hour: String(limits.per_user_hour),
  per_user_day: String(limits.per_user_day),
  per_ws_hour: String(limits.per_ws_hour),
  per_ws_day: String(limits.per_ws_day),
  max_recipients: String(limits.max_recipients),
})

export const limitNumbers = (texts: LimitTexts) => Object.fromEntries(LIMIT_FIELDS.map((field) => [field.name, Number(texts[field.name])])) as unknown as Limits

/** Each number a whole number from 1 to 10,000,000, as the server asks. */
export const limitsValid = (limits: Limits) => LIMIT_FIELDS.every((field) => Number.isInteger(limits[field.name]) && limits[field.name] >= 1 && limits[field.name] <= MAX_LIMIT)

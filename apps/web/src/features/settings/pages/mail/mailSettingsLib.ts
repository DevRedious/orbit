import { toast } from 'sonner'
import type { ParseKeys } from 'i18next'
import type { Limits, MailDnsRecordKind, MailDomain, MailProviderKind, MailProviderView, RouteSettings, SendTier } from '@orbit/api/generated/types.gen'
import { ApiProblem } from '@orbit/api/problem'
import { i18n } from '@/i18n'
import { problemMessage } from '@/i18n/problem'
import { fullDate, relativeTime, timeOfDay } from '@/lib/format'
import { writeClipboard } from '@/lib/clipboard'

/** The server's words for a refused mail request (its `detail` names the reason), else `fallback`. */
export function mailProblem(error: unknown, fallback: string): string {
  return error instanceof ApiProblem ? problemMessage(error, fallback) : i18n.t('settings:noAnswer', { reason: fallback })
}

/** Mail is off for this server (Admin → Mail). */
export const isMailDisabled = (error: unknown) => error instanceof ApiProblem && error.code === 'mail_disabled'

/** Copies `text` and says so; `what` names it in the toast ("Name copied"). */
export function copyText(text: string, what: string) {
  void writeClipboard(text).then(
    () => toast(i18n.t('settings:mail.copiedWhat', { what })),
    () => toast.error(i18n.t('settings:mail.copyFailed')),
  )
}

/** "Fri, Oct 23, 2026, 14:05". */
export const dateTime = (iso: string) => `${fullDate(iso)}, ${timeOfDay(iso)}`

/** "just now", "5m ago", or "on Oct 3" for a week or more. */
export function since(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  if (diff < 60_000) return i18n.t('settings:mail.since.justNow')
  const ago = relativeTime(iso)
  // `relativeTime` gives a date from a week on
  return diff < 7 * 86_400_000 ? i18n.t('settings:mail.since.ago', { ago }) : i18n.t('settings:mail.since.on', { date: ago })
}

/** In the order the form offers them: the recommended one first. */
export const PROVIDER_LABELS: Record<MailProviderKind, string> = {
  postshiba: 'PostShiba',
  cloudflare: 'Cloudflare Email Routing',
  postmark: 'Postmark',
  mailgun: 'Mailgun',
  resend: 'Resend',
  ses: 'Amazon SES',
}

/** The route value for this server's own SMTP listener. */
/** The MX hosts the server uses when the list is empty (mirrors `ProviderKind::default_mx_hosts`). */
export function defaultMxHosts(kind: MailProviderKind, region?: string | null): string[] {
  switch (kind) {
    case 'postshiba':
      return ['inbound.postshiba.com']
    case 'cloudflare':
      return ['route1', 'route2', 'route3'].map((host) => `${host}.mx.cloudflare.net`)
    case 'postmark':
      return ['inbound.postmarkapp.com']
    case 'mailgun':
      return region === 'eu' ? ['mxa.eu.mailgun.org', 'mxb.eu.mailgun.org'] : ['mxa.mailgun.org', 'mxb.mailgun.org']
    case 'ses':
      return [`inbound-smtp.${region || 'us-east-1'}.amazonaws.com`]
    case 'resend':
      return []
  }
}

export const DIRECT = 'direct'

/** "Directly (MX to this server)", then each provider the workspace may use. */
export function routeOptions(providers: MailProviderView[]) {
  return [
    { value: DIRECT, label: i18n.t('settings:mail.route.direct') },
    ...providers.map((provider) => ({ value: provider.id, label: i18n.t('settings:mail.route.provider', { name: provider.name, kind: PROVIDER_LABELS[provider.kind] }) })),
  ]
}

/** A DNS record's purpose in words ("Mail server"). */
export const kindLabel = (kind: MailDnsRecordKind) => i18n.t(`settings:mail.recordKinds.${kind}`)

/** Mail reaches the workspace only with these; SPF and DMARC are for reputation. */
export const REQUIRED: ReadonlySet<MailDnsRecordKind> = new Set(['verify', 'mx'])

/** Orbit signs every sent message with the domain's DKIM key: no mail leaves without its record. */
export const SEND_REQUIRED: ReadonlySet<MailDnsRecordKind> = new Set(['dkim'])

export interface DomainHealth {
  label: string
  variant: 'secondary' | 'outline' | 'destructive'
  hint: string
}

/** One badge for a domain: its status, and for a verified domain whether its DNS records are all in place. */
export function domainHealth(domain: Pick<MailDomain, 'status' | 'records'> & { dkim_rotating?: boolean }): DomainHealth {
  switch (domain.status) {
    case 'pending':
      return { label: i18n.t('settings:mail.health.pending'), variant: 'outline', hint: i18n.t('settings:mail.health.pendingHint') }
    case 'suspended':
      return { label: i18n.t('settings:mail.health.suspended'), variant: 'destructive', hint: i18n.t('settings:mail.health.suspendedHint') }
    case 'disabled':
      return { label: i18n.t('settings:mail.health.disabled'), variant: 'outline', hint: i18n.t('settings:mail.health.disabledHint') }
    case 'verified': {
      // during a rotation the DKIM record shown is the new key's: the old one still signs
      const bad = domain.records.filter((record) => (record.status.status === 'missing' || record.status.status === 'wrong') && !(record.kind === 'dkim' && domain.dkim_rotating))
      const names = (keep: (kind: MailDnsRecordKind) => boolean) => bad.filter((record) => keep(record.kind)).map((record) => kindLabel(record.kind))
      const required = names((kind) => REQUIRED.has(kind))
      const sending = names((kind) => SEND_REQUIRED.has(kind))
      const recommended = names((kind) => !REQUIRED.has(kind) && !SEND_REQUIRED.has(kind))
      if (required.length > 0) return { label: i18n.t('settings:mail.health.actionNeeded'), variant: 'destructive', hint: i18n.t('settings:mail.health.actionNeededHint', { records: required.join(', ') }) }
      if (sending.length > 0 || recommended.length > 0) {
        const parts = [
          sending.length > 0 ? i18n.t('settings:mail.health.sendingMissing', { records: sending.join(', ') }) : null,
          recommended.length > 0 ? i18n.t('settings:mail.health.recommendedMissing', { records: recommended.join(', ') }) : null,
        ].filter(Boolean)
        return { label: i18n.t('settings:mail.health.incomplete'), variant: 'outline', hint: i18n.t('settings:mail.health.incompleteHint', { parts: parts.join(' ') }) }
      }
      return { label: i18n.t('settings:mail.health.healthy'), variant: 'secondary', hint: i18n.t('settings:mail.health.healthyHint') }
    }
  }
}

// Sending (slice 2)

/** The send route kinds, in the order the form offers them. */
export const SEND_ROUTE_KINDS = ['direct', 'smtp', 'postshiba', 'postmark', 'resend', 'mailgun', 'ses', 'cloudflare'] as const
export type SendRouteKind = (typeof SEND_ROUTE_KINDS)[number]

export const isSendRouteKind = (kind: string): kind is SendRouteKind => (SEND_ROUTE_KINDS as readonly string[]).includes(kind)

export const ROUTE_LABELS: Record<SendRouteKind, string> = {
  get direct() {
    return i18n.t('settings:mail.sendRoute.kinds.direct')
  },
  get smtp() {
    return i18n.t('settings:mail.sendRoute.kinds.smtp')
  },
  postshiba: 'PostShiba',
  postmark: 'Postmark',
  resend: 'Resend',
  mailgun: 'Mailgun',
  ses: 'Amazon SES',
  get cloudflare() {
    return i18n.t('settings:mail.sendRoute.kinds.cloudflare')
  },
}

/** A route kind's label; an unknown kind (a newer server) shows as it is. */
export const routeLabel = (kind: string) => (isSendRouteKind(kind) ? ROUTE_LABELS[kind] : kind)

/** The kind of route a receiving provider makes with **Also send through this provider**. */
export const routeKindOfProvider = (kind: MailProviderKind): SendRouteKind => kind

/** One input of the send route form: a secret (write only) or a setting of `RouteSettings`. */
export interface FieldSpec {
  group: 'secrets' | 'settings'
  name: string
  label: string
  input: 'text' | 'password' | 'number' | 'select'
  /** Needed to create the route. */
  required: boolean
  placeholder?: string
  /** Help text for the label's info tip. */
  help?: string
  options?: { value: string; label: string }[]
  /** The starting value when the route sets none: the provider's documented value, which the user can change. */
  defaultValue?: string
  /** Only on a route of the root user (Admin → Mail). */
  instanceOnly?: boolean
}

const secret = (name: string, label: string, help?: string, required = true): FieldSpec => ({ group: 'secrets', name, label, input: 'password', required, help })
const setting = (name: string, label: string, extra: Partial<FieldSpec> = {}): FieldSpec => ({ group: 'settings', name, label, input: 'text', required: false, ...extra })

type SettingsKey = ParseKeys<'settings'>
type FieldKey = SettingsKey extends infer Key ? (Key extends `mail.sendRoute.fields.${infer Name}` ? Name : never) : never
type StepKey = SettingsKey extends infer Key ? (Key extends `mail.sendRoute.steps.${infer Name}` ? Name : never) : never

/** A field's words, read when the form is built so they follow the language. */
const f = (key: FieldKey) => i18n.t(`settings:mail.sendRoute.fields.${key}`)
/** The help of an events webhook secret, which starts with how to add it later. */
const laterHelp = (key: 'postshibaWebhookHelp' | 'resendWebhookHelp') => i18n.t(`settings:mail.sendRoute.fields.${key}`, { later: f('laterSecret') })

const spfField = () => setting('spf', f('spf'), { placeholder: 'include:spf.example.com', help: f('spfHelp') })
const smtpPort = () => setting('port', f('port'), { input: 'number', placeholder: '587', help: f('portHelp') })

/** The inputs each kind needs (the server's `RouteSecrets` and `RouteSettings`); `direct` needs none. */
export function routeFields(kind: SendRouteKind): FieldSpec[] {
  switch (kind) {
    case 'direct':
      return []
    case 'smtp':
      return [
        setting('host', f('host'), { required: true, placeholder: 'smtp.example.com' }),
        setting('security', f('security'), {
          input: 'select',
          options: [
            { value: 'starttls', label: f('securityStarttls') },
            { value: 'tls', label: f('securityTls') },
            { value: 'none', label: f('securityNone') },
          ],
          defaultValue: 'starttls',
          help: f('securityHelp'),
        }),
        smtpPort(),
        secret('username', f('username'), f('usernameHelp'), false),
        secret('password', f('password'), undefined, false),
        spfField(),
      ]
    case 'postshiba':
      return [
        // https://www.postshiba.com/docs/send-with-smtp: STARTTLS on 587 only
        setting('host', f('smtpHost'), { required: true, placeholder: 'smtp.postshiba.com', defaultValue: 'smtp.postshiba.com' }),
        { ...smtpPort(), defaultValue: '587', help: f('postshibaPortHelp') },
        secret('smtp_username', f('smtpUsername')),
        secret('smtp_password', f('smtpPassword')),
        secret('webhook_secret', f('eventsWebhookSecret'), laterHelp('postshibaWebhookHelp'), false),
        spfField(),
      ]
    case 'postmark':
      return [
        secret('server_token', f('serverToken'), f('serverTokenHelp')),
        setting('stream', f('stream'), { placeholder: 'outbound', defaultValue: 'outbound', help: f('streamHelp') }),
      ]
    case 'resend':
      return [
        secret('api_key', f('apiKey'), f('resendApiKeyHelp')),
        secret('webhook_secret', f('webhookSigningSecret'), laterHelp('resendWebhookHelp'), false),
      ]
    case 'mailgun':
      return [
        setting('region', f('region'), {
          input: 'select',
          options: [
            { value: 'us', label: 'US' },
            { value: 'eu', label: 'EU' },
            { value: 'au', label: 'AU' },
          ],
          defaultValue: 'us',
        }),
        secret('api_key', f('apiKey'), f('mailgunApiKeyHelp')),
        secret('webhook_signing_key', f('webhookSigningKey'), f('webhookSigningKeyHelp')),
        setting('base_url', f('baseUrl'), { instanceOnly: true, placeholder: 'https://api.mailgun.net', help: f('baseUrlHelp') }),
      ]
    case 'ses':
      return [
        setting('region', f('awsRegion'), { required: true, placeholder: 'us-east-1' }),
        secret('access_key_id', f('accessKeyId'), f('accessKeyIdHelp')),
        secret('secret_access_key', f('secretAccessKey')),
        setting('topic_arn', f('topicArn'), {
          placeholder: 'arn:aws:sns:…',
          help: f('topicArnHelp'),
        }),
      ]
    case 'cloudflare':
      return [
        setting('account_id', f('accountId'), { required: true, help: f('accountIdHelp') }),
        secret('api_token', f('apiToken'), f('apiTokenHelp')),
        spfField(),
      ]
  }
}

/** The secrets a receiving provider already has, which **Also send through this provider** reuses. */
const PROVIDER_PREFILLED: Partial<Record<SendRouteKind, readonly string[]>> = {
  mailgun: ['webhook_signing_key'],
  ses: ['access_key_id', 'secret_access_key'],
  resend: ['api_key'],
}

/** The select value that leaves a setting to the receiving provider (the server copies the provider's). */
export const PROVIDER_SETTING = 'provider'

/**
 * The inputs of the route form. A workspace route has no instance-only inputs and no plain SMTP (`none` is only for
 * a route of the root user to a private address). `fromProvider`: **Also send through this provider**, which asks
 * only for what the provider lacks; the region is the provider's unless the admin picks one.
 */
export function routeFormFields(kind: SendRouteKind, scope: 'instance' | 'workspace', fromProvider = false): FieldSpec[] {
  const prefilled = fromProvider ? (PROVIDER_PREFILLED[kind] ?? []) : []
  return routeFields(kind)
    .filter((field) => scope === 'instance' || !field.instanceOnly)
    .filter((field) => !(field.group === 'secrets' && prefilled.includes(field.name)))
    .map((field) => {
      if (field.name === 'security' && scope === 'workspace') return { ...field, options: field.options?.filter((option) => option.value !== 'none') }
      if (field.name === 'region' && fromProvider) {
        return field.options
          ? { ...field, required: false, options: [{ value: PROVIDER_SETTING, label: i18n.t('settings:mail.sendRoute.providerRegion') }, ...field.options], defaultValue: PROVIDER_SETTING }
          : { ...field, required: false, placeholder: i18n.t('settings:mail.sendRoute.providerRegion') }
      }
      return field
    })
}

export type FormValues = Record<string, string>

/** The form's starting text of each setting: the saved value, else the select's default. */
export function initialSettingValues(fields: FieldSpec[], settings: RouteSettings | null | undefined): FormValues {
  const values: FormValues = {}
  for (const field of fields.filter((spec) => spec.group === 'settings')) {
    const saved = (settings as Record<string, unknown> | null | undefined)?.[field.name]
    if (saved !== null && saved !== undefined && saved !== '') values[field.name] = String(saved)
    else if (field.defaultValue) values[field.name] = field.defaultValue
  }
  return values
}

/** "Largest message (MB)": empty (the kind's limit) or a positive number of megabytes. */
export function maxBytesValid(text: string): boolean {
  const value = text.trim()
  if (value === '') return true
  const number = Number(value)
  return Number.isFinite(number) && number > 0
}

/**
 * The settings the server gets: `base` (what the form does not show) with the form's values over it. PATCH replaces
 * the settings, so a change sends them all.
 */
export function settingsBody(fields: FieldSpec[], values: FormValues, maxBytes: string, base: RouteSettings | null | undefined): RouteSettings {
  const settings: Record<string, unknown> = { ...(base ?? {}) }
  for (const field of fields.filter((spec) => spec.group === 'settings')) {
    const value = (values[field.name] ?? '').trim()
    if (field.input === 'number') settings[field.name] = value === '' ? null : Number(value)
    else if (field.name === 'security') settings.security = value || 'starttls'
    else settings[field.name] = value === '' || value === PROVIDER_SETTING ? null : value
  }
  const bytes = maxBytes.trim()
  settings.max_message_bytes = bytes === '' ? 0 : Math.round(Number(bytes) * 1_000_000)
  return settings as RouteSettings
}

/** The secrets typed in: empty ones are left out (a change keeps them; the server makes the generated ones). */
export function secretsBody(fields: FieldSpec[], values: FormValues): Record<string, string> {
  const secrets: Record<string, string> = {}
  for (const field of fields.filter((spec) => spec.group === 'secrets')) {
    const value = (values[field.name] ?? '').trim()
    if (value !== '') secrets[field.name] = value
  }
  return secrets
}

/**
 * Whether the route form can be sent: required settings set, required secrets set on a new route, an SMTP login
 * whole on a new route, a port that is a number, and a valid size.
 */
export function routeFormReady(fields: FieldSpec[], form: { settings: FormValues; secrets: FormValues; maxBytes: string; editing: boolean }): boolean {
  const filled = (values: FormValues, name: string) => (values[name] ?? '').trim() !== ''
  for (const field of fields.filter((spec) => spec.required)) {
    if (field.group === 'secrets' && form.editing) continue
    if (!filled(field.group === 'settings' ? form.settings : form.secrets, field.name)) return false
  }
  for (const field of fields.filter((spec) => spec.input === 'number' && filled(form.settings, spec.name))) {
    const number = Number(form.settings[field.name]!.trim())
    if (!Number.isInteger(number) || number < 1 || number > 65_535) return false
  }
  const login = fields.some((field) => field.name === 'username') && fields.some((field) => field.name === 'password')
  if (login && !form.editing && filled(form.secrets, 'username') !== filled(form.secrets, 'password')) return false
  return maxBytesValid(form.maxBytes)
}

/** A route whose events Orbit refuses until the user pastes the provider's webhook signing secret. */
/** Whether the new route form shows the events URL: the kinds whose webhook secret the provider makes. */
export const eventsUrlInForm = (fields: FieldSpec[]) => fields.some((field) => field.name === 'webhook_secret')

/**
 * A new UUIDv7 (RFC 9562): 48 bits of Unix milliseconds, then random bits with the version and variant. The new route
 * form sends it as the route id, so it can show the events URL before the route exists.
 */
export function uuidV7(now = Date.now(), random: Uint8Array = crypto.getRandomValues(new Uint8Array(10))): string {
  const bytes = new Uint8Array(16)
  for (let index = 0; index < 6; index += 1) bytes[index] = Math.floor(now / 2 ** (8 * (5 - index))) % 256
  bytes.set(random, 6)
  bytes[6] = 0x70 | (bytes[6]! & 0x0f)
  bytes[8] = 0x80 | (bytes[8]! & 0x3f)
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export const missingEventSecret = (route: { kind: string; secrets_set: string[] }) =>
  (route.kind === 'postshiba' || route.kind === 'resend') && !route.secrets_set.includes('webhook_secret')

/** Secrets the server makes for a new route when none are given (it checks them on the events it receives), shown once. */
export function generatedSecrets(kind: SendRouteKind): string[] {
  if (kind === 'postmark') return ['webhook_user', 'webhook_password']
  if (kind === 'cloudflare') return ['event_secret']
  return []
}

export const SECRET_LABELS: Record<string, string> = {
  get webhook_user() {
    return i18n.t('settings:mail.sendRoute.generated.webhook_user')
  },
  get webhook_password() {
    return i18n.t('settings:mail.sendRoute.generated.webhook_password')
  },
  get event_secret() {
    return i18n.t('settings:mail.sendRoute.generated.event_secret')
  },
}

/** The size limit of a sent message (bytes, encoded) when the route sets none (spec §5.9). */
export function defaultMaxBytes(kind: SendRouteKind): number {
  switch (kind) {
    case 'postmark':
      return 10_000_000
    case 'cloudflare':
      return 26_214_400
    case 'ses':
      return 40_000_000
    case 'mailgun':
    case 'direct':
    case 'smtp':
    case 'postshiba':
    case 'resend':
      return 25_000_000
  }
}

const KNOWN_SPF: Partial<Record<SendRouteKind, string>> = {
  postmark: 'include:spf.mtasv.net',
  resend: 'include:amazonses.com',
  ses: 'include:amazonses.com',
  mailgun: 'include:mailgun.org',
}

/**
 * What the route adds to the domain's SPF record (as the server's `expected_spf`): Orbit's host for `direct`, the
 * provider's include, else the entry the admin set on the route; `null` while a relay has none.
 */
export function spfHint(kind: SendRouteKind, settings: Pick<RouteSettings, 'spf'> | null | undefined, hostname?: string | null): string | null {
  if (kind === 'direct') return `a:${hostname?.trim() || i18n.t('settings:mail.sendRoute.mailHostname')}`
  const known = KNOWN_SPF[kind]
  if (known) return known
  return settings?.spf?.trim() || null
}

/** "10 MB", "26.2 MB". */
export function megabytes(bytes: number): string {
  const value = bytes / 1_000_000
  return i18n.t('settings:mail.sendRoute.megabytes', { value: Number.isInteger(value) ? value : value.toFixed(1) })
}

export const TIER_LABELS: Record<SendTier, string> = {
  get new() {
    return i18n.t('settings:mail.sendRoute.tiers.new')
  },
  get standard() {
    return i18n.t('settings:mail.sendRoute.tiers.standard')
  },
  get custom() {
    return i18n.t('settings:mail.sendRoute.tiers.custom')
  },
  get unlimited() {
    return i18n.t('settings:mail.sendRoute.tiers.unlimited')
  },
}

/** The choices of the undo send delay, in seconds. */
export const UNDO_SECONDS = [0, 5, 10, 20, 30] as const

/**
 * What to set up at the provider for a route: its events webhook and the domain's records there. `eventSecretFromProvider`:
 * a Cloudflare route made from a receiving provider, whose Email Worker already has the queue handler and the secret.
 */
export function routeSetupSteps(kind: SendRouteKind, eventSecretFromProvider = false): string[] {
  const steps = (...keys: StepKey[]) => keys.map((key) => i18n.t(`settings:mail.sendRoute.steps.${key}`))
  switch (kind) {
    case 'direct':
      return steps('direct.spf', 'direct.ptr', 'direct.bounces')
    case 'smtp':
      return steps('smtp.spf', 'smtp.bounces')
    case 'postshiba':
      return steps('postshiba.webhook', 'postshiba.secret', 'postshiba.records')
    case 'postmark':
      return steps('postmark.webhook', 'postmark.events', 'postmark.records')
    case 'resend':
      return steps('resend.webhook', 'resend.secret', 'resend.records')
    case 'mailgun':
      return steps('mailgun.webhook', 'mailgun.records')
    case 'ses':
      return steps('ses.identity', 'ses.configurationSet', 'ses.subscribe', 'ses.topic')
    case 'cloudflare':
      if (eventSecretFromProvider) return steps('cloudflare.onboard', 'cloudflare.queue', 'cloudflare.bindQueue', 'cloudflare.eventsUrl')
      return steps('cloudflare.onboard', 'cloudflare.queue', 'cloudflare.deployWorker')
  }
}

/** The records the route's provider needs on `domain`, next to Orbit's DKIM and DMARC; `null`: none. */
export function routeRecordsNote(kind: SendRouteKind, domain: string): string | null {
  if (kind === 'direct') return null
  return i18n.t(`settings:mail.sendRoute.recordsNote.${kind}`, { domain })
}

/**
 * The Cloudflare Worker that reads the event queue and posts each batch to Orbit, signed with the event secret (else
 * the Email Worker's signing secret). The same `queue` handler as the Email Worker of a Cloudflare provider
 * (`crates/mail/src/inbound/cloudflare.rs`); the route view carries no script, so a route without that Worker gets
 * this one.
 */
export const CLOUDFLARE_EVENTS_WORKER = `export default {
  async queue(batch, env) {
    const body = JSON.stringify(batch.messages.map((message) => message.body))
    const timestamp = Math.floor(Date.now() / 1000).toString()
    const encoder = new TextEncoder()
    const key = await crypto.subtle.importKey('raw', encoder.encode(env.ORBIT_EVENT_SECRET || env.ORBIT_SIGNING_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
    const mac = await crypto.subtle.sign('HMAC', key, encoder.encode(\`\${timestamp}.\${body}\`))
    const signature = [...new Uint8Array(mac)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
    const response = await fetch(env.ORBIT_EVENTS_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-orbit-timestamp': timestamp, 'x-orbit-signature': signature },
      body,
    })
    // an error makes the queue deliver the batch again
    if (!response.ok) throw new Error(\`Orbit answered \${response.status}\`)
  },
}
`

/** The events URL to paste at the provider: Postmark's holds its basic auth credentials. */
export function eventsUrlWithLogin(url: string, login: { user: string; password: string } | null): string {
  if (!login) return url
  const [scheme, rest] = url.split('://')
  return rest ? `${scheme}://${encodeURIComponent(login.user)}:${encodeURIComponent(login.password)}@${rest}` : url
}

/**
 * `iso` as the value of a `datetime-local` input in `timeZone` (`2026-11-20T09:00`): the server reads a time without
 * an offset in that zone. `''` without a time.
 */
export function localInputValue(iso: string | null | undefined, timeZone: string): string {
  if (!iso) return ''
  const at = new Date(iso)
  if (Number.isNaN(at.getTime())) return ''
  let parts: Intl.DateTimeFormatPart[]
  try {
    parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(at)
  } catch {
    return ''
  }
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((entry) => entry.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}T${part('hour')}:${part('minute')}`
}

/** The limits of a tier as rows: what a member and the workspace may send. */
export function limitRows(limits: Limits | null): { label: string; value: string }[] {
  if (!limits) return [{ label: i18n.t('settings:mail.sendRoute.limits.title'), value: i18n.t('settings:mail.sendRoute.limits.none') }]
  const number = (value: number) => value.toLocaleString('en-US')
  return [
    { label: i18n.t('settings:mail.sendRoute.limits.member'), value: i18n.t('settings:mail.sendRoute.limits.rate', { hour: number(limits.per_user_hour), day: number(limits.per_user_day) }) },
    { label: i18n.t('settings:mail.sendRoute.limits.workspace'), value: i18n.t('settings:mail.sendRoute.limits.rate', { hour: number(limits.per_ws_hour), day: number(limits.per_ws_day) }) },
    { label: i18n.t('settings:mail.sendRoute.limits.recipients'), value: number(limits.max_recipients) },
  ]
}

/** `2.5 %`; under 1 % with two decimals (`0.25 %`), as the complaint limits are that small. */
export function percent(value: number): string {
  if (Number.isInteger(value)) return `${value} %`
  return `${Number(value.toFixed(value < 1 ? 2 : 1))} %`
}

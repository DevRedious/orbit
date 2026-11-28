// Delivery of sent mail in plain words (§9.1 U10): the status of each recipient, the summary of a message, why a
// recipient bounced, why an Outbox message waits, and whether a vacation reply is on.
import type { MailboxKind, MailOutboundRecipient, MailVacation } from '@orbit/api/generated/types.gen'
import { ApiProblem } from '@orbit/api/problem'
import { i18n } from '@/i18n'
import { problemMessage } from '@/i18n/problem'

export type DeliveryLabel = 'Sending' | 'Delivered' | 'Delayed' | 'Bounced' | 'Suppressed' | 'Partly delivered'

const DELIVERY_LABEL_KEYS = {
  Sending: 'sending',
  Delivered: 'delivered',
  Delayed: 'delayed',
  Bounced: 'bounced',
  Suppressed: 'suppressed',
  'Partly delivered': 'partlyDelivered',
} as const satisfies Record<DeliveryLabel, string>

/** The words a summary label shows in the UI language (`DeliveryLabel` itself is an identifier). */
export const deliveryLabelText = (label: DeliveryLabel) => i18n.t(`mail:delivery.summary.${DELIVERY_LABEL_KEYS[label]}`)

/** What a recipient shows. */
export type RecipientState = 'sending' | 'delivered' | 'delayed' | 'bounced' | 'suppressed' | 'cancelled'

export type DeliveryRecipient = Pick<MailOutboundRecipient, 'address' | 'status' | 'delayed'>

/**
 * A recipient's state: queued, sending and deferred are "sending" until the server says the first attempt is more
 * than 4 hours ago (`delayed`). "Delivered" means the next server accepted it.
 */
export function recipientState(recipient: DeliveryRecipient): RecipientState {
  switch (recipient.status) {
    case 'delivered':
    case 'bounced':
    case 'suppressed':
    case 'cancelled':
      return recipient.status
    case 'deferred':
      return recipient.delayed ? 'delayed' : 'sending'
    default:
      return 'sending'
  }
}

/** What a recipient's state shows. */
export const recipientLabel = (state: RecipientState) => i18n.t(`mail:delivery.state.${state}`)

/**
 * The status line of a sent message, and the addresses that bounced. A delay shows first (the sender may want to
 * act), then a recipient still on its way; when every recipient is final: all delivered, some delivered, else
 * bounced (or only suppressed). Cancelled recipients never go and do not count.
 */
export function deliverySummary(recipients: readonly DeliveryRecipient[]): { label: DeliveryLabel; bounced: string[] } {
  const states: RecipientState[] = recipients.map(recipientState).filter((state) => state !== 'cancelled')
  const bounced = recipients.filter((recipient) => recipientState(recipient) === 'bounced').map((recipient) => recipient.address)
  const has = (state: RecipientState) => states.includes(state)
  let label: DeliveryLabel
  if (states.length === 0 || (!has('delayed') && has('sending'))) label = 'Sending'
  else if (has('delayed')) label = 'Delayed'
  else if (states.every((state) => state === 'delivered')) label = 'Delivered'
  else if (has('delivered')) label = 'Partly delivered'
  else if (has('bounced')) label = 'Bounced'
  else label = 'Suppressed'
  return { label, bounced }
}

const BOUNCE_REASONS = new Set(['hard', 'gave_up', 'route', 'unreadable'] as const)
const isBounceReason = (kind: string): kind is 'hard' | 'gave_up' | 'route' | 'unreadable' => (BOUNCE_REASONS as ReadonlySet<string>).has(kind)

/** Why a recipient bounced, by `bounce_kind`. Orbit's own refusal (`rejected`) is its text in `last_response`. */
export function bounceReason(kind: string | null | undefined, lastResponse: string | null | undefined): string {
  if (kind === 'rejected') return lastResponse?.trim() || i18n.t('mail:delivery.bounce.rejected')
  return kind && isBounceReason(kind) ? i18n.t(`mail:delivery.bounce.${kind}`) : i18n.t('mail:delivery.bounce.unknown')
}

/** Why a suppressed recipient was not sent to. */
export const suppressedReason = () => i18n.t('mail:delivery.suppressed')

type HoldKey =
  | 'rate_limit'
  | 'paused'
  | 'dkim_inactive'
  | 'domain_unverified'
  | 'inbound_not_live'
  | 'no_route'
  | 'mailbox_suspended'
  | 'file_missing'
  | 'link_origin_missing'
  | 'link_forwarded'
  | 'link_inline'
  | 'send_as_denied'
  | 'invalid_address'
  | 'no_recipients'
  | 'draft_missing'
  | 'build_failed'
  | 'decrypt_failed'
  | 'storage_quota'
  | 'release_failed'
  | 'release_error'

/** A hold reason whose text is read in the UI language when it shows. */
const hold = (key: HoldKey, problem: boolean) => ({
  get text() {
    return i18n.t(`mail:outbox.hold.${key}`)
  },
  problem,
})

/**
 * Why a message waits in the Outbox (`hold_reason`): every reason the server writes. `limit`: delivery waits for the
 * send limit. The readiness reasons (`domain_unverified` … `mailbox_suspended`) hold a message whose domain or mailbox
 * stopped being ready before its time; it goes once they are ready again.
 */
export const HOLD_REASONS: Record<string, { readonly text: string; problem: boolean }> = {
  rate_limit: hold('rate_limit', false),
  limit: hold('rate_limit', false),
  paused: hold('paused', true),
  dkim_inactive: hold('dkim_inactive', true),
  domain_unverified: hold('domain_unverified', true),
  inbound_not_live: hold('inbound_not_live', true),
  no_route: hold('no_route', true),
  mailbox_suspended: hold('mailbox_suspended', true),
  file_missing: hold('file_missing', true),
  link_origin_missing: hold('link_origin_missing', true),
  link_forwarded: hold('link_forwarded', true),
  link_inline: hold('link_inline', true),
  send_as_denied: hold('send_as_denied', true),
  invalid_address: hold('invalid_address', true),
  no_recipients: hold('no_recipients', true),
  draft_missing: hold('draft_missing', true),
  build_failed: hold('build_failed', true),
  decrypt_failed: hold('decrypt_failed', true),
  storage_quota: hold('storage_quota', true),
  release_failed: hold('release_failed', true),
  release_error: hold('release_error', true),
}

export interface OutboxItemStatus {
  text: string
  /** It will not go by itself: the row shows the reason as a warning. */
  problem: boolean
  /** Still held: Cancel brings the draft back. */
  canCancel: boolean
}

/** The status of an Outbox row: why it waits, or when it goes. */
export function outboxStatus(
  item: { status: string; hold_reason?: string | null; release_at: string },
  now: Date,
): OutboxItemStatus {
  const canCancel = item.status === 'held'
  if (item.hold_reason) {
    const reason = HOLD_REASONS[item.hold_reason]
    return reason ? { text: reason.text, problem: reason.problem, canCancel } : { text: i18n.t('mail:outbox.hold.unknown'), problem: true, canCancel }
  }
  const seconds = Math.ceil((new Date(item.release_at).getTime() - now.getTime()) / 1000)
  if (!canCancel || seconds <= 0) return { text: i18n.t('mail:outbox.sending'), problem: false, canCancel }
  const text = seconds < 60 ? i18n.t('mail:outbox.sendingInSeconds', { seconds }) : i18n.t('mail:outbox.sendingInMinutes', { minutes: Math.ceil(seconds / 60) })
  return { text, problem: false, canCancel }
}

/** `on` between the start (inclusive) and the end (exclusive); `scheduled` before the start. */
export function vacationState(vacation: Pick<MailVacation, 'enabled' | 'starts_at' | 'ends_at'>, now: Date): 'off' | 'on' | 'scheduled' {
  if (!vacation.enabled) return 'off'
  if (vacation.ends_at && new Date(vacation.ends_at).getTime() <= now.getTime()) return 'off'
  if (vacation.starts_at && new Date(vacation.starts_at).getTime() > now.getTime()) return 'scheduled'
  return 'on'
}

/** Why **Retry** failed: a purged recipient (after 90 days) is too old; else the server's text. */
export function retryErrorText(error: unknown): string {
  if (error instanceof ApiProblem && error.code === 'recipient_expired') return i18n.t('mail:delivery.retryExpired')
  const fallback = i18n.t('mail:delivery.retryFailed')
  return error instanceof ApiProblem && error.detail ? problemMessage(error, fallback) : fallback
}

/** The tag after a recipient's address: Bcc recipients are marked (only the sender sees them). */
export const recipientTag = (kind: string): string | null => (kind === 'bcc' ? i18n.t('mail:delivery.bcc') : null)

/**
 * Who may change a mailbox's vacation reply (the server's rule): a personal mailbox only its owner, a shared one a
 * member with `mail.manage`.
 */
export function mayChangeVacation(kind: MailboxKind, viewer: { owner: boolean; canManage: boolean }): boolean {
  return kind === 'personal' ? viewer.owner : viewer.canManage
}

/**
 * Whether a reply found held (409 `draft_sending`, at `since`) still is, from the Outbox and Scheduled lists:
 * `unknown` until every list was read after `since`, then `held` while one lists it as `held`, else `gone` (sent or
 * undone).
 */
export function heldReplyState(
  outboundId: string,
  since: number,
  lists: ReadonlyArray<{ items: ReadonlyArray<{ id: string; status: string }>; updatedAt: number }>,
): 'held' | 'gone' | 'unknown' {
  if (lists.some((list) => list.updatedAt < since)) return 'unknown'
  return lists.some((list) => list.items.some((item) => item.id === outboundId && item.status === 'held')) ? 'held' : 'gone'
}

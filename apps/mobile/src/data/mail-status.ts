/**
 * Delivery of sent mail in plain words (the web's `mailStatus.ts`, §9.1 U10): each recipient's state, the summary line
 * of a sent message, why a recipient bounced, and why an Outbox message waits. No React.
 */
import type { MailOutboundRecipient } from '@orbit/api/generated/types.gen'
import type enMail from '@orbit/i18n/locales/en/mail'
import i18n from 'i18next'

export type DeliveryLabel = 'Sending' | 'Delivered' | 'Delayed' | 'Bounced' | 'Suppressed' | 'Partly delivered'
export type RecipientState = 'sending' | 'delivered' | 'delayed' | 'bounced' | 'suppressed' | 'cancelled'

type DeliveryRecipient = Pick<MailOutboundRecipient, 'address' | 'status' | 'delayed'>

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

/** A recipient's state in the UI language, read at each access. */
export const RECIPIENT_LABEL: Record<RecipientState, string> = {
  get sending() {
    return i18n.t('mail:delivery.state.sending')
  },
  get delivered() {
    return i18n.t('mail:delivery.state.delivered')
  },
  get delayed() {
    return i18n.t('mail:delivery.state.delayed')
  },
  get bounced() {
    return i18n.t('mail:delivery.state.bounced')
  },
  get suppressed() {
    return i18n.t('mail:delivery.state.suppressed')
  },
  get cancelled() {
    return i18n.t('mail:delivery.state.cancelled')
  },
}

const SUMMARY_KEY = { Sending: 'sending', Delivered: 'delivered', Delayed: 'delayed', Bounced: 'bounced', Suppressed: 'suppressed', 'Partly delivered': 'partlyDelivered' } as const

/** The summary line's label (`deliverySummary().label`, an English code) in the UI language. */
export const deliveryLabelText = (label: DeliveryLabel) => i18n.t(`mail:delivery.summary.${SUMMARY_KEY[label]}`)

/** The status line of a sent message: a delay first, then a recipient on its way, then delivered, partly, bounced. */
export function deliverySummary(recipients: readonly DeliveryRecipient[]): { label: DeliveryLabel; state: RecipientState; failed: number } {
  const states: RecipientState[] = recipients.map(recipientState).filter((state) => state !== 'cancelled')
  const has = (state: RecipientState) => states.includes(state)
  let label: DeliveryLabel
  if (states.length === 0 || (!has('delayed') && has('sending'))) label = 'Sending'
  else if (has('delayed')) label = 'Delayed'
  else if (states.every((state) => state === 'delivered')) label = 'Delivered'
  else if (has('delivered')) label = 'Partly delivered'
  else if (has('bounced')) label = 'Bounced'
  else label = 'Suppressed'
  const state: RecipientState = label === 'Partly delivered' ? 'bounced' : (label.toLowerCase() as RecipientState)
  return { label, state, failed: states.filter((entry) => entry === 'bounced' || entry === 'suppressed').length }
}

const BOUNCE_REASONS = ['hard', 'gave_up', 'route', 'unreadable'] as const
const isBounceReason = (kind: string): kind is (typeof BOUNCE_REASONS)[number] => (BOUNCE_REASONS as readonly string[]).includes(kind)

/** Why a recipient did not get the message, or `null` when it did (or still may). */
export function recipientProblem(recipient: Pick<MailOutboundRecipient, 'status' | 'delayed' | 'bounce_kind' | 'last_response'>): string | null {
  const state = recipientState({ ...recipient, address: '' })
  if (state === 'suppressed') return i18n.t('mail:delivery.suppressed')
  if (state !== 'bounced') return null
  if (recipient.bounce_kind === 'rejected') return recipient.last_response?.trim() || i18n.t('mail:delivery.bounce.rejected')
  return recipient.bounce_kind && isBounceReason(recipient.bounce_kind) ? i18n.t(`mail:delivery.bounce.${recipient.bounce_kind}`) : i18n.t('mail:delivery.bounce.unknown')
}

/** Why an Outbox message waits (`mail:outbox.hold.*`), and whether it is a problem; `limit` is an older code of `rate_limit`. */
const HOLD_REASONS: Record<string, { key: Exclude<keyof typeof enMail.outbox.hold, 'unknown'>; problem: boolean }> = {
  rate_limit: { key: 'rate_limit', problem: false },
  limit: { key: 'rate_limit', problem: false },
  paused: { key: 'paused', problem: true },
  dkim_inactive: { key: 'dkim_inactive', problem: true },
  domain_unverified: { key: 'domain_unverified', problem: true },
  inbound_not_live: { key: 'inbound_not_live', problem: true },
  no_route: { key: 'no_route', problem: true },
  mailbox_suspended: { key: 'mailbox_suspended', problem: true },
  file_missing: { key: 'file_missing', problem: true },
  link_origin_missing: { key: 'link_origin_missing', problem: true },
  link_forwarded: { key: 'link_forwarded', problem: true },
  link_inline: { key: 'link_inline', problem: true },
  send_as_denied: { key: 'send_as_denied', problem: true },
  invalid_address: { key: 'invalid_address', problem: true },
  no_recipients: { key: 'no_recipients', problem: true },
  draft_missing: { key: 'draft_missing', problem: true },
  build_failed: { key: 'build_failed', problem: true },
  decrypt_failed: { key: 'decrypt_failed', problem: true },
  storage_quota: { key: 'storage_quota', problem: true },
  release_failed: { key: 'release_failed', problem: true },
  release_error: { key: 'release_error', problem: true },
}

/** An Outbox or Scheduled row: why it waits or when it goes, and whether Cancel send still works. */
export function outboxStatus(item: { status: string; hold_reason?: string | null; release_at: string }, now: Date): { text: string; problem: boolean; canCancel: boolean } {
  const canCancel = item.status === 'held'
  if (item.hold_reason) {
    const hold = HOLD_REASONS[item.hold_reason]
    return hold ? { text: i18n.t(`mail:outbox.hold.${hold.key}`), problem: hold.problem, canCancel } : { text: i18n.t('mail:outbox.hold.unknown'), problem: true, canCancel }
  }
  const seconds = Math.ceil((new Date(item.release_at).getTime() - now.getTime()) / 1000)
  if (!canCancel || seconds <= 0) return { text: i18n.t('mail:outbox.sending'), problem: false, canCancel }
  return { text: seconds < 60 ? i18n.t('mail:outbox.sendingInSeconds', { seconds }) : i18n.t('mail:outbox.sendingInMinutes', { minutes: Math.ceil(seconds / 60) }), problem: false, canCancel }
}

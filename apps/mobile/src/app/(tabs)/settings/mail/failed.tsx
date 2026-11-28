import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { MailManagerPage } from '../../../../components/settings/mail/MailboxManagersOnly'
import { Badge, Note, SettingsCard, SettingsRow } from '../../../../components/settings/Shell'
import { mailSettingsKeys, REJECT_REASONS, type MailFailedReceipt, type MailRejectedDelivery } from '../../../../data/mail-mailboxes-api'
import { dateTime, mailProblem } from '../../../../data/mail-settings'
import { formatSize } from '../../../../data/workspace-settings-api'
import { useFailedReceipts, useRetryReceipt } from '../../../../hooks/mail-mailboxes'
import { useOrbit } from '../../../../orbit-context'
import { Button, EmptyState, Text } from '../../../../ui'

/**
 * The web's Settings → Mail → Failed messages: messages Orbit accepted but could not file into their mailboxes
 * (`failed`), or that have waited for over an hour without a job (`stuck`), and the deliveries no mailbox took.
 */
export default function FailedMailScreen() {
  const queryClient = useQueryClient()
  const { workspaceId } = useOrbit()
  const { t } = useTranslation('settings')
  return (
    <MailManagerPage title={t('mail.failed.title')} onRefresh={() => queryClient.refetchQueries({ queryKey: mailSettingsKeys.receipts(workspaceId) })}>
      <FailedMail />
    </MailManagerPage>
  )
}

function FailedMail() {
  const { t } = useTranslation(['settings', 'common'])
  const receipts = useFailedReceipts()
  if (receipts.isPending) {
    return (
      <SettingsCard title={t('mail.failed.title')}>
        <Note loading>{t('mail.failed.loading')}</Note>
      </SettingsCard>
    )
  }
  if (receipts.isError) {
    return (
      <SettingsCard title={t('mail.failed.title')}>
        <View className="flex-row items-center gap-2">
          <View className="min-w-0 flex-1">
            <Note error>{mailProblem(receipts.error, t('mail.failed.loadFailed'))}</Note>
          </View>
          <Button label={t('common:retry')} variant="ghost" onPress={() => void receipts.refetch()} />
        </View>
      </SettingsCard>
    )
  }
  const { count: total, receipts: rows, rejected } = receipts.data
  if (total === 0 && rejected.length === 0) return <EmptyState icon="smsTracking" title={t('mail.failed.emptyTitle')} description={t('mail.failed.emptyDescription')} />
  const shown = rows.length < total ? t('mail.failed.newestShown', { count: rows.length }) : ''
  return (
    <>
      {total > 0 ? (
        <SettingsCard title={t('mail.failed.title')} description={t('mail.failed.phoneDescription', { count: total, shown })} flush>
          {rows.map((receipt, index) => (
            <ReceiptRow key={receipt.id} receipt={receipt} first={index === 0} />
          ))}
        </SettingsCard>
      ) : null}
      {rejected.length > 0 ? <NotDelivered rejected={rejected} /> : null}
    </>
  )
}

/** The web's table row as a list row: a phone has no room for its six columns. */
function ReceiptRow({ receipt, first }: { receipt: MailFailedReceipt; first: boolean }) {
  const { t } = useTranslation(['settings', 'common'])
  const retry = useRetryReceipt()
  const [notice, setNotice] = useState<{ text: string; error?: boolean }>()
  const sender = receipt.mail_from ?? t('mail.failed.nullSender')
  return (
    <SettingsRow first={first}>
      <View className="min-w-0 flex-1 gap-1">
        <View className="flex-row flex-wrap items-center gap-2">
          <Badge label={receipt.status === 'failed' ? t('mail.failed.failedBadge') : t('mail.failed.stuckBadge')} tone={receipt.status === 'failed' ? 'destructive' : 'outline'} />
          <Text numberOfLines={1} className="min-w-0 shrink font-noto-medium text-[13px]">
            {sender}
          </Text>
        </View>
        <Text className="text-[12px] leading-[16px] text-muted-foreground">
          {`${dateTime(receipt.received_at)} · ${formatSize(receipt.size)} · ${t('mail.failed.attempts', { count: receipt.attempts })}`}
        </Text>
        <Text className="text-[12px] leading-[16px] text-muted-foreground">
          {receipt.error ?? (receipt.status === 'stuck' ? t('mail.failed.stuckHint') : t('mail.failed.noError'))}
        </Text>
        {notice ? <Note error={notice.error}>{notice.text}</Note> : null}
      </View>
      <Button
        label={retry.isPending ? t('mail.failed.retrying') : t('common:retry')}
        variant="outline"
        size="sm"
        disabled={retry.isPending}
        onPress={() => {
          setNotice(undefined)
          retry.mutate(receipt.id, {
            onSuccess: () => setNotice({ text: t('mail.failed.retried') }),
            onError: (error) => setNotice({ text: mailProblem(error, t('mail.failed.retryFailed')), error: true }),
          })
        }}
      />
    </SettingsRow>
  )
}

/** Mail a provider accepted that Orbit could not deliver, so the sender got no bounce. Kept for 30 days. */
function NotDelivered({ rejected }: { rejected: MailRejectedDelivery[] }) {
  const { t } = useTranslation('settings')
  return (
    <SettingsCard
      title={t('mail.failed.notDeliveredTitle')}
      description={t('mail.failed.notDeliveredDescription')}
      flush
    >
      {rejected.map((entry, index) => (
        <SettingsRow key={`${entry.received_at}:${entry.recipient}`} first={index === 0}>
          <View className="min-w-0 flex-1 gap-0.5">
            <Text numberOfLines={1} className="font-noto-medium text-[13px]">
              {entry.recipient}
            </Text>
            <Text numberOfLines={1} className="text-[12px] leading-[16px] text-muted-foreground">
              {t('mail.failed.fromLine', { sender: entry.mail_from ?? t('mail.failed.nullSender'), date: dateTime(entry.received_at) })}
            </Text>
            <Text className="text-[12px] leading-[16px] text-muted-foreground">{t('mail.failed.reason', { reason: REJECT_REASONS[entry.reason], provider: entry.provider_name })}</Text>

          </View>
        </SettingsRow>
      ))}
    </SettingsCard>
  )
}

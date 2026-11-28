import { router } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'

import * as chat from '../../data/chat-api'
import { i18n } from '../../i18n'
import type { MessageRecord } from '../../data/orbit'
import { showError, useChatWrite, useIsBlocked, useSetBlocked } from '../../hooks/chat'
import { useOrbit } from '../../orbit-context'
import { useTheme } from '../../theme'
import { Icon, Input, Text } from '../../ui'
import { ActionSheet, FormSheet, type SheetItem } from './Sheet'

/** `label` is read in the current language each time. */
export const REPORT_REASONS: readonly { value: chat.ChatReportReason; label: string }[] = (['spam', 'harassment', 'inappropriate', 'other'] as const).map((value) => ({
  value,
  get label() {
    return i18n.t(`chat:dialogs.report.reasons.${value}`)
  },
}))

export const REPORT_NOTE_MAX = 500

/** Report a message: a reason, an optional note, then the thank-you. Shows while `message` is set; each opening starts empty. */
export function ReportSheet({ message, onClose }: { message: MessageRecord | null; onClose: () => void }) {
  const { t } = useTranslation('chat')
  const { colors } = useTheme()
  const { client, workspaceId } = useOrbit()
  const [openFor, setOpenFor] = useState<string | null>(null)
  const [reason, setReason] = useState<chat.ChatReportReason | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  // reset when it opens, not when it closes, so the sheet keeps its content while it slides away
  if (message && message.id !== openFor) {
    setOpenFor(message.id)
    setReason(null)
    setNote('')
    setSent(false)
  }
  if (!message && openFor !== null) setOpenFor(null)

  const submit = async () => {
    if (!message || !reason) return
    setBusy(true)
    try {
      await chat.reportMessage(client, workspaceId, message.id, reason, note.trim())
      setSent(true)
    } catch (error) {
      showError(t('mobile.errors.reportMessage'), error)
    } finally {
      setBusy(false)
    }
  }

  if (sent) {
    return (
      <FormSheet visible={message !== null} title={t('mobile.report.sentTitle')} onClose={onClose}>
        <View className="items-center gap-3 pt-6">
          <Icon name="checkCircle" size={32} color={colors.primary} />
          <Text className="text-center text-[14px] leading-[21px]">{t('dialogs.report.sent')}</Text>
        </View>
      </FormSheet>
    )
  }
  return (
    <FormSheet visible={message !== null} title={t('dialogs.report.title')} submitLabel={t('dialogs.report.submit')} canSubmit={reason !== null} busy={busy} onSubmit={() => void submit()} onClose={onClose}>
      <View className="gap-2">
        <Text className="font-noto-medium text-[14px] leading-[19.25px]">{t('dialogs.report.reason')}</Text>
        <View accessibilityRole="radiogroup" className="rounded-lg border border-input overflow-hidden">
          {REPORT_REASONS.map((option, index) => {
            const selected = option.value === reason
            return (
              <Pressable
                key={option.value}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={option.label}
                onPress={() => setReason(option.value)}
                className={`h-11 flex-row items-center gap-2 px-3 border-input ${index === 0 ? 'border-t-0' : 'border-t'} ${selected ? 'bg-muted' : ''} active:bg-muted`}
              >
                <Text className="font-noto-medium text-[14px] flex-1">{option.label}</Text>
                {selected ? <Icon name="check" size={16} color={colors.primary} /> : null}
              </Pressable>
            )
          })}
        </View>
      </View>
      <Input
        label={t('dialogs.report.note')}
        help={t('mobile.report.noteHelp', { max: REPORT_NOTE_MAX })}
        value={note}
        onChangeText={setNote}
        maxLength={REPORT_NOTE_MAX}
        multiline
      />
    </FormSheet>
  )
}

/** What a tap on an author shows: send them a message, and block or unblock them. Shows while `person` is set. */
export function PersonSheet({ person, onClose }: { person: { id: string; name: string } | null; onClose: () => void }) {
  const { t } = useTranslation('chat')
  const isBlocked = useIsBlocked()
  const setBlocked = useSetBlocked()
  const run = useChatWrite()
  const items: SheetItem[] = person
    ? [
        {
          key: 'message',
          label: t('composer.sendMessage'),
          icon: 'messages2',
          onPress: async () => {
            const dm = await run(t('mobile.errors.openConversation'), (client, workspaceId) => chat.openDm(client, workspaceId, [person.id]))
            if (dm) router.push(`/chat/${dm.id}`)
          },
        },
        isBlocked(person.id)
          ? { key: 'unblock', label: t('messages.actions.unblock'), icon: 'unlock', onPress: () => void setBlocked(person, false) }
          : { key: 'block', label: t('messages.actions.block'), icon: 'shieldCross', destructive: true, onPress: () => void setBlocked(person, true) },
      ]
    : []
  return <ActionSheet visible={person !== null} title={person?.name} items={items} onClose={onClose} />
}

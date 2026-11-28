import { router } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { type ConversationAction, conversationActions, conversationPermissions } from '../../data/chat'
import * as chat from '../../data/chat-api'
import type { ConversationRecord } from '../../data/orbit'
import { confirmAction, useChatWrite, useIsChatAdmin } from '../../hooks/chat'
import { useOrbit } from '../../orbit-context'
import { useChatStates } from '../../queries'
import type { IconName } from '../../ui'
import { EditChannelSheet } from './ChannelSheets'
import { ActionSheet, type SheetItem } from './Sheet'

const NOTIFY = [
  { value: 'all', label: 'sidebar.menu.notifyAll' },
  { value: 'mentions', label: 'sidebar.menu.notifyMentions' },
  { value: 'muted', label: 'sidebar.menu.notifyMuted' },
] as const

/**
 * A conversation's `…` sheet: the web's `ConversationMenuItems`, for the sidebar row or the conversation header. It
 * owns the sheets it opens (notifications, Edit channel).
 */
export function ConversationOptions({ conversation, title, placement, visible, onClose }: { conversation: ConversationRecord; title: string; placement: 'row' | 'header'; visible: boolean; onClose: () => void }) {
  const { t } = useTranslation('chat')
  const { user } = useOrbit()
  const admin = useIsChatAdmin()
  const state = useChatStates().data?.find((item) => item.conversation_id === conversation.id)
  const run = useChatWrite()
  const [next, setNext] = useState<'notify' | 'edit' | null>(null)
  const id = conversation.id
  const permissions = conversationPermissions(conversation, user.id, admin)
  const notifyKey = NOTIFY.find((option) => option.value === state?.notify)?.label
  const notifyLabel = notifyKey ? t(notifyKey) : undefined

  const leave = async () => {
    // leaving a private channel removes it for the user: they need an invitation to come back
    const confirmed = await confirmAction(t('sidebar.actions.leaveTitle', { name: conversation.name }), t('sidebar.actions.leaveDescription'), t('sidebar.menu.leaveChannel'))
    if (!confirmed) return
    if ((await run(t('mobile.errors.leaveChannel'), (client, workspaceId) => chat.leaveChannel(client, workspaceId, id))) && placement === 'header') router.navigate('/chat')
  }
  const archive = async () => {
    const confirmed = await confirmAction(t('sidebar.actions.archiveTitle', { name: conversation.name }), t('sidebar.actions.archiveDescription'), t('sidebar.menu.archiveChannel'))
    if (!confirmed) return
    if ((await run(t('mobile.errors.archiveChannel'), (client, workspaceId) => chat.archiveChannel(client, workspaceId, id))) && placement === 'header') router.navigate('/chat')
  }

  const item = (key: ConversationAction): SheetItem => {
    const entry = (label: string, icon: IconName, onPress: () => void, destructive = false): SheetItem => ({ key, label, icon, onPress, destructive })
    switch (key) {
      case 'mark-read':
        return entry(t('sidebar.menu.markAsRead'), 'checkCircle', () => void run(t('mobile.errors.markRead'), (client, workspaceId) => chat.markRead(client, workspaceId, id)))
      case 'favorite':
        return entry(state?.favorite ? t('sidebar.menu.removeStar') : t('sidebar.menu.star'), 'star', () =>
          void run(state?.favorite ? t('mobile.errors.removeStar') : t('mobile.errors.addStar'), (client, workspaceId) => chat.setConversationState(client, workspaceId, id, { favorite: !state?.favorite })),
        )
      case 'notify':
        return entry(notifyLabel ? t('mobile.options.notificationsWith', { setting: notifyLabel }) : t('sidebar.menu.notifications'), 'bell', () => setNext('notify'))
      case 'threads':
        return entry(t('conversation.header.threads'), 'layer', () => router.push(`/chat/${id}/threads`))
      case 'pins':
        return entry(t('conversation.header.pins'), 'pinTack', () => router.push(`/chat/${id}/pins`))
      case 'files':
        return entry(t('conversation.header.files'), 'attach', () => router.push(`/chat/${id}/files`))
      case 'members':
        return entry(t('conversation.header.members'), 'people', () => router.push(`/chat/${id}/members`))
      case 'edit':
        return entry(t('sidebar.menu.editChannel'), 'edit', () => setNext('edit'))
      case 'leave':
        return entry(t('sidebar.menu.leaveChannel'), 'logout', () => void leave())
      case 'archive':
        return entry(t('sidebar.menu.archiveChannel'), 'archive', () => void archive(), true)
    }
  }

  return (
    <>
      <ActionSheet visible={visible} title={title} items={conversationActions(placement, state, permissions).map(item)} onClose={onClose} />
      <ActionSheet
        visible={next === 'notify'}
        title={t('sidebar.menu.notifications')}
        items={NOTIFY.map((option) => ({
          key: option.value,
          label: t(option.label),
          selected: state?.notify === option.value,
          onPress: () => void run(t('mobile.errors.notify'), (client, workspaceId) => chat.setConversationState(client, workspaceId, id, { notify: option.value })),
        }))}
        onClose={() => setNext(null)}
      />
      {next === 'edit' ? <EditChannelSheet conversation={conversation} onClose={() => setNext(null)} /> : null}
    </>
  )
}

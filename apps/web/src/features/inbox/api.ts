import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { pullPath, type PullRef } from '@orbit/api/github'
import { apiClient } from '@/api/client'
import { queryKeys } from '@/api/queryKeys'
import {
  listNotifications,
  readAllNotifications,
  readNotification,
} from '@orbit/api/generated/sdk.gen'
import type { NotificationRecord } from '@orbit/api/generated/types.gen'
import { fetchAllPages } from '@/api/pagination'
import { i18n } from '@/i18n'
import { taskPath } from '@/lib/taskLinks'

function required<T>(data: T | undefined, message: string): T {
  if (data === undefined) throw new Error(message)
  return data
}

export function useNotifications(workspaceId: string, unread = false) {
  return useQuery({
    queryKey: queryKeys.notifications(workspaceId, unread),
    queryFn: async () => {
      const page = await fetchAllPages(async (cursor) => {
        const { data } = await listNotifications({
          client: apiClient,
          path: { workspace_id: workspaceId },
          query: { unread, cursor, limit: 100 },
          throwOnError: true,
        })
        return required(data, 'Notifications response was empty.')
      })
      return page.items
    },
  })
}

/** The newest notifications (or the newest unread ones), for the bell's popover: one page, not the whole list. */
/** `more` is true when the server has more after this page. */
export function useLatestNotifications(workspaceId: string, { unread = false, limit }: { unread?: boolean; limit: number }) {
  return useQuery({
    // under the list's key, so what refreshes the inbox refreshes this
    queryKey: [...queryKeys.notifications(workspaceId, unread), 'latest', limit] as const,
    queryFn: async () => {
      const { data } = await listNotifications({
        client: apiClient,
        path: { workspace_id: workspaceId },
        query: { unread, limit },
        throwOnError: true,
      })
      const page = required(data, 'Notifications response was empty.')
      return { items: page.items, more: Boolean(page.next_cursor) }
    },
  })
}

/** Whether the inbox has an unread notification: one row is enough to know. */
/** `enabled` is off for a guest: it has no Activity. */
export function useHasUnreadNotifications(workspaceId: string, enabled = true) {
  return useQuery({
    enabled,
    // under the list's key, so what refreshes the inbox refreshes this
    queryKey: [...queryKeys.notifications(workspaceId, true), 'any'] as const,
    queryFn: async () => {
      const { data } = await listNotifications({
        client: apiClient,
        path: { workspace_id: workspaceId },
        query: { unread: true, limit: 1 },
        throwOnError: true,
      })
      return required(data, 'Notifications response was empty.').items.length > 0
    },
  })
}

export function useMarkNotificationRead(workspaceId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (notificationId: string) => {
      const { data } = await readNotification({
        client: apiClient,
        path: { workspace_id: workspaceId, notification_id: notificationId },
        throwOnError: true,
      })
      return required(data, 'Read notification response was empty.')
    },
    // the dot goes at once in every list (the page, the bell's popover); the refresh after it confirms it
    onMutate: async (notificationId) => {
      const lists = { queryKey: [...queryKeys.workspace(workspaceId), 'notifications'] }
      // a refresh already on its way would bring the dot back
      await queryClient.cancelQueries(lists)
      const readAt = new Date().toISOString()
      const read = (items: NotificationRecord[]) =>
        items.map((item) => (item.id === notificationId && !item.read_at ? { ...item, read_at: readAt } : item))
      queryClient.setQueriesData(lists, (data: unknown) => {
        if (Array.isArray(data)) return read(data as NotificationRecord[])
        if (data && typeof data === 'object' && 'items' in data) return { ...data, items: read((data as { items: NotificationRecord[] }).items) }
        return data
      })
    },
    // after a failure too: the refresh puts the dot back
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.workspace(workspaceId) })
    },
  })
}

export function useMarkAllNotificationsRead(workspaceId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const { data } = await readAllNotifications({
        client: apiClient,
        path: { workspace_id: workspaceId },
        throwOnError: true,
      })
      return required(data, 'Read-all response was empty.')
    },
    // Stay pending until the unread count refreshes, so the button does not re-enable for a moment.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.workspace(workspaceId) }),
  })
}

const IMPORTS: Record<string, { name: string; page: string }> = {
  asana: { name: 'Asana', page: '/tasks-import' },
  linear: { name: 'Linear', page: '/tasks-import/linear' },
  trello: { name: 'Trello', page: '/tasks-import/trello' },
  notion: { name: 'Notion', page: '/docs/import' },
  obsidian: { name: 'Obsidian', page: '/docs/import/obsidian' },
}

/** The pull request a GitHub notice is about; it opens over the Inbox. */
export function notificationPull(notification: NotificationRecord): PullRef | null {
  if (!notification.kind.startsWith('github_')) return null
  const [owner, repo] = (notification.github_repository ?? '').split('/')
  return owner && repo && notification.github_pull_number ? { owner, repo, number: notification.github_pull_number } : null
}

/** Where a notification leads: the task, the page with the comment thread open, the page at the mention, the chat message, or the import. */
export function notificationTarget(notification: NotificationRecord): string | null {
  if (notification.kind.startsWith('github_')) {
    const [owner, repo] = (notification.github_repository ?? '').split('/')
    return owner && repo && notification.github_pull_number ? pullPath({ owner, repo, number: notification.github_pull_number }) : null
  }
  if (notification.kind === 'chat_reported') return '/settings/reports'
  if (notification.kind === 'import_finished') {
    const source = IMPORTS[notification.import_source ?? '']
    return source && notification.import_id ? `${source.page}/${notification.import_id}` : null
  }
  if (notification.kind === 'chat_mentioned' && notification.chat_conversation_id) {
    const message = notification.chat_message_id ? `?m=${encodeURIComponent(notification.chat_message_id)}` : ''
    return `/chat/${notification.chat_conversation_id}${message}`
  }
  if (notification.kind === 'page_mentioned' && notification.page_id) {
    const block = notification.page_block_id ? `?block=${encodeURIComponent(notification.page_block_id)}` : ''
    return `/docs/${notification.page_id}${block}`
  }
  if (notification.kind === 'page_comment_mentioned' && notification.page_id) {
    const thread = notification.page_thread_id ? `?thread=${encodeURIComponent(notification.page_thread_id)}` : ''
    return `/docs/${notification.page_id}${thread}`
  }
  // the task page replaces the id with the identifier once the task loads
  return notification.task_id ? taskPath({ id: notification.task_id }) : null
}

/** The second line of a notice: the Orbit actor and the body. Imports are the user's own, and a GitHub notice names
 *  the GitHub account in its title (it may have no Orbit account), so those show the body alone. */
export function notificationLine(notification: NotificationRecord, body: string, actorName: string | undefined): string {
  if (!actorName || notification.import_id || notification.kind.startsWith('github_')) return body
  return i18n.t('shell:inbox.rowBody', { actor: actorName, body })
}

/** Mentions in task comments and descriptions, page comments, page bodies and chat. */
export function isMention(notification: NotificationRecord): boolean {
  return ['comment_mentioned', 'description_mentioned', 'page_comment_mentioned', 'page_mentioned', 'chat_mentioned'].includes(
    notification.kind,
  )
}

/** The title and body of a notification, in the UI language. */
export function notificationCopy(notification: NotificationRecord, pageTitle?: string, actorName?: string): { title: string; body: string } {
  const t = i18n.getFixedT(null, 'shell', 'notification')
  if (notification.kind.startsWith('github_')) {
    // the GitHub login: who acted may have no Orbit account
    const who = notification.github_actor_login ?? t('someone')
    const body = `${notification.github_repository ?? ''}#${notification.github_pull_number ?? ''}`
    if (notification.kind === 'github_review_requested') return { title: t('githubReviewRequestedTitle', { actor: who }), body }
    if (notification.kind === 'github_merged') return { title: t('githubMergedTitle', { actor: who }), body }
    if (notification.github_review_state === 'approved') return { title: t('githubApprovedTitle', { actor: who }), body }
    if (notification.github_review_state === 'changes_requested') return { title: t('githubChangesRequestedTitle', { actor: who }), body }
    return { title: t('githubCommentedTitle', { actor: who }), body }
  }
  const actor = actorName ?? t('someone')
  const page = () => (pageTitle === undefined ? t('aPage') : t('quotedPage', { title: pageTitle.trim() || t('untitled') }))
  if (notification.kind === 'import_finished') {
    const source = IMPORTS[notification.import_source ?? '']?.name
    const failed = notification.import_status === 'failed'
    const title = source
      ? t(failed ? 'importFailedTitle' : 'importCompleteTitle', { source })
      : t(failed ? 'importFailedTitleUnknown' : 'importCompleteTitleUnknown')
    return { title, body: t(failed ? 'importFailedBody' : 'importCompleteBody') }
  }
  if (notification.kind === 'chat_mentioned') {
    return { title: t('chatMentionedTitle', { actor }), body: t('chatMentionedBody') }
  }
  if (notification.kind === 'chat_reported') {
    return { title: t('chatReportedTitle', { actor }), body: t('chatReportedBody') }
  }
  if (notification.kind === 'page_mentioned') {
    return { title: t('pageMentionedTitle', { actor, page: page() }), body: t('pageMentionedBody') }
  }
  if (notification.kind === 'page_comment_mentioned') {
    return { title: t('pageCommentMentionedTitle'), body: t('pageCommentMentionedBody', { page: page() }) }
  }
  if (notification.kind === 'comment_mentioned') {
    return { title: t('mentionedTitle'), body: t('commentMentionedBody') }
  }
  if (notification.kind === 'description_mentioned') {
    return { title: t('mentionedTitle'), body: t('descriptionMentionedBody') }
  }
  return { title: t('assignedTitle'), body: t('assignedBody') }
}

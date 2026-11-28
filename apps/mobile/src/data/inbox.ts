import i18next from 'i18next'

import type { NotificationRecord } from './orbit'
import { pullRoute } from './pull-route'

const IMPORT_NAMES: Record<string, string> = { asana: 'Asana', linear: 'Linear', trello: 'Trello', notion: 'Notion', obsidian: 'Obsidian' }

/** Where a notification leads in the app: its conversation, page, task, import or the chat reports, as on the web. */
export function notificationTarget(notification: NotificationRecord): string | null {
  if (notification.kind.startsWith('github_')) {
    const [owner, repo] = (notification.github_repository ?? '').split('/')
    return owner && repo && notification.github_pull_number ? pullRoute({ owner, repo, number: notification.github_pull_number }) : null
  }
  if (notification.kind === 'import_finished') {
    const source = notification.import_source ?? ''
    return IMPORT_NAMES[source] && notification.import_id ? `/settings/import/${source}/${notification.import_id}` : null
  }
  if (notification.kind === 'chat_mentioned' && notification.chat_conversation_id) return `/chat/${notification.chat_conversation_id}`
  if (notification.kind === 'chat_reported') return '/settings/reports'
  if (notification.page_id) return `/docs/${notification.page_id}`
  return notification.task_id ? `/tasks/${notification.task_id}` : null
}

/** The second line of a notice (the web's `notificationLine`): the Orbit actor and the body, except for imports (the
 *  user's own) and GitHub notices (their title names the GitHub account, which may have no Orbit account). */
export function notificationLine(notification: NotificationRecord, body: string, actorName: string | undefined): string {
  if (!actorName || notification.import_id || notification.kind.startsWith('github_')) return body
  return i18next.t('shell:inbox.rowBody', { actor: actorName, body })
}

/** The Activity "Mentions" tab. */
export const isMention = (notification: NotificationRecord) =>
  ['comment_mentioned', 'description_mentioned', 'page_comment_mentioned', 'page_mentioned', 'chat_mentioned'].includes(notification.kind)

/** The web inbox's wording (`notificationCopy` in `features/inbox/api.ts`), in the UI language. */
export function notificationCopy(notification: NotificationRecord, pageTitle: string | undefined, actorName: string | undefined): { title: string; body: string } {
  const t = i18next.getFixedT(null, 'shell', 'notification')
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
  switch (notification.kind) {
    case 'import_finished': {
      const source = IMPORT_NAMES[notification.import_source ?? '']
      const failed = notification.import_status === 'failed'
      const title = source ? t(failed ? 'importFailedTitle' : 'importCompleteTitle', { source }) : t(failed ? 'importFailedTitleUnknown' : 'importCompleteTitleUnknown')
      return { title, body: t(failed ? 'importFailedBody' : 'importCompleteBody') }
    }
    case 'chat_mentioned':
      return { title: t('chatMentionedTitle', { actor }), body: t('chatMentionedBody') }
    case 'chat_reported':
      return { title: t('chatReportedTitle', { actor }), body: t('chatReportedBody') }
    case 'page_mentioned':
      return { title: t('pageMentionedTitle', { actor, page: page() }), body: t('pageMentionedBody') }
    case 'page_comment_mentioned':
      return { title: t('pageCommentMentionedTitle'), body: t('pageCommentMentionedBody', { page: page() }) }
    case 'comment_mentioned':
      return { title: t('mentionedTitle'), body: t('commentMentionedBody') }
    case 'description_mentioned':
      return { title: t('mentionedTitle'), body: t('descriptionMentionedBody') }
    default:
      return { title: t('assignedTitle'), body: t('assignedBody') }
  }
}

/** The web's `mailSwipe.ts`: the swipe actions of the mail list, chosen in Settings → Mail → Mail preferences. */
import type { MailThreadSummary } from '@orbit/api/generated/types.gen'
import i18n from 'i18next'
import type { IconName } from '../ui/Icon'
import { threadActions, type ThreadChange } from './mail'

export const SWIPE_ACTIONS = ['none', 'archive', 'trash', 'read', 'star', 'spam', 'reply', 'reply_all'] as const
export type SwipeAction = (typeof SWIPE_ACTIONS)[number]

/** `left` is a swipe of the finger to the left. */
export interface SwipeSettings {
  left: SwipeAction
  right: SwipeAction
}

export const DEFAULT_SWIPES: SwipeSettings = {
  left: 'archive',
  right: 'reply_all',
}

/** Each action's name in the UI language, read at each access (a getter per action). */
export const SWIPE_LABELS = Object.defineProperties(
  {} as Record<SwipeAction, string>,
  Object.fromEntries(SWIPE_ACTIONS.map((action) => [action, { enumerable: true, get: () => i18n.t(`mail:swipe.actions.${action}`) }])),
)

const isAction = (value: unknown): value is SwipeAction => SWIPE_ACTIONS.includes(value as SwipeAction)

/** The stored choice; a missing or unknown value keeps its default. */
export function parseSwipes(raw: string | null): SwipeSettings {
  let stored: Partial<Record<keyof SwipeSettings, unknown>> = {}
  try {
    stored = raw ? (JSON.parse(raw) ?? {}) : {}
  } catch {}
  return {
    left: isAction(stored.left) ? stored.left : DEFAULT_SWIPES.left,
    right: isAction(stored.right) ? stored.right : DEFAULT_SWIPES.right,
  }
}

/** What a swipe does to one thread: a change of the thread, or a reply in the compose screen. */
export type SwipeOutcome = { change: ThreadChange } | { reply: 'reply' | 'reply_all' }

export interface SwipeStep {
  label: string
  icon: IconName
  /** The colour behind the row while it slides. */
  color: string
  outcome: SwipeOutcome
  /** The thread leaves the open folder: the row slides out instead of back. */
  leaves: boolean
}

const GREEN = '#00a63e'
const BLUE = '#2b7fff'
const RED = '#e7000b'
const AMBER = '#e17100'
const GREY = '#62748e'

/** The action for this thread's folder, or `null` when it does nothing there (archive in the trash). */
export function swipeStep(action: SwipeAction, thread: Pick<MailThreadSummary, 'folder' | 'unread' | 'starred'>): SwipeStep | null {
  const actions = threadActions(thread.folder)
  switch (action) {
    case 'none':
      return null
    case 'archive':
      if (!actions.archive) return null
      return actions.archive === 'archive'
        ? {
            label: i18n.t('mail:actions.archive'),
            icon: 'archive',
            color: GREEN,
            outcome: { change: { folder: 'archive' } },
            leaves: true,
          }
        : {
            label: i18n.t('mail:actions.moveToInbox'),
            icon: 'directInbox',
            color: GREEN,
            outcome: { change: { folder: 'inbox' } },
            leaves: true,
          }
    case 'trash':
      return actions.trash === 'trash'
        ? {
            label: i18n.t('mail:swipe.trash'),
            icon: 'trash',
            color: RED,
            outcome: { change: { folder: 'trash' } },
            leaves: true,
          }
        : {
            label: i18n.t('mail:actions.restore'),
            icon: 'undo',
            color: GREEN,
            outcome: { change: { restore: true } },
            leaves: true,
          }
    case 'read':
      return thread.unread
        ? {
            label: i18n.t('mail:swipe.read'),
            icon: 'mail',
            color: BLUE,
            outcome: { change: { read: true } },
            leaves: false,
          }
        : {
            label: i18n.t('mail:swipe.unread'),
            icon: 'smsTracking',
            color: BLUE,
            outcome: { change: { read: false } },
            leaves: false,
          }
    case 'star':
      return {
        label: thread.starred ? i18n.t('mail:actions.unstar') : i18n.t('mail:actions.star'),
        icon: 'star',
        color: AMBER,
        outcome: { change: { starred: !thread.starred } },
        leaves: false,
      }
    case 'spam':
      if (!actions.spam) return null
      return actions.spam === 'spam'
        ? {
            label: i18n.t('mail:folders.spam'),
            icon: 'shieldCross',
            color: GREY,
            outcome: { change: { folder: 'spam' } },
            leaves: true,
          }
        : {
            label: i18n.t('mail:actions.notSpam'),
            icon: 'shieldCross',
            color: GREY,
            outcome: { change: { folder: 'inbox' } },
            leaves: true,
          }
    case 'reply':
      return {
        label: i18n.t('mail:swipe.actions.reply'),
        icon: 'reply',
        color: BLUE,
        outcome: { reply: 'reply' },
        leaves: false,
      }
    case 'reply_all':
      return {
        label: i18n.t('mail:swipe.actions.reply_all'),
        icon: 'reply',
        color: BLUE,
        outcome: { reply: 'reply_all' },
        leaves: false,
      }
  }
}

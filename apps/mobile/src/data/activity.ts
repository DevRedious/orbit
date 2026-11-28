/**
 * A task's Activity feed, as the web builds it (`api/models.ts` and `tasksLib.ts`): audit events become sentences,
 * one per changed field, and interleave with comment threads by time. No React.
 */
import { fieldActivityText } from '@orbit/api/taskFields'
import type { TaskRecurrence } from '@orbit/api/generated/types.gen'
import i18next from 'i18next'

import { shortDate } from './format'
import type { CommentRecord, TaskActivityEvent } from './orbit'
import { estimateLabel, PRIORITY_LABEL, type Priority } from './tasks'
import type { TimeEntry } from './time'
import { recurrenceChangeSentence } from './recurrence-text'

interface Named {
  id: string
  name: string
}

export interface ActivityContext {
  statuses: readonly Named[]
  people: readonly Named[]
  labels: readonly Named[]
  projects: readonly Named[]
  /** The task's project's milestones, and its cycles named by `cycleLabel`. */
  milestones: readonly Named[]
  cycles: readonly Named[]
  /** `GEN-12` for a task the app knows, else a neutral word. */
  identifierOf: (taskId: string) => string
  locale?: string
}

export interface ActivityRow {
  id: string
  actorId: string
  /** A service account's name; people are named from `actorId`. */
  actorName?: string
  text: string
  /** A status change or an automatic close: the row shows this status's glyph instead of the actor's avatar. */
  statusId?: string
  createdAt: string
}

export interface CommentThread {
  root: CommentRecord
  replies: CommentRecord[]
}

export type FeedEntry = { kind: 'activity'; items: ActivityRow[] } | { kind: 'thread'; thread: CommentThread } | { kind: 'time'; entry: TimeEntry }

const RELATION_FALLBACK = {
  'task.marked_duplicate': 'tasks:activity.markedDuplicate',
  'task.unmarked_duplicate': 'tasks:activity.unmarkedDuplicate',
  'task.relation_added': 'tasks:activity.relationAdded',
  'task.relation_removed': 'tasks:activity.relationRemoved',
} as const

const t = i18next.t.bind(i18next)

const string = (value: unknown) => (typeof value === 'string' ? value : undefined)
const ids = (value: unknown) => (Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [])

function relationText(action: string, metadata: Record<string, unknown>, context: ActivityContext): string | null {
  const fallbackKey = RELATION_FALLBACK[action as keyof typeof RELATION_FALLBACK] as (typeof RELATION_FALLBACK)[keyof typeof RELATION_FALLBACK] | undefined
  if (!fallbackKey) return null
  const fallback = t(fallbackKey)
  const taskId = string(metadata.related_task_id)
  if (!taskId) return fallback
  const identifier = context.identifierOf(taskId)
  const title = string(metadata.related_task_title) ?? ''
  const incoming = metadata.direction === 'incoming'
  const blocks = metadata.type === 'blocks'
  switch (action) {
    case 'task.marked_duplicate':
      if (incoming) return t('tasks:activity.markedOtherDuplicate', { identifier })
      return title ? t('tasks:activity.markedDuplicateOfTitled', { identifier, title }) : t('tasks:activity.markedDuplicateOf', { identifier })
    case 'task.unmarked_duplicate':
      return incoming ? t('tasks:activity.unmarkedOtherDuplicate', { identifier }) : fallback
    case 'task.relation_added':
      return blocks ? (incoming ? t('tasks:activity.addedBlocker', { identifier }) : t('tasks:activity.blocks', { identifier })) : t('tasks:activity.addedRelated', { identifier })
    default:
      return blocks ? (incoming ? t('tasks:activity.removedBlocker', { identifier }) : t('tasks:activity.noLongerBlocks', { identifier })) : t('tasks:activity.removedRelated', { identifier })
  }
}

function subIssueText(action: string, metadata: Record<string, unknown>, context: ActivityContext): { text: string; statusId?: string } | null {
  const task = (key: string) => {
    const taskId = string(metadata[key])
    return taskId ? context.identifierOf(taskId) : undefined
  }
  if (action === 'task.parent_changed') {
    const to = task('to')
    if (to) return { text: t('tasks:activity.parentSet', { identifier: to }) }
    const from = task('from')
    return { text: from ? t('tasks:activity.parentRemoved', { identifier: from }) : t('tasks:activity.parentChanged') }
  }
  if (action === 'task.auto_closed') {
    const statusId = string(metadata.to_status_id)
    const source = task('source_task_id')
    if (metadata.reason === 'parent_closed' && source) return { text: t('tasks:activity.autoClosedByParent', { identifier: source }), statusId }
    return { text: t('tasks:activity.autoClosedAllDone'), statusId }
  }
  return null
}

/** One sentence per field a `task.updated` event changed; `null` for an event without the `changes` metadata. */
function changeRows(metadata: Record<string, unknown>, context: ActivityContext): { text: string; statusId?: string; field: string }[] | null {
  const changes = metadata.changes
  if (typeof changes !== 'object' || changes === null) return null
  const names = (list: string[], all: readonly Named[], unknown: string) => list.map((id) => all.find((item) => item.id === id)?.name ?? unknown).join(', ')
  const both = (added: string, removed: string) => (added && removed ? t('tasks:activity.change.both', { first: added, second: removed }) : added || removed)
  return Object.entries(changes as Record<string, unknown>).flatMap(([field, value]) => {
    if (field === 'description') return [{ field, text: t('tasks:activity.change.description') }]
    if (field === 'source_url') return [{ field, text: t('tasks:activity.change.sourceUrl') }]
    if (field === 'recurrence') return [{ field, text: recurrenceChangeSentence(value as TaskRecurrence | null) }]
    if (typeof value !== 'object' || value === null) return []
    const change = value as Record<string, unknown>
    const from = string(change.from) ?? ''
    const to = string(change.to) ?? ''
    switch (field) {
      case 'status': {
        const fromName = context.statuses.find((status) => status.id === from)?.name
        const toName = context.statuses.find((status) => status.id === to)?.name ?? t('tasks:activity.change.anotherStatus')
        return [{ field, statusId: to, text: fromName ? t('tasks:activity.change.status', { from: fromName, to: toName }) : t('tasks:activity.change.statusTo', { to: toName }) }]
      }
      case 'priority':
        return [{ field, text: to === 'none' ? t('tasks:activity.change.priorityRemoved') : t('tasks:activity.change.priority', { priority: PRIORITY_LABEL[to as Priority] ?? to }) }]
      case 'title':
        return [{ field, text: t('tasks:activity.change.title', { from, to }) }]
      case 'project': {
        const project = (id: string) => context.projects.find((item) => item.id === id)?.name ?? t('tasks:activity.anotherProject')
        return [{ field, text: t('tasks:activity.change.project', { from: project(from), to: project(to) }) }]
      }
      case 'assignees': {
        const added = ids(change.added)
        const removed = ids(change.removed)
        const someone = t('tasks:activity.change.someone')
        return [{ field, text: both(added.length > 0 ? t('tasks:activity.change.assigned', { names: names(added, context.people, someone) }) : '', removed.length > 0 ? t('tasks:activity.change.unassigned', { names: names(removed, context.people, someone) }) : '') }]
      }
      case 'labels': {
        const added = ids(change.added)
        const removed = ids(change.removed)
        const deleted = t('tasks:activity.change.deletedLabel')
        const label = (list: string[], key: 'tasks:activity.change.labelsAdded' | 'tasks:activity.change.labelsRemoved') => (list.length > 0 ? t(key, { count: list.length, names: names(list, context.labels, deleted) }) : '')
        return [{ field, text: both(label(added, 'tasks:activity.change.labelsAdded'), label(removed, 'tasks:activity.change.labelsRemoved')) }]
      }
      case 'due': {
        const start = string(change.start)
        const end = string(change.end)
        if (!end) return [{ field, text: t('tasks:activity.change.dueRemoved') }]
        if (start) return [{ field, text: t('tasks:activity.change.dueRange', { start: shortDate(start, context.locale), end: shortDate(end, context.locale) }) }]
        return [{ field, text: t('tasks:activity.change.due', { date: shortDate(end, context.locale) }) }]
      }
      case 'milestone': {
        if (!to) return [{ field, text: t('tasks:activity.change.milestoneRemoved') }]
        return [{ field, text: t('tasks:activity.change.milestone', { name: context.milestones.find((item) => item.id === to)?.name ?? t('tasks:activity.change.anotherMilestone') }) }]
      }
      case 'cycle': {
        if (!to) return [{ field, text: t('tasks:activity.change.cycleRemoved') }]
        return [{ field, text: t('tasks:activity.change.cycle', { name: context.cycles.find((item) => item.id === to)?.name ?? t('tasks:activity.change.anotherCycle') }) }]
      }
      case 'estimate':
        return [{ field, text: typeof change.to === 'number' ? t('tasks:activity.change.estimate', { value: estimateLabel(change.to) }) : t('tasks:activity.change.estimateRemoved') }]
      default:
        return []
    }
  })
}

const ACTIVITY_TEXT: Record<string, () => string> = {
  'backup.item_restored': () => t('tasks:activity.restoredFromBackup'),
}

/** Audit events to feed rows: a `task.updated` event gives one row per field, the rest one row each. */
export function activityRows(events: readonly TaskActivityEvent[], context: ActivityContext): ActivityRow[] {
  return events.flatMap((event) => {
    const metadata = (event.metadata ?? {}) as Record<string, unknown>
    const base = { id: event.id, actorId: event.actor_id ?? '', actorName: string(metadata.actor_service_account_name), createdAt: event.occurred_at }
    const changes = event.action === 'task.updated' ? changeRows(metadata, context) : null
    if (changes) return changes.map((change) => ({ ...base, id: `${event.id}:${change.field}`, text: change.text, statusId: change.statusId }))
    const related = relationText(event.action, metadata, context)
    const subIssue = related ? null : subIssueText(event.action, metadata, context)
    return [{ ...base, text: related ?? subIssue?.text ?? fieldActivityText(event.action, metadata) ?? ACTIVITY_TEXT[event.action]?.() ?? event.action.split('.').reverse().join(' '), statusId: subIssue?.statusId }]
  })
}

/**
 * Rows, comment threads and time entries in time order (an entry by when it was logged, not its work day);
 * consecutive rows share one timeline block, as on the web.
 */
export function buildFeed(rows: readonly ActivityRow[], comments: readonly CommentRecord[], timeEntries: readonly TimeEntry[] = []): FeedEntry[] {
  const byTime = (a: CommentRecord, b: CommentRecord) => a.created_at.localeCompare(b.created_at)
  const threads = comments
    .filter((comment) => !comment.parent_id)
    .sort(byTime)
    .map((root) => ({ root, replies: comments.filter((comment) => comment.parent_id === root.id).sort(byTime) }))
  // time logged with a comment (`/spend`) shows on that comment, as on the web
  const commentIds = new Set(comments.map((comment) => comment.id))
  const entries = timeEntries.filter((entry) => !entry.comment_id || !commentIds.has(entry.comment_id))
  const mixed = [
    ...rows.map((row) => ({ at: row.createdAt, row })),
    ...threads.map((thread) => ({ at: thread.root.created_at, thread })),
    ...entries.map((entry) => ({ at: entry.created_at, entry })),
  ].sort((a, b) => a.at.localeCompare(b.at))
  const feed: FeedEntry[] = []
  for (const item of mixed) {
    if ('thread' in item) {
      feed.push({ kind: 'thread', thread: item.thread })
      continue
    }
    if ('entry' in item) {
      feed.push({ kind: 'time', entry: item.entry })
      continue
    }
    const last = feed.at(-1)
    if (last?.kind === 'activity') last.items.push(item.row)
    else feed.push({ kind: 'activity', items: [item.row] })
  }
  return feed
}

/** Rows a folded run keeps: the first one and the latest ones. */
const VISIBLE_ACTIVITY = 5

/** A long run folds to its first and latest rows; `hidden` is how many "Show N more" stands for. */
export function foldRun(run: readonly ActivityRow[]): { items: ActivityRow[]; hidden: number } {
  const hidden = run.length > VISIBLE_ACTIVITY + 1 ? run.length - VISIBLE_ACTIVITY : 0
  return { items: hidden === 0 ? [...run] : [run[0]!, ...run.slice(hidden + 1)], hidden }
}

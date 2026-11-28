import { RECURRENCE_WEEKDAYS } from '@orbit/api/recurrence'
import type { TaskRecurrence } from '@orbit/api/generated/types.gen'
import i18n from 'i18next'

/** `recurrenceLabel` of `@orbit/api` (the web's `recurrenceText`) in the UI language: "Every week on Mon, Wed", "Every 2 months · from completion". */
export function recurrenceText(rule: TaskRecurrence | null | undefined): string {
  if (!rule) return i18n.t('tasks:recurrence.summary.none')
  const every = rule.interval === 1 ? i18n.t(`tasks:recurrence.summary.everyOne.${rule.frequency}`) : i18n.t(`tasks:recurrence.summary.everyMany.${rule.frequency}`, { interval: rule.interval })
  const days = RECURRENCE_WEEKDAYS.filter((day) => rule.weekdays.includes(day.value))
  const weekdays =
    days.length === 5 && days.every((day) => day.value !== 'sat' && day.value !== 'sun')
      ? i18n.t('tasks:recurrence.summary.onWeekdays')
      : days.length > 0
        ? i18n.t('tasks:recurrence.summary.onDays', { days: days.map((day) => i18n.t(`tasks:recurrence.weekday.${day.value}`)).join(', ') })
        : ''
  return `${every}${weekdays}${rule.base === 'completion' ? i18n.t('tasks:recurrence.summary.fromCompletion') : ''}`
}

/** `recurrenceChangeText` of `@orbit/api` in the UI language, for the activity feed. */
export function recurrenceChangeSentence(rule: TaskRecurrence | null | undefined): string {
  if (!rule) return i18n.t('tasks:recurrence.summary.stopped')
  const label = recurrenceText(rule)
  return i18n.t('tasks:recurrence.summary.set', { rule: `${label.charAt(0).toLowerCase()}${label.slice(1)}` })
}

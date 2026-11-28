import { AngleDownCircle, Calendar, CheckSquare, Clock, Hashtag, Link, ListCheck, TextalignLeft, type IconComponent } from 'reicon-react'
import type { TaskField, TaskFieldKind, TaskFieldOption } from '@orbit/api/generated/types.gen'
import { fieldValueText as sharedFieldValueText } from '@orbit/api/taskFields'
import type { Task } from '@/features/tasks/api/models'
import { LABEL_COLORS } from '@/features/tasks/components/TaskLabels'
import { i18n } from '@/i18n'

export { FIELD_KINDS, hasOptions, newFieldKinds, parseFieldInput, selectedOptions, storesValues, timeTrackingField } from '@orbit/api/taskFields'

/** The name of a field kind in the UI language (the shared FIELD_KINDS labels are English). */
export function fieldKindLabel(kind: TaskFieldKind): string {
  return i18n.t(`tasks:fields.kind.${kind}`)
}

/** The shared fieldValueText, with the words, numbers and dates in the UI language. */
export function fieldValueText(field: Pick<TaskField, 'kind' | 'options'>, value: unknown): string {
  if (value === undefined || value === null) return ''
  if (field.kind === 'checkbox') return value === true ? i18n.t('tasks:fields.yes') : ''
  if (field.kind === 'number') return typeof value === 'number' ? value.toLocaleString(i18n.language) : ''
  if (field.kind === 'date' && typeof value === 'string') {
    const [year, month, date] = value.split('-').map(Number)
    if (year && month && date) return new Date(year, month - 1, date).toLocaleDateString(i18n.language, { month: 'short', day: 'numeric', year: 'numeric' })
  }
  return sharedFieldValueText(field, value)
}

/** The next option's colour: the palette in turn. */
export function nextOptionColor(options: readonly Pick<TaskFieldOption, 'color'>[]): string {
  return LABEL_COLORS[options.length % LABEL_COLORS.length]!
}

/** The mark of a field kind, in pickers that list fields. */
export const FIELD_KIND_ICON: Record<TaskFieldKind, IconComponent> = {
  text: TextalignLeft,
  number: Hashtag,
  date: Calendar,
  select: AngleDownCircle,
  multi_select: ListCheck,
  checkbox: CheckSquare,
  url: Link,
  time_tracking: Clock,
}

/** The stored value of one custom field on a task; undefined when it has none. */
export function taskFieldValue(task: Pick<Task, 'fieldValues'>, fieldId: string): unknown {
  return task.fieldValues?.find((item) => item.field_id === fieldId)?.value
}

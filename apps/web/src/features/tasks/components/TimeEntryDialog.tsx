import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiProblem } from '@orbit/api/problem'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { DialogClose, DialogFooter } from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Modal } from '@/components/common/Modal'
import { InfoTip } from '@/components/common/InfoTip'
import { SearchPicker } from '@/components/common/SearchPicker'
import { UserAvatar } from '@/components/common/UserAvatar'
import type { User } from '@/features/workspaces/models'
import type { Task, TimeEntry } from '@/features/tasks/api/models'
import { useProjectAudience, useProjects } from '@/features/tasks/api/projects'
import { useCanIn } from '@/features/workspaces/permissions'
import { useWorkspace } from '@/features/workspaces/workspaceContext'
import { useCreateTimeEntry, useUpdateTimeEntry } from '@/features/tasks/api/timeEntries'
import { formatDuration, parseDuration } from '@orbit/api/duration'
import { todayLocalDate } from '@/features/tasks/timeLib'
import { personOption } from './pickerOptions'

interface TimeEntryDialogProps {
  task: Pick<Task, 'id' | 'projectId'>
  /** The workspace's people; the person picker offers those who see the task's project. */
  users: User[]
  currentUserId: string
  /** Edit this entry; without it the dialog logs a new one. */
  entry?: TimeEntry
  onClose: () => void
}

/** Logs time on a task, or edits a logged entry. With `time.manage` in the project, the time can be another member's. */
export function TimeEntryDialog({ task, users, currentUserId, entry, onClose }: TimeEntryDialogProps) {
  const { t } = useTranslation('tasks')
  const { workspace } = useWorkspace()
  const canManage = useCanIn('time.manage', task.projectId)
  const project = useProjects(workspace.id).data?.find((item) => item.id === task.projectId)
  const members = useProjectAudience(workspace.id, project, users).filter((user) => !user.suspended || user.id === entry?.user_id)
  const createEntry = useCreateTimeEntry(workspace.id, task.id)
  const updateEntry = useUpdateTimeEntry(workspace.id)
  const [duration, setDuration] = useState(entry ? formatDuration(entry.minutes) : '')
  const [durationTouched, setDurationTouched] = useState(false)
  const [workedOn, setWorkedOn] = useState(entry?.worked_on ?? todayLocalDate())
  const [note, setNote] = useState(entry?.note ?? '')
  const [billable, setBillable] = useState(entry?.billable ?? false)
  const [userId, setUserId] = useState(entry?.user_id ?? currentUserId)
  const ids = { duration: useId(), date: useId(), note: useId(), billable: useId() }
  const minutes = parseDuration(duration)
  const durationError = durationTouched && minutes === null ? t('time.durationInvalid') : null
  const pending = createEntry.isPending || updateEntry.isPending
  const failure = createEntry.error ?? updateEntry.error
  const person = members.find((member) => member.id === userId)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setDurationTouched(true)
    if (minutes === null || !workedOn || pending) return
    const input = { minutes, worked_on: workedOn, note, billable, ...(canManage ? { user_id: userId } : {}) }
    try {
      if (entry) await updateEntry.mutateAsync({ entryId: entry.id, version: entry.version, changes: input })
      else await createEntry.mutateAsync(input)
      onClose()
    } catch {
      // the error shows under the form; the draft stays for a retry
    }
  }

  return (
    <Modal title={entry ? t('time.edit') : t('time.log')} onClose={onClose} className="sm:max-w-md" dismissible={!pending}>
      <form className="grid gap-4" onSubmit={(event) => void submit(event)}>
        <div className="grid grid-cols-2 items-start gap-3">
          <Field data-invalid={durationError ? true : undefined}>
            <FieldLabel htmlFor={ids.duration} className="items-center gap-1.5">{t('time.duration')} <InfoTip text={t('time.durationHelp')} /></FieldLabel>
            <Input
              id={ids.duration}
              autoFocus
              placeholder="1h 30m"
              value={duration}
              aria-invalid={durationError ? true : undefined}
              onChange={(event) => setDuration(event.target.value)}
              onBlur={() => { if (duration.trim()) setDurationTouched(true) }}
            />
            {durationError ? <FieldError>{durationError}</FieldError> : null}
          </Field>
          <Field>
            <FieldLabel htmlFor={ids.date}>{t('time.date')}</FieldLabel>
            <Input id={ids.date} type="date" required value={workedOn} onChange={(event) => setWorkedOn(event.target.value)} />
          </Field>
        </div>
        {canManage ? (
          <Field>
            <FieldLabel>{t('time.person')}</FieldLabel>
            <SearchPicker
              label={t('time.person')}
              placeholder={t('time.logFor')}
              emptyText={t('search.noPeople')}
              options={members.map(personOption)}
              selected={[userId]}
              onSelect={setUserId}
              trigger={
                <Button type="button" variant="outline" className="justify-start" aria-label={t('time.currentPerson', { name: person?.name ?? t('time.me') })}>
                  <UserAvatar user={person} size={16} />
                  <span className="truncate">{person?.name ?? t('time.me')}</span>
                </Button>
              }
            />
          </Field>
        ) : null}
        <Field>
          <FieldLabel htmlFor={ids.note} className="items-center gap-1.5">{t('time.note')} <InfoTip text={t('time.noteHelp')} /></FieldLabel>
          <Textarea id={ids.note} rows={3} maxLength={10000} value={note} onChange={(event) => setNote(event.target.value)} />
        </Field>
        <label htmlFor={ids.billable} className="flex items-center gap-2 text-sm">
          <Switch id={ids.billable} checked={billable} onCheckedChange={(checked: boolean) => setBillable(checked)} />
          {t('time.billable')}
        </label>
        {failure ? <FieldError>{failure instanceof ApiProblem ? failure.detail : t('time.saveFailed')}</FieldError> : null}
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" disabled={pending} />}>{t('cancel')}</DialogClose>
          <Button type="submit" disabled={pending}>{entry ? t('save') : t('time.log')}</Button>
        </DialogFooter>
      </form>
    </Modal>
  )
}

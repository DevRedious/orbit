import { useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { ArrowDown, ArrowUp, Xmark as X, Plus } from 'reicon-react'
import { SettingsCard } from '@/components/common/SettingsCard'
import { Tip } from '@/components/common/Tip'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { LoadingText } from '@/components/ui/spinner'
import { SettingsRow } from '@/features/settings/components/SettingsParts'
import { useCreateTaskField, useProjectTaskFields, useSetProjectTaskFields, useTaskFields } from '@/features/tasks/api/fields'
import { TaskFieldDialog } from '@/features/tasks/components/TaskFieldForm'
import { fieldKindLabel } from '@/features/tasks/fieldsLib'
import { useWorkspace } from '@/features/workspaces/workspaceContext'

/** The gallery fields this project's tasks show, in order: add one (or a new one), reorder, remove. */
export function ProjectFieldsCard({ projectId, readOnly }: { projectId: string; readOnly: boolean }) {
  const { t } = useTranslation('tasks')
  const { workspace } = useWorkspace()
  const shown = useProjectTaskFields(workspace.id, projectId)
  const gallery = useTaskFields(workspace.id)
  const setFields = useSetProjectTaskFields(workspace.id, projectId)
  const createField = useCreateTaskField(workspace.id)
  const [creating, setCreating] = useState(false)
  const list = shown.data ?? []
  const ids = list.map((field) => field.id)
  const addable = (gallery.data ?? []).filter((field) => !ids.includes(field.id))

  const save = (next: string[]) => setFields.mutate(next)
  const move = (index: number, by: -1 | 1) => {
    const next = [...ids]
    const [moved] = next.splice(index, 1)
    next.splice(index + by, 0, moved!)
    save(next)
  }

  return (
    <>
      <SettingsCard
        title={t('fields.title')}
        description={t('fields.description')}
        actions={!readOnly ? (
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" disabled={setFields.isPending}><Plus className="size-3.5" />{t('fields.add')}</Button>} />
            <DropdownMenuContent align="end" className="w-auto min-w-52">
              {addable.map((field) => (
                <DropdownMenuItem key={field.id} onClick={() => save([...ids, field.id])}>
                  <span className="truncate">{field.name}</span>
                  <span className="ml-auto pl-3 text-xs text-muted-foreground">{fieldKindLabel(field.kind)}</span>
                </DropdownMenuItem>
              ))}
              {addable.length > 0 ? <DropdownMenuSeparator /> : null}
              <DropdownMenuItem onClick={() => { createField.reset(); setCreating(true) }}>
                <Plus className="size-3.5" />
                {t('fields.newField')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : undefined}
        flush
      >
        <div className="flex flex-col divide-y">
          {shown.isPending ? <SettingsRow><LoadingText>{t('fields.loading')}</LoadingText></SettingsRow> : null}
          {shown.isError ? <SettingsRow role="alert">{t('fields.loadFailed')}</SettingsRow> : null}
          {shown.isSuccess && list.length === 0 ? (
            <SettingsRow className="text-sm text-muted-foreground">
              <Trans t={t} i18nKey="fields.empty" components={{ galleryLink: <Link className="text-foreground underline" to="/settings/task-fields" /> }} />
            </SettingsRow>
          ) : null}
          {list.map((field, index) => (
            <SettingsRow key={field.id} className="group/row flex-nowrap">
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
                {field.name}
                <span className="font-normal text-muted-foreground"> · {fieldKindLabel(field.kind)}</span>
              </span>
              {!readOnly ? (
                <div className="flex shrink-0 gap-1">
                  <Tip label={t('milestones.moveUp')}><Button variant="ghost" size="icon-sm" aria-label={t('fields.moveFieldUp', { name: field.name })} disabled={index === 0 || setFields.isPending} onClick={() => move(index, -1)}><ArrowUp className="size-3.5" /></Button></Tip>
                  <Tip label={t('milestones.moveDown')}><Button variant="ghost" size="icon-sm" aria-label={t('fields.moveFieldDown', { name: field.name })} disabled={index === list.length - 1 || setFields.isPending} onClick={() => move(index, 1)}><ArrowDown className="size-3.5" /></Button></Tip>
                  <Tip label={t('fields.removeFromProject')}><Button variant="ghost" size="icon-sm" aria-label={t('fields.remove', { name: field.name })} disabled={setFields.isPending} onClick={() => save(ids.filter((id) => id !== field.id))}><X className="size-3.5" /></Button></Tip>
                </div>
              ) : null}
            </SettingsRow>
          ))}
          {setFields.isError ? <SettingsRow className="text-xs text-destructive" role="alert">{t('fields.saveFailed')}</SettingsRow> : null}
        </div>
      </SettingsCard>
      {creating ? (
        <TaskFieldDialog
          title={t('fields.newTitle')}
          gallery={gallery.data}
          submitLabel={t('fields.createAndAdd')}
          pending={createField.isPending || setFields.isPending}
          error={createField.isError ? t('fields.createFailed') : undefined}
          onClose={() => setCreating(false)}
          onSubmit={async (body) => {
            const field = await createField.mutateAsync(body)
            await setFields.mutateAsync([...ids, field.id])
            setCreating(false)
          }}
        />
      ) : null}
    </>
  )
}

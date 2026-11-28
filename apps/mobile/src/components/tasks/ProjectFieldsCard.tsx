import { router } from 'expo-router'
import { useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'

import { canInProject } from '../../data/permissions'
import type { TaskField } from '../../data/task-api'
import { moveId } from '../../data/task-fields'
import { useSetProjectTaskFields, useTaskFieldGallery, useTaskFieldWrites } from '../../hooks/task-fields'
import { useOrbit } from '../../orbit-context'
import { useTheme } from '../../theme'
import { Icon, Text } from '../../ui'
import { ActionSheet } from '../settings/Dialog'
import { Note, RowText, SettingsCard, SettingsRow, SmallOutlineButton } from '../settings/Shell'
import { Sheet, SheetList, SheetRow } from './Sheet'
import { useProjectTaskFields } from './TaskFields'
import { TaskFieldForm } from './TaskFieldForm'

/**
 * The gallery fields this project's tasks show, in order (the web's `ProjectFieldsCard`): add one (or a new one),
 * move, remove. Without `projects.manage` the list is read-only.
 */
export function ProjectFieldsCard({ projectId }: { projectId: string }) {
  const { workspace } = useOrbit()
  const { colors } = useTheme()
  const { t } = useTranslation('tasks')
  const canManage = canInProject(workspace, 'projects.manage', projectId)
  const shown = useProjectTaskFields(projectId)
  const gallery = useTaskFieldGallery()
  const setFields = useSetProjectTaskFields(projectId)
  const { create } = useTaskFieldWrites()
  const [adding, setAdding] = useState(false)
  const [creating, setCreating] = useState(false)
  const [menu, setMenu] = useState<TaskField | null>(null)
  const list = shown.data ?? []
  const ids = list.map((field) => field.id)
  const addable = (gallery.data ?? []).filter((field) => !ids.includes(field.id))
  const index = menu ? ids.indexOf(menu.id) : -1

  const save = (next: string[]) => setFields.mutate(next)
  const openGallery = () => router.push('/settings/task-fields')

  return (
    <SettingsCard
      title={t('fields.title')}
      description={t('fields.description')}
      flush
      actions={canManage ? <SmallOutlineButton label={t('fields.add')} icon="plus" onPress={() => setAdding(true)} /> : undefined}
    >
      {shown.isPending ? <SettingsRow first><Note loading>{t('fields.loading')}</Note></SettingsRow> : null}
      {shown.isError ? <SettingsRow first><Note error>{t('fields.loadFailedPull')}</Note></SettingsRow> : null}
      {shown.isSuccess && list.length === 0 ? (
        <SettingsRow first>
          <Note>
            <Trans
              t={t}
              i18nKey="fields.empty"
              components={{ galleryLink: <Text accessibilityRole="link" onPress={openGallery} className="text-[13px] leading-[19px] text-foreground underline" /> }}
            />
          </Note>
        </SettingsRow>
      ) : null}
      {list.map((field, at) => (
        <SettingsRow key={field.id} first={at === 0} label={t('fields.rowActions', { name: field.name, kind: t(`fields.kind.${field.kind}`) })} onPress={canManage ? () => setMenu(field) : undefined}>
          <RowText title={field.name} subtitle={t(`fields.kind.${field.kind}`)} />
          {canManage ? <Icon name="more" size={16} color={colors.mutedForeground} /> : null}
        </SettingsRow>
      ))}
      {setFields.isError ? <SettingsRow><Note error>{t('fields.saveFailed')}</Note></SettingsRow> : null}

      <ActionSheet
        visible={menu !== null}
        title={menu?.name}
        actions={[
          { label: t('milestones.moveUp'), icon: 'arrowUp', disabled: index <= 0 || setFields.isPending, onPress: () => save(moveId(ids, index, -1)) },
          { label: t('milestones.moveDown'), icon: 'arrowDown', disabled: index < 0 || index >= ids.length - 1 || setFields.isPending, onPress: () => save(moveId(ids, index, 1)) },
          { label: t('fields.removeFromProject'), icon: 'close', destructive: true, disabled: setFields.isPending, onPress: () => menu && save(ids.filter((id) => id !== menu.id)) },
        ]}
        onClose={() => setMenu(null)}
      />
      <Sheet visible={adding} title={t('fields.add')} onClose={() => setAdding(false)}>
        <SheetList>
          {addable.map((field) => (
            <SheetRow
              key={field.id}
              label={field.name}
              subtitle={t(`fields.kind.${field.kind}`)}
              onPress={() => {
                setAdding(false)
                save([...ids, field.id])
              }}
            />
          ))}
          <SheetRow
            label={t('fields.newField')}
            icon="plus"
            onPress={() => {
              setAdding(false)
              setCreating(true)
            }}
          />
          <SheetRow
            label={t('fields.manageGallery')}
            icon="settings"
            onPress={() => {
              setAdding(false)
              openGallery()
            }}
          />
        </SheetList>
      </Sheet>
      {creating ? (
        <TaskFieldForm
          field={null}
          gallery={gallery.data ?? []}
          submitLabel={t('fields.createAndAdd')}
          errorText={t('fields.createFailed')}

          onClose={() => setCreating(false)}
          onSave={async (body) => {
            const field = await create.mutateAsync(body)
            await setFields.mutateAsync([...ids, field.id])
          }}
        />
      ) : null}
    </SettingsCard>
  )
}

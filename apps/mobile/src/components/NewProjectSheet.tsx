import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { createProject, projectDraft, projects, type ProjectRecord } from '../data/orbit'
import { keys } from '../data/keys'
import { useOrbit } from '../orbit-context'
import { Button, Input } from '../ui'
import { ChoiceGroup } from './chat/Sheet'
import { Dialog } from './settings/Dialog'

/** The web's `NewProjectModal`: a name and who sees it, then Create project. A failure keeps the dialog and the name for a retry. */
export function NewProjectSheet({ visible, onClose, onCreated }: { visible: boolean; onClose: () => void; onCreated: (project: ProjectRecord) => void }) {
  const { t } = useTranslation('tasks')
  const { client, workspaceId } = useOrbit()
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const [access, setAccess] = useState<'workspace' | 'private'>('workspace')
  const create = useMutation({
    mutationFn: async ({ projectName, isPrivate }: { projectName: string; isPrivate: boolean }) => {
      // A fresh list, so the key skips the keys of projects that other members made since the last load.
      const existing = await projects(client, workspaceId)
      return createProject(client, workspaceId, { ...projectDraft(projectName, existing.map((project) => project.key)), private: isPrivate })
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: keys.projects(workspaceId) }),
  })
  const close = () => {
    if (create.isPending) return
    setName('')
    setAccess('workspace')
    create.reset()
    onClose()
  }
  const submit = () => {
    const projectName = name.trim()
    if (!projectName || create.isPending) return
    create.mutate({ projectName, isPrivate: access === 'private' }, {
      onSuccess: (project) => {
        setName('')
        setAccess('workspace')
        create.reset()
        onCreated(project)
      },
    })
  }
  return (
    <Dialog
      visible={visible}
      title={t('newProject')}
      onClose={close}
      footer={
        <>
          <Button label={t('cancel')} variant="outline" disabled={create.isPending} onPress={close} />
          <Button label={create.isPending ? t('creating') : t('newProjectModal.create')} disabled={!name.trim() || create.isPending} onPress={submit} />
        </>
      }
    >
      <Input
        label={t('newProjectModal.name')}
        required
        autoFocus
        value={name}
        editable={!create.isPending}
        onChangeText={setName}
        returnKeyType="done"
        onSubmitEditing={submit}
        error={create.isError ? t('newProjectModal.failed') : undefined}
      />
      <ChoiceGroup
        label={t('access.title')}
        value={access}
        onChange={setAccess}
        options={[
          { value: 'workspace', label: t('visibility.workspace'), description: t('visibility.workspaceDescription'), icon: 'people' },
          { value: 'private', label: t('visibility.private'), description: t('visibility.privateDescription'), icon: 'lock' },

        ]}
      />
    </Dialog>
  )
}

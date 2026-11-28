import { router } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert } from 'react-native'

import type { Teamspace } from '../../data/orbit'
import { useTeamspaceWrites } from '../../hooks/docs'
import { usePages, useTeamspaces } from '../../queries'
import { useTheme } from '../../theme'
import { Icon } from '../../ui'
import { ActionSheet, type SheetAction } from '../settings/Dialog'
import { Note, RowText, SettingsCard, SettingsRow } from '../settings/Shell'

/** The teamspace that holds the project's docs (#64), as on the web's project settings: pick one, make one, or open it. */
export function ProjectDocsCard({ project }: { project: { id: string; name: string } }) {
  const { colors } = useTheme()
  const { t } = useTranslation('tasks')
  const teamspaces = useTeamspaces()
  const pages = usePages()
  const writes = useTeamspaceWrites()
  const [picking, setPicking] = useState(false)
  const all = teamspaces.data ?? []
  const linked = all.find((teamspace) => teamspace.project_id === project.id)
  // A teamspace of another project is not offered: a project has one, and a teamspace holds one project.
  const choices = all.filter((teamspace) => !teamspace.project_id || teamspace.project_id === project.id)
  const firstPage = linked ? pages.data?.find((page) => page.teamspace_id === linked.id && !page.parent_id) : undefined
  const busy = writes.save.isPending || writes.create.isPending

  const link = (teamspace: Teamspace, projectId: string | null) => writes.save.mutateAsync({ teamspace, project_id: projectId })
  const choose = async (next: Teamspace | null) => {
    if ((next?.id ?? null) === (linked?.id ?? null)) return
    try {
      if (linked) await link(linked, null)
      if (next) await link(next, project.id)
    } catch {
      Alert.alert(t('docs.changeFailedTitle'), t('tryAgain'))
    }
  }
  const create = async () => {
    try {
      await link(await writes.create.mutateAsync(project.name.slice(0, 100)), project.id)
    } catch {
      Alert.alert(t('docs.createFailedTitle'), t('tryAgain'))
    }
  }

  const actions: SheetAction[] = [
    { label: t('docs.none'), icon: linked ? undefined : 'check', onPress: () => void choose(null) },
    ...choices.map((teamspace): SheetAction => ({ label: teamspace.name, icon: teamspace.id === linked?.id ? 'check' : 'people', onPress: () => void choose(teamspace) })),
    ...(linked ? [] : [{ label: t('docs.create'), icon: 'plus', onPress: () => void create() } satisfies SheetAction]),
  ]

  return (
    <SettingsCard
      title={t('docs.title')}
      description={t('docs.description')}
      flush={teamspaces.isSuccess}
    >
      {teamspaces.isPending ? <Note loading>{t('docs.loading')}</Note> : null}
      {teamspaces.isError ? <Note error>{t('docs.loadFailed')}</Note> : null}
      {teamspaces.isSuccess ? (
        <>
          <SettingsRow first label={t('docs.current', { name: linked?.name ?? t('noneLower') })} onPress={busy ? undefined : () => setPicking(true)}>
            <Icon name="people" size={16} color={colors.mutedForeground} />
            <RowText title={linked?.name ?? t('docs.none')} subtitle={linked ? (firstPage ? undefined : t('docs.noPages')) : t('docs.pickHint')} />
          </SettingsRow>
          {firstPage ? (
            <SettingsRow label={t('docs.open')} onPress={() => router.push(`/docs/${firstPage.id}`)}>
              <Icon name="docs" size={16} color={colors.mutedForeground} />
              <RowText title={t('docs.open')} />
            </SettingsRow>
          ) : null}
        </>
      ) : null}
      <ActionSheet visible={picking} title={t('docs.teamspace')} actions=
{actions} onClose={() => setPicking(false)} />
    </SettingsCard>
  )
}

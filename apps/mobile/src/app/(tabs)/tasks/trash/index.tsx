import { router } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable, ScrollView, View } from 'react-native'
import { TextInput } from '../../../../ui/scaled'

import { filterTrash, trashIdentifier } from '@orbit/api/trash'

import { ConfirmDialog, type ConfirmRequest } from '../../../../components/settings/Dialog'
import type { ProjectRecord, TaskRecord } from '../../../../data/orbit'
import { canInProject, canPurgeTask } from '../../../../data/permissions'
import { useTaskTrash, useTaskTrashWrites } from '../../../../hooks/tasks'
import { useOrbit } from '../../../../orbit-context'
import { useProjects } from '../../../../queries'
import { errorMessage } from '../../../../session-context'
import { alpha, useTheme } from '../../../../theme'
import { Button, EmptyState, ErrorView, Icon, IconButton, LoadingView, PaneHeader, PullRefresh, SafeAreaView, Text } from '../../../../ui'


/**
 * The web's Task trash: trashed projects first, then the trashed tasks of live projects, with a search and Restore.
 * A row opens its read-only preview. A row gets Delete forever when the caller may purge in its project (the server's
 * `can_purge_task`: `pages.purge`, or `tasks.purge` workspace-wide or in that project). Restoring a project needs
 * `projects.manage` in it. Empty trash needs `pages.purge`.
 */
export default function TaskTrashScreen() {
  const { colors } = useTheme()
  const { t } = useTranslation('tasks')
  const { workspace } = useOrbit()
  const canEmpty = workspace.permissions.includes('pages.purge')
  const { projects, tasks } = useTaskTrash()
  const liveProjects = useProjects()
  const writes = useTaskTrashWrites()
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const [search, setSearch] = useState('')
  const busy = writes.restoreProject.isPending || writes.restoreTask.isPending || writes.purgeProject.isPending || writes.purgeTask.isPending || writes.empty.isPending
  const failure = writes.restoreProject.error ?? writes.restoreTask.error ?? writes.purgeProject.error ?? writes.purgeTask.error ?? writes.empty.error
  const count = (projects.data?.length ?? 0) + (tasks.data?.length ?? 0)
  const keyOf = (projectId: string) => liveProjects.data?.find((project) => project.id === projectId)?.key
  const shown = filterTrash(projects.data ?? [], tasks.data ?? [], search, keyOf)
  const refetch = () => Promise.all([projects.refetch(), tasks.refetch()])

  const requestPurge = (project: ProjectRecord) =>
    setConfirm({
      title: t('trash.purgeTitle', { name: project.name }),
      description: t('trash.purgeProjectDescription'),
      confirmLabel: t('trash.deleteForever'),
      danger: true,
      onConfirm: () => writes.purgeProject.mutate(project.id),
    })
  const requestPurgeTask = (task: TaskRecord) => {
    const below = (task as { trashed_descendant_count?: number }).trashed_descendant_count ?? 0
    setConfirm({
      title: t('trash.purgeTitle', { name: task.title || t('trash.untitledTask') }),
      description: below > 0 ? t('trash.purgeTaskWithCount', { count: below }) : t('trash.purgeTaskDescription'),
      confirmLabel: t('trash.deleteForever'),
      danger: true,
      onConfirm: () => writes.purgeTask.mutate(task.id),
    })
  }
  const requestEmpty = () => {
    const projectsPart = projects.data?.length ? t('trash.emptyProjects', { count: projects.data.length }) : null
    const tasksPart = tasks.data?.length ? t('taskCount', { count: tasks.data.length }) : null
    const what = projectsPart && tasksPart ? t('trash.emptyBoth', { projects: projectsPart, tasks: tasksPart }) : (projectsPart ?? tasksPart ?? '')
    setConfirm({
      title: t('trash.emptyTitle'),
      description: t('trash.emptyConfirm', { what }),
      confirmLabel: t('trash.emptyTrash'),
      danger: true,
      onConfirm: () => writes.empty.mutate(),
    })
  }

  return (
    <SafeAreaView edges={['left', 'right']} className="flex-1 bg-background">
      <PaneHeader className="min-h-12 px-3 flex-wrap">
        <IconButton icon="back" label={t('backToTasks')} color={alpha(colors.mutedForeground, 0.7)} onPress={() => (router.canGoBack() ? router.back() : router.navigate('/tasks'))} />
        <Text numberOfLines={1} className="font-noto-semibold text-[13px] flex-1 min-w-0">
          {t('trash.title')}
        </Text>
        {canEmpty && count > 0 ? (
          // the web's ghost `sm` button with `text-destructive`
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('trash.emptyTrash')}
            disabled={busy}
            onPress={requestEmpty}
            className={`h-7 flex-row items-center rounded-md px-2.5 active:bg-muted dark:active:bg-muted/50 ${busy ? 'opacity-50' : ''}`}
          >
            <Text className="font-noto-medium text-[12.8px] leading-[18px] text-destructive">{t('trash.emptyTrash')}</Text>
          </Pressable>
        ) : null}
        {count > 0 ? (
          <View className="h-8.5 mb-1.5 basis-full flex-row items-center border border-input rounded-lg bg-input/30">
            <View className="w-5.5 items-end">
              <Icon name="search" size={14} color={colors.mutedForeground} />
            </View>
            <TextInput
              accessibilityLabel={t('trash.search')}
              placeholder={t('trash.search')}
              placeholderTextColor={colors.mutedForeground}
              selectionColor={colors.primary}
              value={search}
              onChangeText={setSearch}
              returnKeyType="search"
              className="flex-1 h-8 pl-2 pr-2.5 font-noto text-[16px] text-foreground"
            />
          </View>
        ) : null}
      </PaneHeader>
      {failure ? <Text className="text-[13px] mx-4 mb-2 text-destructive">{errorMessage(failure)}</Text> : null}
      {!projects.data || !tasks.data ? (
        projects.isError || tasks.isError ? (
          <ErrorView error={projects.error ?? tasks.error} onRetry={() => void refetch()} />
        ) : (
          <LoadingView />
        )
      ) : count === 0 ? (
        <EmptyState icon="trash" title={t('trash.empty')} description={t('trash.emptyDescription')} />
      ) : shown.projects.length + shown.tasks.length === 0 ? (
        <EmptyState icon="search" title={t('trash.noResults')} description={t('trash.noResultsDescription')} />
      ) : (
        <ScrollView contentContainerClassName="pb-6" refreshControl={<PullRefresh onRefresh={refetch} />}>
          {shown.projects.map((project) => (
            <View key={project.id} className="min-h-10 flex-row items-center gap-2.5 border-b border-border px-3 py-1.5">
              <Pressable accessibilityRole="link" accessibilityLabel={t('trash.openNamed', { name: project.name })} onPress={() => router.push(`/tasks/trash/project/${project.id}`)} className="flex-1 min-w-0 flex-row items-center gap-2.5 self-stretch">
                <Icon name="folder" size={15} color={project.color || alpha(colors.mutedForeground, 0.7)} />
                <Text numberOfLines={1} className="flex-1 min-w-0 text-[13px]">
                  {project.name}
                </Text>
              </Pressable>
              {canInProject(workspace, 'projects.manage', project.id) ? (
                <Button label={t('trash.restore')} icon="refresh" size="sm" variant="outline" disabled={busy} onPress={() => writes.restoreProject.mutate(project)} />
              ) : null}
              {canPurgeTask(workspace, project.id) ? (
                <IconButton icon="trash" iconSize={14} label={t('trash.deleteNamedForever', { name: project.name })} color={colors.destructive} disabled={busy} onPress={() => requestPurge(project)} />
              ) : null}
            </View>
          ))}
          {shown.tasks.map((task) => {
            const below = (task as { trashed_descendant_count?: number }).trashed_descendant_count ?? 0
            const id = trashIdentifier(task, keyOf)
            return (
              <View key={task.id} className="min-h-10 flex-row items-center gap-2.5 border-b border-border px-3 py-1.5">
                <Pressable accessibilityRole="link" accessibilityLabel={t('trash.openNamed', { name: task.title || t('trash.untitledTask') })} onPress={() => router.push(`/tasks/trash/task/${task.id}`)} className="flex-1 min-w-0 flex-row items-center gap-2.5 self-stretch">
                  <Icon name="tasks" size={15} color={alpha(colors.mutedForeground, 0.7)} />
                  {id ? <Text className="shrink-0 text-[12px] text-muted-foreground">{id}</Text> : null}
                  <Text numberOfLines={1} className="flex-1 min-w-0 text-[13px]">
                    {task.title || t('trash.untitledTask')}
                  </Text>
                </Pressable>
                {below > 0 ? <Text className="shrink-0 text-[12px] text-muted-foreground/70">{t('trash.withSubIssues', { count: below })}</Text> : null}
                <Button label={t('trash.restore')} icon="refresh" size="sm" variant="outline" disabled={busy} onPress={() => writes.restoreTask.mutate(task)} />
                {canPurgeTask(workspace, task.project_id) ? (
                  <IconButton icon="trash" iconSize={14} label={t('trash.deleteNamedForever', { name: task.title || t('trash.untitledTask') })} color=
{colors.destructive} disabled={busy} onPress={() => requestPurgeTask(task)} />
                ) : null}
              </View>
            )
          })}
        </ScrollView>
      )}
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </SafeAreaView>
  )
}

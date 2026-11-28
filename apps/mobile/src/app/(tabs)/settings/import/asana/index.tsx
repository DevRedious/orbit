import type { AsanaImport, AsanaImportProject, AsanaImportTree } from '@orbit/api/generated/types.gen'
import { router, useLocalSearchParams } from 'expo-router'
import i18next from 'i18next'
import { useMemo, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { ScrollView, View } from 'react-native'

import { type FlowSource, ImportFlow, NoteLine, ResultStep } from '../../../../../components/import/Flow'
import {
  Checkbox,
  ChoiceRow,
  ChooserFooter,
  ChooserToolbar,
  ConnectError,
  ConnectSection,
  ExternalLink,
  ImportBody,
  ImportedProjects,
  ImportScreen,
  Paragraph,
  RecentImports,
  Strong,
  WarningLine,
  WarningStrip,
} from '../../../../../components/import/Parts'
import { Badge } from '../../../../../components/settings/Shell'
import { createAsana, importErrorMessage, importNotes, isImportInProgress } from '../../../../../data/import-api'
import { useConnectImport, useStartImport } from '../../../../../hooks/imports'
import { useOrbit } from '../../../../../orbit-context'
import { useProjects } from '../../../../../queries'
import { Button, Input, Text } from '../../../../../ui'

const TOKEN_URL = 'https://app.asana.com/0/my-apps'
const HOME = '/settings/import/asana'

// getters: the strings follow the language at the time they are shown
const SOURCE: FlowSource<'asana'> = {
  kind: 'asana',
  get title() {
    return i18next.t('tasks:import.asana.title')
  },
  get chooseTitle() {
    return i18next.t('tasks:import.asana.chooseTitle')
  },
  home: HOME,
  detail: (item) => item.asana_user_name,
  scanning: () => ({ headline: i18next.t('tasks:import.asana.scanning'), text: i18next.t('tasks:import.asana.scanningDescription') }),
  cancel: {
    get before() {
      return i18next.t('tasks:import.asana.cancelDescription')
    },
    get started() {
      return i18next.t('tasks:import.asana.cancelStartedDescription')
    },
  },
  importing: {
    headline: (item) => (item.status === 'queued' ? i18next.t('tasks:import.common.waiting') : item.progress.total === 0 ? i18next.t('tasks:import.asana.reading') : i18next.t('tasks:import.asana.importing')),
    imported: (done, total) => i18next.t('tasks:import.asana.progress', { done, total }),
    get note() {
      return i18next.t('tasks:import.asana.leave')
    },
  },
  get treeMissing() {
    return i18next.t('tasks:import.asana.listUnavailable')
  },
}

/** The web's Asana import (`/tasks-import/:importId?`): paste a token, choose projects, follow the import. */
export default function AsanaImportScreen() {
  const { importId } = useLocalSearchParams<{ importId?: string }>()
  return <ImportFlow source={SOURCE} importId={importId} connect={<ConnectStep />} chooser={(item, tree) => <Chooser item={item} tree={tree} />} result={(item) => <Result item={item} />} />
}

function ConnectStep() {
  const { t } = useTranslation('tasks')
  const { client, workspaceId } = useOrbit()
  const connect = useConnectImport('asana', (created) => router.replace(`${HOME}/${created.id}`))
  const [token, setToken] = useState('')
  const value = token.trim()
  const submit = () => {
    if (!value) return
    void connect.submit(async () => {
      const created = await createAsana(client, workspaceId, value)
      setToken('')
      return created
    })
  }
  return (
    <ImportScreen title={SOURCE.title}>
      <ImportBody>
        <ConnectSection
          title={t('import.asana.connect')}
          intro={
            <Paragraph>
              <Trans t={t} i18nKey="import.asana.connectHelp" values={{ url: TOKEN_URL }} components={{ docLink: <ExternalLink url={TOKEN_URL} />, b: <Strong /> }} />
            </Paragraph>
          }
        >
          <View className="gap-3">
            <Input label={t('import.asana.tokenLabel')} secureTextEntry autoComplete="off" autoCapitalize="none" autoCorrect={false} placeholder="2/1200…" value={token} onChangeText={setToken} onSubmitEditing={submit} />
            {connect.error ? <ConnectError message={importErrorMessage('asana', connect.error)} running={isImportInProgress(connect.error) && connect.running ? `${HOME}/${connect.running.id}` : null} /> : null}
            <View className="flex-row">
              <Button label={t('import.asana.findProjects')} loading={connect.pending} disabled={!value} onPress={submit} />
            </View>
          </View>
        </ConnectSection>
        <RecentImports imports={connect.imports} name={(item) => item.asana_user_name || 'Asana'} progress={(done, total) => t('import.asana.recentProgress', { done, total })} href={(item) => `${HOME}/${item.id}`} />
      </ImportBody>
    </ImportScreen>
  )
}

/** One workspace's projects grouped by team, teams in the order the scan sorted them. */
function groupByTeam(projects: AsanaImportProject[]): { team: string; projects: AsanaImportProject[] }[] {
  const groups = new Map<string, AsanaImportProject[]>()
  for (const project of projects) {
    const team = project.team_name ?? i18next.t('tasks:import.asana.noTeam')
    groups.set(team, [...(groups.get(team) ?? []), project])
  }
  return [...groups].map(([team, list]) => ({ team, projects: list }))
}

function checkState(ids: string[], selected: ReadonlySet<string>) {
  const count = ids.filter((id) => selected.has(id)).length
  return { checked: count > 0 && count === ids.length, indeterminate: count > 0 && count < ids.length }
}

/** Pick projects. Active projects start selected, archived ones do not. */
function Chooser({ item, tree }: { item: AsanaImport; tree: AsanaImportTree }) {
  const { t } = useTranslation('tasks')
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set(tree.workspaces.flatMap((workspace) => workspace.projects.filter((project) => !project.archived).map((project) => project.gid))))
  const [query, setQuery] = useState('')
  const start = useStartImport('asana')
  const needle = query.trim().toLowerCase()
  const workspaces = useMemo(
    () =>
      tree.workspaces
        .map((workspace) => ({ ...workspace, projects: needle ? workspace.projects.filter((project) => `${project.name} ${project.team_name ?? ''}`.toLowerCase().includes(needle)) : workspace.projects }))
        .filter((workspace) => workspace.projects.length > 0),
    [tree.workspaces, needle],
  )
  const visible = workspaces.flatMap((workspace) => workspace.projects.map((project) => project.gid))
  const count = selected.size
  const toggle = (ids: string[], on: boolean) =>
    setSelected((current) => {
      const next = new Set(current)
      for (const id of ids) {
        if (on) next.add(id)
        else next.delete(id)
      }
      return next
    })
  const all = checkState(visible, selected)
  return (
    <View className="flex-1">
      {tree.truncated ? (
        <WarningStrip>
          <WarningLine>{t('import.asana.truncated')}</WarningLine>
        </WarningStrip>
      ) : null}
      <ChooserToolbar query={query} onQuery={setQuery} placeholder={t('import.asana.filter')} allLabel={t('import.asana.selectAll')} {...all} disabled={visible.length === 0} onToggleAll={() => toggle(visible, !all.checked)} />
      <ScrollView className="flex-1" contentContainerClassName="p-2" keyboardShouldPersistTaps="handled">
        {workspaces.length === 0 ? (
          <Text className="p-4 text-[14px] leading-[20px] text-muted-foreground">{needle ? t('import.asana.noMatch') : t('import.asana.empty')}</Text>
        ) : (
          workspaces.map((workspace) => (
            <View key={workspace.gid} accessibilityLabel={workspace.name} className="gap-1 pb-3">
              <Text accessibilityRole="header" className="px-2 pt-2 font-noto-semibold text-[12px] leading-[16px]">
                {workspace.name}
              </Text>
              {groupByTeam(workspace.projects).map((group) => {
                const ids = group.projects.map((project) => project.gid)
                const state = checkState(ids, selected)
                return (
                  <View key={group.team}>
                    <View className="h-8 flex-row items-center gap-2 px-2">
                      <Checkbox label={t('import.asana.selectTeam', { team: group.team })} {...state} onPress={() => toggle(ids, !state.checked)} />
                      <Text numberOfLines={1} onPress={() => toggle(ids, !state.checked)} className="min-w-0 shrink font-noto-medium text-[12px] text-muted-foreground">
                        {group.team}
                      </Text>
                    </View>
                    {group.projects.map((project) => (
                      <ChoiceRow key={project.gid} indent label={project.name} checked={selected.has(project.gid)} onToggle={() => toggle([project.gid], !selected.has(project.gid))}>
                        <Text numberOfLines={1} className="min-w-0 flex-1 text-[13px]">
                          {project.name}
                        </Text>
                        {project.archived ? <Badge label={t('import.common.archived')} tone="outline" /> : null}
                      </ChoiceRow>
                    ))}
                  </View>
                )
              })}
            </View>
          ))
        )}
      </ScrollView>
      <ChooserFooter
        error={start.isError ? importErrorMessage('asana', start.error) : null}
        label={t('import.asana.start', { count })}
        disabled={count === 0 || start.isPending}
        onImport={() => start.mutate({ importId: item.id, body: { project_gids: [...selected] } })}
      >
        <Text className="min-w-0 flex-1 text-[12px] leading-[16px] text-muted-foreground">{t('import.asana.summary')}</Text>
      </ChooserFooter>
    </View>
  )
}

function Result({ item }: { item: AsanaImport }) {
  const { t } = useTranslation(['tasks', 'common'])
  const projects = useProjects()
  const report = item.report
  return (
    <ResultStep
      source={SOURCE}
      item={item}
      summary={item.error ? <Text className="text-[14px] leading-[20px] text-muted-foreground">{item.error}</Text> : null}
      stats={report ? [[t('import.asana.tasksImported'), item.progress.done], [t('import.common.comments'), report.comments_imported], [t('import.common.files'), report.files_imported], [t('import.common.failed'), item.progress.failed]] : null}
      columns={2}
      notes={importNotes('asana', item).map((note) => <NoteLine key={note}>{note}</NoteLine>)}
      notesTitle={t('import.common.notes')}
      failures={(report?.failures ?? []).map((failure) => ({ key: `${failure.kind}-${failure.asana_gid}`, title: `${failure.title.trim() ? failure.title : t('common:untitled')}${failure.kind === 'project' ? t('import.asana.failedProject') : ''}`, error: failure.error }))}
      failuresTitle={t('import.common.notImported')}
    >
      <ImportedProjects ids={item.project_ids} projects={projects.data} />
    </ResultStep>
  )
}

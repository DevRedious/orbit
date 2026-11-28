import type { LinearImport, LinearImportTree } from '@orbit/api/generated/types.gen'
import { router, useLocalSearchParams } from 'expo-router'
import i18next from 'i18next'
import { useMemo, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { ScrollView, View } from 'react-native'

import { type FlowSource, ImportFlow, NoteLine, ResultStep } from '../../../../../components/import/Flow'
import { ChoiceRow, ChooserFooter, ChooserToolbar, ConnectError, ConnectSection, ExternalLink, ImportBody, ImportedProjects, ImportScreen, Paragraph, RecentImports, WarningLine, WarningStrip } from '../../../../../components/import/Parts'
import { Badge } from '../../../../../components/settings/Shell'
import { createLinear, importErrorMessage, importNotes, isImportInProgress, linearImportProgress, linearRateLimitNotice } from '../../../../../data/import-api'
import { useConnectImport, useStartImport } from '../../../../../hooks/imports'
import { useOrbit } from '../../../../../orbit-context'
import { useProjects } from '../../../../../queries'
import { Button, Input, Text } from '../../../../../ui'

const KEY_URL = 'https://linear.app/settings/account/security'
const HOME = '/settings/import/linear'

// getters: the strings follow the language at the time they are shown
const SOURCE: FlowSource<'linear'> = {
  kind: 'linear',
  get title() {
    return i18next.t('tasks:import.linear.title')
  },
  get chooseTitle() {
    return i18next.t('tasks:import.linear.chooseTitle')
  },
  home: HOME,
  detail: (item) => item.linear_user_name,
  scanning: () => ({ headline: i18next.t('tasks:import.linear.scanning'), text: i18next.t('tasks:import.linear.scanningDescription') }),
  cancel: {
    get before() {
      return i18next.t('tasks:import.linear.cancelDescription')
    },
    get started() {
      return i18next.t('tasks:import.linear.cancelStartedDescription')
    },
  },
  importing: {
    headline: (item) => linearImportProgress(item).label,
    imported: (done, total) => i18next.t('tasks:import.linear.detail.imported', { done, total }),
    progress: linearImportProgress,
    notice: { until: (item) => item.waiting_until, text: linearRateLimitNotice },
    get note() {
      return i18next.t('tasks:import.linear.leave')
    },
  },
  get treeMissing() {
    return i18next.t('tasks:import.linear.listUnavailable')
  },
}

/** The web's Linear import (`/tasks-import/linear/:importId?`): paste an API key, choose teams, follow the import. */
export default function LinearImportScreen() {
  const { importId } = useLocalSearchParams<{ importId?: string }>()
  return <ImportFlow source={SOURCE} importId={importId} connect={<ConnectStep />} chooser={(item, tree) => <Chooser item={item} tree={tree} />} result={(item) => <Result item={item} />} />
}

function ConnectStep() {
  const { t } = useTranslation('tasks')
  const { client, workspaceId } = useOrbit()
  const connect = useConnectImport('linear', (created) => router.replace(`${HOME}/${created.id}`))
  const [key, setKey] = useState('')
  const value = key.trim()
  const submit = () => {
    if (!value) return
    void connect.submit(async () => {
      const created = await createLinear(client, workspaceId, value)
      setKey('')
      return created
    })
  }
  return (
    <ImportScreen title={SOURCE.title}>
      <ImportBody>
        <ConnectSection
          title={t('import.linear.connect')}
          intro={
            <Paragraph>
              <Trans t={t} i18nKey="import.linear.connectHelp" values={{ url: KEY_URL }} components={{ docLink: <ExternalLink url={KEY_URL} /> }} />
            </Paragraph>
          }
        >
          <View className="gap-3">
            <Input label={t('import.linear.keyLabel')} secureTextEntry autoComplete="off" autoCapitalize="none" autoCorrect={false} placeholder="lin_api_…" value={key} onChangeText={setKey} onSubmitEditing={submit} />
            {connect.error ? <ConnectError message={importErrorMessage('linear', connect.error)} running={isImportInProgress(connect.error) && connect.running ? `${HOME}/${connect.running.id}` : null} /> : null}
            <View className="flex-row">
              <Button label={t('import.linear.findTeams')} loading={connect.pending} disabled={!value} onPress={submit} />
            </View>
          </View>
        </ConnectSection>
        <RecentImports imports={connect.imports} name={(item) => item.linear_user_name || 'Linear'} progress={(done, total) => t('import.linear.recentProgress', { done, total })} href={(item) => `${HOME}/${item.id}`} />
      </ImportBody>
    </ImportScreen>
  )
}

/** Pick teams. Active teams start selected, archived ones do not. */
function Chooser({ item, tree }: { item: LinearImport; tree: LinearImportTree }) {
  const { t } = useTranslation('tasks')
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set(tree.teams.filter((team) => !team.archived).map((team) => team.id)))
  const [query, setQuery] = useState('')
  const start = useStartImport('linear')
  const needle = query.trim().toLowerCase()
  const teams = useMemo(() => (needle ? tree.teams.filter((team) => `${team.name} ${team.key}`.toLowerCase().includes(needle)) : tree.teams), [tree.teams, needle])
  const visible = teams.map((team) => team.id)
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
  const chosen = visible.filter((id) => selected.has(id)).length
  const checked = chosen > 0 && chosen === visible.length
  return (
    <View className="flex-1">
      {tree.truncated ? (
        <WarningStrip>
          <WarningLine>{t('import.linear.truncated')}</WarningLine>
        </WarningStrip>
      ) : null}
      <ChooserToolbar query={query} onQuery={setQuery} placeholder={t('import.linear.filter')} allLabel={t('import.linear.selectAll')} checked={checked} indeterminate={chosen > 0 && !checked} disabled={visible.length === 0} onToggleAll={() => toggle(visible, !checked)} />
      <ScrollView className="flex-1" contentContainerClassName="p-2" keyboardShouldPersistTaps="handled">
        {teams.length === 0 ? (
          <Text className="p-4 text-[14px] leading-[20px] text-muted-foreground">{needle ? t('import.linear.noMatch') : t('import.linear.empty')}</Text>
        ) : (
          <View accessibilityLabel={tree.organization} className="gap-1">
            <Text accessibilityRole="header" className="px-2 pt-2 pb-1 font-noto-semibold text-[12px] leading-[16px]">
              {tree.organization}
            </Text>
            {teams.map((team) => (
              <ChoiceRow key={team.id} label={team.name} checked={selected.has(team.id)} onToggle={() => toggle([team.id], !selected.has(team.id))}>
                <Text numberOfLines={1} className="min-w-0 flex-1 text-[13px]">
                  {team.name}
                  {team.key ? <Text className="text-[13px] text-muted-foreground"> · {team.key}</Text> : null}
                </Text>
                {team.archived ? <Badge label={t('import.common.archived')} tone="outline" /> : null}
                <Text className="text-[12px] text-muted-foreground tabular-nums">{t('import.linear.issueCount', { count: team.issue_count })}</Text>
              </ChoiceRow>
            ))}
          </View>
        )}
      </ScrollView>
      <ChooserFooter
        error={start.isError ? importErrorMessage('linear', start.error) : null}
        label={t('import.linear.start', { count })}
        disabled={count === 0 || start.isPending}
        onImport={() => start.mutate({ importId: item.id, body: { team_ids: [...selected] } })}
      >
        <Text className="min-w-0 flex-1 text-[12px] leading-[16px] text-muted-foreground">
          {t('import.linear.summary')}
        </Text>
      </ChooserFooter>
    </View>
  )
}

function Result({ item }: { item: LinearImport }) {
  const { t } = useTranslation(['tasks', 'common'])
  const projects = useProjects()
  const report = item.report
  return (
    <ResultStep
      source={SOURCE}
      item={item}
      summary={item.error ? <Text className="text-[14px] leading-[20px] text-muted-foreground">{item.error}</Text> : null}
      stats={report ? [[t('import.linear.issuesImported'), item.progress.done], [t('import.common.comments'), report.comments_imported], [t('import.common.files'), report.files_imported], [t('import.common.failed'), item.progress.failed]] : null}
      columns={2}
      notes={importNotes('linear', item).map((note) => <NoteLine key={note}>{note}</NoteLine>)}
      notesTitle={t('import.common.notes')}
      failures={(report?.failures ?? []).map((failure) => ({ key: `${failure.kind}-${failure.linear_id}`, title: `${failure.title.trim() ? failure.title : t('common:untitled')}${failure.kind === 'issue' ? '' : t('import.common.failureKind', { kind: failure.kind })}`, error: failure.error }))}
      failuresTitle={t('import.common.notImported')}
    >
      <ImportedProjects ids={item.project_ids} projects={projects.data} />
    </ResultStep>
  )
}

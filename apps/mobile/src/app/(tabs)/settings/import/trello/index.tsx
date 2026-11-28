import type { TrelloImport, TrelloImportTree } from '@orbit/api/generated/types.gen'
import { router, useLocalSearchParams } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import i18next from 'i18next'
import { type ReactNode, useMemo, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { ScrollView, View } from 'react-native'

import { type FlowSource, ImportFlow, NoteLine, ResultStep } from '../../../../../components/import/Flow'
import { ChoiceRow, ChooserFooter, ChooserToolbar, ConnectError, ConnectSection, ExternalLink, ImportBody, ImportedProjects, ImportScreen, Paragraph, RecentImports, Strong, WarningLine, WarningStrip } from '../../../../../components/import/Parts'
import { Badge } from '../../../../../components/settings/Shell'
import { createTrello, importErrorMessage, importNotes, isImportInProgress, trelloCredentialField, trelloTokenUrl } from '../../../../../data/import-api'
import { useConnectImport, useStartImport } from '../../../../../hooks/imports'
import { useOrbit } from '../../../../../orbit-context'
import { useProjects } from '../../../../../queries'
import { Button, Input, Text } from '../../../../../ui'

const POWER_UP_ADMIN_URL = 'https://trello.com/apps/admin'
const HOME = '/settings/import/trello'

// getters: the strings follow the language at the time they are shown
const SOURCE: FlowSource<'trello'> = {
  kind: 'trello',
  get title() {
    return i18next.t('tasks:import.trello.title')
  },
  get chooseTitle() {
    return i18next.t('tasks:import.trello.chooseTitle')
  },
  home: HOME,
  detail: (item) => item.trello_user_name,
  scanning: () => ({ headline: i18next.t('tasks:import.trello.scanning'), text: i18next.t('tasks:import.trello.scanningDescription') }),
  cancel: {
    get before() {
      return i18next.t('tasks:import.trello.cancelDescription')
    },
    get started() {
      return i18next.t('tasks:import.trello.cancelStartedDescription')
    },
  },
  importing: {
    headline: (item) => (item.status === 'queued' ? i18next.t('tasks:import.common.waiting') : item.progress.total === 0 ? i18next.t('tasks:import.trello.reading') : i18next.t('tasks:import.trello.importing')),
    imported: (done, total) => i18next.t('tasks:import.trello.progress', { done, total }),
    get note() {
      return i18next.t('tasks:import.trello.leave')
    },
  },
  get treeMissing() {
    return i18next.t('tasks:import.trello.listUnavailable')
  },
}

/** The web's Trello import (`/tasks-import/trello/:importId?`): paste a Power-Up key and a token, choose boards. */
export default function TrelloImportScreen() {
  const { importId } = useLocalSearchParams<{ importId?: string }>()
  return <ImportFlow source={SOURCE} importId={importId} connect={<ConnectStep />} chooser={(item, tree) => <Chooser item={item} tree={tree} />} result={(item) => <Result item={item} />} />
}

/** One numbered step of the web's ordered list. */
function Step({ number, children }: { number: number; children: ReactNode }) {
  return (
    <View className="flex-row">
      <Text className="w-5 text-[14px] leading-[20px] text-muted-foreground">{number}.</Text>
      <Text className="flex-1 text-[14px] leading-[20px] text-muted-foreground">{children}</Text>
    </View>
  )
}

function ConnectStep() {
  const { t } = useTranslation('tasks')
  const { client, workspaceId } = useOrbit()
  const connect = useConnectImport('trello', (created) => router.replace(`${HOME}/${created.id}`))
  const [key, setKey] = useState('')
  const [token, setToken] = useState('')
  const field = trelloCredentialField(connect.error)
  const trimmedKey = key.trim()
  const ready = trimmedKey !== '' && token.trim() !== ''
  const submit = () => {
    if (!ready) return
    const credentials = { key: trimmedKey, token: token.trim() }
    void connect.submit(async () => {
      const created = await createTrello(client, workspaceId, credentials)
      setKey('')
      setToken('')
      return created
    })
  }
  const fieldError = (name: 'key' | 'token') => (field === name ? importErrorMessage('trello', connect.error) : undefined)
  const plain = { secureTextEntry: true, autoComplete: 'off', autoCapitalize: 'none', autoCorrect: false } as const
  return (
    <ImportScreen title={SOURCE.title}>
      <ImportBody>
        <ConnectSection title={t('import.trello.connect')} help={t('import.trello.connectHint')}>
          <View className="gap-4">
            <View className="gap-1.5">
              <Text className="font-noto-medium text-[14px] leading-[19.25px]">{t('import.trello.keyLabel')}</Text>
              <View className="gap-0.5">
                <Step number={1}>
                  <Trans t={t} i18nKey="import.trello.keyStep1" components={{ docLink: <ExternalLink url={POWER_UP_ADMIN_URL} />, b: <Strong /> }} />
                </Step>
                <Step number={2}>
                  <Trans t={t} i18nKey="import.trello.keyStep2" components={{ b: <Strong /> }} />
                </Step>
                <Step number={3}>
                  <Trans t={t} i18nKey="import.trello.keyStep3" components={{ b: <Strong /> }} />
                </Step>
              </View>
              <Input
                accessibilityLabel={t('import.trello.keyLabel')}
                {...plain}
                value={key}
                error={fieldError('key')}
                onChangeText={(value) => {
                  setKey(value)
                  if (field === 'key') connect.setError(null)
                }}
              />
            </View>
            <View className="gap-1.5">
              <Text className="font-noto-medium text-[14px] leading-[19.25px]">{t('import.trello.tokenLabel')}</Text>
              <Paragraph>
                {trimmedKey ? (
                  <Text accessibilityRole="link" onPress={() => void WebBrowser.openBrowserAsync(trelloTokenUrl(trimmedKey)).catch(() => undefined)} className="text-[14px] leading-[20px] text-primary underline">
                    {t('import.trello.generateToken')}
                  </Text>
                ) : (
                  t('import.trello.generateTokenFirst')
                )}{' '}
                {t('import.trello.tokenHelp')}
              </Paragraph>
              <Input
                accessibilityLabel={t('import.trello.tokenLabel')}
                {...plain}
                value={token}
                error={fieldError('token')}
                onSubmitEditing={submit}
                onChangeText={(value) => {
                  setToken(value)
                  if (field === 'token') connect.setError(null)
                }}
              />
            </View>
            {connect.error && !field ? <ConnectError message={importErrorMessage('trello', connect.error)} running={isImportInProgress(connect.error) && connect.running ? `${HOME}/${connect.running.id}` : null} /> : null}
            <View className="flex-row">
              <Button label={t('import.trello.findBoards')} loading={connect.pending} disabled={!ready} onPress={submit} />
            </View>
          </View>
        </ConnectSection>
        <RecentImports imports={connect.imports} name={(item) => item.trello_user_name || 'Trello'} progress={(done, total) => t('import.trello.recentProgress', { done, total })} href={(item) => `${HOME}/${item.id}`} />
      </ImportBody>
    </ImportScreen>
  )
}

/** Pick boards, grouped by Trello Workspace. Open boards start selected, archived ones do not. */
function Chooser({ item, tree }: { item: TrelloImport; tree: TrelloImportTree }) {
  const { t } = useTranslation('tasks')
  const boards = useMemo(() => tree.workspaces.flatMap((group) => group.boards), [tree.workspaces])
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set(boards.filter((board) => !board.archived).map((board) => board.id)))
  const [query, setQuery] = useState('')
  const start = useStartImport('trello')
  const needle = query.trim().toLowerCase()
  const groups = useMemo(
    () => tree.workspaces.map((group) => ({ ...group, boards: needle ? group.boards.filter((board) => board.name.toLowerCase().includes(needle)) : group.boards })).filter((group) => group.boards.length > 0),
    [tree.workspaces, needle],
  )
  const visible = groups.flatMap((group) => group.boards.map((board) => board.id))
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
          <WarningLine>{t('import.trello.truncated')}</WarningLine>
        </WarningStrip>
      ) : null}
      <ChooserToolbar query={query} onQuery={setQuery} placeholder={t('import.trello.filter')} allLabel={t('import.trello.selectAll')} checked={checked} indeterminate={chosen > 0 && !checked} disabled={visible.length === 0} onToggleAll={() => toggle(visible, !checked)} />
      <ScrollView className="flex-1" contentContainerClassName="p-2" keyboardShouldPersistTaps="handled">
        {groups.length === 0 ? (
          <Text className="p-4 text-[14px] leading-[20px] text-muted-foreground">{needle ? t('import.trello.noMatch') : t('import.trello.empty')}</Text>
        ) : (
          groups.map((group) => {
            const heading = group.id === null ? t('import.trello.otherBoards') : group.name
            return (
              <View key={group.id ?? 'other'} accessibilityLabel={heading} className="gap-1">
                <Text accessibilityRole="header" className="px-2 pt-2 pb-1 font-noto-semibold text-[12px] leading-[16px]">
                  {heading}
                </Text>
                {group.boards.map((board) => (
                  <ChoiceRow key={board.id} label={board.name} checked={selected.has(board.id)} onToggle={() => toggle([board.id], !selected.has(board.id))}>
                    <Text numberOfLines={1} className="min-w-0 flex-1 text-[13px]">
                      {board.name}
                    </Text>
                    {board.archived ? <Badge label={t('import.common.archived')} tone="outline" /> : null}
                    {board.card_count === null ? null : <Text className="text-[12px] text-muted-foreground tabular-nums">{t('import.trello.cardCount', { count: board.card_count })}</Text>}
                  </ChoiceRow>
                ))}
              </View>
            )
          })
        )}
      </ScrollView>
      <ChooserFooter
        error={start.isError ? importErrorMessage('trello', start.error) : null}
        label={t('import.trello.start', { count })}
        disabled={count === 0 || start.isPending}
        onImport={() => start.mutate({ importId: item.id, body: { board_ids: [...selected] } })}
      >
        <Text className="min-w-0 flex-1 text-[12px] leading-[16px] text-muted-foreground">
          {t('import.trello.summary')}
        </Text>
      </ChooserFooter>
    </View>
  )
}

function Result({ item }: { item: TrelloImport }) {
  const { t } = useTranslation(['tasks', 'common'])
  const projects = useProjects()
  const report = item.report
  return (
    <ResultStep
      source={SOURCE}
      item={item}
      summary={item.error ? <Text className="text-[14px] leading-[20px] text-muted-foreground">{item.error}</Text> : null}
      stats={report ? [[t('import.trello.cardsImported'), item.progress.done], [t('import.common.comments'), report.comments_imported], [t('import.common.files'), report.files_imported], [t('import.common.failed'), item.progress.failed]] : null}
      columns={2}
      notes={importNotes('trello', item).map((note) => <NoteLine key={note}>{note}</NoteLine>)}
      notesTitle={t('import.common.notes')}
      failures={(report?.failures ?? []).map((failure) => ({ key: `${failure.kind}-${failure.trello_id}`, title: `${failure.title.trim() ? failure.title : t('common:untitled')}${failure.kind === 'card' ? '' : t('import.common.failureKind', { kind: failure.kind })}`, error: failure.error }))}
      failuresTitle={t('import.common.notImported')}
    >
      <ImportedProjects ids={item.project_ids} projects={projects.data} />
    </ResultStep>
  )
}

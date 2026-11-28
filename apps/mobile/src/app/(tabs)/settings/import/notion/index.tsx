import type { NotionImport, NotionImportNode, NotionImportTree } from '@orbit/api/generated/types.gen'
import { notionDatabaseNotes } from '@orbit/database/notionImport'
import { router, useLocalSearchParams } from 'expo-router'
import i18next from 'i18next'
import { useMemo, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { type FlowSource, ImportFlow, NoteLine, ResultStep } from '../../../../../components/import/Flow'
import {
  ChooserFooter,
  ConnectError,
  ConnectSection,
  DestinationFields,
  ExternalLink,
  ImportBody,
  ImportedPages,
  ImportScreen,
  ImportTreePicker,
  NodeIcon,
  Paragraph,
  RecentImports,
  WarningLine,
  WarningStrip,
} from '../../../../../components/import/Parts'
import { buildSelectionTree, countList, createNotion, destinationLabel, importErrorMessage, importNotes, importSelection, isImportInProgress, selectAll, selectedCount } from '../../../../../data/import-api'
import { useConnectImport, useImportDestination, useStartImport } from '../../../../../hooks/imports'
import { useOrbit } from '../../../../../orbit-context'
import { usePages, useTeamspaces } from '../../../../../queries'
import { Button, Input, Text } from '../../../../../ui'

const TOKEN_URL = 'https://www.notion.so/developers/tokens'
const HOME = '/settings/import/notion'

// getters: the strings follow the language at the time they are shown
const SOURCE: FlowSource<'notion'> = {
  kind: 'notion',
  get title() {
    return i18next.t('docs:notionImport.title')
  },
  get chooseTitle() {
    return i18next.t('docs:notionImport.choosePages')
  },
  home: HOME,
  detail: (item) => item.notion_workspace_name,
  scanning: (item) => ({
    headline: item.notion_workspace_name ? i18next.t('docs:notionImport.scanningNamed', { name: item.notion_workspace_name }) : i18next.t('docs:notionImport.scanning'),
    text: i18next.t('docs:notionImport.scanningHint'),
  }),
  cancel: {
    get before() {
      return i18next.t('docs:notionImport.cancelDescription')
    },
    get started() {
      return i18next.t('docs:notionImport.cancelStartedDescription')
    },
  },
  importing: {
    headline: (item) => (item.status === 'queued' ? i18next.t('docs:notionImport.waiting') : i18next.t('docs:notionImport.importing')),
    imported: (done, total) => i18next.t('docs:notionImport.progressImported', { done, total }),
    get note() {
      return i18next.t('docs:notionImport.leaveHint')
    },
  },
  get treeMissing() {
    return i18next.t('docs:notionImport.scanUnavailable')
  },
}

/** The web's Notion import (`/docs/import/:importId?`): paste a token, choose pages and a destination, follow it. */
export default function NotionImportScreen() {
  const { importId } = useLocalSearchParams<{ importId?: string }>()
  return (
    <ImportFlow
      source={SOURCE}
      importId={importId}
      connect={<ConnectStep />}
      chooser={(item, tree) => <Chooser item={item} tree={tree} />}
      result={(item) => <Result item={item} />}
    />
  )
}

function ConnectStep() {
  const { t } = useTranslation('docs')
  const { client, workspaceId } = useOrbit()
  const connect = useConnectImport('notion', (created) => router.replace(`${HOME}/${created.id}`))
  const [token, setToken] = useState('')
  const value = token.trim()
  const submit = () => {
    if (!value) return
    void connect.submit(async () => {
      const created = await createNotion(client, workspaceId, value)
      setToken('')
      return created
    })
  }
  return (
    <ImportScreen title={SOURCE.title}>
      <ImportBody>
        <ConnectSection
          title={t('notionImport.connect')}
          intro={
            <Paragraph>
              <Trans t={t} i18nKey="notionImport.connectHint" components={{ link: <ExternalLink url={TOKEN_URL} /> }} />
            </Paragraph>
          }
        >
          <View className="gap-3">
            <Input label={t('notionImport.token')} secureTextEntry autoComplete="off" autoCapitalize="none" autoCorrect={false} placeholder="ntn_…" value={token} onChangeText={setToken} onSubmitEditing={submit} />
            {connect.error ? (
              <ConnectError message={importErrorMessage('notion', connect.error)} running={isImportInProgress(connect.error) && connect.running ? `${HOME}/${connect.running.id}` : null} />
            ) : null}
            <View className="flex-row">
              <Button label={t('notionImport.scan')} loading={connect.pending} disabled={!value} onPress={submit} />
            </View>
          </View>
        </ConnectSection>
        <RecentImports imports={connect.imports} name={(item) => item.notion_workspace_name || 'Notion'} progress={(done, total) => t('notionImport.progressShort', { done, total })} href={(item) => `${HOME}/${item.id}`} />
      </ImportBody>
    </ImportScreen>
  )
}

function Chooser({ item, tree }: { item: NotionImport; tree: NotionImportTree }) {
  const { t } = useTranslation('docs')
  const pages = usePages()
  const teamspaces = useTeamspaces()
  const index = useMemo(() => buildSelectionTree(tree.nodes, (node) => [node.notion_id, node.parent_id]), [tree.nodes])
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => selectAll(index))
  const destination = useImportDestination(teamspaces.data, pages.data)
  const start = useStartImport('notion')
  const count = selectedCount(index, selected)
  const submit = () => {
    const selection = importSelection(index, selected)
    if (!selection) return
    start.mutate({ importId: item.id, body: { selection: 'all' in selection ? selection : { notion_ids: selection.roots }, destination: destination.body } })
  }
  return (
    <View className="flex-1">
      {tree.truncated || tree.incomplete ? (
        <WarningStrip>
          {tree.truncated ? <WarningLine>{t('notionImport.truncated')}</WarningLine> : null}
          {tree.incomplete ? <WarningLine>{t('notionImport.incomplete')}</WarningLine> : null}
        </WarningStrip>
      ) : null}
      <ImportTreePicker
        tree={index}
        selected={selected}
        onSelectedChange={setSelected}
        label={t('notionImport.treeLabel')}
        empty={t('notionImport.noPages')}
        icon={(node: NotionImportNode) => (node.icon ? <Text className="text-[13px]">{node.icon}</Text> : <NodeIcon name={node.kind === 'database' ? 'database' : 'docs'} />)}
      />
      <ChooserFooter error={start.isError ? importErrorMessage('notion', start.error) : null} label={t('notionImport.importCount', { count })} disabled={count === 0 || start.isPending} onImport={submit}>
        <DestinationFields destination={destination} />
      </ChooserFooter>
    </View>
  )
}

function Result({ item }: { item: NotionImport }) {
  const { t } = useTranslation(['docs', 'common'])
  const pages = usePages()
  const teamspaces = useTeamspaces()
  const report = item.report
  const destination = destinationLabel(item.destination, teamspaces.data, pages.data)
  const database = report ? notionDatabaseNotes(report) : null
  const skipped = countList(database?.skipped ?? {})
  const lossy = countList(database?.lossy ?? {})
  const notes = [
    ...importNotes('notion', item).map((note) => <NoteLine key={note}>{note}</NoteLine>),
    ...(skipped
      ? [
          <NoteLine key="skipped">
            {t('notionImport.skippedBlocks')} <Text className="text-[14px] leading-[20px] text-muted-foreground">{skipped}</Text>
          </NoteLine>,
        ]
      : []),
    ...(lossy
      ? [
          <NoteLine key="lossy">
            {t('notionImport.simplifiedBlocks')} <Text className="text-[14px] leading-[20px] text-muted-foreground">{lossy}</Text>
          </NoteLine>,
        ]
      : []),
  ]
  return (
    <ResultStep
      source={SOURCE}
      item={item}
      summary={
        <>
          {item.error ? <Text className="text-[14px] leading-[20px] text-muted-foreground">{item.error}</Text> : null}
          {destination && item.progress.total > 0 ? <Text className="text-[14px] leading-[20px] text-muted-foreground">{t('notionImport.destination', { destination })}</Text> : null}
        </>
      }
      stats={item.progress.total > 0 ? [[t('notionImport.statPagesImported'), item.progress.done], [t('notionImport.statFilesImported'), report?.files_imported ?? 0], [t('notionImport.statPagesFailed'), item.progress.failed]] : null}
      columns={1}
      notes={notes}
      notesTitle={t('notionImport.notes')}
      failures={(report?.failures ?? []).map((failure) => ({ key: failure.notion_id, title: failure.title.trim() ? failure.title : t('common:untitled'), error: failure.error }))}
      failuresTitle={t('notionImport.failedPages')}
    >
      <ImportedPages rootIds={item.root_page_ids} pages={pages.data} />
    </ResultStep>
  )
}

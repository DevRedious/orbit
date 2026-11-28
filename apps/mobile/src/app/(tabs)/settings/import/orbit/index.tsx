import type { OrbitImport, OrbitImportTree } from '@orbit/api/generated/types.gen'
import { CHANNEL_GROUPS, fullSelection, orbitImportName } from '@orbit/api/orbitImports'
import * as Clipboard from 'expo-clipboard'
import * as DocumentPicker from 'expo-document-picker'
import { router, useLocalSearchParams } from 'expo-router'
import i18next from 'i18next'
import { useRef, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { Pressable, ScrollView, View } from 'react-native'

import { type FlowSource, ImportFlow, NoteLine, ResultStep } from '../../../../../components/import/Flow'
import { Checkbox, ChoiceRow, ChooserFooter, ConnectError, ConnectSection, ImportBody, ImportScreen, Paragraph, RecentImports, Strong } from '../../../../../components/import/Parts'
import { createOrbit, importErrorMessage, importNotes, isImportInProgress, orbitImportPhase, uploadOrbit } from '../../../../../data/import-api'
import { useConnectImport, useStartImport } from '../../../../../hooks/imports'
import { useOrbit } from '../../../../../orbit-context'
import { useTheme } from '../../../../../theme'
import { Button, Icon, Input, Spinner, Text, LabelTip } from '../../../../../ui'
import { uploadPart } from '../../../../../upload-part'

const HOME = '/settings/import/orbit'

// getters: the strings follow the language at the time they are shown
const SOURCE: FlowSource<'orbit'> = {
  kind: 'orbit',
  get title() {
    return i18next.t('settings:orbitImport.title')
  },
  get chooseTitle() {
    return i18next.t('settings:importMobile.orbit.chooseTitle')
  },
  home: HOME,
  detail: orbitImportName,
  scanning: orbitImportPhase,
  cancel: {
    get before() {
      return i18next.t('settings:orbitImport.cancelConfirm.description')
    },
    get started() {
      return i18next.t('settings:orbitImport.cancelConfirm.descriptionStarted')
    },
  },
  importing: {
    headline: (item) => (item.status === 'queued' ? i18next.t('settings:orbitImport.importing.waiting') : i18next.t('settings:orbitImport.importing.running')),
    imported: (done, total) => i18next.t('settings:orbitImport.importing.progress', { done, total }),
    get note() {
      return i18next.t('settings:orbitImport.importing.leave')
    },
  },
  get treeMissing() {
    return i18next.t('settings:orbitImport.choose.unavailable')
  },
}

/** The web's Orbit import (`/settings/import/orbit/:importId?`): connect or upload, choose, follow the import. */
export default function OrbitImportScreen() {
  const { importId } = useLocalSearchParams<{ importId?: string }>()
  return <ImportFlow source={SOURCE} importId={importId} connect={<ConnectStep />} chooser={(item, tree) => <Chooser item={item} tree={tree} />} result={(item) => <Result item={item} />} />
}

function ConnectStep() {
  const { t } = useTranslation('settings')
  const { colors } = useTheme()
  const { client, workspaceId } = useOrbit()
  const connect = useConnectImport('orbit', (created) => router.replace(`${HOME}/${created.id}`))
  const [url, setUrl] = useState('')
  const [token, setToken] = useState('')
  const [upload, setUpload] = useState<{ name: string; controller: AbortController } | null>(null)
  const busy = useRef(false)
  const [origin, setOrigin] = useState<'url' | 'upload'>('url')
  const ready = Boolean(url.trim() && token.trim())
  const running = isImportInProgress(connect.error) && connect.running ? `${HOME}/${connect.running.id}` : null

  const submit = () => {
    if (!ready) return
    setOrigin('url')
    void connect.submit(async () => {
      const created = await createOrbit(client, workspaceId, url.trim(), token.trim())
      setToken('')
      return created
    })
  }

  const choose = async () => {
    if (busy.current) return
    const picked = await DocumentPicker.getDocumentAsync({ type: ['application/zip', 'application/x-zip-compressed'], copyToCacheDirectory: true })
    const asset = picked.canceled ? undefined : picked.assets[0]
    if (!asset) return
    busy.current = true
    setOrigin('upload')
    const controller = new AbortController()
    setUpload({ name: asset.name, controller })
    try {
      await connect.submit(async () => uploadOrbit(client, workspaceId, await uploadPart(asset.uri, asset.name), asset.name, controller.signal))
    } finally {
      if (controller.signal.aborted) connect.setError(null)
      busy.current = false
      setUpload(null)
    }
  }

  return (
    <ImportScreen title={SOURCE.title}>
      <ImportBody>
        <ConnectSection
          title={t('importMobile.orbit.connect')}
          help={t('orbitImport.connect.description')}
          intro={
            <Paragraph>
              <Trans t={t} i18nKey="orbitImport.connect.intro" components={{ b: <Strong /> }} />
            </Paragraph>
          }
        >
          <View className="gap-3">
            <Input label={t('orbitImport.connect.url')} keyboardType="url" autoComplete="off" autoCapitalize="none" autoCorrect={false} placeholder="https://orbit.example.com" value={url} onChangeText={setUrl} />
            <Input label={t('orbitImport.connect.token')} secureTextEntry autoComplete="off" autoCapitalize="none" autoCorrect={false} value={token} onChangeText={setToken} onSubmitEditing={submit} />
            {connect.error && origin === 'url' ? <ConnectError message={importErrorMessage('orbit', connect.error)} running={running} /> : null}
            <View className="flex-row">
              <Button label={t('orbitImport.connect.submit')} loading={connect.pending && origin === 'url'} disabled={!ready || connect.pending} onPress={submit} />
            </View>
          </View>
        </ConnectSection>
        <ConnectSection title={t('orbitImport.upload.title')} help={t('orbitImport.upload.description')}>
          {upload ? (
            <View accessibilityLiveRegion="polite" className="gap-2">
              <View className="flex-row items-center gap-2">
                <Spinner />
                <Text numberOfLines={1} className="min-w-0 flex-1 text-[14px] leading-[20px]">
                  {t('orbitImport.upload.uploading', { name: upload.name })}
                </Text>
              </View>
              <View className="flex-row">
                <Button label={t('orbitImport.upload.cancel')} variant="outline" size="sm" onPress={() => upload.controller.abort()} />
              </View>
            </View>
          ) : (
            <View className="flex-row">
              <Button label={t('orbitImport.upload.choose')} icon="documentUpload" variant="outline" disabled={connect.pending} onPress={() => void choose()} />
            </View>
          )}
          {connect.error && origin === 'upload' ? <ConnectError message={importErrorMessage('orbit', connect.error)} running={running} /> : null}
        </ConnectSection>
        <RecentImports imports={connect.imports} name={orbitImportName} progress={(done, total) => t('importMobile.recentItems', { done, total })} href={(item) => `${HOME}/${item.id}`} />
      </ImportBody>
    </ImportScreen>
  )
}

type Choice = { id: string; name: string; detail?: string; count: string }

/** One group of rows with a "select all" box in its header. */
function ChoiceGroup({ title, choices, selected, onChange }: { title: string; choices: Choice[]; selected: ReadonlySet<string>; onChange: (next: ReadonlySet<string>) => void }) {
  const { t } = useTranslation('settings')
  if (choices.length === 0) return null
  const chosen = choices.filter((choice) => selected.has(choice.id)).length
  const all = chosen === choices.length
  const toggle = (ids: string[], on: boolean) => {
    const next = new Set(selected)
    for (const id of ids) {
      if (on) next.add(id)
      else next.delete(id)
    }
    onChange(next)
  }
  const toggleAll = () => toggle(choices.map((choice) => choice.id), !all)
  return (
    <View accessibilityLabel={title} className="gap-1">
      <Pressable onPress={toggleAll} className="h-8 flex-row items-center gap-2 px-2">
        <Checkbox label={t('orbitImport.choose.selectAll', { group: title.toLowerCase() })} checked={all} indeterminate={chosen > 0 && !all} onPress={toggleAll} />
        <Text accessibilityRole="header" className="font-noto-semibold text-[12px] leading-[16px]">
          {title}
        </Text>
      </Pressable>
      {choices.map((choice) => (
        <ChoiceRow key={choice.id} indent label={choice.name} checked={selected.has(choice.id)} onToggle={() => toggle([choice.id], !selected.has(choice.id))}>
          <Text numberOfLines={1} className="min-w-0 flex-1 text-[13px]">
            {choice.name}
            {choice.detail ? <Text className="text-[13px] text-muted-foreground"> · {choice.detail}</Text> : null}
          </Text>
          <Text className="text-[12px] text-muted-foreground tabular-nums">{choice.count}</Text>
        </ChoiceRow>
      ))}
    </View>
  )
}

/** Everything starts selected. A personal import has only private pages and channels. */
function Chooser({ item, tree }: { item: OrbitImport; tree: OrbitImportTree }) {
  const { t } = useTranslation('settings')
  const full = item.mode === 'full'
  const [initial] = useState(() => fullSelection(item.mode, tree))
  const [projects, setProjects] = useState<ReadonlySet<string>>(() => new Set(initial.project_ids))
  const [teamspaces, setTeamspaces] = useState<ReadonlySet<string>>(() => new Set(initial.teamspace_ids))
  const [privatePages, setPrivatePages] = useState(initial.include_private_pages)
  const [customPages, setCustomPages] = useState(initial.include_custom_pages)
  const [channels, setChannels] = useState<ReadonlySet<string>>(() => new Set(initial.channel_ids))
  const start = useStartImport('orbit')
  const selection = {
    project_ids: full ? [...projects] : [],
    teamspace_ids: full ? [...teamspaces] : [],
    include_private_pages: privatePages,
    include_custom_pages: full && customPages,
    channel_ids: [...channels],
  }
  const empty = !selection.project_ids.length && !selection.teamspace_ids.length && !privatePages && !selection.include_custom_pages && !selection.channel_ids.length
  const nothing = (full ? tree.projects.length + tree.teamspaces.length + tree.custom_page_count : 0) + tree.private_page_count + tree.channels.length === 0
  return (
    <View className="flex-1">
      <ScrollView className="flex-1" contentContainerClassName="gap-3 p-2">
        {nothing ? <Text className="p-2 text-[14px] leading-[20px] text-muted-foreground">{t('orbitImport.choose.nothing')}</Text> : null}
        {full ? (
          <>
            <ChoiceGroup title={t('orbitImport.choose.projects')} selected={projects} onChange={setProjects} choices={tree.projects.map((project) => ({ id: project.id, name: project.name, detail: project.key, count: t('orbitImport.counts.tasks', { count: project.task_count }) }))} />
            <ChoiceGroup title={t('orbitImport.choose.teamspaces')} selected={teamspaces} onChange={setTeamspaces} choices={tree.teamspaces.map((teamspace) => ({ id: teamspace.id, name: teamspace.name, count: t('orbitImport.counts.pages', { count: teamspace.page_count }) }))} />
          </>
        ) : null}
        {tree.private_page_count > 0 ? (
          <ChoiceRow label={t('importMobile.orbit.selectPrivatePages')} checked={privatePages} onToggle={() => setPrivatePages(!privatePages)}>
            <Text className="min-w-0 flex-1 font-noto-semibold text-[12px] leading-[16px]">{t('orbitImport.choose.privatePages')}</Text>
            <Text className="text-[12px] text-muted-foreground tabular-nums">{t('orbitImport.counts.pages', { count: tree.private_page_count })}</Text>
          </ChoiceRow>
        ) : null}
        {full && tree.custom_page_count > 0 ? (
          <ChoiceRow label={t('importMobile.orbit.selectCustomPages')} checked={customPages} onToggle={() => setCustomPages(!customPages)}>
            <Text className="min-w-0 flex-1 font-noto-semibold text-[12px] leading-[16px]">{t('orbitImport.choose.customPages')}</Text>
            <Text className="text-[12px] text-muted-foreground tabular-nums">{t('orbitImport.counts.pages', { count: tree.custom_page_count })}</Text>
          </ChoiceRow>
        ) : null}
        {CHANNEL_GROUPS.map((group) => (
          <ChoiceGroup
            key={group.kind}
            title={t(`orbitImport.choose.channelGroups.${group.kind}`)}
            selected={channels}
            onChange={setChannels}
            choices={tree.channels
              .filter((channel) => channel.kind === group.kind)
              .map((channel) => ({ id: channel.id, name: group.kind === 'dm' ? channel.name : `#${channel.name}`, count: t('orbitImport.counts.messages', { count: channel.message_count }) }))}
          />
        ))}
      </ScrollView>
      <ChooserFooter error={start.isError ? importErrorMessage('orbit', start.error) : null} label={t('orbitImport.choose.submit')} disabled={empty || start.isPending} onImport={() => start.mutate({ importId: item.id, body: { selection } })}>
        <Text className="min-w-0 flex-1 text-[12px] leading-[16px] text-muted-foreground">
          {full
            ? t('orbitImport.choose.hintFull')
            : t('orbitImport.choose.hintPersonal')}
        </Text>
      </ChooserFooter>
    </View>
  )
}

function Result({ item }: { item: OrbitImport }) {
  const { t } = useTranslation(['settings', 'tasks', 'common'])
  const { colors } = useTheme()
  const { session } = useOrbit()
  const [copied, setCopied] = useState(false)
  const report = item.report
  const created = report?.created
  return (
    <ResultStep
      source={SOURCE}
      item={item}
      summary={item.error ? <Text className="text-[14px] leading-[20px] text-muted-foreground">{item.error}</Text> : null}
      stats={
        created
          ? [
              [t('orbitImport.result.projects'), created.projects ?? 0],
              [t('orbitImport.result.tasks'), created.tasks ?? 0],
              [t('orbitImport.result.pages'), created.pages ?? 0],
              [t('orbitImport.result.channels'), created.channels ?? 0],
              [t('orbitImport.result.messages'), created.messages ?? 0],
              [t('orbitImport.result.files'), created.files ?? 0],
              ...(created.custom_pages ? [[t('orbitImport.result.customPages'), created.custom_pages] as const] : []),
            ]
          : null
      }
      columns={2}
      notes={importNotes('orbit', item).map((note) => <NoteLine key={note}>{note}</NoteLine>)}
      notesTitle={t('tasks:import.common.notes')}
      failures={(report?.failures ?? []).map((failure, index) => ({ key: `${failure.kind}-${index}`, title: `${failure.title.trim() ? failure.title : t('common:untitled')}${t('tasks:import.common.failureKind', { kind: failure.kind })}`, error: failure.error }))}
      failuresTitle={t('orbitImport.result.failuresTitle')}
    >
      {report && report.unmatched_users.length > 0 ? (
        <View accessibilityLabel={t('orbitImport.result.unmatchedTitle')} className="gap-2">
          <LabelTip label={t('orbitImport.result.unmatchedTitle')} text={t('orbitImport.result.unmatchedHint')} className="font-noto-medium text-[12px] leading-[16px] text-muted-foreground" />
          <View className="border-t border-border">
            {report.unmatched_users.map((user) => (
              <View key={user.email ?? user.name} className="flex-row items-center gap-3 border-b border-border px-1 py-2">
                <Text numberOfLines={1} className="min-w-0 flex-1 text-[13px]">
                  {user.name}
                </Text>
                <Text numberOfLines={1} className="min-w-0 shrink text-[13px] text-muted-foreground">
                  {user.email}
                </Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}
      {report?.members_must_import_private && item.status === 'completed' ? (
        <View accessibilityLabel={t('orbitImport.result.privateAria')} className="gap-2 rounded-lg border border-border p-3">
          <Text className="text-[14px] leading-[20px]">{t('orbitImport.result.privateNote')}</Text>
          <View className="flex-row items-center gap-2">
            <Button label={copied ? t('copied') : t('orbitImport.result.copyLink')} icon="copy" variant="outline" size="sm" onPress={() => void Clipboard.setStringAsync(`${session.server}${HOME}`).then(setCopied, () => setCopied(false))} />
            {copied ? <Icon name="check" size={16} color={colors.primary} /> : null}
          </View>
        </View>
      ) : null}
    </ResultStep>
  )
}

import { mcpClientCommands, mcpUrl } from '@orbit/api/mcp'
import * as Clipboard from 'expo-clipboard'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { Note, RowIcon, RowText, SettingsCard, SettingsRow, SettingsShell, type SettingsNavItem, SmallOutlineButton } from './Shell'
import { useDisconnectOAuth, useOAuthConnections } from '../../hooks/account'
import i18next from 'i18next'
import { problemMessage } from '../../i18n/problem'
import { useOrbit } from '../../orbit-context'
import { errorMessage } from '../../session-context'
import { Button, Text } from '../../ui'

/**
 * The web's Agentic page: the MCP server address, the command that adds it to each client, and the connected clients.
 * Each block has the web's Copy button. It sits in both the workspace and the account settings, as on the web.
 */
export function AgenticScreen({ title, nav }: { title: string; nav: readonly SettingsNavItem[] }) {
  const { t } = useTranslation(['settings', 'auth'])
  const { session } = useOrbit()
  const connections = useOAuthConnections()
  const disconnect = useDisconnectOAuth()
  const url = mcpUrl(session.server)
  const list = connections.data ?? []

  return (
    <SettingsShell title={title} nav={nav} onRefresh={() => connections.refetch()}>
      <SettingsCard title={t('agentic.serverTitle')} description={t('agentic.serverDescription')}>
        <Code text={url} />
      </SettingsCard>

      <SettingsCard title={t('agentic.connectTitle')} description={t('agentic.connectDescription')}>
        <View className="gap-4">
          {mcpClientCommands(url).map((entry) => (
            <View key={entry.client} className="gap-1.5">
              <Text className="text-[13px] font-medium">{entry.client}</Text>
              <Code text={entry.command} />
              <Text className="text-xs text-muted-foreground">{t(`agentic.signIn.${entry.client}`)}</Text>
            </View>
          ))}
          <Text className="text-xs text-muted-foreground">{t('agentic.remote')}</Text>
          <Text className="text-xs text-muted-foreground">{t('agentic.apiTokenWeb')}</Text>
        </View>
      </SettingsCard>

      <SettingsCard title={t('auth:connections.title')} description={t('auth:connections.description')} flush>
        {connections.isPending ? <View className="p-4"><Note loading>{t('auth:connections.loading')}</Note></View> : null}
        {connections.isError ? <View className="p-4"><Note error>{t('agentic.connectionsLoadFailed')}</Note></View> : null}
        {connections.data && list.length === 0 ? <View className="p-4"><Note>{t('auth:connections.empty')}</Note></View> : null}
        {list.map((connection, index) => (
          <SettingsRow key={connection.id} first={index === 0}>
            <RowIcon icon="robot" />
            <RowText title={connection.client_name} subtitle={`${connection.workspace_name} · ${connection.scope} · ${connection.project_names.join(', ')} · ${t('auth:connections.connectedAt', { date: connectedAt(connection.created_at) })}`} />
            <Button label={t('auth:connections.disconnect')} variant="ghost" size="sm" disabled={disconnect.isPending} onPress={() => disconnect.mutate(connection.id)} />
          </SettingsRow>
        ))}
        {disconnect.isError ? <View className="p-4"><Note error>{`${t('agentic.disconnectFailed')} ${problemMessage(disconnect.error, errorMessage(disconnect.error))}`}</Note></View> : null}
      </SettingsCard>
    </SettingsShell>
  )
}

const connectedAt = (millis: number) => new Date(millis).toLocaleString(i18next.language, { dateStyle: 'medium', timeStyle: 'short' })

/** The web's `CodeBlock`: the text on the faint muted fill, room on the right for the Copy button in the corner. */
function Code({ text }: { text: string }) {
  const { t } = useTranslation('shell')
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  useEffect(() => {
    if (state === 'idle') return
    const timer = setTimeout(() => setState('idle'), 1600)
    return () => clearTimeout(timer)
  }, [state])
  const copy = () => Clipboard.setStringAsync(text).then((done) => setState(done ? 'copied' : 'failed'), () => setState('failed'))
  return (
    <View className="rounded-md bg-muted/50 py-2.5 pr-20 pl-3">
      <Text selectable className="font-mono text-xs leading-5 text-foreground">{text}</Text>
      <View className="absolute top-1.5 right-1.5">
        <SmallOutlineButton label={state === 'copied' ? t('codeBlock.copied') : state === 'failed' ? t('codeBlock.failed') : t('codeBlock.copy')} accessibilityLabel={t('codeBlock.copyCode')} icon="copy" muted state={state} onPress={() => void copy()} />
      </View>
    </View>
  )
}

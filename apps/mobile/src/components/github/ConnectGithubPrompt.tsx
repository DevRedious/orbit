import type { GithubConnection } from '@orbit/api/generated/types.gen'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { CONNECT_MESSAGES } from '../../data/github-api'
import { useConnectGithub } from '../../hooks/github'
import { useOrbit } from '../../orbit-context'
import { Button, Text } from '../../ui'

/** The web's `ConnectGithubPrompt`: shown in place of PR content when the member cannot use GitHub yet. */
export function ConnectGithubPrompt({ status }: { status: GithubConnection['status'] }) {
  const router = useRouter()
  const { t } = useTranslation('pulls')
  const connect = useConnectGithub()
  const canManage = useOrbit().workspace.permissions.includes('integrations.manage')
  if (status === 'connected') return null

  const askAdmin = (problem: string) => (
    <View className="items-center gap-3 py-10">
      <Text className="max-w-sm text-center text-[14px] leading-[20px] text-muted-foreground">{problem}{canManage ? '' : ` ${t('connect.askAdmin')}`}</Text>
      {canManage ? <Button label={t('connect.openSettings')} variant="outline" onPress={() => router.push('/settings/github')} /> : null}
    </View>
  )
  if (status === 'needs_recreate') return askAdmin(t('connect.needsRecreate'))
  if (status === 'unavailable') return askAdmin(t('connect.unavailable'))
  const broken = status === 'broken'
  const outcome = connect.data
  return (
    <View className="items-center gap-3 py-10">
      <Text className="max-w-sm text-center text-[14px] leading-[20px] text-muted-foreground">
        {broken ? t('connect.broken') : t('connect.connectToSee')}
      </Text>
      <Button label={broken ? t('connect.reconnect') : t('connect.connect')} loading={connect.isPending} onPress={() => connect.mutate()} />
      {connect.isError ? <Text className="text-[12px] leading-[16px] text-destructive">{t('connect.startFailed')}</Text> : null}
      {outcome && outcome !== 'connected' ? <Text className="text-center text-[12px] leading-[16px] text-destructive">{CONNECT_MESSAGES[outcome]}</Text> : null}
    </View>
  )
}

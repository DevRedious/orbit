import { useMutation } from '@tanstack/react-query'
import type { GithubWorkspaceSettings } from '@orbit/api/generated/types.gen'
import * as WebBrowser from 'expo-web-browser'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Platform, View } from 'react-native'

import { SettingsCard, SettingsShell, WORKSPACE_NAV } from '../../../components/settings/Shell'
import { githubAppClient, githubManifest } from '../../../data/workspace-settings-api'
import { useGithubSettings } from '../../../hooks/workspace-settings'
import { problemMessage } from '../../../i18n/problem'
import { useOrbit } from '../../../orbit-context'
import { errorMessage } from '../../../session-context'
import { Button, Input, Text } from '../../../ui'

/** The workspace's GitHub App: register it, then install it on repositories (both on GitHub, in the browser). */
export default function GithubScreen() {
  const { t } = useTranslation('settings')
  const query = useGithubSettings()
  return (
    <SettingsShell title="Settings" nav={WORKSPACE_NAV} onRefresh={() => query.refetch()}>
      {query.isError ? (
        <SettingsCard title="GitHub">
          <Body>{t('github.unavailable')}</Body>
        </SettingsCard>
      ) : query.data === undefined ? (
        <SettingsCard title="GitHub">
          <Body>{t('github.loading')}</Body>
        </SettingsCard>
      ) : (
        <Github settings={query.data} refetch={query.refetch} />
      )}
    </SettingsShell>
  )
}

function Github({ settings, refetch }: { settings: GithubWorkspaceSettings; refetch: () => Promise<unknown> }) {
  const { t } = useTranslation('settings')
  const { client, session, workspaceId } = useOrbit()
  const [organization, setOrganization] = useState('')
  // GitHub's manifest flow takes a form POST. The app cannot post one into the system browser, so it opens the web
  // app's GitHub page there; the Expo web build posts the form itself, as the web does.
  const register = useMutation({
    mutationFn: async () => {
      if (Platform.OS !== 'web') {
        await WebBrowser.openBrowserAsync(`${session.server}/settings/github`)
        await refetch()
        return
      }
      const data = await githubManifest(client, workspaceId, organization.trim())
      const form = document.createElement('form')
      form.method = 'POST'
      form.action = data.action
      const input = document.createElement('input')
      input.type = 'hidden'
      input.name = 'manifest'
      input.value = JSON.stringify(data.manifest)
      form.append(input)
      document.body.append(form)
      form.submit()
    },
  })
  const install = async (url: string) => {
    await WebBrowser.openBrowserAsync(url)
    await refetch()
  }

  return (
    <SettingsCard title="GitHub" description={`${t('github.description')} ${settings.app_slug ? t('github.afterInstall') : t('github.registerIntro')}`}>
      {!settings.app_slug ? (
        <View className="items-start gap-2">
          {settings.can_manage ? (
            <>
              {Platform.OS === 'web' ? (
                // the web's `Label` (leading-none) above the field, 6px apart
                <View className="self-stretch gap-1.5">
                  <Text className="font-noto-medium text-[14px] leading-[14px]">{t('github.organization')}</Text>
                  <Input accessibilityLabel={t('github.organization')} value={organization} onChangeText={setOrganization} placeholder={t('github.organizationPlaceholder')} autoCapitalize="none" autoCorrect={false} />
                </View>
              ) : null}
              {!settings.key_configured ? <Text className="text-[12px] leading-[16px] text-destructive">{t('github.notReady')}</Text> : null}
              <Button label={t('github.register')} disabled={!settings.key_configured || register.isPending} onPress={() => register.mutate()} />
              {register.isError ? <Text className="text-[12px] leading-[16px] text-destructive">{problemMessage(register.error, errorMessage(register.error)) || t('github.registerFailed')}</Text> : null}
            </>
          ) : (
            <Body muted>{t('github.askAdmin')}</Body>
          )}
        </View>
      ) : (
        <View className="items-start gap-3">
          {settings.needs_recreate ? (
            <View className="self-stretch items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2.5">
              <Body>{t('github.needsRecreate')}</Body>
              {settings.can_manage ? (
                <>
                  <UpgradeGithubApp keyConfigured={settings.key_configured} refetch={refetch} />
                  <Text className="text-[12px] leading-[16px] text-muted-foreground">{t('github.recreateHint')}</Text>
                  <Button label={t('github.recreate')} variant="outline" disabled={!settings.key_configured || register.isPending} onPress={() => register.mutate()} />
                </>
              ) : (
                <Body muted>{t('github.askAdminUpgrade')}</Body>
              )}
            </View>
          ) : null}
          <Body>{t('github.app', { slug: settings.app_slug })}</Body>
          {settings.can_manage && settings.install_url ? <Button label={t('github.install')} variant="outline" onPress={() => void install(settings.install_url!)} /> : null}
          <View className="self-stretch">
            <Text className="mb-2 font-noto-medium text-[14px] leading-[20px]">{t('github.installedRepositories')}</Text>
            {settings.repositories.length > 0 ? (
              <View accessibilityLabel={t('github.installedRepositories')} className="gap-2">
                {settings.repositories.map((item) => (
                  <View key={`${item.installation_id}:${item.repository}`} className="rounded-md border border-border px-3 py-2">
                    <Body>{item.repository}</Body>
                  </View>
                ))}
              </View>
            ) : (
              <Body muted>{t('github.noRepositories')}</Body>
            )}
          </View>
        </View>
      )}
    </SettingsCard>
  )
}

// GitHub's own names for the App's permissions and events, as its settings page shows them: kept in English, as on the web
const PERMISSIONS = 'Contents: read and write, Pull requests: read and write, Issues: read, Checks: read, Commit statuses: read, Metadata: read'
const EVENTS = 'Issues, Pull request, Pull request review, Pull request review comment, Pull request review thread, Check suite, Check run, Status'

/** Adds the OAuth client to an app from before PR review, so its installations and project connections stay. */
function UpgradeGithubApp({ keyConfigured, refetch }: { keyConfigured: boolean; refetch: () => Promise<unknown> }) {
  const { t } = useTranslation('settings')
  const { client, session, workspaceId } = useOrbit()
  const [clientId, setClientId] = useState('')
  const [clientSecret, setClientSecret] = useState('')
  const save = useMutation({
    mutationFn: () => githubAppClient(client, workspaceId, { client_id: clientId.trim(), client_secret: clientSecret.trim() }),
    onSuccess: () => refetch(),
  })
  const steps = [
    t('github.upgrade.openSettings'),
    t('github.upgrade.callbackPlain', { url: `${session.server.replace(/\/+$/, '')}/api/v1/integrations/github/user/callback` }),
    t('github.upgrade.permissions', { permissions: PERMISSIONS }),
    t('github.upgrade.events', { events: EVENTS }),
    t('github.upgrade.secret'),
    t('github.upgrade.accept'),
  ]
  return (
    <View className="self-stretch gap-2">
      <View className="gap-1">
        {steps.map((step, index) => (
          <Body key={step}>{`${index + 1}. ${step}`}</Body>
        ))}
      </View>
      <Input label={t('github.upgrade.clientId')} value={clientId} onChangeText={setClientId} autoCapitalize="none" autoCorrect={false} />
      <Input label={t('github.upgrade.clientSecret')} value={clientSecret} onChangeText={setClientSecret} secureTextEntry autoCapitalize="none" autoCorrect={false} />
      <View className="items-start">
        <Button label={t('github.upgrade.submit')} disabled={!keyConfigured || save.isPending || !clientId.trim() || !clientSecret.trim()} onPress={() => save.mutate()} />
      </View>
      {save.isError ? <Text className="text-[12px] leading-[16px] text-destructive">{problemMessage(save.error, errorMessage(save.error)) || t('github.upgrade.failed')}</Text> : null}
    </View>
  )
}

/** The web card body's `text-sm`. */
function Body({ children, muted = false }: { children: ReactNode; muted?: boolean }) {
  return <Text className={`text-[14px] leading-[20px] ${muted ? 'text-muted-foreground' : 'text-foreground'}`}>{children}</Text>
}

import * as Clipboard from 'expo-clipboard'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { ConfirmDialog, type ConfirmRequest } from '../../../../components/settings/Dialog'
import { AdminShell, Note, OptionHint, OptionText, SetByEnvironment, SettingsCard, Toggle } from '../../../../components/settings/Shell'
import { adminProblem, type InstanceSettingsView, type SignInProviderView } from '../../../../data/admin-api'
import { PROVIDER_LABEL, type Provider } from '../../../../data/sign-in-provider'
import { useInstanceSettings, useRemoveSignInProvider, useSaveSignInProvider, useSetOidcProvision } from '../../../../hooks/admin'
import { useOrbit } from '../../../../orbit-context'
import { Button, Input, Text } from '../../../../ui'

const PROVIDERS: { provider: Provider; variable: string }[] = [
  { provider: 'google', variable: 'ORBIT_GOOGLE_*' },
  { provider: 'github', variable: 'ORBIT_GITHUB_*' },
  { provider: 'oidc', variable: 'ORBIT_OIDC_*' },
]

/** The server reports the callback URL of saved providers only; before that it is the server's own. */
function useCallbackUrl(provider: Provider, saved: SignInProviderView | null) {
  const { session } = useOrbit()
  return saved?.callback_url ?? `${session.server.replace(/\/+$/, '')}/api/v1/auth/providers/${provider}/callback`
}

/** The web's Admin → Sign-in providers: the client that Google and GitHub issued to this Orbit, and the OpenID Connect values. */
export default function AdminSignInProvidersScreen() {
  const { t } = useTranslation('admin')
  const settings = useInstanceSettings()
  return (
    <AdminShell onRefresh={() => settings.refetch()}>
      {settings.isPending ? <SettingsCard title={t('signInProviders.title')}><Note loading>{t('loadingSettings')}</Note></SettingsCard> : null}
      {settings.isError ? (
        <SettingsCard title={t('signInProviders.title')}>
          <View className="flex-row items-center gap-2">
            <Note error>{t('settingsFailed')}</Note>
            <Button label={t('retry')} variant="ghost" onPress={() => void settings.refetch()} />
          </View>
        </SettingsCard>
      ) : null}
      {settings.data ? (
        <>
          {PROVIDERS.map(({ provider, variable }) => {
            const title = provider === 'oidc' ? t('signInProviders.oidc.title') : provider === 'google' ? 'Google' : 'GitHub'
            const description = provider === 'oidc' ? t('signInProviders.oidc.description') : t(`signInProviders.${provider}`)
            const saved = settings.data.sign_in_providers.find((item) => item.provider === provider) ?? null
            const lockedBy = settings.data.environment.sign_in_providers.includes(provider) ? variable : null
            return (
              <ProviderCard key={provider} provider={provider} title={title} description={description} saved={saved} lockedBy={lockedBy}>
                {provider === 'oidc' && saved ? <ProvisionSwitch on={settings.data.oidc_provision} locked={settings.data.environment.oidc_provision} /> : null}
              </ProviderCard>
            )
          })}
        </>
      ) : null}
    </AdminShell>
  )
}

/** `lockedBy`: the environment variables that set this provider. OpenID Connect also has an issuer and a button name. */
function ProviderCard({ provider, title, description, saved, lockedBy, children }: { provider: Provider; title: string; description: string; saved: SignInProviderView | null; lockedBy: string | null; children?: ReactNode }) {
  const { t } = useTranslation('admin')
  const locked = lockedBy != null
  const save = useSaveSignInProvider()
  const remove = useRemoveSignInProvider()
  const [clientId, setClientId] = useState(saved?.client_id ?? '')
  const [secret, setSecret] = useState('')
  const [issuer, setIssuer] = useState(saved?.issuer ?? '')
  const [displayName, setDisplayName] = useState(saved?.display_name ?? '')
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const oidc = provider === 'oidc'
  const name = oidc ? title : PROVIDER_LABEL[provider]
  const ready = clientId.trim() !== '' && (saved?.secret_set || secret !== '') && (!oidc || issuer.trim() !== '')
  // after a save or a removal the form shows what the server stored
  const stored = {
    onSuccess: (settings: InstanceSettingsView) => {
      const stored = settings.sign_in_providers.find((item) => item.provider === provider)
      setClientId(stored?.client_id ?? '')
      setIssuer(stored?.issuer ?? '')
      setDisplayName(stored?.display_name ?? '')
      setSecret('')
    },
  }

  return (
    <SettingsCard title={title} description={description}>
      <View className="gap-4">
        <CallbackUrlField url={useCallbackUrl(provider, saved)} />
        {oidc ? (
          <Input
            label={t('signInProviders.oidc.issuer')}
            required
            help={t('signInProviders.oidc.issuerHint')}
            keyboardType="url"
            editable={!locked}
            value={issuer}
            onChangeText={setIssuer}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            spellCheck={false}
          />
        ) : null}
        <Input label={t('signInProviders.clientId')} required editable={!locked} value={clientId} onChangeText={setClientId} autoCapitalize="none" autoCorrect={false} autoComplete="off" spellCheck={false} />
        <Input
          label={t('signInProviders.clientSecret')}
          required={!saved?.secret_set}
          help={t('signInProviders.storedEncrypted')}
          secureTextEntry
          autoComplete="new-password"
          placeholder={saved?.secret_set ? t('savedSecret') : undefined}
          editable={!locked}
          value={secret}
          onChangeText={setSecret}
        />
        {oidc ? <Input label={t('signInProviders.oidc.displayName')} help={t('signInProviders.oidc.displayNameHint')} placeholder="SSO" maxLength={50} editable={!locked} value={displayName} onChangeText={setDisplayName} /> : null}
        {children}
        {lockedBy ? <SetByEnvironment variable={lockedBy} /> : null}
        {save.isError ? <Note error>{adminProblem(save.error)}</Note> : null}
        {remove.isError ? <Note error>{adminProblem(remove.error)}</Note> : null}
        {save.isSuccess ? <Note>{t('signInProviders.mobile.saved', { name })}</Note> : null}
        {remove.isSuccess ? <Note>{t('signInProviders.mobile.removed', { name })}</Note> : null}
        <View className="flex-row items-center justify-end gap-2">
          {saved ? (
            <Button
              label={t('remove')}
              variant="destructive"
              disabled={locked || remove.isPending}
              onPress={() =>
                setConfirm({
                  title: t('signInProviders.removeTitle', { name }),
                  description: t('signInProviders.removeDescription', { name }),
                  confirmLabel: t('remove'),
                  danger: true,
                  onConfirm: () => {
                    save.reset()
                    remove.mutate(provider, stored)
                  },
                })
              }
            />
          ) : null}
          <Button label={save.isPending ? t('saving') : t('signInProviders.save', { name })} disabled={locked || save.isPending || !ready} onPress={() => {
              remove.reset()
              const body = { client_id: clientId.trim(), client_secret: secret || null }
              save.mutate({ provider, body: oidc ? { ...body, issuer: issuer.trim(), display_name: displayName.trim() || null } : body }, stored)
            }}
          />
        </View>
      </View>
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </SettingsCard>
  )
}

/** Whether a first OpenID Connect sign-in creates an account, also when open registration is off. */
function ProvisionSwitch({ on, locked }: { on: boolean; locked: boolean }) {
  const { t } = useTranslation('admin')
  const setProvision = useSetOidcProvision()
  return (
    <View className="flex-row items-center gap-3">
      <OptionText title={t('signInProviders.oidc.provision')} help={t('signInProviders.oidc.provisionHint')}>
        {locked ? <SetByEnvironment variable="ORBIT_OIDC_PROVISION" /> : null}
        {setProvision.isError ? <OptionHint error>{adminProblem(setProvision.error)}</OptionHint> : null}
      </OptionText>
      <Toggle label={t('signInProviders.oidc.provision')} value={on} disabled={locked || setProvision.isPending} onChange={(checked) => setProvision.mutate(checked)} />
    </View>
  )
}

function CallbackUrlField({ url }: { url: string }) {
  const { t } = useTranslation('admin')
  const [copied, setCopied] = useState<'copied' | 'failed'>()
  return (
    <Input
      label={t('signInProviders.callbackUrl')}
      editable={false}
      selectTextOnFocus
      value={url}
      error={copied === 'failed' ? t('copyFailed') : undefined}
      accessory={
        <Button
          label={copied === 'copied' ? t('copied') : t('copy')}
          icon="copy"
          variant="outline"
          onPress={() => void Clipboard.setStringAsync(url).then((done) => setCopied(done ? 'copied' : 'failed'), () => setCopied('failed'))}
        />
      }
    />
  )
}

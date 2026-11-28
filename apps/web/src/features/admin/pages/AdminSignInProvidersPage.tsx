import { type ReactNode, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Copy } from 'reicon-react'
import type { Provider, SignInProviderView } from '@orbit/api/generated/types.gen'
import { confirmAction } from '@/components/common/confirmAction'
import { SettingsCard } from '@/components/common/SettingsCard'
import { Button } from '@/components/ui/button'
import { InfoTip } from '@/components/common/InfoTip'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { Switch } from '@/components/ui/switch'
import { useInstanceSettings, useRemoveSignInProvider, useSaveSignInProvider, useSetOidcProvision } from '@/features/admin/api'
import { SetByEnvironment } from '@/features/admin/components/SetByEnvironment'
import { PROVIDER_NAMES } from '@/features/auth/providerSignIn'
import { FieldGrid, RequiredMark } from '@/features/settings/components/SettingsParts'
import { LoadingText } from '@/components/ui/spinner'
import { writeClipboard } from '@/lib/clipboard'
import { i18n } from '@/i18n'
import { problemMessage } from '@/i18n/problem'

// The setup steps of each provider are `admin:signInProviders.<provider>` keys (`oidc.description` for OpenID Connect).
const PROVIDERS: { provider: Provider; variable: string }[] = [
  { provider: 'google', variable: 'ORBIT_GOOGLE_*' },
  { provider: 'github', variable: 'ORBIT_GITHUB_*' },
  { provider: 'oidc', variable: 'ORBIT_OIDC_*' },
]

/** The server reports the callback URL of saved providers only; before that it is this origin's. */
function callbackUrlOf(provider: Provider, saved: SignInProviderView | null) {
  return saved?.callback_url ?? `${window.location.origin}/api/v1/auth/providers/${provider}/callback`
}

/** "Continue with Google / GitHub / SSO" on the sign-in page: the client each provider issued to this Orbit. */
export function AdminSignInProvidersPage() {
  const { t } = useTranslation('admin')
  const settings = useInstanceSettings()
  if (settings.isPending) return <SettingsCard title={t('signInProviders.title')}><p><LoadingText>{t('loadingSettings')}</LoadingText></p></SettingsCard>
  if (settings.isError) return <SettingsCard title={t('signInProviders.title')}><p role="alert">{t('settingsFailed')} <Button variant="ghost" onClick={() => void settings.refetch()}>{t('retry')}</Button></p></SettingsCard>
  return (
    <>
      {PROVIDERS.map(({ provider, variable }) => {
        const saved = settings.data.sign_in_providers.find((item) => item.provider === provider) ?? null
        const lockedBy = settings.data.environment.sign_in_providers.includes(provider) ? variable : null
        const title = provider === 'oidc' ? t('signInProviders.oidc.title') : PROVIDER_NAMES[provider]
        const description = provider === 'oidc' ? t('signInProviders.oidc.description') : t(`signInProviders.${provider}`)
        // Remount on save so the form shows what the server stored.
        return (
          <ProviderCard key={`${provider}:${JSON.stringify(saved)}`} provider={provider} title={title} description={description} saved={saved} lockedBy={lockedBy}>
            {provider === 'oidc' && saved ? <ProvisionSwitch on={settings.data.oidc_provision} locked={settings.data.environment.oidc_provision} /> : null}
          </ProviderCard>
        )
      })}
    </>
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
  const id = useId()
  const oidc = provider === 'oidc'
  const name = oidc ? title : PROVIDER_NAMES[provider]

  async function removeProvider() {
    const confirmed = await confirmAction({
      title: t('signInProviders.removeTitle', { name }),
      description: t('signInProviders.removeDescription', { name }),
      confirmLabel: t('remove'),
      danger: true,
    })
    if (!confirmed) return
    remove.mutate(provider, {
      onSuccess: () => toast(i18n.t('admin:signInProviders.removed', { name })),
      onError: (error) => toast.error(problemMessage(error, i18n.t('admin:signInProviders.removeFailed', { name }))),
    })
  }

  return (
    <form onSubmit={(event) => {
      event.preventDefault()
      const body = { client_id: clientId.trim(), client_secret: secret || null }
      save.mutate({ provider, body: oidc ? { ...body, issuer: issuer.trim(), display_name: displayName.trim() || null } : body }, {
        onSuccess: () => toast(i18n.t('admin:signInProviders.saved', { name })),
        onError: (error) => toast.error(problemMessage(error, i18n.t('admin:signInProviders.saveFailed', { name }))),
      })
    }}>
      <SettingsCard title={title} description={description}>
        <FieldGrid>
          <CallbackUrlField id={`${id}-callback`} url={callbackUrlOf(provider, saved)} />
          {oidc ? (
            <Field className="min-[900px]:col-span-2">
              <FieldLabel htmlFor={`${id}-issuer`}>{t('signInProviders.oidc.issuer')} <RequiredMark /> <InfoTip text={t('signInProviders.oidc.issuerHint')} /></FieldLabel>
              <Input id={`${id}-issuer`} type="url" required autoComplete="off" spellCheck={false} className="font-mono" disabled={locked} value={issuer} onChange={(event) => setIssuer(event.target.value)} />
            </Field>
          ) : null}
          <Field>
            <FieldLabel htmlFor={`${id}-client-id`}>{t('signInProviders.clientId')} <RequiredMark /></FieldLabel>
            <Input id={`${id}-client-id`} required autoComplete="off" spellCheck={false} disabled={locked} value={clientId} onChange={(event) => setClientId(event.target.value)} />
          </Field>
          <Field>
            <FieldLabel htmlFor={`${id}-secret`}>{t('signInProviders.clientSecret')} {saved?.secret_set ? null : <RequiredMark />} <InfoTip text={t('signInProviders.storedEncrypted')} /></FieldLabel>
            <PasswordInput id={`${id}-secret`} autoComplete="new-password" required={!saved?.secret_set} placeholder={saved?.secret_set ? t('savedSecret') : ''} disabled={locked} value={secret} onChange={(event) => setSecret(event.target.value)} />
          </Field>
          {oidc ? (
            <Field>
              <FieldLabel htmlFor={`${id}-name`}>{t('signInProviders.oidc.displayName')} <InfoTip text={t('signInProviders.oidc.displayNameHint')} /></FieldLabel>
              <Input id={`${id}-name`} maxLength={50} placeholder="SSO" disabled={locked} value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
            </Field>
          ) : null}
          {children}
        </FieldGrid>
        <div className="mt-4 flex items-center justify-end gap-2">
          {lockedBy ? <SetByEnvironment variable={lockedBy} className="mr-auto" /> : null}
          {saved ? <Button type="button" variant="ghost" className="text-destructive" disabled={locked || remove.isPending} onClick={() => void removeProvider()}>{t('remove')}</Button> : null}
          <Button type="submit" disabled={locked || save.isPending}>{save.isPending ? t('saving') : t('signInProviders.save', { name })}</Button>
        </div>
      </SettingsCard>
    </form>
  )
}

/** Whether a first OpenID Connect sign-in creates an account, also when open registration is off. */
function ProvisionSwitch({ on, locked }: { on: boolean; locked: boolean }) {
  const { t } = useTranslation('admin')
  const setProvision = useSetOidcProvision()
  const id = useId()
  return (
    <Field className="min-[900px]:col-span-2">
      <div className="flex items-center justify-between gap-3">
        <FieldLabel htmlFor={id}>{t('signInProviders.oidc.provision')} <InfoTip text={t('signInProviders.oidc.provisionHint')} /></FieldLabel>
        <Switch
          id={id}
          checked={on}
          disabled={locked || setProvision.isPending}
          onCheckedChange={(checked: boolean) => setProvision.mutate(checked, {
            onSuccess: () => toast(checked ? i18n.t('admin:signInProviders.oidc.provisionOn') : i18n.t('admin:signInProviders.oidc.provisionOff')),
            onError: (error) => toast.error(problemMessage(error, i18n.t('admin:signInProviders.oidc.provisionFailed'))),
          })}
        />
      </div>
      {locked ? <SetByEnvironment variable="ORBIT_OIDC_PROVISION" /> : null}
    </Field>
  )
}

function CallbackUrlField({ id, url }: { id: string; url: string }) {
  const { t } = useTranslation('admin')
  return (
    <Field className="min-[900px]:col-span-2">
      <FieldLabel htmlFor={id}>{t('signInProviders.callbackUrl')}</FieldLabel>
      <div className="flex items-center gap-2">
        <Input id={id} readOnly value={url} className="font-mono" onFocus={(event) => event.target.select()} />
        <Button type="button" variant="outline" size="icon" aria-label={t('signInProviders.copyCallback')} onClick={() => {
          void writeClipboard(url).then(() => toast(i18n.t('admin:copied')), () => toast.error(i18n.t('admin:copyFailed')))
        }}>
          <Copy />
        </Button>
      </div>
    </Field>
  )
}

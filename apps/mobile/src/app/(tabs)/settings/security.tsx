import { useQueryClient } from '@tanstack/react-query'
import * as Clipboard from 'expo-clipboard'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Image, Linking, Platform, Share, View } from 'react-native'

import { ConfirmDialog, type ConfirmRequest, Dialog, PromptDialog, type PromptRequest } from '../../../components/settings/Dialog'
import { ACCOUNT_NAV, Badge, Note, RowIcon, RowText, SettingsCard, SettingsRow, SettingsShell } from '../../../components/settings/Shell'
import { accountKeys, type PasskeyRecord, passkeyAgo, type TotpSetup, twoFactorSummary } from '../../../data/account-api'
import { type Provider, type ProviderOutcome, offeredProviders, providerErrorMessage, providerLabel, providerRows, startProviderSignIn, withReauthentication } from '../../../data/sign-in-provider'
import { useAuthOptions, useConfirmIdentity, useConnectedAccounts, useDeletePasskey, useDisconnectAccount, usePasskeys, useTwoFactor, useTwoFactorWrites } from '../../../hooks/account'
import { problemMessage } from '../../../i18n/problem'
import { useOrbit } from '../../../orbit-context'
import { errorMessage } from '../../../session-context'
import { providerDevice } from '../../../sign-in-provider'
import { Button, Input, Text } from '../../../ui'

/**
 * The web's Security page: the authenticator app (set up, new recovery codes, turn off) and the connected Google and
 * GitHub accounts. An account with a password confirms each authenticator step with it; one without confirms with a
 * fresh provider sign-in when the server asks. Passkeys are listed and removed here; adding one needs the browser's
 * WebAuthn prompt, which Expo Go does not offer, so Add passkey stays on the web.
 */
export default function SecurityScreen() {
  const { t } = useTranslation(['settings', 'profile', 'common'])
  const { client, user } = useOrbit()
  const queryClient = useQueryClient()
  const status = useTwoFactor()
  const writes = useTwoFactorWrites()
  const accounts = useConnectedAccounts()
  const options = useAuthOptions()
  const disconnect = useDisconnectAccount()
  const [prompt, setPrompt] = useState<PromptRequest | null>(null)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const [setup, setSetup] = useState<TotpSetup | null>(null)
  const [codes, setCodes] = useState<{ title: string; codes: string[] } | null>(null)
  const [twoFactorError, setTwoFactorError] = useState<string | null>(null)
  const [accountsError, setAccountsError] = useState<string | null>(null)
  const [pending, setPending] = useState<Provider | 'two_factor' | null>(null)
  const passkeys = usePasskeys()
  const removePasskey = useDeletePasskey()
  const enabled = status.data?.totp_enabled === true
  const rows = providerRows(offeredProviders(options.data?.providers ?? [], Platform.OS), accounts.data ?? [])

  const confirmIdentity = useConfirmIdentity()

  const confirmed = (title: string, description: string, confirmLabel: string, then: (password?: string) => Promise<unknown>) => {
    if (user.has_password) return setPrompt({ title, description, label: t('profile:password.current'), confirmLabel, secure: true, onSubmit: then })
    setConfirm({
      title,
      description,
      confirmLabel,
      onConfirm: () => {
        setTwoFactorError(null)
        setPending('two_factor')
        withReauthentication(() => then(), confirmIdentity)
          .catch((error: unknown) => setTwoFactorError(providerErrorMessage(error)))
          .finally(() => setPending(null))
      },
    })
  }

  const connected = (outcome: ProviderOutcome | null) => {
    if (outcome?.kind === 'connected') void queryClient.invalidateQueries({ queryKey: accountKeys.connectedAccounts })
  }

  /** A connected account is a new way into the account: one with a password confirms it first. */
  const connect = (provider: Provider) => {
    setAccountsError(null)
    const label = providerLabel(provider, options.data?.oidc_name)
    if (user.has_password) {
      return setPrompt({
        title: t('security.connect.title', { name: label }),
        description: t('security.connect.description', { name: label }),
        label: t('profile:password.current'),
        confirmLabel: t('continue'),
        secure: true,
        onSubmit: (password) =>
          startProviderSignIn(client, provider, 'connect', providerDevice, password).then(connected, (error: unknown) => {
            throw new Error(providerErrorMessage(error))
          }),
      })
    }
    setPending(provider)
    withReauthentication(() => startProviderSignIn(client, provider, 'connect', providerDevice), confirmIdentity)
      .then(connected)
      .catch((error: unknown) => setAccountsError(providerErrorMessage(error)))
      .finally(() => setPending(null))
  }

  const askDisconnect = (provider: Provider) =>
    setConfirm({
      title: t('security.accounts.disconnectTitle', { name: providerLabel(provider, options.data?.oidc_name) }),
      description: t('security.accounts.disconnectDescriptionMobile', { name: providerLabel(provider, options.data?.oidc_name) }),
      confirmLabel: t('security.accounts.disconnect'),
      danger: true,
      onConfirm: () => {
        setAccountsError(null)
        disconnect.mutate(provider, { onError: (error) => setAccountsError(providerErrorMessage(error)) })
      },
    })

  const passkeysOn = options.data?.passkeys_enabled === true
  const askRemovePasskey = (passkey: PasskeyRecord) =>
    setConfirm({
      title: t('security.passkeys.removeTitle', { name: passkey.name }),
      description: t('security.passkeys.removeDescription'),
      confirmLabel: t('security.passkeys.removeConfirm'),
      danger: true,
      onConfirm: () => removePasskey.mutate(passkey.id),
    })

  const passkeyRows: { key: string; content: ReactNode }[] = [
    ...(options.data && !passkeysOn ? [{ key: 'domain', content: <View className="flex-1"><Note>{t('security.passkeys.needsDomain')}</Note></View> }] : []),
    ...(passkeys.isPending ? [{ key: 'loading', content: <View className="flex-1"><Note loading>{t('security.passkeys.loading')}</Note></View> }] : []),
    ...(passkeys.isError ? [{ key: 'error', content: <><Note error>{t('security.passkeys.loadFailed')}</Note><Button label={t('common:retry')} variant="ghost" onPress={() => void passkeys.refetch()} /></> }] : []),
    ...(passkeys.isSuccess && passkeys.data.length === 0 && passkeysOn ? [{ key: 'empty', content: <View className="flex-1"><Note>{t('security.passkeys.empty')}</Note></View> }] : []),
    ...(passkeys.data ?? []).map((passkey) => ({
      key: passkey.id,
      content: (
        <>
          <RowIcon icon="fingerScan" />
          <RowText title={passkey.name} subtitle={`${t('security.passkeys.added', { when: passkeyAgo(passkey.created_at) })} · ${passkey.last_used_at ? t('security.passkeys.lastUsed', { when: passkeyAgo(passkey.last_used_at) }) : t('security.passkeys.neverUsed')}`} />
          <Button label={t('remove')} variant="ghost" disabled={removePasskey.isPending} onPress={() => askRemovePasskey(passkey)} />
        </>
      ),
    })),
    ...(removePasskey.isError ? [{ key: 'remove-error', content: <View className="flex-1"><Note error>{`${t('security.passkeys.removeFailed')} ${problemMessage(removePasskey.error, errorMessage(removePasskey.error))}`}</Note></View> }] : []),
    ...(passkeysOn ? [{ key: 'hint', content: <View className="flex-1"><Note>{t('security.passkeys.addOnWeb')}</Note></View> }] : []),
  ]

  return (
    <SettingsShell
      title="Account settings"
      nav={ACCOUNT_NAV}
      onRefresh={() => Promise.all([status.refetch(), accounts.refetch(), passkeys.refetch()])}
    >
      <SettingsCard
        title={t('security.authenticator.title')}
        description={t('security.authenticator.description')}
        actions={
          status.data ? (
            enabled ? (
              <>
                <Button
                  label={t('security.authenticator.newCodes')}
                  variant="outline"
                  disabled={pending === 'two_factor'}
                  onPress={() =>
                    confirmed(t('security.regenerate.title'), t('security.regenerate.description'), t('security.regenerate.submit'), async (password) =>
                      setCodes({ title: t('security.regenerate.title'), codes: await writes.regenerate.mutateAsync(password) }),
                    )
                  }
                />
                <Button
                  label={t('security.authenticator.turnOff')}
                  variant="destructive"
                  disabled={pending === 'two_factor'}
                  onPress={() =>
                    confirmed(t('security.disable.title'), t('security.disable.descriptionMobile'), t('security.disable.submit'), (password) =>
                      writes.disable.mutateAsync(password),
                    )
                  }
                />
              </>
            ) : (
              <Button
                label={t('security.authenticator.setUp')}
                variant="outline"
                loading={pending === 'two_factor'}
                onPress={() =>
                  confirmed(t('security.setup.title'), user.has_password ? t('security.setup.confirmPassword') : t('security.setup.mayReauthenticate'), t('continue'), async (password) =>
                    setSetup(await writes.setup.mutateAsync(password)),
                  )
                }
              />
            )
          ) : undefined
        }
        flush
      >
        {status.isPending ? <View className="p-4"><Note loading>{t('loading')}</Note></View> : null}
        {status.isError ? <View className="p-4"><Note error>{t('security.authenticator.loadFailed')}</Note></View> : null}
        {status.data ? (
          <SettingsRow first>
            <RowIcon icon="mobile" />
            <RowText title={t('security.authenticator.twoFactor')} subtitle={twoFactorSummary(status.data)} badges={<Badge label={enabled ? t('security.authenticator.on') : t('security.authenticator.off')} tone={enabled ? 'primary' : 'secondary'} />} />
          </SettingsRow>
        ) : null}
        {twoFactorError ? <View className="px-4 pb-4"><Note error>{twoFactorError}</Note></View> : null}
      </SettingsCard>

      {rows.length > 0 ? (
        <SettingsCard title={t('security.accounts.title')} description={t('security.accounts.descriptionMobile')} flush>
          {rows.map(({ provider, account }, index) => (
            <SettingsRow key={provider} first={index === 0}>
              <RowIcon icon={provider} />
              <RowText title={providerLabel(provider, options.data?.oidc_name)} subtitle={account ? (account.email ?? t('githubAccount.connected')) : t('security.accounts.notConnected')} />
              {account ? (
                <Button label={t('security.accounts.disconnect')} variant="outline" size="sm" disabled={disconnect.isPending} onPress={() => askDisconnect(provider)} />
              ) : (
                <Button label={t('security.accounts.connect')} variant="outline" size="sm" loading={pending === provider} disabled={pending !== null} onPress={() => connect(provider)} />
              )}
            </SettingsRow>
          ))}
          {accounts.isError ? <View className="px-4 pb-4"><Note error>{t('security.accounts.loadFailed')}</Note></View> : null}
          {accountsError ? <View className="px-4 pb-4"><Note error>{accountsError}</Note></View> : null}
        </SettingsCard>
      ) : null}

      <SettingsCard
        title={t('security.passkeys.title')}
        description={t('security.passkeys.description')}
        // the web's Add passkey needs the browser's passkey prompt, which the app does not have: off here, the last row says why
        actions={passkeysOn ? <Button label={t('security.passkeys.add')} variant="outline" disabled /> : undefined}
        flush
      >
        {passkeyRows.map((row, index) => <SettingsRow key={row.key} first={index === 0}>{row.content}</SettingsRow>)}
      </SettingsCard>

      <PromptDialog request={prompt} onClose={() => setPrompt(null)} />
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
      <SetupDialog
        setup={setup}
        onEnabled={(list) => {
          setSetup(null)
          setCodes({ title: t('security.setup.enabledTitle'), codes: list })
        }}
        onClose={() => setSetup(null)}
      />
      <RecoveryCodesDialog codes={codes} onClose={() => setCodes(null)} />
    </SettingsShell>
  )
}

/** Step two of the setup: the QR code (for another device), the key, the authenticator app link, then the code. */
function SetupDialog({ setup, onEnabled, onClose }: { setup: TotpSetup | null; onEnabled: (codes: string[]) => void; onClose: () => void }) {
  const { t } = useTranslation(['settings', 'common'])
  const { enable } = useTwoFactorWrites()
  const [code, setCode] = useState('')
  const submit = () => {
    if (!code.trim()) return
    enable.mutate(code.trim(), {
      onSuccess: (codes) => {
        setCode('')
        onEnabled(codes)
      },
    })
  }
  return (
    <Dialog
      visible={setup !== null}
      title={t('security.setup.addTitle')}
      description={t('security.setup.addDescription')}
      onClose={onClose}
      footer={
        <>
          <Button label={t('common:cancel')} variant="outline" onPress={onClose} />
          <Button label={enable.isPending ? t('security.setup.turningOn') : t('security.setup.turnOn')} disabled={enable.isPending || !code.trim()} onPress={submit} />
        </>
      }
    >
      {setup ? (
        <>
          <Image accessibilityLabel={t('security.setup.qrAlt')} source={{ uri: setup.qr_code }} className="size-42 self-center rounded-md bg-white" />
          <Button label={t('security.setup.openInApp')} icon="key" variant="outline" onPress={() => void Linking.openURL(setup.otpauth_url).catch(() => undefined)} />
          <CopyValue label={t('security.setup.setupKey')} value={setup.secret} />
          <Input label={t('security.setup.code')} value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" returnKeyType="done" onSubmitEditing={submit} error={enable.isError ? problemMessage(enable.error, errorMessage(enable.error)) : undefined} />
        </>
      ) : null}
    </Dialog>
  )
}

function RecoveryCodesDialog({ codes, onClose }: { codes: { title: string; codes: string[] } | null; onClose: () => void }) {
  const { t } = useTranslation('settings')
  const text = codes ? `${t('security.codes.fileTitle')}\n${t('security.codes.fileHint')}\n\n${codes.codes.join('\n')}\n` : ''
  return (
    <Dialog
      visible={codes !== null}
      title={codes?.title ?? ''}
      description={t('security.codes.description')}
      onClose={onClose}
      footer={
        <>
          <Button label={t('security.codes.copy')} icon="copy" variant="outline" onPress={() => void Clipboard.setStringAsync(codes?.codes.join('\n') ?? '')} />
          <Button label={t('security.codes.share')} icon="send" variant="outline" onPress={() => void Share.share({ message: text })} />
          <Button label={t('security.codes.done')} onPress={onClose} />
        </>
      }
    >
      <View accessibilityLabel={t('security.codes.aria')} className="flex-row flex-wrap gap-y-1.5 p-4 rounded-md bg-muted">
        {codes?.codes.map((code) => (
          <Text key={code} selectable className="w-[50%] font-mono text-[13px] text-foreground leading-[21px]">
            {code}
          </Text>
        ))}
      </View>
    </Dialog>
  )
}

/** A read-only value with the web's copy button. */
function CopyValue({ label, value }: { label: string; value: string }) {
  const { t } = useTranslation('settings')
  return (
    <View className="gap-2">
      <Text className="font-noto-medium text-[14px]">{label}</Text>
      <View className="flex-row items-center gap-2">
        <Text selectable className="flex-1 font-mono text-[13px] text-foreground p-2 rounded-md border border-input leading-[21px]">
          {value}
        </Text>
        <Button label={t('security.codes.copy')} icon="copy" variant="outline" size="sm" onPress={() => void Clipboard.setStringAsync(value)} />
      </View>
    </View>
  )
}

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { ConfirmDialog, type ConfirmRequest } from '../../../../components/settings/Dialog'
import { AdminShell, FieldLabel, Note, Select, SetByEnvironment, SettingsCard } from '../../../../components/settings/Shell'
import { adminProblem, SMTP_DEFAULT_PORT, smtpBody, smtpDraft, type SmtpSecurity, type SmtpView } from '../../../../data/admin-api'
import { useAuthOptions } from '../../../../hooks/account'
import { useInstanceSettings, useRemoveSmtp, useSaveSmtp, useSendTestEmail } from '../../../../hooks/admin'
import { useOrbit } from '../../../../orbit-context'
import { Button, Input, Text } from '../../../../ui'

/** The web's Encryption choices, with the port in the label. */
const SECURITY_OPTIONS = ['starttls', 'tls', 'none'] as const satisfies readonly SmtpSecurity[]

/** The web's Admin → System email: the mail server for invitations, sign-up and password reset. */
export default function AdminEmailScreen() {
  const { t } = useTranslation('admin')
  const settings = useInstanceSettings()
  return (
    <AdminShell onRefresh={() => settings.refetch()}>
      {settings.isPending ? <SettingsCard title={t('email.title')}><Note loading>{t('loadingSettings')}</Note></SettingsCard> : null}
      {settings.isError ? (
        <SettingsCard title={t('email.title')}>
          <View className="flex-row items-center gap-2">
            <Note error>{t('settingsFailed')}</Note>
            <Button label={t('retry')} variant="ghost" onPress={() => void settings.refetch()} />
          </View>
        </SettingsCard>
      ) : null}
      {settings.data ? <EmailCard smtp={settings.data.smtp ?? null} locked={settings.data.environment.smtp} /> : null}
    </AdminShell>
  )
}

function EmailCard({ smtp, locked }: { smtp: SmtpView | null; locked: boolean }) {
  const { t } = useTranslation('admin')
  const securityOptions = SECURITY_OPTIONS.map((value) => ({ value, label: t(`email.security.${value}`) }))
  const { user } = useOrbit()
  // Orbit Cloud always needs a mail server: it can be replaced, not removed.
  const cloud = useAuthOptions().data?.billing_enabled ?? false
  const save = useSaveSmtp()
  const remove = useRemoveSmtp()
  const test = useSendTestEmail()
  const [draft, setDraft] = useState(() => smtpDraft(smtp))
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const edit = (change: Partial<typeof draft>) => {
    save.reset()
    setDraft((current) => ({ ...current, ...change }))
  }
  const set = (field: keyof typeof draft) => (value: string) => edit({ [field]: value })
  // after a save or a removal the form shows what the server stored
  const stored = { onSuccess: (settings: { smtp?: SmtpView | null }) => setDraft(smtpDraft(settings.smtp ?? null)) }
  const ready = draft.host.trim() !== '' && draft.port.trim() !== '' && draft.from_address.trim() !== ''

  return (
    <SettingsCard
      title={t('email.title')}
      description={t('email.description')}
      actions={
        smtp ? (
          <>
            <Button label={test.isPending ? t('email.sending') : t('email.sendTest')} variant="outline" disabled={test.isPending} onPress={() => test.mutate()} />
            {cloud ? null : (
              <Button
                label={t('remove')}
                variant="destructive"
                disabled={locked || remove.isPending}
                onPress={() =>
                  setConfirm({
                    title: t('email.removeTitle'),
                    description: t('email.removeDescription'),
                    confirmLabel: t('remove'),
                    danger: true,
                    onConfirm: () => remove.mutate(undefined, stored),
                  })
                }
              />
            )}
          </>
        ) : undefined
      }
    >
      <View className="gap-4">
        <Input label={t('email.host')} required placeholder="smtp.example.com" editable={!locked} value={draft.host} onChangeText={set('host')} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
        <View className="gap-2">
          <FieldLabel>{t('email.encryption')}</FieldLabel>
          <Select
            label={t('email.encryption')}
            value={draft.security}
            disabled={locked}
            options={securityOptions}
            onChange={(security) => edit({ security, port: String(SMTP_DEFAULT_PORT[security]) })}
          />
        </View>
        <Input label={t('email.port')} required keyboardType="number-pad" editable={!locked} value={draft.port} onChangeText={set('port')} />
        <Input label={t('email.username')} editable={!locked} value={draft.username} onChangeText={set('username')} autoCapitalize="none" autoCorrect={false} autoComplete="off" />
        <Input
          label={t('email.password')}
          secureTextEntry
          autoComplete="new-password"
          placeholder={smtp?.password_set ? t('savedSecret') : undefined}
          editable={!locked}
          value={draft.password}
          onChangeText={set('password')}
        />
        <Input label={t('email.fromAddress')} required placeholder="orbit@example.com" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} editable={!locked} value={draft.from_address} onChangeText={set('from_address')} />
        <Input label={t('email.fromName')} placeholder="Orbit" editable={!locked} value={draft.from_name} onChangeText={set('from_name')} />
        {locked ? <SetByEnvironment variable="ORBIT_SMTP_*" /> : null}
        {save.isError ? <Note error>{adminProblem(save.error)}</Note> : null}
        {remove.isError ? <Note error>{adminProblem(remove.error)}</Note> : null}
        {test.isError ? <Note error>{adminProblem(test.error)}</Note> : null}
        {test.isSuccess ? <Note>{t('email.mobile.testSent', { email: user.email })}</Note> : null}
        {save.isSuccess ? <Note>{t('email.mobile.saved')}</Note> : null}
        <View className="flex-row items-center justify-end gap-3">
          {cloud && smtp && !locked ? <Text className="flex-1 text-[12px] leading-[16px] text-muted-foreground">{t('email.cloudNeedsServer')}</Text> : null}
          <Button label={save.isPending ? t('saving') : t('email.save')} disabled={locked || save.isPending || !ready} onPress={() => save.mutate(smtpBody(draft), stored)} />
        </View>
      </View>
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </SettingsCard>
  )
}

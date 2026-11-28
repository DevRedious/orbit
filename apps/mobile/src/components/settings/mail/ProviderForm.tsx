/** The web's `ProviderForm.tsx`: add an incoming provider, or change one (secrets left empty stay as they are). */
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import type { MailProviderKind, MailProviderSecretsBody, MailProviderSettings } from '@orbit/api/generated/types.gen'
import type { MailProviderView, ProviderScope } from '../../../data/mail-domains-api'
import { defaultMxHosts, mailProblem, PROVIDER_LABELS } from '../../../data/mail-settings'
import { useProviderWrites } from '../../../hooks/mail-domains'
import { Button, Input, LabelTip, Text } from '../../../ui'
import { Dialog } from '../Dialog'
import { FieldLabel, Note, Segmented, Select } from '../Shell'
import { ProviderLinks } from './ProviderLinks'

const RECOMMENDED: MailProviderKind = 'postshiba'

const MAILGUN_REGIONS = [
  { value: 'us', label: 'US' },
  { value: 'eu', label: 'EU' },
] as const

/** A key of `settings:mail.providerForm.secrets`. */
type SecretWords = keyof typeof import('@orbit/i18n/locales/en/settings/mail').default.mail.providerForm.secrets

/** The secrets each kind needs from its provider, with the keys of their words; Orbit makes Cloudflare's and Postmark's. */
const SECRET_FIELDS: Record<MailProviderKind, { name: keyof MailProviderSecretsBody; label: SecretWords; hint?: SecretWords }[]> = {
  postshiba: [
    { name: 'api_key', label: 'apiKey', hint: 'postshibaApiKeyHint' },
    { name: 'webhook_secret', label: 'inboxSigningSecret', hint: 'inboxSigningSecretHint' },
  ],
  cloudflare: [],
  postmark: [],
  mailgun: [{ name: 'signing_key', label: 'mailgunSigningKey', hint: 'mailgunSigningKeyHint' }],
  resend: [
    { name: 'api_key', label: 'apiKey', hint: 'resendApiKeyHint' },
    { name: 'webhook_secret', label: 'webhookSigningSecret', hint: 'resendWebhookSecretHint' },
  ],
  ses: [
    { name: 'access_key_id', label: 'accessKeyId', hint: 'accessKeyIdHint' },
    { name: 'secret_access_key', label: 'secretAccessKey' },
  ],
}

/** The web's tag input as one field: hosts separated by commas, spaces or new lines. */
const parseHosts = (text: string) => text.split(/[\s,]+/).filter((host) => host !== '')

const plain = { autoCapitalize: 'none', autoCorrect: false, autoComplete: 'off' } as const

export function ProviderForm({ scope, provider, onClose, onCreated }: { scope: ProviderScope; provider?: MailProviderView; onClose: () => void; onCreated?: (created: MailProviderView) => void }) {
  const { t } = useTranslation(['settings', 'common'])
  const { create, update } = useProviderWrites(scope)
  const [kind, setKind] = useState<MailProviderKind>(provider?.kind ?? RECOMMENDED)
  const [name, setName] = useState(provider?.name ?? '')
  const [secrets, setSecrets] = useState<MailProviderSecretsBody>({})
  const [settings, setSettings] = useState<MailProviderSettings>(provider?.settings ?? { mx_hosts: [] })
  const [mx, setMx] = useState((provider?.settings.mx_hosts ?? []).join(', '))
  const saving = create.isPending || update.isPending
  const error = create.error ?? update.error
  const fields = SECRET_FIELDS[kind]
  const secretsGiven = fields.every((field) => (secrets[field.name] ?? '').trim() !== '')
  const secretsTouched = fields.some((field) => (secrets[field.name] ?? '').trim() !== '')
  const setting = (key: 'region' | 'bucket' | 'prefix' | 'topic_arn', value: string) => setSettings((current) => ({ ...current, [key]: value.trim() === '' ? null : value }))
  const ready = provider ? !secretsTouched || secretsGiven : secretsGiven
  const kindOptions = (Object.keys(PROVIDER_LABELS) as MailProviderKind[]).map((value) => ({
    value,
    label: value === RECOMMENDED ? t('mail.providerForm.recommended', { name: PROVIDER_LABELS[value] }) : PROVIDER_LABELS[value],
  }))

  function submit() {
    if (saving || !ready) return
    const body = { name: name.trim() || PROVIDER_LABELS[kind], settings: { ...settings, mx_hosts: parseHosts(mx) } }
    if (provider) {
      update.mutate({ providerId: provider.id, body: { ...body, secrets: secretsTouched ? secrets : null } }, { onSuccess: onClose })
      return
    }
    create.mutate(
      { kind, ...body, secrets: fields.length > 0 ? secrets : null },
      {
        onSuccess: (created) => {
          onCreated?.(created)
          onClose()
        },
      },
    )
  }

  return (
    <Dialog
      visible
      title={provider ? t('mail.providerForm.changeTitle', { name: provider.name }) : t('mail.providerForm.addTitle')}
      description={t('mail.providerForm.description')}
      onClose={saving ? () => undefined : onClose}
      footer={
        <>
          <Button label={t('common:cancel')} variant="outline" disabled={saving} onPress={onClose} />
          <Button label={saving ? t('mail.saving') : provider ? t('mail.save') : t('mail.providers.add')} disabled={saving || !ready} onPress={submit} />
        </>
      }
    >
      <View className="gap-4">
        <View className="gap-1.5">
          <FieldLabel>{t('mail.providerForm.provider')}</FieldLabel>
          <Select
            label={t('mail.providerForm.provider')}
            value={kind}
            options={kindOptions}
            disabled={Boolean(provider)}
            onChange={(value) => {
              setKind(value)
              setSecrets({})
            }}
          />
        </View>
        <Input label={t('mail.providerForm.name')} placeholder={PROVIDER_LABELS[kind]} value={name} onChangeText={setName} {...plain} />
        <ProviderLinks kind={kind} purpose="receive" />
        {fields.length === 0 && !provider ? <Text className="text-[13px] leading-[19px] text-muted-foreground">{t('mail.providerForm.orbitMakesSecret')}</Text> : null}
        {fields.map((field) => (
          <View key={field.name} className="gap-1.5">
            <Input
              label={t(`mail.providerForm.secrets.${field.label}`)}
              help={field.hint ? t(`mail.providerForm.secrets.${field.hint}`) : undefined}
              secureTextEntry
              placeholder={provider?.secrets_set.includes(field.name) ? t('mail.providerForm.secretSet') : undefined}
              value={secrets[field.name] ?? ''}
              onChangeText={(value) => setSecrets((current) => ({ ...current, [field.name]: value }))}
              {...plain}
            />
            <ProviderLinks kind={kind} purpose="receive" field={field.name} />
          </View>
        ))}
        {kind === 'mailgun' ? (
          <View className="gap-1.5">
            <FieldLabel>{t('mail.providerForm.region')}</FieldLabel>
            <Segmented label={t('mail.providerForm.region')} value={settings.region === 'eu' ? 'eu' : 'us'} options={MAILGUN_REGIONS} onChange={(value) => setting('region', value === 'eu' ? 'eu' : '')} />
          </View>
        ) : null}
        {kind === 'ses' ? (
          <>
            <Input label={t('mail.providerForm.awsRegion')} placeholder="us-east-1" value={settings.region ?? ''} onChangeText={(value) => setting('region', value)} {...plain} />
            <Input label={t('mail.providerForm.bucket')} value={settings.bucket ?? ''} onChangeText={(value) => setting('bucket', value)} {...plain} />
            <Input label={t('mail.providerForm.prefix')} placeholder={t('mail.providerForm.optional')} value={settings.prefix ?? ''} onChangeText={(value) => setting('prefix', value)} {...plain} />
            <Input label={t('mail.providerForm.topic')} placeholder="arn:aws:sns:…" value={settings.topic_arn ?? ''} onChangeText={(value) => setting('topic_arn', value)} {...plain} />
          </>
        ) : null}
        <View className="gap-1.5">
          <LabelTip
            label={t('mail.providerForm.mxHosts')}
            text={t('mail.providerForm.mxHintCommas')}
          />
          <Input
            accessibilityLabel={t('mail.providerForm.mxHosts')}
            placeholder={kind === 'resend' ? t('mail.providerForm.mxResend') : t('mail.providerForm.mxDefault', { hosts: defaultMxHosts(kind, settings.region).join(', ') })}
            value={mx}
            onChangeText={setMx}
            keyboardType="url"
            {...plain}
          />
        </View>
        {error ? <Note error>{mailProblem(error, t('mail.providerForm.saveFailed'))}</Note> : null}

      </View>
    </Dialog>
  )
}

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { MailSendLimits } from '../../../../components/settings/MailSendLimits'
import { AdminShell, Note, SetByEnvironment, SettingsCard } from '../../../../components/settings/Shell'
import { adminProblem, CHAT_CHARS_MAX, CHAT_CHARS_MIN, type EnvironmentView, imageFetchesBody, limitsBody, limitsDraft, type LimitsView } from '../../../../data/admin-api'
import { useInstanceSettings, useSaveLimits } from '../../../../hooks/admin'
import { useMailEnabled } from '../../../../hooks/mail'
import { Button, Input } from '../../../../ui'

/** The web's Admin → Limits: Workspaces (what one account and one workspace may use), then Email while Mail is on. */
export default function AdminLimitsScreen() {
  const { t } = useTranslation('admin')
  const settings = useInstanceSettings()
  const mail = useMailEnabled()
  return (
    <AdminShell onRefresh={() => settings.refetch()}>
      {settings.isPending ? <SettingsCard title={t('limits.title')}><Note loading>{t('loadingSettings')}</Note></SettingsCard> : null}
      {settings.isError ? (
        <SettingsCard title={t('limits.title')}>
          <View className="flex-row items-center gap-2">
            <Note error>{t('settingsFailed')}</Note>
            <Button label={t('retry')} variant="ghost" onPress={() => void settings.refetch()} />
          </View>
        </SettingsCard>
      ) : null}
      {settings.data ? <LimitsCard limits={settings.data.limits} /> : null}
      {settings.data ? <ImageFetchesCard key={settings.data.limits.image_proxy_fetches} limits={settings.data.limits} environment={settings.data.environment} /> : null}
      {mail ? <MailSendLimits /> : null}
    </AdminShell>
  )
}

function LimitsCard({ limits }: { limits: LimitsView }) {
  const { t } = useTranslation('admin')
  const save = useSaveLimits()
  const [draft, setDraft] = useState(() => limitsDraft(limits))
  const [invalid, setInvalid] = useState(false)
  const edit = (change: Partial<typeof draft>) => {
    save.reset()
    setDraft((current) => ({ ...current, ...change }))
  }

  const submit = () => {
    const body = limitsBody(draft)
    setInvalid(body === null)
    if (body) save.mutate(body, { onSuccess: (settings) => setDraft(limitsDraft(settings.limits)) })
  }

  return (
    <SettingsCard title={t('limits.title')} description={t('limits.description')}>
      <View className="gap-4">
        <Input
          label={t('limits.workspaces')}
          help={t('limits.workspacesHint')}
          keyboardType="number-pad"
          placeholder={t('noLimit')}
          value={draft.workspaces}
          onChangeText={(workspaces) => edit({ workspaces })}
        />
        <Input
          label={t('limits.storage')}
          help={t('limits.storageHint')}
          keyboardType="decimal-pad"
          placeholder={t('noLimit')}
          value={draft.storageGb}
          onChangeText={(storageGb) => edit({ storageGb })}
        />
        <Input
          label={t('limits.chatChars')}
          help={t('limits.chatCharsHint', { min: CHAT_CHARS_MIN, max: CHAT_CHARS_MAX })}
          keyboardType="number-pad"
          value={draft.chatChars}
          onChangeText={(chatChars) => edit({ chatChars })}
        />
        {invalid ? <Note error>{t('limits.mobile.invalid', { min: CHAT_CHARS_MIN, max: CHAT_CHARS_MAX })}</Note> : null}
        {save.isError ? <Note error>{adminProblem(save.error)}</Note> : null}
        {save.isSuccess ? <Note>{t('limits.mobile.saved')}</Note> : null}
        <View className="flex-row justify-end">
          <Button label={save.isPending ? t('saving') : t('saveLimits')} disabled={save.isPending} onPress={submit} />
        </View>
      </View>
    </SettingsCard>
  )
}

/** The web's "Outside images" card: images that one server loads at once through Orbit. */
function ImageFetchesCard({ limits, environment }: { limits: LimitsView; environment: EnvironmentView }) {
  const { t } = useTranslation('admin')
  const save = useSaveLimits()
  const [fetches, setFetches] = useState(String(limits.image_proxy_fetches))
  const [invalid, setInvalid] = useState(false)
  const locked = environment.image_proxy_fetches

  const submit = () => {
    const body = imageFetchesBody(limits, fetches)
    setInvalid(body === null)
    if (body) save.mutate(body)
  }

  return (
    <SettingsCard title={t('limits.images.title')} description={t('limits.images.description')}>
      <View className="gap-4">
        <Input
          label={t('limits.images.fetches')}
          help={t('limits.images.fetchesHint')}
          keyboardType="number-pad"
          value={fetches}
          editable={!locked && !save.isPending}
          onChangeText={(value) => {
            save.reset()
            setFetches(value)
          }}
        />
        {locked ? <SetByEnvironment variable="ORBIT_IMAGE_PROXY_FETCHES" /> : null}
        {invalid ? <Note error>{t('limits.images.invalid', { min: 1, max: 256 })}</Note> : null}
        {save.isError ? <Note error>{adminProblem(save.error)}</Note> : null}
        {save.isSuccess ? <Note>{t('limits.mobile.imageSaved')}</Note> : null}
        {locked ? null : (
          <View className="flex-row justify-end">
            <Button label={save.isPending ? t('saving') : t('limits.images.save')} disabled={save.isPending} onPress={submit} />
          </View>
        )}
      </View>
    </SettingsCard>
  )
}

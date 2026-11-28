import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import type { CustomPageMode, CustomPagePolicy } from '@orbit/api/generated/types.gen'

import { AdminShell, Note, OptionHint, OptionText, Segmented, SetByEnvironment, SettingsCard, SettingsRow, Toggle } from '../../../../components/settings/Shell'
import { adminProblem } from '../../../../data/admin-api'
import { useInstanceSettings, useSetCustomPagePolicy, useSetRegistration } from '../../../../hooks/admin'
import { Button, Input } from '../../../../ui'

/** The web's Admin → General: who can create an account, and which sites custom pages may show. */
export default function AdminGeneralScreen() {
  const { t } = useTranslation('admin')
  const settings = useInstanceSettings()
  return (
    <AdminShell onRefresh={() => settings.refetch()}>
      {settings.isPending ? <SettingsCard title={t('general.title')}><Note loading>{t('loadingSettings')}</Note></SettingsCard> : null}
      {settings.isError ? (
        <SettingsCard title={t('general.title')}>
          <View className="flex-row items-center gap-2">
            <Note error>{t('settingsFailed')}</Note>
            <Button label={t('retry')} variant="ghost" onPress={() => void settings.refetch()} />
          </View>
        </SettingsCard>
      ) : null}
      {settings.data ? (
        <>
          <RegistrationCard open={settings.data.registration_open} ready={settings.data.registration_ready} locked={settings.data.environment.registration_open} />
          <CustomPagesCard policy={settings.data.custom_pages} locked={settings.data.environment.frame_origins} />
        </>
      ) : null}
    </AdminShell>
  )
}

function RegistrationCard({ open, ready, locked }: { open: boolean; ready: boolean; locked: boolean }) {
  const { t } = useTranslation('admin')
  const setRegistration = useSetRegistration()
  return (
    <SettingsCard title={t('general.registration.title')} description={t('general.registration.description')} flush>
      <SettingsRow first>
        <OptionText title={t('general.registration.open')} help={ready ? t('general.registration.hint') : undefined}>
          {ready ? null : <OptionHint>{t('general.registration.needsEmail')}</OptionHint>}
          {locked ? <SetByEnvironment variable="ORBIT_OPEN_REGISTRATION" /> : null}
          {setRegistration.isError ? <OptionHint error>{adminProblem(setRegistration.error)}</OptionHint> : null}
        </OptionText>
        <Toggle label={t('general.registration.open')} value={open} disabled={locked || (!ready && !open) || setRegistration.isPending} onChange={(checked) => setRegistration.mutate(checked)} />
      </SettingsRow>
    </SettingsCard>
  )
}

const MODES = ['any', 'listed', 'off'] as const satisfies readonly CustomPageMode[]

function CustomPagesCard({ policy, locked }: { policy: CustomPagePolicy; locked: boolean }) {
  const { t } = useTranslation('admin')
  const modes: { value: CustomPageMode; label: string }[] = MODES.map((value) => ({
    value,
    label: value === 'any' ? t('general.customPages.mobile.any') : value === 'listed' ? t('general.customPages.mobile.listed') : t('general.customPages.modes.off.label'),
  }))
  const modeHelp: Record<CustomPageMode, string> = {
    any: t('general.customPages.modes.any.help'),
    listed: t('general.customPages.mobile.listedHelp'),
    off: t('general.customPages.modes.off.help'),
  }
  const setPolicy = useSetCustomPagePolicy()
  const saved = policy.origins.join('\n')
  const [mode, setMode] = useState(policy.mode)
  const [text, setText] = useState(saved)
  const entries = text.split(/[\s,]+/).filter(Boolean)
  const changed = mode !== policy.mode || entries.join('\n') !== saved
  const busy = locked || setPolicy.isPending
  return (
    <SettingsCard
      title={t('general.customPages.title')}
      description={t('general.customPages.mobile.description')}
    >
      <Segmented label={t('general.customPages.whichSites')} value={mode} options={modes} disabled={busy} onChange={setMode} />
      <Note>{modeHelp[mode]}</Note>
      {mode === 'listed' ? (
        <Input
          label={t('general.customPages.allowedOrigins')}
          help={t('general.customPages.originsHint')}
          value={text}
          onChangeText={setText}
          editable={!busy}
          placeholder={'https://grafana.example.com\nhttps://deploys.example.com'}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          multiline
        />
      ) : null}
      {locked ? <SetByEnvironment variable="ORBIT_FRAME_ORIGINS" /> : null}
      {setPolicy.isError ? <Note error>{adminProblem(setPolicy.error)}</Note> : null}
      {locked ? null : (
        <View className="flex-row justify-end">
          <Button
            label={t('general.customPages.save')}
            disabled={!changed || setPolicy.isPending}
            onPress={() =>
              setPolicy.mutate(
                { mode, origins: entries },
                {
                  onSuccess: (settings) => {
                    setMode(settings.custom_pages.mode)
                    setText(settings.custom_pages.origins.join('\n'))
                  },
                },
              )
            }
          />
        </View>
      )}
    </SettingsCard>
  )
}

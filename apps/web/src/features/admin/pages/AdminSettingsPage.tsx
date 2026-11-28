import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { InfoTip } from '@/components/common/InfoTip'
import { SettingsCard } from '@/components/common/SettingsCard'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { useInstanceSettings, useSetCustomPagePolicy, useSetRegistration } from '@/features/admin/api'
import type { CustomPageMode, CustomPagePolicy } from '@orbit/api/generated/types.gen'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { SetByEnvironment } from '@/features/admin/components/SetByEnvironment'
import { SettingsRow } from '@/features/settings/components/SettingsParts'
import { LoadingText } from '@/components/ui/spinner'
import { i18n } from '@/i18n'
import { problemMessage } from '@/i18n/problem'

/** Instance settings: who can create an account, and which sites workspaces may show as custom pages. */
export function AdminSettingsPage() {
  const { t } = useTranslation('admin')
  const settings = useInstanceSettings()
  if (settings.isPending) return <SettingsCard title={t('general.title')}><p><LoadingText>{t('loadingSettings')}</LoadingText></p></SettingsCard>
  if (settings.isError) return <SettingsCard title={t('general.title')}><p role="alert">{t('settingsFailed')} <Button variant="ghost" onClick={() => void settings.refetch()}>{t('retry')}</Button></p></SettingsCard>
  return <>
    <RegistrationCard open={settings.data.registration_open} ready={settings.data.registration_ready} locked={settings.data.environment.registration_open} />
    <CustomPagesCard policy={settings.data.custom_pages} locked={settings.data.environment.frame_origins} />
  </>
}

// Their labels are `admin:general.customPages.modes.<value>` keys.
const MODES: CustomPageMode[] = ['any', 'listed', 'off']

function CustomPagesCard({ policy, locked }: { policy: CustomPagePolicy; locked: boolean }) {
  const { t } = useTranslation('admin')
  const queryClient = useQueryClient()
  const setPolicy = useSetCustomPagePolicy()
  const saved = policy.origins.join('\n')
  const [mode, setMode] = useState(policy.mode)
  const [text, setText] = useState(saved)
  const entries = text.split(/[\s,]+/).filter(Boolean)
  const changed = mode !== policy.mode || entries.join('\n') !== saved
  const busy = locked || setPolicy.isPending

  function submit(event: FormEvent) {
    event.preventDefault()
    setPolicy.mutate({ mode, origins: entries }, {
      onSuccess: (settings) => {
        if (settings) {
          setMode(settings.custom_pages.mode)
          setText(settings.custom_pages.origins.join('\n'))
        }
        // the custom page lists carry the policy too
        void queryClient.invalidateQueries({ predicate: (query) => query.queryKey.includes('custom-pages') })
        toast(i18n.t('admin:general.customPages.saved'))
      },
      onError: (error) => toast.error(problemMessage(error, i18n.t('admin:general.customPages.saveFailed'))),
    })
  }

  return (
    <SettingsCard title={t('general.customPages.title')} description={t('general.customPages.description')}>
      <form className="grid gap-3" onSubmit={submit}>
        <RadioGroup aria-label={t('general.customPages.whichSites')} value={mode} disabled={busy} onValueChange={(value) => setMode(value as CustomPageMode)}>
          {MODES.map((value) => (
            <div key={value} className="flex items-center gap-2">
              <Label className="flex items-center gap-2 font-normal"><RadioGroupItem value={value} /> {t(`general.customPages.modes.${value}.label`)}</Label>
              <InfoTip text={t(`general.customPages.modes.${value}.help`)} />
            </div>
          ))}
        </RadioGroup>
        {mode === 'listed' ? (
          <Textarea
            aria-label={t('general.customPages.allowedOrigins')}
            value={text}
            rows={Math.min(8, Math.max(3, entries.length + 1))}
            disabled={busy}
            placeholder={'https://grafana.example.com\nhttps://deploys.example.com'}
            className="font-mono text-xs"
            onChange={(event) => setText(event.target.value)}
          />
        ) : null}
        {locked ? <SetByEnvironment variable="ORBIT_FRAME_ORIGINS" /> : (
          <div className="flex items-center gap-3">
            <span className="flex-1 text-xs text-muted-foreground">{mode === 'listed' ? t('general.customPages.originsHint') : null}</span>
            <Button type="submit" disabled={!changed || setPolicy.isPending}>{t('general.customPages.save')}</Button>
          </div>
        )}
      </form>
    </SettingsCard>
  )
}

function RegistrationCard({ open, ready, locked }: { open: boolean; ready: boolean; locked: boolean }) {
  const { t } = useTranslation('admin')
  const setRegistration = useSetRegistration()
  return (
    <SettingsCard title={t('general.registration.title')} description={t('general.registration.description')} flush>
      <SettingsRow className="flex-nowrap">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-[0.8125rem]">
          {ready
            ? <span className="inline-flex items-center gap-1.5 font-medium text-foreground">{t('general.registration.open')} <InfoTip text={t('general.registration.hint')} /></span>
            : <span className="font-medium text-foreground">{t('general.registration.open')}</span>}
          {ready ? null : <span className="text-xs text-muted-foreground">{t('general.registration.needsEmail')}</span>}
          {locked ? <SetByEnvironment variable="ORBIT_OPEN_REGISTRATION" /> : null}
        </div>
        <Switch
          aria-label={t('general.registration.open')}
          checked={open}
          disabled={locked || (!ready && !open) || setRegistration.isPending}
          onCheckedChange={(checked: boolean) => setRegistration.mutate(checked, {
            onSuccess: () => toast(checked ? i18n.t('admin:general.registration.opened') : i18n.t('admin:general.registration.closed')),
            onError: (error) => toast.error(problemMessage(error, i18n.t('admin:general.registration.failed'))),
          })}
        />
      </SettingsRow>
    </SettingsCard>
  )
}

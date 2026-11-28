import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import type { EnvironmentView, LimitsView } from '@orbit/api/generated/types.gen'
import { SettingsCard } from '@/components/common/SettingsCard'
import { Button } from '@/components/ui/button'
import { InfoTip } from '@/components/common/InfoTip'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useInstanceSettings, useSaveLimits } from '@/features/admin/api'
import { SendPoliciesCard, TierDefaultsCard } from '@/features/admin/components/MailSendingAdmin'
import { SetByEnvironment } from '@/features/admin/components/SetByEnvironment'
import { useMailEnabled } from '@/features/mail/enabled'
import { FieldGrid } from '@/features/settings/components/SettingsParts'
import { LoadingText } from '@/components/ui/spinner'
import { i18n } from '@/i18n'
import { problemMessage } from '@/i18n/problem'

/** Limits → Workspaces: what one account and one workspace may use. */
export function AdminLimitsPage() {
  const { t } = useTranslation('admin')
  const settings = useInstanceSettings()
  if (settings.isPending) return <SettingsCard title={t('limits.title')}><p><LoadingText>{t('loadingSettings')}</LoadingText></p></SettingsCard>
  if (settings.isError) return <SettingsCard title={t('limits.title')}><p role="alert">{t('settingsFailed')} <Button variant="ghost" onClick={() => void settings.refetch()}>{t('retry')}</Button></p></SettingsCard>
  // Remount on save so the forms show what the server stored.
  const key = JSON.stringify(settings.data.limits)
  return (
    <>
      <LimitsCard key={key} limits={settings.data.limits} />
      <ImageFetchesCard key={`images-${key}`} limits={settings.data.limits} environment={settings.data.environment} />
    </>
  )
}

/** Limits → Email: the send limits of the tiers and of each workspace. */
export function AdminEmailLimitsPage() {
  const { t } = useTranslation('admin')
  if (!useMailEnabled()) return <SettingsCard title={t('limits.email.title')}><p className="m-0 text-sm text-muted-foreground">{t('limits.email.mailOff')}</p></SettingsCard>
  return (
    <>
      <TierDefaultsCard />
      <SendPoliciesCard />
    </>
  )
}

const BYTES_PER_GB = 1_000_000_000

/** A whole number above 0, or `null` (unlimited) for an empty field or 0. `undefined` when it is not a number. */
function parseLimit(value: string, scale = 1): number | null | undefined {
  if (!value.trim()) return null
  const number = Number(value)
  if (!Number.isFinite(number) || number < 0) return undefined
  return number === 0 ? null : Math.round(number * scale)
}

const CHAT_CHARS_MIN = 100
const CHAT_CHARS_MAX = 40_000

/** A whole number of characters in the allowed range; `undefined` otherwise. Chat messages always have a limit. */
function parseChatLimit(value: string): number | undefined {
  const number = Number(value)
  return Number.isInteger(number) && number >= CHAT_CHARS_MIN && number <= CHAT_CHARS_MAX ? number : undefined
}

function LimitsCard({ limits }: { limits: LimitsView }) {
  const { t } = useTranslation('admin')
  const save = useSaveLimits()
  const [workspaces, setWorkspaces] = useState(limits.max_owned_workspaces ? String(limits.max_owned_workspaces) : '')
  const [storage, setStorage] = useState(limits.workspace_storage_quota_bytes ? String(limits.workspace_storage_quota_bytes / BYTES_PER_GB) : '')
  const [chatChars, setChatChars] = useState(String(limits.chat_message_max_chars))

  function submit(event: React.FormEvent) {
    event.preventDefault()
    const maxOwnedWorkspaces = parseLimit(workspaces)
    const storageQuota = parseLimit(storage, BYTES_PER_GB)
    if (maxOwnedWorkspaces === undefined || storageQuota === undefined) {
      toast.error(i18n.t('admin:limits.invalidNumber'))
      return
    }
    const chatMessageMaxChars = parseChatLimit(chatChars)
    if (chatMessageMaxChars === undefined) {
      toast.error(i18n.t('admin:limits.chatCharsInvalid', { min: CHAT_CHARS_MIN, max: CHAT_CHARS_MAX }))
      return
    }
    save.mutate({ max_owned_workspaces: maxOwnedWorkspaces, workspace_storage_quota_bytes: storageQuota, chat_message_max_chars: chatMessageMaxChars }, {
      onSuccess: () => toast(i18n.t('admin:limits.saved')),
      onError: (error) => toast.error(problemMessage(error, i18n.t('admin:limits.saveFailed'))),
    })
  }

  return (
    <form onSubmit={submit}>
      <SettingsCard title={t('limits.title')} description={t('limits.description')}>
        <FieldGrid>
          <Field>
            <FieldLabel htmlFor="limit-workspaces">{t('limits.workspaces')} <InfoTip text={t('limits.workspacesHint')} /></FieldLabel>
            <Input id="limit-workspaces" type="number" min={0} step={1} placeholder={t('noLimit')} value={workspaces} onChange={(event) => setWorkspaces(event.target.value)} />
          </Field>
          <Field>
            <FieldLabel htmlFor="limit-storage">{t('limits.storage')} <InfoTip text={t('limits.storageHint')} /></FieldLabel>
            <Input id="limit-storage" type="number" min={0} step="any" placeholder={t('noLimit')} value={storage} onChange={(event) => setStorage(event.target.value)} />
          </Field>
          <Field>
            <FieldLabel htmlFor="limit-chat-chars">{t('limits.chatChars')} <InfoTip text={t('limits.chatCharsHint', { min: CHAT_CHARS_MIN, max: CHAT_CHARS_MAX })} /></FieldLabel>
            <Input id="limit-chat-chars" type="number" required min={CHAT_CHARS_MIN} max={CHAT_CHARS_MAX} step={1} value={chatChars} onChange={(event) => setChatChars(event.target.value)} />
          </Field>
        </FieldGrid>
        <div className="mt-4 flex justify-end">
          <Button type="submit" disabled={save.isPending}>{save.isPending ? t('saving') : t('saveLimits')}</Button>
        </div>
      </SettingsCard>
    </form>
  )
}

/** Outside images that one server loads at once through Orbit (mail, messages, pages, link cards). */
function ImageFetchesCard({ limits, environment }: { limits: LimitsView; environment: EnvironmentView }) {
  const { t } = useTranslation('admin')
  const save = useSaveLimits()
  const [fetches, setFetches] = useState(String(limits.image_proxy_fetches))

  function submit(event: React.FormEvent) {
    event.preventDefault()
    const value = Number(fetches)
    if (!Number.isInteger(value) || value < 1 || value > 256) {
      toast.error(i18n.t('admin:limits.images.invalid', { min: 1, max: 256 }))
      return
    }
    // The other limits go along unchanged: a save sets all of them.
    save.mutate({ max_owned_workspaces: limits.max_owned_workspaces, workspace_storage_quota_bytes: limits.workspace_storage_quota_bytes, image_proxy_fetches: value }, {
      onSuccess: () => toast(i18n.t('admin:limits.images.saved')),
      onError: (error) => toast.error(problemMessage(error, i18n.t('admin:limits.images.saveFailed'))),
    })
  }

  return (
    <form onSubmit={submit}>
      <SettingsCard title={t('limits.images.title')} description={t('limits.images.description')}>
        <FieldGrid>
          <Field>
            <FieldLabel htmlFor="limit-image-fetches">{t('limits.images.fetches')} <InfoTip text={t('limits.images.fetchesHint')} /></FieldLabel>
            <Input id="limit-image-fetches" type="number" min={1} max={256} step={1} value={fetches} disabled={environment.image_proxy_fetches || save.isPending} onChange={(event) => setFetches(event.target.value)} />
            {environment.image_proxy_fetches ? <SetByEnvironment variable="ORBIT_IMAGE_PROXY_FETCHES" /> : null}
          </Field>
        </FieldGrid>
        {environment.image_proxy_fetches ? null : (
          <div className="mt-4 flex justify-end">
            <Button type="submit" disabled={save.isPending}>{save.isPending ? t('saving') : t('limits.images.save')}</Button>
          </div>
        )}
      </SettingsCard>
    </form>
  )
}

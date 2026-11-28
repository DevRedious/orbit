import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { ConfirmDialog, type ConfirmRequest } from '../../../../components/settings/Dialog'
import { AdminShell, FieldLabel, Note, OptionHint, OptionText, Segmented, Select, SetByEnvironment, SettingsCard, SettingsRow, Toggle } from '../../../../components/settings/Shell'
import {
  adminProblem,
  BACKUP_SCHEDULE_OPTIONS,
  type CompressionStatus,
  compressionText,
  type EnvironmentView,
  keepDeletedOptions,
  movedText,
  movingText,
  s3Body,
  s3Draft,
  type S3View,
  storageOptions,
  type StorageView,
} from '../../../../data/admin-api'
import { useInstanceSettings, useRemoveS3, useSaveS3, useSaveStorageOptions, useStartImageCompression } from '../../../../hooks/admin'
import { Button, Input, LabelTip, Spinner, Text } from '../../../../ui'

/** The web's Admin → Storage: an S3 bucket for attachments and backups, what goes there, and image compression. */
export default function AdminStorageScreen() {
  const { t } = useTranslation('admin')
  const settings = useInstanceSettings()
  const storage = settings.data?.storage
  const environment = settings.data?.environment
  return (
    <AdminShell onRefresh={() => settings.refetch()}>
      {settings.isPending ? <SettingsCard title={t('storage.title')}><Note loading>{t('loadingSettings')}</Note></SettingsCard> : null}
      {settings.isError ? (
        <SettingsCard title={t('storage.title')}>
          <View className="flex-row items-center gap-2">
            <Note error>{t('settingsFailed')}</Note>
            <Button label={t('retry')} variant="ghost" onPress={() => void settings.refetch()} />
          </View>
        </SettingsCard>
      ) : null}
      {storage && environment ? (
        <>
          <BucketCard s3={storage.s3 ?? null} locked={environment.s3} />
          <UsageCard storage={storage} environment={environment} />
          {storage.image_compression ? <ImagesCard status={storage.image_compression} /> : null}
        </>
      ) : null}
    </AdminShell>
  )
}

function BucketCard({ s3, locked }: { s3: S3View | null; locked: boolean }) {
  const { t } = useTranslation(['admin', 'settings'])
  const save = useSaveS3()
  const remove = useRemoveS3()
  const [draft, setDraft] = useState(() => s3Draft(s3))
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  // like the web form, Save is always on; a press with an empty required field says so instead of saving
  const [tried, setTried] = useState(false)
  const edit = (change: Partial<typeof draft>) => {
    save.reset()
    setDraft((current) => ({ ...current, ...change }))
  }
  const set = (field: 'endpoint' | 'region' | 'bucket' | 'prefix' | 'access_key_id' | 'secret_access_key') => (value: string) => edit({ [field]: value })
  // after a save or a removal the form shows what the server stored
  const stored = { onSuccess: (settings: { storage: StorageView }) => setDraft(s3Draft(settings.storage.s3 ?? null)) }
  const ready = draft.endpoint.trim() !== '' && draft.bucket.trim() !== '' && draft.access_key_id.trim() !== '' && (s3 !== null || draft.secret_access_key !== '')
  const plain = { autoCapitalize: 'none', autoCorrect: false } as const

  return (
    <SettingsCard
      title={t('storage.bucket.title')}
      description={t('storage.bucket.description')}
    >
      <View className="gap-4">
        <Input label={t('settings:s3.endpoint')} required placeholder="https://s3.eu-central-1.amazonaws.com" keyboardType="url" {...plain} editable={!locked} value={draft.endpoint} onChangeText={set('endpoint')} />
        <Input label={t('settings:s3.region')} placeholder="us-east-1" {...plain} editable={!locked} value={draft.region} onChangeText={set('region')} />
        <Input label={t('settings:s3.bucket')} required placeholder="orbit-files" {...plain} editable={!locked} value={draft.bucket} onChangeText={set('bucket')} />
        <Input label={t('settings:s3.prefix')} placeholder="orbit" {...plain} editable={!locked} value={draft.prefix} onChangeText={set('prefix')} />
        <Input label={t('settings:s3.accessKey')} required autoComplete="off" {...plain} editable={!locked} value={draft.access_key_id} onChangeText={set('access_key_id')} />
        <Input
          label={t('settings:s3.secretKey')}
          required={!s3}
          secureTextEntry
          autoComplete="new-password"
          {...plain}
          placeholder={s3 ? t('savedSecret') : undefined}
          editable={!locked}
          value={draft.secret_access_key}
          onChangeText={set('secret_access_key')}
        />
        {/* the web's switch with its label after it */}
        <View className="flex-row items-center gap-2">
          <Toggle label={t('storage.bucket.mobile.pathStyle')} value={draft.path_style} disabled={locked} onChange={(path_style) => edit({ path_style })} />
          <View className="flex-1"><LabelTip label={t('storage.bucket.mobile.pathStyle')} text={t('settings:s3.pathStyleHint')} className="text-[13px] leading-[18px] text-foreground" /></View>
        </View>
        {locked ? <SetByEnvironment variable="ORBIT_S3_*" /> : null}
        {save.isError ? <Note error>{adminProblem(save.error)}</Note> : null}
        {remove.isError ? <Note error>{adminProblem(remove.error)}</Note> : null}
        {save.isSuccess ? <Note>{t('storage.bucket.mobile.saved')}</Note> : null}
        {tried && !ready ? <Note error>{t('storage.bucket.mobile.required')}</Note> : null}
        <View className="flex-row flex-wrap gap-2">
          {s3 ? (
            <Button
              label={t('remove')}
              variant="destructive"
              disabled={locked || remove.isPending}
              onPress={() =>
                setConfirm({
                  title: t('storage.bucket.removeTitle'),
                  description: t('storage.bucket.removeDescription'),
                  confirmLabel: t('remove'),
                  danger: true,
                  onConfirm: () => remove.mutate(undefined, stored),
                })
              }
            />
          ) : null}
          <Button label={save.isPending ? t('settings:s3.testing') : t('settings:s3.save')} disabled={locked || save.isPending} onPress={() => (ready ? save.mutate(s3Body(draft), stored) : setTried(true))} />
        </View>
      </View>
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </SettingsCard>
  )
}

function UsageCard({ storage, environment }: { storage: StorageView; environment: EnvironmentView }) {
  const { t } = useTranslation('admin')
  const save = useSaveStorageOptions()
  const ready = Boolean(storage.s3)
  const moving = movingText(storage)
  // Set when the admin flips "Files in S3" here, so the row says when the move is done, even if it was too quick
  // to show any progress.
  const [watchingMove, setWatchingMove] = useState(false)
  const moved = watchingMove ? movedText(storage) : null
  const change = (options: Parameters<typeof storageOptions>[1]) => save.mutate(storageOptions(storage, options), {
    onSuccess: () => {
      if (options.attachments_in_s3 !== undefined) setWatchingMove(true)
    },
  })
  return (
    <SettingsCard title={t('storage.usage.title')} description={t('storage.usage.description')} flush>
      <SettingsRow first>
        <OptionText title={t('storage.usage.attachments')} help={ready ? t('storage.usage.attachmentsHint') : undefined}>
          {ready ? null : <OptionHint>{t('storage.usage.saveBucketFirst')}</OptionHint>}
          {moving ? (
            <View accessibilityRole="text" className="flex-row items-center gap-1.5">
              {/* the spinner stops when moving failed; Orbit only tries again later */}
              {storage.move_error ? null : <Spinner />}
              <OptionHint>{moving}</OptionHint>
            </View>
          ) : null}
          {moved ? <OptionHint>{moved}</OptionHint> : null}
          {storage.move_error ? <OptionHint error>{t('storage.usage.moveError', { error: storage.move_error })}</OptionHint> : null}
          {environment.attachments_in_s3 ? <SetByEnvironment variable="ORBIT_S3_ATTACHMENTS" /> : null}
        </OptionText>
        <Toggle
          label={t('storage.usage.attachments')}
          value={storage.attachments_in_s3}
          disabled={environment.attachments_in_s3 || (!ready && !storage.attachments_in_s3) || save.isPending}
          onChange={(attachments_in_s3) => change({ attachments_in_s3 })}
        />
      </SettingsRow>
      <SettingsRow>
        <OptionText title={t('storage.usage.backups')} help={ready ? t('storage.usage.backupsHint') : undefined}>
          {ready ? null : <OptionHint>{t('storage.usage.saveBucketFirst')}</OptionHint>}
          {environment.backups_in_s3 ? <SetByEnvironment variable="ORBIT_S3_BACKUPS" /> : null}
        </OptionText>
        <Toggle label={t('storage.usage.backups')} value={storage.backups_in_s3} disabled={environment.backups_in_s3 || (!ready && !storage.backups_in_s3) || save.isPending} onChange={(backups_in_s3) => change({ backups_in_s3 })} />
      </SettingsRow>
      <View className="gap-2 border-t border-border px-4 py-3">
        <OptionText title={t('storage.usage.automatic')} help={t('storage.usage.automaticHint')}>
          {environment.backup_schedule ? <SetByEnvironment variable="ORBIT_AUTOMATIC_BACKUPS" /> : null}
        </OptionText>
        <Segmented label={t('storage.usage.automatic')} value={storage.backup_schedule} options={BACKUP_SCHEDULE_OPTIONS} disabled={environment.backup_schedule} onChange={(backup_schedule) => (save.isPending ? undefined : change({ backup_schedule }))} />
      </View>
      {ready ? (
        <View className="gap-2 border-t border-border px-4 py-3">
          <OptionText title={t('storage.usage.keepDeleted')} help={t('storage.usage.keepDeletedHint')}>
            {environment.s3_keep_deleted_days ? <SetByEnvironment variable="ORBIT_S3_KEEP_DELETED_DAYS" /> : null}
          </OptionText>
          <Select
            label={t('storage.usage.keepDeleted')}
            value={String(storage.s3_keep_deleted_days)}
            options={keepDeletedOptions(storage.s3_keep_deleted_days)}
            disabled={environment.s3_keep_deleted_days || save.isPending}
            onChange={(days) => change({ s3_keep_deleted_days: Number(days) })}
          />
        </View>
      ) : null}
      {save.isError ? <View className="border-t border-border px-4 py-3"><Note error>{adminProblem(save.error)}</Note></View> : null}
    </SettingsCard>
  )
}

/** Makes images that were uploaded before the client shrank them smaller, on this server and in S3. */
function ImagesCard({ status }: { status: CompressionStatus }) {
  const { t } = useTranslation('admin')
  const start = useStartImageCompression()
  const progress = compressionText(status)
  return (
    <SettingsCard title={t('storage.images.title')} description={t('storage.images.description')} flush>
      <View className="gap-3 px-4 py-3">
        <OptionText title={t('storage.images.compress')} help={t('storage.images.compressHint')}>
          {progress ? <OptionHint>{progress}</OptionHint> : null}
          {status.error ? <OptionHint error>{t('storage.images.error', { error: status.error })}</OptionHint> : null}
          {start.isError ? <OptionHint error>{adminProblem(start.error)}</OptionHint> : null}
        </OptionText>
        <View className="flex-row justify-end">
          <Button label={status.running ? t('storage.images.compressing') : t('storage.images.compress')} variant="outline" disabled={status.running || start.isPending} onPress={() => start.mutate()} />
        </View>
      </View>
    </SettingsCard>
  )
}

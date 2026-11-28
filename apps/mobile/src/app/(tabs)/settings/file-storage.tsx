import { canDeleteStorageFile, storageFilesPage } from '@orbit/api/storage'
import type { StorageFile } from '@orbit/api/generated/types.gen'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { ConfirmDialog, type ConfirmRequest } from '../../../components/settings/Dialog'
import { FieldLabel, Note, OptionHint, SettingsCard, SettingsShell, Toggle, WORKSPACE_NAV } from '../../../components/settings/Shell'
import { bucketMovedText, bucketMovingText, formatBytes, storageFileText, storagePageText, storageUse, type WorkspaceBucketView } from '../../../data/account-api'
import { s3Body, s3Draft } from '../../../data/admin-api'
import { useDeleteStorageFile, useWorkspaceBucket, useWorkspaceBucketWrites, useWorkspaceStorage } from '../../../hooks/account'
import { problemMessage } from '../../../i18n/problem'
import { useOrbit } from '../../../orbit-context'
import { errorMessage } from '../../../session-context'
import { Button, Input, Spinner, Text, LabelTip } from '../../../ui'

/** An API error in the UI language, or the error's own text. */
const failure = (error: unknown) => problemMessage(error, errorMessage(error))

/** The web's File storage page: the workspace's storage use, and its own S3 bucket for attachments. */
export default function FileStorageScreen() {
  const { t } = useTranslation(['settings', 'common'])
  const { workspace } = useOrbit()
  const [offset, setOffset] = useState(0)
  const storage = useWorkspaceStorage(offset)
  const files = storage.data?.largest_files ?? []
  const page = storageFilesPage(offset, files.length, storage.data?.file_count ?? 0)
  // a delete emptied the last page: go back one
  if (storage.data && !storage.isPlaceholderData && files.length === 0 && page.previous !== null) setOffset(page.previous)
  const bucket = useWorkspaceBucket()
  const allowed = workspace.permissions.includes('storage.manage')
  return (
    <SettingsShell
      title="Settings"
      nav={WORKSPACE_NAV}
      onRefresh={() => Promise.all([storage.refetch(), allowed ? bucket.refetch() : null])}
    >
      {!allowed ? null : bucket.data ? (
        <BucketCard key={workspace.id} view={bucket.data} />
      ) : (
        <SettingsCard title={t('fileStorage.title')} description={t('fileStorage.description')}>
          {bucket.isError ? (
            <View className="flex-row items-center gap-2">
              <Note error>{t('fileStorage.bucketLoadFailed')}</Note>
              <Button label={t('common:retry')} variant="ghost" onPress={() => void bucket.refetch()} />
            </View>
          ) : (
            <Note loading>{t('fileStorage.bucketLoading')}</Note>
          )}
        </SettingsCard>
      )}
      <SettingsCard
        title={t('fileStorage.usageTitle')}
        description={t('fileStorage.usageDescription')}
      >
        {storage.data ? <StorageBar {...storageUse(storage.data)} /> : <Note error={storage.isError} loading={!storage.isError}>{storage.isError ? t('fileStorage.usageFailed') : t('fileStorage.loadingUsage')}</Note>}
        {files.length ? (
          <LargestFiles files={files} page={page} pageLabel={storagePageText(offset, files.length, storage.data?.file_count ?? 0)} loading={storage.isFetching} onPage={setOffset} />
        ) : null}
      </SettingsCard>
    </SettingsShell>
  )
}

function BucketCard({ view }: { view: WorkspaceBucketView }) {
  const { t } = useTranslation('settings')
  const { save, remove } = useWorkspaceBucketWrites()
  const s3 = view.s3 ?? null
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
  const stored = { onSuccess: (next: WorkspaceBucketView) => setDraft(s3Draft(next.s3 ?? null)) }
  // the move the admin started here, so the card says when it is done, even if it was too quick to show progress
  const [started, setStarted] = useState<'save' | 'remove' | null>(null)
  const startedBy = (move: 'save' | 'remove') => ({ onSuccess: (next: WorkspaceBucketView) => { stored.onSuccess(next); setStarted(move) } })
  const moved = bucketMovedText(view, started)
  const ready = draft.endpoint.trim() !== '' && draft.bucket.trim() !== '' && draft.access_key_id.trim() !== '' && (s3 !== null || draft.secret_access_key !== '')
  const moving = bucketMovingText(view)
  const plain = { autoCapitalize: 'none', autoCorrect: false } as const

  return (
    <SettingsCard title={t('fileStorage.title')} description={t('fileStorage.description')}>
      <View className="gap-4">
        {view.removing ? <Note>{t('fileStorage.removingShort')}</Note> : null}
        {moving ? (
          <View accessibilityRole="text" className="flex-row items-center gap-1.5">
            {/* the spinner stops when moving failed; Orbit only tries again later */}
            {view.move_error ? null : <Spinner />}
            <OptionHint>{moving}</OptionHint>
          </View>
        ) : null}
        {moved ? <OptionHint>{moved}</OptionHint> : null}
        {view.move_error ? <OptionHint error>{t('fileStorage.moveError', { error: view.move_error })}</OptionHint> : null}
        <Input label={t('s3.endpoint')} required placeholder="https://s3.eu-central-1.amazonaws.com" keyboardType="url" {...plain} value={draft.endpoint} onChangeText={set('endpoint')} />
        <Input label={t('s3.region')} placeholder="us-east-1" {...plain} value={draft.region} onChangeText={set('region')} />
        <Input label={t('s3.bucket')} required placeholder="orbit-files" {...plain} value={draft.bucket} onChangeText={set('bucket')} />
        <Input label={t('s3.prefix')} placeholder="orbit" {...plain} value={draft.prefix} onChangeText={set('prefix')} />
        <Input label={t('s3.accessKey')} required autoComplete="off" {...plain} value={draft.access_key_id} onChangeText={set('access_key_id')} />
        <Input
          label={t('s3.secretKey')}
          required={!s3}
          secureTextEntry
          autoComplete="new-password"
          {...plain}
          placeholder={s3 ? t('s3.secretSaved') : undefined}
          value={draft.secret_access_key}
          onChangeText={set('secret_access_key')}
        />
        {/* the web's switch with its label after it */}
        <View className="flex-row items-center gap-2">
          <Toggle label={t('s3.pathStyleShort')} value={draft.path_style} onChange={(path_style) => edit({ path_style })} />
          <View className="flex-1">
            <LabelTip label={t('s3.pathStyleShort')} text={t('s3.pathStyleHint')} className="text-[13px] leading-[18px] text-foreground" />
          </View>
        </View>
        {save.isError ? <Note error>{failure(save.error)}</Note> : null}
        {remove.isError ? <Note error>{failure(remove.error)}</Note> : null}
        {save.isSuccess ? <Note>{t('fileStorage.savedNote')}</Note> : null}
        {tried && !ready ? <Note error>{t('fileStorage.fillRequired')}</Note> : null}
        <View className="flex-row flex-wrap gap-2">
          {s3 && !view.removing ? (
            <Button
              label={t('s3.remove')}
              variant="destructive"
              disabled={remove.isPending}
              onPress={() =>
                setConfirm({
                  title: t('fileStorage.removeTitle'),
                  description: t('fileStorage.removeDescription'),
                  confirmLabel: t('s3.remove'),
                  danger: true,
                  onConfirm: () => remove.mutate(undefined, startedBy('remove')),
                })
              }
            />
          ) : null}
          <Button label={save.isPending ? t('s3.testing') : t('s3.save')} disabled={save.isPending} onPress={() => (ready ? save.mutate(s3Body(draft), startedBy('save')) : setTried(true))} />
        </View>
      </View>
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </SettingsCard>
  )
}

function StorageBar({ label, fraction }: { label: string; fraction: number | null }) {
  const { t } = useTranslation('settings')
  return (
    <View className="gap-2">
      <View className="flex-row justify-between gap-2">
        <Text className="text-[13px]">{t('fileStorage.used')}</Text>
        <Text className="text-[13px] text-muted-foreground tabular-nums">{label}</Text>
      </View>
      {fraction !== null ? (
        <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(fraction * 100) }} className="h-1.5 rounded-full bg-muted overflow-hidden">
          <View className={`h-1.5 rounded-full ${fraction >= 0.9 ? 'bg-destructive' : 'bg-primary'}`} style={{ width: `${fraction * 100}%` }} />
        </View>
      ) : null}
    </View>
  )
}

/** Only admins get these from the server; they can delete a file (not one of an emoji or sticker). */
function LargestFiles({ files, page, pageLabel, loading, onPage }: { files: StorageFile[]; page: ReturnType<typeof storageFilesPage>; pageLabel: string; loading: boolean; onPage: (offset: number) => void }) {
  const { t } = useTranslation('settings')
  const deleteFile = useDeleteStorageFile()
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  return (
    <View className="mt-5 gap-2">
      <Text className="text-[13px] font-medium">{t('fileStorage.largest')}</Text>
      {deleteFile.isError ? <Note error>{`${t('fileStorage.deleteFailed')} ${failure(deleteFile.error)}`}</Note> : null}
      <View className="rounded-lg border border-border">
        {files.map((file, index) => {
          const { name, where } = storageFileText(file)
          return (
            <View key={file.id} className={`flex-row items-center gap-3 px-3 py-2 ${index > 0 ? 'border-t border-border' : ''}`}>
              <View className="flex-1 gap-0.5">
                <Text className="text-[13px]" numberOfLines={1}>{name}</Text>
                <Text className="text-xs text-muted-foreground" numberOfLines={1}>{where}</Text>
              </View>
              <Text className="text-[13px] text-muted-foreground tabular-nums">{formatBytes(file.byte_size)}</Text>
              {canDeleteStorageFile(file) ? (
                <Button
                  label={t('delete')}
                  variant="ghost"
                  size="sm"
                  disabled={deleteFile.isPending}
                  onPress={() =>
                    setConfirm({
                      title: t('fileStorage.deleteTitle', { name }),
                      description: t('fileStorage.deleteDescription'),
                      confirmLabel: t('delete'),
                      danger: true,
                      onConfirm: () => deleteFile.mutate(file.id),
                    })
                  }
                />
              ) : null}
            </View>
          )
        })}
      </View>
      {page.previous !== null || page.next !== null ? (
        <View className="flex-row items-center gap-2">
          <Text className="flex-1 text-xs text-muted-foreground tabular-nums">{pageLabel}</Text>
          <Button label={t('fileStorage.previous')} variant="outline" size="sm" disabled={page.previous === null || loading} onPress={() => page.previous !== null && onPage(page.previous)} />
          <Button label={t('fileStorage.next')} variant="outline" size="sm" disabled={page.next === null || loading} onPress={() => page.next !== null && onPage(page.next)} />
        </View>
      ) : null}
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </View>
  )
}

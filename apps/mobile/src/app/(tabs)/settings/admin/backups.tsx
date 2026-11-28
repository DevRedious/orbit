import { router } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { ConfirmDialog, type ConfirmRequest } from '../../../../components/settings/Dialog'
import { AdminShell, Badge, Note, SettingsCard, SettingsRow } from '../../../../components/settings/Shell'
import { adminProblem, backupSize } from '../../../../data/admin-api'
import { useBackupWrites, useBackups } from '../../../../hooks/admin'
import { Button, Text } from '../../../../ui'

/**
 * The web's Admin → Backups: snapshots of the whole instance, created, browsed (to restore one page or task as a copy)
 * and deleted here. Downloading one stays on the web: a snapshot of every workspace and attachment is no file for a phone.
 */
export default function AdminBackupsScreen() {
  const { t, i18n } = useTranslation('admin')
  const backups = useBackups()
  const writes = useBackupWrites()
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const list = [...(backups.data ?? [])].sort((a, b) => b.created_at - a.created_at)
  return (
    <AdminShell onRefresh={() => backups.refetch()}>
      <SettingsCard
        title={t('backups.title')}
        description={t('backups.description')}
        actions={<Button label={writes.create.isPending ? t('backups.creating') : t('backups.create')} disabled={writes.create.isPending} onPress={() => writes.create.mutate()} />}
        flush
      >
        {writes.create.isError ? <View className="p-4 border-b border-border"><Note error>{adminProblem(writes.create.error)}</Note></View> : null}
        {writes.remove.isError ? <View className="p-4 border-b border-border"><Note error>{t('backups.mobile.deleteFailed', { error: adminProblem(writes.remove.error) })}</Note></View> : null}
        {backups.isPending ? <View className="p-4"><Note loading>{t('backups.mobile.loading')}</Note></View> : null}
        {backups.isError ? (
          <View className="p-4 flex-row items-center gap-2">
            <Note error>{t('backups.loadFailed')}</Note>
            <Button label={t('retry')} variant="ghost" onPress={() => void backups.refetch()} />
          </View>
        ) : null}
        {backups.data && list.length === 0 ? <View className="p-4"><Note>{t('backups.empty')}</Note></View> : null}
        {list.map((backup, index) => {
          const created = new Date(backup.created_at).toLocaleString(i18n.language)
          const deleting = writes.remove.isPending && writes.remove.variables === backup.id
          return (
            // the web's row: the date, badges and size beside the buttons, however narrow the text gets
            <SettingsRow key={backup.id} first={index === 0}>
              <View className="flex-1 min-w-0 gap-0.5">
                <View className="flex-row flex-wrap items-center gap-2">
                  <Text className="shrink font-noto-medium text-[13px] leading-[19.5px] text-foreground">{created}</Text>
                  {backup.kind === 'pre_migration' ? <Badge label={t('backups.beforeUpgrade')} tone="secondary" /> : null}
                  {backup.location === 's3' ? <Badge label="S3" tone="secondary" /> : null}
                </View>
                <Text className="text-[12px] leading-[16px] text-muted-foreground/70">
                  {t('backups.summary', { size: backupSize(backup.byte_size), count: backup.file_count, version: backup.application_version })}
                </Text>
              </View>
              <Button label={t('backups.browse')} icon="folderOpen" size="sm" variant="outline" onPress={() => router.push(`/settings/admin/backup/${backup.id}`)} />
              <Button
                label={deleting ? t('deleting') : t('delete')}
                icon="trash"
                size="sm"
                variant="outline"
                disabled={deleting}
                onPress={() =>
                  setConfirm({
                    title: t('backups.deleteTitle'),
                    description: t('backups.deleteDescription', { date: created }),
                    confirmLabel: t('delete'),
                    danger: true,
                    onConfirm: () => writes.remove.mutate(backup.id),
                  })
                }
              />
            </SettingsRow>
          )
        })}
      </SettingsCard>
      <Text className="text-[12px] text-muted-foreground">{t('backups.mobile.downloadOnWeb')}</Text>
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </AdminShell>
  )
}

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { AdminShell, Badge, Note, SettingsCard, SettingsRow } from '../../../../components/settings/Shell'
import { openFile } from '../../../../components/tasks/files'
import { adminProblem, AUDIT_EXPORT_PATH, auditActor } from '../../../../data/admin-api'
import { useAuditEvents } from '../../../../hooks/admin'
import { useOrbit } from '../../../../orbit-context'
import { Button, Text } from '../../../../ui'

/**
 * The web's Admin → Audit log, newest first. Export CSV downloads the file with the session token and opens it in the
 * system preview, where the share button saves or sends it.
 */
export default function AdminAuditScreen() {
  const { t, i18n } = useTranslation('admin')
  const { session } = useOrbit()
  const audit = useAuditEvents()
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)
  const exportCsv = () => {
    setExporting(true)
    setExportError(null)
    openFile(`${session.server}${AUDIT_EXPORT_PATH}`, 'orbit-audit.csv', session.token)
      .catch((error: unknown) => setExportError(adminProblem(error)))
      .finally(() => setExporting(false))
  }
  const events = audit.data?.pages.flatMap((page) => page.items) ?? []
  return (
    <AdminShell onRefresh={() => audit.refetch()}>
      <SettingsCard
        title={t('audit.title')}
        description={t('audit.description')}
        actions={<Button label={exporting ? t('audit.mobile.exporting') : t('audit.export')} icon="download" variant="outline" disabled={exporting} onPress={exportCsv} />}
        flush
      >
        {exportError ? <View className="p-4 border-b border-border"><Note error>{t('audit.mobile.exportFailed', { error: exportError })}</Note></View> : null}
        {audit.isPending ? <View className="p-4"><Note loading>{t('audit.loading')}</Note></View> : null}
        {audit.isError ? (
          <View className="p-4 flex-row items-center gap-2">
            <Note error>{t('audit.failed')}</Note>
            <Button label={t('retry')} variant="ghost" onPress={() => void audit.refetch()} />
          </View>
        ) : null}
        {audit.data && events.length === 0 ? <View className="p-4"><Note>{t('audit.empty')}</Note></View> : null}
        {events.map((event, index) => (
          <SettingsRow key={event.id} first={index === 0}>
            <View className="flex-1 min-w-0 gap-0.5">
              <View className="flex-row items-center gap-1.5">
                <Text numberOfLines={1} className="shrink font-mono text-[12px] text-foreground leading-[16px]">
                  {event.action}
                </Text>
                {event.outcome === 'failure' ? <Badge label={t('audit.failedBadge')} tone="destructive" /> : null}
              </View>
              <Text numberOfLines={1} className="text-[12px] leading-[16px] text-muted-foreground">{auditActor(event)}</Text>
            </View>
            <Text className="shrink-0 text-[12px] leading-[16px] text-muted-foreground/70">{new Date(event.occurred_at).toLocaleString(i18n.language)}</Text>
          </SettingsRow>
        ))}
        {audit.hasNextPage ? (
          <View className="p-2 items-center border-t border-border">
            <Button label={audit.isFetchingNextPage ? t('audit.loadingMore') : t('audit.loadOlder')} variant="ghost" disabled={audit.isFetchingNextPage} onPress={() => void audit.fetchNextPage()} />
          </View>
        ) : null}
      </SettingsCard>
    </AdminShell>
  )
}

import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useMailEnabled } from '../../../hooks/mail'
import { useOrbit } from '../../../orbit-context'
import { Note, SettingsCard, SettingsShell, WORKSPACE_NAV } from '../Shell'

/**
 * A Settings → Mail manager page (Mailboxes, Mail labels, Suppressions, Failed messages): the web's `MailGate` and
 * `MailManagersOnly`. `children` render only while Mail is on and the user holds `mail.manage`.
 */
export function MailManagerPage({ title, onRefresh, children }: { title: string; onRefresh?: () => Promise<unknown>; children: ReactNode }) {
  const { t } = useTranslation('settings')
  const { workspace } = useOrbit()
  const mailOn = useMailEnabled()
  const canManage = workspace.permissions.includes('mail.manage')
  return (
    <SettingsShell title={t('nav.areas.settings')} nav={WORKSPACE_NAV} onRefresh={mailOn && canManage ? onRefresh : undefined}>
      {!mailOn ? (
        <SettingsCard title={title}>
          <Note>{t('mail.mailOffAdmin')}</Note>
        </SettingsCard>
      ) : !canManage ? (
        <SettingsCard title={title}>
          <Note>{t('mail.managersOnly')}</Note>

        </SettingsCard>
      ) : (
        children
      )}
    </SettingsShell>
  )
}

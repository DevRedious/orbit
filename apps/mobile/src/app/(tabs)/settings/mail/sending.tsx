import { useTranslation } from 'react-i18next'

import { Callout } from '../../../../components/settings/mail/SendRouteForm'
import { PolicyRows } from '../../../../components/settings/mail/SendRouteList'
import { Note, SettingsCard, SettingsRow, SettingsShell, WORKSPACE_NAV } from '../../../../components/settings/Shell'
import { mailProblem, since } from '../../../../data/mail-settings'
import { useMailEnabled, useSendPolicy } from '../../../../hooks/mail'
import { useBillingEnabled } from '../../../../hooks/workspace-settings'
import { useOrbit } from '../../../../orbit-context'

/** The web's Settings → Mail → Sending: the workspace's tier and limits, and a paused banner. Its routes are in Providers. */
export default function MailSendingScreen() {
  const { workspace } = useOrbit()
  const mailEnabled = useMailEnabled()
  const canManage = workspace.permissions.includes('mail.manage')
  const policy = useSendPolicy(mailEnabled && canManage)
  const { t } = useTranslation('settings')
  return (
    <SettingsShell title={t('nav.areas.settings')} nav={WORKSPACE_NAV} onRefresh={mailEnabled && canManage ? () => policy.refetch() : undefined}>
      {!mailEnabled ? (
        <SettingsCard title={t('mail.sending.title')}>
          <Note>{t('mail.mailOffNote')}</Note>
        </SettingsCard>
      ) : !canManage ? (
        <SettingsCard title={t('mail.sending.title')}>
          <Note>{t('mail.managersOnly')}</Note>
        </SettingsCard>
      ) : (
        <>
          <PausedAlert />
          <SendLimitsCard />
        </>
      )}
    </SettingsShell>
  )
}

function PausedAlert() {
  const { t } = useTranslation('settings')
  const policy = useSendPolicy(true)
  if (!policy.data?.paused_at) return null
  return (
    <Callout
      destructive
      title={t('mail.sending.pausedTitle')}
      description={`${policy.data.pause_reason ? `${policy.data.pause_reason} ` : ''}${t('mail.sending.pausedSince', { since: since(policy.data.paused_at) })}`}
    />
  )
}

function SendLimitsCard() {
  const { t } = useTranslation('settings')
  const policy = useSendPolicy(true)
  const cloud = useBillingEnabled()
  return (
    <SettingsCard
      title={t('mail.sending.limitsTitle')}
      description={cloud ? t('mail.sending.limitsCloud') : t('mail.sending.limitsSelfHosted')}
      flush
    >
      {policy.isPending ? (
        <SettingsRow first>
          <Note loading>{t('mail.sending.limitsLoading')}</Note>
        </SettingsRow>
      ) : null}
      {policy.isError ? (
        <SettingsRow first>
          <Note error>{mailProblem(policy.error, t('mail.sending.limitsLoadFailed'))}</Note>

        </SettingsRow>
      ) : null}
      {policy.data && policy.data.shared_domains === 0 ? (
        <SettingsRow first>
          <Note>{t('mail.sending.noLimits')}</Note>
        </SettingsRow>
      ) : null}
      {policy.data && policy.data.shared_domains > 0 ? <PolicyRows policy={policy.data} /> : null}
    </SettingsCard>
  )
}

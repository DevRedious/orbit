import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import type { MailCertificate, MailCertificateMethod } from '@orbit/api/generated/types.gen'
import { InfoTip } from '@/components/common/InfoTip'
import { SettingsCard } from '@/components/common/SettingsCard'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { useCancelMailCertificateOrder, useStartMailCertificate, useVerifyMailCertificate } from '@/features/mail/api/mutations'
import { useMailCertificate } from '@/features/mail/api/queries'
import { SettingsRow } from '@/features/settings/components/SettingsParts'
import { CopyButton } from '@/features/settings/pages/mail/MailDomainRecords'
import { dateTime, mailProblem } from '@/features/settings/pages/mail/mailSettingsLib'
import { i18n } from '@/i18n'

function Row({ label, tip, children }: { label: string; tip?: string; children: ReactNode }) {
  return (
    <SettingsRow>
      <span className="flex min-w-0 flex-1 items-center gap-1.5 text-[0.8125rem] font-medium text-foreground">
        {label}
        {tip ? <InfoTip text={tip} /> : null}
      </span>
      <span className="min-w-0 text-right text-[0.8125rem] break-words text-muted-foreground">{children}</span>
    </SettingsRow>
  )
}

/**
 * **Certificate**: the SMTP listener's certificate for `STARTTLS`. Orbit gets one from Let's Encrypt for the mail
 * hostname: an HTTP check through the reverse proxy first, a TXT record as the fallback. Files from
 * `ORBIT_MAIL_TLS_CERT` / `ORBIT_MAIL_TLS_KEY` win and make this card read only.
 */
export function MailCertificateCard() {
  const { t } = useTranslation('admin')
  const certificate = useMailCertificate()
  const description = t('mail.certificate.description')
  if (certificate.isPending) return <SettingsCard title={t('mail.certificate.title')} description={description}><p role="status" className="m-0 text-[0.8125rem]">{t('mail.certificate.loading')}</p></SettingsCard>
  if (certificate.isError) {
    return (
      <SettingsCard title={t('mail.certificate.title')} description={description}>
        <p role="alert" className="m-0 text-[0.8125rem]">{mailProblem(certificate.error, t('mail.certificate.loadFailed'))} <Button variant="ghost" onClick={() => void certificate.refetch()}>{t('retry')}</Button></p>
      </SettingsCard>
    )
  }
  return <CertificateBody certificate={certificate.data} description={description} />
}

const requestCallbacks = {
  onSuccess: (next: MailCertificate) => {
    if (next.last_error) toast.error(i18n.t('admin:mail.certificate.failedSeeCard'))
    else if (next.pending?.method === 'dns') toast(i18n.t('admin:mail.certificate.addRecord'))
    else toast(i18n.t('admin:mail.certificate.loaded'))
  },
  onError: (error: unknown) => toast.error(mailProblem(error, i18n.t('admin:mail.certificate.requestFailed'))),
}

/**
 * The Health dialog's shortcut to the card's HTTP request. Hidden when the files from the environment win, when
 * there is no hostname, or while a DNS request waits for its TXT record (the card shows that step).
 */
export function GetCertificateButton() {
  const { t } = useTranslation('admin')
  const certificate = useMailCertificate()
  const start = useStartMailCertificate()
  const data = certificate.data
  if (!data || data.source === 'environment' || !data.hostname || data.pending?.method === 'dns') return null
  return (
    <Button type="button" size="sm" variant="outline" disabled={start.isPending} onClick={() => start.mutate('http', requestCallbacks)}>
      {start.isPending ? <><Spinner /> {t('mail.certificate.getting')}</> : data.active ? t('mail.certificate.renew') : t('mail.certificate.get')}
    </Button>
  )
}

function CertificateBody({ certificate, description }: { certificate: MailCertificate; description: string }) {
  const { t } = useTranslation('admin')
  const start = useStartMailCertificate()
  const verify = useVerifyMailCertificate()
  const cancel = useCancelMailCertificateOrder()
  const busy = start.isPending || verify.isPending || cancel.isPending
  const { active, pending, hostname } = certificate
  const fromEnvironment = certificate.source === 'environment'
  const request = (method: MailCertificateMethod) => start.mutate(method, requestCallbacks)
  const actions = fromEnvironment || !hostname || pending?.method === 'dns' ? null : (
    <>
      <Button type="button" variant="outline" disabled={busy} onClick={() => request('dns')}>{t('mail.certificate.useDns')}</Button>
      <Button type="button" disabled={busy} onClick={() => request('http')}>
        {start.isPending && start.variables === 'http' ? <><Spinner /> {t('mail.certificate.getting')}</> : active ? t('mail.certificate.renew') : t('mail.certificate.get')}
      </Button>
    </>
  )

  return (
    <SettingsCard title={t('mail.certificate.title')} description={description} actions={actions} flush>
      <div className="flex flex-col divide-y">
        {fromEnvironment ? (
          <SettingsRow>
            <p className="m-0 text-[0.8125rem] text-muted-foreground">
              {t('mail.certificate.fromEnvironment')}
            </p>
          </SettingsRow>
        ) : !hostname ? (
          <SettingsRow>
            <p className="m-0 text-[0.8125rem] text-muted-foreground">{t('mail.certificate.noHostname')}</p>
          </SettingsRow>
        ) : null}
        {active ? (
          <>
            <Row label={t('mail.certificate.names')}>
              {active.names.join(', ')}
              {active.covers_hostname ? null : <Badge variant="destructive" className="ml-2">{t('mail.certificate.notHostname', { hostname: hostname ?? '' })}</Badge>}
            </Row>
            <Row label={t('mail.certificate.expires')}>{dateTime(active.not_after)}</Row>
            {active.method ? (
              <Row label={t('mail.certificate.checkedWith')} tip={t('mail.certificate.checkedWithHint')}>
                {active.issued_at
                  ? t('mail.certificate.methodAt', { method: t(`mail.certificate.methods.${active.method}`), date: dateTime(active.issued_at) })
                  : t(`mail.certificate.methods.${active.method}`)}
              </Row>
            ) : null}
            {certificate.renew_after ? <Row label={t('mail.certificate.renewsAfter')}>{dateTime(certificate.renew_after)}</Row> : null}
          </>
        ) : !fromEnvironment && hostname ? (
          <SettingsRow>
            <p className="m-0 text-[0.8125rem] text-muted-foreground">
              {t('mail.certificate.none')}
              <InfoTip text={t('mail.certificate.noneHint', { hostname })} />
            </p>
          </SettingsRow>
        ) : null}
        {pending?.method === 'dns' && pending.dns_name && pending.dns_value ? (
          <DnsStep
            name={pending.dns_name}
            value={pending.dns_value}
            busy={busy}
            verifying={verify.isPending}
            onVerify={() => verify.mutate(undefined, {
              onSuccess: (next) => (next.last_error ? toast.error(i18n.t('admin:mail.certificate.failedSeeError')) : toast(i18n.t('admin:mail.certificate.loaded'))),
              onError: (error) => toast.error(mailProblem(error, i18n.t('admin:mail.certificate.verifyFailed'))),
            })}
            onCancel={() => cancel.mutate(undefined, { onError: (error) => toast.error(mailProblem(error, i18n.t('admin:mail.certificate.cancelFailed'))) })}
          />
        ) : null}
        {pending?.method === 'http' && !start.isPending ? (
          <SettingsRow><p role="status" className="m-0 text-[0.8125rem] text-muted-foreground">{t('mail.certificate.httpPending', { hostname: hostname ?? '' })}</p></SettingsRow>
        ) : null}
        {certificate.last_error ? (
          <SettingsRow>
            <div className="flex min-w-0 flex-1 flex-col gap-1 text-[0.8125rem]">
              <p role="alert" className="m-0 text-destructive">
                {certificate.last_attempt_at
                  ? t('mail.certificate.lastFailedAt', { date: dateTime(certificate.last_attempt_at), error: certificate.last_error })
                  : t('mail.certificate.lastFailed', { error: certificate.last_error })}
              </p>
              <p className="m-0 text-muted-foreground">{t('mail.certificate.lastFailedFix', { hostname: hostname ?? '' })}</p>
            </div>
          </SettingsRow>
        ) : null}
      </div>
    </SettingsCard>
  )
}

function DnsStep({ name, value, busy, verifying, onVerify, onCancel }: {
  name: string
  value: string
  busy: boolean
  verifying: boolean
  onVerify: () => void
  onCancel: () => void
}) {
  const { t } = useTranslation('admin')
  return (
    <div className="flex flex-col gap-3 px-4 py-3 text-[0.8125rem]" data-slot="certificate-dns-step">
      <p className="m-0 text-foreground">
        {t('mail.certificate.dns.step')}
        <InfoTip text={t('mail.certificate.dns.stepHint')} />
      </p>
      <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1">
        <dt className="text-muted-foreground">{t('mail.certificate.dns.name')}</dt>
        <dd className="m-0 font-mono text-xs break-all">{name}</dd>
        <dd className="m-0"><CopyButton text={name} label={t('mail.certificate.dns.name')} /></dd>
        <dt className="text-muted-foreground">{t('mail.certificate.dns.type')}</dt>
        <dd className="m-0 font-mono text-xs">TXT</dd>
        <dd className="m-0" />
        <dt className="text-muted-foreground">{t('mail.certificate.dns.value')}</dt>
        <dd className="m-0 font-mono text-xs break-all">{value}</dd>
        <dd className="m-0"><CopyButton text={value} label={t('mail.certificate.dns.value')} /></dd>
      </dl>
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={busy} onClick={onVerify}>{verifying ? <><Spinner /> {t('mail.certificate.dns.verifying')}</> : t('mail.certificate.dns.verify')}</Button>
        <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>{t('cancel')}</Button>
      </div>
    </div>
  )
}

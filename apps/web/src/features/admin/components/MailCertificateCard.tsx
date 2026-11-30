import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import type { MailCertificate, MailCertificateMethod } from '@orbit/api/generated/types.gen'
import { confirmAction } from '@/components/common/confirmAction'
import { InfoTip } from '@/components/common/InfoTip'
import { Modal } from '@/components/common/Modal'
import { SettingsCard } from '@/components/common/SettingsCard'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogFooter } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import {
  useCancelMailCertificateOrder,
  useClearMailDnsProvider,
  useSetMailDnsProvider,
  useStartMailCertificate,
  useVerifyMailCertificate,
} from '@/features/mail/api/mutations'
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
 * hostname: with a connected Cloudflare token, through a TXT record that Orbit adds itself; else an HTTP check
 * through the reverse proxy, with a TXT record the admin adds as the fallback. Files from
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
    else if (next.pending && next.dns_provider) toast(i18n.t('admin:mail.certificate.cloudflareChecking'))
    else if (next.pending?.method === 'dns') toast(i18n.t('admin:mail.certificate.addRecord'))
    else toast(i18n.t('admin:mail.certificate.loaded'))
  },
  onError: (error: unknown) => toast.error(mailProblem(error, i18n.t('admin:mail.certificate.requestFailed'))),
}

/**
 * The Health dialog's shortcut to the card's request: through Cloudflare when it is connected, else the HTTP check.
 * Hidden when the files from the environment win, when there is no hostname, or while a DNS request runs (the card
 * shows that step).
 */
export function GetCertificateButton() {
  const { t } = useTranslation('admin')
  const certificate = useMailCertificate()
  const start = useStartMailCertificate()
  const data = certificate.data
  if (!data || data.source === 'environment' || !data.hostname || data.pending?.method === 'dns') return null
  return (
    <Button type="button" size="sm" variant="outline" disabled={start.isPending} onClick={() => start.mutate(data.dns_provider ? 'dns' : 'http', requestCallbacks)}>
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
  const { active, pending, hostname, dns_provider: provider } = certificate
  const fromEnvironment = certificate.source === 'environment'
  const request = (method: MailCertificateMethod) => start.mutate(method, requestCallbacks)
  const primary: MailCertificateMethod = provider ? 'dns' : 'http'
  const actions = fromEnvironment || !hostname || pending?.method === 'dns' ? null : (
    <>
      {provider ? null : <Button type="button" variant="outline" disabled={busy} onClick={() => request('dns')}>{t('mail.certificate.useDns')}</Button>}
      <Button type="button" disabled={busy} onClick={() => request(primary)}>
        {start.isPending && start.variables === primary ? <><Spinner /> {t('mail.certificate.getting')}</> : active ? t('mail.certificate.renew') : t('mail.certificate.get')}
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
        {!fromEnvironment && hostname ? <DnsProviderRow certificate={certificate} /> : null}
        {pending?.method === 'dns' && provider && !start.isPending ? (
          <SettingsRow><p role="status" className="m-0 text-[0.8125rem] text-muted-foreground">{t('mail.certificate.cloudflarePending', { hostname: hostname ?? '' })}</p></SettingsRow>
        ) : null}
        {pending?.method === 'dns' && !provider && pending.dns_name && pending.dns_value ? (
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
              <p className="m-0 text-muted-foreground">
                {provider ? t('mail.certificate.lastFailedFixCloudflare') : t('mail.certificate.lastFailedFix', { hostname: hostname ?? '' })}
              </p>
            </div>
          </SettingsRow>
        ) : null}
      </div>
    </SettingsCard>
  )
}

/** Cloudflare: connect a token (the dialog) or remove it. */
function DnsProviderRow({ certificate }: { certificate: MailCertificate }) {
  const { t } = useTranslation('admin')
  const clear = useClearMailDnsProvider()
  const [connecting, setConnecting] = useState(false)
  const provider = certificate.dns_provider
  const remove = async () => {
    const confirmed = await confirmAction({
      title: t('mail.certificate.dnsProvider.removeTitle'),
      description: t('mail.certificate.dnsProvider.removeDescription'),
      confirmLabel: t('mail.certificate.dnsProvider.remove'),
      danger: true,
    })
    if (!confirmed) return
    clear.mutate(undefined, {
      onSuccess: () => toast(i18n.t('admin:mail.certificate.dnsProvider.removed')),
      onError: (error) => toast.error(mailProblem(error, i18n.t('admin:mail.certificate.dnsProvider.removeFailed'))),
    })
  }
  return (
    <Row label={t('mail.certificate.dnsProvider.label')} tip={t('mail.certificate.dnsProvider.hint')}>
      {provider ? (
        <span className="inline-flex items-center gap-2">
          {t('mail.certificate.dnsProvider.connected', { zone: provider.zone_name ?? provider.zone_id })}
          <Button type="button" size="sm" variant="ghost" disabled={clear.isPending} onClick={() => void remove()}>{t('mail.certificate.dnsProvider.remove')}</Button>
        </span>
      ) : (
        <Button type="button" size="sm" variant="outline" onClick={() => setConnecting(true)}>{t('mail.certificate.dnsProvider.connect')}</Button>
      )}
      {connecting ? <CloudflareDialog onClose={() => setConnecting(false)} /> : null}
    </Row>
  )
}

function CloudflareDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('admin')
  const ids = useId()
  const save = useSetMailDnsProvider()
  const [zoneId, setZoneId] = useState('')
  const [token, setToken] = useState('')
  const ready = zoneId.trim() !== '' && token.trim() !== ''

  function submit(event: FormEvent) {
    event.preventDefault()
    if (save.isPending || !ready) return
    save.mutate(
      { provider: 'cloudflare', zone_id: zoneId.trim(), api_token: token.trim() },
      { onSuccess: () => { toast(i18n.t('admin:mail.certificate.cloudflare.connected')); onClose() } },
    )
  }

  return (
    <Modal
      title={t('mail.certificate.cloudflare.title')}
      description={t('mail.certificate.cloudflare.description')}
      onClose={onClose}
      dismissible={!save.isPending}
    >
      <form className="grid gap-4" onSubmit={submit}>
        <Field>
          <FieldLabel htmlFor={`${ids}-zone`}>
            {t('mail.certificate.cloudflare.zoneId')}
            <InfoTip text={t('mail.certificate.cloudflare.zoneIdHint')} />
          </FieldLabel>
          <Input id={`${ids}-zone`} autoComplete="off" spellCheck={false} placeholder={t('mail.certificate.cloudflare.zoneIdPlaceholder')} value={zoneId} onChange={(event) => setZoneId(event.target.value)} />
        </Field>
        <Field>
          <FieldLabel htmlFor={`${ids}-token`}>
            {t('mail.certificate.cloudflare.token')}
            <InfoTip text={t('mail.certificate.cloudflare.tokenHint')} />
          </FieldLabel>
          <Input id={`${ids}-token`} type="password" autoComplete="off" value={token} onChange={(event) => setToken(event.target.value)} />
        </Field>
        <a className="text-[0.8125rem] underline" href="https://dash.cloudflare.com/profile/api-tokens" target="_blank" rel="noreferrer">{t('mail.certificate.cloudflare.openTokens')}</a>
        {save.error ? <p role="alert" className="m-0 text-sm text-destructive">{mailProblem(save.error, t('mail.certificate.cloudflare.failed'))}</p> : null}
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>{t('mail.certificate.cloudflare.cancel')}</DialogClose>
          <Button type="submit" disabled={save.isPending || !ready}>{save.isPending ? <><Spinner /> {t('mail.certificate.cloudflare.checking')}</> : t('mail.certificate.cloudflare.connect')}</Button>
        </DialogFooter>
      </form>
    </Modal>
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

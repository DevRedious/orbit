import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { CloseCircle, InfoCircle, TickCircle, Warning } from 'reicon-react'
import type { MailAdmin, PtrStatus } from '@orbit/api/generated/types.gen'
import { confirmAction } from '@/components/common/confirmAction'
import { InfoTip } from '@/components/common/InfoTip'
import { SettingsCard } from '@/components/common/SettingsCard'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Switch } from '@/components/ui/switch'
import { useSetAdminMail, useSetMailHostname } from '@/features/mail/api/mutations'
import { useAdminMail, useMailProviders } from '@/features/mail/api/queries'
import { SettingsRow } from '@/features/settings/components/SettingsParts'
import { dateTime, mailProblem } from '@/features/settings/pages/mail/mailSettingsLib'
import { GetCertificateButton, MailCertificateCard } from '@/features/admin/components/MailCertificateCard'
import { MailTestCard } from '@/features/admin/components/MailTestCard'
import { MailConnections } from '@/features/settings/pages/mail/MailProvidersPage'
import { i18n } from '@/i18n'

type HealthState = 'ok' | 'warning' | 'error' | 'info'

interface HealthItem {
  label: string
  state: HealthState
  detail: ReactNode
  /** What to do about it; shown when the item is not OK. */
  fix?: ReactNode
  /** A button that fixes it from the dialog; shown when the item is not OK. */
  action?: ReactNode
}

const STATE_ICONS: Record<HealthState, typeof TickCircle> = { ok: TickCircle, warning: Warning, error: CloseCircle, info: InfoCircle }
const STATE_ICON_COLORS = 'text-muted-foreground group-data-[state=error]:text-destructive group-data-[state=ok]:text-emerald-600 group-data-[state=warning]:text-amber-600 dark:group-data-[state=ok]:text-emerald-400 dark:group-data-[state=warning]:text-amber-400'

/**
 * Admin → Mail → Server: the switches with the health button, the host name, the certificate and a test message. The
 * providers are on Admin → Mail → Providers, the send limits on the Limits page.
 */
export function AdminMailPage() {
  const { t } = useTranslation('admin')
  const admin = useAdminMail()
  const providers = useMailProviders('instance')
  const hasProviders = (providers.data?.providers.length ?? 0) > 0
  if (admin.isPending) return <SettingsCard title={t('mail.title')}><p role="status">{t('mail.loading')}</p></SettingsCard>
  if (admin.isError) {
    return <SettingsCard title={t('mail.title')}><p role="alert">{mailProblem(admin.error, t('mail.loadFailed'))} <Button variant="ghost" onClick={() => void admin.refetch()}>{t('retry')}</Button></p></SettingsCard>
  }
  return (
    <>
      <DomainsCard
        admin={admin.data}
        health={<HealthButton admin={admin.data} hasProviders={hasProviders} refreshing={admin.isFetching} onRefresh={() => void admin.refetch()} />}
      />
      {admin.data.enabled ? <MailCertificateCard /> : null}
      <MailTestCard admin={admin.data} hasProviders={hasProviders} />
    </>
  )
}

/** Admin → Mail → Providers: the server's incoming providers and outgoing routes, which every workspace can use. */
export function AdminMailProvidersPage() {
  const admin = useAdminMail()
  // the host name fills the SPF of a direct route; the list itself does not wait for it
  return <MailConnections scope="instance" hostname={admin.data?.hostname} />
}

function DomainsCard({ admin, health }: { admin: MailAdmin; health: ReactNode }) {
  const { t } = useTranslation('admin')
  const save = useSetAdminMail()
  const enabled = admin.mail_enabled
  const toggle = (
    <Button
      type="button"
      variant={enabled ? 'outline' : 'default'}
      disabled={save.isPending}
      onClick={async () => {
        const confirmed = await confirmAction(enabled
          ? {
              title: t('mail.disableTitle'),
              description: t('mail.disableDescription'),
              confirmLabel: t('mail.disable'),
              danger: true,
            }
          : {
              title: t('mail.enableTitle'),
              description: t('mail.enableDescription'),
              confirmLabel: t('mail.enable'),
            })
        if (!confirmed) return
        save.mutate({ mail_enabled: !enabled }, {
          onSuccess: () => toast(enabled ? i18n.t('admin:mail.turnedOff') : i18n.t('admin:mail.turnedOn')),
          onError: (error) => toast.error(mailProblem(error, i18n.t('admin:mail.saveFailed'))),
        })
      }}
    >
      {enabled ? t('mail.disable') : t('mail.enable')}
    </Button>
  )
  return (
    <SettingsCard
      title={t('mail.title')}
      description={t('mail.description')}
      actions={<div className="flex items-center gap-2">{health}{toggle}</div>}
      flush
    >
      <div className="flex flex-col divide-y">
        <SettingsRow className="flex-nowrap">
          <span className="flex min-w-0 flex-1 items-center gap-1.5 text-[0.8125rem] font-medium text-foreground">
            {t('mail.workspaceProviders')}
            <InfoTip text={t('mail.workspaceProvidersHint')} />
          </span>
          <Switch
            aria-label={t('mail.workspaceProviders')}
            checked={admin.workspace_providers_enabled}
            disabled={save.isPending}
            onCheckedChange={(checked: boolean) => save.mutate({ workspace_providers_enabled: checked }, {
              onSuccess: () => toast(checked ? i18n.t('admin:mail.workspaceProviders') : i18n.t('admin:mail.workspaceProvidersOff')),
              onError: (error) => toast.error(mailProblem(error, i18n.t('admin:mail.saveFailed'))),
            })}
          />
        </SettingsRow>
        <MailHostnameRow admin={admin} />
        <SettingsRow>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-[0.8125rem]">
            <span className="font-medium text-foreground">{t('mail.mode')}</span>
            <span className="text-xs text-muted-foreground">
              {admin.mode === 'relay'
                ? t('mail.relayHint')
                : t('mail.directHint')}
            </span>
          </div>
          <Badge variant="outline">{admin.mode === 'relay' ? t('mail.relay') : t('mail.direct')}</Badge>
        </SettingsRow>
      </div>
    </SettingsCard>
  )
}

function MailHostnameRow({ admin }: { admin: MailAdmin }) {
  const { t } = useTranslation('admin')
  const save = useSetMailHostname()
  const [draft, setDraft] = useState(admin.hostname ?? '')
  const fromEnvironment = admin.hostname_source === 'environment'
  const value = draft.trim().toLowerCase()
  const changed = value !== (admin.hostname ?? '')
  const submit = async () => {
    if (admin.hostname) {
      const confirmed = await confirmAction({
        title: value ? t('mail.hostnameChangeTitle', { hostname: value }) : t('mail.hostnameRemoveTitle'),
        description: t('mail.hostnameChangeDescription'),
        confirmLabel: value ? t('mail.hostnameChange') : t('mail.hostnameRemove'),
        danger: true,
      })
      if (!confirmed) return
    }
    save.mutate(value || null, {
      onSuccess: (certificate) => {
        setDraft(certificate.hostname ?? '')
        toast(certificate.hostname ? i18n.t('admin:mail.hostnameSaved', { hostname: certificate.hostname }) : i18n.t('admin:mail.hostnameRemoved'))
      },
      onError: (error) => toast.error(mailProblem(error, i18n.t('admin:mail.hostnameSaveFailed'))),
    })
  }
  return (
    <SettingsRow>
      <span className="flex min-w-0 flex-1 items-center gap-1.5 text-[0.8125rem] font-medium text-foreground">
        {t('mail.hostname')}
        <InfoTip text={fromEnvironment ? t('mail.hostnameFromEnvironment', { help: t('mail.hostnameHint') }) : t('mail.hostnameHint')} />
      </span>
      {fromEnvironment
        ? <code className="font-mono text-[0.8125rem]">{admin.hostname}</code>
        : (
            <form
              className="flex items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault()
                void submit()
              }}
            >
              <Input
                aria-label={t('mail.hostname')}
                className="h-8 w-56 font-mono text-[0.8125rem]"
                placeholder="mx.example.com"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                disabled={save.isPending}
              />
              <Button type="submit" size="sm" variant="outline" disabled={!changed || save.isPending}>{t('mail.hostnameSave')}</Button>
            </form>
          )}
    </SettingsRow>
  )
}

function ptrItem(ptr: PtrStatus, mailHostname: string | null | undefined): HealthItem {
  // As the template strings showed it before: a missing name reads "null" rather than nothing.
  const hostname = String(mailHostname)
  const label = i18n.t('admin:mail.health.ptr.label')
  const addresses = ptr.addresses
    .map((address) => i18n.t('admin:mail.health.ptr.address', { ip: address.ip, names: address.names.join(', ') || i18n.t('admin:mail.health.ptr.noPtr') }))
    .join('; ')
  switch (ptr.status) {
    case 'ok':
      return { label, state: 'ok', detail: i18n.t('admin:mail.health.ptr.ok', { hostname, addresses }) }
    case 'mismatch':
      return { label, state: 'warning', detail: addresses, fix: i18n.t('admin:mail.health.ptr.mismatchFix', { hostname }) }
    case 'no_address':
      return { label, state: 'error', detail: i18n.t('admin:mail.health.ptr.noAddress', { hostname }), fix: i18n.t('admin:mail.health.ptr.noAddressFix', { hostname }) }
    case 'unknown':
      return { label, state: 'warning', detail: i18n.t('admin:mail.health.ptr.unknown'), fix: i18n.t('admin:mail.health.ptr.unknownFix') }
    case 'no_hostname':
      return { label, state: 'error', detail: i18n.t('admin:mail.health.ptr.noHostname'), fix: i18n.t('admin:mail.health.ptr.noHostnameFix') }
  }
}

function healthItems(admin: MailAdmin, hasProviders: boolean): HealthItem[] {
  // only directly sent mail leaves from this server's address, so only then do receivers check its PTR
  const ptr = admin.direct_sending ? ptrItem(admin.ptr, admin.hostname) : null
  if (!admin.enabled && hasProviders) {
    return [{
      label: i18n.t('admin:mail.health.server.label'),
      state: 'info',
      detail: i18n.t('admin:mail.health.server.providers'),
    }, ...(ptr ? [ptr] : [])]
  }
  if (!admin.enabled) {
    return [{
      label: i18n.t('admin:mail.health.server.label'),
      state: 'info',
      detail: i18n.t('admin:mail.health.server.off'),
      fix: i18n.t('admin:mail.health.server.offFix'),
    }, ...(ptr ? [ptr] : [])]
  }
  const { listener } = admin
  const items: HealthItem[] = [
    listener.running
      ? { label: i18n.t('admin:mail.health.listener.label'), state: 'ok', detail: i18n.t('admin:mail.health.listener.running', { address: listener.address ?? i18n.t('admin:mail.health.listener.itsPort') }) }
      : { label: i18n.t('admin:mail.health.listener.label'), state: 'error', detail: i18n.t('admin:mail.health.listener.stopped'), fix: i18n.t('admin:mail.health.listener.stoppedFix') },
  ]
  if (!admin.hostname) {
    items.push({ label: i18n.t('admin:mail.health.hostname.label'), state: 'error', detail: i18n.t('admin:mail.health.hostname.missing'), fix: i18n.t('admin:mail.health.hostname.missingFix') })
  }
  const cert = listener.cert
  const certificate = i18n.t('admin:mail.health.certificate.label')
  const hostname = String(admin.hostname)
  if (!cert) {
    items.push(admin.mode === 'direct'
      ? { label: certificate, state: 'error', detail: i18n.t('admin:mail.health.certificate.missing'), fix: i18n.t('admin:mail.health.certificate.missingFix'), action: <GetCertificateButton /> }
      : { label: certificate, state: 'info', detail: i18n.t('admin:mail.health.certificate.relay'), fix: i18n.t('admin:mail.health.certificate.relayFix'), action: <GetCertificateButton /> })
  } else if (!cert.covers_hostname) {
    items.push({ label: certificate, state: 'error', detail: i18n.t('admin:mail.health.certificate.wrongName', { names: cert.names.join(', '), hostname }), fix: i18n.t('admin:mail.health.certificate.wrongNameFix', { hostname }), action: <GetCertificateButton /> })
  } else if (cert.expires_soon) {
    items.push({ label: certificate, state: 'warning', detail: i18n.t('admin:mail.health.certificate.expiresSoon', { date: dateTime(cert.expires_at) }), fix: i18n.t('admin:mail.health.certificate.expiresSoonFix'), action: <GetCertificateButton /> })
  } else {
    items.push({ label: certificate, state: 'ok', detail: i18n.t('admin:mail.health.certificate.ok', { hostname, date: dateTime(cert.expires_at) }) })
  }
  const client = i18n.t('admin:mail.health.client.label')
  if (listener.bridge_peers > 0) {
    items.push({
      label: client,
      state: 'error',
      detail: i18n.t('admin:mail.health.client.bridge', { count: listener.bridge_peers }),
      fix: i18n.t('admin:mail.health.client.bridgeFix'),
    })
  } else if (listener.loopback_peers > 0) {
    items.push({
      label: client,
      state: 'error',
      detail: i18n.t('admin:mail.health.client.loopback', { count: listener.loopback_peers }),
      fix: i18n.t('admin:mail.health.client.loopbackFix'),
    })
  } else if (listener.last_peer_ip) {
    items.push({ label: client, state: 'ok', detail: i18n.t('admin:mail.health.client.last', { ip: listener.last_peer_ip }) })
  } else {
    items.push({ label: client, state: 'info', detail: i18n.t('admin:mail.health.client.none'), fix: i18n.t('admin:mail.health.client.noneFix') })
  }
  items.push(ptr ?? { label: i18n.t('admin:mail.health.ptr.label'), state: 'info', detail: i18n.t('admin:mail.health.ptr.notNeeded') })
  return items
}

const STATE_ORDER: HealthState[] = ['error', 'warning', 'info', 'ok']

/** The header button shows the worst state; the dialog lists every check. */
function HealthButton({ admin, hasProviders, refreshing, onRefresh }: { admin: MailAdmin; hasProviders: boolean; refreshing: boolean; onRefresh: () => void }) {
  const { t } = useTranslation('admin')
  const items = healthItems(admin, hasProviders)
  const worst = STATE_ORDER.find((state) => items.some((item) => item.state === state)) ?? 'ok'
  const WorstIcon = STATE_ICONS[worst]
  return (
    <Dialog>
      <DialogTrigger render={<Button type="button" variant="outline" data-state={worst} className="group" />}>
        <WorstIcon aria-hidden className={STATE_ICON_COLORS} />
        {t('mail.health.title')}
        <span className="sr-only">: {t(`mail.states.${worst}`)}</span>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('mail.health.title')}</DialogTitle>
          <DialogDescription>{t('mail.health.description')}</DialogDescription>
        </DialogHeader>
        <ul className="-mx-4 my-0 flex list-none flex-col divide-y border-t p-0">
          {items.map((item) => {
            const Icon = STATE_ICONS[item.state]
            return (
              <li key={item.label} data-slot="health-item" data-state={item.state} className="group flex items-start gap-3 px-4 py-3">
                <Icon aria-hidden className={`mt-0.5 size-4.5 shrink-0 ${STATE_ICON_COLORS}`} />
                <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-[0.8125rem]">
                  <span className="font-medium text-foreground">
                    {item.label}
                    <span className="sr-only">: {t(`mail.states.${item.state}`)}</span>
                  </span>
                  <span className="text-xs break-words text-muted-foreground">{item.detail}</span>
                  {item.fix && item.state !== 'ok' ? <span className="text-xs text-foreground">{item.fix}</span> : null}
                  {item.action && item.state !== 'ok' ? <div className="mt-1.5">{item.action}</div> : null}
                </div>
              </li>
            )
          })}
        </ul>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={refreshing} onClick={onRefresh}>{refreshing ? t('mail.health.checking') : t('mail.health.checkAgain')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

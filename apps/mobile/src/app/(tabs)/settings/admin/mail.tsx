import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import type { MailAuthResult, MailCertificateMethod } from '@orbit/api/generated/types.gen'
import { CopyButton } from '../../../../components/settings/mail/DomainRecords'
import { ProviderConnections } from '../../../../components/settings/mail/ProviderConnections'
import { ConfirmDialog, Dialog, type ConfirmRequest } from '../../../../components/settings/Dialog'
import { AdminShell, Badge, type BadgeTone, Note, OptionHint, OptionText, Select, SettingsCard, SettingsRow, Toggle } from '../../../../components/settings/Shell'
import { healthItems, type HealthState, type MailAdmin, type MailCertificate, type MailTestAddress, type MailTestResult, STATE_WORDS, worstState } from '../../../../data/admin-mail-api'
import { timeOfDay } from '../../../../data/format'
import { dateTime, mailProblem } from '../../../../data/mail-settings'
import { useAdminMail, useCertificateWrites, useCreateTestAddress, useMailCertificate, useSetAdminMail, useTestAddress } from '../../../../hooks/admin-mail'
import { useMailProviders, useMailSendRoutes } from '../../../../hooks/mail-domains'
import { presenceColors, useTheme } from '../../../../theme'
import { Button, Icon, type IconName, LabelTip, Spinner, Text } from '../../../../ui'

/** A result line under a card's rows: the web shows these as toasts. */
type Notice = { text: string; error?: boolean } | null

const STATE_ICONS: Record<HealthState, IconName> = { ok: 'checkCircle', warning: 'warning', error: 'closeCircle', info: 'infoCircle' }

function useStateColor() {
  const { colors } = useTheme()
  return (state: HealthState) => ({ ok: presenceColors.online, warning: presenceColors.idle, error: colors.destructive, info: colors.mutedForeground })[state]
}

/**
 * The web's Admin → Mail: the switches with the health button, the certificate, receiving and sending (providers and
 * routes) and a test message. The send limits are on the Limits page.
 */
export default function AdminMailScreen() {
  const { t } = useTranslation('admin')
  const admin = useAdminMail()
  const providers = useMailProviders('instance')
  const routes = useMailSendRoutes('instance')
  const hasProviders = (providers.data?.providers.length ?? 0) > 0
  return (
    <AdminShell onRefresh={() => Promise.all([admin.refetch(), providers.refetch(), routes.refetch()])}>
      {admin.isPending ? <SettingsCard title={t('mail.title')}><Note loading>{t('mail.loading')}</Note></SettingsCard> : null}
      {admin.isError ? (
        <SettingsCard title={t('mail.title')}>
          <View className="flex-row flex-wrap items-center gap-2">
            <Note error>{mailProblem(admin.error, t('mail.loadFailed'))}</Note>
            <Button label={t('retry')} variant="ghost" onPress={() => void admin.refetch()} />
          </View>
        </SettingsCard>
      ) : null}
      {admin.data ? (
        <>
          <DomainsCard admin={admin.data} hasProviders={hasProviders} refreshing={admin.isFetching} onRefresh={() => void admin.refetch()} />
          {admin.data.enabled ? <CertificateCard /> : null}
          <ProviderConnections scope="instance" hostname={admin.data.hostname} />
          <TestCard admin={admin.data} hasProviders={hasProviders} />
        </>
      ) : null}
    </AdminShell>
  )
}

function DomainsCard({ admin, hasProviders, refreshing, onRefresh }: { admin: MailAdmin; hasProviders: boolean; refreshing: boolean; onRefresh: () => void }) {
  const { t } = useTranslation('admin')
  const save = useSetAdminMail()
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const [notice, setNotice] = useState<Notice>(null)
  const enabled = admin.mail_enabled
  const saveSwitch = (body: Parameters<typeof save.mutate>[0], done: string) => {
    setNotice(null)
    save.mutate(body, {
      onSuccess: () => setNotice({ text: done }),
      onError: (error) => setNotice({ text: mailProblem(error, t('mail.saveFailed')), error: true }),
    })
  }
  const toggle = () =>
    setConfirm(enabled
      ? {
          title: t('mail.disableTitle'),
          description: t('mail.disableDescription'),
          confirmLabel: t('mail.disable'),
          danger: true,
          onConfirm: () => saveSwitch({ mail_enabled: false }, t('mail.turnedOff')),
        }
      : {
          title: t('mail.enableTitle'),
          description: t('mail.enableDescription'),
          confirmLabel: t('mail.enable'),
          onConfirm: () => saveSwitch({ mail_enabled: true }, t('mail.turnedOn')),
        })

  return (
    <SettingsCard
      title={t('mail.title')}
      description={t('mail.description')}
      actions={
        <>
          <HealthButton admin={admin} hasProviders={hasProviders} refreshing={refreshing} onRefresh={onRefresh} />
          <Button label={enabled ? t('mail.disable') : t('mail.enable')} variant={enabled ? 'outline' : 'primary'} disabled={save.isPending} onPress={toggle} />
        </>
      }
      flush
    >
      <SettingsRow first>
        <OptionText
          title={t('mail.workspaceProviders')}
          help={t('mail.workspaceProvidersHint')}
        />
        <Toggle
          label={t('mail.workspaceProviders')}
          value={admin.workspace_providers_enabled}
          disabled={save.isPending}
          onChange={(checked) => saveSwitch({ workspace_providers_enabled: checked }, checked ? t('mail.workspaceProviders') : t('mail.workspaceProvidersOff'))}
        />
      </SettingsRow>
      <SettingsRow>
        <View className="flex-1 min-w-0">
          <LabelTip
            label={t('mail.hostname')}
            text={t('mail.hostnameHint')}
            className="font-noto-medium text-[13px]"
          />
        </View>
        <Text selectable className="shrink font-mono text-[13px]">{admin.hostname ?? t('mail.hostnameNotSet')}</Text>
      </SettingsRow>
      <SettingsRow>
        <OptionText title={t('mail.mode')}>
          <OptionHint>{admin.mode === 'relay' ? t('mail.relayHint') : t('mail.directHint')}</OptionHint>
        </OptionText>
        <Badge label={admin.mode === 'relay' ? t('mail.relay') : t('mail.direct')} tone="outline" />
      </SettingsRow>
      {notice ? <SettingsRow><Note error={notice.error}>{notice.text}</Note></SettingsRow> : null}
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </SettingsCard>
  )
}

/** The header button shows the worst state; the dialog lists every check. */
function HealthButton({ admin, hasProviders, refreshing, onRefresh }: { admin: MailAdmin; hasProviders: boolean; refreshing: boolean; onRefresh: () => void }) {
  const { t } = useTranslation(['admin', 'common'])
  const stateColor = useStateColor()
  const [open, setOpen] = useState(false)
  const items = healthItems(admin, hasProviders)
  const worst = worstState(items)
  return (
    <>
      <Button label={t('mail.health.title')} icon={STATE_ICONS[worst]} variant={worst === 'error' ? 'destructive' : 'outline'} onPress={() => setOpen(true)} />
      <Dialog
        visible={open}
        title={t('mail.health.title')}
        description={t('mail.health.description')}
        onClose={() => setOpen(false)}
        footer={
          <>
            <Button label={refreshing ? t('mail.health.checking') : t('mail.health.checkAgain')} variant="outline" disabled={refreshing} onPress={onRefresh} />
            <Button label={t('common:close')} onPress={() => setOpen(false)} />
          </>
        }
      >
        <View className="border-t border-border">
          {items.map((item) => (
            <View key={item.label} accessibilityLabel={t('mail.mobile.healthItem', { label: item.label, state: STATE_WORDS[item.state] })} className="flex-row items-start gap-3 border-b border-border py-3">
              <View className="mt-0.5">
                <Icon name={STATE_ICONS[item.state]} size={18} color={stateColor(item.state)} />
              </View>
              <View className="flex-1 min-w-0 gap-0.5">
                <Text className="font-noto-medium text-[13px]">{item.label}</Text>
                <Text className="text-[12px] leading-[17px] text-muted-foreground">{item.detail}</Text>
                {item.fix && item.state !== 'ok' ? <Text className="text-[12px] leading-[17px] text-foreground">{item.fix}</Text> : null}
                {item.getsCertificate && item.state !== 'ok' ? <GetCertificateButton /> : null}
              </View>
            </View>
          ))}
        </View>
      </Dialog>
    </>
  )
}

/**
 * The Health dialog's shortcut to the card's HTTP request. Hidden when the files from the environment win, when there
 * is no hostname, or while a DNS request waits for its TXT record (the card shows that step).
 */
function GetCertificateButton() {
  const { t } = useTranslation('admin')
  const certificate = useMailCertificate()
  const { start } = useCertificateWrites()
  const [notice, setNotice] = useState<Notice>(null)
  const data = certificate.data
  if (!data || data.source === 'environment' || !data.hostname || data.pending?.method === 'dns') return null
  const request = () => {
    setNotice(null)
    start.mutate('http', {
      onSuccess: (next) => setNotice(next.last_error ? { text: t('mail.certificate.failedSeeCard'), error: true } : { text: t('mail.certificate.loaded') }),
      onError: (error) => setNotice({ text: mailProblem(error, t('mail.certificate.requestFailed')), error: true }),
    })
  }
  return (
    <View className="mt-1.5 items-start gap-1.5">
      <Button
        label={start.isPending ? t('mail.certificate.getting') : data.active ? t('mail.certificate.renew') : t('mail.certificate.get')}
        size="sm"
        variant="outline"
        loading={start.isPending}
        disabled={start.isPending}
        onPress={request}
      />
      {notice ? <Note error={notice.error}>{notice.text}</Note> : null}
    </View>
  )
}

/**
 * **Certificate**: Orbit gets one from Let's Encrypt for the mail hostname, with an HTTP check first and a TXT record
 * as the fallback. Files from `ORBIT_MAIL_TLS_CERT` / `ORBIT_MAIL_TLS_KEY` win and make this card read only.
 */
function CertificateCard() {
  const { t } = useTranslation('admin')
  const certificate = useMailCertificate()
  if (certificate.isPending) return <SettingsCard title={t('mail.certificate.title')} description={t('mail.certificate.description')}><Note loading>{t('mail.certificate.loading')}</Note></SettingsCard>
  if (certificate.isError) {
    return (
      <SettingsCard title={t('mail.certificate.title')} description={t('mail.certificate.description')}>
        <View className="flex-row flex-wrap items-center gap-2">
          <Note error>{mailProblem(certificate.error, t('mail.certificate.loadFailed'))}</Note>
          <Button label={t('retry')} variant="ghost" onPress={() => void certificate.refetch()} />
        </View>
      </SettingsCard>
    )
  }
  return <CertificateBody certificate={certificate.data} />
}

function CertRow({ label, tip, children, first = false }: { label: string; tip?: string; children: ReactNode; first?: boolean }) {
  return (
    <SettingsRow first={first}>
      <View className="flex-1 min-w-0">
        {tip ? <LabelTip label={label} text={tip} className="font-noto-medium text-[13px]" /> : <Text className="font-noto-medium text-[13px]">{label}</Text>}
      </View>
      <View className="shrink items-end">{children}</View>
    </SettingsRow>
  )
}

function CertificateBody({ certificate }: { certificate: MailCertificate }) {
  const { t } = useTranslation('admin')
  const { start, verify, cancel } = useCertificateWrites()
  const [notice, setNotice] = useState<Notice>(null)
  const busy = start.isPending || verify.isPending || cancel.isPending
  const { active, pending, hostname } = certificate
  const fromEnvironment = certificate.source === 'environment'
  const failed = (fallback: string) => (error: unknown) => setNotice({ text: mailProblem(error, fallback), error: true })
  const loaded = (next: MailCertificate) => setNotice(next.last_error ? { text: t('mail.certificate.failedSeeError'), error: true } : { text: t('mail.certificate.loaded') })
  const request = (method: MailCertificateMethod) => {
    setNotice(null)
    start.mutate(method, {
      onSuccess: (next) => (next.last_error || next.pending?.method !== 'dns' ? loaded(next) : setNotice({ text: t('mail.certificate.addRecord') })),
      onError: failed(t('mail.certificate.requestFailed')),
    })
  }
  const actions = fromEnvironment || !hostname || pending?.method === 'dns' ? undefined : (
    <>
      <Button label={t('mail.certificate.useDns')} variant="outline" disabled={busy} onPress={() => request('dns')} />
      <Button
        label={start.isPending && start.variables === 'http' ? t('mail.certificate.getting') : active ? t('mail.certificate.renew') : t('mail.certificate.get')}
        loading={start.isPending && start.variables === 'http'}
        disabled={busy}
        onPress={() => request('http')}
      />
    </>
  )
  const muted = 'text-[13px] leading-[19px] text-muted-foreground'

  return (
    <SettingsCard title={t('mail.certificate.title')} description={t('mail.certificate.description')} actions={actions} flush>
      <>
        {fromEnvironment ? (
          <SettingsRow first>
            <Text className={`flex-1 ${muted}`}>{t('mail.certificate.fromEnvironment')}</Text>
          </SettingsRow>
        ) : !hostname ? (
          <SettingsRow first>
            <Text className={`flex-1 ${muted}`}>{t('mail.certificate.noHostname')}</Text>
          </SettingsRow>
        ) : null}
        {active ? (
          <>
            <CertRow label={t('mail.certificate.names')} first={!fromEnvironment && !!hostname}>
              <Text className={`text-right ${muted}`}>{active.names.join(', ')}</Text>
              {active.covers_hostname ? null : <Badge label={t('mail.certificate.notHostname', { hostname: hostname ?? '' })} tone="destructive" />}
            </CertRow>
            <CertRow label={t('mail.certificate.expires')}><Text className={`text-right ${muted}`}>{dateTime(active.not_after)}</Text></CertRow>
            {active.method ? (
              <CertRow label={t('mail.certificate.checkedWith')} tip={t('mail.certificate.checkedWithHint')}>
                <Text className={`text-right ${muted}`}>
                  {active.issued_at
                    ? t('mail.certificate.methodAt', { method: t(`mail.certificate.methods.${active.method}`), date: dateTime(active.issued_at) })
                    : t(`mail.certificate.methods.${active.method}`)}
                </Text>
              </CertRow>
            ) : null}
            {certificate.renew_after ? <CertRow label={t('mail.certificate.renewsAfter')}><Text className={`text-right ${muted}`}>{dateTime(certificate.renew_after)}</Text></CertRow> : null}
          </>
        ) : !fromEnvironment && hostname ? (
          <SettingsRow first>
            <View className="flex-1 min-w-0">
              <LabelTip
                label={t('mail.certificate.none')}
                text={t('mail.certificate.noneHint', { hostname: hostname ?? '' })}
                className={muted}
              />
            </View>
          </SettingsRow>
        ) : null}
        {pending?.method === 'dns' && pending.dns_name && pending.dns_value ? (
          <DnsStep
            name={pending.dns_name}
            value={pending.dns_value}
            busy={busy}
            verifying={verify.isPending}
            onVerify={() => {
              setNotice(null)
              verify.mutate(undefined, { onSuccess: loaded, onError: failed(t('mail.certificate.verifyFailed')) })
            }}
            onCancel={() => {
              setNotice(null)
              cancel.mutate(undefined, { onError: failed(t('mail.certificate.cancelFailed')) })
            }}
          />
        ) : null}
        {pending?.method === 'http' && !start.isPending ? (
          <SettingsRow><Text accessibilityRole="text" className={`flex-1 ${muted}`}>{t('mail.certificate.httpPending', { hostname: hostname ?? '' })}</Text></SettingsRow>
        ) : null}
        {certificate.last_error ? (
          <SettingsRow>
            <View className="flex-1 min-w-0 gap-1">
              <Text accessibilityRole="alert" className="text-[13px] leading-[19px] text-destructive">
                {certificate.last_attempt_at
                  ? t('mail.certificate.lastFailedAt', { date: dateTime(certificate.last_attempt_at), error: certificate.last_error })
                  : t('mail.certificate.lastFailed', { error: certificate.last_error })}
              </Text>
              <Text className={muted}>{t('mail.certificate.lastFailedFix', { hostname: hostname ?? '' })}</Text>
            </View>
          </SettingsRow>
        ) : null}
        {notice ? <SettingsRow><Note error={notice.error}>{notice.text}</Note></SettingsRow> : null}
      </>
    </SettingsCard>
  )
}

function DnsStep({ name, value, busy, verifying, onVerify, onCancel }: { name: string; value: string; busy: boolean; verifying: boolean; onVerify: () => void; onCancel: () => void }) {
  const { t } = useTranslation('admin')
  return (
    <View className="gap-3 border-t border-border px-4 py-3">
      <LabelTip
        label={t('mail.certificate.dns.step')}
        text={t('mail.certificate.dns.stepHint')}
        className="text-[13px] leading-[19px] text-foreground"
      />
      <View className="gap-1">
        <RecordLine label={t('mail.certificate.dns.name')} value={name} copy />
        <RecordLine label={t('mail.certificate.dns.type')} value="TXT" />
        <RecordLine label={t('mail.certificate.dns.value')} value={value} copy />
      </View>
      <View className="flex-row flex-wrap gap-2">
        <Button label={verifying ? t('mail.certificate.dns.verifying') : t('mail.certificate.dns.verify')} loading={verifying} disabled={busy} onPress={onVerify} />
        <Button label={t('cancel')} variant="outline" disabled={busy} onPress={onCancel} />
      </View>
    </View>
  )
}

function RecordLine({ label, value, copy = false }: { label: string; value: string; copy?: boolean }) {
  return (
    <View className="min-h-7 flex-row items-center gap-3">
      <Text className="w-12 text-[13px] text-muted-foreground">{label}</Text>
      <Text selectable className="flex-1 font-mono text-[12px]">{value}</Text>
      {copy ? <CopyButton text={value} label={label} /> : <View className="size-7" />}
    </View>
  )
}

const RESULT_TONES: Partial<Record<MailAuthResult, BadgeTone>> = { pass: 'secondary', fail: 'destructive', permerror: 'destructive' }

/**
 * **Test message**: a one-time address `check-…@<verified domain>`, valid for an hour. Mail sent to it from outside
 * proves MX, port 25, TLS and the checks; the card asks for the result every 3 s until it arrives or expires.
 */
function TestCard({ admin, hasProviders }: { admin: MailAdmin; hasProviders: boolean }) {
  const { t } = useTranslation('admin')
  const create = useCreateTestAddress()
  const [domainId, setDomainId] = useState(admin.test_domains[0]?.id ?? '')
  const [test, setTest] = useState<MailTestAddress | null>(null)
  const result = useTestAddress(test?.id)
  const options = admin.test_domains.map((domain) => ({ value: domain.id, label: domain.name }))
  const chosen = options.some((option) => option.value === domainId) ? domainId : (options[0]?.value ?? '')
  // mail from a provider reaches the test address too, so the listener is needed only without one
  const unavailable = !admin.enabled && !hasProviders
    ? t('mail.test.mailOff')
    : options.length === 0
      ? t('mail.test.noDomain')
      : null

  return (
    <SettingsCard
      title={t('mail.test.title')}
      description={t('mail.test.description')}
      flush
    >
      <View className="gap-2 px-4 py-3">
        {unavailable ? <Note>{unavailable}</Note> : (
          <>
            <Select label={t('mail.test.domain')} value={chosen} options={options} onChange={setDomainId} />
            <View className="flex-row">
              <Button
                label={create.isPending ? t('mail.test.making') : test ? t('mail.test.again') : t('mail.test.make')}
                disabled={!chosen || create.isPending}
                onPress={() => create.mutate(chosen, { onSuccess: setTest })}
              />
            </View>
            {create.isError ? <Note error>{mailProblem(create.error, t('mail.test.makeFailed'))}</Note> : null}
          </>
        )}
      </View>
      {test ? <TestResult test={test} result={result.data} failed={result.isError} /> : null}
    </SettingsCard>
  )
}

function TestResult({ test, result, failed }: { test: MailTestAddress; result: MailTestResult | undefined; failed: boolean }) {
  const { t } = useTranslation('admin')
  const status = result?.status ?? 'waiting'
  const okText = useTheme().scheme === 'dark' ? 'text-emerald-400' : 'text-emerald-700'
  return (
    <View className="gap-3 border-t border-border px-4 py-3">
      <View className="flex-row flex-wrap items-center gap-2">
        <Text selectable className="font-mono text-[13px]">{test.address}</Text>
        <CopyButton text={test.address} label={t('mail.test.address')} />
        <Text className="text-[12px] text-muted-foreground">{t('mail.test.validUntil', { time: timeOfDay(test.expires_at) })}</Text>
      </View>
      {status === 'waiting' ? (
        <View className="flex-row items-center gap-2">
          {failed ? null : <Spinner />}
          <Note>{failed ? t('mail.test.readFailed') : t('mail.test.waiting')}</Note>
        </View>
      ) : null}
      {status === 'expired' ? <Note>{t('mail.test.expired')}</Note> : null}
      {status === 'received' && result ? (
        <View className="gap-2">
          <Text className={`font-noto-medium text-[13px] ${okText}`}>{result.received_at ? t('mail.test.arrivedAt', { date: dateTime(result.received_at) }) : t('mail.test.arrived')}</Text>
          <View className="gap-1">
            <ResultLine label={t('mail.test.clientAddress')} value={result.peer_ip ?? t('mail.test.unknown')} mono />
            <ResultLine label="HELO" value={result.helo ?? '—'} mono />
            <ResultLine label={t('mail.test.sender')} value={result.mail_from ?? '<>'} mono />
            <ResultLine label="TLS" value={result.tls ? `${result.tls.version} (${result.tls.cipher})` : t('mail.test.noTls')} />
          </View>
          {result.auth ? (
            <View className="flex-row flex-wrap items-center gap-1.5">
              <Badge label={`SPF: ${result.auth.spf}`} tone={RESULT_TONES[result.auth.spf] ?? 'outline'} />
              <Badge label={`DKIM: ${result.auth.dkim}`} tone={RESULT_TONES[result.auth.dkim] ?? 'outline'} />
              <Badge label={`DMARC: ${result.auth.dmarc}`} tone={RESULT_TONES[result.auth.dmarc] ?? 'outline'} />
              {result.auth.aligned_domain ? <Text className="text-[12px] text-muted-foreground">{t('mail.test.aligned', { domain: result.auth.aligned_domain })}</Text> : null}
            </View>
          ) : <Text className="text-[12px] text-muted-foreground">{t('mail.test.noAuth')}</Text>}
        </View>
      ) : null}
    </View>
  )
}

function ResultLine({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <View className="flex-row gap-4">
      <Text className="w-28 text-[12px] text-muted-foreground">{label}</Text>
      <Text selectable className={`flex-1 text-[12px] ${mono ? 'font-mono' : ''}`}>{value}</Text>
    </View>
  )
}

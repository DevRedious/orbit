/** One mail domain on Settings → Mail → Domains (the web's `DomainCard`): its setup steps, Check DNS, catch-all, on/off, remove. */
import { useQueryClient } from '@tanstack/react-query'
import * as Clipboard from 'expo-clipboard'
import { router } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { AppState, Pressable, Share, View } from 'react-native'

import { shortDate } from '../../../data/format'
import { dnsHost, firstOpenStep, type SetupStep, setupSteps, type StepKey, zoneFile, zoneOf } from '../../../data/mail-domain-setup'
import { mailDomainKeys, type MailDomain, type MailMailbox, type MailProviderView, type MailSendRouteList } from '../../../data/mail-domains-api'
import { dateTime, domainHealth, isSendRouteKind, mailProblem, routeLabel, routeRecordsNote, since, spfHint } from '../../../data/mail-settings'
import { useDomainWrites, useMailDomain } from '../../../hooks/mail-domains'
import { i18n } from '../../../i18n'
import { useOrbit } from '../../../orbit-context'
import { presenceColors, useTheme } from '../../../theme'
import { Button, Icon, LabelTip, Text } from '../../../ui'
import { ActionSheet, ConfirmDialog, type ConfirmRequest } from '../Dialog'
import { Badge, Note, Select, Toggle } from '../Shell'
import { SetupStepRow, StepNote } from './DomainRecords'
import { DomainRouteRow, DomainSendRouteRow } from './DomainRoute'

/** **Check DNS** reads the domain this often until the check job has run, for at most `CHECK_WAIT_MS`. */
const CHECK_POLL_MS = 2000
const CHECK_WAIT_MS = 30_000
/** Coming back to the app checks the DNS again, at most this often. */
const AUTO_CHECK_GAP_MS = 30_000
const NO_CATCH_ALL = 'none'

const openUrl = (url: string) => void WebBrowser.openBrowserAsync(url).catch(() => undefined)

export function DomainCard({ listed, mailboxes, providers, sendRoutes, defaultOpen, justAdded }: { listed: MailDomain; mailboxes: MailMailbox[]; providers: MailProviderView[]; sendRoutes: MailSendRouteList | null; defaultOpen: boolean; justAdded: boolean }) {
  const { t } = useTranslation(['settings', 'common'])
  const { colors } = useTheme()
  const queryClient = useQueryClient()
  const { workspaceId } = useOrbit()
  const { check, setCatchAll, setEnabled, remove, rotate } = useDomainWrites()
  const [open, setOpen] = useState(defaultOpen)
  const [menu, setMenu] = useState(false)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const [showHint, setShowHint] = useState(false)
  // the web's toasts: the last result, shown in the card
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null)
  const notify = (text: string, error = false) => setNotice({ text, error })
  /** While a check runs: when it was asked for, the `checked_at` before it, when to stop waiting, and whether it was an automatic one. */
  const [checking, setChecking] = useState<{ startedAt: number; checkedAt: string | null; until: number; quiet: boolean } | null>(null)
  // polls until `checked_at` changes or the wait ends; a copy cached by an earlier check does not count
  const detail = useMailDomain(checking ? listed.id : null, (data, updatedAt) =>
    checking && Date.now() < checking.until && !(data && updatedAt > checking.startedAt && data.checked_at !== checking.checkedAt) ? CHECK_POLL_MS : false,
  )
  const fresh = checking && detail.data && detail.dataUpdatedAt > checking.startedAt ? detail.data : null
  const domain = fresh ?? listed
  const waiting = checking !== null && !(fresh && fresh.checked_at !== checking.checkedAt)
  const steps = setupSteps(domain)
  const unfinished = firstOpenStep(steps)
  /** Something left for the user: a blocked step waits for the server admin, not for the DNS. */
  const actionable = steps.some((step) => step.state !== 'done' && step.state !== 'blocked')
  /** The steps the user opened or closed; the others follow the state (the first unfinished one is open). */
  const [toggled, setToggled] = useState<Partial<Record<StepKey, boolean>>>({})
  const stepOpen = (key: StepKey) => toggled[key] ?? key === unfinished

  // just added (the list may show the domain before the page knows it was added): open it
  const [wasAdded, setWasAdded] = useState(justAdded)
  if (justAdded && !wasAdded) {
    setWasAdded(true)
    setOpen(true)
  }

  useEffect(() => {
    if (!checking) return
    if (!waiting) {
      // the card shows the result at once; the list reads it again
      void queryClient.invalidateQueries({ queryKey: mailDomainKeys.domains(workspaceId), exact: true })
      return
    }
    const timer = setTimeout(
      () => {
        setChecking(null)
        if (!checking.quiet) notify(t('mail.domains.dnsNoAnswer'))
      },
      Math.max(0, checking.until - Date.now()),
    )
    return () => clearTimeout(timer)
  }, [checking, waiting, queryClient, workspaceId, t])

  function checkNow(quiet = false) {
    check.mutate(domain.id, {
      onSuccess: () => setChecking({ startedAt: Date.now(), checkedAt: domain.checked_at ?? null, until: Date.now() + CHECK_WAIT_MS, quiet }),
      onError: (error) => {
        if (!quiet) notify(mailProblem(error, t('mail.domains.checkFailed')), true)
      },
    })
  }

  // Back from the DNS panel (the app comes to the front): check again, at most every AUTO_CHECK_GAP_MS, while a step is not done.
  const lastAutoCheck = useRef(0)
  const autoCheck = useEffectEvent(() => {
    if (check.isPending || waiting || Date.now() - lastAutoCheck.current < AUTO_CHECK_GAP_MS) return
    lastAutoCheck.current = Date.now()
    checkNow(true)
  })
  useEffect(() => {
    if (!open || !actionable || domain.status === 'disabled') return
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') autoCheck()
    })
    return () => subscription.remove()
  }, [open, actionable, domain.status])

  function removeDomain() {
    if (domain.address_count > 0) {
      setConfirm({
        title: t('mail.domains.hasAddressesTitle', { name: domain.name }),
        description: t('mail.domains.hasAddressesDescription', { count: domain.address_count }),
        confirmLabel: t('mail.domains.goToMailboxes'),
        onConfirm: () => router.push('/settings/mail/mailboxes'),
      })
      return
    }
    setConfirm({
      title: t('mail.domains.removeTitle', { name: domain.name }),
      description: t('mail.domains.removeDescription'),
      confirmLabel: t('common:remove'),
      danger: true,
      onConfirm: () => remove.mutate(domain.id, { onError: (error) => notify(mailProblem(error, t('mail.domains.removeFailed')), true) }),
    })
  }

  function rotateKey() {
    setConfirm({
      title: t('mail.domains.rotateTitle', { name: domain.name }),
      description: t('mail.domains.rotateDescription'),
      confirmLabel: t('mail.domains.rotateConfirm'),
      onConfirm: () =>
        rotate.mutate(domain.id, {
          onSuccess: () => {
            setToggled((value) => ({ ...value, send: true }))
            notify(t('mail.domains.rotated'))
          },
          onError: (error) => notify(mailProblem(error, t('mail.domains.rotateFailed')), true),
        }),
    })
  }

  function copyZoneFile() {
    Clipboard.setStringAsync(zoneFile(domain)).then(
      (done) => (done ? notify(t('mail.domains.zoneCopied')) : notify(t('mail.domains.zoneCopyFailed'), true)),
      () => notify(t('mail.domains.zoneCopyFailed'), true),
    )
  }

  /** The web downloads `<domain>.zone`; a phone shares the text (to Files, mail, a note…). */
  const shareZoneFile = () => void Share.share({ message: zoneFile(domain), title: `${domain.name}.zone` }).catch(() => undefined)

  const health = domainHealth(domain)
  const zone = zoneOf(domain)
  const checked = Boolean(domain.checked_at)
  const host = dnsHost(domain.nameservers)
  const verify = domain.records.find((record) => record.kind === 'verify')
  const sendKind = domain.send_route && isSendRouteKind(domain.send_route.kind) ? domain.send_route.kind : null
  const routeNote = sendKind ? routeRecordsNote(sendKind, domain.name) : null
  const spf = sendKind && sendKind !== 'direct' ? spfHint(sendKind, null) : null
  const catchAllOptions = [
    { value: NO_CATCH_ALL, label: t('mail.domains.noCatchAll') },
    ...mailboxes.map((mailbox) => ({ value: mailbox.id, label: t('mail.domains.mailboxOption', { name: mailbox.name, address: mailbox.addresses[0]?.address ?? t('mail.domains.noAddress') }) })),
  ]
  const disabled = domain.status === 'disabled'

  /** What each step shows above its records. */
  const extras: Partial<Record<StepKey, ReactNode>> = {
    receive: providers.length > 0 || domain.provider ? <DomainRouteRow domain={domain} providers={providers} notify={notify} /> : null,
    send: domain.send_route ? (
      routeNote ? <StepNote>{routeNote}</StepNote> : null
    ) : (
      <StepNote>{t('mail.domains.noSendRoute')}</StepNote>
    ),
    inbox: spf ? (
      <StepNote>
        <Trans t={t} i18nKey="mail.domains.spfIncludes" values={{ spf, route: routeLabel(domain.send_route?.kind ?? '') }} components={{ code: <Text className="font-mono text-[12px] text-muted-foreground" /> }} />
      </StepNote>
    ) : null,
  }
  const blocked: Partial<Record<StepKey, ReactNode>> = {
    receive: (
      <StepNote>
        <Trans t={t} i18nKey={providers.length > 0 ? 'mail.domains.noMailHostOrProvider' : 'mail.domains.noMailHost'} components={{ code: <Text className="font-mono text-[12px] text-muted-foreground" /> }} />
      </StepNote>
    ),
    send: <StepNote>{t('mail.domains.noDkimTap')}</StepNote>,
  }

  return (
    <View className="rounded-lg bg-card shadow-[0_0_0_1px_var(--color-border)]">
      <View className="min-h-12 flex-row items-center gap-2 pr-3">
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen((value) => !value)} className="min-h-12 min-w-0 flex-1 flex-row items-center gap-2 py-2 pl-3 active:bg-muted/40">
          <Icon name={open ? 'chevronDown' : 'chevronRight'} size={16} color={colors.mutedForeground} />
          <View className="min-w-0 flex-1 gap-1">
            <Text numberOfLines={1} className="font-noto-medium text-[14px] text-foreground">
              {domain.name}
            </Text>
            {actionable && !disabled ? <StepDots steps={steps.filter((step) => step.state !== 'blocked')} /> : null}
          </View>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={t('mail.domains.healthAria', { label: health.label, hint: health.hint })} onPress={() => setShowHint((value) => !value)}>
          <Badge label={health.label} tone={health.variant} />
        </Pressable>
        <Toggle
          label={t('mail.domains.mailOnAria', { domain: domain.name })}
          value={!disabled}
          disabled={setEnabled.isPending}
          onChange={(enabled) => setEnabled.mutate({ domainId: domain.id, enabled }, { onError: (error) => notify(mailProblem(error, t('mail.domains.changeFailed')), true) })}
        />
      </View>
      {/* the web shows the badge's hint on hover */}
      {showHint ? <Text className="px-4 pb-2 text-[12px] leading-[17px] text-muted-foreground">{health.hint}</Text> : null}
      {open ? (
        <View className="overflow-hidden rounded-b-lg border-t border-border bg-background">
          <View className="gap-2 px-4 py-2.5">
            {host ? (
              <View className="flex-row flex-wrap items-center gap-x-2 gap-y-0.5">
                <Text className="text-[12px] text-muted-foreground">
                  <Trans t={t} i18nKey="mail.domains.dnsAt" values={{ host: host.name }} components={{ host: <Text className="font-noto-medium text-[12px] text-foreground" /> }} />
                </Text>
                {host.url ? (
                  <Pressable accessibilityRole="link" onPress={() => openUrl(host.url ?? '')} className="flex-row items-center gap-0.5">
                    <Text className="font-noto-medium text-[12px] text-primary">{t('mail.domains.openDns')}</Text>
                    <Icon name="arrowUpRight" size={12} color={colors.primary} />
                  </Pressable>
                ) : null}
              </View>
            ) : (
              <Text className="text-[12px] text-muted-foreground">{t('mail.domains.addRecordsWhere', { zone })}</Text>
            )}
            <View className="flex-row items-center gap-1.5">
              <Button label={waiting ? t('mail.domains.checking') : t('mail.domains.checkDns')} icon="refresh" size="sm" variant={actionable ? 'primary' : 'outline'} loading={waiting} disabled={check.isPending || waiting} onPress={() => checkNow()} />
              <Button label={t('mail.domains.more')} icon="more" size="sm" variant="ghost" onPress={() => setMenu(true)} />
            </View>
          </View>
          {notice ? (
            <View accessibilityLiveRegion="polite" className="border-t border-border px-4 py-2">
              <Note error={notice.error}>{notice.text}</Note>
            </View>
          ) : null}
          {domain.status === 'suspended' ? (
            <View className="border-t border-border p-3">
              <View className="gap-1 rounded-lg border border-destructive/40 bg-destructive/5 p-3">
                <View className="flex-row items-center gap-1.5">
                  <Icon name="danger" size={16} color={colors.destructive} />
                  <Text className="font-noto-medium text-[13px] text-destructive">{t('mail.domains.verificationGone')}</Text>
                </View>
                <Text className="text-[12px] leading-[17px] text-destructive/90">
                  {verify?.status.status === 'wrong' ? t('mail.domains.txtWrong', { name: verify.name }) : t('mail.domains.txtMissing', { name: verify?.name ?? `_orbit-verify.${domain.name}` })}
                  {domain.grace_ends_at ? t('mail.domains.graceUntil', { domain: domain.name, date: dateTime(domain.grace_ends_at) }) : null}
                  {t('mail.domains.publishAgainTap')}
                </Text>
              </View>
            </View>
          ) : null}
          <View accessibilityLabel={t('mail.domains.setupAria', { name: domain.name })} className="border-t border-border">
            {steps.map((step, index) => (
              <SetupStepRow
                key={step.key}
                first={index === 0}
                step={step}
                index={index}
                open={stepOpen(step.key)}
                onToggle={() => setToggled((value) => ({ ...value, [step.key]: !stepOpen(step.key) }))}
                zone={zone}
                checked={checked}
                extra={extras[step.key]}
                blocked={step.state === 'blocked' ? blocked[step.key] : undefined}
              />
            ))}
          </View>
          <View className="flex-row items-center gap-2 border-t border-border px-4 py-2">
            <View className="min-w-0 flex-1">
              <LabelTip
                label={statusText(domain)}
                className="text-[12px] leading-[17px] text-muted-foreground"
                text={t('mail.domains.checkScheduleApp')}
              />
            </View>
          </View>
          {sendRoutes && sendRoutes.routes.length > 0 ? <DomainSendRouteRow domain={domain} routes={sendRoutes} notify={notify} /> : null}
          <View className="gap-1.5 border-t border-border px-4 py-3">
            <LabelTip label={t('mail.domains.catchAll')} className="font-noto-medium text-[13px] text-foreground" text={t('mail.domains.catchAllHint', { domain: domain.name })} />
            <Select
              label={t('mail.domains.catchAllAria', { domain: domain.name })}
              value={domain.catch_all_mailbox_id ?? NO_CATCH_ALL}
              options={catchAllOptions}
              disabled={setCatchAll.isPending}
              onChange={(value) =>
                setCatchAll.mutate(
                  { domainId: domain.id, mailboxId: value === NO_CATCH_ALL ? null : value },
                  { onSuccess: () => notify(t('mail.domains.catchAllSaved')), onError: (error) => notify(mailProblem(error, t('mail.domains.catchAllFailed')), true) },
                )
              }
            />
          </View>
        </View>
      ) : null}
      <ActionSheet
        visible={menu}
        title={domain.name}
        onClose={() => setMenu(false)}
        actions={[
          { label: t('mail.domains.copyZone'), icon: 'copy', onPress: copyZoneFile },
          { label: t('mail.domains.shareZone'), icon: 'documentDownload', onPress: shareZoneFile },
          {
            label: domain.dkim_rotating ? t('mail.domains.rotateWaiting') : t('mail.domains.rotate'),
            icon: 'refresh2',
            disabled: !domain.records.some((record) => record.kind === 'dkim') || domain.dkim_rotating || rotate.isPending,
            onPress: rotateKey,
          },
          { label: t('mail.domains.remove'), icon: 'trash', destructive: true, disabled: remove.isPending, onPress: removeDomain },
        ]}
      />
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </View>
  )
}

/** One dot for each step the user can do: filled when done. Shown while one is left. */
function StepDots({ steps }: { steps: SetupStep[] }) {
  const { t } = useTranslation('settings')
  const { colors } = useTheme()
  const done = steps.filter((step) => step.state === 'done').length
  return (
    <View className="flex-row items-center gap-2">
      <Text className="text-[12px] text-muted-foreground">{t('mail.domains.stepsDone', { count: done, total: steps.length })}</Text>
      <View className="flex-row gap-1">
        {steps.map((step) => (
          <View
            key={step.key}
            className={`size-1.5 rounded-full ${step.state === 'done' || step.state === 'problem' ? '' : 'bg-muted-foreground/30'}`}
            style={step.state === 'done' ? { backgroundColor: presenceColors.online } : step.state === 'problem' ? { backgroundColor: colors.destructive } : undefined}
          />
        ))}
      </View>
    </View>
  )
}

function statusText(domain: MailDomain): string {
  const checked = domain.checked_at ? i18n.t('settings:mail.domains.checkedSince', { since: since(domain.checked_at) }) : i18n.t('settings:mail.domains.notChecked')
  switch (domain.status) {
    case 'pending':
      return checked
    case 'verified':
      return domain.verified_at
        ? i18n.t('settings:mail.domains.statusVerifiedSince', { date: shortDate(domain.verified_at), count: domain.address_count, checked })
        : i18n.t('settings:mail.domains.statusVerified', { count: domain.address_count, checked })
    case 'suspended':
      return i18n.t('settings:mail.domains.statusSuspended', { checked })
    case 'disabled':
      return i18n.t('settings:mail.domains.statusDisabled')
  }
}


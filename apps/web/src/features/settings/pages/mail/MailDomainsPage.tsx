import { useEffect, useEffectEvent, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Trans, useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { ArrowRight, ChevronRight, Copy, Danger, DocumentDownload, Global, More, Refresh, Refresh2, Trash } from 'reicon-react'
import { cn } from 'cn'
import type { MailDomain, MailMailbox, MailProviderView, MailSendRouteList } from '@orbit/api/generated/types.gen'
import { confirmAction } from '@/components/common/confirmAction'
import { EmptyState } from '@/components/common/EmptyState'
import { InfoTip } from '@/components/common/InfoTip'
import { SettingsCard } from '@/components/common/SettingsCard'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { mailKeys } from '@/features/mail/api/keys'
import { useCheckDomain, useCreateDomain, useDeleteDomain, useRotateDkim, useSetCatchAll, useSetDomainEnabled } from '@/features/mail/api/mutations'
import { useMailboxes, useMailDomain, useMailDomains, useMailProviders, useSendRoutes } from '@/features/mail/api/queries'
import { SettingsRow } from '@/features/settings/components/SettingsParts'
import { saveBlob } from '@/features/docs/pageExport'
import { useCan } from '@/features/workspaces/permissions'
import { useWorkspace } from '@/features/workspaces/workspaceContext'
import { writeClipboard } from '@/lib/clipboard'
import { shortDate } from '@/lib/format'
import { DomainRouteRow, DomainSendRouteRow, RouteSelect } from './DomainRoute'
import { dnsHost, firstOpenStep, setupSteps, zoneFile, zoneOf, type SetupStep, type StepKey } from './domainSetup'
import { SetupStepRow, StepNote } from './MailDomainRecords'
import { dateTime, DIRECT, domainHealth, isMailDisabled, isSendRouteKind, mailProblem, routeLabel, routeRecordsNote, since, spfHint } from './mailSettingsLib'

/** **Check now** reads the domain this often until the check job has run, for at most `CHECK_WAIT_MS`. */
const CHECK_POLL_MS = 2000
const CHECK_WAIT_MS = 30_000
/** Coming back to the page checks the DNS again, at most this often. */
const AUTO_CHECK_GAP_MS = 30_000
const NO_CATCH_ALL = 'none'

/** Shown to members without `mail.manage`; the server refuses them too. */
export function MailManagersOnly({ title }: { title: string }) {
  const { t } = useTranslation('settings')
  return <SettingsCard title={title}><p className="m-0 text-muted-foreground">{t('mail.managersOnly')}</p></SettingsCard>
}

/** The workspace's mail domains: add one, publish its records, check them, catch-all, turn mail off, remove. */
export function MailDomainsPage() {
  const { t } = useTranslation('settings')
  if (!useCan('mail.manage')) return <MailManagersOnly title={t('mail.domains.title')} />
  return <MailDomains />
}

function MailDomains() {
  const { t } = useTranslation('settings')
  const domains = useMailDomains()
  const mailboxes = useMailboxes()
  const providerList = useMailProviders('workspace')
  const providers = providerList.data?.providers ?? []
  const sendRoutes = useSendRoutes('workspace')
  const create = useCreateDomain()
  const [name, setName] = useState('')
  const [route, setRoute] = useState(DIRECT)
  /** The domain added last: its card opens and scrolls into view. */
  const [added, setAdded] = useState<string | null>(null)
  /** The server said the instance switch is off; it stays shown until the page is opened again. */
  const [disabled, setDisabled] = useState(false)

  function submit(event: FormEvent) {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed || create.isPending) return
    create.mutate({ name: trimmed, providerId: route === DIRECT ? null : route }, {
      onSuccess: (domain) => { setName(''); setAdded(domain.id); toast(t('mail.domains.added', { name: domain.name })) },
      onError: (error) => { if (isMailDisabled(error)) setDisabled(true) },
    })
  }

  return (
    <>
      {disabled ? (
        <Alert>
          <Danger />
          <AlertTitle>{t('mail.domains.mailOff')}</AlertTitle>
          <AlertDescription>{t('mail.domains.mailOffHint')}</AlertDescription>
        </Alert>
      ) : null}
      <SettingsCard title={t('mail.domains.addTitle')} description={t('mail.domains.addDescription')}>
        <form className="flex flex-col gap-3" onSubmit={submit}>
          <Field>
            <FieldLabel htmlFor="mail-domain-name">
              {t('mail.domains.domain')}
              <InfoTip text={t('mail.domains.oneWorkspace')} />
            </FieldLabel>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                id="mail-domain-name"
                className="max-w-xs"
                placeholder="example.com"
                autoComplete="off"
                value={name}
                disabled={disabled}
                onChange={(event) => { setName(event.target.value); if (create.isError) create.reset() }}
              />
              <Button type="submit" disabled={!name.trim() || create.isPending || disabled}>{create.isPending ? t('mail.domains.adding') : t('mail.domains.add')}</Button>
            </div>
          </Field>
          {providers.length > 0 ? (
            <Field>
              <FieldLabel htmlFor="mail-domain-route">
                {t('mail.route.title')}
                <InfoTip text={t('mail.domains.routeHint')} />
              </FieldLabel>
              <RouteSelect id="mail-domain-route" label={t('mail.domains.routeAria')} value={route} providers={providers} disabled={disabled} onChange={setRoute} />
            </Field>
          ) : null}
          {create.isError && !disabled ? <p role="alert" className="text-xs text-destructive">{mailProblem(create.error, t('mail.domains.addFailed'))}</p> : null}
        </form>
      </SettingsCard>
      {domains.isPending ? <SettingsCard title={t('mail.domains.listTitle')}><p role="status">{t('mail.domains.loading')}</p></SettingsCard> : null}
      {domains.isError ? (
        <SettingsCard title={t('mail.domains.listTitle')}>
          <p role="alert">{t('mail.domains.loadFailed')} <Button variant="ghost" onClick={() => void domains.refetch()}>{t('retry')}</Button></p>
        </SettingsCard>
      ) : null}
      {domains.data?.length === 0 ? (
        <EmptyState icon={Global} title={t('mail.domains.emptyTitle')} description={t('mail.domains.emptyDescription')} />
      ) : null}
      {domains.data?.map((domain) => (
        <DomainCard
          key={domain.id}
          listed={domain}
          mailboxes={mailboxes.data ?? []}
          providers={providers}
          sendRoutes={sendRoutes.data ?? null}
          defaultOpen={domain.id === added || domains.data?.length === 1}
          justAdded={domain.id === added}
        />
      ))}
    </>
  )
}

function DomainCard({
  listed,
  mailboxes,
  providers,
  sendRoutes,
  defaultOpen,
  justAdded,
}: {
  listed: MailDomain
  mailboxes: MailMailbox[]
  providers: MailProviderView[]
  sendRoutes: MailSendRouteList | null
  /** Open at first. */
  defaultOpen: boolean
  /** Added a moment ago: opens and scrolls into view. */
  justAdded: boolean
}) {
  const { t } = useTranslation('settings')
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const workspaceId = useWorkspace().workspace.id
  const check = useCheckDomain()
  const setCatchAll = useSetCatchAll()
  const setEnabled = useSetDomainEnabled()
  const remove = useDeleteDomain()
  const rotate = useRotateDkim()
  const [open, setOpen] = useState(defaultOpen)
  const card = useRef<HTMLElement>(null)
  /** While a check runs: when it was asked for, the `checked_at` before it, when to stop waiting, and whether it was an automatic one. */
  const [checking, setChecking] = useState<{ startedAt: number; checkedAt: string | null; until: number; quiet: boolean } | null>(null)
  // polls until `checked_at` changes or the wait ends; a copy cached by an earlier check does not count
  const detail = useMailDomain(checking ? listed.id : null, (data, updatedAt) =>
    checking && Date.now() < checking.until && !(data && updatedAt > checking.startedAt && data.checked_at !== checking.checkedAt)
      ? CHECK_POLL_MS
      : false,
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

  // just added (the list may show the domain before the page knows it was added): open it, then scroll to it
  const [wasAdded, setWasAdded] = useState(justAdded)
  if (justAdded && !wasAdded) {
    setWasAdded(true)
    setOpen(true)
  }
  useEffect(() => {
    if (justAdded) card.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }, [justAdded])

  useEffect(() => {
    if (!checking) return
    if (!waiting) {
      // the card shows the result at once; the list reads it again
      void queryClient.invalidateQueries({ queryKey: mailKeys.domains(workspaceId), exact: true })
      return
    }
    const timer = setTimeout(() => {
      setChecking(null)
      if (!checking.quiet) toast(t('mail.domains.dnsNoAnswer'))
    }, Math.max(0, checking.until - Date.now()))
    return () => clearTimeout(timer)
  }, [checking, waiting, queryClient, workspaceId, t])

  function checkNow(quiet = false) {
    check.mutate(domain.id, {
      onSuccess: () => setChecking({ startedAt: Date.now(), checkedAt: domain.checked_at ?? null, until: Date.now() + CHECK_WAIT_MS, quiet }),
      onError: (error) => { if (!quiet) toast.error(mailProblem(error, t('mail.domains.checkFailed'))) },
    })
  }

  // Back from the DNS panel: check again, at most every AUTO_CHECK_GAP_MS, while a step is not done.
  const lastAutoCheck = useRef(0)
  const autoCheck = useEffectEvent(() => {
    if (check.isPending || waiting || Date.now() - lastAutoCheck.current < AUTO_CHECK_GAP_MS) return
    lastAutoCheck.current = Date.now()
    checkNow(true)
  })
  useEffect(() => {
    if (!open || !actionable || domain.status === 'disabled') return
    const onReturn = () => { if (document.visibilityState === 'visible') autoCheck() }
    window.addEventListener('focus', onReturn)
    document.addEventListener('visibilitychange', onReturn)
    return () => {
      window.removeEventListener('focus', onReturn)
      document.removeEventListener('visibilitychange', onReturn)
    }
  }, [open, actionable, domain.status])

  async function removeDomain() {
    if (domain.address_count > 0) {
      const go = await confirmAction({
        title: t('mail.domains.hasAddressesTitle', { name: domain.name }),
        description: t('mail.domains.hasAddressesDescription', { count: domain.address_count }),
        confirmLabel: t('mail.domains.goToMailboxes'),
      })
      if (go) void navigate('/settings/mail/mailboxes')
      return
    }
    const confirmed = await confirmAction({
      title: t('mail.domains.removeTitle', { name: domain.name }),
      description: t('mail.domains.removeDescription'),
      confirmLabel: t('remove'),
      danger: true,
    })
    if (!confirmed) return
    remove.mutate(domain.id, {
      onSuccess: () => toast(t('mail.domains.removed', { name: domain.name })),
      onError: (error) => toast.error(mailProblem(error, t('mail.domains.removeFailed'))),
    })
  }

  async function rotateKey() {
    const confirmed = await confirmAction({
      title: t('mail.domains.rotateTitle', { name: domain.name }),
      description: t('mail.domains.rotateDescription'),
      confirmLabel: t('mail.domains.rotateConfirm'),
    })
    if (!confirmed) return
    rotate.mutate(domain.id, {
      onSuccess: () => {
        setToggled((value) => ({ ...value, send: true }))
        toast(t('mail.domains.rotated'))
      },
      onError: (error) => toast.error(mailProblem(error, t('mail.domains.rotateFailed'))),
    })
  }

  function copyZoneFile() {
    writeClipboard(zoneFile(domain)).then(
      () => toast(t('mail.domains.zoneCopied')),
      () => toast.error(t('mail.domains.zoneCopyFailed')),
    )
  }

  function downloadZoneFile() {
    saveBlob(new Blob([zoneFile(domain)], { type: 'text/plain' }), `${domain.name}.zone`)
  }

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
  const catchAll = domain.catch_all_mailbox_id ?? NO_CATCH_ALL

  /** What each step shows above its records. */
  const extras: Partial<Record<StepKey, ReactNode>> = {
    receive: providers.length > 0 || domain.provider ? <DomainRouteRow domain={domain} providers={providers} /> : null,
    send: domain.send_route
      ? routeNote ? <StepNote>{routeNote}</StepNote> : null
      : <StepNote>{t('mail.domains.noSendRoute')}</StepNote>,
    inbox: spf ? <StepNote><Trans t={t} i18nKey="mail.domains.spfIncludes" values={{ spf, route: routeLabel(domain.send_route?.kind ?? '') }} components={{ code: <code className="font-mono" /> }} /></StepNote> : null,
  }
  const blocked: Partial<Record<StepKey, ReactNode>> = {
    receive: (
      <StepNote>
        <Trans t={t} i18nKey={providers.length > 0 ? 'mail.domains.noMailHostOrProvider' : 'mail.domains.noMailHost'} components={{ code: <code className="font-mono" /> }} />
      </StepNote>
    ),
    send: <StepNote>{t('mail.domains.noDkim')}</StepNote>,
  }

  return (
    <section ref={card} className="m-0 flex w-full min-w-0 scroll-mt-4 flex-col rounded-lg bg-card shadow-[0_0_0_1px_var(--border)]">
      <div className={cn('flex min-h-12 w-full items-center gap-3 pr-3 hover:bg-muted/40', open ? 'rounded-t-lg' : 'rounded-lg')}>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={`mail-domain-${domain.id}`}
          onClick={() => setOpen((value) => !value)}
          className="flex min-h-12 min-w-0 flex-1 items-center gap-2 py-2 pl-3 text-left text-sm font-medium text-foreground"
        >
          <ChevronRight aria-hidden className={cn('size-4 shrink-0 text-muted-foreground transition-transform duration-[120ms]', open && 'rotate-90')} />
          <span className="min-w-0 flex-1 truncate">{domain.name}</span>
          {actionable && domain.status !== 'disabled' ? <StepDots steps={steps.filter((step) => step.state !== 'blocked')} /> : null}
          <Badge variant={health.variant} title={health.hint}>{health.label}</Badge>
        </button>
        <Switch
          aria-label={t('mail.domains.mailOnAria', { domain: domain.name })}
          title={domain.status === 'disabled' ? t('mail.domains.mailOffTitle') : t('mail.domains.mailOn')}
          checked={domain.status !== 'disabled'}
          disabled={setEnabled.isPending}
          onCheckedChange={(enabled: boolean) => setEnabled.mutate({ domainId: domain.id, enabled }, {
            onError: (error) => toast.error(mailProblem(error, t('mail.domains.changeFailed'))),
          })}
        />
      </div>
      {open ? (
        <div id={`mail-domain-${domain.id}`} className="relative min-w-0 overflow-hidden rounded-b-lg border-t bg-background">
          <div className="flex flex-col divide-y">
            <SettingsRow className="flex-nowrap py-2.5">
              <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                {host ? (
                  <>
                    <span><Trans t={t} i18nKey="mail.domains.dnsAt" values={{ host: host.name }} components={{ host: <span className="font-medium text-foreground" /> }} /></span>
                    {host.url ? (
                      <a href={host.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 font-medium text-primary underline-offset-2 hover:underline">
                        {t('mail.domains.openDns')}
                        <ArrowRight aria-hidden className="size-3 -rotate-45" />
                      </a>
                    ) : null}
                  </>
                ) : (
                  <span>{t('mail.domains.addRecordsWhere', { zone })}</span>
                )}
              </span>
              <div className="flex shrink-0 items-center gap-1.5">
                <Button type="button" variant={actionable ? 'default' : 'outline'} disabled={check.isPending || waiting} onClick={() => checkNow()}>
                  <Refresh className={cn(waiting && 'animate-spin')} />
                  {waiting ? t('mail.domains.checking') : t('mail.domains.checkDns')}
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger render={<Button type="button" variant="ghost" size="icon" aria-label={t('mail.domains.moreAria', { name: domain.name })} />}>
                    <More />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-auto min-w-56">
                    <DropdownMenuItem onClick={copyZoneFile}><Copy /> {t('mail.domains.copyZone')}</DropdownMenuItem>
                    <DropdownMenuItem onClick={downloadZoneFile}><DocumentDownload /> {t('mail.domains.downloadZone')}</DropdownMenuItem>
                    <DropdownMenuItem disabled={!domain.records.some((record) => record.kind === 'dkim') || domain.dkim_rotating || rotate.isPending} onClick={() => void rotateKey()}>
                      <Refresh2 /> {domain.dkim_rotating ? t('mail.domains.rotateWaiting') : t('mail.domains.rotate')}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" disabled={remove.isPending} onClick={() => void removeDomain()}><Trash /> {t('mail.domains.remove')}</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </SettingsRow>
            {domain.status === 'suspended' ? (
              <div className="p-3">
                <Alert variant="destructive">
                  <Danger />
                  <AlertTitle>{t('mail.domains.verificationGone')}</AlertTitle>
                  <AlertDescription>
                    {verify?.status.status === 'wrong' ? t('mail.domains.txtWrong', { name: verify.name }) : t('mail.domains.txtMissing', { name: verify?.name ?? `_orbit-verify.${domain.name}` })}
                    {domain.grace_ends_at ? t('mail.domains.graceUntil', { domain: domain.name, date: dateTime(domain.grace_ends_at) }) : null}
                    {t('mail.domains.publishAgain')}
                  </AlertDescription>
                </Alert>
              </div>
            ) : null}
            <ol aria-label={t('mail.domains.setupAria', { name: domain.name })} className="m-0 flex list-none flex-col divide-y p-0">
              {steps.map((step, index) => (
                <SetupStepRow
                  key={step.key}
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
            </ol>
            <SettingsRow className="flex-nowrap py-2">
              <span className="flex min-w-0 flex-1 items-center gap-1.5 text-xs text-muted-foreground">
                {statusText(t, domain)}
                <InfoTip text={t('mail.domains.checkSchedule')} />
              </span>
              <Button type="button" variant="ghost" size="sm" className="shrink-0 text-muted-foreground" onClick={downloadZoneFile}>
                <DocumentDownload />
                {t('mail.domains.downloadZone')}
              </Button>
            </SettingsRow>
            {sendRoutes && sendRoutes.routes.length > 0 ? <DomainSendRouteRow domain={domain} routes={sendRoutes} /> : null}
            <SettingsRow className="flex-nowrap">
              <span className="flex min-w-0 flex-1 items-center gap-1.5 text-[0.8125rem] font-medium text-foreground">
                {t('mail.domains.catchAll')}
                <InfoTip text={t('mail.domains.catchAllHint', { domain: domain.name })} />
              </span>
              <Select
                items={catchAllOptions}
                value={catchAll}
                disabled={setCatchAll.isPending}
                onValueChange={(value) => setCatchAll.mutate({ domainId: domain.id, mailboxId: value === NO_CATCH_ALL ? null : (value as string) }, {
                  onSuccess: () => toast(t('mail.domains.catchAllSaved')),
                  onError: (error) => toast.error(mailProblem(error, t('mail.domains.catchAllFailed'))),
                })}
              >
                <SelectTrigger aria-label={t('mail.domains.catchAllAria', { domain: domain.name })} className="w-80 max-w-[55vw]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {catchAllOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </SettingsRow>
          </div>
        </div>
      ) : null}
    </section>
  )
}

/** One dot for each step the user can do: filled when done. Shown while one is left. */
function StepDots({ steps }: { steps: SetupStep[] }) {
  const { t } = useTranslation('settings')
  const done = steps.filter((step) => step.state === 'done').length
  return (
    <span className="flex items-center gap-2 text-xs font-normal text-muted-foreground">
      <span className="tabular-nums">{t('mail.domains.stepsDone', { count: done, total: steps.length })}</span>
      <span aria-hidden className="flex gap-1">
        {steps.map((step) => (
          <span
            key={step.key}
            className={cn(
              'size-1.5 rounded-full',
              step.state === 'done' ? 'bg-emerald-600 dark:bg-emerald-400' : step.state === 'problem' ? 'bg-destructive' : 'bg-muted-foreground/30',
            )}
          />
        ))}
      </span>
    </span>
  )
}

function statusText(t: TFunction<'settings'>, domain: MailDomain): string {
  const checked = domain.checked_at ? t('mail.domains.checkedSince', { since: since(domain.checked_at) }) : t('mail.domains.notChecked')
  switch (domain.status) {
    case 'pending':
      return checked
    case 'verified':
      return domain.verified_at
        ? t('mail.domains.statusVerifiedSince', { date: shortDate(domain.verified_at), count: domain.address_count, checked })
        : t('mail.domains.statusVerified', { count: domain.address_count, checked })
    case 'suspended':
      return t('mail.domains.statusSuspended', { checked })
    case 'disabled':
      return t('mail.domains.statusDisabled')
  }
}

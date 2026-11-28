import { useId, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import type { Limits, MailSendPolicy, SendTier, TierLimits } from '@orbit/api/generated/types.gen'
import { confirmAction } from '@/components/common/confirmAction'
import { InfoTip } from '@/components/common/InfoTip'
import { Modal } from '@/components/common/Modal'
import { SettingsCard } from '@/components/common/SettingsCard'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogFooter } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useResumeSending, useSetSendPolicy, useSetSendTiers } from '@/features/mail/api/mutations'
import { useSendPolicies, useSendTiers } from '@/features/mail/api/queries'
import { useBillingEnabled } from '@/features/workspaces/billing'
import { limitRows, mailProblem, percent, since } from '@/features/settings/pages/mail/mailSettingsLib'
import { i18n } from '@/i18n'

// Their labels are `admin:mail.sending.fields.<name>` keys.
const LIMIT_FIELDS: { name: keyof Limits }[] = [
  { name: 'per_user_hour' },
  { name: 'per_user_day' },
  { name: 'per_ws_hour' },
  { name: 'per_ws_day' },
  { name: 'max_recipients' },
]

/** A number as the UI language writes it ("2,000", "2 000"). */
const number = (value: number) => value.toLocaleString(i18n.language)

const MAX_LIMIT = 10_000_000

type LimitTexts = Record<keyof Limits, string>

const limitTexts = (limits: Limits): LimitTexts => ({
  per_user_hour: String(limits.per_user_hour),
  per_user_day: String(limits.per_user_day),
  per_ws_hour: String(limits.per_ws_hour),
  per_ws_day: String(limits.per_ws_day),
  max_recipients: String(limits.max_recipients),
})

const limitNumbers = (texts: LimitTexts) => Object.fromEntries(LIMIT_FIELDS.map((field) => [field.name, Number(texts[field.name])])) as unknown as Limits

/** Each number a whole number from 1 to 10,000,000, as the server asks. */
/** The numbers a custom policy starts from when the workspace has no limits (the Standard defaults). */
const STANDARD_LIMITS: Limits = { per_user_hour: 500, per_user_day: 2_000, per_ws_hour: 2_000, per_ws_day: 10_000, max_recipients: 100 }

const limitsValid = (limits: Limits) => LIMIT_FIELDS.every((field) => Number.isInteger(limits[field.name]) && limits[field.name] >= 1 && limits[field.name] <= MAX_LIMIT)

/** The five numbers of a tier or of a custom policy. */
function LimitInputs({ id, texts, onChange }: { id: string; texts: LimitTexts; onChange: (texts: LimitTexts) => void }) {
  const { t } = useTranslation('admin')
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {LIMIT_FIELDS.map((field) => (
        <Field key={field.name}>
          <FieldLabel htmlFor={`${id}-${field.name}`}>{t(`mail.sending.fields.${field.name}`)}</FieldLabel>
          <Input
            id={`${id}-${field.name}`}
            inputMode="numeric"
            autoComplete="off"
            value={texts[field.name]}
            onChange={(event) => onChange({ ...texts, [field.name]: event.target.value })}
          />
        </Field>
      ))}
    </div>
  )
}

/** The limits of the New and Standard tiers, which every workspace on those tiers uses. */
export function TierDefaultsCard() {
  const { t } = useTranslation('admin')
  const tiers = useSendTiers()
  const cloud = useBillingEnabled()
  return (
    <SettingsCard
      title={t('mail.sending.tiers.title')}
      description={cloud ? t('mail.sending.tiers.descriptionCloud') : t('mail.sending.tiers.description')}
    >
      {tiers.isPending ? <p role="status" className="m-0 text-sm text-muted-foreground">{t('mail.sending.tiers.loading')}</p> : null}
      {tiers.isError ? (
        <p role="alert" className="m-0 text-sm text-destructive">
          {mailProblem(tiers.error, t('mail.sending.tiers.loadFailed'))}{' '}
          <Button variant="ghost" onClick={() => void tiers.refetch()}>{t('retry')}</Button>
        </p>
      ) : null}
      {/* a fresh form for each saved version */}
      {tiers.data ? <TierForm key={JSON.stringify(tiers.data)} saved={tiers.data} /> : null}
    </SettingsCard>
  )
}

function TierForm({ saved }: { saved: TierLimits }) {
  const { t } = useTranslation('admin')
  const ids = useId()
  const save = useSetSendTiers()
  const [texts, setTexts] = useState({ new: limitTexts(saved.new), standard: limitTexts(saved.standard) })
  const next: TierLimits = { new: limitNumbers(texts.new), standard: limitNumbers(texts.standard) }
  const valid = limitsValid(next.new) && limitsValid(next.standard)
  const changed = JSON.stringify(next) !== JSON.stringify(saved)

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!valid || !changed || save.isPending) return
    save.mutate(next, {
      onSuccess: () => toast(i18n.t('admin:mail.sending.tiers.saved')),
      onError: (error) => toast.error(mailProblem(error, i18n.t('admin:mail.sending.tiers.saveFailed'))),
    })
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={submit}>
      {(['new', 'standard'] as const).map((tier) => (
        <fieldset key={tier} className="m-0 flex flex-col gap-2 border-0 p-0 not-first:border-t not-first:pt-4">
          <legend className="float-left mb-1 w-full p-0 text-base font-semibold text-foreground">{t(`mail.sending.tierNames.${tier}`)}</legend>
          <LimitInputs id={`${ids}-${tier}`} texts={texts[tier]} onChange={(changedTexts) => setTexts((current) => ({ ...current, [tier]: changedTexts }))} />
        </fieldset>
      ))}
      {!valid ? <p className="m-0 text-xs text-destructive">{t('mail.sending.invalid', { max: number(MAX_LIMIT) })}</p> : null}
      <div>
        <Button type="submit" disabled={!valid || !changed || save.isPending}>{save.isPending ? t('saving') : t('mail.sending.save')}</Button>
      </div>
    </form>
  )
}

/** Every workspace's tier, use, bounce and complaint rates and pause, with **Resume** and **Set limits**. */
export function SendPoliciesCard() {
  const { t } = useTranslation('admin')
  const policies = useSendPolicies()
  const [editing, setEditing] = useState<MailSendPolicy | null>(null)
  return (
    <>
      <SettingsCard title={t('mail.sending.policies.title')} description={t('mail.sending.policies.description')} flush>
        {policies.isPending ? <p role="status" className="m-0 p-4 text-sm text-muted-foreground">{t('mail.sending.policies.loading')}</p> : null}
        {policies.isError ? (
          <p role="alert" className="m-0 p-4 text-sm text-destructive">
            {mailProblem(policies.error, t('mail.sending.policies.loadFailed'))}{' '}
            <Button variant="ghost" onClick={() => void policies.refetch()}>{t('retry')}</Button>
          </p>
        ) : null}
        {policies.data?.items.length === 0 ? <p className="m-0 p-4 text-sm text-muted-foreground">{t('mail.sending.policies.empty')}</p> : null}
        <ul className="m-0 flex list-none flex-col divide-y p-0">
          {policies.data?.items.map((policy) => <PolicyRow key={policy.workspace_id} policy={policy} onSetLimits={() => setEditing(policy)} />)}
        </ul>
      </SettingsCard>
      {editing ? <LimitsForm policy={editing} onClose={() => setEditing(null)} /> : null}
    </>
  )
}

function PolicyRow({ policy, onSetLimits }: { policy: MailSendPolicy; onSetLimits: () => void }) {
  const { t } = useTranslation('admin')
  const resume = useResumeSending()

  async function resumeSending() {
    const confirmed = await confirmAction({
      title: t('mail.sending.policies.resumeTitle', { name: policy.workspace_name }),
      description: t('mail.sending.policies.resumeDescription'),
      confirmLabel: t('mail.sending.policies.resume'),
    })
    if (!confirmed) return
    resume.mutate(policy.workspace_id, {
      onSuccess: () => toast(i18n.t('admin:mail.sending.policies.resumed', { name: policy.workspace_name })),
      onError: (error) => toast.error(mailProblem(error, i18n.t('admin:mail.sending.policies.resumeFailed'))),
    })
  }

  return (
    <li className="flex flex-wrap items-start gap-3 px-4 py-3">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[0.8125rem] font-medium text-foreground">{policy.workspace_name}</span>
          <Badge variant="outline">{t(`mail.sending.tierNames.${policy.tier}`)}</Badge>
          {policy.paused_at ? <Badge variant="destructive">{t('mail.sending.policies.paused')}</Badge> : null}
        </div>
        <span className="text-xs text-muted-foreground">
          {policy.limits
            ? t('mail.sending.policies.useOfLimits', { hour: number(policy.use_hour), hourLimit: number(policy.limits.per_ws_hour), day: number(policy.use_day), dayLimit: number(policy.limits.per_ws_day) })
            : t('mail.sending.policies.use', { hour: number(policy.use_hour), day: number(policy.use_day) })}
        </span>
        <span className="text-xs text-muted-foreground">
          {t('mail.sending.policies.rates', { count: policy.recipients_7d, bounced: percent(policy.hard_bounce_rate_7d), complained: percent(policy.complaint_rate_7d) })}
        </span>
        {policy.paused_at ? (
          <span role="status" className="text-xs text-destructive">
            {policy.pause_reason
              ? t('mail.sending.policies.pausedReason', { since: since(policy.paused_at), reason: policy.pause_reason })
              : t('mail.sending.policies.pausedSince', { since: since(policy.paused_at) })}
          </span>
        ) : null}
      </div>
      <div className="flex items-center gap-1">
        {policy.paused_at ? <Button type="button" variant="outline" size="sm" disabled={resume.isPending} onClick={() => void resumeSending()}>{t('mail.sending.policies.resume')}</Button> : null}
        <Button type="button" variant="ghost" size="sm" onClick={onSetLimits}>{t('mail.sending.policies.setLimits')}</Button>
      </div>
    </li>
  )
}

// Their labels are `admin:mail.sending.tierNames.<value>` keys.
const TIER_VALUES: SendTier[] = ['new', 'standard', 'custom', 'unlimited']

/** **Set limits**: a tier, or custom numbers (1 to 10,000,000 each). */
function LimitsForm({ policy, onClose }: { policy: MailSendPolicy; onClose: () => void }) {
  const { t } = useTranslation('admin')
  const ids = useId()
  const save = useSetSendPolicy()
  const tiers = useSendTiers()
  const [tier, setTier] = useState<SendTier>(policy.tier)
  const [texts, setTexts] = useState(() => limitTexts(policy.limits ?? STANDARD_LIMITS))
  const numbers = limitNumbers(texts)
  const valid = tier !== 'custom' || limitsValid(numbers)

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!valid || save.isPending) return
    save.mutate(
      { workspaceId: policy.workspace_id, body: { tier, custom_limits: tier === 'custom' ? numbers : null } },
      { onSuccess: () => { toast(i18n.t('admin:mail.sending.form.saved', { name: policy.workspace_name })); onClose() } },
    )
  }

  const tierLimits = tier === 'new' || tier === 'standard' ? tiers.data?.[tier] : null
  // `items` lets Select.Value render the option label instead of the raw value.
  const tierOptions = TIER_VALUES.map((value) => ({ value, label: t(`mail.sending.tierNames.${value}`) }))
  return (
    <Modal title={t('mail.sending.form.title', { name: policy.workspace_name })} onClose={onClose} dismissible={!save.isPending}>
      <form className="grid gap-4" onSubmit={submit}>
        <Field>
          <FieldLabel htmlFor={`${ids}-tier`}>
            {t('mail.sending.form.tier')}
            <InfoTip text={t('mail.sending.form.tierHint')} />
          </FieldLabel>
          <Select items={tierOptions} value={tier} onValueChange={(value) => setTier(value as SendTier)}>
            <SelectTrigger id={`${ids}-tier`} className="w-48"><SelectValue /></SelectTrigger>
            <SelectContent>
              {tierOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </Field>
        {tier === 'custom' ? <LimitInputs id={`${ids}-custom`} texts={texts} onChange={setTexts} /> : null}
        {tierLimits ? (
          <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[0.8125rem]">
            {limitRows(tierLimits).map((row) => (
              <li key={row.label} className="flex gap-3">
                <span className="min-w-0 flex-1 text-muted-foreground">{row.label}</span>
                <span>{row.value}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {tier === 'custom' && !valid ? <p className="m-0 text-xs text-destructive">{t('mail.sending.invalid', { max: number(MAX_LIMIT) })}</p> : null}
        {save.error ? <p role="alert" className="text-sm text-destructive">{mailProblem(save.error, t('mail.sending.form.saveFailed'))}</p> : null}
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>{t('cancel')}</DialogClose>
          <Button type="submit" disabled={!valid || save.isPending}>{save.isPending ? t('saving') : t('mail.sending.save')}</Button>
        </DialogFooter>
      </form>
    </Modal>
  )
}

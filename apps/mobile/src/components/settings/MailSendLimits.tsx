/** The web's Admin → Limits → Email (`MailSendingAdmin.tsx`): the tier limits and the sending of each workspace. */
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import type { SendTier } from '@orbit/api/generated/types.gen'
import { LIMIT_FIELDS, type LimitTexts, limitNumbers, limitsValid, limitTexts, type MailSendPolicy, STANDARD_LIMITS, type TierLimits } from '../../data/admin-mail-api'
import { limitRows, mailProblem, percent, since, TIER_LABELS } from '../../data/mail-settings'
import { useAuthOptions } from '../../hooks/account'
import { useSendLimitWrites, useSendPolicies, useSendTiers } from '../../hooks/admin-mail'
import { Button, Input, LabelTip, Text } from '../../ui'
import { ConfirmDialog, type ConfirmRequest, Dialog } from './Dialog'
import { Badge, Note, Select, SettingsCard, SettingsRow } from './Shell'

const MAX_LIMIT = 10_000_000

/** `Each number must be a whole number from 1 to 10,000,000.`, the maximum in the reader's digits. */
function useInvalidText() {
  const { t, i18n } = useTranslation('admin')
  return t('mail.sending.invalid', { max: MAX_LIMIT.toLocaleString(i18n.language) })
}

/** The five numbers of a tier or of a custom policy. */
function LimitInputs({ texts, onChange }: { texts: LimitTexts; onChange: (texts: LimitTexts) => void }) {
  return (
    <View className="gap-3">
      {LIMIT_FIELDS.map((field) => (
        <Input key={field.name} label={field.label} keyboardType="number-pad" autoComplete="off" value={texts[field.name]} onChangeText={(value) => onChange({ ...texts, [field.name]: value })} />
      ))}
    </View>
  )
}

/** Tier limits, then Sending by workspace. */
export function MailSendLimits() {
  return (
    <>
      <TierDefaultsCard />
      <SendPoliciesCard />
    </>
  )
}

/** The limits of the New and Standard tiers, which every workspace on those tiers uses. */
function TierDefaultsCard() {
  const { t } = useTranslation('admin')
  const tiers = useSendTiers()
  // here, not in the form: a save remounts the form
  const save = useSendLimitWrites().tiers
  const cloud = useAuthOptions().data?.billing_enabled ?? false
  return (
    <SettingsCard
      title={t('mail.sending.tiers.title')}
      description={cloud ? t('mail.sending.tiers.descriptionCloud') : t('mail.sending.tiers.description')}
    >
      {tiers.isPending ? <Note loading>{t('mail.sending.tiers.loading')}</Note> : null}
      {tiers.isError ? (
        <View className="flex-row flex-wrap items-center gap-2">
          <Note error>{mailProblem(tiers.error, t('mail.sending.tiers.loadFailed'))}</Note>
          <Button label={t('retry')} variant="ghost" onPress={() => void tiers.refetch()} />
        </View>
      ) : null}
      {/* a fresh form for each saved version */}
      {tiers.data ? <TierForm key={JSON.stringify(tiers.data)} saved={tiers.data} save={save} /> : null}
    </SettingsCard>
  )
}

function TierForm({ saved, save }: { saved: TierLimits; save: ReturnType<typeof useSendLimitWrites>['tiers'] }) {
  const { t } = useTranslation('admin')
  const invalidText = useInvalidText()
  const [texts, setTexts] = useState({ new: limitTexts(saved.new), standard: limitTexts(saved.standard) })
  const next: TierLimits = { new: limitNumbers(texts.new), standard: limitNumbers(texts.standard) }
  const valid = limitsValid(next.new) && limitsValid(next.standard)
  const changed = JSON.stringify(next) !== JSON.stringify(saved)

  return (
    <View className="gap-4">
      {(['new', 'standard'] as const).map((tier, index) => (
        <View key={tier} className={`gap-2 ${index > 0 ? 'border-t border-border pt-4' : ''}`}>
          <Text accessibilityRole="header" className="font-noto-semibold text-[16px]">{TIER_LABELS[tier]}</Text>
          <LimitInputs texts={texts[tier]} onChange={(changedTexts) => setTexts((current) => ({ ...current, [tier]: changedTexts }))} />
        </View>
      ))}
      {!valid ? <Note error>{invalidText}</Note> : null}
      {save.isError ? <Note error>{mailProblem(save.error, t('mail.sending.tiers.saveFailed'))}</Note> : null}
      {save.isSuccess && !changed ? <Note>{t('mail.sending.mobile.tiersSaved')}</Note> : null}
      <View className="flex-row">
        <Button label={save.isPending ? t('saving') : t('mail.sending.save')} disabled={!valid || !changed || save.isPending} onPress={() => {
          save.reset()
          save.mutate(next)
        }} />
      </View>
    </View>
  )
}

/** Every workspace's tier, use, bounce and complaint rates and pause, with **Resume** and **Set limits**. */
function SendPoliciesCard() {
  const { t } = useTranslation('admin')
  const policies = useSendPolicies()
  const [editing, setEditing] = useState<MailSendPolicy | null>(null)
  return (
    <SettingsCard title={t('mail.sending.policies.title')} description={t('mail.sending.policies.description')} flush>
      {policies.isPending ? <SettingsRow first><Note loading>{t('mail.sending.policies.loading')}</Note></SettingsRow> : null}
      {policies.isError ? (
        <SettingsRow first>
          <View className="flex-1 flex-row flex-wrap items-center gap-2">
            <Note error>{mailProblem(policies.error, t('mail.sending.policies.loadFailed'))}</Note>
            <Button label={t('retry')} variant="ghost" onPress={() => void policies.refetch()} />
          </View>
        </SettingsRow>
      ) : null}
      {policies.data?.length === 0 ? <SettingsRow first><Note>{t('mail.sending.policies.empty')}</Note></SettingsRow> : null}
      {policies.data?.map((policy, index) => <PolicyRow key={policy.workspace_id} first={index === 0} policy={policy} onSetLimits={() => setEditing(policy)} />)}
      {editing ? <LimitsForm policy={editing} onClose={() => setEditing(null)} /> : null}
    </SettingsCard>
  )
}

function PolicyRow({ policy, first, onSetLimits }: { policy: MailSendPolicy; first: boolean; onSetLimits: () => void }) {
  const { t, i18n } = useTranslation('admin')
  const resume = useSendLimitWrites().resume
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const number = (value: number) => value.toLocaleString(i18n.language)
  return (
    <View className={`gap-2 border-border px-4 py-3 ${first ? '' : 'border-t'}`}>
      <View className="gap-0.5">
        <View className="flex-row flex-wrap items-center gap-2">
          <Text className="font-noto-medium text-[13px]">{policy.workspace_name}</Text>
          <Badge label={TIER_LABELS[policy.tier]} tone="outline" />
          {policy.paused_at ? <Badge label={t('mail.sending.policies.paused')} tone="destructive" /> : null}
        </View>
        <Text className="text-[12px] leading-[17px] text-muted-foreground">
          {policy.limits
            ? t('mail.sending.policies.useOfLimits', { hour: number(policy.use_hour), hourLimit: number(policy.limits.per_ws_hour), day: number(policy.use_day), dayLimit: number(policy.limits.per_ws_day) })
            : t('mail.sending.policies.use', { hour: number(policy.use_hour), day: number(policy.use_day) })}
        </Text>
        <Text className="text-[12px] leading-[17px] text-muted-foreground">
          {t('mail.sending.policies.rates', { count: policy.recipients_7d, bounced: percent(policy.hard_bounce_rate_7d), complained: percent(policy.complaint_rate_7d) })}
        </Text>
        {policy.paused_at ? (
          <Text className="text-[12px] leading-[17px] text-destructive">
            {policy.pause_reason
              ? t('mail.sending.policies.pausedReason', { since: since(policy.paused_at), reason: policy.pause_reason })
              : t('mail.sending.policies.pausedSince', { since: since(policy.paused_at) })}
          </Text>
        ) : null}
        {resume.isError ? <Note error>{mailProblem(resume.error, t('mail.sending.policies.resumeFailed'))}</Note> : null}
        {resume.isSuccess && !policy.paused_at ? <Note>{t('mail.sending.mobile.resumed', { name: policy.workspace_name })}</Note> : null}
      </View>
      <View className="flex-row flex-wrap gap-1">
        {policy.paused_at ? (
          <Button
            label={t('mail.sending.policies.resume')}
            variant="outline"
            size="sm"
            disabled={resume.isPending}
            onPress={() =>
              setConfirm({
                title: t('mail.sending.policies.resumeTitle', { name: policy.workspace_name }),
                description: t('mail.sending.policies.resumeDescription'),
                confirmLabel: t('mail.sending.policies.resume'),
                onConfirm: () => resume.mutate(policy.workspace_id),
              })
            }
          />
        ) : null}
        <Button label={t('mail.sending.policies.setLimits')} variant="ghost" size="sm" onPress={onSetLimits} />
      </View>
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </View>
  )
}

const TIERS = ['new', 'standard', 'custom', 'unlimited'] as const satisfies readonly SendTier[]

/** **Set limits**: a tier, or custom numbers (1 to 10,000,000 each). */
function LimitsForm({ policy, onClose }: { policy: MailSendPolicy; onClose: () => void }) {
  const { t } = useTranslation('admin')
  const invalidText = useInvalidText()
  const tierOptions = TIERS.map((value) => ({ value, label: t(`mail.sending.tierNames.${value}`) }))
  const save = useSendLimitWrites().policy
  const tiers = useSendTiers()
  const [tier, setTier] = useState<SendTier>(policy.tier)
  const [texts, setTexts] = useState(() => limitTexts(policy.limits ?? STANDARD_LIMITS))
  const numbers = limitNumbers(texts)
  const valid = tier !== 'custom' || limitsValid(numbers)
  const close = () => {
    if (!save.isPending) onClose()
  }
  const submit = () => {
    if (!valid || save.isPending) return
    save.mutate({ workspaceId: policy.workspace_id, body: { tier, custom_limits: tier === 'custom' ? numbers : null } }, { onSuccess: onClose })
  }
  const tierLimits = tier === 'new' || tier === 'standard' ? tiers.data?.[tier] : null

  return (
    <Dialog
      visible
      title={t('mail.sending.form.title', { name: policy.workspace_name })}
      onClose={close}
      footer={
        <>
          <Button label={t('cancel')} variant="outline" disabled={save.isPending} onPress={close} />
          <Button label={save.isPending ? t('saving') : t('mail.sending.save')} disabled={!valid || save.isPending} onPress={submit} />
        </>
      }
    >
      <View className="gap-2">
        <LabelTip label={t('mail.sending.form.tier')} text={t('mail.sending.form.tierHint')} />
        <Select label={t('mail.sending.form.tier')} value={tier} options={tierOptions} onChange={setTier} />
      </View>
      {tier === 'custom' ? <LimitInputs texts={texts} onChange={setTexts} /> : null}
      {tierLimits ? (
        <View className="gap-1">
          {limitRows(tierLimits).map((row) => (
            <View key={row.label} className="flex-row gap-3">
              <Text className="flex-1 text-[13px] text-muted-foreground">{row.label}</Text>
              <Text className="text-[13px]">{row.value}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {tier === 'custom' && !valid ? <Note error>{invalidText}</Note> : null}
      {save.isError ? <Note error>{mailProblem(save.error, t('mail.sending.form.saveFailed'))}</Note> : null}
    </Dialog>
  )
}

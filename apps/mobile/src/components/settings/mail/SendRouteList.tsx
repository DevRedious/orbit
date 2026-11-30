/**
 * The web's `MailSendingPage.tsx` parts that other pages share: a workspace's tier and limits (`PolicyRows`), and the
 * outgoing routes of a scope (`OutgoingRoutes`, a section of Settings → Mail → Providers and of Admin → Mail → Providers).
 */
import type { MailSendPolicy } from '@orbit/api/generated/types.gen'
import { useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { View } from 'react-native'

import type { MailSendRouteTest, MailSendRouteView, ProviderScope } from '../../../data/mail-sending-api'
import { dateTime, defaultMaxBytes, isSendRouteKind, limitRows, mailProblem, megabytes, percent, routeLabel, since, spfHint, TIER_LABELS } from '../../../data/mail-settings'
import { useSendRoutes, useSendRouteWrites, useSetSendDefault } from '../../../hooks/mail-sending'
import { presenceColors, useTheme } from '../../../theme'
import { Button, Icon, type IconName, Input, LabelTip, Text } from '../../../ui'
import { ConfirmDialog, type ConfirmRequest, Dialog } from '../Dialog'
import { Badge, Note, SettingsRow } from '../Shell'
import { RouteSetup, SendRouteForm } from './SendRouteForm'

/** A workspace's tier, limits, use and rates (read only), as the rows of a flush card. */
export function PolicyRows({ policy }: { policy: MailSendPolicy }) {
  const { t, i18n } = useTranslation('settings')
  return (
    <View>
      <SettingsRow first>
        <Text className="min-w-0 flex-1 font-noto-medium text-[13px] text-foreground">{t('mail.sending.tier')}</Text>
        <Badge label={TIER_LABELS[policy.tier]} tone="outline" />
      </SettingsRow>
      {limitRows(policy.limits).map((row) => (
        <SettingsRow key={row.label}>
          <Text className="min-w-0 flex-1 font-noto-medium text-[13px] text-foreground">{row.label}</Text>
          <Text className="shrink text-right text-[13px] text-muted-foreground">{row.value}</Text>
        </SettingsRow>
      ))}
      <SettingsRow>
        <Text className="min-w-0 flex-1 font-noto-medium text-[13px] text-foreground">{t('mail.sending.sent')}</Text>
        <Text className="shrink text-right text-[13px] text-muted-foreground">
          {t('mail.sending.sentValue', { hour: policy.use_hour.toLocaleString(i18n.language), day: policy.use_day.toLocaleString(i18n.language) })}
        </Text>
      </SettingsRow>
      <SettingsRow>
        <View className="min-w-0 flex-1">
          <LabelTip label={t('mail.sending.last7')} text={t('mail.sending.last7Hint')} className="font-noto-medium text-[13px] text-foreground" />
        </View>
        <Text className="shrink text-right text-[13px] text-muted-foreground">
          {t('mail.sending.rates', { recipients: t('mail.sending.recipients', { count: policy.recipients_7d }), bounced: percent(policy.hard_bounce_rate_7d), complained: percent(policy.complaint_rate_7d) })}
        </Text>
      </SettingsRow>
    </View>
  )
}

/**
 * The outgoing routes of `scope`, a section of the Providers card. A workspace lists the server's routes too, read
 * only. Each own route has its setup, **Send test**, **Change** and **Remove**. `hostname` (the root user knows it)
 * fills the SPF of a direct route. `adding` opens the form of a new route (the card's **Add** button).
 */
export function OutgoingRoutes({ scope, hostname, adding, onAddClose }: { scope: ProviderScope; hostname?: string | null; adding: boolean; onAddClose: () => void }) {
  const { t } = useTranslation(['settings', 'common'])
  const routes = useSendRoutes(scope)
  const [editing, setEditing] = useState<MailSendRouteView | null>(null)
  const [created, setCreated] = useState<MailSendRouteView | null>(null)
  const directAvailable = routes.data?.direct_available ?? false

  return (
    <>
      {routes.isPending ? (
        <SettingsRow first>
          <Note loading>{t('mail.sending.routesLoading')}</Note>
        </SettingsRow>
      ) : null}
      {routes.isError ? (
        <SettingsRow first>
          <View className="min-w-0 flex-1">
            <Note error>{mailProblem(routes.error, t('mail.sending.routesLoadFailed'))}</Note>
          </View>
          <Button label={t('common:retry')} size="sm" variant="ghost" onPress={() => void routes.refetch()} />
        </SettingsRow>
      ) : null}
      {routes.data?.routes.length === 0 ? (
        <SettingsRow first>
          <View className="min-w-0 flex-1">
            <Note>{scope === 'instance' ? t('mail.sending.noRoutesInstance') : t('mail.sending.noRoutesWorkspace')}</Note>
          </View>
        </SettingsRow>
      ) : null}
      {routes.data?.routes.map((route, index) => (
        <SendRouteRow key={route.id} first={index === 0} scope={scope} route={route} hostname={hostname} onEdit={() => setEditing(route)} />
      ))}
      {adding ? <SendRouteForm scope={scope} directAvailable={directAvailable} eventsBaseUrl={routes.data?.events_base_url} onClose={onAddClose} onCreated={setCreated} /> : null}
      {editing ? <SendRouteForm scope={scope} route={editing} directAvailable={directAvailable} onClose={() => setEditing(null)} /> : null}
      {created ? <RouteCreatedDialog created={created} onClose={() => setCreated(null)} /> : null}
    </>
  )
}

/** After a route is added: what to set up at the provider, with the secrets the server made (shown once). */
export function RouteCreatedDialog({ created, onClose }: { created: MailSendRouteView; onClose: () => void }) {
  const { t } = useTranslation(['settings', 'common'])
  return (
    <Dialog visible title={t('mail.providers.setUp', { name: created.name })} description={t('mail.sending.doStepsFor', { kind: routeLabel(created.kind) })} onClose={onClose} footer={<Button label={t('common:done')} onPress={onClose} />}>
      <RouteSetup route={created} />
    </Dialog>
  )
}

function SendRouteRow({ first, scope, route, hostname, onEdit }: { first: boolean; scope: ProviderScope; route: MailSendRouteView; hostname?: string | null; onEdit: () => void }) {
  const { t } = useTranslation(['settings', 'common'])
  const { remove } = useSendRouteWrites(scope)
  const setDefault = useSetSendDefault()
  const [setupOpen, setSetupOpen] = useState(false)
  const [testOpen, setTestOpen] = useState(false)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  // the web's toasts: the last write that failed
  const [problem, setProblem] = useState<string | null>(null)
  // a server route listed to a workspace: its name and kind only
  const own = route.settings !== null && route.settings !== undefined
  const kind = isSendRouteKind(route.kind) ? route.kind : null
  const spf = kind ? spfHint(kind, route.settings, hostname) : null
  const maxBytes = route.settings?.max_message_bytes || (kind ? defaultMaxBytes(kind) : 0)
  // only the server's own routes can be the default, and only Admin → Mail → Providers sets it
  const canSetDefault = own && scope === 'instance' && route.scope === 'instance'

  const removeRoute = () =>
    setConfirm({
      title: t('mail.providers.removeTitle', { name: route.name }),
      description: t('mail.sending.removeDescription'),
      confirmLabel: t('common:remove'),
      danger: true,
      onConfirm: () => {
        setProblem(null)
        remove.mutate(route.id, { onError: (error) => setProblem(mailProblem(error, t('mail.sending.removeFailed'))) })
      },
    })

  function saveDefault(routeId: string | null) {
    setProblem(null)
    setDefault.mutate(routeId, { onError: (error) => setProblem(mailProblem(error, t('mail.sending.defaultFailed'))) })
  }

  return (
    <View className={`gap-3 border-border px-4 py-3 ${first ? '' : 'border-t'}`}>
      <View className="gap-0.5">
        <View className="flex-row flex-wrap items-center gap-2">
          <Text className="font-noto-medium text-[13px] text-foreground">{route.name}</Text>
          <Badge label={routeLabel(route.kind)} tone="outline" />
          {scope === 'workspace' && route.scope === 'instance' ? <Badge label={t('mail.providers.sharedByServer')} tone="secondary" /> : null}
          {route.is_default ? <Badge label={t('mail.sending.default')} tone="secondary" /> : null}
        </View>
        {own ? (
          <Text className="text-[12px] leading-[17px] text-muted-foreground">
            {t('mail.providers.domains', { count: route.domain_count })}
            {maxBytes > 0 ? t('mail.sending.upTo', { size: megabytes(maxBytes) }) : null}
            {route.last_sent_at ? t('mail.sending.lastSent', { since: since(route.last_sent_at) }) : t('mail.sending.nothingSent')}
          </Text>
        ) : null}
        {own && spf ? (
          <Text className="text-[12px] leading-[17px] text-muted-foreground">
            <Trans t={t} i18nKey="mail.sending.spf" values={{ spf }} components={{ code: <Text selectable className="font-mono text-[12px] text-muted-foreground" /> }} />
          </Text>
        ) : null}
        {own && kind && !spf ? <Text className="text-[12px] leading-[17px] text-muted-foreground">{t('mail.sending.spfRelay')}</Text> : null}
        {route.last_error ? <Text className="text-[12px] leading-[17px] text-destructive">{t('mail.providers.lastError', { error: route.last_error })}</Text> : null}
      </View>
      {own ? (
        // the web's row buttons sit beside the text; a phone row has no room, so they wrap under it
        <View className="flex-row flex-wrap items-center gap-1">
          <Button label={t('mail.sending.sendTest')} size="sm" variant="outline" onPress={() => setTestOpen(true)} />
          <Button label={setupOpen ? t('mail.providers.hideSetup') : t('mail.providers.setup')} size="sm" variant="ghost" onPress={() => setSetupOpen((value) => !value)} />
          {canSetDefault ? (
            <Button label={route.is_default ? t('mail.sending.unsetDefault') : t('mail.sending.setDefault')} size="sm" variant="ghost" disabled={setDefault.isPending} onPress={() => saveDefault(route.is_default ? null : route.id)} />
          ) : null}
          <Button label={t('mail.providers.change')} size="sm" variant="ghost" onPress={onEdit} />
          <Button label={t('common:remove')} size="sm" variant="destructive" disabled={remove.isPending} onPress={removeRoute} />
        </View>
      ) : null}
      {problem ? <Note error>{problem}</Note> : null}
      {setupOpen ? <RouteSetup route={route} /> : null}
      {testOpen ? <SendTestDialog scope={scope} route={route} onClose={() => setTestOpen(false)} /> : null}
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </View>
  )
}

const STEP_ICONS: Record<'ok' | 'failed' | 'skipped', IconName> = { ok: 'checkCircle', failed: 'closeCircle', skipped: 'minusCircle' }

/** **Send test**: a message to an address the admin types, and the result of each step. */
function SendTestDialog({ scope, route, onClose }: { scope: ProviderScope; route: MailSendRouteView; onClose: () => void }) {
  const { t } = useTranslation('settings')
  const { colors } = useTheme()
  const { test } = useSendRouteWrites(scope)
  const [to, setTo] = useState('')
  const [result, setResult] = useState<MailSendRouteTest | null>(null)

  function submit() {
    const address = to.trim()
    if (!address || test.isPending) return
    setResult(null)
    test.mutate({ routeId: route.id, to: address }, { onSuccess: setResult })
  }

  const stepColor = { ok: presenceColors.online, failed: colors.destructive, skipped: colors.mutedForeground }
  return (
    <Dialog visible title={t('mail.sending.testTitle', { name: route.name })} description={t('mail.sending.testDescription')} onClose={onClose} footer={<Button label={t('mail.close')} variant="outline" onPress={onClose} />}>
      <View className="gap-3">
        <Input
          accessibilityLabel={t('mail.sending.testTo')}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          autoFocus
          placeholder="you@example.com"
          value={to}
          onChangeText={setTo}
          onSubmitEditing={submit}
          returnKeyType="send"
          accessory={<Button label={test.isPending ? t('mail.sending.testSending') : t('mail.sending.sendTest')} variant="outline" disabled={!to.trim() || test.isPending} onPress={submit} />}
        />
        {test.isError ? <Note error>{mailProblem(test.error, t('mail.sending.testFailed'))}</Note> : null}
        {result ? (
          <View accessibilityLabel={t('mail.sending.testAria', { name: route.name })} className="gap-1.5">
            {result.steps.map((step) => (
              <View key={step.name} className="flex-row items-start gap-2">
                <View className="mt-0.5">
                  <Icon name={STEP_ICONS[step.status]} size={16} color={stepColor[step.status]} />
                </View>
                <View accessibilityLabel={`${step.name}${t('mail.sending.stepStatus', { status: t(`mail.sending.stepStates.${step.status}`) })}`} className="min-w-0 flex-1">
                  <Text className="font-noto-medium text-[13px] text-foreground">{step.name}</Text>
                  {step.detail ? <Text className="text-[12px] leading-[17px] text-muted-foreground">{step.detail}</Text> : null}
                </View>
              </View>
            ))}
          </View>
        ) : null}
        {route.last_sent_at ? <Text className="text-[12px] text-muted-foreground">{t('mail.sending.lastSentAt', { date: dateTime(route.last_sent_at) })}</Text> : null}

      </View>
    </Dialog>
  )
}

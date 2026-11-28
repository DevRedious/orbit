/** The web's `ProviderSetup.tsx`: what to set up at an incoming provider, and **Also send through this provider**. */
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ScrollView, View } from 'react-native'

import type { MailProviderSetup } from '@orbit/api/generated/types.gen'
import type { MailProviderView, ProviderScope } from '../../../data/mail-domains-api'
import type { MailSendRouteView } from '../../../data/mail-sending-api'
import { useMailSendRoutes } from '../../../hooks/mail-domains'
import { useTheme } from '../../../theme'
import { Button, Icon, LabelTip, Text } from '../../../ui'
import { CopyButton } from './DomainRecords'
import { ProviderSendRouteForm } from './SendRouteForm'
import { RouteCreatedDialog } from './SendRouteList'

/** The secrets Orbit makes for a provider, which have words in `settings:mail.setup.secrets`. */
const SECRET_NAMES = ['signing_secret', 'basic_user', 'basic_password'] as const
const isSecretName = (name: string): name is (typeof SECRET_NAMES)[number] => (SECRET_NAMES as readonly string[]).includes(name)

/** One value to paste at the provider, with a copy button. */
function CopyRow({ label, value }: { label: string; value: string }) {
  return (
    <View className="gap-1">
      <Text className="font-noto-medium text-[12px] text-muted-foreground">{label}</Text>
      <View className="flex-row items-start gap-1 rounded-md border border-border bg-muted/40 px-2 py-1">
        <Text selectable className="min-w-0 flex-1 py-0.5 font-mono text-[12px] leading-[17px]">
          {value}
        </Text>
        <CopyButton text={value} label={label} />
      </View>
    </View>
  )
}

/**
 * What to set up at the provider: the webhook URL, the steps and (Cloudflare) the Email Worker. `generated` holds the
 * secrets Orbit made, which only the create answer has. With `provider`: **Also send through this provider**.
 */
export function ProviderSetup({ setup, generated, provider, scope }: { setup: MailProviderSetup; generated?: Record<string, string> | null; provider?: MailProviderView; scope?: ProviderScope }) {
  const { t } = useTranslation('settings')
  const { colors } = useTheme()
  const secrets = Object.entries(generated ?? {})
  return (
    <View className="gap-4">
      {secrets.length > 0 ? (
        <View accessibilityRole="alert" className="gap-1 rounded-lg border border-border bg-card p-3">
          <View className="flex-row items-center gap-1.5">
            <Icon name="danger" size={16} color={colors.foreground} />
            <Text className="min-w-0 flex-1 font-noto-medium text-[13px] text-foreground">{t('mail.setup.copyNow')}</Text>
          </View>
          <Text className="text-[12px] leading-[17px] text-muted-foreground">{t('mail.setup.copyNowHint')}</Text>
        </View>
      ) : null}
      <CopyRow label={t('mail.setup.webhookUrl')} value={setup.webhook_url} />
      {secrets.map(([name, value]) => (
        <CopyRow key={name} label={isSecretName(name) ? t(`mail.setup.secrets.${name}`) : name} value={value} />
      ))}
      <View className="gap-1.5">
        {setup.steps.map((step, index) => (
          <View key={step} className="flex-row gap-1.5">
            <Text className="w-4 text-[13px] leading-[19px] text-muted-foreground">{`${index + 1}.`}</Text>
            <Text className="min-w-0 flex-1 text-[13px] leading-[19px] text-foreground">{step}</Text>
          </View>
        ))}
      </View>
      {setup.worker_script ? (
        <View className="gap-1">
          <View className="flex-row items-center justify-between gap-2">
            <Text className="font-noto-medium text-[12px] text-muted-foreground">{t('mail.setup.workerScript')}</Text>
            <CopyButton text={setup.worker_script} label={t('mail.setup.script')} />
          </View>
          <ScrollView nestedScrollEnabled className="max-h-72 rounded-md border border-border bg-muted/40">
            <Text selectable className="p-2 font-mono text-[12px] leading-[17px]">
              {setup.worker_script}
            </Text>
          </ScrollView>
        </View>
      ) : null}
      {provider && scope ? <ProviderSendRoute provider={provider} scope={scope} /> : null}
    </View>
  )
}

/** **Also send through this provider**, or the route that already does. */
function ProviderSendRoute({ provider, scope }: { provider: MailProviderView; scope: ProviderScope }) {
  const { t } = useTranslation('settings')
  const routes = useMailSendRoutes(scope)
  const [adding, setAdding] = useState(false)
  const [created, setCreated] = useState<MailSendRouteView | null>(null)
  if (!routes.data) return null
  const route = routes.data.routes.find((entry) => entry.provider_id === provider.id)
  const allowed = scope === 'instance' || routes.data.workspace_providers_enabled
  if (!route && !allowed) return null
  return (
    <View className="gap-2 border-t border-border pt-3">
      <LabelTip
        label={route ? t('mail.setup.alsoSends', { name: route.name }) : t('mail.setup.sendToo')}
        className="font-noto-medium text-[13px] text-foreground"
        text={t('mail.setup.sendTooHint')}
      />
      {route ? null : (
        <View className="flex-row">
          <Button label={t('mail.setup.alsoSendThrough')} variant
="outline" size="sm" onPress={() => setAdding(true)} />
        </View>
      )}
      {adding ? <ProviderSendRouteForm scope={scope} provider={provider} onClose={() => setAdding(false)} onCreated={setCreated} /> : null}
      {created ? <RouteCreatedDialog created={created} onClose={() => setCreated(null)} /> : null}
    </View>
  )
}

/**
 * The web's `MailConnections` (`MailProvidersPage.tsx`): one card for the providers of a scope. Incoming providers
 * receive a domain's mail and pass it to Orbit; outgoing routes send it. Settings → Mail → Providers uses the
 * `workspace` scope, Admin → Mail → Providers the `instance` one.
 */
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import type { MailProviderView, ProviderScope } from '../../../data/mail-domains-api'
import { mailProblem, PROVIDER_LABELS, since } from '../../../data/mail-settings'
import { useMailProviders, useProviderWrites } from '../../../hooks/mail-domains'
import { useTheme } from '../../../theme'
import { Button, Icon, Text } from '../../../ui'
import { ActionSheet, ConfirmDialog, type ConfirmRequest, Dialog } from '../Dialog'
import { Badge, Note, SettingsCard } from '../Shell'
import { ProviderForm } from './ProviderForm'
import { ProviderSetup } from './ProviderSetup'
import { OutgoingRoutes } from './SendRouteList'

type Direction = 'incoming' | 'outgoing'

/** **Add provider** asks which one. `hostname` fills the SPF of a direct route. */
export function ProviderConnections({ scope, hostname }: { scope: ProviderScope; hostname?: string | null }) {
  const { t } = useTranslation('settings')
  const { colors } = useTheme()
  const providers = useMailProviders(scope)
  const [adding, setAdding] = useState<Direction | null>(null)
  const [menu, setMenu] = useState(false)
  const turnedOff = scope === 'workspace' && providers.data !== undefined && !providers.data.workspace_providers_enabled
  const canAdd = scope === 'instance' || providers.data?.workspace_providers_enabled === true

  return (
    <>
      {turnedOff ? (
        <View accessibilityRole="alert" className="gap-1 rounded-lg border border-border bg-card p-3">
          <View className="flex-row items-center gap-1.5">
            <Icon name="infoCircle" size={16} color={colors.foreground} />
            <Text className="min-w-0 flex-1 font-noto-medium text-[13px] text-foreground">{t('mail.providers.workspaceOff')}</Text>
          </View>
          <Text className="text-[13px] leading-[19px] text-muted-foreground">{t('mail.providers.workspaceOffHint')}</Text>
        </View>
      ) : null}
      <SettingsCard
        title={t('mail.providers.title')}
        description={scope === 'instance' ? t('mail.providers.instanceDescription') : t('mail.providers.workspaceDescription')}
        actions={canAdd ? <Button label={t('mail.providers.add')} icon="plus" size="sm" onPress={() => setMenu(true)} /> : undefined}
        flush
      >
        <SectionHeading>{t('mail.providers.incoming')}</SectionHeading>
        <IncomingProviders scope={scope} adding={adding === 'incoming'} onAddClose={() => setAdding(null)} />
        <SectionHeading divided>{t('mail.providers.outgoing')}</SectionHeading>
        <OutgoingRoutes scope={scope} hostname={hostname} adding={adding === 'outgoing'} onAddClose={() => setAdding(null)} />
      </SettingsCard>
      <ActionSheet
        visible={menu}
        title={t('mail.providers.add')}
        onClose={() => setMenu(false)}
        actions={[
          { label: t('mail.providers.addIncoming'), icon: 'directInbox', onPress: () => setAdding('incoming') },
          { label: t('mail.providers.addOutgoing'), icon: 'send', onPress: () => setAdding('outgoing') },
        ]}
      />
    </>
  )
}

function SectionHeading({ children, divided = false }: { children: string; divided?: boolean }) {
  return (
    <View className={`border-b border-border bg-muted/40 px-4 py-2 ${divided ? 'border-t' : ''}`}>
      <Text accessibilityRole="header" className="font-noto-medium text-[12px] text-muted-foreground">
        {children}
      </Text>
    </View>
  )
}

/** The incoming providers of `scope`. Each own provider shows what to set up at the provider; secrets Orbit makes show once. */
function IncomingProviders({ scope, adding, onAddClose }: { scope: ProviderScope; adding: boolean; onAddClose: () => void }) {
  const { t } = useTranslation(['settings', 'common'])
  const providers = useMailProviders(scope)
  const [editing, setEditing] = useState<MailProviderView | null>(null)
  // a provider with secrets that Orbit just made: shown once
  const [shown, setShown] = useState<{ provider: MailProviderView; title: string } | null>(null)

  return (
    <View>
      {providers.isPending ? (
        <View className="p-4">
          <Note loading>{t('mail.providers.loading')}</Note>
        </View>
      ) : null}
      {providers.isError ? (
        <View className="flex-row flex-wrap items-center gap-2 p-4">
          <Note error>{mailProblem(providers.error, t('mail.providers.loadFailed'))}</Note>
          <Button label={t('common:retry')} variant="ghost" size="sm" onPress={() => void providers.refetch()} />
        </View>
      ) : null}
      {providers.data ? <ListenerRow running={providers.data.listener.running} hostname={providers.data.listener.hostname} /> : null}
      {providers.data?.providers.map((provider) => (
        <ProviderRow key={provider.id} scope={scope} provider={provider} onEdit={() => setEditing(provider)} onNewSecret={(changed) => setShown({ provider: changed, title: t('mail.providers.newSecretFor', { name: changed.name }) })} />
      ))}
      {adding ? <ProviderForm scope={scope} onClose={onAddClose} onCreated={(created) => setShown({ provider: created, title: t('mail.providers.setUp', { name: created.name }) })} /> : null}
      {editing ? <ProviderForm scope={scope} provider={editing} onClose={() => setEditing(null)} /> : null}
      {shown?.provider.setup ? (
        <Dialog visible title={shown.title} description={t('mail.providers.doTheseSteps', { provider: PROVIDER_LABELS[shown.provider.kind] })} onClose={() => setShown(null)} footer={<Button label={t('common:done')} onPress={() => setShown(null)} />}>
          <ProviderSetup setup={shown.provider.setup} generated={shown.provider.generated_secrets} />
        </Dialog>
      ) : null}
    </View>
  )
}

/** This server's SMTP listener: domains without an incoming provider receive through it. */
function ListenerRow({ running, hostname }: { running: boolean; hostname?: string | null }) {
  const { t } = useTranslation('settings')
  return (
    <View className="gap-0.5 px-4 py-3">
      <View className="flex-row flex-wrap items-center gap-2">
        <Text className="font-noto-medium text-[13px] text-foreground">{t('mail.providers.listener')}</Text>
        <Badge label={t('mail.providers.server')} tone="secondary" />
        <Badge label={running ? t('mail.providers.listenerRunning') : t('mail.providers.listenerOff')} tone={running ? 'outline' : 'destructive'} />
      </View>
      <Text className="text-[12px] leading-[17px] text-muted-foreground">
        {running ? t('mail.providers.listenerHint', { mx: hostname ? t('mail.providers.listenerMx', { hostname }) : '' }) : t('mail.providers.listenerOffHint')}
      </Text>
    </View>
  )
}

function ProviderRow({ scope, provider, onEdit, onNewSecret }: { scope: ProviderScope; provider: MailProviderView; onEdit: () => void; onNewSecret: (changed: MailProviderView) => void }) {
  const { t } = useTranslation(['settings', 'common'])
  const { remove, update } = useProviderWrites(scope)
  // Orbit makes these secrets, so Orbit can replace them
  const madeByOrbit = provider.kind === 'cloudflare' || provider.kind === 'postmark'
  const [open, setOpen] = useState(false)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  // the web's toasts
  const [problem, setProblem] = useState<string | null>(null)
  const own = provider.setup !== null && provider.setup !== undefined

  const removeProvider = () =>
    setConfirm({
      title: t('mail.providers.removeTitle', { name: provider.name }),
      description: t('mail.providers.removeDescription'),
      confirmLabel: t('common:remove'),
      danger: true,
      onConfirm: () => {
        setProblem(null)
        remove.mutate(provider.id, { onError: (error) => setProblem(mailProblem(error, t('mail.providers.removeFailed'))) })
      },
    })

  const newSecret = () =>
    setConfirm({
      title: t('mail.providers.newSecretTitle', { name: provider.name }),
      description: provider.kind === 'cloudflare' ? t('mail.providers.newSecretCloudflare') : t('mail.providers.newSecretPostmark'),
      confirmLabel: t('mail.providers.makeNewSecret'),
      danger: true,
      onConfirm: () => {
        setProblem(null)
        update.mutate({ providerId: provider.id, body: { regenerate_secrets: true } }, { onSuccess: onNewSecret, onError: (error) => setProblem(mailProblem(error, t('mail.providers.newSecretFailed'))) })
      },
    })

  return (
    <View className="gap-2 border-t border-border px-4 py-3">
      <View className="gap-0.5">
        <View className="flex-row flex-wrap items-center gap-2">
          <Text className="font-noto-medium text-[13px] text-foreground">{provider.name}</Text>
          <Badge label={PROVIDER_LABELS[provider.kind]} tone="outline" />
          {scope === 'workspace' && provider.scope === 'instance' ? <Badge label={t('mail.providers.sharedByServer')} tone="secondary" /> : null}
        </View>
        <Text className="text-[12px] leading-[17px] text-muted-foreground">
          {t('mail.providers.domains', { count: provider.domain_count })}
          {provider.last_received_at ? t('mail.providers.lastMessage', { since: since(provider.last_received_at) }) : t('mail.providers.noMessage')}
        </Text>
        {provider.last_error ? <Text className="text-[12px] leading-[17px] text-destructive">{t('mail.providers.lastError', { error: provider.last_error })}</Text> : null}
      </View>
      {own ? (
        <View className="-ml-2 flex-row flex-wrap items-center gap-1">
          <Button label={open ? t('mail.providers.hideSetup') : t('mail.providers.setup')} variant="outline" size="sm" onPress={() => setOpen(!open)} />
          <Button label={t('mail.providers.change')} variant="ghost" size="sm" onPress={onEdit} />
          {madeByOrbit ? <Button label={t('mail.providers.newSecret')} variant="ghost" size="sm" disabled={update.isPending} onPress={newSecret} /> : null}
          <Button label={t('common:remove')} variant
="ghost" size="sm" disabled={remove.isPending} onPress={removeProvider} />
        </View>
      ) : null}
      {problem ? <Note error>{problem}</Note> : null}
      {open && provider.setup ? <ProviderSetup setup={provider.setup} provider={provider} scope={scope} /> : null}
    </View>
  )
}

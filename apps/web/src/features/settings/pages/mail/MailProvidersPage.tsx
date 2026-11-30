import { useState } from 'react'
import { toast } from 'sonner'
import { useTranslation } from 'react-i18next'
import { Add, DirectInbox, InfoCircle, Send2 } from 'reicon-react'
import type { MailProviderView } from '@orbit/api/generated/types.gen'
import { confirmAction } from '@/components/common/confirmAction'
import { Modal } from '@/components/common/Modal'
import { SettingsCard } from '@/components/common/SettingsCard'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useDeleteProvider, useUpdateProvider } from '@/features/mail/api/mutations'
import { useMailProviders, type ProviderScope } from '@/features/mail/api/queries'
import { useCan } from '@/features/workspaces/permissions'
import { MailManagersOnly } from './MailDomainsPage'
import { mailProblem, PROVIDER_LABELS, since } from './mailSettingsLib'
import { ProviderForm } from './ProviderForm'
import { ProviderSetup } from './ProviderSetup'
import { OutgoingRoutes } from './MailSendingPage'

/** Settings → Mail → Providers: the workspace's incoming providers and outgoing routes, and the server's ones it may use. */
export function MailProvidersPage() {
  const { t } = useTranslation('settings')
  if (!useCan('mail.manage')) return <MailManagersOnly title={t('mail.providers.title')} />
  return <MailConnections scope="workspace" />
}

type Direction = 'incoming' | 'outgoing'

/**
 * One card for the providers of `scope` (Admin → Mail → Providers for `instance`): incoming providers receive a domain's mail and
 * pass it to Orbit, outgoing routes send it. **Add provider** asks which one. `hostname` fills the SPF of a direct route.
 */
export function MailConnections({ scope, hostname }: { scope: ProviderScope; hostname?: string | null }) {
  const { t } = useTranslation('settings')
  const providers = useMailProviders(scope)
  const [adding, setAdding] = useState<Direction | null>(null)
  const turnedOff = scope === 'workspace' && providers.data !== undefined && !providers.data.workspace_providers_enabled
  const canAdd = scope === 'instance' || providers.data?.workspace_providers_enabled === true

  return (
    <>
      {turnedOff ? (
        <Alert>
          <InfoCircle />
          <AlertTitle>{t('mail.providers.workspaceOff')}</AlertTitle>
          <AlertDescription>{t('mail.providers.workspaceOffHint')}</AlertDescription>
        </Alert>
      ) : null}
      <SettingsCard
        title={t('mail.providers.title')}
        description={
          scope === 'instance'
            ? t('mail.providers.instanceDescription')
            : t('mail.providers.workspaceDescription')
        }
        actions={
          canAdd ? (
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger render={<Button type="button"><Add />{t('mail.providers.add')}</Button>} />
              <DropdownMenuContent align="end" className="w-auto min-w-56">
                <DropdownMenuItem onClick={() => setAdding('incoming')}><DirectInbox />{t('mail.providers.addIncoming')}</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setAdding('outgoing')}><Send2 />{t('mail.providers.addOutgoing')}</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : undefined
        }
        flush
      >
        <div className="flex flex-col divide-y">
          <SectionHeading>{t('mail.providers.incoming')}</SectionHeading>
          <IncomingProviders scope={scope} adding={adding === 'incoming'} onAddClose={() => setAdding(null)} />
          <SectionHeading>{t('mail.providers.outgoing')}</SectionHeading>
          <OutgoingRoutes scope={scope} hostname={hostname} adding={adding === 'outgoing'} onAddClose={() => setAdding(null)} />
        </div>
      </SettingsCard>
    </>
  )
}

function SectionHeading({ children }: { children: string }) {
  return <h3 className="m-0 bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground">{children}</h3>
}

/** The incoming providers of `scope`. Each own provider shows what to set up at the provider; secrets Orbit makes show once. */
function IncomingProviders({ scope, adding, onAddClose }: { scope: ProviderScope; adding: boolean; onAddClose: () => void }) {
  const { t } = useTranslation('settings')
  const providers = useMailProviders(scope)
  const [editing, setEditing] = useState<MailProviderView | null>(null)
  // a provider with secrets that Orbit just made: shown once
  const [shown, setShown] = useState<{ provider: MailProviderView; title: string } | null>(null)

  return (
    <>
      {providers.isPending ? <p role="status" className="m-0 p-4 text-sm text-muted-foreground">{t('mail.providers.loading')}</p> : null}
      {providers.isError ? (
        <p role="alert" className="m-0 p-4 text-sm text-destructive">
          {mailProblem(providers.error, t('mail.providers.loadFailed'))}{' '}
          <Button variant="ghost" onClick={() => void providers.refetch()}>{t('retry')}</Button>
        </p>
      ) : null}
      {providers.data ? <ListenerRow running={providers.data.listener.running} hostname={providers.data.listener.hostname} /> : null}
      {providers.data?.providers.map((provider) => (
        <ProviderRow
          key={provider.id}
          scope={scope}
          provider={provider}
          onEdit={() => setEditing(provider)}
          onNewSecret={(changed) => setShown({ provider: changed, title: t('mail.providers.newSecretFor', { name: changed.name }) })}
        />
      ))}
      {adding ? (
        <ProviderForm scope={scope} onClose={onAddClose} onCreated={(created) => setShown({ provider: created, title: t('mail.providers.setUp', { name: created.name }) })} />
      ) : null}
      {editing ? <ProviderForm scope={scope} provider={editing} onClose={() => setEditing(null)} /> : null}
      {shown?.provider.setup ? (
        <Modal title={shown.title} description={t('mail.providers.doTheseSteps', { provider: PROVIDER_LABELS[shown.provider.kind] })} onClose={() => setShown(null)}>
          <ProviderSetup setup={shown.provider.setup} generated={shown.provider.generated_secrets} />
        </Modal>
      ) : null}
    </>
  )
}

/** This server's SMTP listener: domains without an incoming provider receive through it. */
function ListenerRow({ running, hostname }: { running: boolean; hostname?: string | null }) {
  const { t } = useTranslation('settings')
  return (
    <div className="flex flex-col gap-0.5 px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[0.8125rem] font-medium text-foreground">{t('mail.providers.listener')}</span>
        <Badge variant="secondary">{t('mail.providers.server')}</Badge>
        <Badge variant={running ? 'outline' : 'destructive'}>{running ? t('mail.providers.listenerRunning') : t('mail.providers.listenerOff')}</Badge>
      </div>
      <span className="text-xs text-muted-foreground">
        {running
          ? t('mail.providers.listenerHint', { mx: hostname ? t('mail.providers.listenerMx', { hostname }) : '' })
          : t('mail.providers.listenerOffHint')}
      </span>
    </div>
  )
}

function ProviderRow({
  scope,
  provider,
  onEdit,
  onNewSecret,
}: {
  scope: ProviderScope
  provider: MailProviderView
  onEdit: () => void
  onNewSecret: (changed: MailProviderView) => void
}) {
  const { t } = useTranslation('settings')
  const remove = useDeleteProvider(scope)
  const update = useUpdateProvider(scope)
  // Orbit makes these secrets, so Orbit can replace them
  const madeByOrbit = provider.kind === 'cloudflare' || provider.kind === 'postmark'
  const [open, setOpen] = useState(false)
  const own = provider.setup !== null && provider.setup !== undefined

  async function removeProvider() {
    const confirmed = await confirmAction({
      title: t('mail.providers.removeTitle', { name: provider.name }),
      description: t('mail.providers.removeDescription'),
      confirmLabel: t('remove'),
      danger: true,
    })
    if (!confirmed) return
    remove.mutate(provider.id, {
      onSuccess: () => toast(t('mail.providers.removed', { name: provider.name })),
      onError: (error) => toast.error(mailProblem(error, t('mail.providers.removeFailed'))),
    })
  }

  async function newSecret() {
    const confirmed = await confirmAction({
      title: t('mail.providers.newSecretTitle', { name: provider.name }),
      description: provider.kind === 'cloudflare' ? t('mail.providers.newSecretCloudflare') : t('mail.providers.newSecretPostmark'),
      confirmLabel: t('mail.providers.makeNewSecret'),
      danger: true,
    })
    if (!confirmed) return
    update.mutate(
      { providerId: provider.id, body: { regenerate_secrets: true } },
      {
        onSuccess: onNewSecret,
        onError: (error) => toast.error(mailProblem(error, t('mail.providers.newSecretFailed'))),
      },
    )
  }

  return (
    <div className="flex flex-col gap-3 px-4 py-3">
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex min-w-0 flex-[1_1_16rem] flex-col gap-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[0.8125rem] font-medium text-foreground">{provider.name}</span>
            <Badge variant="outline">{PROVIDER_LABELS[provider.kind]}</Badge>
            {scope === 'workspace' && provider.scope === 'instance' ? <Badge variant="secondary">{t('mail.providers.sharedByServer')}</Badge> : null}
          </div>
          <span className="text-xs text-muted-foreground">
            {t('mail.providers.domains', { count: provider.domain_count })}
            {provider.last_received_at ? t('mail.providers.lastMessage', { since: since(provider.last_received_at) }) : t('mail.providers.noMessage')}
          </span>
          {provider.last_error ? <span role="status" className="text-xs text-destructive">{t('mail.providers.lastError', { error: provider.last_error })}</span> : null}
        </div>
        {own ? (
          <div className="flex items-center gap-1">
            <Button type="button" variant="outline" size="sm" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? t('mail.providers.hideSetup') : t('mail.providers.setup')}</Button>
            <Button type="button" variant="ghost" size="sm" onClick={onEdit}>{t('mail.providers.change')}</Button>
            {madeByOrbit ? (
              <Button type="button" variant="ghost" size="sm" disabled={update.isPending} onClick={() => void newSecret()}>{t('mail.providers.newSecret')}</Button>
            ) : null}
            <Button type="button" variant="ghost" size="sm" className="text-destructive" disabled={remove.isPending} onClick={() => void removeProvider()}>{t('remove')}</Button>
          </div>
        ) : null}
      </div>
      {open && provider.setup ? <ProviderSetup setup={provider.setup} provider={provider} scope={scope} /> : null}
    </div>
  )
}

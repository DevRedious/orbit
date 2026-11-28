import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { ProviderMark } from '@/components/common/icons/ProviderMark'
import { Button, buttonVariants } from '@/components/ui/button'
import { useConnectGithub, useGithubConnection } from '@/features/github/api'
import { useCan } from '@/features/workspaces/permissions'

/** Shown in place of PR content when the member cannot use GitHub yet. Renders nothing when they are connected. */
export function ConnectGithubPrompt({ workspaceId }: { workspaceId: string }) {
  const { t } = useTranslation('pulls')
  const connection = useGithubConnection(workspaceId)
  const connect = useConnectGithub(workspaceId)
  const canManage = useCan('integrations.manage')
  const status = connection.data?.status
  if (!status || status === 'connected') return null

  const askAdmin = (problem: string) => <div className="flex flex-col items-center gap-3 py-10 text-center">
    <p className="max-w-sm text-sm text-muted-foreground">{problem} {canManage ? '' : t('connect.askAdmin')}</p>
    {canManage ? <Link className={buttonVariants({ variant: 'outline' })} to="/settings/github">{t('connect.openSettings')}</Link> : null}
  </div>

  if (status === 'needs_recreate') return askAdmin(t('connect.needsRecreate'))
  if (status === 'unavailable') return askAdmin(t('connect.unavailable'))
  const broken = status === 'broken'
  return <div className="flex flex-col items-center gap-3 py-10 text-center">
    <span className="text-foreground [&_svg]:size-6"><ProviderMark provider="github" /></span>
    <p className="max-w-sm text-sm text-muted-foreground">{broken ? t('connect.broken') : t('connect.connectToSee')}</p>
    <Button disabled={connect.isPending} onClick={() => connect.mutate()}>{broken ? t('connect.reconnect') : t('connect.connect')}</Button>
    {connect.isError ? <p role="alert" className="text-xs text-destructive">{t('connect.startFailed')}</p> : null}
  </div>
}

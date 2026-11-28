import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { confirmAction } from '@/components/common/confirmAction'
import { ProviderMark } from '@/components/common/icons/ProviderMark'
import { SettingsCard } from '@/components/common/SettingsCard'
import { Button } from '@/components/ui/button'
import { type FinishResult, useConnectGithub, useDisconnectGithub, useFinishGithub, useGithubConnection } from '@/features/github/api'
import { ConnectGithubPrompt } from '@/features/github/components/ConnectGithubPrompt'
import { RowIcon, SettingsRow } from '@/features/settings/components/SettingsParts'
import { useWorkspace } from '@/features/workspaces/workspaceContext'
import { loadFailed } from '@/lib/connection'
import { i18n } from '@/i18n'

/** The label is `githubAccount.results.<result>`. */
const RESULTS: Record<FinishResult, { ok: boolean }> = {
  connected: { ok: true },
  failed: { ok: false },
  taken: { ok: false },
  mismatch: { ok: false },
}

function showResult(result: FinishResult) {
  const shown = RESULTS[result]
  // The id keeps it to one toast when an effect runs again (StrictMode).
  ;(shown.ok ? toast.success : toast.error)(i18n.t(`settings:githubAccount.results.${result}`), { id: 'github-connect' })
}

/** Account settings → GitHub: the member's own GitHub account, used to review pull requests as themselves. */
export function GithubAccountPage() {
  const { t } = useTranslation('settings')
  const { workspace } = useWorkspace()
  const query = useGithubConnection(workspace.id)
  const connect = useConnectGithub(workspace.id)
  const disconnect = useDisconnectGithub(workspace.id)
  const [params, setParams] = useSearchParams()
  // the flow finishes in the workspace it started in (the member may have switched workspace on the way)
  const [finishIn] = useState(() => params.get('workspace') ?? workspace.id)
  const finish = useFinishGithub(finishIn)
  const finishOnce = finish.mutate
  const result = params.get('github')
  const token = params.get('token')
  const finished = useRef<string | null>(null)

  useEffect(() => {
    if (!result) return
    // GitHub sent the browser back: connect as the signed-in member, once for each token.
    if (result === 'finish' && token && finished.current !== token) {
      finished.current = token
      finishOnce(token, { onSuccess: showResult })
    } else if (result === 'failed') showResult('failed')
    setParams({}, { replace: true })
  }, [result, token, setParams, finishOnce])

  const description = t('githubAccount.description', { name: workspace.name })
  if (loadFailed(query)) return <SettingsCard title="GitHub" description={description}>{t('githubAccount.loadFailed')}</SettingsCard>
  if (query.data === undefined) return <SettingsCard title="GitHub" description={description}>{t('githubAccount.loading')}</SettingsCard>
  const { status, login } = query.data
  if (status === 'unavailable' || status === 'needs_recreate') {
    return <SettingsCard title="GitHub" description={description}><ConnectGithubPrompt workspaceId={workspace.id} /></SettingsCard>
  }

  async function confirmDisconnect() {
    const confirmed = await confirmAction({
      title: t('githubAccount.disconnectTitle'),
      description: t('githubAccount.disconnectDescription'),
      confirmLabel: t('githubAccount.disconnect'),
      danger: true,
    })
    if (confirmed) disconnect.mutate(undefined, { onSuccess: () => toast(t('githubAccount.disconnected')) })
  }

  return <SettingsCard title="GitHub" description={description} flush>
    <SettingsRow className="flex-nowrap">
      <RowIcon className="text-foreground"><ProviderMark provider="github" /></RowIcon>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-[13px] font-medium text-foreground">{login ?? 'GitHub'}</span>
        <span className="text-xs text-muted-foreground/70">{status === 'connected' ? t('githubAccount.connected') : status === 'broken' ? t('githubAccount.broken') : t('githubAccount.notConnected')}</span>
      </div>
      {status === 'connected'
        ? <Button variant="ghost" aria-label={t('githubAccount.disconnectAria')} disabled={disconnect.isPending} onClick={() => void confirmDisconnect()}>{t('githubAccount.disconnect')}</Button>
        : <Button variant="outline" disabled={connect.isPending} onClick={() => connect.mutate()}>{status === 'broken' ? t('githubAccount.reconnect') : t('githubAccount.connect')}</Button>}
    </SettingsRow>
    {connect.isError || disconnect.isError ? <SettingsRow role="alert" className="text-[13px] text-destructive">{connect.isError ? t('githubAccount.connectFailed') : t('githubAccount.disconnectFailed')}</SettingsRow> : null}
  </SettingsCard>
}

import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { GithubPullDetail } from '@orbit/api/generated/types.gen'
import type { ReviewSummary } from '@orbit/api/github'
import { cn } from 'cn'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { i18n } from '@/i18n'

const DOT: Record<string, string> = { success: 'bg-emerald-500', failure: 'bg-red-500', pending: 'bg-amber-500', neutral: 'bg-muted-foreground' }
const row = 'flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left text-xs'

function Row({ label, children }: { label: string; children: ReactNode }) {
  return <><span className="text-muted-foreground">{label}</span><span className="flex min-w-0 items-center gap-1.5 text-foreground">{children}</span></>
}

const names = (logins: string[]) => logins.length === 1 ? logins[0]
  : logins.length === 2 ? i18n.t('pulls:overlay.summary.twoNames', { first: logins[0], second: logins[1] })
    : i18n.t('pulls:overlay.summary.moreNames', { first: logins[0], number: logins.length - 1 })

/** Where the pull request stands, in four short rows: what to read, who decided, what waits for the member, and CI. */
export function PullSummary({ pull, summary, onNextThread }: { pull: GithubPullDetail; summary: ReviewSummary; onNextThread: () => void }) {
  const { t } = useTranslation('pulls', { keyPrefix: 'overlay.summary' })
  const checks = pull.checks
  const failed = checks.runs.filter((run) => run.state === 'failure').length
  const running = checks.runs.filter((run) => run.state === 'pending').length
  const checkText = checks.runs.length === 0 ? t('noChecks')
    : failed > 0 ? t('failed', { failed, total: checks.runs.length })
      : running > 0 ? t('running', { running, total: checks.runs.length })
        : t('passed', { count: checks.runs.length })
  return <section aria-label={t('label')} className="grid shrink-0 grid-cols-[auto_1fr] gap-x-3 gap-y-0 border-b p-1.5 text-xs [&>*]:py-1.5 [&>*:nth-child(odd)]:pl-2">
    <Row label={t('files')}>
      <span className="tabular-nums">{t('viewed', { count: summary.viewed, total: summary.toReview })}</span>
      {summary.aside > 0 ? <span className="text-muted-foreground tabular-nums">{t('setAside', { count: summary.aside })}</span> : null}
    </Row>
    <Row label={t('reviews')}>
      {summary.approved.length === 0 && summary.changesRequested.length === 0 ? <span className="text-muted-foreground">{t('noReviews')}</span> : null}
      {summary.changesRequested.length > 0 ? <span className="truncate text-red-600 dark:text-red-400">{t('changesRequested', { names: names(summary.changesRequested) })}</span>
        : summary.approved.length > 0 ? <span className="truncate text-emerald-700 dark:text-emerald-400">{t('approved', { names: names(summary.approved) })}</span> : null}
    </Row>
    <Row label={t('threads')}>
      {summary.openThreads === 0 ? <span className="text-muted-foreground">{summary.resolvedThreads > 0 ? t('allResolved', { count: summary.resolvedThreads }) : t('noThreads')}</span> : <>
        <button type="button" className="tabular-nums underline-offset-2 hover:underline" onClick={onNextThread}>{t('open', { count: summary.openThreads })}</button>
        {summary.needYou > 0 ? <span className="rounded-full bg-primary px-1.5 py-px text-[11px] font-medium text-primary-foreground tabular-nums">{t('forYou', { count: summary.needYou })}</span> : null}
      </>}
    </Row>
    <Row label={t('checks')}>
      {checks.runs.length === 0 ? <span className="text-muted-foreground">{checkText}</span> : <Popover>
        <PopoverTrigger className="-mx-1 flex items-center gap-1.5 rounded px-1 hover:bg-muted">
          <span className={cn('size-2 rounded-full', DOT[checks.state] ?? DOT.neutral)} /><span className="tabular-nums">{checkText}</span>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-72 p-1">
          <ul className="flex flex-col">{checks.runs.map((run) => <li key={run.name}>
            <a href={run.url ?? pull.html_url} target="_blank" rel="noopener noreferrer" className={cn(row, 'hover:bg-muted')}>
              <span className={cn('size-2 shrink-0 rounded-full', DOT[run.state] ?? DOT.neutral)} /><span className="truncate">{run.name}</span>
            </a>
          </li>)}</ul>
        </PopoverContent>
      </Popover>}
    </Row>
  </section>
}

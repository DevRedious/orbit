import { cn } from 'cn'
import { useTranslation } from 'react-i18next'
import type { GithubActor } from '@orbit/api/generated/types.gen'

type State = 'open' | 'draft' | 'merged' | 'closed'
const STATE: Record<State, string> = {
  open: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400',
  draft: 'bg-muted text-muted-foreground',
  merged: 'bg-violet-500/12 text-violet-700 dark:text-violet-400',
  closed: 'bg-red-500/12 text-red-700 dark:text-red-400',
}

/** GitHub's state of a pull request as a small pill: open, draft, merged or closed. */
export function PullStateBadge({ state, className }: { state: string; className?: string }) {
  const { t } = useTranslation('pulls')
  const shown: State = Object.hasOwn(STATE, state) ? state as State : 'open'
  return <span className={cn('inline-flex h-5 shrink-0 items-center rounded-full px-2 text-[11px] font-medium', STATE[shown], className)}>{t(`state.${shown}`)}</span>
}

/** A GitHub account's picture (GitHub serves it; `img-src` allows https). */
export function GithubAvatar({ actor, size = 20 }: { actor: GithubActor; size?: number }) {
  return actor.avatar_url
    ? <img src={actor.avatar_url} alt="" width={size} height={size} className="shrink-0 rounded-full bg-muted" style={{ width: size, height: size }} loading="lazy" />
    : <span aria-hidden className="shrink-0 rounded-full bg-muted" style={{ width: size, height: size }} />
}

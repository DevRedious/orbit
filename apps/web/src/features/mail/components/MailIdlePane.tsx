import { useTranslation } from 'react-i18next'
import { DirectboxNotif, TickCircle } from 'reicon-react'
import type { CommandId } from '@/shortcuts/commands'
import { Shortcut } from '@/shortcuts/Shortcut'

/** The keys the idle pane teaches: the ones used many times a day. */
const KEYS = [
  { id: 'mail.compose', label: 'compose' },
  { id: 'mail.down', label: 'down' },
  { id: 'mail.up', label: 'up' },
  { id: 'mail.open', label: 'open' },
  { id: 'mail.reply', label: 'reply' },
  { id: 'mail.archive', label: 'archive' },
  { id: 'mail.search', label: 'search' },
] as const satisfies ReadonlyArray<{ id: CommandId; label: string }>

/**
 * The reading pane with no conversation open: how much is unread (or that all is read), and the keys that make the
 * list fast. Not a dead "select a conversation".
 */
export function MailIdlePane({ unread, inbox }: { unread: number; inbox: boolean }) {
  const { t } = useTranslation('mail')
  const caughtUp = inbox && unread === 0
  const Icon = caughtUp ? TickCircle : DirectboxNotif
  return (
    <div data-slot="mail-idle" className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 p-8 text-center">
      <div className="flex flex-col items-center gap-2">
        <span className="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Icon className="size-5" />
        </span>
        <p className="m-0 text-sm font-medium text-foreground">
          {caughtUp ? t('idle.caughtUp') : unread > 0 ? t('list.unread', { count: unread, shown: unread > 999 ? '999+' : unread }) : t('idle.noThread')}
        </p>
        <p className="m-0 max-w-64 text-xs text-muted-foreground">
          {caughtUp ? t('idle.caughtUpDescription') : t('idle.description')}
        </p>
      </div>
      <dl className="m-0 grid w-full max-w-64 grid-cols-[1fr_auto] gap-x-6 gap-y-2 rounded-xl border bg-card/50 px-4 py-3 text-left text-xs">
        {KEYS.map((key) => (
          <div key={key.id} className="contents">
            <dt className="text-muted-foreground">{t(`idle.keys.${key.label}`)}</dt>
            <dd className="m-0 justify-self-end"><Shortcut id={key.id} /></dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

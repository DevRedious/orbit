import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { PauseCircle, Sun } from 'reicon-react'
import type { MailMeMailbox } from '@orbit/api/generated/types.gen'
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { fullDate, timeOfDay } from '@/lib/format'
import { useWorkspace } from '@/features/workspaces/workspaceContext'
import { useSetVacation } from '@/features/mail/api/mutations'
import { useSendPolicy, useVacation } from '@/features/mail/api/queries'
import { problemText } from '@/features/mail/mailLib'
import { mayChangeVacation, vacationState } from '@/features/mail/mailStatus'

/** The vacation reply of one mailbox, while it is on (§9.1 U13), with **Turn off**. */
function VacationBanner({ mailbox, canManage, several }: { mailbox: MailMeMailbox; canManage: boolean; several: boolean }) {
  const { t } = useTranslation('mail')
  const vacation = useVacation(mailbox.id)
  const save = useSetVacation()
  // read when the banner shows: a reply that ends while the page is open goes with the next read
  const [now] = useState(() => new Date())
  const data = vacation.data
  if (!data || vacationState(data, now) !== 'on') return null
  // The owner of a personal mailbox, or a mail manager for a shared one. The server reads a personal mailbox's
  // vacation only for its owner (anyone else gets a 404), so a personal one that loaded is the viewer's own.
  const mayChange = mayChangeVacation(mailbox.kind, { owner: mailbox.kind === 'personal' && vacation.isSuccess, canManage })
  const address = mailbox.primary_address ?? mailbox.name
  const personal = mailbox.kind === 'personal'
  const body = data.ends_at
    ? t(personal ? 'vacation.bodyPersonalUntil' : 'vacation.bodySharedUntil', { address, date: fullDate(data.ends_at), time: timeOfDay(data.ends_at) })
    : t(personal ? 'vacation.bodyPersonal' : 'vacation.bodyShared', { address })
  return (
    <Alert data-slot="vacation-banner">
      <Sun />
      <AlertTitle>{several ? t('vacation.titleFor', { mailbox: mailbox.name }) : t('vacation.title')}</AlertTitle>
      <AlertDescription>{body}</AlertDescription>
      {mayChange ? (
        <AlertAction>
          <Button
            size="sm"
            variant="outline"
            disabled={save.isPending}
            onClick={() =>
              save.mutate(
                {
                  mailboxId: mailbox.id,
                  // the server replaces every field: send the rest as it is
                  body: {
                    enabled: false,
                    starts_at: data.starts_at ?? null,
                    ends_at: data.ends_at ?? null,
                    subject: data.subject,
                    body_html: data.body_html,
                    contacts_only: data.contacts_only,
                  },
                },
                {
                  onSuccess: () => toast(t('vacation.turnedOff')),
                  onError: (error) => toast.error(problemText(error, t('vacation.turnOffFailed'))),
                },
              )
            }
          >
            {t('vacation.turnOff')}
          </Button>
        </AlertAction>
      ) : null}
    </Alert>
  )
}

/** A banner for each mailbox in view whose vacation reply is on. */
export function VacationBanners({ mailboxes, canManage }: { mailboxes: MailMeMailbox[]; canManage: boolean }) {
  return mailboxes.map((mailbox) => <VacationBanner key={mailbox.id} mailbox={mailbox} canManage={canManage} several={mailboxes.length > 1} />)
}

/** Owners and admins: the workspace's sending is paused (bounces or complaints), and why. */
export function PausedBanner() {
  const { t } = useTranslation('mail')
  const { workspace } = useWorkspace()
  const policy = useSendPolicy(workspace.role === 'owner' || workspace.role === 'admin')
  if (!policy.data?.paused_at) return null
  return (
    <Alert data-slot="paused-banner" variant="destructive">
      <PauseCircle />
      <AlertTitle>{t('paused.title')}</AlertTitle>
      <AlertDescription>
        {policy.data.pause_reason ? `${policy.data.pause_reason} ` : null}
        {t('paused.body')}
      </AlertDescription>
    </Alert>
  )
}

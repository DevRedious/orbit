import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { Archive, ArrowLeft, DirectInbox, More, ShieldCross, Sms as Mail, Star, Tag, Trash, Undo } from 'reicon-react'
import { Link } from 'react-router'
import { cn } from 'cn'
import type { MailLabel, MailThreadDetail } from '@orbit/api/generated/types.gen'
import { ColorDot } from '@/components/common/ColorDot'
import { PaneHeader } from '@/components/common/Pane'
import { Tip } from '@/components/common/Tip'
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { printPage } from '@/lib/print'
import { folderLabel, foldedRange } from '@/features/mail/mailLib'
import type { CommandId } from '@/shortcuts/commands'
import { Shortcut } from '@/shortcuts/Shortcut'
import { ThreadReply, type ThreadReplyHandle } from '@/features/mail/compose/ThreadReply'
import { MailEmptyState } from './MailEmptyState'
import { MessageItem } from './MessageItem'
import { useMailAvatar } from './useMailAvatar'

/** Which threads of a target have a label. */
export type LabelState = 'all' | 'some' | 'none'

/** The label picker of the open thread and of the bulk bar (`l`). */
export function LabelMenu({
  labels,
  state,
  onToggle,
  open,
  onOpenChange,
  canManage,
}: {
  labels: MailLabel[]
  state: (labelId: string) => LabelState
  onToggle: (labelId: string) => void
  open: boolean
  onOpenChange: (open: boolean) => void
  canManage: boolean
}) {
  const { t } = useTranslation('mail')
  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange}>
      <Tip label={t('labelMenu.title')} side="bottom">
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" className="text-muted-foreground/70" aria-label={t('labelMenu.title')} />}>
          <Tag className="size-4" />
        </DropdownMenuTrigger>
      </Tip>
      <DropdownMenuContent align="end" className="w-auto min-w-44">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{t('labelMenu.title')}</DropdownMenuLabel>
          {labels.map((label) => {
            const current = state(label.id)
            return (
              <DropdownMenuCheckboxItem
                key={label.id}
                checked={current === 'all'}
                data-partial={current === 'some' || undefined}
                onCheckedChange={() => onToggle(label.id)}
              >
                <ColorDot color={label.color} className="size-2" />
                {label.name}
              </DropdownMenuCheckboxItem>
            )
          })}
          {labels.length === 0 ? (
            canManage ? (
              <DropdownMenuItem render={<Link to="/settings/mail/labels" />}>{t('labelMenu.create')}</DropdownMenuItem>
            ) : (
              <DropdownMenuItem disabled>{t('labelMenu.none')}</DropdownMenuItem>
            )
          ) : null}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export interface ThreadActions {
  star: () => void
  markUnread: () => void
  archive: () => void
  spam: () => void
  trash: () => void
  restore: () => void
  toggleLabel: (labelId: string) => void
}

interface ThreadViewProps {
  detail: MailThreadDetail | undefined
  status: 'pending' | 'error' | 'success'
  onRetry: () => void
  labels: MailLabel[]
  labelsById: ReadonlyMap<string, MailLabel>
  canManage: boolean
  onBack: () => void
  actions: ThreadActions
  labelMenuOpen: boolean
  onLabelMenuOpenChange: (open: boolean) => void
  /** R / A / F act on the reply at the end of the thread. */
  replyRef?: Ref<ThreadReplyHandle>
}

function HeaderButton({ label, command, onClick, children, pressed }: { label: string; command?: CommandId; onClick: () => void; children: ReactNode; pressed?: boolean }) {
  return (
    <Tip label={command ? <span className="flex items-center gap-2">{label} <Shortcut id={command} /></span> : label} side="bottom">
      <Button variant="ghost" size="icon-sm" className="text-muted-foreground/70" aria-label={label} aria-pressed={pressed} onClick={onClick}>
        {children}
      </Button>
    </Tip>
  )
}

/** On phones, the thread's actions in one "…" menu: a row of icons does not fit next to Back. */
function PhoneThreadMenu({ thread, labels, canManage, actions }: { thread: MailThreadDetail['thread']; labels: MailLabel[]; canManage: boolean; actions: ThreadActions }) {
  const { t } = useTranslation('mail')
  const inTrash = thread.folder === 'trash'
  const inSpam = thread.folder === 'spam'
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" className="hidden text-muted-foreground/70 max-[899px]:inline-flex" aria-label={t('thread.actions')} />}>
        <More className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto min-w-48">
        <DropdownMenuItem onClick={actions.star}>
          <Star className={cn(thread.starred && 'fill-[#fcd452] text-[#fcd452]')} /> {thread.starred ? t('actions.unstar') : t('actions.star')}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={actions.markUnread}>
          <Mail /> {t('actions.markUnread')}
        </DropdownMenuItem>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <Tag /> {t('labelMenu.title')}
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-auto min-w-44">
            {labels.map((label) => (
              <DropdownMenuCheckboxItem key={label.id} checked={thread.labels.includes(label.id)} onCheckedChange={() => actions.toggleLabel(label.id)}>
                <ColorDot color={label.color} className="size-2" />
                {label.name}
              </DropdownMenuCheckboxItem>
            ))}
            {labels.length === 0 ? (
              canManage ? (
                <DropdownMenuItem render={<Link to="/settings/mail/labels" />}>{t('labelMenu.create')}</DropdownMenuItem>
              ) : (
                <DropdownMenuItem disabled>{t('labelMenu.none')}</DropdownMenuItem>
              )
            ) : null}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSeparator />
        {thread.folder === 'archive' ? (
          <DropdownMenuItem onClick={actions.archive}>
            <DirectInbox /> {t('actions.moveToInbox')}
          </DropdownMenuItem>
        ) : !inTrash && !inSpam ? (
          <DropdownMenuItem onClick={actions.archive}>
            <Archive /> {t('actions.archive')}
          </DropdownMenuItem>
        ) : null}
        {!inTrash ? (
          <DropdownMenuItem onClick={actions.spam}>
            {inSpam ? <DirectInbox /> : <ShieldCross />} {inSpam ? t('actions.notSpam') : t('actions.reportSpam')}
          </DropdownMenuItem>
        ) : null}
        {inTrash ? (
          <DropdownMenuItem onClick={actions.restore}>
            <Undo /> {t('actions.restore')}
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem variant="destructive" onClick={actions.trash}>
            <Trash /> {t('actions.moveToTrash')}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** The reading pane: the thread's actions, then its messages, oldest first; only the newest is open at first. */
export function ThreadView({ detail, status, onRetry, labels, labelsById, canManage, onBack, actions, labelMenuOpen, onLabelMenuOpenChange, replyRef }: ThreadViewProps) {
  const { t } = useTranslation('mail')
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  /** The middle of a long thread is shown (it folds into "N more messages" at first). */
  const [showAll, setShowAll] = useState(false)
  // the fold button goes away on click: the focus moves to the first message it showed
  const messagesRef = useRef<HTMLDivElement>(null)
  const focusFrom = useRef<number | null>(null)
  useEffect(() => {
    if (!showAll || focusFrom.current === null) return
    // the header of that message (its first `role=button`; the body may hold others)
    const shown = messagesRef.current?.querySelectorAll('[data-slot="mail-message"]')[focusFrom.current]?.querySelector<HTMLElement>('[role="button"]')
    focusFrom.current = null
    shown?.focus()
  }, [showAll])
  const avatarOf = useMailAvatar()
  if (!detail) {
    return (
      <>
        <PaneHeader>
          <Button variant="ghost" size="icon-sm" className="hidden text-muted-foreground/70 max-[899px]:inline-flex" aria-label={t('actions.back')} onClick={onBack}>
            <ArrowLeft className="size-4" />
          </Button>
        </PaneHeader>
        {status === 'error' ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <MailEmptyState
              icon={Mail}
              title={t('thread.loadFailed')}
              description={t('thread.loadFailedDescription')}
              action={
                <Button variant="outline" size="sm" onClick={onRetry}>
                  {t('tryAgain')}
                </Button>
              }
            />
          </div>
        ) : (
          <div className="mx-auto flex w-full max-w-[800px] flex-col gap-3 px-5 pt-6">
            <Skeleton className="h-7 w-2/3" />
            <Skeleton className="h-40 w-full" />
          </div>
        )}
      </>
    )
  }

  const { thread, messages } = detail
  const lastIndex = messages.length - 1
  const subject = thread.subject || t('noSubject')
  const chips = thread.labels.flatMap((id) => labelsById.get(id) ?? [])
  const inTrash = thread.folder === 'trash'
  const inSpam = thread.folder === 'spam'
  const range = showAll ? null : foldedRange(messages.length)
  // a message opened by hand stays out of the fold
  const fold = range && !messages.slice(range[0], range[1]).some((message) => expanded[message.id]) ? range : null

  return (
    <>
      <PaneHeader>
        <Button variant="ghost" size="icon-sm" className="hidden text-muted-foreground/70 max-[899px]:inline-flex" aria-label={t('actions.back')} onClick={onBack}>
          <ArrowLeft className="size-4" />
        </Button>
        {/* on phones the subject and folder sit in the header row, so the messages start one row higher */}
        <h1 className="m-0 hidden min-w-0 truncate text-[0.9375rem] font-semibold text-foreground max-[899px]:block">{subject}</h1>
        <Badge variant="secondary" className="hidden shrink-0 max-[899px]:inline-flex">
          {folderLabel(thread.folder)}
        </Badge>
        <span className="flex-1" />
        <div className="contents max-[899px]:hidden">
        <HeaderButton label={thread.starred ? t('actions.unstar') : t('actions.star')} command="mail.star" pressed={thread.starred} onClick={actions.star}>
          <Star className={cn('size-4', thread.starred && 'fill-[#fcd452] text-[#fcd452]')} />
        </HeaderButton>
        <HeaderButton label={t('actions.markUnread')} command="mail.read" onClick={actions.markUnread}>
          <Mail className="size-4" />
        </HeaderButton>
        <LabelMenu
          labels={labels}
          state={(id) => (thread.labels.includes(id) ? 'all' : 'none')}
          onToggle={actions.toggleLabel}
          open={labelMenuOpen}
          onOpenChange={onLabelMenuOpenChange}
          canManage={canManage}
        />
        {thread.folder === 'archive' ? (
          <HeaderButton label={t('actions.moveToInbox')} command="mail.archive" onClick={actions.archive}>
            <DirectInbox className="size-4" />
          </HeaderButton>
        ) : !inTrash && !inSpam ? (
          <HeaderButton label={t('actions.archive')} command="mail.archive" onClick={actions.archive}>
            <Archive className="size-4" />
          </HeaderButton>
        ) : null}
        {!inTrash ? (
          <HeaderButton label={inSpam ? t('actions.notSpam') : t('actions.reportSpam')} command="mail.spam" onClick={actions.spam}>
            {inSpam ? <DirectInbox className="size-4" /> : <ShieldCross className="size-4" />}
          </HeaderButton>
        ) : null}
        {inTrash ? (
          <HeaderButton label={t('actions.restore')} onClick={actions.restore}>
            <Undo className="size-4" />
          </HeaderButton>
        ) : (
          <HeaderButton label={t('actions.moveToTrash')} command="mail.trash" onClick={actions.trash}>
            <Trash className="size-4" />
          </HeaderButton>
        )}
        </div>
        <PhoneThreadMenu thread={thread} labels={labels} canManage={canManage} actions={actions} />
      </PaneHeader>
      <div data-print-root="" className="min-h-0 flex-1 overflow-y-auto">
        <div ref={messagesRef} className="mx-auto flex max-w-[800px] flex-col px-5 pt-6 pb-8 max-[899px]:pt-3">
          <div className={cn('flex flex-wrap items-center gap-2.5 pb-2', chips.length === 0 && 'max-[899px]:hidden')}>
            <h1 className="m-0 text-xl font-semibold break-words text-foreground max-[899px]:hidden">{subject}</h1>
            <Badge variant="secondary" className="max-[899px]:hidden">
              {folderLabel(thread.folder)}
            </Badge>
            {chips.map((label) => (
              <Badge key={label.id} variant="outline">
                <ColorDot color={label.color} />
                {label.name}
              </Badge>
            ))}
          </div>
          {inSpam ? (
            <Alert data-kind="spam" data-print-hide="" className="mt-2">
              <ShieldCross />
              <AlertTitle>{t('thread.inSpam')}</AlertTitle>
              <AlertDescription>{t('thread.inSpamDescription')}</AlertDescription>
              <AlertAction>
                <Button variant="outline" size="sm" onClick={actions.spam}>
                  {t('actions.notSpam')}
                </Button>
              </AlertAction>
            </Alert>
          ) : null}
          {inTrash ? (
            <Alert data-kind="trash" data-print-hide="" className="mt-2">
              <Trash />
              <AlertTitle>{t('thread.inTrash')}</AlertTitle>
              <AlertDescription>{t('thread.inTrashDescription')}</AlertDescription>
              <AlertAction>
                <Button variant="outline" size="sm" onClick={actions.restore}>
                  {t('actions.restore')}
                </Button>
              </AlertAction>
            </Alert>
          ) : null}
          {messages.map((message, index) => {
            // a long thread folds its middle (not the ones the user opened)
            if (fold && index >= fold[0] && index < fold[1]) {
              return index === fold[0] ? (
                <button
                  key="fold"
                  type="button"
                  data-slot="mail-thread-fold"
                  data-print-hide=""
                  className="group/fold relative my-1 flex h-8 w-full items-center justify-center text-xs text-muted-foreground outline-none before:absolute before:inset-x-0 before:top-1/2 before:border-t before:border-dashed hover:text-foreground focus-visible:text-foreground"
                  onClick={() => {
                    focusFrom.current = fold[0]
                    setShowAll(true)
                  }}
                >
                  <span className="relative rounded-full border bg-background px-3 py-1 transition-colors group-hover/fold:bg-muted group-focus-visible/fold:ring-2 group-focus-visible/fold:ring-ring/50">
                    {t('thread.moreMessages', { count: fold[1] - fold[0] })}
                  </span>
                </button>
              ) : null
            }
            const open = expanded[message.id] ?? index === lastIndex
            return (
              <MessageItem
                key={message.id}
                threadId={thread.id}
                message={message}
                expanded={open}
                avatarOf={avatarOf}
                onToggle={() => setExpanded((previous) => ({ ...previous, [message.id]: !open }))}
                onPrint={() => printPage(subject)}
              />
            )
          })}
          <ThreadReply ref={replyRef} threadId={thread.id} last={messages.at(-1)} />
        </div>
      </div>
    </>
  )
}

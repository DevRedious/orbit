import { useId, useRef, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { useTranslation } from 'react-i18next'
import { Add, NoteText } from 'reicon-react'
import type { MailFromAddress, MailSnippet } from '@orbit/api/generated/types.gen'
import { confirmAction } from '@/components/common/confirmAction'
import { EmptyState } from '@/components/common/EmptyState'
import { InfoTip } from '@/components/common/InfoTip'
import { Modal } from '@/components/common/Modal'
import { SettingsCard } from '@/components/common/SettingsCard'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogFooter } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useCreateSnippet, useDeleteSnippet, useSaveMailSettings, useSaveSignature, useUpdateSnippet } from '@/features/mail/api/mutations'
import { useFromAddresses, useMailMe, useMailSettingsMe, useSignatures, useSnippets } from '@/features/mail/api/queries'
import { setMailSwipes, SWIPE_ACTIONS, SWIPE_LABELS, useMailSwipes, type SwipeAction, type SwipeSettings } from '@/features/mail/mailSwipe'
import { SettingsRow } from '@/features/settings/components/SettingsParts'
import { mailProblem, UNDO_SECONDS } from './mailSettingsLib'
import { MailBodyField, VacationForm } from './VacationForm'

/** Settings → Mail → Mail preferences: each member's signatures, undo send delay, swipe actions, snippets and vacation reply. */
export function MyMailPage() {
  return (
    <>
      <SignaturesCard />
      <UndoSendCard />
      <SwipeActionsCard />
      <SnippetsCard />
      <VacationCard />
    </>
  )
}

function SignaturesCard() {
  const { t } = useTranslation('settings')
  const addresses = useFromAddresses()
  const list = addresses.data ?? []
  const signatures = useSignatures(list.map((address) => address.address_id))
  const [editing, setEditing] = useState<{ address: MailFromAddress; saved: string } | null>(null)
  const savedFor = (address: MailFromAddress) => signatures.data?.find((signature) => signature.address_id === address.address_id)?.body_html ?? ''
  return (
    <>
      <SettingsCard title={t('mail.myMail.signaturesTitle')} description={t('mail.myMail.signaturesDescription')} flush>
        {addresses.isPending || (list.length > 0 && signatures.isPending) ? <p role="status" className="m-0 p-4 text-sm text-muted-foreground">{t('mail.myMail.signaturesLoading')}</p> : null}
        {addresses.isError || signatures.isError ? (
          <p role="alert" className="m-0 p-4 text-sm text-destructive">{mailProblem(addresses.error ?? signatures.error, t('mail.myMail.signaturesLoadFailed'))}</p>
        ) : null}
        {addresses.isSuccess && list.length === 0 ? <p className="m-0 p-4 text-sm text-muted-foreground">{t('mail.myMail.noFromAddress')}</p> : null}
        {signatures.data ? (
          <ul className="m-0 flex list-none flex-col divide-y p-0">
            {list.map((address) => {
              const saved = savedFor(address)
              const preview = plainText(saved)
              return (
                <li key={address.address_id} className="flex items-center gap-3 px-4 py-3">
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-[0.8125rem] font-medium text-foreground">
                      {address.display_name} <span className="font-mono text-xs font-normal text-muted-foreground">&lt;{address.address}&gt;</span>
                    </span>
                    <span className="truncate text-xs text-muted-foreground">{preview || t('mail.myMail.noSignature')}</span>
                  </div>
                  <Button type="button" variant="outline" size="sm" aria-label={saved.trim() ? t('mail.myMail.changeSignatureAria', { address: address.address }) : t('mail.myMail.setSignatureAria', { address: address.address })} onClick={() => setEditing({ address, saved })}>
                    {saved.trim() ? t('mail.providers.change') : t('mail.myMail.setSignature')}
                  </Button>
                </li>
              )
            })}
          </ul>
        ) : null}
      </SettingsCard>
      {editing ? <SignatureForm address={editing.address} saved={editing.saved} onClose={() => setEditing(null)} /> : null}
    </>
  )
}

function SignatureForm({ address, saved, onClose }: { address: MailFromAddress; saved: string; onClose: () => void }) {
  const { t } = useTranslation('settings')
  const save = useSaveSignature()
  const html = useRef(saved)

  function submit(event: FormEvent) {
    event.preventDefault()
    if (save.isPending) return
    save.mutate({ addressId: address.address_id, bodyHtml: html.current }, {
      onSuccess: () => { toast(html.current.trim() ? t('mail.myMail.signatureSaved') : t('mail.myMail.signatureRemoved')); onClose() },
    })
  }

  return (
    <Modal title={t('mail.myMail.signatureFor', { address: address.address })} onClose={onClose} dismissible={!save.isPending}>
      <form className="grid gap-4" onSubmit={submit}>
        <MailBodyField label={t('mail.myMail.signatureFor', { address: address.address })} placeholder={t('mail.myMail.signaturePlaceholder')} initialHtml={saved} onChange={(next) => { html.current = next }} />
        {save.error ? <p role="alert" className="text-sm text-destructive">{mailProblem(save.error, t('mail.myMail.signatureSaveFailed'))}</p> : null}
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>{t('cancel')}</DialogClose>
          <Button type="submit" disabled={save.isPending}>{save.isPending ? t('mail.saving') : t('mail.save')}</Button>
        </DialogFooter>
      </form>
    </Modal>
  )
}

function UndoSendCard() {
  const { t } = useTranslation('settings')
  const undoOptions = UNDO_SECONDS.map((seconds) => ({ value: String(seconds), label: seconds === 0 ? t('mail.myMail.undoOff') : t('mail.myMail.undoSeconds', { count: seconds }) }))
  const settings = useMailSettingsMe()
  const save = useSaveMailSettings()
  return (
    <SettingsCard title={t('mail.myMail.undoTitle')} flush>
      <SettingsRow className="flex-nowrap">
        <span className="flex min-w-0 flex-1 items-center gap-1.5 text-[0.8125rem] font-medium text-foreground">
          {t('mail.myMail.timeToUndo')}
          <InfoTip text={t('mail.myMail.timeToUndoHint')} />
        </span>
        <Select
          items={undoOptions}
          value={settings.data ? String(settings.data.undo_send_seconds) : null}
          disabled={!settings.data || save.isPending}
          onValueChange={(value) => save.mutate(Number(value), {
            onSuccess: () => toast(t('mail.myMail.undoSaved')),
            onError: (error) => toast.error(mailProblem(error, t('mail.myMail.settingSaveFailed'))),
          })}
        >
          <SelectTrigger aria-label={t('mail.myMail.timeToUndo')} className="w-40"><SelectValue placeholder="…" /></SelectTrigger>
          <SelectContent>
            {undoOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </SettingsRow>
    </SettingsCard>
  )
}

const SWIPE_OPTIONS = SWIPE_ACTIONS.map((value) => ({ value, label: SWIPE_LABELS[value] }))
const SWIPE_SIDES: ReadonlyArray<{ side: keyof SwipeSettings; title: 'mail.myMail.swipeLeft' | 'mail.myMail.swipeRight' }> = [
  { side: 'left', title: 'mail.myMail.swipeLeft' },
  { side: 'right', title: 'mail.myMail.swipeRight' },
]

/** The mail list's swipe actions on a touch screen: kept in this browser. */
function SwipeActionsCard() {
  const { t } = useTranslation('settings')
  const swipes = useMailSwipes()
  return (
    <SettingsCard title={t('mail.myMail.swipeTitle')} description={t('mail.myMail.swipeDescription')} flush>
      <div className="flex flex-col divide-y">
        {SWIPE_SIDES.map(({ side, title }) => (
          <SettingsRow key={side} className="flex-nowrap">
            <span className="min-w-0 flex-1 text-[0.8125rem] font-medium text-foreground">{t(title)}</span>
            <Select items={SWIPE_OPTIONS} value={swipes[side]} onValueChange={(value) => setMailSwipes({ ...swipes, [side]: value as SwipeAction })}>
              <SelectTrigger aria-label={t(title)} className="w-48"><SelectValue /></SelectTrigger>
              <SelectContent>
                {SWIPE_OPTIONS.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </SettingsRow>
        ))}
      </div>
    </SettingsCard>
  )
}

function SnippetsCard() {
  const { t } = useTranslation('settings')
  const snippets = useSnippets()
  const [editing, setEditing] = useState<MailSnippet | 'new' | null>(null)
  return (
    <>
      <SettingsCard
        title={t('mail.myMail.snippetsTitle')}
        description={t('mail.myMail.snippetsDescription')}
        actions={<Button type="button" onClick={() => setEditing('new')}><Add />{t('mail.myMail.addSnippet')}</Button>}
        flush
      >
        {snippets.isPending ? <p role="status" className="m-0 p-4 text-sm text-muted-foreground">{t('mail.myMail.snippetsLoading')}</p> : null}
        {snippets.isError ? <p role="alert" className="m-0 p-4 text-sm text-destructive">{mailProblem(snippets.error, t('mail.myMail.snippetsLoadFailed'))}</p> : null}
        {snippets.data?.length === 0 ? <EmptyState icon={NoteText} size="sm" title={t('mail.myMail.noSnippets')} /> : null}
        <ul className="m-0 flex list-none flex-col divide-y p-0">
          {snippets.data?.map((snippet) => <SnippetRow key={snippet.id} snippet={snippet} onEdit={() => setEditing(snippet)} />)}
        </ul>
      </SettingsCard>
      {editing ? <SnippetForm snippet={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} /> : null}
    </>
  )
}

/** The text of a snippet's or signature's HTML, for the list. */
const plainText = (html: string) => new DOMParser().parseFromString(html, 'text/html').body.textContent?.trim() ?? ''

function SnippetRow({ snippet, onEdit }: { snippet: MailSnippet; onEdit: () => void }) {
  const { t } = useTranslation('settings')
  const remove = useDeleteSnippet()
  async function removeSnippet() {
    const confirmed = await confirmAction({ title: t('mail.myMail.deleteSnippetTitle', { name: snippet.name }), description: t('mail.myMail.deleteSnippetDescription'), confirmLabel: t('delete'), danger: true })
    if (!confirmed) return
    remove.mutate(snippet.id, { onError: (error) => toast.error(mailProblem(error, t('mail.myMail.snippetDeleteFailed'))) })
  }
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[0.8125rem] font-medium text-foreground">{snippet.name}</span>
        <span className="truncate text-xs text-muted-foreground">{plainText(snippet.body_html) || t('mail.myMail.empty')}</span>
      </div>
      <Button type="button" variant="ghost" size="sm" onClick={onEdit}>{t('mail.providers.change')}</Button>
      <Button type="button" variant="ghost" size="sm" className="text-destructive" disabled={remove.isPending} onClick={() => void removeSnippet()}>{t('delete')}</Button>
    </li>
  )
}

function SnippetForm({ snippet, onClose }: { snippet?: MailSnippet; onClose: () => void }) {
  const { t } = useTranslation('settings')
  const id = useId()
  const create = useCreateSnippet()
  const update = useUpdateSnippet()
  const [name, setName] = useState(snippet?.name ?? '')
  const body = useRef(snippet?.body_html ?? '')
  const saving = create.isPending || update.isPending
  const error = create.error ?? update.error

  function submit(event: FormEvent) {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed || saving) return
    const payload = { name: trimmed, body_html: body.current }
    if (snippet) update.mutate({ snippetId: snippet.id, body: payload }, { onSuccess: onClose })
    else create.mutate(payload, { onSuccess: onClose })
  }

  return (
    <Modal title={snippet ? t('mail.myMail.changeSnippetTitle', { name: snippet.name }) : t('mail.myMail.addSnippetTitle')} onClose={onClose} dismissible={!saving}>
      <form className="grid gap-4" onSubmit={submit}>
        <Field>
          <FieldLabel htmlFor={`${id}-name`}>{t('name')}</FieldLabel>
          <Input id={`${id}-name`} maxLength={80} autoComplete="off" value={name} onChange={(event) => setName(event.target.value)} />
        </Field>
        <Field>
          <span className="text-sm font-medium">{t('mail.myMail.text')}</span>
          <MailBodyField label={t('mail.myMail.snippetTextAria')} placeholder={t('mail.myMail.snippetPlaceholder')} initialHtml={snippet?.body_html ?? ''} onChange={(html) => { body.current = html }} />
        </Field>
        {error ? <p role="alert" className="text-sm text-destructive">{mailProblem(error, t('mail.myMail.snippetSaveFailed'))}</p> : null}
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>{t('cancel')}</DialogClose>
          <Button type="submit" disabled={!name.trim() || saving}>{saving ? t('mail.saving') : snippet ? t('mail.save') : t('mail.myMail.addSnippet')}</Button>
        </DialogFooter>
      </form>
    </Modal>
  )
}

function VacationCard() {
  const { t } = useTranslation('settings')
  const me = useMailMe()
  const personal = me.data?.mailboxes.find((mailbox) => mailbox.kind === 'personal')
  return (
    <SettingsCard title={t('mail.vacation.title')} description={t('mail.myMail.vacationDescription')}>
      {me.isPending ? <p role="status" className="m-0 text-sm text-muted-foreground">{t('loading')}</p> : null}
      {me.isSuccess && !personal ? <p className="m-0 text-sm text-muted-foreground">{t('mail.myMail.noPersonal')}</p> : null}
      {personal ? <VacationForm mailboxId={personal.id} mailboxName={personal.primary_address ?? personal.name} /> : null}
    </SettingsCard>
  )
}

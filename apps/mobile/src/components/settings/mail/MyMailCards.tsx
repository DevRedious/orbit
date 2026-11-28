/** The cards of the web's `MyMailPage.tsx` (Settings → Mail → Mail preferences): signatures, undo send, snippets and the vacation reply. */
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { htmlToText } from '../../../data/mail-compose'
import type { MailFromAddress } from '../../../data/mail-api'
import type { MailSnippet } from '../../../data/mail-sending-api'
import { mailProblem, UNDO_SECONDS } from '../../../data/mail-settings'
import { SWIPE_ACTIONS, SWIPE_LABELS, type SwipeSettings } from '../../../data/mail-swipe'
import { useFromAddresses, useMailMe } from '../../../hooks/mail'
import { setMailSwipes, useMailSwipes } from '../../../hooks/mail-swipe'
import { useMailSettingsMe, useSaveMailSettings, useSaveSignature, useSignatures, useSnippets, useSnippetWrites } from '../../../hooks/mail-sending'
import { Button, EmptyState, Input, Text } from '../../../ui'
import { ConfirmDialog, type ConfirmRequest, Dialog } from '../Dialog'
import { Note, OptionText, Select, SettingsCard, SettingsRow } from '../Shell'
import { MailBodyField, VacationForm } from './VacationForm'

export function SignaturesCard() {
  const { t } = useTranslation('settings')
  const addresses = useFromAddresses()
  const list = addresses.data ?? []
  const signatures = useSignatures(list.map((address) => address.address_id))
  const [editing, setEditing] = useState<{ address: MailFromAddress; saved: string } | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const savedFor = (address: MailFromAddress) => signatures.data?.find((signature) => signature.address_id === address.address_id)?.body_html ?? ''
  return (
    <>
      <SettingsCard title={t('mail.myMail.signaturesTitle')} description={t('mail.myMail.signaturesDescription')} flush>
        {addresses.isPending || (list.length > 0 && signatures.isPending) ? (
          <SettingsRow first>
            <Note loading>{t('mail.myMail.signaturesLoading')}</Note>
          </SettingsRow>
        ) : null}
        {addresses.isError || signatures.isError ? (
          <SettingsRow first>
            <Note error>{mailProblem(addresses.error ?? signatures.error, t('mail.myMail.signaturesLoadFailed'))}</Note>
          </SettingsRow>
        ) : null}
        {addresses.isSuccess && list.length === 0 ? (
          <SettingsRow first>
            <Note>{t('mail.myMail.noFromAddress')}</Note>
          </SettingsRow>
        ) : null}
        {signatures.data
          ? list.map((address, index) => {
              const saved = savedFor(address)
              return (
                <SettingsRow key={address.address_id} first={index === 0}>
                  <View className="min-w-0 flex-1 gap-0.5">
                    <Text numberOfLines={1} className="font-noto-medium text-[13px] text-foreground">
                      {address.display_name} <Text className="font-mono text-[12px] text-muted-foreground">&lt;{address.address}&gt;</Text>
                    </Text>
                    <Text numberOfLines={1} className="text-[12px] text-muted-foreground">
                      {htmlToText(saved) || t('mail.myMail.noSignature')}
                    </Text>
                  </View>
                  <Button
                    label={saved.trim() ? t('mail.providers.change') : t('mail.myMail.setSignature')}
                    size="sm"
                    variant="outline"
                    onPress={() => {
                      setNotice(null)
                      setEditing({ address, saved })
                    }}
                  />
                </SettingsRow>
              )
            })
          : null}
        {notice ? (
          <SettingsRow>
            <Note>{notice}</Note>
          </SettingsRow>
        ) : null}
      </SettingsCard>
      {editing ? (
        <SignatureDialog
          address={editing.address}
          saved={editing.saved}
          onClose={(saved) => {
            setEditing(null)
            if (saved !== undefined) setNotice(saved ? t('mail.myMail.signatureSaved') : t('mail.myMail.signatureRemoved'))
          }}
        />
      ) : null}
    </>
  )
}

/** `onClose` gets whether a signature was saved (`false` when it was removed), or `undefined` on cancel. */
function SignatureDialog({ address, saved, onClose }: { address: MailFromAddress; saved: string; onClose: (saved?: boolean) => void }) {
  const { t } = useTranslation(['settings', 'common'])
  const save = useSaveSignature()
  const html = useRef(saved)

  function submit() {
    if (save.isPending) return
    save.mutate({ addressId: address.address_id, bodyHtml: html.current }, { onSuccess: () => onClose(html.current.trim() !== '') })
  }

  return (
    <Dialog
      visible
      title={t('mail.myMail.signatureFor', { address: address.address })}
      onClose={() => (save.isPending ? undefined : onClose())}
      footer={
        <>
          <Button label={t('common:cancel')} variant="outline" disabled={save.isPending} onPress={() => onClose()} />
          <Button label={save.isPending ? t('mail.saving') : t('mail.save')} disabled={save.isPending} onPress={submit} />
        </>
      }
    >
      <View className="gap-4">
        <MailBodyField
          accessibilityLabel={t('mail.myMail.signatureFor', { address: address.address })}
          placeholder={t('mail.myMail.signaturePlaceholder')}
          initialHtml={saved}
          onChange={(next) => {
            html.current = next
          }}
        />
        {save.error ? <Note error>{mailProblem(save.error, t('mail.myMail.signatureSaveFailed'))}</Note> : null}
      </View>
    </Dialog>
  )
}

export function UndoSendCard() {
  const { t } = useTranslation('settings')
  const settings = useMailSettingsMe()
  const save = useSaveMailSettings()
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null)
  const undoOptions = UNDO_SECONDS.map((seconds) => ({ value: String(seconds), label: seconds === 0 ? t('mail.myMail.undoOff') : t('mail.myMail.undoSeconds', { count: seconds }) }))
  return (
    <SettingsCard title={t('mail.myMail.undoTitle')} flush>
      <SettingsRow first>
        <OptionText title={t('mail.myMail.timeToUndo')} help={t('mail.myMail.timeToUndoHint')}>
          {notice ? <Note error={notice.error}>{notice.text}</Note> : null}
          {settings.isError ? <Note error>{mailProblem(settings.error, t('mail.myMail.settingLoadFailed'))}</Note> : null}
        </OptionText>
        <View className="w-36">
          <Select
            label={t('mail.myMail.timeToUndo')}
            value={settings.data ? String(settings.data.undo_send_seconds) : ''}
            options={undoOptions}
            disabled={!settings.data || save.isPending}
            onChange={(value) => {
              setNotice(null)
              save.mutate(Number(value), {
                onSuccess: () => setNotice({ text: t('mail.myMail.undoSaved'), error: false }),
                onError: (error) => setNotice({ text: mailProblem(error, t('mail.myMail.settingSaveFailed')), error: true }),
              })
            }}
          />
        </View>
      </SettingsRow>
    </SettingsCard>
  )
}

/** The sides, with their `settings:mail.myMail` title keys. */
const SWIPE_SIDES = [
  { side: 'left', title: 'swipeLeft' },
  { side: 'right', title: 'swipeRight' },
] as const satisfies readonly { side: keyof SwipeSettings; title: string }[]

/** The mail list's swipe actions: kept on this device, as only a touch screen swipes. */
export function SwipeActionsCard() {
  const { t } = useTranslation('settings')
  const swipes = useMailSwipes()
  // read at render, so the labels follow the language
  const swipeOptions = SWIPE_ACTIONS.map((value) => ({ value, label: SWIPE_LABELS[value] }))
  return (
    <SettingsCard title={t('mail.myMail.swipeTitle')} description={t('mail.myMail.swipeDescriptionDevice')} flush>
      {SWIPE_SIDES.map(({ side, title: key }, index) => {
        const title = t(`mail.myMail.${key}`)
        return (
          <SettingsRow key={side} first={index === 0}>
            <OptionText title={title} />
            <View className="w-44">
              <Select label={title} value={swipes[side]} options={swipeOptions} onChange={(value) => setMailSwipes({ ...swipes, [side]: value })} />
            </View>
          </SettingsRow>
        )
      })}
    </SettingsCard>
  )
}

export function SnippetsCard() {
  const { t } = useTranslation(['settings', 'common'])
  const snippets = useSnippets()
  const { remove } = useSnippetWrites()
  const [editing, setEditing] = useState<MailSnippet | 'new' | null>(null)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  const removeSnippet = (snippet: MailSnippet) =>
    setConfirm({
      title: t('mail.myMail.deleteSnippetTitle', { name: snippet.name }),
      description: t('mail.myMail.deleteSnippetDescription'),
      confirmLabel: t('common:delete'),
      danger: true,
      onConfirm: () => {
        setProblem(null)
        remove.mutate(snippet.id, { onError: (error) => setProblem(mailProblem(error, t('mail.myMail.snippetDeleteFailed'))) })
      },
    })

  return (
    <>
      <SettingsCard title={t('mail.myMail.snippetsTitle')} description={t('mail.myMail.snippetsDescription')} actions={<Button label={t('mail.myMail.addSnippet')} icon="plus" onPress={() => setEditing('new')} />} flush>
        {snippets.isPending ? (
          <SettingsRow first>
            <Note loading>{t('mail.myMail.snippetsLoading')}</Note>
          </SettingsRow>
        ) : null}
        {snippets.isError ? (
          <SettingsRow first>
            <Note error>{mailProblem(snippets.error, t('mail.myMail.snippetsLoadFailed'))}</Note>
          </SettingsRow>
        ) : null}
        {snippets.data?.length === 0 ? <EmptyState icon="noteText" title={t('mail.myMail.noSnippets')} /> : null}
        {snippets.data?.map((snippet, index) => (
          <SettingsRow key={snippet.id} first={index === 0}>
            <View className="min-w-0 flex-1 gap-0.5">
              <Text className="font-noto-medium text-[13px] text-foreground">{snippet.name}</Text>
              <Text numberOfLines={1} className="text-[12px] text-muted-foreground">
                {htmlToText(snippet.body_html) || t('mail.myMail.empty')}
              </Text>
            </View>
            <Button label={t('mail.providers.change')} size="sm" variant="ghost" onPress={() => setEditing(snippet)} />
            <Button label={t('common:delete')} size="sm" variant="destructive" disabled={remove.isPending} onPress={() => removeSnippet(snippet)} />
          </SettingsRow>
        ))}
        {problem ? (
          <SettingsRow>
            <Note error>{problem}</Note>
          </SettingsRow>
        ) : null}
      </SettingsCard>
      {editing ? <SnippetDialog snippet={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} /> : null}
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </>
  )
}

function SnippetDialog({ snippet, onClose }: { snippet?: MailSnippet; onClose: () => void }) {
  const { t } = useTranslation(['settings', 'common'])
  const { create, update } = useSnippetWrites()
  const [name, setName] = useState(snippet?.name ?? '')
  const body = useRef(snippet?.body_html ?? '')
  const saving = create.isPending || update.isPending
  const error = create.error ?? update.error

  function submit() {
    const trimmed = name.trim()
    if (!trimmed || saving) return
    const payload = { name: trimmed, body_html: body.current }
    if (snippet) update.mutate({ snippetId: snippet.id, body: payload }, { onSuccess: onClose })
    else create.mutate(payload, { onSuccess: onClose })
  }

  return (
    <Dialog
      visible
      title={snippet ? t('mail.myMail.changeSnippetTitle', { name: snippet.name }) : t('mail.myMail.addSnippetTitle')}
      onClose={() => (saving ? undefined : onClose())}
      footer={
        <>
          <Button label={t('common:cancel')} variant="outline" disabled={saving} onPress={onClose} />
          <Button label={saving ? t('mail.saving') : snippet ? t('mail.save') : t('mail.myMail.addSnippet')} disabled={!name.trim() || saving} onPress={submit} />
        </>
      }
    >
      <View className="gap-4">
        <Input label={t('mail.myMail.snippetName')} maxLength={80} autoComplete="off" value={name} onChangeText={setName} />
        <MailBodyField
          label={t('mail.myMail.text')}
          accessibilityLabel={t('mail.myMail.snippetTextAria')}
          placeholder={t('mail.myMail.snippetPlaceholder')}
          initialHtml={snippet?.body_html ?? ''}
          onChange={(html) => {
            body.current = html
          }}
        />
        {error ? <Note error>{mailProblem(error, t('mail.myMail.snippetSaveFailed'))}</Note> : null}
      </View>
    </Dialog>
  )
}

export function VacationCard() {
  const { t } = useTranslation(['settings', 'common'])
  const me = useMailMe()
  const personal = me.data?.mailboxes.find((mailbox) => mailbox.kind === 'personal')
  return (
    <SettingsCard title={t('mail.vacation.title')} description={t('mail.myMail.vacationDescription')}>
      {me.isPending ? <Note loading>{t('common:loadingText')}</Note> : null}
      {me.isError ? <Note error>{mailProblem(me.error, t('mail.myMail.mailboxesLoadFailed'))}</Note> : null}
      {me.isSuccess && !personal ? <Note>{t('mail.myMail.noPersonal')}</Note> : null}

      {personal ? <VacationForm mailboxId={personal.id} mailboxName={personal.primary_address ?? personal.name} /> : null}
    </SettingsCard>
  )
}

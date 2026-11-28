import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { Textarea } from '@/components/ui/textarea'
import { useMessageMaxLength } from '../../api/queries'
import type { Message } from '../../api/types'
import { replaceEmoticons } from '../../lib/emoticons'
import { decodeMentions, encodeMentions } from '../../lib/mentionTokens'
import { useAutosize } from '../composer/useAutosize'
import { isCoarsePointer } from './environment'
import { useMessageList } from './messageListContext'

/** Edits a message in place. `Enter` saves, `Esc` cancels (and goes no further: it does not close the pane). */
export function MessageEditor({ message }: { message: Message }) {
  const { t } = useTranslation('chat')
  const { people, saveEdit, endEdit } = useMessageList()
  const [text, setText] = useState(() => decodeMentions(message.body, people.members, people.channels))
  const input = useRef<HTMLTextAreaElement>(null)
  useAutosize(input, text)

  useEffect(() => {
    const element = input.current
    if (!element) return
    element.focus()
    element.setSelectionRange(element.value.length, element.value.length)
  }, [])

  const typed = encodeMentions(text.trim(), people.members, people.channels)
  const body = encodeMentions(replaceEmoticons(text.trim()), people.members, people.channels)
  const maxLength = useMessageMaxLength()
  const tooLong = body.length > maxLength
  const canSave = !tooLong && (body !== '' || message.attachments.length > 0)

  function save() {
    if (!canSave) return
    // an old message with `:)` in it is not edited by a save that changed nothing
    if (body === message.body || typed === message.body) endEdit()
    else saveEdit(message, body)
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      endEdit()
      return
    }
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && !isCoarsePointer()) {
      event.preventDefault()
      save()
    }
  }

  return (
    <div data-slot="message-editor" data-realtime-safe="" className="flex flex-col gap-1.5 py-1">
      <Textarea
        ref={input}
        value={text}
        rows={1}
        aria-label={t('messages.editor.label')}
        aria-invalid={tooLong || undefined}
        className="max-h-[40cqh] min-h-9 resize-none bg-background focus-visible:border-input focus-visible:ring-0"
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
      />
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Button size="sm" disabled={!canSave} onClick={save}>
          {t('messages.editor.save')}
        </Button>
        <Button size="sm" variant="ghost" onClick={endEdit}>
          {t('messages.editor.cancel')}
        </Button>
        {tooLong ? (
          <span className="text-destructive">{t('messages.editor.overLimit', { count: body.length - maxLength })}</span>
        ) : (
          <span className="max-[899px]:hidden">
            <Trans t={t} i18nKey="messages.editor.hint" components={{ enter: <Kbd>Enter</Kbd>, esc: <Kbd>Esc</Kbd> }} />
          </span>
        )}
      </div>
    </div>
  )
}

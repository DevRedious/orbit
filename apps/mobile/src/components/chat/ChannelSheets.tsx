/**
 * The web chat dialogs as phone sheets: New channel, Edit channel, New or Rename category, New message and Add people.
 * Each is mounted while it is open, so it starts from the saved values every time.
 */
import { ApiProblem } from '@orbit/api/problem'
import { router } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'

import { addablePeople, CHANNEL_NAME_MAX, channelNameFinal, channelNameInput, matchPeople, messageablePeople, type Person, pickablePeople } from '../../data/chat'
import * as chat from '../../data/chat-api'
import type { CategoryRecord, ConversationRecord } from '../../data/orbit'
import { useChatWrite } from '../../hooks/chat'
import { useOrbit } from '../../orbit-context'
import { useChatCategories, useConversations, useMembers } from '../../queries'
import { useTheme } from '../../theme'
import { Avatar, Icon, Input, PickerSheet, Text, LabelTip } from '../../ui'
import { Toggle } from '../settings/Shell'
import { ChoiceGroup, FormSheet } from './Sheet'

const isConflict = (error: unknown) => error instanceof ApiProblem && error.status === 409

/** Category field: a row that opens a picker of "No category" and the workspace's categories. */
function CategoryField({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const { t } = useTranslation('chat')
  const { colors } = useTheme()
  const categories = useChatCategories().data ?? []
  const [open, setOpen] = useState(false)
  const current = categories.find((category) => category.id === value)
  return (
    <View className="gap-2">
      <Text className="font-noto-medium text-[14px] leading-[19.25px]">{t('dialogs.channel.category')}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('mobile.channelSheets.categoryLabel', { name: current?.name ?? t('dialogs.channel.noCategory') })}
        onPress={() => setOpen(true)}
        className="h-9 flex-row items-center px-2.5 rounded-lg border border-input"
      >
        <Text className="text-[15px] flex-1">{current?.name ?? t('dialogs.channel.noCategory')}</Text>
        <Icon name="chevronDown" size={16} color={colors.mutedForeground} />
      </Pressable>
      <PickerSheet
        visible={open}
        title={t('dialogs.channel.category')}
        options={[{ key: '', label: t('dialogs.channel.noCategory'), selected: !current }, ...categories.map((category) => ({ key: category.id, label: category.name, selected: category.id === current?.id }))]}
        onSelect={(key) => {
          onChange(key || null)
          setOpen(false)
        }}
        onClose={() => setOpen(false)}
      />
    </View>
  )
}

/** The `#` field of a channel name: lowercase, hyphens for spaces. */
function NameField({ value, onChange, error }: { value: string; onChange: (value: string) => void; error?: string }) {
  const { t } = useTranslation('chat')
  return (
    <Input
      label={t('dialogs.channel.name')}
      help={t('dialogs.newChannel.nameHint')}
      autoFocus
      autoCapitalize="none"
      autoCorrect={false}
      maxLength={CHANNEL_NAME_MAX}
      placeholder={t('dialogs.newChannel.namePlaceholder')}
      value={value}
      onChangeText={(text) => onChange(channelNameInput(text))}
      error={error}
    />
  )
}

export function NewChannelSheet({ categoryId, onClose }: { categoryId: string | null; onClose: () => void }) {
  const { t } = useTranslation('chat')
  const { user } = useOrbit()
  const members = useMembers().data ?? []
  const run = useChatWrite()
  const [name, setName] = useState('')
  const [topic, setTopic] = useState('')
  const [category, setCategory] = useState(categoryId)
  const [kind, setKind] = useState<'public' | 'private'>('public')
  const [memberIds, setMemberIds] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [taken, setTaken] = useState(false)
  const finalName = channelNameFinal(name)

  const submit = async () => {
    setBusy(true)
    const channel = await run(
      t('mobile.errors.createChannel'),
      (client, workspaceId) => chat.createChannel(client, workspaceId, { name: finalName, topic: topic.trim(), categoryId: category, kind, memberIds: kind === 'private' ? memberIds : [] }),
      (error) => isConflict(error) && (setTaken(true), true),
    )
    setBusy(false)
    if (channel) {
      onClose()
      router.push(`/chat/${channel.id}`)
    }
  }

  return (
    <FormSheet visible title={t('dialogs.newChannel.title')} description={t('dialogs.newChannel.description')} submitLabel={t('mobile.channelSheets.create')} canSubmit={finalName !== ''} busy={busy} onSubmit={() => void submit()} onClose={onClose}>
      <NameField
        value={name}
        onChange={(value) => {
          setName(value)
          setTaken(false)
        }}
        error={taken ? t('dialogs.channel.nameTaken') : undefined}
      />
      <Input label={t('dialogs.channel.topic')} value={topic} maxLength={250} placeholder={t('dialogs.channel.topicPlaceholder')} onChangeText={setTopic} />
      <CategoryField value={category} onChange={setCategory} />
      <ChoiceGroup
        label={t('dialogs.newChannel.visibility')}
        value={kind}
        onChange={setKind}
        options={[
          { value: 'public', label: t('dialogs.newChannel.public'), description: t('dialogs.channel.publicHint'), icon: 'hashtag' },
          { value: 'private', label: t('dialogs.newChannel.private'), description: t('dialogs.newChannel.privateHint'), icon: 'lock' },
        ]}
      />
      {kind === 'private' ? (
        <View className="gap-2">
          <LabelTip label={t('dialogs.newChannel.addPeople')} text={t('dialogs.newChannel.addPeopleHint')} />
          <MemberPicker people={pickablePeople(members, user.id)} selectedIds={memberIds} onChange={setMemberIds} />
        </View>
      ) : null}
    </FormSheet>
  )
}

export function EditChannelSheet({ conversation, onClose }: { conversation: ConversationRecord; onClose: () => void }) {
  const { t } = useTranslation(['chat', 'common'])
  const run = useChatWrite()
  const [name, setName] = useState(conversation.name)
  const [topic, setTopic] = useState(conversation.topic)
  const [category, setCategory] = useState(conversation.category_id)
  const [isPrivate, setIsPrivate] = useState(conversation.kind === 'private')
  const [busy, setBusy] = useState(false)
  const [taken, setTaken] = useState(false)
  const finalName = channelNameFinal(name)

  const submit = async () => {
    // only what changed is sent, so a save does not undo somebody else's change to another field
    const patch: { name?: string; topic?: string; category_id?: string | null; kind?: 'public' | 'private' } = {}
    if (finalName !== conversation.name) patch.name = finalName
    if (topic.trim() !== conversation.topic) patch.topic = topic.trim()
    if (category !== conversation.category_id) patch.category_id = category
    const kind = isPrivate ? 'private' : 'public'
    if (kind !== conversation.kind) patch.kind = kind
    if (Object.keys(patch).length === 0) return onClose()
    setBusy(true)
    const saved = await run(
      t('mobile.errors.saveChannel'),
      (client, workspaceId) => chat.updateChannel(client, workspaceId, conversation.id, patch),
      (error) => isConflict(error) && (setTaken(true), true),
    )
    setBusy(false)
    if (saved) onClose()
  }

  return (
    <FormSheet visible title={t('dialogs.edit.title')} submitLabel={t('common:save')} canSubmit={finalName !== ''} busy={busy} onSubmit={() => void submit()} onClose={onClose}>
      <NameField
        value={name}
        onChange={(value) => {
          setName(value)
          setTaken(false)
        }}
        error={taken ? t('dialogs.channel.nameTaken') : undefined}
      />
      <Input label={t('dialogs.channel.topic')} value={topic} maxLength={250} placeholder={t('dialogs.channel.topicPlaceholder')} onChangeText={setTopic} />
      <CategoryField value={category} onChange={setCategory} />
      <View className={`flex-row items-center gap-3 ${conversation.is_default ? 'opacity-50' : 'opacity-100'}`}>
        {conversation.is_default ? (
          <View className="flex-1 gap-1">
            <Text className="font-noto-medium text-[14px] leading-[19.25px]">{t('dialogs.edit.private')}</Text>
            <Text className="text-[13px] leading-[18px] text-muted-foreground">{t('dialogs.edit.defaultChannel', { name: conversation.name })}</Text>
          </View>
        ) : (
          <View className="flex-1">
            <LabelTip label={t('dialogs.edit.private')} text={isPrivate ? t('dialogs.edit.privateHint') : t('dialogs.channel.publicHint')} />
          </View>
        )}
        <Toggle label={t('dialogs.edit.private')} value={isPrivate} disabled={conversation.is_default} onChange={setIsPrivate} />
      </View>
    </FormSheet>
  )
}

/** Creates a shared category, or renames `category`. */
export function CategorySheet({ category, onClose }: { category?: CategoryRecord; onClose: () => void }) {
  const { t } = useTranslation('chat')
  const run = useChatWrite()
  const [name, setName] = useState(category?.name ?? '')
  const [busy, setBusy] = useState(false)
  const trimmed = name.trim()
  const submit = async () => {
    if (category && trimmed === category.name) return onClose()
    setBusy(true)
    const done = await run(category ? t('mobile.errors.renameCategory') : t('mobile.errors.createCategory'), (client, workspaceId) =>
      category ? chat.renameCategory(client, workspaceId, category.id, trimmed) : chat.createCategory(client, workspaceId, trimmed),
    )
    setBusy(false)
    if (done) onClose()
  }
  return (
    <FormSheet visible title={category ? t('dialogs.category.renameTitle') : t('dialogs.category.newTitle')} submitLabel={category ? t('sidebar.section.rename') : t('mobile.channelSheets.create')} canSubmit={trimmed !== ''} busy={busy} onSubmit={() => void submit()} onClose={onClose}>
      <Input label={t('dialogs.category.name')} required autoFocus maxLength={60} placeholder={t('dialogs.category.namePlaceholder')} value={name} onChangeText={setName} />
    </FormSheet>
  )
}

/** Picks people and opens the direct message with exactly them; only yourself opens your notes. */
export function NewMessageSheet({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('chat')
  const { user } = useOrbit()
  const members = useMembers().data ?? []
  const conversations = useConversations().data ?? []
  const run = useChatWrite()
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    setBusy(true)
    // the server adds the caller to every DM: only yourself is the DM with yourself
    const dm = await run(t('mobile.errors.openDm'), (client, workspaceId) => chat.openDm(client, workspaceId, selectedIds.filter((id) => id !== user.id)))
    setBusy(false)
    if (dm) {
      onClose()
      router.push(`/chat/${dm.id}`)
    }
  }
  return (
    <FormSheet visible title={t('dialogs.newMessage.title')} description={t('dialogs.newMessage.description')} submitLabel={t('dialogs.browse.open')} canSubmit={selectedIds.length > 0} busy={busy} onSubmit={() => void submit()} onClose={onClose}>
      <MemberPicker autoFocus people={messageablePeople(members, conversations, user.id)} selectedIds={selectedIds} onChange={setSelectedIds} />
    </FormSheet>
  )
}

/** Adds workspace members who are not in the channel yet. */
export function AddPeopleSheet({ conversation, onClose }: { conversation: ConversationRecord; onClose: () => void }) {
  const { t } = useTranslation('chat')
  const { user } = useOrbit()
  const members = useMembers().data ?? []
  const run = useChatWrite()
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    setBusy(true)
    const done = await run(t('mobile.errors.addPeople'), (client, workspaceId) => chat.addMembers(client, workspaceId, conversation.id, selectedIds))
    setBusy(false)
    if (done) onClose()
  }
  return (
    <FormSheet
      visible
      title={t('panes.members.addPeopleTo', { channel: conversation.name })}
      submitLabel={selectedIds.length > 1 ? t('mobile.channelSheets.addCount', { count: selectedIds.length }) : t('mobile.channelSheets.add')}
      canSubmit={selectedIds.length > 0}
      busy={busy}
      onSubmit={() => void submit()}
      onClose={onClose}
    >
      <MemberPicker autoFocus people={addablePeople(conversation, members, user.id)} selectedIds={selectedIds} onChange={setSelectedIds} />
    </FormSheet>
  )
}

/** The web `MemberPicker`: the chosen people as chips, a search field, and the list with a check on each chosen one. */
export function MemberPicker({ people, selectedIds, onChange, autoFocus = false }: { people: readonly Person[]; selectedIds: readonly string[]; onChange: (ids: string[]) => void; autoFocus?: boolean }) {
  const { t } = useTranslation('chat')
  const { colors } = useTheme()
  const [query, setQuery] = useState('')
  const toggle = (id: string) => onChange(selectedIds.includes(id) ? selectedIds.filter((other) => other !== id) : [...selectedIds, id])
  const chosen = selectedIds.flatMap((id) => people.find((person) => person.id === id) ?? [])
  const shown = matchPeople(people, query)
  return (
    <View className="gap-2">
      {chosen.length > 0 ? (
        <View className="flex-row flex-wrap gap-1.5">
          {chosen.map((person) => (
            <Pressable
              key={person.id}
              accessibilityRole="button"
              accessibilityLabel={t('dialogs.memberPicker.remove', { name: person.name })}
              onPress={() => toggle(person.id)}
              className="h-7 flex-row items-center gap-1.5 pl-1 pr-2 rounded-full bg-secondary"
            >
              <Avatar id={person.id} name={person.name} size={20} />
              <Text className="font-noto-medium text-[13px] text-secondary-foreground">{person.name}</Text>
              <Icon name="x" size={12} color={colors.mutedForeground} />
            </Pressable>
          ))}
        </View>
      ) : null}
      <Input autoFocus={autoFocus} placeholder={t('mobile.channelSheets.searchPeople')} value={query} onChangeText={setQuery} autoCapitalize="none" autoCorrect={false} accessibilityLabel={t('mobile.channelSheets.searchPeople')} />
      <View>
        {shown.length === 0 ? <Text className="text-[14px] p-2 text-muted-foreground">{t('mobile.channelSheets.noPeople')}</Text> : null}
        {shown.map((person) => {
          const selected = selectedIds.includes(person.id)
          return (
            <Pressable
              key={person.id}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={person.name}
              onPress={() => toggle(person.id)}
              className="h-11 flex-row items-center gap-2.5 px-2 rounded-md active:bg-muted/80"
            >
              <Avatar id={person.id} name={person.name} size={28} />
              <Text numberOfLines={1} className="text-[14px] flex-1">
                {person.name}
              </Text>
              <View
                className={`size-4.5 rounded-[5px] border items-center justify-center ${selected ? 'border-primary bg-primary' : 'border-input'}`}
              >
                {selected ? <Icon name="check" size={12} color={colors.primaryForeground} /> : null}
              </View>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

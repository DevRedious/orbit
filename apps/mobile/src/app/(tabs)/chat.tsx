import { router } from 'expo-router'
import { type ReactNode, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FlatList, Pressable, View } from 'react-native'

import { AccountMenu } from '../../components/AccountMenu'
import { CategorySheet, NewChannelSheet, NewMessageSheet } from '../../components/chat/ChannelSheets'
import { ConversationOptions } from '../../components/chat/ConversationOptions'
import { CustomThemeSheet } from '../../components/settings/CustomThemeSheet'
import { Emoji } from '../../components/chat/EmojiPicker'
import { ActionSheet, type SheetItem } from '../../components/chat/Sheet'
import { type ChatSection, chatSections, conversationBadge, conversationTitle, unreadThreadCount } from '../../data/chat'
import * as chat from '../../data/chat-api'
import type { CategoryRecord, ConversationRecord, ConversationStateRecord } from '../../data/orbit'
import { useOwnStatus } from '../../hooks/account'
import { confirmAction, useChatWrite, useFollowedThreads, useIsChatAdmin } from '../../hooks/chat'
import { useIsGuest, useOrbit } from '../../orbit-context'
import { useChatCategories, useChatStates, useChatBadge, useConversations, usePeople } from '../../queries'
import { setAppLook, setCustomTheme, useCustomThemeChoice, useCustomThemeOf, useTheme } from '../../theme'
import { Avatar, CountBadge, EmptyState, ErrorView, HeaderTitle, Icon, type IconName, IconButton, LoadingView, PaneHeader, PullRefresh, SafeAreaView, Text } from '../../ui'
import { useShownPresence } from '../../components/chat/Pane'

const PRESENCE_LABEL = { online: 'shell:presence.online', idle: 'shell:presence.idle', dnd: 'shell:presence.dnd', invisible: 'shell:presence.invisible' } as const

/** The sheet or form open over the list. */
type Overlay =
  | { kind: 'new' }
  | { kind: 'message' }
  | { kind: 'channel'; categoryId: string | null }
  | { kind: 'category'; category?: CategoryRecord }
  | { kind: 'category-options'; category: CategoryRecord }

/** One line of the chat list: the pinned Unreads and Threads, "No conversations", a section title, or a conversation. */
type ChatLine =
  | { kind: 'unreads' | 'threads' | 'empty'; key: string }
  | { kind: 'section'; key: string; section: ChatSection }
  | { kind: 'conversation'; key: string; conversation: ConversationRecord }

/** The web's mobile chat list: Unreads and Threads, then each section, then the user bar. */
export default function ChatScreen() {
  const { t, i18n } = useTranslation(['chat', 'shell'])
  const { user } = useOrbit()
  const { colors } = useTheme()
  const conversations = useConversations()
  const categories = useChatCategories()
  const states = useChatStates()
  const people = usePeople()
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set())
  const [overlay, setOverlay] = useState<Overlay | null>(null)
  const [accountOpen, setAccountOpen] = useState(false)
  const [themeOpen, setThemeOpen] = useState(false)
  const theme = useCustomThemeOf('chat')
  const themeChoice = useCustomThemeChoice()
  const perApp = Boolean(themeChoice && 'apps' in themeChoice)
  const ownStatus = useOwnStatus()
  const admin = useIsChatAdmin()
  // a guest is only in the private channels it was added to: it browses and makes none
  const guest = useIsGuest()
  const run = useChatWrite()
  const threads = useFollowedThreads()
  const unreads = useChatBadge().count
  const close = () => setOverlay(null)

  const sections = useMemo(
    () => (conversations.data && categories.data && states.data ? chatSections(conversations.data, categories.data, states.data, user.id) : []),
    // the section titles are in the current language
    [categories.data, conversations.data, states.data, user.id, i18n.language],
  )
  // one flat list, so that only the rows on screen render (a workspace can have hundreds of channels)
  const lines = useMemo((): ChatLine[] => [
    { kind: 'unreads', key: 'unreads' },
    { kind: 'threads', key: 'threads' },
    ...(sections.length === 0 ? [{ kind: 'empty', key: 'empty' } as const] : []),
    ...sections.flatMap((section): ChatLine[] => [
      { kind: 'section', key: `section:${section.key}`, section },
      ...(collapsed.has(section.key) ? [] : section.conversations.map((conversation): ChatLine => ({ kind: 'conversation', key: `${section.key}:${conversation.id}`, conversation }))),
    ]),
  ], [sections, collapsed])
  const refresh = () => Promise.all([conversations.refetch(), categories.refetch(), states.refetch()])
  const stateById = new Map((states.data ?? []).map((state) => [state.conversation_id, state]))
  const toggle = (key: string) =>
    setCollapsed((current) => {
      const next = new Set(current)
      if (!next.delete(key)) next.add(key)
      return next
    })

  return (
    <SafeAreaView edges={['left', 'right']} className="flex-1 bg-card">
      {/* the web chat sidebar's header: 48px, `gap-1 pr-2` on a 12px start */}
      <PaneHeader className="bg-card h-12 gap-1 pl-3 pr-2">
        <View className="flex-1">
          <HeaderTitle>{t('sidebar.title')}</HeaderTitle>
        </View>
        {/* the web passes size={20}, but the button's `[&_svg:not([class*='size-'])]:size-4` draws the icons at 16px */}
        <IconButton icon="brush" label={t('sidebar.customTheme')} size={32} iconSize={16} color={colors.mutedForeground} onPress={() => setThemeOpen(true)} />
        <IconButton icon="plus" label={t('sidebar.new')} size={32} iconSize={16} color={colors.mutedForeground} onPress={() => setOverlay({ kind: 'new' })} />
      </PaneHeader>
      {!conversations.data || !categories.data || !states.data ? (
        conversations.error || categories.error || states.error ? (
          <ErrorView error={conversations.error ?? categories.error ?? states.error} onRetry={() => void refresh()} />
        ) : (
          <LoadingView />
        )
      ) : (
        <FlatList
          data={lines}
          keyExtractor={(line) => line.key}
          contentContainerClassName="px-2 pt-2 pb-2"
          refreshControl={<PullRefresh onRefresh={() => refresh()} />}
          renderItem={({ item: line }) => {
            switch (line.kind) {
              case 'unreads':
                return <PinnedRow icon="directInbox" name={t('sidebar.unreads')} count={unreads} onPress={() => router.push('/chat/unreads')} />
              case 'threads':
                return (
                  <View className="mt-px">
                    <PinnedRow icon="layer" name={t('sidebar.threads')} count={unreadThreadCount(threads.data ?? [])} onPress={() => router.push('/chat/threads')} />
                  </View>
                )
              case 'empty':
                return (
                  <View className="mt-3">
                    <EmptyState
                      icon="chat"
                      title={t('mobile.list.emptyTitle')}
                      description={guest ? t('conversation.page.emptyDescriptionGuest') : t('mobile.list.emptyDescription')}
                    />
                  </View>
                )
              case 'section': {
                const { section } = line
                const open = !collapsed.has(section.key)
                const category = admin ? categories.data?.find((item) => `category-${item.id}` === section.key) : undefined
                const onAdd =
                  section.key === 'dms'
                    ? () => setOverlay({ kind: 'message' })
                    : section.key === 'favorites' || guest
                      ? null
                      : () => setOverlay({ kind: 'channel', categoryId: section.key.startsWith('category-') ? section.key.slice('category-'.length) : null })
                return (
                  <View className="mt-3 h-7 flex-row items-center gap-0.5 pr-1.5">
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ expanded: open }}
                      accessibilityLabel={section.title}
                      onPress={() => toggle(section.key)}
                      className="flex-1 h-6 flex-row items-center gap-1 px-2"
                    >
                      <Icon name={open ? 'chevronDown' : 'chevronRight'} size={12} color={colors.mutedForeground} />
                      <Text numberOfLines={1} className="text-[12px] leading-[16px] text-muted-foreground">
                        {section.title}
                      </Text>
                    </Pressable>
                    {category ? <IconButton icon="more" label={t('sidebar.section.categoryOptions', { name: category.name })} size={24} color={colors.mutedForeground} onPress={() => setOverlay({ kind: 'category-options', category })} /> : null}
                    {onAdd ? <IconButton icon="plus" label={section.key === 'dms' ? t('sidebar.newMessage') : t('sidebar.newChannelIn', { section: section.title })} size={24} color={colors.mutedForeground} onPress={onAdd} /> : null}
                  </View>
                )
              }
              case 'conversation':
                return (
                  <View className="mt-px">
                    <ConversationRow
                      conversation={line.conversation}
                      title={conversationTitle(line.conversation, people, user.id)}
                      state={stateById.get(line.conversation.id)}
                      userId={user.id}
                    />
                  </View>
                )
            }
          }}
        />
      )}
      <View className="h-12 flex-row items-center px-2 border-t border-border">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('sidebar.userBar.statusMenu', { name: user.display_name })}
          onPress={() => setAccountOpen(true)}
          className="flex-1 h-9 flex-row items-center gap-2 px-1.5 rounded-lg active:bg-muted"
        >
          <Avatar id={user.id} name={user.display_name} size={28} presence={user.status.presence} surface={colors.card} />
          <View className="flex-1 min-w-0">
            <Text numberOfLines={1} className="font-noto-medium text-[13px] leading-[16px]">
              {user.display_name}
            </Text>
            <View className="flex-row items-center gap-1 min-w-0">
              {ownStatus.emoji ? <Emoji value={ownStatus.emoji} size={12} /> : null}
              <Text numberOfLines={1} className="flex-1 text-[11px] leading-[14px] text-muted-foreground">
                {ownStatus.emoji || ownStatus.text ? ownStatus.text : t(PRESENCE_LABEL[ownStatus.presence])}
              </Text>
            </View>
          </View>
        </Pressable>
      </View>
      <CustomThemeSheet
        visible={themeOpen}
        title={perApp ? t('sidebar.theme.chatTitle') : t('sidebar.customTheme')}
        description={perApp ? t('mobile.list.themeDescription') : t('sidebar.theme.appDescription')}
        value={theme}
        onSave={(next) => (perApp ? setAppLook('chat', next) : setCustomTheme(next))}
        onClose={() => setThemeOpen(false)}
      />
      <AccountMenu visible={accountOpen} onClose={() => setAccountOpen(false)} onNavigate={(href) => router.navigate(href)} />
      <ActionSheet
        visible={overlay?.kind === 'new'}
        items={[
          { key: 'message', label: t('sidebar.newMessage'), icon: 'messages2', onPress: () => setOverlay({ kind: 'message' }) },
          ...(guest ? [] : [
            { key: 'channel', label: t('sidebar.newChannel'), icon: 'hashtag' as const, onPress: () => setOverlay({ kind: 'channel', categoryId: null }) },
            { key: 'browse', label: t('sidebar.browseChannels'), icon: 'search' as const, onPress: () => router.push('/chat/browse') },
          ]),
          ...(admin ? [{ key: 'category', label: t('sidebar.newCategory'), icon: 'category' as const, onPress: () => setOverlay({ kind: 'category' }) }] : []),
        ]}
        onClose={close}
      />
      <ActionSheet
        visible={overlay?.kind === 'category-options'}
        title={overlay?.kind === 'category-options' ? overlay.category.name : undefined}
        items={overlay?.kind === 'category-options' ? categoryItems(overlay.category) : []}
        onClose={close}
      />
      {overlay?.kind === 'message' ? <NewMessageSheet onClose={close} /> : null}
      {overlay?.kind === 'channel' ? <NewChannelSheet categoryId={overlay.categoryId} onClose={close} /> : null}
      {overlay?.kind === 'category' ? <CategorySheet category={overlay.category} onClose={close} /> : null}
    </SafeAreaView>
  )

  function categoryItems(category: CategoryRecord): SheetItem[] {
    const remove = async () => {
      const confirmed = await confirmAction(t('mobile.list.deleteCategoryTitle', { name: category.name }), t('mobile.list.deleteCategoryDescription'), t('sidebar.section.deleteCategory'))
      if (confirmed) await run(t('mobile.errors.deleteCategory'), (client, workspaceId) => chat.deleteCategory(client, workspaceId, category.id))
    }
    return [
      { key: 'rename', label: t('sidebar.section.rename'), icon: 'edit', onPress: () => setOverlay({ kind: 'category', category }) },
      { key: 'delete', label: t('sidebar.section.deleteCategory'), icon: 'trash', destructive: true, onPress: () => void remove() },
    ]
  }
}

/** `Unreads` and `Threads`, each with its count. */
function PinnedRow({ icon, name, count, onPress }: { icon: IconName; name: string; count: number; onPress: () => void }) {
  const { t } = useTranslation('chat')
  return <Row leading={<Glyph icon={icon} />} name={name} unread={count > 0} label={count > 0 ? t('sidebar.pinnedUnread', { label: name, count }) : name} onPress={onPress} end={count > 0 ? <CountBadge count={count} /> : undefined} />
}

function Glyph({ icon }: { icon: IconName }) {
  const { colors } = useTheme()
  return (
    <View className="size-4.5 items-center justify-center">
      <Icon name={icon} size={16} color={colors.mutedForeground} />
    </View>
  )
}

/** The web `ChatRow` at phone size: 40px, 14px text at 80% foreground, bold and full color when unread. */
function Row({ leading, name, unread = false, muted = false, end, onPress, onLongPress, label }: { leading: ReactNode; name: string; unread?: boolean; muted?: boolean; end?: ReactNode; onPress?: () => void; onLongPress?: () => void; label?: string }) {
  return (
    <View className="h-10 flex-row items-center rounded-sm">
      <Pressable
        accessibilityRole={onPress ? 'link' : undefined}
        accessibilityLabel={label ?? name}
        disabled={!onPress}
        onPress={onPress}
        onLongPress={onLongPress}
        className="flex-1 h-10 flex-row items-center gap-2 pl-2 rounded-sm active:bg-muted/60"
      >
        {leading}
        <Text numberOfLines={1} className={`text-[14px] leading-[20px] shrink ${unread ? 'font-noto-semibold text-foreground' : muted ? 'text-muted-foreground' : 'text-foreground/80'}`}>
          {name}
        </Text>
      </Pressable>
      {end ? <View className="flex-row items-center gap-1.5 pl-1 pr-2">{end}</View> : null}
    </View>
  )
}

function ConversationRow({ conversation, title, state, userId }: { conversation: ConversationRecord; title: string; state: ConversationStateRecord | undefined; userId: string }) {
  const { t } = useTranslation('chat')
  const { colors } = useTheme()
  const badge = conversationBadge(conversation, state, userId)
  const [options, setOptions] = useState(false)
  const shown = useShownPresence()
  const peers = conversation.member_ids.filter((id) => id !== userId)
  const peer = peers[0] ?? userId
  const leading =
    conversation.kind === 'dm' ? (
      // like the web, a presence dot only for a DM with one other person
      <Avatar id={peer} name={title} size={20} presence={peers.length === 1 ? shown(peer) : undefined} surface={colors.card} />
    ) : (
      <View accessibilityLabel={conversation.kind === 'private' ? t('sidebar.row.privateChannel') : undefined}>
        <Glyph icon={conversation.kind === 'private' ? 'lock' : 'hashtag'} />
      </View>
    )
  return (
    <>
      <Row
        leading={leading}
        name={title}
        unread={badge.unread}
        muted={state?.notify === 'muted'}
        label={badge.count ? t('sidebar.pinnedUnread', { label: title, count: badge.count }) : title}
        onPress={() => router.push(`/chat/${conversation.id}`)}
        onLongPress={() => setOptions(true)}
        end={
          <>
            <IconButton icon="more" label={t('sidebar.row.optionsFor', { title })} size={24} color={colors.mutedForeground} onPress={() => setOptions(true)} />
            {badge.count > 0 ? <CountBadge count={badge.count} /> : badge.unread ? <View className="size-1.5 bg-primary" /> : null}
          </>
        }
      />
      <ConversationOptions conversation={conversation} title={title} placement="row" visible={options} onClose={() => setOptions(false)} />
    </>
  )
}

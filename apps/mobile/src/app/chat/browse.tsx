import { router } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable, ScrollView, View } from 'react-native'

import { ChatPane } from '../../components/chat/Pane'
import * as chat from '../../data/chat-api'
import { useChatWrite } from '../../hooks/chat'
import { useOrbit } from '../../orbit-context'
import { useConversations } from '../../queries'
import { useTheme } from '../../theme'
import { Button, EmptyState, Icon, Input, LoadingView, Text } from '../../ui'

/** Browse channels: the public channels you are not in, to open or join. Joined ones are in the chat list. */
export default function BrowseChannelsScreen() {
  const { t } = useTranslation('chat')
  const { user } = useOrbit()
  const { colors } = useTheme()
  const conversations = useConversations()
  const run = useChatWrite()
  const [query, setQuery] = useState('')
  const [joining, setJoining] = useState<string | null>(null)
  const text = query.trim().toLowerCase().replace(/^#/, '')
  const channels = (conversations.data ?? [])
    .filter((item) => item.kind === 'public' && !item.archived && !item.member_ids.includes(user.id))
    .filter((item) => !text || item.name.includes(text) || item.topic.toLowerCase().includes(text))
    .sort((a, b) => a.name.localeCompare(b.name))

  const join = async (id: string) => {
    setJoining(id)
    const joined = await run(t('mobile.errors.joinChannel'), (client, workspaceId) => chat.joinChannel(client, workspaceId, id))
    setJoining(null)
    if (joined) router.replace(`/chat/${id}`)
  }

  return (
    <ChatPane title={t('sidebar.browseChannels')}>
      <View className="px-3 pb-2">
        <Input placeholder={t('mobile.browse.search')} value={query} onChangeText={setQuery} autoCapitalize="none" autoCorrect={false} accessibilityLabel={t('mobile.browse.search')} />
      </View>
      {!conversations.data ? (
        <LoadingView />
      ) : channels.length === 0 ? (
        <EmptyState icon="hashtag" title={text ? t('mobile.browse.noMatchTitle') : t('mobile.browse.allJoinedTitle')} description={text ? t('mobile.browse.noMatchDescription') : t('mobile.browse.allJoinedDescription')} />
      ) : (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="px-2">
          {channels.map((channel) => (
            <View key={channel.id} className="flex-row items-center gap-2 rounded-md">
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={t('mobile.open', { name: `#${channel.name}` })}
                onPress={() => router.push(`/chat/${channel.id}`)}
                className="flex-1 flex-row items-center gap-2 p-2 rounded-md active:bg-muted/60"
              >
                <Icon name="hashtag" size={16} color={colors.mutedForeground} />
                <View className="flex-1 min-w-0">
                  <Text numberOfLines={1} className="font-noto-medium text-[14px]">
                    {channel.name}
                  </Text>
                  <Text numberOfLines={1} className="text-[12px] text-muted-foreground">
                    {channel.topic || t('dialogs.browse.members', { count: channel.member_ids.length })}
                  </Text>
                </View>
              </Pressable>
              <Button label={t('dialogs.browse.join')} size="sm" variant="outline" loading={joining === channel.id} onPress={() => void join(channel.id)} />
            </View>
          ))}
        </ScrollView>
      )}
    </ChatPane>
  )
}

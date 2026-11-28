import { type Href, router } from 'expo-router'
import type { BottomTabBarProps } from 'expo-router/js-tabs'
import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useIsGuest } from '../orbit-context'
import { guestSettings } from '../data/guest'
import { useMailBadge, useMailEnabled } from '../hooks/mail'
import { useChatBadge } from '../queries'
import { useTheme } from '../theme'
import { CountBadge, Icon, type IconName, Text } from '../ui'

/** The web `MobileDock`: the tab routes in its order. Mail shows only while it is on for the server: the web shows it disabled, and App Store guideline 2.1 refuses "coming soon" items. */
const ITEMS: { route: string; href: Href; label: 'home' | 'tasks' | 'docs' | 'chat' | 'mail' | 'settings'; icon: IconName }[] = [
  { route: 'index', href: '/', label: 'home', icon: 'home' },
  { route: 'tasks', href: '/tasks', label: 'tasks', icon: 'tasks' },
  { route: 'docs', href: '/docs', label: 'docs', icon: 'docs' },
  { route: 'chat', href: '/chat', label: 'chat', icon: 'chat' },
  { route: 'mail', href: '/mail', label: 'mail', icon: 'mail' },
  { route: 'settings', href: '/settings', label: 'settings', icon: 'settings' },
]

/** A guest's dock: Chat and its own account settings (the web's `/profile`), as it has no workspace settings. */
const GUEST_ITEMS = ITEMS.filter((item) => item.route === 'chat' || item.route === 'settings').map((item) =>
  item.route === 'settings' ? { ...item, href: guestSettings as Href } : item,
)

export function Dock({ state }: BottomTabBarProps) {
  const { t } = useTranslation('shell')
  const { colors } = useTheme()
  const mailEnabled = useMailEnabled()
  const mailBadge = useMailBadge()
  const items = useIsGuest() ? GUEST_ITEMS : ITEMS.filter((item) => item.route !== 'mail' || mailEnabled)
  const insets = useSafeAreaInsets()
  const chatBadge = useChatBadge()
  const current = state.routes[state.index]?.name
  return (
    <View accessibilityRole="tablist" className="flex-row min-h-14 pt-3 bg-background" style={{ paddingBottom: insets.bottom }}>
      {items.map((item) => {
        const active = item.route === current
        const count = item.route === 'chat' ? chatBadge.count : item.route === 'mail' ? mailBadge : 0
        // a dot when chat is unread but nothing counts, like a channel message that does not mention you
        const dot = item.route === 'chat' && count === 0 && chatBadge.unread
        const color = active ? colors.primary : colors.mutedForeground
        const label = t(`nav.${item.label}`)
        return (
          <Pressable
            key={item.route}
            accessibilityRole="tab"
            accessibilityLabel={count > 0 ? t('nav.unreadCount', { label, count }) : dot ? t('nav.unread', { label }) : label}
            accessibilityState={{ selected: active }}
            onPress={() => router.navigate(item.href)}
            className="flex-1 h-11 items-center justify-center gap-0.5"
          >
            <View>
              <Icon name={item.icon} size={20} color={color} />
              {count > 0 ? (
                <View className="absolute -top-1 left-3">
                  <CountBadge count={count} />
                </View>
              ) : dot ? (
                <View className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-primary" />
              ) : null}
            </View>
            <Text className={`font-noto-medium text-[10px] ${active ? 'text-primary' : 'text-muted-foreground'}`}>{label}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

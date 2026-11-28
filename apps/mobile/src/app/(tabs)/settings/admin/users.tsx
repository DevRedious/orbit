import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Share, View } from 'react-native'
import { TextInput } from '../../../../ui/scaled'

import { ActionSheet, ConfirmDialog, type ConfirmRequest, Dialog, type SheetAction } from '../../../../components/settings/Dialog'
import { AdminShell, Badge, type BadgeTone, InitialAvatar, Note, RowText, SettingsCard, SettingsRow, SmallOutlineButton } from '../../../../components/settings/Shell'
import { type AdminAction, adminActionBlocked, adminActions, type AdminBadge, adminBadgeLabel, adminBadges, adminProblem, type AdminUser } from '../../../../data/admin-api'
import { useAuthOptions } from '../../../../hooks/account'
import { useAdminUserSummary, useAdminUserWrites, useAdminUsers } from '../../../../hooks/admin'
import { useOrbit } from '../../../../orbit-context'
import { useTheme } from '../../../../theme'
import { Button, Input, Text } from '../../../../ui'

const BADGE_TONE: Record<AdminBadge, BadgeTone> = { Root: 'primary', Admin: 'secondary', '2FA': 'outline', Suspended: 'destructive', Deleted: 'secondary' }

/** A row of labelled numbers; `–` until the value loads (the web's `StatGrid`). */
function StatRow({ stats }: { stats: { label: string; value: number | undefined }[] }) {
  return (
    <View className="flex-row">
      {stats.map((stat, index) => (
        <View key={stat.label} className={`flex-1 gap-1 px-4 py-3 border-border ${index === 0 ? '' : 'border-l'}`}>
          <Text className="text-[12px] leading-[16px] text-muted-foreground">{stat.label}</Text>
          <Text className="font-noto-semibold text-[20px] leading-[28px] text-foreground" style={{ fontVariant: ['tabular-nums'] }}>{stat.value ?? '–'}</Text>
        </View>
      ))}
    </View>
  )
}

/** The web's Admin → Users: the Overview and Active users counts, then the accounts a search on the server finds, with the Manage menu. */
export default function AdminUsersScreen() {
  const { t, i18n } = useTranslation(['admin', 'common'])
  const { user: viewer, setUser } = useOrbit()
  const { colors } = useTheme()
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  // the web waits 250 ms after the last keystroke before it searches
  useEffect(() => {
    const timer = setTimeout(() => setSearch(query.trim()), 250)
    return () => clearTimeout(timer)
  }, [query])
  const users = useAdminUsers(search)
  const summary = useAdminUserSummary()
  const stats = [
    { label: t('users.overview.users'), value: summary.data?.users },
    ...(summary.data?.trials ? [
      { label: t('users.overview.trialsOngoing'), value: summary.data.trials.ongoing },
      { label: t('users.overview.trialsExpired'), value: summary.data.trials.expired },
    ] : []),
  ]
  const active = [
    { label: t('users.active.daily'), value: summary.data?.active.daily },
    { label: t('users.active.weekly'), value: summary.data?.active.weekly },
    { label: t('users.active.monthly'), value: summary.data?.active.monthly },
  ]
  const writes = useAdminUserWrites()
  const options = useAuthOptions().data
  const cloud = options?.billing_enabled === true
  const [managing, setManaging] = useState<AdminUser | null>(null)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const [link, setLink] = useState<{ user: AdminUser; url: string; expiresAt: string } | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [emailUser, setEmailUser] = useState<AdminUser | null>(null)
  const [newEmail, setNewEmail] = useState('')
  const list = users.data?.pages.flatMap((page) => page.items) ?? []
  const failed = [writes.suspend, writes.setAdmin, writes.resetTwoFactor, writes.recoveryLink].find((write) => write.isError)?.error

  const run = (user: AdminUser, action: AdminAction) => {
    switch (action) {
      case 'change-email':
        writes.changeEmail.reset()
        setNewEmail('')
        return setEmailUser(user)
      case 'make-admin':
        return setConfirm({
          title: t('users.makeAdminTitle', { name: user.display_name }),
          description: t('users.makeAdminDescription'),
          confirmLabel: t('users.makeAdmin'),
          onConfirm: () => writes.setAdmin.mutate({ userId: user.id, isAdmin: true }, { onSuccess: () => setDone(t('users.nowAdmin', { name: user.display_name })) }),
        })
      case 'remove-admin':
        return writes.setAdmin.mutate({ userId: user.id, isAdmin: false }, { onSuccess: () => setDone(t('users.noLongerAdmin', { name: user.display_name })) })
      case 'recovery-link':
        return writes.recoveryLink.mutate(user.id, {
          onSuccess: (created) => {
            if (created.url) setLink({ user, url: created.url, expiresAt: created.expires_at })
            else setDone(t('users.mobile.resetEmailSent', { email: created.sent_to ?? user.email }))
          },
        })
      case 'reset-two-factor':
        return setConfirm({
          title: t('users.resetTwoFactorTitle', { name: user.display_name }),
          description: cloud ? t('users.resetTwoFactorDescriptionCloud') : t('users.resetTwoFactorDescription'),
          confirmLabel: t('users.resetTwoFactor'),
          danger: true,
          onConfirm: () => writes.resetTwoFactor.mutate(user.id, { onSuccess: () => setDone(t('users.twoFactorOff', { name: user.display_name })) }),
        })
      case 'suspend':
        return setConfirm({
          title: t('users.suspendTitle', { name: user.display_name }),
          description: t('users.suspendDescription'),
          confirmLabel: t('users.suspend'),
          danger: true,
          onConfirm: () => writes.suspend.mutate({ userId: user.id, suspended: true }, { onSuccess: () => setDone(t('users.suspended', { name: user.display_name })) }),
        })
      case 'reinstate':
        return writes.suspend.mutate({ userId: user.id, suspended: false }, { onSuccess: () => setDone(t('users.reinstated', { name: user.display_name })) })
    }
  }
  const saveEmail = (user: AdminUser) => {
    const email = newEmail.trim()
    writes.changeEmail.mutate({ userId: user.id, email }, {
      onSuccess: () => {
        if (user.id === viewer.id) setUser({ ...viewer, email })
        setEmailUser(null)
        setDone(t('changeEmail.changed', { name: user.display_name, email }))
      },
    })
  }
  const LABELS: Record<AdminAction, string> = {
    'change-email': t('users.changeEmail'),
    'make-admin': t('users.makeAdmin'),
    'remove-admin': t('users.removeAdmin'),
    'recovery-link': cloud ? t('users.sendReset') : t('users.createRecovery'),
    'reset-two-factor': t('users.resetTwoFactor'),
    suspend: t('users.suspend'),
    reinstate: t('users.reinstate'),
  }
  const sheet: SheetAction[] = managing
    ? adminActions(managing, viewer).map((action) => ({
        label: LABELS[action],
        destructive: action === 'suspend' || action === 'reset-two-factor',
        disabled: adminActionBlocked(action, options) !== null,
        detail: adminActionBlocked(action, options) ?? undefined,
        onPress: () => {
          setDone(null)
          run(managing, action)
        },
      }))
    : []

  return (
    <AdminShell onRefresh={() => Promise.all([summary.refetch(), users.refetch()])}>
      <SettingsCard title={t('users.overview.title')} description={t('users.overview.description')} flush>
        <StatRow stats={stats} />
      </SettingsCard>
      <SettingsCard title={t('users.active.title')} description={t('users.active.description')} flush>
        <StatRow stats={active} />
      </SettingsCard>
      <SettingsCard
        title={t('users.title')}
        actions={
          // the web's `h-8 w-40` search field in the title strip
          <View className="h-8 w-40 flex-row items-center gap-1.5 px-2.5 rounded-lg border border-input dark:bg-input/30">
            <TextInput
              accessibilityLabel={t('users.search')}
              placeholder={t('users.searchPlaceholder')}
              placeholderTextColor={colors.mutedForeground}
              value={query}
              onChangeText={setQuery}
              autoCapitalize="none"
              autoCorrect={false}
              className="font-noto text-[16px] leading-[1.45] flex-1 min-w-0 py-0 text-foreground"
            />
          </View>
        }
        flush
      >
        {!search ? <View className="px-4 py-3"><Note>{t('users.searchPrompt')}</Note></View> : null}
        {search && users.isPending ? <View className="px-4 py-3"><Note>{t('users.searching')}</Note></View> : null}
        {users.isError ? (
          <View className="px-4 py-3 flex-row items-center gap-2">
            <Note error>{t('users.loadFailed')}</Note>
            <Button label={t('retry')} variant="ghost" onPress={() => void users.refetch()} />
          </View>
        ) : null}
        {search && users.data && list.length === 0 ? <View className="px-4 py-3"><Note>{t('users.noMatch', { search })}</Note></View> : null}
        {search ? list.map((user, index) => (
          <SettingsRow key={user.id} first={index === 0}>
            <InitialAvatar name={user.display_name || user.email} size={32} />
            <RowText
              title={user.display_name}
              // a deleted account's email is a placeholder that frees the address; the web hides the workspace count and last activity below 900px
              subtitle={user.deleted ? t('users.anonymized') : user.email}
              badges={adminBadges(user).map((badge) => <Badge key={badge} label={adminBadgeLabel(badge)} tone={BADGE_TONE[badge]} />)}
            />
            <View className="w-24 flex-row justify-end">
              {adminActions(user, viewer).length > 0 ? <SmallOutlineButton label={t('users.manage')} accessibilityLabel={t('users.manageLabel', { name: user.display_name })} onPress={() => setManaging(user)} /> : null}
            </View>
          </SettingsRow>
        )) : null}
        {search && users.hasNextPage ? (
          <View className="p-2 items-center border-t border-border">
            <Button label={users.isFetchingNextPage ? t('common:loadingText') : t('users.mobile.loadMore')} variant="ghost" disabled={users.isFetchingNextPage} onPress={() => void users.fetchNextPage()} />
          </View>
        ) : null}
        {failed ? <View className="p-4 border-t border-border"><Note error>{adminProblem(failed)}</Note></View> : null}
        {done && !failed ? <View className="p-4 border-t border-border"><Note>{done}</Note></View> : null}
      </SettingsCard>

      <ActionSheet visible={managing !== null} title={managing?.display_name} actions={sheet} onClose={() => setManaging(null)} />
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
      <Dialog
        visible={link !== null}
        title={t('recoveryLink.title', { name: link?.user.display_name ?? '' })}
        description={link ? t('recoveryLink.description', { email: link.user.email, time: new Date(link.expiresAt).toLocaleTimeString(i18n.language) }) : undefined}
        onClose={() => setLink(null)}
        footer={
          <>
            <Button label={t('users.mobile.shareLink')} icon="send" variant="outline" onPress={() => link && void Share.share({ message: link.url })} />
            <Button label={t('common:done')} onPress={() => setLink(null)} />
          </>
        }
      >
        <Input label={t('recoveryLink.label')} value={link?.url ?? ''} editable={false} selectTextOnFocus />
      </Dialog>
      <Dialog
        visible={emailUser !== null}
        title={t('changeEmail.title', { name: emailUser?.display_name ?? '' })}
        description={cloud ? t('changeEmail.descriptionCloud') : t('changeEmail.description')}
        onClose={() => setEmailUser(null)}
        footer={
          <>
            <Button label={t('cancel')} variant="ghost" disabled={writes.changeEmail.isPending} onPress={() => setEmailUser(null)} />
            <Button
              label={writes.changeEmail.isPending ? t('saving') : t('changeEmail.submit')}
              disabled={writes.changeEmail.isPending || !newEmail.trim()}
              onPress={() => emailUser && saveEmail(emailUser)}
            />
          </>
        }
      >
        <Input
          label={t('changeEmail.newEmail')}
          value={newEmail}
          onChangeText={setNewEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoFocus
          description={t('changeEmail.now', { email: emailUser?.email ?? '' })}
          error={writes.changeEmail.isError ? adminProblem(writes.changeEmail.error) : undefined}
        />
      </Dialog>
    </AdminShell>
  )
}

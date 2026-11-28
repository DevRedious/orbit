import { Redirect, router } from 'expo-router'
import { type ReactNode, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { ConfirmDialog, type ConfirmRequest } from '../../../components/settings/Dialog'
import { Note, SettingsCard, SettingsShell, WORKSPACE_NAV } from '../../../components/settings/Shell'
import { problemMessage } from '../../../i18n/problem'
import { guestSettings } from '../../../data/guest'
import { useAuthOptions, useMemberWrites, useRenameWorkspace } from '../../../hooks/account'
import { useIsGuest, useOrbit } from '../../../orbit-context'
import { useMembers } from '../../../queries'
import { errorMessage } from '../../../session-context'
import { Button, Input, Text } from '../../../ui'

/**
 * The dock's Settings: the web's workspace General page (name, leave, version). The account pages and Sign out are in
 * the account menu, as on the web. A guest has no workspace settings, so it gets its account settings.
 */
export default function GeneralScreen() {
  const guest = useIsGuest()
  if (guest) return <Redirect href={guestSettings} />
  return <General />
}

function General() {
  const { t } = useTranslation('settings')
  const { workspace } = useOrbit()
  const version = useAuthOptions().data?.version

  return (
    <SettingsShell title="Settings" nav={WORKSPACE_NAV}>
      {workspace.permissions.includes('workspace.update') ? <WorkspaceName key={workspace.id} /> : null}
      <LeaveWorkspace key={`leave-${workspace.id}`} />
      {version ? <Text className="text-center text-[12px] leading-[16px] text-muted-foreground">{t('general.version', { version })}</Text> : null}
    </SettingsShell>
  )
}

function WorkspaceName() {
  const { t } = useTranslation(['settings', 'common', 'pulls'])
  const { workspace } = useOrbit()
  const rename = useRenameWorkspace()
  const [name, setName] = useState(workspace.name)
  const dirty = name.trim() !== workspace.name
  return (
    <SettingsCard title={t('general.title')}>
      <Input label={t('general.name')} value={name} onChangeText={setName} maxLength={100} returnKeyType="done" onSubmitEditing={() => dirty && name.trim() && rename.mutate(name.trim())} />
      {rename.isError ? <View className="mt-3"><Note error>{`${t('general.renameFailed')} ${problemMessage(rename.error, errorMessage(rename.error))}`}</Note></View> : null}
      {dirty ? (
        <View className="mt-4 flex-row gap-2 justify-end">
          <Button label={t('pulls:discard')} variant="outline" onPress={() => setName(workspace.name)} />
          <Button label={t('common:save')} loading={rename.isPending} disabled={!name.trim()} onPress={() => rename.mutate(name.trim())} />
        </View>
      ) : null}
    </SettingsCard>
  )
}

/** The web's underlined link inside a sentence. */
function InlineLink({ children, href }: { children?: ReactNode; href: '/settings/danger-zone' | '/settings/members' }) {
  return (
    <Text accessibilityRole="link" onPress={() => router.push(href)} className="text-[13px] leading-[19px] text-foreground underline">
      {children}
    </Text>
  )
}

/** Any member may leave; the owner transfers ownership first (`can_remove` on your own row). */
function LeaveWorkspace() {
  const { t } = useTranslation('settings')
  const { workspace, user } = useOrbit()
  const members = useMembers()
  const { leave } = useMemberWrites()
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const membership = members.data?.find((member) => member.user_id === user.id)
  // Orbit Cloud refuses ownership transfer.
  const billing = useAuthOptions().data?.billing_enabled ?? false

  if (membership && !membership.can_remove) {
    return (
      <SettingsCard title={t('leave.title')}>
        {billing ? (
          <Note>
            <Trans t={t} i18nKey="leave.ownerCloud" components={{ dangerZone: <InlineLink href="/settings/danger-zone" /> }} />
          </Note>
        ) : (
          <Note>
            <Trans t={t} i18nKey="leave.ownerTransfer" components={{ members: <InlineLink href="/settings/members" />, dangerZone: <InlineLink href="/settings/danger-zone" /> }} />
          </Note>
        )}
      </SettingsCard>
    )
  }
  return (
    <SettingsCard title={t('leave.title')}>
      <View className="items-start gap-2">
        <Button
          label={leave.isPending ? t('leave.leaving') : t('leave.confirm')}
          variant="destructive"
          disabled={!membership || leave.isPending}
          onPress={() =>
            setConfirm({
              title: t('leave.confirmTitle', { name: workspace.name }),
              description: t('leave.confirmDescription'),
              confirmLabel: t('leave.confirm'),
              danger: true,
              onConfirm: () => membership && leave.mutate(membership),
            })
          }
        />
        {leave.isError ? <Note error>{`${t('leave.failedShort')} ${problemMessage(leave.error, errorMessage(leave.error))}`}</Note> : null}
      </View>
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </SettingsCard>
  )
}

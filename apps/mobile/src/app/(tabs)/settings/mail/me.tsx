import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { SignaturesCard, SnippetsCard, SwipeActionsCard, UndoSendCard, VacationCard } from '../../../../components/settings/mail/MyMailCards'
import { Note, SettingsCard, SettingsShell, WORKSPACE_NAV } from '../../../../components/settings/Shell'
import { mailKeys } from '../../../../data/keys'
import { mailSendingKeys } from '../../../../data/mail-sending-api'
import { useMailEnabled } from '../../../../hooks/mail'
import { useOrbit } from '../../../../orbit-context'

/** The web's Settings → Mail → Mail preferences: each member's signatures, undo send delay, swipe actions, snippets and vacation reply. */
export default function MyMailScreen() {
  const { workspaceId } = useOrbit()
  const queryClient = useQueryClient()
  const mailEnabled = useMailEnabled()
  const { t } = useTranslation('settings')
  const refresh = () =>
    Promise.all(
      [mailKeys.fromAddresses(workspaceId).slice(0, 3), mailKeys.me(workspaceId), mailSendingKeys.signatures(workspaceId), mailSendingKeys.settingsMe(workspaceId), mailSendingKeys.snippets(workspaceId), ['mail', workspaceId, 'vacation']].map((queryKey) =>
        queryClient.invalidateQueries({ queryKey }),
      ),
    )
  return (
    <SettingsShell title={t('nav.areas.settings')} nav={WORKSPACE_NAV} onRefresh={mailEnabled ? refresh : undefined}>
      {mailEnabled ? (
        <>
          <SignaturesCard />
          <UndoSendCard />
          <SwipeActionsCard />
          <SnippetsCard />
          <VacationCard />
        </>
      ) : (
        <SettingsCard title={t('nav.items.mailPreferences')}>
          <Note>{t('mail.mailOffNote')}</Note>

        </SettingsCard>
      )}
    </SettingsShell>
  )
}

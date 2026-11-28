import { type Href, router } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { Note, RowIcon, RowText, Select, SettingsCard, SettingsRow, SettingsShell, WORKSPACE_NAV } from '../../../../components/settings/Shell'
import { IMPORT_SOURCE_NAMES, type ImportPerson } from '../../../../data/import-api'
import { useImportPeople, useMapImportPerson } from '../../../../hooks/imports'
import { useOrbit } from '../../../../orbit-context'
import { useMembers } from '../../../../queries'
import { errorMessage } from '../../../../session-context'
import { useTheme } from '../../../../theme'
import { Button, Icon, Spinner, LabelTip } from '../../../../ui'

/** `key` names the description (`settings:import.sources.*`). */
const SOURCES: readonly { key: 'notion' | 'obsidian' | 'asana' | 'linear' | 'trello' | 'orbit'; name: string; href: Href }[] = [
  { key: 'notion', name: 'Notion', href: '/settings/import/notion' },
  { key: 'obsidian', name: 'Obsidian', href: '/settings/import/obsidian' },
  { key: 'asana', name: 'Asana', href: '/settings/import/asana' },
  { key: 'linear', name: 'Linear', href: '/settings/import/linear' },
  { key: 'trello', name: 'Trello', href: '/settings/import/trello' },
  { key: 'orbit', name: 'Orbit', href: '/settings/import/orbit' },
]

/** The Select value of "Not assigned". */
const UNMAPPED = 'none'

/** The web's Settings → Import: where to bring data into the workspace from other tools. */
export default function ImportScreen() {
  const { t } = useTranslation('settings')
  const { colors } = useTheme()
  const { workspace } = useOrbit()
  const canManage = workspace.permissions.includes('members.manage')
  return (
    <SettingsShell title={t('nav.areas.settings')} nav={WORKSPACE_NAV}>
      <SettingsCard title={t('import.title')} flush>
        {SOURCES.map((source) => (
          // the web's `SettingsRow` here has no hairline between the sources
          <View key={source.name} className="flex-row items-center gap-3 px-4 py-3">
            <View className="size-9 items-center justify-center rounded-lg bg-muted">
              <Icon name="import" size={18} color={colors.mutedForeground} />
            </View>
            <View className="min-w-0 flex-1">
              <LabelTip label={source.name} text={t(`import.sources.${source.key}`)} className="font-noto-medium text-[13px]" />
            </View>
            <Button label={t('import.from', { name: source.name })} variant="outline" size="sm" onPress={() => router.push(source.href)} />
          </View>
        ))}
      </SettingsCard>
      {canManage ? <ImportPeople /> : null}
    </SettingsShell>
  )
}

/** The web's "People from imports": assignees no member had the email of, each given to a member the admin picks. */
function ImportPeople() {
  const { t } = useTranslation('settings')
  const people = useImportPeople(true)
  const members = useMembers()
  const mapPerson = useMapImportPerson()
  const [note, setNote] = useState<{ text: string; error: boolean } | null>(null)
  const items = people.data ?? []
  if (items.length === 0) return null
  const active = (members.data ?? []).filter((member) => !member.suspended_at).sort((a, b) => a.display_name.localeCompare(b.display_name))

  const change = (person: ImportPerson, value: string) => {
    const userId = value === UNMAPPED ? null : value
    if (userId === (person.user_id ?? null)) return
    setNote(null)
    mapPerson.mutate(
      { personId: person.id, userId },
      {
        onError: (error) => setNote({ text: errorMessage(error), error: true }),
      },
    )
  }

  return (
    <SettingsCard
      title={t('import.people.title')}
      description={t('import.people.description')}
      flush
    >
      {items.map((person, index) => {
        const options = [
          { value: UNMAPPED, label: t('import.people.notAssigned') },
          ...active.map((member) => ({ value: member.user_id, label: member.display_name })),
          ...(person.user_id && !active.some((member) => member.user_id === person.user_id) ? [{ value: person.user_id, label: t('import.people.formerMember') }] : []),
        ]
        const sending = mapPerson.isPending && mapPerson.variables?.personId === person.id
        const saving = sending || person.assigning
        const toMember = sending ? Boolean(mapPerson.variables?.userId) : Boolean(person.user_id)
        const subtitle = saving
          ? toMember
            ? t('import.people.assigning', { count: person.task_count })
            : t('import.people.unassigning', { count: person.task_count })
          : [IMPORT_SOURCE_NAMES[person.source], person.email, t('import.people.tasks', { count: person.task_count })].filter(Boolean).join(' · ')
        return (
          <SettingsRow key={person.id} first={index === 0}>
            <RowIcon icon="people" />
            <RowText title={person.name} subtitle={subtitle} />
            {saving ? <Spinner /> : null}
            <View className="w-40" pointerEvents={mapPerson.isPending || saving ? 'none' : 'auto'} style={{ opacity: saving ? 0.5 : 1 }}>
              <Select
                label={t('import.people.memberFor', { name: person.name })}
                size="sm"
                value={sending ? (mapPerson.variables?.userId ?? UNMAPPED) : (person.user_id ?? UNMAPPED)}
                options={options}
                onChange={(value) => change(person, value)}
              />
            </View>
          </SettingsRow>
        )
      })}
      {note ? (
        <View className="border-t border-border p-4">
          <Note error={note.error}>{note.text}</Note>
        </View>
      ) : null}
    </SettingsCard>
  )
}

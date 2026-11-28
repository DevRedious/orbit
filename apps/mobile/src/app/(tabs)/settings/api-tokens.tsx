import type { ApiTokenRecord, ApiTokenScope } from '@orbit/api/generated/types.gen'
import * as Clipboard from 'expo-clipboard'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'

import { ConfirmDialog, type ConfirmRequest } from '../../../components/settings/Dialog'
import { Checkbox, CheckRow, ProjectPicker } from '../../../components/settings/ProjectPicker'
import { Badge, FieldLabel, RowIcon, Select, SettingsCard, SettingsRow, SettingsShell, WORKSPACE_NAV } from '../../../components/settings/Shell'
import { Toggles } from '../../../components/settings/Toggles'
import { relativeTime, shortDate } from '../../../data/format'
import { type AccessLevel, accessLevel, EXPIRATION_OPTIONS, type ExpirationValue, isExpired, levelEnabled, type ScopeResource, TOKEN_KINDS, type TokenKind, tokenResources, tokenSummary, withAccessLevel } from '../../../data/workspace-settings-api'
import { useApiTokens, useApiTokenWrites } from '../../../hooks/workspace-settings'
import { useOrbit } from '../../../orbit-context'
import { useProjects } from '../../../queries'
import { Button, Input, LabelTip, Text } from '../../../ui'

/** Their labels: `shell:scopeAccess.<level>`. */
const LEVELS: readonly AccessLevel[] = ['none', 'read', 'write']

/** Personal and service account tokens for integrations: create one (its secret shows once), list and revoke them. */
export default function ApiTokensScreen() {
  const { t } = useTranslation('settings')
  const { workspace } = useOrbit()
  const canManage = workspace.permissions.includes('api_tokens.manage')
  const canCreate = canManage || workspace.permissions.includes('workspace.export_personal')
  const tokens = useApiTokens(canCreate)
  return (
    <SettingsShell title="Settings" nav={WORKSPACE_NAV} onRefresh={canCreate ? () => tokens.refetch() : undefined}>
      {canCreate ? (
        <>
          <CreateToken canManage={canManage} />
          <ActiveTokens />
        </>
      ) : (
        <SettingsCard title={t('apiTokens.title')}>
          <Text className="text-[14px] leading-[20px] text-muted-foreground">{t('apiTokens.managersOnly')}</Text>
        </SettingsCard>
      )}
    </SettingsShell>
  )
}

function CreateToken({ canManage }: { canManage: boolean }) {
  const { t } = useTranslation('settings')
  const { create } = useApiTokenWrites()
  const projectsQuery = useProjects()
  const projects = projectsQuery.data ?? []
  const [name, setName] = useState('')
  const [projectIds, setProjectIds] = useState<string[]>([])
  const [allProjects, setAllProjects] = useState(false)
  const [scopes, setScopes] = useState<ApiTokenScope[]>(['tasks:read'])
  const [chosenKind, setKind] = useState<TokenKind>('access')
  // members may create only a personal export token
  const kind: TokenKind = canManage ? chosenKind : 'workspace:export:personal'
  const access = kind === 'access'
  const kindDescription = TOKEN_KINDS.find((option) => option.value === kind)?.description
  const [serviceAccount, setServiceAccount] = useState(false)
  const [expiration, setExpiration] = useState<ExpirationValue>('never')
  const [issuedToken, setIssuedToken] = useState<string>()
  const [copied, setCopied] = useState(false)

  // projects only limit task access, so a token without a task scope needs none
  const taskScope = access && scopes.some((scope) => scope.startsWith('tasks:'))
  const ready = name.trim() !== '' && (!access || (scopes.length > 0 && (!taskScope || allProjects || projectIds.length > 0)))

  // a service account has task access only, so selecting it drops the docs, chat and mail scopes
  const selectServiceAccount = (checked: boolean) => {
    setServiceAccount(checked)
    if (!checked) return
    const taskScopes = scopes.filter((scope) => scope.startsWith('tasks:'))
    setScopes(taskScopes.length ? taskScopes : ['tasks:read'])
  }

  const submit = () => {
    if (!ready || create.isPending) return
    create.mutate(
      { name: name.trim(), projectIds: taskScope && !allProjects ? projectIds : [], allProjects: taskScope && allProjects, scopes: access ? scopes : [kind], serviceAccount: access && serviceAccount, expiresInDays: expiration === 'never' ? null : Number(expiration) },
      {
        onSuccess: (issued) => {
          setIssuedToken(issued.token)
          setName('')
          setCopied(false)
        },
      },
    )
  }

  const projectPicker = taskScope ? (
    <ProjectPicker
      projects={projects}
      selected={projectIds}
      onChange={setProjectIds}
      all={allProjects}
      onAllChange={setAllProjects}
      empty={projectsQuery.isPending ? t('apiTokens.create.loadingProjects') : projects.length ? undefined : t('apiTokens.create.noProjects')}
    />
  ) : null

  const importMode = scopes.includes('tasks:write') ? (
    <CheckRow
      label={t('apiTokens.create.importMode')}
      hint={t('apiTokens.create.importModeHint')}
      checked={scopes.includes('tasks:import')}
      onPress={() => setScopes(scopes.includes('tasks:import') ? scopes.filter((scope) => scope !== 'tasks:import') : [...scopes, 'tasks:import'])}
    />
  ) : null

  return (
    <SettingsCard title={t('apiTokens.create.title')} description={canManage ? t('apiTokens.create.description') : t('apiTokens.create.exportDescription', { kind: kindDescription ?? '' })}>
      <View className="gap-4">
        <Input label={t('apiTokens.create.name')} required value={name} maxLength={100} onChangeText={setName} placeholder={access ? t('apiTokens.create.namePlaceholder') : t('apiTokens.create.exportNamePlaceholder')} autoCorrect={false} returnKeyType="done" onSubmitEditing={submit} />
        <View className="gap-2">
          <FieldLabel>{t('apiTokens.create.expiration')}</FieldLabel>
          <Select label={t('apiTokens.create.expiration')} value={expiration} options={EXPIRATION_OPTIONS} onChange={setExpiration} />
        </View>
        {canManage ? (
          <View className="gap-2">
            {kindDescription ? <LabelTip label={t('apiTokens.create.kind')} text={kindDescription} /> : <FieldLabel>{t('apiTokens.create.kind')}</FieldLabel>}
            <Select label={t('apiTokens.create.kind')} value={kind} options={TOKEN_KINDS} onChange={setKind} />
          </View>
        ) : null}
        {access ? (
          <>
            {/* a choice card: the whole card toggles the checkbox and tints while checked */}
            <Pressable
              accessibilityRole="checkbox"
              accessibilityLabel={t('apiTokens.create.serviceAccount')}
              accessibilityState={{ checked: serviceAccount }}
              onPress={() => selectServiceAccount(!serviceAccount)}
              className={`flex-row gap-2 rounded-lg border p-2.5 ${serviceAccount ? 'border-primary/20 bg-primary/10' : 'border-border active:bg-muted/50'}`}
            >
              <View className="pt-0.5">
                <Checkbox checked={serviceAccount} />
              </View>
              <View className="flex-1">
                <LabelTip label={t('apiTokens.create.serviceAccount')} text={t('apiTokens.create.serviceAccountHint')} />
              </View>
            </Pressable>
            <AccessPicker resources={tokenResources(serviceAccount)} scopes={scopes} onChange={(next) => setScopes(next.includes('tasks:write') ? next : next.filter((scope) => scope !== 'tasks:import'))} details={{ tasks: projectPicker || importMode ? <View className="gap-3">{projectPicker}{importMode}</View> : null }} />
          </>
        ) : null}
        <View className="items-start">
          <Button label={t('apiTokens.create.submit')} disabled={create.isPending || !ready} onPress={submit} />
        </View>
        {create.isError ? <Text className="text-[14px] leading-[20px] text-destructive">{t('apiTokens.create.failed')}</Text> : null}
      </View>
      {issuedToken ? (
        <View accessibilityLiveRegion="polite" className="mt-[18px] gap-2.5 rounded-lg border border-primary bg-primary/10 p-3">
          <Text className="font-noto-semibold text-[12px] leading-[16px]">{t('apiTokens.create.copyNow')}</Text>
          <View className="flex-row items-center gap-2">
            <Text selectable className="min-w-0 flex-1 font-mono text-[12px] leading-[16px]">
              {issuedToken}
            </Text>
            <Button
              label={copied ? t('copied') : t('copy')}
              icon="copy"
              variant="outline"
              onPress={() => void Clipboard.setStringAsync(issuedToken).then((done) => setCopied(done), () => setCopied(false))}
            />
          </View>
        </View>
      ) : null}
    </SettingsCard>
  )
}

function ActiveTokens() {
  const { t } = useTranslation('settings')
  const tokens = useApiTokens(true)
  const projects = useProjects().data ?? []
  const projectNames = new Map(projects.map((project) => [project.id, project.name]))
  const { revoke } = useApiTokenWrites()
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const status = tokens.isPending ? t('apiTokens.active.loading') : tokens.isError ? t('apiTokens.active.loadFailed') : tokens.data.length === 0 ? t('apiTokens.active.empty') : null
  return (
    <SettingsCard title={t('apiTokens.active.title')} flush>
      {status ? (
        <SettingsRow first>
          <Text className={`text-[14px] leading-[20px] ${tokens.isError ? 'text-destructive' : 'text-foreground'}`}>{status}</Text>
        </SettingsRow>
      ) : null}
      {tokens.data?.map((token, index) => (
        <TokenRow
          key={token.id}
          token={token}
          first={index === 0}
          projectNames={projectNames}
          disabled={revoke.isPending}
          onRevoke={() => setConfirm({ title: t('apiTokens.revokeConfirm.title', { name: token.name }), description: t('apiTokens.revokeConfirm.description'), confirmLabel: t('revoke'), danger: true, onConfirm: () => revoke.mutate(token.id) })}
        />
      ))}
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </SettingsCard>
  )
}

function TokenRow({ token, first, projectNames, disabled, onRevoke }: { token: ApiTokenRecord; first: boolean; projectNames: ReadonlyMap<string, string>; disabled: boolean; onRevoke: () => void }) {
  const { t } = useTranslation('settings')
  const expired = isExpired(token.expires_at)
  const expiry = token.expires_at ? t(expired ? 'apiTokens.active.expired' : 'apiTokens.active.expires', { date: shortDate(token.expires_at) }) : t('apiTokens.active.neverExpires')
  return (
    <SettingsRow first={first}>
      <RowIcon icon="key" />
      <View className="min-w-0 flex-1 gap-0.5">
        <View className="flex-row flex-wrap items-center gap-2">
          <Text className="font-noto-medium text-[13px] text-foreground">{token.name}</Text>
          {expired ? <Badge label={t('apiTokens.active.expiredBadge')} tone="destructive" /> : null}
        </View>
        <Text className="text-[12px] text-muted-foreground/70">{tokenSummary(token, projectNames, relativeTime(token.created_at), expiry)}</Text>
        {/* the web's scope badges sit beside the text; a phone row has no room, so they wrap under it */}
        <View className="mt-1 flex-row flex-wrap gap-1">
          {token.scopes.map((scope) => (
            <Badge key={scope} label={scope} tone="secondary" />
          ))}
        </View>
      </View>
      <Button label={t('revoke')} variant="ghost" disabled={disabled} onPress={onRevoke} />
    </SettingsRow>
  )
}

/** The web `AccessPicker`: one row per resource with No access / Read / Write; `details` shows under a row, such as the project list of Tasks. */
function AccessPicker({ resources, scopes, onChange, details }: { resources: ScopeResource[]; scopes: ApiTokenScope[]; onChange: (scopes: ApiTokenScope[]) => void; details: Partial<Record<ScopeResource['id'], ReactNode>> }) {
  const { t } = useTranslation('shell')
  return (
    <View accessibilityLabel={t('scopeAccess.access')} className="gap-3">
      {resources.map((resource) => (
        <View key={resource.id} className="gap-3">
          <View className="flex-row items-center justify-between gap-3">
            <View className="min-w-0 flex-1">
              <LabelTip label={resource.name} text={resource.hint} className="font-noto-medium text-[14px] leading-[20px]" />
            </View>
            <Toggles
              filled
              label={resource.name}
              value={accessLevel(resource, scopes)}
              options={LEVELS.map((level) => ({ value: level, label: t(`scopeAccess.${level}`), disabled: !levelEnabled(resource, level) }))}
              onChange={(level) => onChange(withAccessLevel(resource, scopes, level))}
            />
          </View>
          {details[resource.id] ? <View className="border-l border-border pl-4">{details[resource.id]}</View> : null}
        </View>
      ))}
    </View>
  )
}

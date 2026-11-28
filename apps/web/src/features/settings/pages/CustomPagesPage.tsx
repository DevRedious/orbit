import { toast } from 'sonner'
import { useState, type FormEvent } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Global } from 'reicon-react'
import { isSlug, slugOf } from '@orbit/api/customPages'
import type { CustomPage } from '@orbit/api/generated/types.gen'
import { confirmAction } from '@/components/common/confirmAction'
import { InfoTip } from '@/components/common/InfoTip'
import { SettingsCard } from '@/components/common/SettingsCard'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { LoadingText } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { useCan } from '@/features/workspaces/permissions'
import { useWorkspace } from '@/features/workspaces/workspaceContext'
import { RequiredMark, RowIcon, SettingsRow } from '@/features/settings/components/SettingsParts'
import { customPageError, useCustomPages, useDeleteCustomPage, useSaveCustomPage } from '@/features/pages/api'

export function CustomPagesPage() {
  const { t } = useTranslation('settings')
  const { workspace } = useWorkspace()
  const canManage = useCan('workspace.update')
  const pages = useCustomPages(workspace.id, canManage)
  const deletePage = useDeleteCustomPage(workspace.id)
  const [editing, setEditing] = useState<CustomPage | 'new'>()
  const policy = pages.data?.policy

  if (!canManage) return <SettingsCard title={t('customPages.title')}><p className="m-0 text-muted-foreground">{t('customPages.managersOnly')}</p></SettingsCard>

  return <>
    <SettingsCard
      title={t('customPages.title')}
      description={t('customPages.description')}
      actions={<Button type="button" disabled={!policy || policy.mode === 'off' || (policy.mode === 'listed' && policy.origins.length === 0)} onClick={() => setEditing('new')}>{t('customPages.add')}</Button>}
    >
      {pages.isPending ? <LoadingText>{t('loading')}</LoadingText> : policy?.mode === 'off' ? (
        <p className="m-0 text-muted-foreground">{t('customPages.off')}</p>
      ) : policy?.mode === 'listed' && policy.origins.length === 0 ? (
        <p className="m-0 text-muted-foreground"><Trans t={t} i18nKey="customPages.noneAllowed" components={{ code: <code /> }} /></p>
      ) : policy?.mode === 'listed' ? (
        <p className="m-0 text-muted-foreground">{t('customPages.allowedOrigins')} {policy.origins.map((origin, index) => <span key={origin}>{index ? ', ' : null}<code>{origin}</code></span>)}</p>
      ) : (
        <p className="m-0 text-muted-foreground">{t('customPages.anySite')}</p>
      )}
    </SettingsCard>
    <SettingsCard title={t('customPages.pages')} flush>
      <div className="flex flex-col divide-y">
        {pages.isError ? <SettingsRow role="alert">{t('customPages.loadFailed')}</SettingsRow> : null}
        {pages.data?.items.length === 0 ? <SettingsRow>{t('customPages.empty')}</SettingsRow> : null}
        {pages.data?.items.map((page) => <SettingsRow key={page.id} className="flex-nowrap">
          <RowIcon>{page.icon ? <span aria-hidden="true" className="text-base">{page.icon}</span> : <Global />}</RowIcon>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="flex items-center gap-2 text-[13px] font-medium text-foreground">
              <Link to={`/pages/${page.slug}`} className="hover:underline">{page.name}</Link>
              {page.admins_only ? <Badge variant="secondary">{t('customPages.adminsOnly')}</Badge> : null}
              {pages.data?.blocked.includes(page.id) ? <Badge variant="destructive">{t('customPages.originNotAllowed')}</Badge> : null}
            </span>
            <span className="truncate text-xs text-muted-foreground/70">/pages/{page.slug} · {page.url}</span>
          </div>
          <span className="flex gap-1">
            <Button variant="ghost" type="button" onClick={() => setEditing(page)}>{t('customPages.edit')}</Button>
            <Button variant="ghost" type="button" disabled={deletePage.isPending} onClick={async () => {
              if (await confirmAction({ title: t('customPages.removeTitle', { name: page.name }), description: t('customPages.removeDescription'), confirmLabel: t('remove'), danger: true })) {
                deletePage.mutate(page, { onError: () => toast.error(t('customPages.removeFailed')) })
              }
            }}>{t('remove')}</Button>
          </span>
        </SettingsRow>)}
      </div>
    </SettingsCard>
    {editing ? <CustomPageDialog workspaceId={workspace.id} page={editing === 'new' ? undefined : editing} onClose={() => setEditing(undefined)} /> : null}
  </>
}

function CustomPageDialog({ workspaceId, page, onClose }: { workspaceId: string; page?: CustomPage; onClose: () => void }) {
  const { t } = useTranslation('settings')
  const save = useSaveCustomPage(workspaceId)
  const [name, setName] = useState(page?.name ?? '')
  const [icon, setIcon] = useState(page?.icon ?? '')
  const [url, setUrl] = useState(page?.url ?? '')
  // the address follows the name until someone edits it
  const [slug, setSlug] = useState(page?.slug)
  const [adminsOnly, setAdminsOnly] = useState(page?.admins_only ?? false)
  const [error, setError] = useState<string>()
  const address = slug ?? slugOf(name)
  const ready = name.trim() !== '' && url.trim() !== '' && isSlug(address)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!ready) return
    setError(undefined)
    try {
      await save.mutateAsync({ page, body: { name: name.trim(), slug: address, url: url.trim(), icon: icon.trim() || null, admins_only: adminsOnly } })
      onClose()
    } catch (caught) {
      setError(customPageError(caught))
    }
  }

  return <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
    <DialogContent className="sm:max-w-lg">
      <DialogHeader><DialogTitle>{page ? t('customPages.editTitle', { name: page.name }) : t('customPages.add')}</DialogTitle></DialogHeader>
      <form id="custom-page-form" className="grid gap-4" onSubmit={(event) => void submit(event)}>
        <div className="grid grid-cols-[1fr_5rem] gap-3">
          <Field><FieldLabel htmlFor="custom-page-name">{t('customPages.name')} <RequiredMark /></FieldLabel><Input id="custom-page-name" value={name} maxLength={60} onChange={(event) => setName(event.target.value)} placeholder={t('customPages.namePlaceholder')} /></Field>
          <Field><FieldLabel htmlFor="custom-page-icon">{t('customPages.icon')}</FieldLabel><Input id="custom-page-icon" value={icon} maxLength={8} onChange={(event) => setIcon(event.target.value)} placeholder="🚀" /></Field>
        </div>
        <Field>
          <FieldLabel htmlFor="custom-page-url">{t('customPages.url')} <RequiredMark /> <InfoTip text={t('customPages.urlHint')} /></FieldLabel>
          <Input id="custom-page-url" type="url" value={url} maxLength={2048} onChange={(event) => setUrl(event.target.value)} placeholder="https://grafana.example.com/d/deploys" />
        </Field>
        <Field>
          <FieldLabel htmlFor="custom-page-slug">{t('customPages.address')} <RequiredMark /> <InfoTip text={t('customPages.addressHint')} /></FieldLabel>
          <Input id="custom-page-slug" value={address} maxLength={48} aria-invalid={address !== '' && !isSlug(address)} onChange={(event) => setSlug(event.target.value.toLowerCase())} placeholder={t('customPages.addressPlaceholder')} />
        </Field>
        <Label className="flex items-center gap-2"><Switch checked={adminsOnly} onCheckedChange={setAdminsOnly} /> {t('customPages.adminsOnlyToggle')}</Label>
        {error ? <p className="m-0 text-destructive" role="alert">{error}</p> : null}
      </form>
      <DialogFooter>
        <Button variant="outline" type="button" onClick={onClose}>{t('cancel')}</Button>
        <Button type="submit" form="custom-page-form" disabled={save.isPending || !ready}>{page ? t('customPages.save') : t('customPages.add')}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
}

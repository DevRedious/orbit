import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { useTranslation } from 'react-i18next'
import { ShieldCross } from 'reicon-react'
import type { MailSuppression } from '@orbit/api/generated/types.gen'
import { confirmAction } from '@/components/common/confirmAction'
import { EmptyState } from '@/components/common/EmptyState'
import { SettingsCard } from '@/components/common/SettingsCard'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAddSuppression, useDeleteSuppression } from '@/features/mail/api/mutations'
import { useSuppressions } from '@/features/mail/api/queries'
import { SettingsRow } from '@/features/settings/components/SettingsParts'
import { useCan } from '@/features/workspaces/permissions'
import { useDebouncedValue } from '@/lib/useDebouncedValue'
import { MailManagersOnly } from './MailDomainsPage'
import { mailProblem, since } from './mailSettingsLib'

const REASONS = ['hard_bounce', 'complaint', 'manual'] as const
const isKnownReason = (reason: string): reason is (typeof REASONS)[number] => (REASONS as readonly string[]).includes(reason)

/** Settings → Mail → Suppressions: addresses Orbit no longer sends to, with search, **Add** and **Remove**. */
export function MailSuppressionsPage() {
  const { t } = useTranslation('settings')
  if (!useCan('mail.manage')) return <MailManagersOnly title={t('mail.suppressions.title')} />
  return <Suppressions />
}

function Suppressions() {
  const { t } = useTranslation('settings')
  const [query, setQuery] = useState('')
  const search = useDebouncedValue(query, 250)
  const list = useSuppressions(search)
  const rows = list.data ?? []

  return (
    <SettingsCard
      title={t('mail.suppressions.title')}
      description={t('mail.suppressions.description')}
      actions={
        <Input
          type="search"
          aria-label={t('mail.suppressions.searchAria')}
          className="w-64 max-w-[50vw]"
          placeholder={t('mail.suppressions.search')}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      }
      flush
    >
      <AddSuppressionForm />
      {list.isPending ? <p role="status" className="m-0 p-4 text-sm text-muted-foreground">{t('mail.suppressions.loading')}</p> : null}
      {list.isError ? (
        <p role="alert" className="m-0 p-4 text-sm text-destructive">
          {mailProblem(list.error, t('mail.suppressions.loadFailed'))}{' '}
          <Button variant="ghost" onClick={() => void list.refetch()}>{t('retry')}</Button>
        </p>
      ) : null}
      {list.isSuccess && rows.length === 0 ? (
        <EmptyState
          icon={ShieldCross}
          title={search.trim() ? t('mail.suppressions.noMatch') : t('mail.suppressions.emptyTitle')}
          description={search.trim() ? undefined : t('mail.suppressions.emptyDescription')}
        />
      ) : null}
      <ul className="m-0 flex list-none flex-col divide-y p-0">
        {rows.map((row) => <SuppressionRow key={row.address} row={row} />)}
      </ul>
      {list.hasNextPage ? (
        <div className="border-t p-2 text-center">
          <Button type="button" variant="ghost" disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>
            {list.isFetchingNextPage ? t('loading') : t('mail.suppressions.showMore')}
          </Button>
        </div>
      ) : null}
    </SettingsCard>
  )
}

function AddSuppressionForm() {
  const { t } = useTranslation('settings')
  const add = useAddSuppression()
  const [address, setAddress] = useState('')
  const [note, setNote] = useState('')

  function submit(event: FormEvent) {
    event.preventDefault()
    const trimmed = address.trim()
    if (!trimmed || add.isPending) return
    add.mutate({ address: trimmed, detail: note.trim() || undefined }, {
      onSuccess: (entry) => {
        setAddress('')
        setNote('')
        toast(t('mail.suppressions.added', { address: entry.address }))
      },
    })
  }

  return (
    <div className="border-b">
      <SettingsRow>
        <form className="flex w-full flex-wrap items-center gap-2" onSubmit={submit}>
          <Input
            type="email"
            aria-label={t('mail.suppressions.addressAria')}
            className="w-64 max-w-full"
            placeholder="name@example.com"
            value={address}
            onChange={(event) => setAddress(event.target.value)}
          />
          <Input
            aria-label={t('mail.suppressions.note')}
            className="min-w-40 flex-1"
            placeholder={t('mail.suppressions.notePlaceholder')}
            maxLength={500}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
          <Button type="submit" disabled={!address.trim() || add.isPending}>{t('mail.suppressions.add')}</Button>
        </form>
      </SettingsRow>
      {add.isError ? (
        <p role="alert" className="m-0 px-4 pb-3 text-xs text-destructive">{mailProblem(add.error, t('mail.suppressions.addFailed'))}</p>
      ) : null}
    </div>
  )
}

function SuppressionRow({ row }: { row: MailSuppression }) {
  const { t } = useTranslation('settings')
  const remove = useDeleteSuppression()

  async function removeRow() {
    const confirmed = await confirmAction({
      title: t('mail.suppressions.removeTitle', { address: row.address }),
      description: t('mail.suppressions.removeDescription'),
      confirmLabel: t('remove'),
    })
    if (!confirmed) return
    remove.mutate(row.address, {
      onSuccess: () => toast(t('mail.suppressions.removed', { address: row.address })),
      onError: (error) => toast.error(mailProblem(error, t('mail.suppressions.removeFailed'))),
    })
  }

  return (
    <li className="flex flex-wrap items-start gap-3 px-4 py-3">
      <div className="flex min-w-0 flex-[1_1_16rem] flex-col gap-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="min-w-0 font-mono text-xs break-all">{row.address}</span>
          <Badge variant={row.reason === 'complaint' ? 'destructive' : 'outline'}>{isKnownReason(row.reason) ? t(`mail.suppressions.reasons.${row.reason}`) : row.reason}</Badge>
        </div>
        <span className="text-xs text-muted-foreground">{t('mail.suppressions.addedSince', { since: since(row.created_at) })}</span>
        {row.detail ? <span className="text-xs break-words text-muted-foreground">{row.detail}</span> : null}
      </div>
      <Button type="button" variant="ghost" size="sm" disabled={remove.isPending} onClick={() => void removeRow()}>{t('remove')}</Button>
    </li>
  )
}

import { useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Pressable, ScrollView, View } from 'react-native'
import { showsTaskProperty } from '@orbit/api/taskProperties'

import { ActionSheet, ConfirmDialog, type ConfirmRequest, Dialog, type SheetAction } from '../../../../components/settings/Dialog'
import { Badge, Note, RowText, SettingsCard, SettingsRow, SmallOutlineButton } from '../../../../components/settings/Shell'
import { DayPicker } from '../../../../components/tasks/DayPicker'
import { ProjectDocsCard } from '../../../../components/tasks/ProjectDocsCard'
import { ProjectFieldsCard } from '../../../../components/tasks/ProjectFieldsCard'
import type { TaskCycle, TaskMilestone } from '../../../../data/task-api'
import { i18n } from '../../../../i18n'
import {
  cycleDates,
  cycleErrorMessage,
  cycleLabel,
  cycleLastDay,
  changedCycleSpan,
  cycleTiming,
  isMilestoneLate,
  isNoNextCycle,
  milestoneErrorMessage,
  nextCycleSpan,
  progressLabel,
  sortCycles,
  sortMilestones,
  targetDay,
  targetValue,
} from '../../../../data/tasks'
import { pickImage } from '../../../../hooks/account'
import { fieldKeys } from '../../../../hooks/task-fields'
import { useCycleWrites, useMilestoneWrites, useSetProjectIcon } from '../../../../hooks/tasks'
import { useOrbit } from '../../../../orbit-context'
import type { ProjectRecord } from '../../../../data/orbit'
import { errorMessage } from '../../../../session-context'
import { useCycles, useMilestones, useProjects } from '../../../../queries'
import { alpha, useTheme } from '../../../../theme'
import { Button, Icon, IconButton, Input, KeyboardSpace, PaneHeader, PullRefresh, SafeAreaView, Text } from '../../../../ui'
import { ProjectMark } from '../../../../ui/ProjectMark'

const longDate = (date: Date) => date.toLocaleDateString(i18n.language, { year: 'numeric', month: 'short', day: 'numeric' })

type Menu = { kind: 'milestone'; milestone: TaskMilestone } | { kind: 'cycle'; cycle: TaskCycle }
/** The open form: `item` null for a new one. */
type Form = { kind: 'milestone'; milestone: TaskMilestone | null } | { kind: 'cycle'; cycle: TaskCycle | null }

/**
 * A project's settings on the phone: its milestones (progress, target date, order) and its cycles (dates, the current
 * one, moving unfinished tasks on), its custom fields and its docs teamspace. Opened from the project's task list.
 * Statuses and labels stay on the web. Milestones and cycles go when the workspace hides them (Settings, Task fields).
 */
export default function ProjectSettingsScreen() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>()
  const { colors } = useTheme()
  const { t } = useTranslation('tasks')
  const { workspace, workspaceId } = useOrbit()
  const queryClient = useQueryClient()
  const projects = useProjects()
  const milestones = useMilestones(projectId)
  const cycles = useCycles(projectId)
  const milestoneWrites = useMilestoneWrites(projectId)
  const cycleWrites = useCycleWrites(projectId)
  const [menu, setMenu] = useState<Menu | null>(null)
  const [form, setForm] = useState<Form | null>(null)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const project = projects.data?.find((item) => item.id === projectId)
  const orderedMilestones = sortMilestones(milestones.data ?? [])
  const orderedCycles = sortCycles(cycles.data ?? [])
  const now = new Date()

  const back = () => (router.canGoBack() ? router.back() : router.navigate({ pathname: '/tasks', params: { project: projectId } }))

  const move = (milestone: TaskMilestone, step: -1 | 1) => {
    const list = [...orderedMilestones]
    const from = list.findIndex((item) => item.id === milestone.id)
    const to = from + step
    if (from < 0 || to < 0 || to >= list.length) return
    ;[list[from], list[to]] = [list[to]!, list[from]!]
    milestoneWrites.reorder.mutate(list, { onError: (error) => Alert.alert(t('milestones.reorderFailedTitle'), milestoneErrorMessage(error, t('tryAgain'))) })
  }

  const moveUnfinished = (cycle: TaskCycle) =>
    cycleWrites.moveUnfinished.mutate(cycle, {
      onSuccess: ({ moved, to_cycle }) =>
        Alert.alert(
          t('cycles.movedTitle'),
          moved === 0 ? t('cycles.nothingUnfinished', { name: cycleLabel(cycle) }) : t('cycles.movedUnfinished', { count: moved, cycle: cycleLabel(to_cycle) }),
        ),
      onError: (error) =>
        isNoNextCycle(error)
          ? Alert.alert(t('cycles.noNextTitle'), t('cycles.lastCycle', { name: cycleLabel(cycle) }), [
              { text: t('cancel'), style: 'cancel' },
              { text: t('cycles.create'), onPress: () => setForm({ kind: 'cycle', cycle: null }) },
            ])
          : Alert.alert(t('cycles.moveFailedTitle'), cycleErrorMessage(error, t('tryAgain'))),
    })

  const menuActions = (): SheetAction[] => {
    if (!menu) return []
    if (menu.kind === 'milestone') {
      const { milestone } = menu
      const index = orderedMilestones.findIndex((item) => item.id === milestone.id)
      return [
        { label: t('edit'), icon: 'edit', onPress: () => setForm({ kind: 'milestone', milestone }) },
        { label: t('milestones.moveUp'), icon: 'arrowUp', disabled: index <= 0, onPress: () => move(milestone, -1) },
        { label: t('milestones.moveDown'), icon: 'arrowDown', disabled: index < 0 || index >= orderedMilestones.length - 1, onPress: () => move(milestone, 1) },
        {
          label: t('delete'),
          icon: 'trash',
          destructive: true,
          onPress: () =>
            setConfirm({
              title: t('milestones.deleteQuoted', { name: milestone.name }),
              description: milestone.task_count > 0 ? t('milestones.deleteKeepsTasks', { count: milestone.task_count }) : t('milestones.deleteNoTasks'),
              confirmLabel: t('delete'),
              danger: true,
              onConfirm: () => milestoneWrites.remove.mutate(milestone, { onError: (error) => Alert.alert(t('milestones.deleteFailedTitle'), milestoneErrorMessage(error, t('tryAgain'))) }),
            }),
        },
      ]
    }
    const { cycle } = menu
    const unfinished = cycle.task_count - cycle.completed_count
    return [
      { label: t('edit'), icon: 'edit', onPress: () => setForm({ kind: 'cycle', cycle }) },
      {
        label: t('cycles.moveUnfinished'),
        icon: 'forward',
        disabled: unfinished === 0 || cycleWrites.moveUnfinished.isPending,
        detail: unfinished === 0 ? t('cycles.allDone') : t('cycles.notDone', { count: unfinished }),
        onPress: () => moveUnfinished(cycle),
      },
      {
        label: t('delete'),
        icon: 'trash',
        destructive: true,
        onPress: () =>
          setConfirm({
            title: t('cycles.deleteTitle', { name: cycleLabel(cycle) }),
            description: cycle.task_count > 0 ? t('cycles.deleteKeepsTasks', { count: cycle.task_count }) : t('cycles.deleteNoTasks'),
            confirmLabel: t('delete'),
            danger: true,
            onConfirm: () => cycleWrites.remove.mutate(cycle, { onError: (error) => Alert.alert(t('cycles.deleteFailedTitle'), cycleErrorMessage(error, t('tryAgain'))) }),
          }),
      },
    ]
  }

  return (
    <SafeAreaView edges={['left', 'right']} className="flex-1 bg-background">
      <PaneHeader className="min-h-12 px-3">
        <IconButton icon="back" label={t('backToTasks')} color={alpha(colors.mutedForeground, 0.7)} onPress={back} />
        <View className="flex-1 flex-row items-center gap-1.5 min-w-0">
          {project ? <ProjectMark project={project} className="size-1.5 rounded-full" iconSize={14} /> : null}
          <Text numberOfLines={1} className="font-noto-medium text-[13px] shrink text-muted-foreground">
            {project?.name ?? t('detail.project')}
          </Text>
          <Text className="text-[13px] text-muted-foreground">/</Text>
          <Text accessibilityRole="header" className="font-noto-semibold text-[13px]">
            {t('projectSettings.settings')}
          </Text>
        </View>
      </PaneHeader>
      <KeyboardSpace className="flex-1">
        <ScrollView
          contentContainerClassName="px-5 pt-5 pb-8 gap-6"
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <PullRefresh
              onRefresh={() =>
                Promise.all([
                  milestones.refetch(),
                  cycles.refetch(),
                  queryClient.refetchQueries({ queryKey: fieldKeys.project(workspaceId, projectId) }),
                  queryClient.refetchQueries({ queryKey: fieldKeys.gallery(workspaceId) }),
                ])
              }
            />
          }
        >
          {project ? <ProjectIconCard project={project} /> : null}
          {showsTaskProperty(workspace, 'milestone') ? (
            <SettingsCard
              title={t('milestones.title')}
              description={t('milestones.descriptionMobile')}
              flush={orderedMilestones.length > 0}
              actions={<SmallOutlineButton label={t('milestones.new')} icon="plus" onPress={() => setForm({ kind: 'milestone', milestone: null })} />}
            >
              {milestones.isPending ? <Note loading>{t('milestones.loading')}</Note> : null}
              {milestones.isError ? <Note error>{t('milestones.loadFailedPull')}</Note> : null}
              {milestones.isSuccess && orderedMilestones.length === 0 ? <Note>{t('milestones.empty')}</Note> : null}
              {orderedMilestones.map((milestone, index) => (
                <SettingsRow
                  key={milestone.id}
                  first={index === 0}
                  label={t(isMilestoneLate(milestone, now) ? 'milestones.rowAriaLate' : 'milestones.rowAria', { name: milestone.name, progress: progressLabel(milestone) })}
                  onPress={() => setMenu({ kind: 'milestone', milestone })}
                >
                  <Icon name="target" size={16} color={colors.mutedForeground} />
                  <RowText
                    title={milestone.name}
                    badges={isMilestoneLate(milestone, now) ? <Text className="text-[12px] text-destructive">{t('milestones.late')}</Text> : null}
                    subtitle={[milestone.target_at ? t('milestones.target', { date: longDate(targetDay(milestone.target_at)) }) : null, milestone.description].filter(Boolean).join(' · ') || undefined}
                  />
                  <Text className="font-noto-medium text-[12px] text-muted-foreground">{progressLabel(milestone)}</Text>
                </SettingsRow>
              ))}
            </SettingsCard>
          ) : null}

          {showsTaskProperty(workspace, 'cycle') ? (
            <SettingsCard
              title={t('cycles.title')}
              description={t('cycles.descriptionMobile')}
              flush={orderedCycles.length > 0}
              actions={<SmallOutlineButton label={t('cycles.new')} icon="plus" onPress={() => setForm({ kind: 'cycle', cycle: null })} />}
            >
              {cycles.isPending ? <Note loading>{t('cycles.loading')}</Note> : null}
              {cycles.isError ? <Note error>{t('cycles.loadFailedPull')}</Note> : null}
              {cycles.isSuccess && orderedCycles.length === 0 ? <Note>{t('cycles.empty')}</Note> : null}
              {orderedCycles.map((cycle, index) => {
                const timing = cycleTiming(cycle, now)
                return (
                  <SettingsRow
                    key={cycle.id}
                    first={index === 0}
                    label={t(timing === 'current' ? 'cycles.rowAriaCurrent' : 'cycles.rowAria', { name: cycleLabel(cycle), dates: cycleDates(cycle) })}
                    onPress={() => setMenu({ kind: 'cycle', cycle })}
                  >
                    <Icon name="refresh" size={16} color={timing === 'current' ? colors.primary : colors.mutedForeground} />
                    <RowText
                      title={cycleLabel(cycle)}
                      subtitle={cycleDates(cycle)}
                      badges={timing === 'current' ? <Badge label={t('cycle.currentTag')} /> : timing === 'past' ? <Badge label={t('cycle.ended')} tone="outline" /> : null}
                    />
                    <Text className="font-noto-medium text-[12px] text-muted-foreground">{progressLabel(cycle)}</Text>
                  </SettingsRow>
                )
              })}
            </SettingsCard>
          ) : null}

          <ProjectFieldsCard projectId={projectId} />

          {project ? <ProjectDocsCard project={project} /> : null}
        </ScrollView>
      </KeyboardSpace>

      <ActionSheet
        visible={menu !== null}
        title={menu ? (menu.kind === 'milestone' ? menu.milestone.name : cycleLabel(menu.cycle)) : undefined}
        actions={menuActions()}
        onClose={() => setMenu(null)}
      />
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
      {form?.kind === 'milestone' ? (
        <MilestoneForm
          milestone={form.milestone}
          onClose={() => setForm(null)}
          onSave={(values) =>
            form.milestone
              ? milestoneWrites.update.mutateAsync({ milestone: form.milestone, changes: values })
              : milestoneWrites.create.mutateAsync({ name: values.name, description: values.description, target_at: values.target_at })
          }
        />
      ) : null}
      {form?.kind === 'cycle' ? (
        <CycleForm
          cycle={form.cycle}
          others={(cycles.data ?? []).filter((item) => item.id !== form.cycle?.id)}
          nextNumber={Math.max(0, ...(cycles.data ?? []).map((item) => item.number)) + 1}
          onClose={() => setForm(null)}
          onSave={(values, span) => (form.cycle ? cycleWrites.update.mutateAsync({ cycle: form.cycle, changes: values }) : cycleWrites.create.mutateAsync({ ...span, ...values }))}
        />
      ) : null}
    </SafeAreaView>
  )
}

/** Shows a write's error under the form and keeps it open; closes it once the write is done. */
/** The web's project Icon field: shown in place of the colour, cropped to a square, saved at once (like the profile picture). */
function ProjectIconCard({ project }: { project: ProjectRecord }) {
  const { t } = useTranslation('tasks')
  const setIcon = useSetProjectIcon(project.id)
  const [pickError, setPickError] = useState<string | null>(null)
  const choose = () => {
    setPickError(null)
    setIcon.reset()
    pickImage({ square: true, maxBytes: 512 * 1024 }).then(
      (file) => file && setIcon.mutate(file),
      (error: unknown) => setPickError(errorMessage(error)),
    )
  }
  const error = pickError ?? (setIcon.isError ? errorMessage(setIcon.error) : null)
  return (
    <SettingsCard title={t('projectSettings.icon')} description={t('projectSettings.iconHint')}>
      <View className="flex-row flex-wrap items-center gap-3">
        <View className="size-9 items-center justify-center rounded-md border border-border">
          <ProjectMark project={project} className="size-3 rounded-[3px]" iconSize={34} />
        </View>
        <Button label={setIcon.isPending ? t('projectSettings.iconSaving') : project.icon_url ? t('projectSettings.changeIcon') : t('projectSettings.uploadIcon')} variant="outline" disabled={setIcon.isPending} onPress={choose} />
        {project.icon_url ? <Button label={t('projectSettings.removeIcon')} variant="ghost" disabled={setIcon.isPending} onPress={() => setIcon.mutate(null)} /> : null}
      </View>
      {error ? <Text className="mt-2 text-[12px] leading-[16px] text-destructive">{error}</Text> : null}
    </SettingsCard>
  )
}

function useSubmit(save: () => Promise<unknown>, onClose: () => void, message: (error: unknown) => string) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const submit = () => {
    if (busy) return
    setBusy(true)
    setError(null)
    save().then(onClose, (reason: unknown) => {
      setBusy(false)
      setError(message(reason))
    })
  }
  return { busy, error, submit }
}

/** New milestone or Edit milestone: name, description and an optional target date. */
function MilestoneForm({
  milestone,
  onSave,
  onClose,
}: {
  milestone: TaskMilestone | null
  onSave: (values: { name: string; description: string | null; target_at: string | null }) => Promise<unknown>
  onClose: () => void
}) {
  const { t } = useTranslation('tasks')
  const [name, setName] = useState(milestone?.name ?? '')
  const [description, setDescription] = useState(milestone?.description ?? '')
  const [target, setTarget] = useState<Date | null>(milestone?.target_at ? targetDay(milestone.target_at) : null)
  const { busy, error, submit } = useSubmit(
    () => onSave({ name: name.trim(), description: description.trim() || null, target_at: targetValue(target) }),
    onClose,
    (reason) => milestoneErrorMessage(reason, t('milestones.saveFailedRetry')),
  )
  return (
    <Dialog
      visible
      title={milestone ? t('milestones.editTitle') : t('milestones.new')}
      onClose={onClose}
      footer={
        <>
          <Button label={t('cancel')} variant="outline" onPress={onClose} />
          <Button label={milestone ? t('save') : t('milestones.create')} loading={busy} disabled={!name.trim()} onPress={submit} />
        </>
      }
    >
      <Input label={t('projectSettings.name')} value={name} onChangeText={setName} placeholder={t('milestones.namePlaceholder')} autoFocus={!milestone} returnKeyType="next" />
      <Input label={t('text.description')} value={description} onChangeText={setDescription} placeholder={t('milestones.descriptionPlaceholder')} multiline />
      <DateField label={t('milestones.targetDate')} value={target} onChange={setTarget} clearLabel={t('milestones.noTargetDate')} />
      {error ? <Text className="text-[13px] leading-[19px] text-destructive">{error}</Text> : null}
    </Dialog>
  )
}

/**
 * New cycle or Edit cycle: an optional name and its first and last day. A new cycle starts where the latest one ends
 * and lasts as long.
 */
function CycleForm({
  cycle,
  others,
  nextNumber,
  onSave,
  onClose,
}: {
  cycle: TaskCycle | null
  others: readonly TaskCycle[]
  nextNumber: number
  /** `values` has only the dates picked anew (a day left as shown keeps its stored instant); `span` is the one the form started from. */
  onSave: (values: { name: string | null; starts_at?: string; ends_at?: string }, span: Pick<TaskCycle, 'starts_at' | 'ends_at'>) => Promise<unknown>
  onClose: () => void
}) {
  const { t } = useTranslation('tasks')
  const [span] = useState(() => cycle ?? nextCycleSpan(others, new Date()))
  const [name, setName] = useState(cycle?.name ?? '')
  const [first, setFirst] = useState<Date>(() => new Date(span.starts_at))
  const [last, setLast] = useState<Date>(() => cycleLastDay(span))
  const backwards = last.getTime() < first.getTime()
  const { busy, error, submit } = useSubmit(
    () => onSave({ name: name.trim() || null, ...changedCycleSpan(span, first, last) }, span),
    onClose,
    (reason) => cycleErrorMessage(reason, t('cycles.saveFailedRetry')),
  )
  return (
    <Dialog
      visible
      title={cycle ? t('cycles.editTitle', { name: cycleLabel(cycle) }) : t('cycles.new')}
      onClose={onClose}
      footer={
        <>
          <Button label={t('cancel')} variant="outline" onPress={onClose} />
          <Button label={cycle ? t('save') : t('cycles.create')} loading={busy} disabled={backwards} onPress={submit} />
        </>
      }
    >
      <Input label={t('projectSettings.name')} value={name} onChangeText={setName} placeholder={t('cycles.numbered', { number: cycle?.number ?? nextNumber })} description={t('cycles.nameHint')} />
      <DateField label={t('cycles.firstDay')} value={first} onChange={(day) => day && setFirst(day)} />
      <DateField label={t('cycles.lastDay')} value={last} onChange={(day) => day && setLast(day)} />
      {backwards ? <Text className="text-[13px] leading-[19px] text-destructive">{t('cycles.lastBeforeFirst')}</Text> : null}
      {error ? <Text className="text-[13px] leading-[19px] text-destructive">{error}</Text> : null}
    </Dialog>
  )
}

/** A day under a label: tap for the system calendar; `clearLabel` adds a way back to no date. */
function DateField({ label, value, onChange, clearLabel }: { label: string; value: Date | null; onChange: (day: Date | null) => void; clearLabel?: string }) {
  const { colors } = useTheme()
  const { t } = useTranslation('tasks')
  const [picking, setPicking] = useState(false)
  // a picked day closes the calendar
  useEffect(() => setPicking(false), [value])
  return (
    <View className="gap-2">
      <Text className="font-noto-medium text-[14px] leading-[19.25px]">{label}</Text>
      <View className="flex-row items-center gap-2">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('fields.properties.current', { name: label, value: value ? longDate(value) : (clearLabel ?? t('noneLower')) })}
          onPress={() => setPicking((open) => !open)}
          className="h-8 flex-1 flex-row items-center gap-2 rounded-lg border border-input px-2.5 dark:bg-input/30 active:bg-input/50"
        >
          <Icon name="calendar" size={14} color={colors.mutedForeground} />
          <Text className={`text-[14px] ${value ? 'text-foreground' : 'text-muted-foreground'}`}>{value ? longDate(value) : clearLabel}</Text>
        </Pressable>
        {clearLabel && value ? <IconButton icon="close" label={t('clearNamed', { name: label.toLowerCase() })} color=
{colors.mutedForeground} onPress={() => onChange(null)} /> : null}
      </View>
      {picking ? <DayPicker value={value ?? new Date()} onPick={onChange} onCancel={() => setPicking(false)} /> : null}
    </View>
  )
}

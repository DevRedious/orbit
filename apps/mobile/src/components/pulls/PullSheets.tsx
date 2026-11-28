import type { GithubPullDetail, GithubReviewThread } from '@orbit/api/generated/types.gen'
import { type CommentTarget, draftKey, mergeDisabledReason, pickMergeMethod, type PullRef, replyDraftKey, squashDefaults, type MergeMethod } from '@orbit/api/github'
import { ApiProblem } from '@orbit/api/problem'
import { type ReactNode, useState } from 'react'
import en from '@orbit/i18n/locales/en/pulls/review'
import i18n from 'i18next'
import { useTranslation } from 'react-i18next'
import { Alert, Modal, Pressable, ScrollView, View } from 'react-native'

import { clearDraft, readDraft, writeDraft } from '../../data/pull-drafts'
import { githubMessage } from '../../data/pulls-api'
import { markdownToText } from '../../data/markdown'
import { relativeAgo } from '../../data/format'
import { useQueryClient } from '@tanstack/react-query'

import { pullKeys } from '../../data/pulls-api'
import { useAddComment, useDeleteComment, useDeleteBranch, useDiscardReview, useMerge, useReply, useResolveThread, useSubmitReview } from '../../hooks/pulls'
import { useOrbit } from '../../orbit-context'
import { useTheme } from '../../theme'
import { Button, IconButton, KeyboardSpace, PaneHeader, SafeAreaView, Text } from '../../ui'
import { TextInput } from '../../ui/scaled'
import { GithubAvatar } from './PullBits'

/** A page sheet with a title and a close button (the app's pattern, see `docs/Comments.tsx`). */
function PageSheet({ title, visible, onClose, children }: { title: string; visible: boolean; onClose: () => void; children: ReactNode }) {
  const { colors } = useTheme()
  const { t } = useTranslation('pulls')
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView edges={['top', 'bottom', 'left', 'right']} className="flex-1 bg-background">
        <PaneHeader className="border-b border-border">
          <Text numberOfLines={1} className="flex-1 pl-1 font-noto-medium text-[13.5px]">
            {title}
          </Text>
          <IconButton icon="close" label={t('close')} color={colors.mutedForeground} onPress={onClose} />
        </PaneHeader>
        <KeyboardSpace className="flex-1">{children}</KeyboardSpace>
      </SafeAreaView>
    </Modal>
  )
}

function Field({ label, value, onChangeText, minHeight = 96, autoFocus = false }: { label: string; value: string; onChangeText: (value: string) => void; minHeight?: number; autoFocus?: boolean }) {
  const { colors } = useTheme()
  return (
    <TextInput
      accessibilityLabel={label}
      placeholder={label}
      placeholderTextColor={colors.mutedForeground}
      value={value}
      onChangeText={onChangeText}
      autoFocus={autoFocus}
      multiline
      textAlignVertical="top"
      style={{ minHeight }}
      className="rounded-lg border border-input px-3 py-2 font-noto text-[15px] leading-[1.45] text-foreground"
    />
  )
}

/** A draft that stays (in memory) until it is posted or discarded. */
function useDraft(key: string): [string, (value: string) => void, () => void] {
  const [value, setValue] = useState(() => readDraft(key))
  return [
    value,
    (next) => {
      setValue(next)
      writeDraft(key, next)
    },
    () => {
      setValue('')
      clearDraft(key)
    },
  ]
}

/** "Comment on line 4" or "Comment on lines 2 to 4", in the UI language. */
const commentOn = (target: CommentTarget) =>
  target.start_line != null && target.start_line !== target.line ? i18n.t('pulls:diff.composer.commentOnLines', { start: target.start_line, end: target.line }) : i18n.t('pulls:diff.composer.commentOnLine', { line: target.line })

/** The web's comment box: Add to review (pending) or Comment now. */
export function CommentSheet({ pullRef, headSha, reviewing, target, onClose }: { pullRef: PullRef; headSha: string; reviewing: boolean; target: CommentTarget | null; onClose: () => void }) {
  const { workspaceId } = useOrbit()
  const { t } = useTranslation('pulls')
  return (
    <PageSheet title={target ? commentOn(target) : t('review.comment')} visible={target !== null} onClose={onClose}>
      {target ? <CommentForm key={draftKey(workspaceId, pullRef, target)} pullRef={pullRef} headSha={headSha} reviewing={reviewing} target={target} onDone={onClose} /> : null}
    </PageSheet>
  )
}

function CommentForm({ pullRef, headSha, reviewing, target, onDone }: { pullRef: PullRef; headSha: string; reviewing: boolean; target: CommentTarget; onDone: () => void }) {
  const { workspaceId } = useOrbit()
  const { t } = useTranslation('pulls')
  const [text, setText, clear] = useDraft(draftKey(workspaceId, pullRef, target))
  const add = useAddComment(pullRef)
  const post = (mode: 'pending' | 'single') =>
    add.mutate(
      { target, body: text, mode, headSha },
      {
        onSuccess: () => {
          clear()
          onDone()
        },
      },
    )
  return (
    <View className="gap-3 p-4">
      <Text className="text-[12px] text-muted-foreground">{target.path}</Text>
      <Field label={commentOn(target)} value={text} onChangeText={setText} autoFocus />
      {add.isError ? <Text className="text-[12px] text-destructive">{githubMessage(add.error, t('diff.composer.failed'))}</Text> : null}
      <View className="flex-row flex-wrap gap-2">
        <Button label={t('diff.composer.addToReview')} disabled={!text.trim()} loading={add.isPending} onPress={() => post('pending')} />
        {/* GitHub allows one pending review: while it is open, comments go into it */}
        {reviewing ? null : <Button label={t('diff.composer.commentNow')} variant="outline" disabled={!text.trim() || add.isPending} onPress={() => post('single')} />}
        {text ? (
          <Button
            label={t('discard')}
            variant="ghost"
            onPress={() => {
              clear()
              onDone()
            }}
          />
        ) : null}
      </View>
    </View>
  )
}

/** One thread: its comments, reply, resolve, and delete for own comments. */
export function ThreadSheet({ pullRef, thread, onClose }: { pullRef: PullRef; thread: GithubReviewThread | null; onClose: () => void }) {
  const { t } = useTranslation('pulls')
  return (
    <PageSheet title={thread ? thread.path.slice(thread.path.lastIndexOf('/') + 1) : t('mobile.thread')} visible={thread !== null} onClose={onClose}>
      {thread ? <ThreadBody key={thread.id} pullRef={pullRef} thread={thread} /> : null}
    </PageSheet>
  )
}

function ThreadBody({ pullRef, thread }: { pullRef: PullRef; thread: GithubReviewThread }) {
  const { workspaceId } = useOrbit()
  const { t } = useTranslation('pulls')
  const [text, setText, clear] = useDraft(replyDraftKey(workspaceId, pullRef, thread.id))
  const reply = useReply(pullRef)
  const resolve = useResolveThread(pullRef)
  const remove = useDeleteComment(pullRef)
  return (
    <>
      <ScrollView className="flex-1" contentContainerClassName="gap-3 p-4" keyboardShouldPersistTaps="handled">
        {thread.is_resolved ? <Text className="text-[12px] text-muted-foreground">{t('diff.thread.resolved')}</Text> : null}
        {thread.comments.map((comment) => (
          <View key={comment.id} className="gap-1 rounded-lg border border-border p-3">
            <View className="flex-row items-center gap-1.5">
              <GithubAvatar actor={comment.author} size={16} />
              <Text className="font-noto-medium text-[12px]">{comment.author.login}</Text>
              <Text className="text-[12px] text-muted-foreground">{relativeAgo(new Date(comment.created_at).toISOString())}</Text>
              {comment.pending ? <Text className="text-[11px] text-amber-700 dark:text-amber-400">{t('diff.thread.pending')}</Text> : null}
              <View className="flex-1" />
              {comment.can_edit ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('diff.thread.deleteComment')}
                  hitSlop={8}
                  onPress={() =>
                    Alert.alert(t('diff.thread.deleteTitle'), t('diff.thread.deleteDescription'), [
                      { text: t('cancel'), style: 'cancel' },
                      { text: t('delete'), style: 'destructive', onPress: () => remove.mutate(comment.id) },
                    ])
                  }
                >
                  <Text className="text-[12px] text-destructive">{t('delete')}</Text>
                </Pressable>
              ) : null}
            </View>
            <Text className="text-[14px] leading-[20px]">{markdownToText(comment.body)}</Text>
          </View>
        ))}
        {remove.isError || resolve.isError ? <Text className="text-[12px] text-destructive">{githubMessage(remove.error ?? resolve.error, t('diff.thread.editFailed'))}</Text> : null}
      </ScrollView>
      <View className="gap-2 border-t border-border p-3">
        {thread.can_reply ? <Field label={t('diff.thread.replyLabel')} value={text} onChangeText={setText} minHeight={56} /> : null}
        {reply.isError ? <Text className="text-[12px] text-destructive">{githubMessage(reply.error, t('diff.thread.replyFailed'))}</Text> : null}
        <View className="flex-row gap-2">
          {thread.can_reply ? <Button label={t('diff.thread.sendReply')} disabled={!text.trim()} loading={reply.isPending} onPress={() => reply.mutate({ threadId: thread.id, body: text }, { onSuccess: clear })} /> : null}
          <View className="flex-1" />
          {thread.can_resolve ? <Button label={thread.is_resolved ? t('diff.thread.unresolve') : t('diff.thread.resolve')} variant="outline" loading={resolve.isPending} onPress={() => resolve.mutate({ threadId: thread.id, resolved: !thread.is_resolved })} /> : null}
        </View>
      </View>
    </>
  )
}

type Event = 'COMMENT' | 'APPROVE' | 'REQUEST_CHANGES'

/** The web's Review panel: a summary, and one tap to comment, request changes or approve. The member's pending
 *  comments go with it. GitHub refuses an empty comment or change request; an approval may be empty. The author can
 *  only comment. */
export function ReviewSheet({ pullRef, pull, pending, visible, onClose }: { pullRef: PullRef; pull: GithubPullDetail; pending: number; visible: boolean; onClose: () => void }) {
  const { t } = useTranslation('pulls')
  const [body, setBody] = useState('')
  const [sending, setSending] = useState<Event | null>(null)
  const submit = useSubmitReview(pullRef)
  const discard = useDiscardReview(pullRef)
  const decide = pull.viewer.can_review && !pull.viewer.is_author
  const empty = !body.trim() && pending === 0
  const send = (event: Event) => {
    if ((event !== 'APPROVE' && empty) || submit.isPending) return
    setSending(event)
    submit.mutate(
      { event, body },
      {
        onSuccess: () => {
          setBody('')
          onClose()
        },
        onSettled: () => setSending(null),
      },
    )
  }
  return (
    <PageSheet title={t('review.button')} visible={visible} onClose={onClose}>
      <ScrollView contentContainerClassName="gap-3 p-4" keyboardShouldPersistTaps="handled">
        <Field label={decide ? t('review.summaryOptional') : t('review.summary')} value={body} onChangeText={setBody} autoFocus />
        {pending > 0 ? <Text className="text-[12px] text-muted-foreground">{t('review.pendingGo', { count: pending })}</Text> : null}
        {empty && !decide ? <Text className="text-[12px] text-muted-foreground">{t('review.writeFirst')}</Text> : null}
        {submit.isError ? <Text className="text-[12px] text-destructive">{githubMessage(submit.error, t('review.failed'))}</Text> : null}
        <View className="flex-row flex-wrap items-center justify-end gap-2">
          {pending > 0 ? (
            <Button
              label={t('discard')}
              variant="destructive"
              loading={discard.isPending}
              onPress={() =>
                Alert.alert(t('review.discardTitle'), t('review.discardDescription', { count: pending }), [
                  { text: t('cancel'), style: 'cancel' },
                  { text: t('discard'), style: 'destructive', onPress: () => discard.mutate(undefined, { onSuccess: onClose }) },
                ])
              }
            />
          ) : null}
          <View className="flex-1" />
          <Button label={t('review.comment')} variant="ghost" disabled={empty || submit.isPending} loading={sending === 'COMMENT'} onPress={() => send('COMMENT')} />
          {decide ? (
            <>
              <Button label={t('review.requestChanges')} variant="outline" disabled={empty || submit.isPending} loading={sending === 'REQUEST_CHANGES'} onPress={() => send('REQUEST_CHANGES')} />
              <Button label={t('review.approve')} disabled={submit.isPending} loading={sending === 'APPROVE'} onPress={() => send('APPROVE')} />
            </>
          ) : null}
        </View>
      </ScrollView>
    </PageSheet>
  )
}

type ReasonKey = keyof typeof en.merge.reasons

/** Why Merge is off, in the UI language: Orbit's and the server's known wordings are translated, any other shows as is
 *  (the web's `reasonText`). */
function reasonText(reason: string): string {
  const key = (Object.keys(en.merge.reasons) as ReasonKey[]).find((item) => en.merge.reasons[item] === reason)
  return key ? i18n.t(`pulls:review.merge.reasons.${key}`) : reason
}

/** The web's Merge button as a sheet: the allowed methods, the commit for merge and squash, then merge. */
export function MergeSheet({ pullRef, pull, visible, onClose }: { pullRef: PullRef; pull: GithubPullDetail; visible: boolean; onClose: () => void }) {
  const { t } = useTranslation('pulls')
  const [method, setMethod] = useState<MergeMethod | null>(() => pickMergeMethod(pull.merge, null))
  const [commit, setCommit] = useState(() => squashDefaults(pull))
  const merge = useMerge(pullRef)
  const deleteBranch = useDeleteBranch(pullRef)
  const queryClient = useQueryClient()
  const { workspaceId } = useOrbit()
  const reason = mergeDisabledReason(pull)
  const methods = pull.merge.methods.filter((item): item is MergeMethod => item === 'merge' || item === 'squash' || item === 'rebase')
  const headChanged = merge.error instanceof ApiProblem && merge.error.code === 'pull_head_changed'
  const run = () => {
    if (!method) return
    const message = method === 'rebase' ? {} : { commit_title: commit.title, commit_message: commit.message }
    merge.mutate(
      { method, ...message, expected_head_sha: pull.head_sha },
      {
        onSuccess: () => {
          onClose()
          Alert.alert(t('review.merge.merged'), t('mobile.merged.body', { head: pull.head_ref, base: pull.base_ref }), [
            { text: t('mobile.merged.keepBranch'), style: 'cancel' },
            { text: t('review.merge.deleteBranch'), style: 'destructive', onPress: () => deleteBranch.mutate(undefined, { onError: (error) => Alert.alert(t('mobile.merged.branchNotDeleted'), githubMessage(error, t('review.merge.deleteBranchFailed'))) }) },
          ])
        },
      },
    )
  }
  return (
    <PageSheet title={t('review.merge.merge')} visible={visible} onClose={onClose}>
      <ScrollView contentContainerClassName="gap-3 p-4" keyboardShouldPersistTaps="handled">
        {reason ? <Text className="text-[13px] text-muted-foreground">{reasonText(reason)}</Text> : null}
        {methods.map((item) => (
          <Pressable key={item} accessibilityRole="radio" accessibilityState={{ checked: method === item }} accessibilityLabel={t(`review.merge.label.${item}`)} onPress={() => { setMethod(item); if (item === 'squash') setCommit(squashDefaults(pull)) }} className="flex-row items-center gap-2.5 rounded-lg p-2 active:bg-muted">
            <View className={`size-4 items-center justify-center rounded-full border ${method === item ? 'border-primary' : 'border-border'}`}>{method === item ? <View className="size-2 rounded-full bg-primary" /> : null}</View>
            <Text className="text-[14px]">{t(`review.merge.label.${item}`)}</Text>
          </Pressable>
        ))}
        {method && method !== 'rebase' ? (
          <>
            <Field label={t('review.merge.commitTitle')} value={commit.title} onChangeText={(title) => setCommit({ ...commit, title })} minHeight={40} />
            <Field label={t('review.merge.commitMessage')} value={commit.message} onChangeText={(message) => setCommit({ ...commit, message })} />
          </>
        ) : null}
        {merge.isError ? <Text className="text-[12px] text-destructive">{headChanged ? t('review.merge.headChanged') : githubMessage(merge.error, t('review.merge.failed'))}</Text> : null}
        {headChanged ? (
          <Button
            label={t('refresh')}
            variant="outline"
            onPress={() => {
              merge.reset()
              void queryClient.invalidateQueries({ queryKey: pullKeys.pull(workspaceId, pullRef) })
              onClose()
            }}
          />
        ) : null}
        <Button label={method ? t(`review.merge.label.${method}`) : t('review.merge.merge')} disabled={reason !== null || !method || (method !== 'rebase' && !commit.title.trim())} loading={merge.isPending} onPress={run} />
      </ScrollView>
    </PageSheet>
  )
}

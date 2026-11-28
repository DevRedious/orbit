import type { CollabProblem } from '@orbit/editor/collab/session'
import { proxiedImageUrl } from '@orbit/editor/outsideUrl'
import { useQuery } from '@tanstack/react-query'
import { Redirect, router, useLocalSearchParams } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Image, ScrollView, View } from 'react-native'
import { TextInput } from '../../../ui/scaled'

import { CommentsSheet } from '../../../components/docs/Comments'
import { EditorToolbar } from '../../../components/docs/EditorToolbar'
import { IconDialog } from '../../../components/docs/IconDialog'
import { EditorView } from '../../../components/docs/EditorView'
import { useMoveSheet } from '../../../components/docs/MoveSheet'
import { DatabaseView } from '../../../components/database/DatabaseView'
import { PropertyList } from '../../../components/database/PropertyList'
import type { PageEditorRef } from '../../../components/docs/PageEditor.dom'
import { ActionSheet, ConfirmDialog, type ConfirmRequest, PromptDialog, type PromptRequest, type SheetAction } from '../../../components/settings/Dialog'
import { pageTitle, subPagesOf, trashPrompt, validCoverUrl, visibleThreads } from '../../../data/docs'
import { descendants } from '../../../data/docs-api'
import { keys } from '../../../data/keys'
import * as api from '../../../data/orbit'
import { BLOCK_KINDS, type BlockKind, blockLabel, type EditorCommand, type FormatState, IDLE_FORMAT, PROBLEM_RESPONSES, type ProblemResponse } from '../../../data/page-editor'
import { pickImage } from '../../../hooks/account'
import { useServerImage } from '../../../hooks/chat'
import { useIsTemplate } from '../../../hooks/database'
import { isFavorite, useFavorites, usePageThreads, useSavePage, useToggleFavorite, useTrashPage, useTrashedPage, useUploadPageImage } from '../../../hooks/docs'
import { useOrbit } from '../../../orbit-context'
import { usePages } from '../../../queries'
import { errorMessage } from '../../../session-context'
import { alpha, useTheme } from '../../../theme'
import { Button, CountBadge, ErrorView, Icon, IconButton, KeyboardSpace, LoadingView, PaneHeader, PullRefresh, SafeAreaView, Text } from '../../../ui'

/** Room kept between the caret and the toolbar or the top of the screen while typing. */
const CARET_MARGIN = 24

/**
 * A page: its cover, icon and title (native), and its body in the page editor (BlockNote in a web view), which
 * co-edits the page live with everyone else. A formatting bar sits above the keyboard while the body has focus.
 */
export default function DocScreen() {
  // `link`, `host` and `view`: a database opened from a page's database card (its linked view, that page, the view the card showed)
  const { id, link, host, view } = useLocalSearchParams<{ id: string; link?: string; host?: string; view?: string }>()
  const { client, workspaceId, session } = useOrbit()
  const serverImage = useServerImage()
  const { colors } = useTheme()
  const { t } = useTranslation(['docs', 'common'])
  const page = useQuery({ queryKey: keys.page(workspaceId, id), queryFn: () => api.page(client, workspaceId, id) })
  // a link to a page in the trash opens its trash preview
  const trashed = useTrashedPage(id, page.isError)
  const pages = usePages()
  const favorites = useFavorites()
  const threads = usePageThreads(id)
  const save = useSavePage(id)
  const uploadImage = useUploadPageImage(id)
  const toggleFavorite = useToggleFavorite()
  const trash = useTrashPage()
  const [title, setTitle] = useState<string | null>(null)
  const [menu, setMenu] = useState<SheetAction[] | null>(null)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const [prompt, setPrompt] = useState<PromptRequest | null>(null)
  const [choosingIcon, setChoosingIcon] = useState(false)
  const [commentsOpen, setCommentsOpen] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const muted = alpha(colors.mutedForeground, 0.7)
  const favorite = isFavorite(favorites.data, id)
  /** A row template opened as a page: it is never a favorite (the server refuses it). */
  const template = useIsTemplate(page.data?.database_id ?? null, id)
  const openThreads = visibleThreads(threads.data ?? []).filter((thread) => !thread.resolved).length
  const locked = Boolean(page.data?.locked_at)
  const failed = (what: string) => (error: unknown) => setNotice(`${what} ${errorMessage(error)}`)
  const moveSheet = useMoveSheet(setConfirm, failed)

  const editor = useRef<PageEditorRef>(null)
  const [format, setFormat] = useState<FormatState>(IDLE_FORMAT)
  const [choosingBlock, setChoosingBlock] = useState(false)
  const [problem, setProblem] = useState<ProblemResponse | null>(null)
  const [generation, setGeneration] = useState(0)
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null)
  const scrollY = useRef(0)
  const viewportHeight = useRef(0)
  const editorTop = useRef(0)
  const editable = !locked && !problem?.readOnly

  // Keep the caret between the top of the screen and the toolbar while typing.
  useEffect(() => {
    if (!format.focused || !format.caret) return
    const top = editorTop.current + format.caret.top
    const bottom = editorTop.current + format.caret.bottom
    const visibleTop = scrollY.current + CARET_MARGIN
    const visibleBottom = scrollY.current + viewportHeight.current - CARET_MARGIN
    if (bottom > visibleBottom) scroll.current?.scrollTo({ y: bottom - viewportHeight.current + CARET_MARGIN, animated: true })
    else if (top < visibleTop) scroll.current?.scrollTo({ y: Math.max(0, top - CARET_MARGIN), animated: true })
  }, [format])

  const run = (command: EditorCommand) => editor.current?.run(command)
  const addImage = () =>
    pickImage({ square: false }).then(
      async (file) => {
        if (!file) return
        const url = await uploadImage.mutateAsync(file)
        run({ type: 'image', url, name: (file as { name?: string }).name ?? 'image' })
      },
      failed(t('mobile.page.readImageFailed')),
    ).catch(failed(t('cover.uploadFailed')))

  const onProblem = (next: CollabProblem) => {
    const response = PROBLEM_RESPONSES[next]
    setProblem(response.notice || response.readOnly || response.stop ? response : null)
    if (!response.refetch) return
    void page.refetch().then(() => {
      if (!response.reconnect) return
      if (!response.readOnly) setProblem(null)
      setGeneration((value) => value + 1)
    })
  }
  // The socket handshake keeps failing: the page may be gone or out of reach.
  const onProbe = () =>
    void page.refetch().then(({ error }) => {
      const status = (error as { status?: unknown } | null)?.status
      if (status === 404) onProblem('gone')
      else if (status === 403) onProblem('forbidden')
    })

  // a new page from another device or a save: show the server's title unless one is being typed
  useEffect(() => setTitle(null), [page.data?.title])

  const saveTitle = () => {
    // Return and the blur that follows both land here: one save is enough
    if (save.isPending) return
    if (title === null || !page.data || title.trim() === page.data.title) return setTitle(null)
    save.mutate({ title: title.trim() }, { onSuccess: () => setTitle(null), onError: failed(t('mobile.page.renameFailed')) })
  }
  const saveIcon = (icon: string | null) => save.mutate({ icon }, { onError: failed(t('mobile.list.iconFailed')) })
  const coverFromLibrary = () =>
    pickImage({ square: false }).then(
      async (file) => {
        if (!file) return
        const url = await uploadImage.mutateAsync(file)
        await save.mutateAsync({ cover_url: url })
      },
      failed(t('mobile.page.readImageFailed')),
    ).catch(failed(t('mobile.page.uploadCoverFailed')))
  const coverActions = (): SheetAction[] => [
    { label: t('mobile.page.uploadImage'), icon: 'import', onPress: () => void coverFromLibrary() },
    {
      label: t('mobile.page.pasteImageUrl'),
      icon: 'link2',
      onPress: () =>
        setPrompt({
          title: t('mobile.page.coverImage'),
          label: t('cover.urlLabel'),
          placeholder: 'https://…',
          keyboard: 'url',
          confirmLabel: t('mobile.page.useImage'),
          onSubmit: async (value) => {
            const url = validCoverUrl(value)
            if (!url) throw new Error(t('cover.invalidUrl'))
            await save.mutateAsync({ cover_url: url })
          },
        }),
    },
    ...(page.data?.cover_url ? [{ label: t('mobile.page.removeCover'), icon: 'trash' as const, destructive: true, onPress: () => save.mutate({ cover_url: null }, { onError: failed(t('mobile.page.removeCoverFailed')) }) }] : []),
  ]
  /** A database row and its sub-pages are not in the tree: the server counts their sub-pages. */
  const confirmTrash = async () => {
    const target = page.data
    if (!target) return
    const below = await subPagesOf(pages.data ?? [], target.id, (pageId) => descendants(client, workspaceId, pageId)).catch(failed(t('trashConfirm.failed')))
    if (!below) return
    setConfirm({
      ...trashPrompt(target, below.length),
      confirmLabel: t('pageMenu.moveToTrash'),
      danger: true,
      onConfirm: () => trash.mutate(target, { onSuccess: () => (router.canGoBack() ? router.back() : router.navigate('/docs')), onError: failed(t('trashConfirm.failed')) }),
    })
  }
  const pageMenu = (): SheetAction[] =>
    page.data
      ? [
          ...(template
            ? []
            : [{ label: favorite ? t('pageMenu.removeFavorite') : t('pageMenu.addFavorite'), icon: 'star' as const, onPress: () => toggleFavorite.mutate({ pageId: id, favorite: !favorite, page: page.data }) }]),
          { label: page.data.icon ? t('editor.changeIcon') : t('editor.addIcon'), icon: 'emojiHappy', disabled: locked, onPress: () => setChoosingIcon(true) },
          { label: page.data.cover_url ? t('mobile.page.changeCover') : t('editor.addCover'), icon: 'sticker', disabled: locked, onPress: () => setMenu(coverActions()) },
          { label: t('pageMenu.moveTo'), icon: 'arrowRight', onPress: () => page.data && moveSheet.open(page.data) },
          { label: t('pageMenu.moveToTrash'), icon: 'trash', destructive: true, onPress: () => void confirmTrash() },
        ]
      : []

  /** The cover, icon and title of the page, above the body (a page) or the views (a database). */
  const head = page.data ? (
    <>
      {page.data.cover_url ? (
        <View>
          <Image
            accessibilityLabel={t('mobile.page.cover')}
            // a cover on another server loads through Orbit, which hides the reader from it
            source={serverImage(proxiedImageUrl(page.data.cover_url, new URL(session.server).origin))}
            className="h-35 w-full bg-muted"
            resizeMode="cover"
          />
          {!locked ? (
            <View className="absolute right-3 bottom-2">
              <Button label={t('mobile.page.changeCover')} size="xs" variant="secondary" onPress={() => setMenu(coverActions())} />
            </View>
          ) : null}
        </View>
      ) : null}
      <View className="px-3 pt-6">
        {page.data.icon ? (
          <Text accessibilityRole="button" accessibilityLabel={t('editor.changeIcon')} onPress={locked ? undefined : () => setChoosingIcon(true)} className="text-[40px] leading-[48px] mb-2 self-start">
            {page.data.icon}
          </Text>
        ) : null}
        {!locked && (!page.data.icon || !page.data.cover_url) ? (
          <View className="flex-row gap-2 mb-2.5">
            {page.data.icon ? null : <Button label={t('mobile.page.addIconButton')} variant="ghost" size="sm" muted onPress={() => setChoosingIcon(true)} />}
            {page.data.cover_url ? null : <Button label={t('mobile.page.addCoverButton')} variant="ghost" size="sm" muted onPress={() => setMenu(coverActions())} />}
          </View>
        ) : null}
        {locked ? (
          <View className="flex-row items-center gap-1.5 mb-2.5">
            <Icon name="lock" size={13} color={colors.mutedForeground} />
            <Text className="text-[12px] text-muted-foreground">{t('mobile.page.locked')}</Text>
          </View>
        ) : null}
        <TextInput
          accessibilityLabel={t('editor.titleLabel')}
          value={title ?? page.data.title}
          placeholder={t('common:untitled')}
          placeholderTextColor={muted}
          editable={!locked}
          onChangeText={setTitle}
          onBlur={saveTitle}
          onSubmitEditing={saveTitle}
          returnKeyType="done"
          className="font-noto-bold text-[16px] leading-[20px] mb-[17px] p-0 text-foreground"
        />
      </View>
    </>
  ) : null

  return (
    <SafeAreaView edges={['left', 'right']} className="flex-1 bg-background">
      <PaneHeader className="min-h-12 px-3">
        <IconButton icon="back" label={t('backToDocs')} color={muted} onPress={() => (router.canGoBack() ? router.back() : router.navigate('/docs'))} />
        <Text numberOfLines={1} className="font-noto-medium text-[13px] flex-1">
          {page.data ? pageTitle(page.data) : ''}
        </Text>
        <View>
          <IconButton icon="comment" label={openThreads > 0 ? t('mobile.page.commentsOpen', { count: openThreads }) : t('comments.title')} color={muted} onPress={() => setCommentsOpen(true)} />
          {openThreads > 0 ? (
            <View pointerEvents="none" className="absolute -top-1 -right-1.5">
              <CountBadge count={openThreads} />
            </View>
          ) : null}
        </View>
        {template ? null : (
          <IconButton icon="star" label={favorite ? t('pageMenu.removeFavorite') : t('pageMenu.addFavorite')} color={favorite ? colors.primary : muted} onPress={() => toggleFavorite.mutate({ pageId: id, favorite: !favorite, page: page.data })} />
        )}
        <IconButton icon="more" label={t('pageMenu.options')} color={muted} onPress={() => setMenu(pageMenu())} />
      </PaneHeader>
      {problem?.notice ? (
        <Text accessibilityRole="alert" className="text-[12px] mx-3 mb-1 text-muted-foreground">
          {problem.notice}
        </Text>
      ) : null}
      {notice ? (
        <Text accessibilityRole="alert" onPress={() => setNotice(null)} className="text-[13px] mx-3 mb-1 p-2.5 rounded-md overflow-hidden text-destructive bg-destructive/10">
          {notice}
        </Text>
      ) : null}
      {!page.data ? (
        trashed.data ? (
          <Redirect href={`/docs/trash/${id}`} />
        ) : page.isError && !trashed.isPending ? (
          <ErrorView error={page.error} onRetry={() => void page.refetch()} />
        ) : (
          <LoadingView />
        )
      ) : page.data.kind === 'database' ? (
        <DatabaseView key={link ?? ''} databaseId={id} linkId={link ?? ''} hostId={host ?? ''} initialView={view ?? null} header={head!} notify={setNotice} />
      ) : (
        <KeyboardSpace className="flex-1">
          <ScrollView
            ref={scroll}
            contentContainerClassName="pb-8"
            keyboardShouldPersistTaps="handled"
            scrollEventThrottle={16}
            onScroll={(event) => (scrollY.current = event.nativeEvent.contentOffset.y)}
            onLayout={(event) => (viewportHeight.current = event.nativeEvent.layout.height)}
            refreshControl={<PullRefresh onRefresh={() => page.refetch()} />}
          >
            {head}
            {page.data.database_id ? <PropertyList databaseId={page.data.database_id} rowId={id} notify={setNotice} /> : null}
            <View onLayout={(event) => (editorTop.current = event.nativeEvent.layout.y)}>
              {problem?.stop ? null : (
                <EditorView
                  ref={editor}
                  pageId={id}
                  epoch={page.data.collab_epoch}
                  generation={generation}
                  editable={editable}
                  onProblem={onProblem}
                  onProbe={onProbe}
                  onFormat={setFormat}
                />
              )}
            </View>
          </ScrollView>
          {format.focused && editable ? <EditorToolbar format={format} onCommand={run} onBlockMenu={() => setChoosingBlock(true)} onImage={() => void addImage()} /> : null}
        </KeyboardSpace>
      )}
      <ActionSheet visible={menu !== null} actions={menu ?? []} onClose={() => setMenu(null)} />
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
      <PromptDialog request={prompt} onClose={() => setPrompt(null)} />
      {moveSheet.sheet}
      <ActionSheet
        visible={choosingBlock}
        title={t('turnInto.title')}
        actions={(Object.keys(BLOCK_KINDS) as BlockKind[]).map((kind) => ({ label: blockLabel(kind), onPress: () => run({ type: 'block', kind }) }))}
        onClose={() => setChoosingBlock(false)}
      />
      <IconDialog visible={choosingIcon} title={t('mobile.page.pageIcon')} current={page.data?.icon ?? null} onPick={saveIcon} onClose={() => setChoosingIcon(false)} />
      <CommentsSheet pageId={id} visible={commentsOpen} onClose={() => setCommentsOpen(false)} />
    </SafeAreaView>
  )
}

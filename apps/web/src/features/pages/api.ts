import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@/api/client'
import { queryKeys } from '@/api/queryKeys'
import { createCustomPage, deleteCustomPage, listCustomPages, updateCustomPage } from '@orbit/api/generated/sdk.gen'
import type { CreateCustomPageBody, CustomPage, CustomPageUpdateBody } from '@orbit/api/generated/types.gen'
import { ApiProblem } from '@orbit/api/problem'
import { i18n } from '@/i18n'
import { problemMessage } from '@/i18n/problem'

/** The workspace's custom pages that the user sees, whether they may manage them, the policy, and the pages it does not frame. */
export function useCustomPages(workspaceId: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.customPages(workspaceId),
    enabled: enabled && workspaceId !== '',
    queryFn: async () => {
      const { data } = await listCustomPages({ client: apiClient, path: { workspace_id: workspaceId }, throwOnError: true })
      if (!data) throw new Error('Custom pages response was empty.')
      return data
    },
  })
}

export function useSaveCustomPage(workspaceId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    // an unchanged URL is not sent: the server checks a sent URL's origin, and a page whose origin left the list keeps its URL
    mutationFn: async (input: { page?: CustomPage; body: CreateCustomPageBody }): Promise<CustomPage> => {
      const { data } = input.page
        ? await updateCustomPage({ client: apiClient, path: { workspace_id: workspaceId, page_id: input.page.id }, body: { ...input.body, url: input.body.url === input.page.url ? undefined : input.body.url, expected_version: input.page.version } satisfies CustomPageUpdateBody, throwOnError: true })
        : await createCustomPage({ client: apiClient, path: { workspace_id: workspaceId }, body: input.body, throwOnError: true })
      if (!data) throw new Error('Custom page response was empty.')
      return data
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: queryKeys.customPages(workspaceId) }),
  })
}

export function useDeleteCustomPage(workspaceId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (page: CustomPage) => deleteCustomPage({ client: apiClient, path: { workspace_id: workspaceId, page_id: page.id }, query: { expected_version: page.version }, throwOnError: true }),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: queryKeys.customPages(workspaceId) }),
  })
}

/** A user-facing sentence for a failed save. */
export function customPageError(error: unknown): string {
  if (error instanceof ApiProblem) {
    // the server words why the origin is refused (pages off, origin not listed, Orbit itself)
    if (error.code === 'custom_page_origin_not_allowed') return problemMessage(error, error.detail)
    if (error.code === 'custom_page_limit') return i18n.t('settings:customPages.saveErrors.limit')
    if (error.code === 'custom_page_slug_taken') return i18n.t('settings:customPages.saveErrors.slugTaken')
    if (error.code === 'validation_failed') {
      return error.detail === 'url' ? i18n.t('settings:customPages.saveErrors.url')
        : error.detail === 'slug' ? i18n.t('settings:customPages.saveErrors.slug')
          : i18n.t('settings:customPages.saveErrors.fields')
    }
    if (error.status === 403) return i18n.t('settings:customPages.saveErrors.forbidden')
    if (error.status === 409) return i18n.t('settings:customPages.saveErrors.conflict')
  }
  return i18n.t('settings:customPages.saveErrors.failed')
}

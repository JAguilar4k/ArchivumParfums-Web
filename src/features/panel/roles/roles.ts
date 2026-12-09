import { computed } from 'vue'

import { api } from '@/api/client'
import { callApi } from '@/api/problem'
import type { components } from '@/api/schema'
import { useSessionStore } from '@/features/session/store'
import { useApiData } from '@/shared/useApiData'

export type StoreRole = components['schemas']['RoleResource']
export type RoleFields = components['schemas']['StoreRoleRequest']

export function useStoreRoles() {
  const session = useSessionStore()
  const roles = useApiData(() => callApi(() => api.GET('/panel/roles')))
  const unavailable = computed(() => session.permissions === undefined &&
    (roles.problem.value?.status === 404 || roles.problem.value?.status === 405))

  return { ...roles, unavailable }
}

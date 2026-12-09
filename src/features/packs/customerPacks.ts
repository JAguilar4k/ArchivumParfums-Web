import { api } from '@/api/client'
import { callApi } from '@/api/problem'
import type { components } from '@/api/schema'

export type CustomerPack = components['schemas']['CustomerPack']

export function loadCustomerPacks(signal?: AbortSignal) {
  return callApi(() => api.GET('/cuenta/paquetes-comprados', { signal }))
}

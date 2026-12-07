import { loadProfile } from '@/features/storefront/publicStore'
import { defaultBusinessSlug } from '@/shared/config'
import type { Order } from './order'

const STORE_SLUG_PREFIX = 'archivum.tienda.'

export function rememberOrderStore(store: Order['tienda'], slug: string): void {
  try {
    localStorage.setItem(STORE_SLUG_PREFIX + store.id, slug)
  } catch {
    // Payment is still available when browser storage is disabled.
  }
}

function rememberedSlug(store: Order['tienda']): string | null {
  try {
    return localStorage.getItem(STORE_SLUG_PREFIX + store.id)
  } catch {
    return null
  }
}

export async function loadOrderStore(store: Order['tienda']) {
  // The order contract does not expose the slug. Older orders can use the main store profile if the names match.
  const slug = rememberedSlug(store)
  const outcome = await loadProfile(slug ?? defaultBusinessSlug())
  const profile = outcome.data?.data

  return profile && (slug || profile.nombre === store.nombre) ? profile : null
}

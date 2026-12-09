import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'

import { setUnauthenticatedHandler } from '@/api/client'
import type { components } from '@/api/schema'
import App from '@/App.vue'
import { installSession } from '@/features/session/install'
import { STORAGE_KEY, useSessionStore, type Role } from '@/features/session/store'
import { accountOf } from '@/features/session/__tests__/accounts'
import { routes } from '@/router/routes'
import { installPageChanges } from '@/shared/pageChanges'

export const STORE = 'archivumparfums'

enableAutoUnmount(afterEach)

// Built apart and then typed, so the same data compiles with the contract before and after the API publishes
// pasarela_por_defecto (Hexagonal #371): only an object literal is checked for properties the type does not have.
const profileData = {
  nombre: 'ArchivumParfums',
  slug: STORE,
  logo_url: 'https://archivum.test/logo.png',
  lugar_cita: 'Escazú, San Rafael, 200 m norte del parque central',
  zona_horaria: 'America/Costa_Rica',
  pasarela_por_defecto: 'onvo' as const,
  tipo_cambio_vigente: 445.79,
}
export const profile: components['schemas']['PublicBusiness'] = profileData

export function showcasePerfume(id: string, nombre: string, prices: Array<[number, number]>) {
  return {
    id,
    marca: 'Maison Archivum',
    nombre,
    concentracion: 'Eau de Parfum',
    familia: 'Amaderada',
    foto_url: null,
    etiquetas: { momento: ['noche'], clima: ['frio'], ocasion: ['cena'] },
    presentaciones: prices.map(([ml, precio_venta]) => ({ id: `${id}-${ml}`, ml, precio_venta })),
  }
}

export function page(data: unknown[], currentPage = 1, lastPage = 1) {
  return {
    data,
    links: { first: null, last: null, prev: null, next: null },
    meta: {
      current_page: currentPage,
      from: 1,
      last_page: lastPage,
      links: [],
      path: null,
      per_page: 12,
      to: data.length,
      total: data.length,
      precio_tope: 250_000,
    },
  }
}

/**
 * Opens a path of the client with every route, the session guard and the titles and focus of each page, like main.ts
 * does. With a role, the tab already has a session of an account with that role.
 */
export async function open(path: string, signedInAs?: Role, permissions?: string[]) {
  if (signedInAs) {
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString()
    const account = { ...accountOf(signedInAs), permisos: permissions }
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ token: '1|prueba', expiresAt, account }))
  }

  const pinia = createPinia()
  setActivePinia(pinia)

  const router = createRouter({ history: createMemoryHistory(), routes })
  installSession(router)
  installPageChanges(router)
  await router.push(path)

  const wrapper = mount(App, { global: { plugins: [pinia, router] }, attachTo: document.body })
  await flushPromises()

  return { wrapper, router }
}

/** The same text without the narrow spaces of the thousands separator, to compare prices. */
export function plain(text: string): string {
  return text.replace(/\s/g, ' ')
}

/** Undoes what `open` and fakeApi left: the session, the storage, fetch and the page. */
export function cleanUp(): void {
  useSessionStore().clear()
  setUnauthenticatedHandler(() => {})
  localStorage.clear()
  sessionStorage.clear()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
}

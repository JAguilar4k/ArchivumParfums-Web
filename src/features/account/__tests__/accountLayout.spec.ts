import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { fakeApi, json } from '@/api/__tests__/fakeApi'
import { accountOf } from '@/features/session/__tests__/accounts'
import { STORAGE_KEY, type Role } from '@/features/session/store'
import { cleanUp, open, page } from '@/features/storefront/__tests__/fixtures'

afterEach(cleanUp)

function saveSession(role: Role): void {
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString()
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ token: '1|prueba', expiresAt, account: accountOf(role) }))
}

describe('account and panel sidebar layout', () => {
  it('groups the customer links and changes the current entry when navigating', async () => {
    saveSession('cliente')
    fakeApi({ 'GET /cuenta/pedidos': () => json(200, page([])), 'GET /cuenta/citas': () => json(200, page([])) })
    const { wrapper, router } = await open('/cuenta/pedidos')
    const nav = wrapper.get('nav[aria-label="Secciones de mi cuenta"]')
    const toggle = wrapper.get(`button[aria-controls="${nav.element.parentElement?.id}"]`)

    expect(nav.findAll('li a').map((link) => link.text())).toEqual([
      'Mis pedidos', 'Mis paquetes', 'Mis citas', 'Mis citas pasadas', 'Lista de espera', 'Mis avisos', 'Mis datos',
    ])
    expect(nav.get('[aria-current="page"]').text()).toBe('Mis pedidos')
    expect(wrapper.findAll('button[aria-label="Ayuda de esta pantalla"]')).toHaveLength(1)
    expect(wrapper.findAll('main header button[aria-label="Ayuda de esta pantalla"]')).toHaveLength(1)
    expect(toggle.attributes('aria-expanded')).toBe('false')

    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('true')
    await nav.get('a[href="/cuenta/citas/pasadas"]').trigger('click')
    await flushPromises()

    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('past-appointments'))
    expect(nav.get('[aria-current="page"]').text()).toBe('Mis citas pasadas')
    expect(toggle.attributes('aria-expanded')).toBe('false')

    await router.push('/cuenta/pedidos/prueba')
    expect(nav.get('[aria-current="page"]').text()).toBe('Mis pedidos')
  })

  it('uses the same disclosure and screen help in the staff panel', async () => {
    saveSession('dueno')
    fakeApi({ 'GET /panel/pedidos': () => json(200, page([])) })
    const { wrapper } = await open('/panel/pedidos')
    const nav = wrapper.get('nav[aria-label="Secciones del panel"]')
    expect(nav.get('[aria-current="page"]').text()).toBe('Pedidos')
    expect(wrapper.get(`button[aria-controls="${nav.element.parentElement?.id}"]`).text()).toBe('Menú del panel')
    await wrapper.get('main header button[aria-label="Ayuda de esta pantalla"]').trigger('click')
    expect(wrapper.get('dialog[open] h2').text()).toBe('Pedidos de la tienda')
  })
})

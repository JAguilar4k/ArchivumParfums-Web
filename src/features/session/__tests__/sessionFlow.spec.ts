import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, disposePinia, getActivePinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'

import { fakeApi, json, problem } from '@/api/__tests__/fakeApi'
import { api, setUnauthenticatedHandler } from '@/api/client'
import App from '@/App.vue'
import { CART_STORAGE_PREFIX, useCartStore } from '@/features/cart/store'
import { routes } from '@/router/routes'
import { installSession } from '../install'
import { STORAGE_KEY, useSessionStore } from '../store'
import { accountOf, tokenResponse } from './accounts'

const IN_ONE_HOUR = new Date(Date.now() + 60 * 60 * 1000).toISOString()
enableAutoUnmount(afterEach)

async function start(path: string) {
  const pinia = createPinia()
  setActivePinia(pinia)

  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { render: () => null } },
      ...routes.filter((route) => route.name !== 'home'),
    ],
  })
  installSession(router)
  await router.push(path)

  const wrapper = mount(App, { global: { plugins: [pinia, router] }, attachTo: document.body })
  await flushPromises()

  return { wrapper, router }
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

afterEach(() => {
  disposePinia(getActivePinia()!)
  setUnauthenticatedHandler(() => {})
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('session flow', () => {
  it('reflects another tab signing in and out while a protected route is open', async () => {
    const { wrapper, router } = await start('/cuenta/citas')
    expect(router.currentRoute.value.name).toBe('sign-in')

    const saved = JSON.stringify({ token: '1|otra-pestana', expiresAt: IN_ONE_HOUR, account: accountOf('cliente') })
    localStorage.setItem(STORAGE_KEY, saved)
    window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY, newValue: saved, storageArea: localStorage }))
    await flushPromises()

    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('appointments'))
    expect(wrapper.get('.session-menu').text()).toContain('Ana Cliente')

    window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY, storageArea: sessionStorage }))
    expect(useSessionStore().isSignedIn).toBe(true)

    localStorage.removeItem(STORAGE_KEY)
    window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY, oldValue: saved, storageArea: localStorage }))
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('sign-in')
    expect(router.currentRoute.value.query.redirect).toBe('/cuenta/citas')
    expect(useSessionStore().account).toBeNull()
  })

  it('signs in from the guard and returns to the route that the visitor asked for', async () => {
    fakeApi({
      'POST /sesiones': () => tokenResponse('1|primero', IN_ONE_HOUR),
      'GET /cuenta': () => json(200, { data: accountOf('cliente') }),
    })
    const { wrapper, router } = await start('/cuenta/citas')
    expect(router.currentRoute.value.name).toBe('sign-in')

    await wrapper.get('#correo').setValue('ana@example.test')
    await wrapper.get('#contrasena').setValue('secreto-largo')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/cuenta/citas')
    expect(wrapper.get('.session-menu').text()).toContain('Ana Cliente')
  })

  it('shows the message of wrong credentials, clears the password and keeps the email', async () => {
    fakeApi({
      'POST /sesiones': () => problem(401, 'credenciales-invalidas', 'El correo o la contraseña no son correctos.'),
    })
    const { wrapper, router } = await start('/iniciar-sesion')

    await wrapper.get('#correo').setValue('ana@example.test')
    await wrapper.get('#contrasena').setValue('equivocada')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('sign-in')
    expect(wrapper.get('[role="alert"]').text()).toContain('El correo o la contraseña no son correctos.')
    expect((wrapper.get('#correo').element as HTMLInputElement).value).toBe('ana@example.test')
    expect((wrapper.get('#contrasena').element as HTMLInputElement).value).toBe('')
  })

  it('opens the first allowed section and shows only the menu links of a custom role', async () => {
    const account = { ...accountOf('colaborador'), rol_nombre: 'Catálogo', permisos: ['catalog:manage'] }
    const { requests } = fakeApi({
      'POST /sesiones': () => tokenResponse('1|catalogo', IN_ONE_HOUR),
      'GET /cuenta': () => json(200, { data: account }),
      'GET /panel/perfumes': () => json(200, { data: [], meta: { last_page: 1, total: 0 } }),
    })
    const { wrapper, router } = await start('/iniciar-sesion')
    await wrapper.get('#correo').setValue('catalogo@example.test')
    await wrapper.get('#contrasena').setValue('secreto-largo')
    await wrapper.get('form').trigger('submit')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('panel-perfumes'))

    const menu = wrapper.get('nav[aria-label="Secciones del panel"]')
    expect(menu.findAll('a').map((link) => link.text())).toEqual([
      'Perfumes', 'Importar catálogo', 'Botellas para decants', 'Proveedores', 'Órdenes de compra',
    ])
    expect(wrapper.get('.panel__store-role').text()).toBe('Catálogo')
    expect(wrapper.get('.session-menu__panel a[href="/panel"]').text()).toBe('Panel de la tienda')
    await router.push('/panel/roles')
    expect(router.currentRoute.value.name).toBe('forbidden')
    expect(requests.some((request) => request.url.endsWith('/panel/roles'))).toBe(false)
  })

  it('marks the fields of a 422 and focuses the first one', async () => {
    fakeApi({
      'POST /sesiones': () =>
        problem(422, 'datos-invalidos', 'Los datos enviados no son válidos.', {
          errores: { correo: ['El correo no tiene un formato válido.'] },
        }),
    })
    const { wrapper } = await start('/iniciar-sesion')

    await wrapper.get('#correo').setValue('ana')
    await wrapper.get('#contrasena').setValue('secreto-largo')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.get('#error-correo').text()).toBe('El correo no tiene un formato válido.')
    expect(wrapper.get('#correo').attributes('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(wrapper.get('#correo').element)
  })

  it('ends the session on a 401 and sends the account to the sign-in, to come back afterwards', async () => {
    const cartKey = `${CART_STORAGE_PREFIX}archivum`
    localStorage.setItem(cartKey, '[]')
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ token: '1|revocado', expiresAt: IN_ONE_HOUR, account: accountOf('cliente') }),
    )
    fakeApi({ 'GET /cuenta': () => problem(401, 'no-autenticado', 'Debe iniciar sesión para realizar esta acción.') })
    const { router } = await start('/cuenta/citas')
    expect(router.currentRoute.value.name).toBe('appointments')

    await api.GET('/cuenta')
    await flushPromises()

    expect(useSessionStore().isSignedIn).toBe(false)
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    expect(router.currentRoute.value.name).toBe('sign-in')
    expect(router.currentRoute.value.query.redirect).toBe('/cuenta/citas')
    expect(localStorage.getItem(cartKey)).toBe('[]')
  })

  it('signs out from the menu and clears loaded and persisted carts', async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ token: '1|guardado', expiresAt: IN_ONE_HOUR, account: accountOf('cliente') }),
    )
    const { requests } = fakeApi({ 'DELETE /sesiones/actual': () => new Response(null, { status: 204 }) })
    const { wrapper, router } = await start('/cuenta/citas')
    const cart = useCartStore()
    cart.addBottle('archivum', { perfumeId: 'perfume', perfume: 'Ámbar', presentationId: 'bottle', ml: 50, price: 5000 })
    const activeCart = `${CART_STORAGE_PREFIX}archivum`
    const otherCart = `${CART_STORAGE_PREFIX}otra-tienda`
    localStorage.setItem(otherCart, localStorage.getItem(activeCart) ?? '[]')
    localStorage.setItem('other-preference', 'saved')

    await wrapper.get('.session-menu [aria-controls="session-menu-links"]').trigger('click')
    await wrapper.get('.session-menu__panel button').trigger('click')
    await flushPromises()

    expect(requests.find((request) => request.url.endsWith('/sesiones/actual'))?.method).toBe('DELETE')
    expect(useSessionStore().isSignedIn).toBe(false)
    expect(cart.count('archivum')).toBe(0)
    expect(localStorage.getItem(activeCart)).toBeNull()
    expect(localStorage.getItem(otherCart)).toBeNull()
    expect(localStorage.getItem('other-preference')).toBe('saved')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('home'))
    expect(wrapper.get('.session-menu a').attributes('aria-label')).toBe('Iniciar sesión')
  })
})

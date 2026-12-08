import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { fakeApi, json } from '@/api/__tests__/fakeApi'
import { openCartDrawer } from '@/features/cart/drawer'
import { useCartStore } from '@/features/cart/store'
import { cleanUp, open, page, plain, profile, STORE } from '@/features/storefront/__tests__/fixtures'
import { THEME_STORAGE_KEY } from '../useTheme'

function openFrame(logoUrl = profile.logo_url) {
  fakeApi({
    [`GET /tiendas/${STORE}`]: () => json(200, { data: { ...profile, logo_url: logoUrl } }),
    [`GET /tiendas/${STORE}/perfumes`]: () => json(200, page([])),
  })
  return open('/iniciar-sesion')
}

afterEach(() => {
  cleanUp()
  vi.unstubAllEnvs()
  delete document.documentElement.dataset.theme
})

describe('store frame', () => {
  it('shows the decorative diamond monogram when the store has no logo', async () => {
    const { wrapper } = await openFrame(null)
    const brand = wrapper.get('.app-header__brand')
    const monogram = brand.get('svg.app-header__monogram')

    expect(monogram.attributes('aria-hidden')).toBe('true')
    expect(monogram.attributes('width')).toBe('40')
    expect(monogram.attributes('height')).toBe('40')
    expect(monogram.findAll('path')).toHaveLength(2)
    expect(monogram.get('text').text()).toBe('AP')
    expect(monogram.get('tspan').attributes('font-style')).toBe('italic')
    expect(brand.get('.app-header__name').text()).toBe(profile.nombre)
    expect(brand.find('img').exists()).toBe(false)
  })

  it('uses the store logo when the profile supplies one', async () => {
    const { wrapper } = await openFrame()
    const brand = wrapper.get('.app-header__brand')
    const logo = brand.get('img.app-header__logo')

    expect(logo.attributes('src')).toBe(profile.logo_url)
    expect(logo.attributes('alt')).toBe('')
    expect(brand.get('.app-header__name').text()).toBe(profile.nombre)
    expect(brand.find('.app-header__monogram').exists()).toBe(false)
  })

  it('starts in the Noir dark theme even when the system prefers light, and stores a choice', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    const { wrapper } = await openFrame()
    const theme = wrapper.get('button[aria-label="Activar el tema claro"]')
    expect(theme.attributes('aria-pressed')).toBe('true')
    expect(document.documentElement.dataset.theme).toBe('dark')

    await theme.trigger('click')
    expect(theme.attributes('aria-label')).toBe('Activar el tema oscuro')
    expect(theme.attributes('aria-pressed')).toBe('false')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light')
    wrapper.unmount()

    const { wrapper: reloaded } = await openFrame()
    expect(reloaded.get('button[aria-label="Activar el tema oscuro"]').attributes('aria-pressed')).toBe('false')
    expect(document.documentElement.dataset.theme).toBe('light')
    reloaded.unmount()
  })

  it('links to the configured WhatsApp chat in the footer and floating shortcut', async () => {
    vi.stubEnv('VITE_STORE_WHATSAPP', '+50600000000')
    const { wrapper } = await openFrame()
    const link = wrapper.get('a[aria-label="Escribir a la tienda por WhatsApp"]')

    expect(link.attributes('href')).toBe('https://wa.me/50600000000')
    expect(link.attributes('rel')).toBe('noopener')
    expect(wrapper.get('.app-footer a[href="https://wa.me/50600000000"]').text()).toBe('Escribir por WhatsApp')
    wrapper.unmount()
  })

  it('offers to sign in from the footer only to a visitor', async () => {
    const { wrapper } = await openFrame()
    const visitor = wrapper.get('nav[aria-label="Cuenta, pie de página"]').findAll('a').map((link) => link.text())

    expect(visitor).toEqual(['Iniciar sesión', 'Crear una cuenta', 'Mis pedidos', 'Mis paquetes', 'Mis citas'])
    wrapper.unmount()
    cleanUp()

    fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`GET /tiendas/${STORE}/perfumes`]: () => json(200, page([])),
    })
    const { wrapper: signedIn } = await open('/ayuda', 'cliente')
    const customer = signedIn.get('nav[aria-label="Cuenta, pie de página"]').findAll('a').map((link) => link.text())

    expect(customer).toEqual(['Mis pedidos', 'Mis paquetes', 'Mis citas'])
    signedIn.unmount()
  })

  it('offers a collaborator their agenda in the footer instead of an empty account block', async () => {
    fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`GET /tiendas/${STORE}/perfumes`]: () => json(200, page([])),
    })
    const { wrapper } = await open('/ayuda', 'colaborador')
    const collaborator = wrapper.get('nav[aria-label="Cuenta, pie de página"]').findAll('a').map((link) => link.text())

    expect(collaborator).toEqual(['Mi agenda'])
    wrapper.unmount()
  })

  it('omits both WhatsApp links when no number is set', async () => {
    vi.stubEnv('VITE_STORE_WHATSAPP', '')
    const { wrapper } = await openFrame()

    expect(wrapper.find('a[href^="https://wa.me/"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('opens the cart with the latest selection, changes a quantity, removes it and restores focus', async () => {
    const { wrapper } = await openFrame()
    const cart = useCartStore()
    const trigger = wrapper.get('button[aria-label="Carrito, 0 productos"]').element as HTMLButtonElement
    trigger.focus()

    cart.addBottle(STORE, { perfumeId: 'p1', perfume: 'Oud Nocturno', presentationId: 'p1-50', ml: 50, price: 9500 })
    openCartDrawer({ slug: STORE, message: 'Se agregó Oud Nocturno, botella de 50 ml.', trigger })
    await flushPromises()
    expect(trigger.getAttribute('aria-label')).toBe('Carrito, 1 producto')

    const drawer = wrapper.get('dialog.cart-drawer')
    const title = drawer.get('h2')
    expect(drawer.attributes('open')).toBeDefined()
    expect(document.activeElement).toBe(title.element)
    expect(title.text()).toBe('Tu carrito (1)')
    expect(drawer.get('[role="status"]').text()).toContain('Se agregó Oud Nocturno, botella de 50 ml.')

    const reduce = drawer.get('button[aria-label^="Reducir cantidad"]')
    expect(reduce.attributes('aria-disabled')).toBe('true')
    await drawer.get('button[aria-label^="Aumentar cantidad"]').trigger('click')
    expect(title.text()).toBe('Tu carrito (2)')
    expect(plain(drawer.get('.cart-drawer__subtotal').text())).toContain('₡19 000')
    await reduce.trigger('click')
    expect(title.text()).toBe('Tu carrito (1)')

    await drawer.get('button[aria-label^="Quitar Oud Nocturno"]').trigger('click')
    expect(drawer.text()).toContain('Tu carrito está vacío.')
    expect(drawer.get('[role="status"]').text()).toContain('Se quitó del carrito: Oud Nocturno')
    expect(document.activeElement).toBe(title.element)

    await drawer.trigger('cancel')
    expect(drawer.attributes('open')).toBeUndefined()
    expect(document.activeElement).toBe(trigger)
    wrapper.unmount()
  })
})

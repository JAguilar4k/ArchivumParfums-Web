import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { fakeApi, json, problem } from '@/api/__tests__/fakeApi'
import type { components } from '@/api/schema'
import { PENDING_PAYMENT_KEY, POLL_INTERVAL_MS, readPendingPayment } from '@/features/orders/pendingPayment'
import { paymentOf } from '@/features/orders/__tests__/fixtures'
import { accountOf, tokenResponse } from '@/features/session/__tests__/accounts'
import { cleanUp, open, plain, profile, STORE } from '@/features/storefront/__tests__/fixtures'
import { leaveTo } from '@/shared/navigation'

vi.mock('@/shared/navigation', async (original) => ({
  ...await original<typeof import('@/shared/navigation')>(),
  leaveTo: vi.fn(() => true),
}))

afterEach(() => {
  cleanUp()
  vi.clearAllMocks()
  vi.useRealTimers()
})

const storePacks = `/tiendas/${STORE}/paquetes`
const myPacks = '/cuenta/paquetes-comprados'
const plan: components['schemas']['PublicPackPlan'] = {
  id: 'oferta-1',
  nombre: 'Cinco decants',
  cantidad_decants: 5,
  ml_por_decant: 5,
  precio: 30000,
  vigencia_dias: 180,
  precio_maximo_por_ml: 2200,
}
const pack: components['schemas']['CustomerPack'] = {
  id: 'paquete-comprado-1',
  tienda: { id: 'tienda-1', nombre: profile.nombre, slug: STORE },
  oferta: { id: plan.id, nombre: plan.nombre },
  decants_totales: 5,
  decants_restantes: 3,
  ml_por_decant: 5,
  estado: 'activo',
  vence_en: '2027-06-01T12:00:00-06:00',
}
const purchase: components['schemas']['PurchasedPackResource'] = {
  id: pack.id,
  paquete_id: pack.oferta.id,
  estado: 'pendiente_de_pago',
  decants_totales: 5,
  decants_restantes: 5,
  ml_por_decant: 5,
  precio_maximo_por_ml: plan.precio_maximo_por_ml,
  vence_en: pack.vence_en,
  pago: null,
}
const purchasePath = `POST ${storePacks}/${plan.id}/compra`
const publicRoutes = {
  [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
  [`GET ${storePacks}`]: () => json(200, { data: [plan] }),
}

describe('decant packs', () => {
  it('shows the public offer and returns to it after sign-in', async () => {
    const account = accountOf('cliente')
    const { requests } = fakeApi({
      ...publicRoutes,
      'POST /sesiones': () => tokenResponse('1|prueba', new Date(Date.now() + 3_600_000).toISOString()),
      'GET /cuenta': () => json(200, { data: account }),
    })
    const { wrapper, router } = await open(storePacks)
    const facts = plain(wrapper.get('main .facts').text())
    expect(facts).toContain('Decants incluidos5')
    expect(facts).toContain('Contenido por decant5 ml')
    expect(facts).toContain('Precio₡30 000')
    expect(facts).toContain('Vigencia180 días')
    expect(facts).toContain('Tope de precio por mililitro₡2 200')
    expect(wrapper.find('main fieldset').exists()).toBe(false)

    await wrapper.get('main a[href^="/iniciar-sesion"]').trigger('click')
    await vi.waitFor(() => expect(wrapper.find('main form').exists()).toBe(true))
    await wrapper.get('#correo').setValue('cliente@example.test')
    await wrapper.get('#contrasena').setValue('Contraseña ficticia')
    await wrapper.get('main form').trigger('submit')
    await vi.waitFor(() => expect(wrapper.find('main fieldset').exists()).toBe(true))

    expect(router.currentRoute.value.fullPath).toBe(`${storePacks}#paquete-${plan.id}`)
    expect(document.activeElement).toBe(wrapper.get(`#paquete-${plan.id}`).element)
    expect(requests.some(({ url }) => url.endsWith('/compra'))).toBe(false)
  })

  it('reuses the UUID after a network error and starts a fresh attempt after a definite rejection', async () => {
    let attempts = 0
    const { requests } = fakeApi({
      ...publicRoutes,
      [purchasePath]: () => {
        attempts++
        if (attempts === 1) throw new TypeError('Failed to fetch')
        if (attempts === 2) return problem(409, 'conflicto', 'No se pudo iniciar la compra.')
        return json(202, { data: purchase })
      },
      [`GET ${myPacks}`]: () => json(200, { data: [{ ...pack, estado: 'pendiente_de_pago' }] }),
    })
    const { wrapper, router } = await open(storePacks, 'cliente')
    await wrapper.get('main input[value="sinpe"]').setValue(true)
    const buy = wrapper.get('main .pay-order > button')

    await buy.trigger('click')
    await flushPromises()
    expect(wrapper.get('main .problem-notice').text()).toContain('Revisa tu conexión e intenta de nuevo.')
    await buy.trigger('click')
    await flushPromises()
    expect(wrapper.get('main .problem-notice').text()).toBe('No se pudo iniciar la compra.')
    await buy.trigger('click')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('payment-processing'))

    const posts = requests.filter(({ url }) => url.endsWith('/compra'))
    const keys = posts.map(({ headers }) => headers.get('Idempotency-Key'))
    expect(keys).toHaveLength(3)
    expect(keys[0]).toMatch(/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i)
    expect(keys[1]).toBe(keys[0])
    expect(keys[2]).toMatch(/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i)
    expect(keys[2]).not.toBe(keys[1])
    for (const post of posts) {
      expect(await post.json()).toEqual({ medio: 'sinpe_movil', pasarela: 'onvo' })
    }
    expect(readPendingPayment()).toEqual({ packId: pack.id })
  })

  it('preselects PayPal, announces the API amount in dollars and waits for the customer to continue', async () => {
    const checkout = 'https://www.sandbox.paypal.com/checkoutnow?token=prueba'
    const payment = paymentOf({ monto: plan.precio, moneda_cobrada: 'USD', monto_cobrado: 5882, url_pago: checkout })
    fakeApi({
      ...publicRoutes,
      [`GET /tiendas/${STORE}`]: () => json(200, { data: { ...profile, pasarela_por_defecto: 'paypal' } }),
      [purchasePath]: () => json(201, { data: { ...purchase, pago: payment } }),
    })
    const { wrapper } = await open(storePacks, 'cliente')
    expect(wrapper.get<HTMLInputElement>('main input:checked').element.value).toBe('paypal')
    await wrapper.get('main .pay-order > button').trigger('click')
    await flushPromises()

    const notice = wrapper.get('main .pay-order__foreign')
    expect(plain(notice.text())).toContain('USD 58,82 por ₡30 000')
    expect(document.activeElement).toBe(notice.get('button').element)
    expect(leaveTo).not.toHaveBeenCalled()
    await notice.get('button').trigger('click')
    expect(leaveTo).toHaveBeenCalledWith(checkout)
  })

  it('waits for the purchased pack to be active in the account even if the payment says confirmed', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    let state = 'pendiente_de_pago'
    const payment = paymentOf({ estado: 'confirmado' })
    const { requests } = fakeApi({
      ...publicRoutes,
      [purchasePath]: () => json(201, { data: { ...purchase, estado: 'activo', pago: payment } }),
      [`GET ${myPacks}`]: () => json(200, { data: [{ ...pack, estado: state }, { ...pack, id: 'otro-paquete' }] }),
      [`GET /cuenta/pagos/${payment.id}`]: () => json(200, { data: payment }),
    })
    const { wrapper, router } = await open(storePacks, 'cliente')
    await wrapper.get('main .pay-order > button').trigger('click')
    await flushPromises()
    // The first navigation imports the processing view on demand.
    await vi.waitFor(() => expect(wrapper.find('.payment-processing__status').exists()).toBe(true))
    expect(router.currentRoute.value.name).toBe('payment-processing')
    expect(wrapper.get('main h1').text()).toBe('Pago del paquete')
    expect(wrapper.get('.payment-processing__status').text()).toBe('Procesando tu pago…')
    expect(readPendingPayment()).toEqual({ packId: pack.id, paymentId: payment.id })

    state = 'activo'
    await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS)
    await flushPromises()
    expect(wrapper.get('.payment-processing__status').text()).toBe('Pago confirmado. Tu paquete está activo.')
    expect(wrapper.get('main a').attributes('href')).toBe(myPacks)
    expect(sessionStorage.getItem(PENDING_PAYMENT_KEY)).toBeNull()
    expect(requests.some(({ url }) => url.includes('/cuenta/pedidos'))).toBe(false)
  })

  it('shows balances, expiry and every pack state in the account', async () => {
    fakeApi({
      [`GET ${myPacks}`]: () => json(200, { data: [
        pack,
        { ...pack, id: 'agotado', estado: 'agotado', decants_restantes: 0 },
        { ...pack, id: 'vencido', estado: 'vencido' },
        { ...pack, id: 'pendiente', estado: 'pendiente_de_pago' },
      ] }),
    })
    const { wrapper } = await open(myPacks, 'cliente')
    const cards = wrapper.findAll('main .card')
    expect(cards).toHaveLength(4)
    expect(cards.map((card) => card.findAll('dd')[1]?.text())).toEqual(['Activo', 'Agotado', 'Vencido', 'Pendiente de pago'])
    expect(cards[0]?.text()).toContain('Decants restantes3 de 5')
    expect(cards[1]?.text()).toContain('Decants restantes0 de 5')
    expect(cards[0]?.get('time').attributes('datetime')).toBe(pack.vence_en)
  })
})

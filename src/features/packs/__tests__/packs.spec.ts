import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { fakeApi, json, pendingResponse, problem } from '@/api/__tests__/fakeApi'
import type { components } from '@/api/schema'
import { useCartStore } from '@/features/cart/store'
import { PENDING_PAYMENT_KEY, POLL_INTERVAL_MS, readPendingPayment } from '@/features/orders/pendingPayment'
import { paymentOf } from '@/features/orders/__tests__/fixtures'
import { accountOf, tokenResponse } from '@/features/session/__tests__/accounts'
import { cleanUp, open, page, plain, profile, showcasePerfume, STORE } from '@/features/storefront/__tests__/fixtures'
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
  precio_maximo_por_ml: plan.precio_maximo_por_ml,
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
const perfumesPath = `/tiendas/${STORE}/perfumes`

function perfumeWithDecant(id: string, name: string, bottlePrice: number, ml = 5) {
  return {
    ...showcasePerfume(id, name, [[100, bottlePrice]]),
    foto_url: `https://archivum.test/${id}.jpg`,
    notas: { salida: [], corazon: [], fondo: [] },
    decants: [{ botella_id: `b-${id}`, presentacion_ml: 100, ml, precio: 11100 }],
  }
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
    expect(readPendingPayment()).toEqual({ packId: pack.id, gateway: 'onvo' })
  })

  it('announces payment preparation and submits one purchase for a double click', async () => {
    const reply = pendingResponse()
    const { requests } = fakeApi({
      ...publicRoutes,
      [purchasePath]: () => reply.promise,
    })
    const { wrapper } = await open(storePacks, 'cliente')
    await wrapper.get('input[value="paypal"]').setValue(true)
    const buy = wrapper.get('.pay-order > button')
    await buy.trigger('click')
    await buy.trigger('click')

    expect(requests.filter(({ method }) => method === 'POST')).toHaveLength(1)
    expect(buy.attributes('aria-disabled')).toBe('true')
    expect(buy.attributes('aria-busy')).toBe('true')
    expect(wrapper.get('.pay-order [role="status"]').text()).toBe('Preparando el pago con PayPal…')

    reply.respond(json(201, { data: { ...purchase, pago: paymentOf({ estado: 'fallido', pasarela: 'paypal', url_pago: null }) } }))
    await flushPromises()
    expect(buy.attributes('aria-disabled')).toBeUndefined()
    expect(wrapper.get('.pay-order [role="alert"]').text()).toBe('PayPal no aceptó este cobro. Intenta de nuevo o prueba con otro método.')
    expect(readPendingPayment()).toBeNull()
  })

  it.each([
    ['vencido', 'El intento de pago con ONVO venció. Intenta de nuevo o elige otro método.'],
    ['pendiente', 'ONVO no devolvió un enlace para pagar. Intenta de nuevo o elige otro método.'],
  ] as const)('keeps the pack purchase open for a %s attempt without a checkout', async (estado, message) => {
    const { requests } = fakeApi({
      ...publicRoutes,
      [purchasePath]: () => json(201, { data: { ...purchase, pago: paymentOf({ estado, url_pago: null }) } }),
    })
    const { wrapper, router } = await open(storePacks, 'cliente')
    const buy = wrapper.get('.pay-order > button')
    await buy.trigger('click')
    await flushPromises()
    expect(wrapper.get('.pay-order [role="alert"]').text()).toBe(message)
    expect(router.currentRoute.value.path).toBe(storePacks)
    expect(buy.attributes('aria-disabled')).toBeUndefined()
    expect(readPendingPayment()).toBeNull()
    expect(leaveTo).not.toHaveBeenCalled()

    await buy.trigger('click')
    await flushPromises()
    const keys = requests.filter(({ method }) => method === 'POST').map(({ headers }) => headers.get('Idempotency-Key'))
    expect(keys).toHaveLength(2)
    expect(keys[0] === keys[1]).toBe(estado === 'pendiente')
  })

  it('preselects PayPal, announces the API amount in dollars and waits for the customer to continue', async () => {
    const checkout = 'https://www.sandbox.paypal.com/checkoutnow?token=prueba'
    const payment = paymentOf({ pasarela: 'paypal', monto: plan.precio, moneda_cobrada: 'USD', monto_cobrado: 5882, url_pago: checkout })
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
    expect(readPendingPayment()).toEqual({ packId: pack.id, paymentId: payment.id, gateway: 'onvo' })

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
    expect(wrapper.findAll('main .card button[aria-expanded]')).toHaveLength(1)
    await cards[0]?.get('button[aria-expanded]').trigger('click')
    expect(cards[0]?.find('.pack-catalog').exists()).toBe(true)
  })

  it('previews matching decants and uses the cap from the purchase to select redemptions across pages', async () => {
    const atCap = perfumeWithDecant('p-1', 'Cedro', 220000)
    const tooExpensive = perfumeWithDecant('p-2', 'Oud', 220001)
    const wrongSize = perfumeWithDecant('p-3', 'Sándalo', 100000, 2)
    const later = perfumeWithDecant('p-4', 'Lavanda', 150000)
    const { requests } = fakeApi({
      ...publicRoutes,
      [`GET ${perfumesPath}`]: (request) => {
        const query = new URL(request.url).searchParams
        if (query.get('pagina') === '2') return json(200, page([later], 2, 2))
        return json(200, page([atCap, tooExpensive, wrongSize], 1, 2))
      },
      ...Object.fromEntries([atCap, tooExpensive, wrongSize, later].map((perfume) => [
        `GET ${perfumesPath}/${perfume.id}`, () => json(200, { data: perfume }),
      ])),
      [purchasePath]: () => json(201, { data: purchase }),
      [`GET ${myPacks}`]: () => json(200, { data: [{ ...pack, decants_restantes: 2 }] }),
    })
    const { wrapper, router } = await open(storePacks, 'cliente')
    const preview = wrapper.get<HTMLDetailsElement>('.pack-preview')
    preview.element.open = true
    await preview.trigger('toggle')
    await flushPromises()
    expect(preview.findAll('.perfume-card--compact strong').map((name) => name.text())).toEqual([atCap.nombre])
    expect(preview.get('img').attributes('src')).toBe(atCap.foto_url)
    expect(preview.find('input').exists()).toBe(false)

    await wrapper.get('main .pay-order > button').trigger('click')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('payment-processing'))
    await router.push(myPacks)
    await flushPromises()
    const cart = useCartStore()
    expect(cart.addPackDecants(STORE, pack.id, 2, [{
      perfumeId: later.id, perfume: later.nombre, bottleId: later.decants[0]!.botella_id, ml: 5, price: 11100,
    }])).toBe(true)

    await wrapper.get('main .card button[aria-expanded="false"]').trigger('click')
    await flushPromises()
    const catalog = wrapper.get('.pack-catalog')
    expect(catalog.findAll('input')).toHaveLength(1)
    expect(catalog.text()).toContain('0 de 1 seleccionados')
    await catalog.get('input').setValue(true)
    const pageButtons = catalog.get('[aria-label="Páginas de perfumes canjeables"]').findAll('button')
    await pageButtons[1]?.trigger('click')
    await flushPromises()

    expect(catalog.get('label').text()).toContain(later.nombre)
    expect(catalog.get('input').attributes('disabled')).toBeDefined()
    expect(catalog.text()).toContain('1 de 1 seleccionados')
    await catalog.get('.form-actions > button:not(.button--secondary)').trigger('click')
    expect(catalog.text()).toContain('Agregaste un canje al carrito.')
    expect(catalog.text()).toContain('Ya elegiste todos los decants')
    expect(catalog.get('a').attributes('href')).toBe(`/tiendas/${STORE}/carrito`)
    expect(cart.orderLines(STORE)).toEqual([
      { botella_id: later.decants[0]!.botella_id, ml: 5, paquete_id: pack.id },
      { botella_id: atCap.decants[0]!.botella_id, ml: 5, paquete_id: pack.id },
    ])
    const queries = requests.map(({ url }) => new URL(url).searchParams)
    expect(queries.filter((query) => query.has('pagina')).map((query) => [
      query.get('pagina'), query.get('por_pagina'), query.get('con_decants'),
    ])).toEqual([['1', '6', 'true'], ['1', '6', 'true'], ['2', '6', 'true']])
  })
})

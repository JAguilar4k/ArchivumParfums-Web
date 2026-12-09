import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'

import { fakeApi, json, problem } from '@/api/__tests__/fakeApi'
import { cleanUp, open, page, plain, profile, STORE } from '@/features/storefront/__tests__/fixtures'
import { leaveTo } from '@/shared/navigation'
import { rememberOrderStore } from '../orderStore'
import { PENDING_PAYMENT_KEY } from '../pendingPayment'
import { ORDER_ID, PAYMENT_ID, orderOf, paymentOf } from './fixtures'

vi.mock('@/shared/navigation', () => ({ leaveTo: vi.fn(() => true) }))

afterEach(() => {
  cleanUp()
  vi.mocked(leaveTo).mockClear()
})

const ORDER_PATH = `/cuenta/pedidos/${ORDER_ID}`
const PROFILE_PATH = `GET /tiendas/${STORE}`

describe('an order', () => {
  it('shows an order with nothing to charge now as confirmed, without going to the gateway', async () => {
    fakeApi({
      [`GET ${ORDER_PATH}`]: () =>
        json(200, { data: orderOf({ estado: 'confirmado', subtotal: 9500, por_cobrar_ahora: 0, saldo: 9500 }) }),
    })

    const { wrapper } = await open(ORDER_PATH, 'cliente')

    expect(wrapper.get('.order-summary__status').text()).toBe('Confirmado')
    expect(wrapper.get('.order-view__free').text()).toBe('No hay nada que cobrar ahora: el pedido quedó confirmado.')
    expect(wrapper.find('.pay-order').exists()).toBe(false)
  })

  it('shows the state of each line while the order goes on', async () => {
    fakeApi({ [`GET ${ORDER_PATH}`]: () => json(200, { data: orderOf() }) })

    const { wrapper } = await open(ORDER_PATH, 'cliente')

    expect(wrapper.findAll('.order-summary__lines li').map((line) => plain(line.text()))).toEqual([
      'Oud Nocturno · 1 botella de 100 ml · ₡125 000 cada una · Pendiente',
      'Oud Nocturno · decant de 5 ml · ₡9 500 · Reservada',
    ])
  })

  it('leaves out the states of the lines once the order is cancelled, because none of them goes on', async () => {
    fakeApi({
      [`GET ${ORDER_PATH}`]: () =>
        json(200, { data: orderOf({ estado: 'cancelado', cancelado_en: '2026-11-15T18:05:00-06:00' }) }),
    })

    const { wrapper } = await open(ORDER_PATH, 'cliente')

    // The API keeps "pendiente" and "reservada" in the lines of a cancelled order.
    expect(wrapper.get('.order-summary__status').text()).toBe('Cancelado')
    expect(wrapper.findAll('.order-summary__lines li').map((line) => plain(line.text()))).toEqual([
      'Oud Nocturno · 1 botella de 100 ml · ₡125 000 cada una',
      'Oud Nocturno · decant de 5 ml · ₡9 500',
    ])
  })

  it('sends one payment request for a double click on "Pagar" and goes to the checkout', async () => {
    let answer: (response: Response) => void = () => {}
    const { requests } = fakeApi({
      [PROFILE_PATH]: () => json(200, { data: profile }),
      [`GET ${ORDER_PATH}`]: () => json(200, { data: orderOf() }),
      [`POST ${ORDER_PATH}/pagos`]: () => new Promise<Response>((resolve) => (answer = resolve)),
    })
    const { wrapper } = await open(ORDER_PATH, 'cliente')
    const button = wrapper.get('.pay-order > button')

    expect(plain(button.text())).toBe('Pagar ₡72 000 con tarjeta')

    await button.trigger('click')
    await button.trigger('click')
    await flushPromises()

    expect(requests.filter((request) => request.method === 'POST')).toHaveLength(1)
    // aria-disabled and not disabled: the button keeps the focus while it waits.
    expect(button.attributes('aria-disabled')).toBe('true')
    expect(button.attributes('aria-busy')).toBe('true')
    expect(wrapper.get('.pay-order [role="status"]').text()).toBe('Preparando el pago con ONVO…')

    answer(json(201, { data: paymentOf() }))
    await flushPromises()

    expect(leaveTo).toHaveBeenCalledExactlyOnceWith('https://checkout.onvopay.com/pay/cs_test_123')
    expect(JSON.parse(sessionStorage.getItem(PENDING_PAYMENT_KEY) ?? 'null')).toEqual({
      orderId: ORDER_ID, paidBefore: 0, paymentId: PAYMENT_ID, gateway: 'onvo',
    })
  })

  it.each([
    ['card', 'tarjeta', 'tarjeta', 'onvo', 'ONVO'],
    ['sinpe', 'SINPE Móvil', 'sinpe_movil', 'onvo', 'ONVO'],
    ['paypal', 'PayPal', 'tarjeta', 'paypal', 'PayPal'],
  ] as const)('sends the %s method and describes the checkout', async (id, label, medio, pasarela, gateway) => {
    const { requests } = fakeApi({
      [PROFILE_PATH]: () => json(200, { data: profile }),
      [`GET ${ORDER_PATH}`]: () => json(200, { data: orderOf() }),
      [`POST ${ORDER_PATH}/pagos`]: () => json(201, { data: paymentOf({ medio, pasarela }) }),
    })
    const { wrapper } = await open(ORDER_PATH, 'cliente')
    const method = wrapper.get<HTMLInputElement>(`input[type="radio"][value="${id}"]`)
    const button = wrapper.get('.pay-order > button')
    await method.setValue(true)

    expect(method.element.checked).toBe(true)
    expect(plain(button.text())).toBe(`Pagar ₡72 000 con ${label}`)
    expect(wrapper.get(`#${button.attributes('aria-describedby')}`).text()).toContain(`página segura de ${gateway}`)

    await button.trigger('click')
    await flushPromises()

    const paymentRequest = requests.find((request) => request.method === 'POST')
    expect(await paymentRequest?.json()).toEqual({ medio, pasarela })
  })

  it.each([['onvo', 'card'], ['paypal', 'paypal']] as const)(
    'preselects the %s default of the store that sold the order', async (gateway, selected) => {
      const order = orderOf({ tienda: { id: 't-2', nombre: 'Esencias del Norte' } })
      const slug = 'esencias-del-norte'
      rememberOrderStore(order.tienda, slug)
      fakeApi({
        [PROFILE_PATH]: () => json(200, { data: { ...profile, pasarela_por_defecto: gateway === 'onvo' ? 'paypal' : 'onvo' } }),
        [`GET /tiendas/${slug}`]: () => json(200, { data: { ...profile, slug, nombre: order.tienda.nombre, pasarela_por_defecto: gateway } }),
        [`GET ${ORDER_PATH}`]: () => json(200, { data: order }),
      })

      const { wrapper } = await open(ORDER_PATH, 'cliente')

      expect(wrapper.get<HTMLInputElement>('.pay-order input:checked').element.value).toBe(selected)
    },
  )

  it('lets the browser handle keyboard navigation within a named radio group', async () => {
    fakeApi({
      [PROFILE_PATH]: () => json(200, { data: profile }),
      [`GET ${ORDER_PATH}`]: () => json(200, { data: orderOf() }),
    })
    const { wrapper } = await open(ORDER_PATH, 'cliente')
    const group = wrapper.get('.pay-order fieldset')
    const radios = group.findAll<HTMLInputElement>('input[type="radio"]')
    const active = group.get<HTMLInputElement>('input:checked').element

    expect(group.get('legend').text()).toBe('Métodos de pago')
    expect(radios).toHaveLength(3)
    expect(new Set(radios.map(({ element }) => element.name)).size).toBe(1)
    expect(radios.map(({ element }) => element.tabIndex)).toEqual([0, 0, 0])
    active.focus()
    expect(document.activeElement).toBe(active)
    expect(active.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }))).toBe(true)
  })

  it('shows the amount in dollars of PayPal before going to the checkout', async () => {
    fakeApi({
      [PROFILE_PATH]: () => json(200, { data: { ...profile, pasarela_por_defecto: 'paypal' } }),
      [`GET ${ORDER_PATH}`]: () => json(200, { data: orderOf() }),
      [`POST ${ORDER_PATH}/pagos`]: () =>
        json(201, {
          data: paymentOf({
            pasarela: 'paypal',
            moneda_cobrada: 'USD',
            monto_cobrado: 14118,
            url_pago: 'https://www.sandbox.paypal.com/checkoutnow?token=5O190127TN364715T',
          }),
        }),
    })
    const { wrapper } = await open(ORDER_PATH, 'cliente')

    expect(wrapper.get<HTMLInputElement>('.pay-order input:checked').element.value).toBe('paypal')
    expect(plain(wrapper.get('.pay-order > .field-hint').text())).toContain('Son aproximadamente USD 161,51, a ₡445,79 por dólar.')
    await wrapper.get('.pay-order > button').trigger('click')
    await flushPromises()

    expect(plain(wrapper.get('.pay-order__foreign').text())).toContain('se te cobrarán USD 141,18 por ₡72 000')
    expect(document.activeElement).toBe(wrapper.get('.pay-order__foreign button').element)
    expect(wrapper.get('.pay-order > button').attributes('aria-disabled')).toBe('true')
    expect(leaveTo).not.toHaveBeenCalled()

    await wrapper.get('.pay-order__foreign button').trigger('click')

    expect(leaveTo).toHaveBeenCalledWith('https://www.sandbox.paypal.com/checkoutnow?token=5O190127TN364715T')
  })

  it('lets the customer choose another method after seeing the amount in dollars', async () => {
    fakeApi({
      [PROFILE_PATH]: () => json(200, { data: { ...profile, pasarela_por_defecto: 'paypal' } }),
      [`GET ${ORDER_PATH}`]: () => json(200, { data: orderOf() }),
      [`POST ${ORDER_PATH}/pagos`]: () =>
        json(201, { data: paymentOf({ pasarela: 'paypal', moneda_cobrada: 'USD', monto_cobrado: 14118 }) }),
    })
    const { wrapper } = await open(ORDER_PATH, 'cliente')
    await wrapper.get('.pay-order > button').trigger('click')
    await flushPromises()
    expect(wrapper.find('.pay-order__foreign').exists()).toBe(true)

    await wrapper.get('input[value="card"]').setValue(true)

    expect(wrapper.find('.pay-order__foreign').exists()).toBe(false)
    expect(plain(wrapper.get('.pay-order > button').text())).toBe('Pagar ₡72 000 con tarjeta')
  })

  it('keeps the order open and warns when the API returns a payment from another gateway', async () => {
    fakeApi({
      [PROFILE_PATH]: () => json(200, { data: profile }),
      [`GET ${ORDER_PATH}`]: () => json(200, { data: orderOf() }),
      [`POST ${ORDER_PATH}/pagos`]: () => json(200, { data: paymentOf() }),
    })
    const { wrapper, router } = await open(ORDER_PATH, 'cliente')
    await wrapper.get('input[value="paypal"]').setValue(true)
    await wrapper.get('.pay-order > button').trigger('click')
    await flushPromises()

    expect(leaveTo).not.toHaveBeenCalled()
    expect(router.currentRoute.value.path).toBe(ORDER_PATH)
    expect(wrapper.get('.pay-order [role="status"]').text()).toBe(
      'Hay un pago anterior por verificar. Intenta de nuevo en unos minutos.',
    )
    expect(wrapper.get('.pay-order > button').attributes('aria-disabled')).toBeUndefined()
    expect(sessionStorage.getItem(PENDING_PAYMENT_KEY)).toBeNull()
  })

  it('goes to processing if the returned payment for the chosen gateway was already confirmed', async () => {
    let charged = false
    fakeApi({
      [PROFILE_PATH]: () => json(200, { data: profile }),
      [`GET ${ORDER_PATH}`]: () => json(200, { data: orderOf(charged ? { estado: 'confirmado', pagado: 72000 } : {}) }),
      [`POST ${ORDER_PATH}/pagos`]: () => {
        charged = true
        return json(200, { data: paymentOf({ estado: 'confirmado', pasarela: 'paypal' }) })
      },
    })
    const { wrapper, router } = await open(ORDER_PATH, 'cliente')
    await wrapper.get('input[value="paypal"]').setValue(true)
    await wrapper.get('.pay-order > button').trigger('click')

    // The route loads its view on demand.
    await vi.waitFor(() => {
      expect(router.currentRoute.value.name).toBe('payment-processing')
      expect(wrapper.get('.payment-processing__status').text()).toBe('Pago confirmado.')
    })
    expect(leaveTo).not.toHaveBeenCalled()
  })

  it.each([
    ['fallido', 'ONVO no aceptó este cobro. Prueba con otro método o con un pedido más pequeño.'],
    ['vencido', 'El intento de pago con ONVO venció. Intenta de nuevo o elige otro método.'],
    ['pendiente', 'ONVO no devolvió un enlace para pagar. Intenta de nuevo o elige otro método.'],
  ] as const)('keeps the order open when payment creation returns %s without a checkout', async (estado, message) => {
    const { requests } = fakeApi({
      [PROFILE_PATH]: () => json(200, { data: profile }),
      [`GET ${ORDER_PATH}`]: () => json(200, { data: orderOf() }),
      [`POST ${ORDER_PATH}/pagos`]: () => json(201, { data: paymentOf({ estado, url_pago: null }) }),
    })
    const { wrapper, router } = await open(ORDER_PATH, 'cliente')
    const pay = wrapper.get('.pay-order > button')
    await pay.trigger('click')
    await flushPromises()

    expect(wrapper.get('.pay-order [role="alert"]').text()).toBe(message)
    expect(router.currentRoute.value.path).toBe(ORDER_PATH)
    expect(pay.attributes('aria-disabled')).toBeUndefined()
    expect(pay.attributes('aria-busy')).toBe('false')
    expect(sessionStorage.getItem(PENDING_PAYMENT_KEY)).toBeNull()
    expect(leaveTo).not.toHaveBeenCalled()

    await pay.trigger('click')
    await flushPromises()
    expect(requests.filter(({ method }) => method === 'POST')).toHaveLength(2)
    await wrapper.get('input[value="paypal"]').setValue(true)
    expect(wrapper.find('.pay-order [role="alert"]').exists()).toBe(false)
  })

  it('checks the status when the API is still verifying a pending charge without a checkout', async () => {
    const payment = paymentOf({ estado: 'pendiente', url_pago: null, consulta_pendiente: true })
    fakeApi({
      [PROFILE_PATH]: () => json(200, { data: profile }),
      [`GET ${ORDER_PATH}`]: () => json(200, { data: orderOf() }),
      [`POST ${ORDER_PATH}/pagos`]: () => json(202, { data: payment }),
      [`GET /cuenta/pagos/${payment.id}`]: () => json(202, { data: payment }),
    })
    const { wrapper, router } = await open(ORDER_PATH, 'cliente')
    await wrapper.get('.pay-order > button').trigger('click')

    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('payment-processing'))
    expect(wrapper.get('.payment-processing__status').text()).toBe('Procesando tu pago…')
    expect(leaveTo).not.toHaveBeenCalled()
  })

  it('keeps a rejected balance payment on the order with the gateway in the alert', async () => {
    fakeApi({
      [PROFILE_PATH]: () => json(200, { data: { ...profile, pasarela_por_defecto: 'paypal' } }),
      [`GET ${ORDER_PATH}`]: () => json(200, { data: orderOf({ estado: 'listo', pagado: 72000, saldo: 62500 }) }),
      [`POST ${ORDER_PATH}/pagos`]: () => json(201, {
        data: paymentOf({ proposito: 'saldo', pasarela: 'paypal', estado: 'fallido', url_pago: null }),
      }),
    })
    const { wrapper, router } = await open(ORDER_PATH, 'cliente')
    const pay = wrapper.get('.pay-order > button')
    expect(plain(pay.text())).toBe('Pagar ₡62 500 con PayPal')
    await pay.trigger('click')
    await flushPromises()

    expect(wrapper.get('.pay-order [role="alert"]').text()).toBe(
      'PayPal no aceptó este cobro. Prueba con otro método o con un pedido más pequeño.',
    )
    expect(router.currentRoute.value.path).toBe(ORDER_PATH)
    expect(pay.attributes('aria-disabled')).toBeUndefined()
  })

  it('shows why the API refuses the payment and lets the customer try again', async () => {
    fakeApi({
      [`GET ${ORDER_PATH}`]: () => json(200, { data: orderOf() }),
      [`POST ${ORDER_PATH}/pagos`]: () => problem(409, 'conflicto', 'El pedido no admite ese pago.'),
    })
    const { wrapper } = await open(ORDER_PATH, 'cliente')

    await wrapper.get('.pay-order > button').trigger('click')
    await flushPromises()

    expect(wrapper.get('.pay-order .problem-notice').text()).toBe('El pedido no admite ese pago.')
    expect(wrapper.get('.pay-order > button').attributes('aria-disabled')).toBeUndefined()
    expect(leaveTo).not.toHaveBeenCalled()
  })

  it('shows "No encontrado" for an order of another account', async () => {
    fakeApi({ [`GET ${ORDER_PATH}`]: () => problem(404, 'no-encontrado', 'Ese pedido o esa línea no existe.') })

    const { wrapper } = await open(ORDER_PATH, 'cliente')

    expect(wrapper.get('.order-view h1').text()).toBe('No encontrado')
  })
})

describe('"Mis pedidos"', () => {
  it('lists each order with its status in Spanish, what is paid and the balance, and offers to pay the balance', async () => {
    const ready = orderOf({ id: 'o-2', estado: 'listo', pagado: 72000, saldo: 62500 })
    const delivered = orderOf({ id: 'o-3', estado: 'entregado', pagado: 134500, saldo: 0 })
    fakeApi({ 'GET /cuenta/pedidos': () => json(200, page([ready, delivered])) })

    const { wrapper } = await open('/cuenta/pedidos', 'cliente')
    const [first, second] = wrapper.findAll('.orders__item')

    expect(plain(first?.text() ?? '')).toContain('EstadoListo para entregarPagado₡72 000Saldo₡62 500')
    expect(plain(first?.get('#pagar-o-2').text() ?? '')).toBe('Elegir cómo pagar ₡62 500')
    expect(first?.find('.cancel-order').exists()).toBe(false)
    expect(plain(second?.text() ?? '')).toContain('EstadoEntregadoPagado₡134 500Saldo₡0')
    // Each order is named by its date and time, so two links never say the same (WCAG 2.4.9).
    expect(first?.get('h2 a').text()).toMatch(/^Pedido del /)
    expect(first?.get('#pagar-o-2').attributes('aria-labelledby')).toBe('pagar-o-2 pedido-o-2')
    expect(first?.get('#pagar-o-2').attributes('href')).toBe('/cuenta/pedidos/o-2')
    expect(second?.find('#pagar-o-3').exists()).toBe(false)
    expect(wrapper.find('input[type="radio"]').exists()).toBe(false)
  })

  it('shows what a pending order charges now, which is the amount of its "Pagar"', async () => {
    fakeApi({ 'GET /cuenta/pedidos': () => json(200, page([orderOf()])) })

    const { wrapper } = await open('/cuenta/pedidos', 'cliente')
    const item = wrapper.get('.orders__item')

    expect(plain(item.text())).toContain('EstadoPendiente de pagoPor cobrar ahora₡72 000Pagado₡0Saldo')
    expect(plain(item.get(`#pagar-${ORDER_ID}`).text())).toBe('Elegir cómo pagar ₡72 000')
  })

  it('cancels an order after the customer confirms, and reads the list again', async () => {
    let cancelled = false
    const { requests } = fakeApi({
      'GET /cuenta/pedidos': () =>
        json(200, page([orderOf(cancelled ? { estado: 'cancelado', cancelado_en: '2026-11-15T18:05:00-06:00' } : {})])),
      [`POST ${ORDER_PATH}/cancelacion`]: () => {
        cancelled = true

        return json(200, { data: orderOf({ estado: 'cancelado' }) })
      },
    })
    const { wrapper } = await open('/cuenta/pedidos', 'cliente')

    await wrapper.get('.cancel-order button').trigger('click')
    await flushPromises()
    expect(wrapper.get('.cancel-order p').text()).toContain('¿Seguro que quieres cancelar este pedido?')
    // The question takes the place of the button: the focus goes to the choice that changes nothing.
    expect(document.activeElement?.textContent?.trim()).toBe('No, mantener el pedido')

    await wrapper.get('.cancel-order button').trigger('click')
    await flushPromises()

    expect(requests.filter((request) => request.method === 'POST')).toHaveLength(1)
    expect(wrapper.get('.orders__status').text()).toBe('Cancelado')
    // A cancelled order owes nothing: its balance is not shown.
    expect(wrapper.get('.orders__item').text()).not.toContain('Saldo')
    expect(wrapper.find('.cancel-order').exists()).toBe(false)
    expect(wrapper.get('.orders-view .results-summary').text()).toBe('Se canceló el pedido.')
    expect(document.activeElement).toBe(wrapper.get('.orders-view h1').element)
  })

  it('keeps the order when the customer says no, and gives the focus back to "Cancelar el pedido"', async () => {
    const { requests } = fakeApi({ 'GET /cuenta/pedidos': () => json(200, page([orderOf()])) })
    const { wrapper } = await open('/cuenta/pedidos', 'cliente')

    await wrapper.get('.cancel-order button').trigger('click')
    await flushPromises()
    await wrapper.findAll('.cancel-order button')[1]?.trigger('click')
    await flushPromises()

    expect(requests.filter((request) => request.method === 'POST')).toHaveLength(0)
    expect(document.activeElement?.textContent?.trim()).toBe('Cancelar el pedido')
  })

  it('says so when there are no orders yet', async () => {
    fakeApi({ 'GET /cuenta/pedidos': () => json(200, page([])) })

    const { wrapper } = await open('/cuenta/pedidos', 'cliente')

    expect(wrapper.get('.empty-state p').text()).toBe('Todavía no tienes pedidos.')
  })

  it('sends a visitor to the sign-in and the staff to "Sin permiso"', async () => {
    fakeApi({})

    const visitor = await open('/cuenta/pedidos')
    expect(visitor.router.currentRoute.value.name).toBe('sign-in')
    cleanUp()

    const staff = await open('/cuenta/pedidos', 'dueno')
    expect(staff.router.currentRoute.value.name).toBe('forbidden')
  })
})

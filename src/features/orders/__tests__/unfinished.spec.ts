import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { fakeApi, json, problem } from '@/api/__tests__/fakeApi'
import { cleanUp, open, page, plain } from '@/features/storefront/__tests__/fixtures'
import { PENDING_PAYMENT_KEY, savePendingPayment } from '../pendingPayment'
import { ORDER_ID, PAYMENT_ID, orderOf, paymentOf } from './fixtures'

afterEach(cleanUp)

const ORDER_PATH = `/cuenta/pedidos/${ORDER_ID}`
const PAYMENT_PATH = `GET /cuenta/pagos/${PAYMENT_ID}`

describe('back from the gateway without paying', () => {
  it('says on "Mis pedidos", where the gateway sends a customer who cancels, that the payment was not completed', async () => {
    savePendingPayment({ orderId: ORDER_ID, paidBefore: 0, paymentId: PAYMENT_ID })
    fakeApi({
      'GET /cuenta/pedidos': () => json(200, page([orderOf()])),
      [`GET ${ORDER_PATH}`]: () => json(200, { data: orderOf() }),
      [PAYMENT_PATH]: () => json(200, { data: paymentOf() }),
    })

    const { wrapper } = await open('/cuenta/pedidos', 'cliente')
    const notice = wrapper.get('.unfinished-payment')

    expect(notice.attributes('role')).toBe('status')
    expect(plain(notice.text())).toContain('El pago no se completó.')
    expect(plain(notice.text())).toContain('La pasarela todavía no confirma ningún cobro de ₡72 000 para el pedido del')
    expect(plain(notice.text())).toContain('Si saliste de la página de pago sin pagar, no se te cobró nada')
    expect(notice.get('a').attributes('href')).toBe(ORDER_PATH)
    // The payment still waits: the notice stays until the gateway answers or the customer pays again.
    expect(sessionStorage.getItem(PENDING_PAYMENT_KEY)).not.toBeNull()
  })

  it('says it on the order too, where the back button of the browser returns', async () => {
    savePendingPayment({ orderId: ORDER_ID, paidBefore: 0, paymentId: PAYMENT_ID })
    fakeApi({
      [`GET ${ORDER_PATH}`]: () => json(200, { data: orderOf() }),
      [PAYMENT_PATH]: () => json(200, { data: paymentOf() }),
    })

    const { wrapper } = await open(ORDER_PATH, 'cliente')

    expect(plain(wrapper.get('.unfinished-payment').text())).toContain('El pago no se completó.')
    expect(wrapper.find('.unfinished-payment a').exists()).toBe(false)
    expect(plain(wrapper.get('.pay-order > button').text())).toBe('Pagar ₡72 000 con tarjeta')
  })

  it('says that a declined payment charged nothing and forgets it', async () => {
    savePendingPayment({ orderId: ORDER_ID, paidBefore: 0, paymentId: PAYMENT_ID })
    fakeApi({
      [`GET ${ORDER_PATH}`]: () => json(200, { data: orderOf() }),
      [PAYMENT_PATH]: () => json(200, { data: paymentOf({ estado: 'fallido' }) }),
    })

    const { wrapper } = await open(ORDER_PATH, 'cliente')

    expect(plain(wrapper.get('.unfinished-payment').text())).toBe(
      'El pago fue rechazado y no se hizo ningún cobro. Puedes intentarlo de nuevo con «Pagar».',
    )
    expect(sessionStorage.getItem(PENDING_PAYMENT_KEY)).toBeNull()
  })

  it('says that the payment was confirmed when the API credited the order', async () => {
    savePendingPayment({ orderId: ORDER_ID, paidBefore: 0, paymentId: PAYMENT_ID })
    const paid = orderOf({ estado: 'confirmado', pagado: 72000, saldo: 62500 })
    fakeApi({ [`GET ${ORDER_PATH}`]: () => json(200, { data: paid }) })

    const { wrapper } = await open(ORDER_PATH, 'cliente')

    expect(plain(wrapper.get('.unfinished-payment').text())).toBe('Pago confirmado. La tienda ya lo registró en tu pedido.')
    expect(sessionStorage.getItem(PENDING_PAYMENT_KEY)).toBeNull()
  })

  it('asks for the order only once on its own page, since the view already loaded it', async () => {
    savePendingPayment({ orderId: ORDER_ID, paidBefore: 0, paymentId: PAYMENT_ID })
    const { requests } = fakeApi({
      [`GET ${ORDER_PATH}`]: () => json(200, { data: orderOf() }),
      [PAYMENT_PATH]: () => json(200, { data: paymentOf() }),
    })

    await open(ORDER_PATH, 'cliente')

    expect(requests.filter(({ url }) => new URL(url).pathname === `/api/v1${ORDER_PATH}`)).toHaveLength(1)
  })

  it('says nothing about a refunded payment and forgets it', async () => {
    savePendingPayment({ orderId: ORDER_ID, paidBefore: 0, paymentId: PAYMENT_ID })
    fakeApi({
      [`GET ${ORDER_PATH}`]: () => json(200, { data: orderOf() }),
      [PAYMENT_PATH]: () => json(200, { data: paymentOf({ estado: 'reembolsado' }) }),
    })

    const { wrapper } = await open(ORDER_PATH, 'cliente')

    expect(wrapper.get('.unfinished-payment').text()).toBe('')
    expect(sessionStorage.getItem(PENDING_PAYMENT_KEY)).toBeNull()
  })

  it('looks again when the customer moves from another order to the one that was paid', async () => {
    const OTHER_ID = '0193b0d4-0000-7000-8000-0000000000b2'
    savePendingPayment({ orderId: ORDER_ID, paidBefore: 0, paymentId: PAYMENT_ID })
    fakeApi({
      [`GET /cuenta/pedidos/${OTHER_ID}`]: () => json(200, { data: orderOf({ id: OTHER_ID }) }),
      [`GET ${ORDER_PATH}`]: () => json(200, { data: orderOf() }),
      [PAYMENT_PATH]: () => json(200, { data: paymentOf() }),
    })

    const { wrapper, router } = await open(`/cuenta/pedidos/${OTHER_ID}`, 'cliente')
    expect(wrapper.get('.unfinished-payment').text()).toBe('')

    await router.push(ORDER_PATH)
    await flushPromises()

    expect(plain(wrapper.get('.unfinished-payment').text())).toContain('El pago no se completó.')
  })

  it('says nothing on another order, nor when no payment left this tab', async () => {
    savePendingPayment({ orderId: 'otro-pedido', paidBefore: 0, paymentId: PAYMENT_ID })
    const { requests } = fakeApi({ [`GET ${ORDER_PATH}`]: () => json(200, { data: orderOf() }) })

    const { wrapper } = await open(ORDER_PATH, 'cliente')

    expect(wrapper.get('.unfinished-payment').text()).toBe('')
    // Only the order view itself asked for the order: the notice asked nothing.
    expect(requests.filter(({ url }) => new URL(url).pathname.startsWith('/api/v1/cuenta/'))).toHaveLength(1)
  })

  it('forgets a payment whose order is gone', async () => {
    savePendingPayment({ orderId: ORDER_ID, paidBefore: 0, paymentId: PAYMENT_ID })
    fakeApi({
      'GET /cuenta/pedidos': () => json(200, page([])),
      [`GET ${ORDER_PATH}`]: () => problem(404, 'no-encontrado', 'No encontrado'),
    })

    const { wrapper } = await open('/cuenta/pedidos', 'cliente')

    expect(wrapper.get('.unfinished-payment').text()).toBe('')
    expect(sessionStorage.getItem(PENDING_PAYMENT_KEY)).toBeNull()
  })
})

describe('the deadline of an order', () => {
  it('speaks of decants only when the order holds some', async () => {
    const bottles = orderOf()
    bottles.lineas = bottles.lineas.filter((line) => line.tipo === 'botella')
    fakeApi({ [`GET ${ORDER_PATH}`]: () => json(200, { data: bottles }) })

    const { wrapper } = await open(ORDER_PATH, 'cliente')
    const deadline = plain(wrapper.get('.order-summary__deadline').text()).replace(/ +/g, ' ')

    expect(deadline).toMatch(/el pedido vence y tendrías que crearlo de nuevo\.$/)
    expect(deadline).not.toContain('decants')
  })

  it('says that the decants are freed when the order holds some', async () => {
    fakeApi({ [`GET ${ORDER_PATH}`]: () => json(200, { data: orderOf() }) })

    const { wrapper } = await open(ORDER_PATH, 'cliente')
    const deadline = plain(wrapper.get('.order-summary__deadline').text()).replace(/ +/g, ' ')

    expect(deadline).toMatch(/el pedido vence y tus decants vuelven a quedar disponibles para otras personas\.$/)
  })

  it('says that the time to pay ended and offers no payment once it passed', async () => {
    const late = orderOf({ vence_en: '2026-11-15T10:30:00-06:00' })
    fakeApi({ [`GET ${ORDER_PATH}`]: () => json(200, { data: late }) })

    const { wrapper } = await open(ORDER_PATH, 'cliente')
    const deadline = plain(wrapper.get('.order-summary__deadline').text()).replace(/ +/g, ' ')

    expect(deadline).toMatch(/^El plazo para pagar venció el 15 de noviembre de 2026/)
    expect(deadline).toMatch(/Si todavía lo quieres, crea el pedido de nuevo\.$/)
    expect(wrapper.get('.order-summary__status').text()).toBe('Vencido sin pago')
    expect(wrapper.find('.order-view__payment').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Cancelar el pedido')
    expect(wrapper.text()).not.toContain('El pago no se completó')
  })
})

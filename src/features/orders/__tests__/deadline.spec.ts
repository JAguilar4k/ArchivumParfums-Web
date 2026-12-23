import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeApi, json } from '@/api/__tests__/fakeApi'
import { cleanUp, open, page, plain, profile, STORE } from '@/features/storefront/__tests__/fixtures'
import { savePendingPayment } from '../pendingPayment'
import { ORDER_ID, PAYMENT_ID, orderOf, paymentOf } from './fixtures'

const ORDER_PATH = `/cuenta/pedidos/${ORDER_ID}`

function expiringIn(ms: number) {
  return orderOf({ vence_en: new Date(Date.now() + ms).toISOString() })
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
})

afterEach(() => {
  cleanUp()
  vi.useRealTimers()
})

async function advance(ms: number): Promise<void> {
  await vi.advanceTimersByTimeAsync(ms)
  await flushPromises()
}

describe('the time to pay of an order that ends with the page open (R25)', () => {
  it('turns the order into expired at its deadline and not before, and takes its actions away', async () => {
    const { requests } = fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`GET ${ORDER_PATH}`]: () => json(200, { data: expiringIn(60_000) }),
    })
    const { wrapper } = await open(ORDER_PATH, 'cliente')
    const asked = requests.length

    await advance(59_000)
    expect(wrapper.get('.order-summary__status').text()).toBe('Pendiente de pago')
    expect(wrapper.find('.pay-order').exists()).toBe(true)
    expect(wrapper.find('.cancel-order').exists()).toBe(true)

    wrapper.get<HTMLButtonElement>('.cancel-order button').element.focus()
    await advance(1_000)

    expect(wrapper.get('.order-summary__status').text()).toBe('Vencido sin pago')
    expect(plain(wrapper.get('.order-summary__deadline').text())).toMatch(/^El plazo para pagar venció/)
    expect(wrapper.find('.pay-order').exists()).toBe(false)
    expect(wrapper.find('.cancel-order').exists()).toBe(false)
    expect(wrapper.get('.status-message').text()).toBe('Se terminó el plazo para pagar este pedido.')
    // The button that had the focus is gone, so the focus goes to the title.
    expect(document.activeElement?.tagName).toBe('H1')
    expect(requests).toHaveLength(asked)
  })

  it('leaves the focus alone when it was not on an action', async () => {
    fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`GET ${ORDER_PATH}`]: () => json(200, { data: expiringIn(5_000) }),
    })
    const { wrapper } = await open(ORDER_PATH, 'cliente')
    const link = wrapper.get<HTMLAnchorElement>('.breadcrumbs a').element
    link.focus()

    await advance(5_000)

    expect(wrapper.get('.order-summary__status').text()).toBe('Vencido sin pago')
    expect(document.activeElement).toBe(link)
  })

  it('updates each order of the list at its own deadline', async () => {
    const soon = { ...expiringIn(10_000), id: 'o-1' }
    const later = { ...expiringIn(20_000), id: 'o-2' }
    fakeApi({ 'GET /cuenta/pedidos': () => json(200, page([soon, later])) })
    const { wrapper } = await open('/cuenta/pedidos', 'cliente')
    const states = () => wrapper.findAll('.orders__status').map((state) => state.text())

    expect(states()).toEqual(['Pendiente de pago', 'Pendiente de pago'])

    await advance(10_000)
    expect(states()).toEqual(['Vencido sin pago', 'Pendiente de pago'])
    expect(wrapper.find('#pagar-o-1').exists()).toBe(false)
    expect(wrapper.find('#pagar-o-2').exists()).toBe(true)
    expect(wrapper.findAll('.orders__item')[0]?.text()).not.toContain('Por cobrar ahora')

    await advance(10_000)
    expect(states()).toEqual(['Vencido sin pago', 'Vencido sin pago'])
  })

  it('keeps an order with a far deadline as pending, beyond the longest timer of the browser', async () => {
    fakeApi({ 'GET /cuenta/pedidos': () => json(200, page([expiringIn(60 * 86_400_000)])) })
    const { wrapper } = await open('/cuenta/pedidos', 'cliente')

    await advance(1_000)
    expect(wrapper.get('.orders__status').text()).toBe('Pendiente de pago')
    expect(vi.getTimerCount()).toBeLessThan(10)
  })

  it('does not offer to try again on "Mis pedidos" a payment whose order ran out of time', async () => {
    const late = expiringIn(-1_000)
    savePendingPayment({ orderId: ORDER_ID, paidBefore: 0, paymentId: PAYMENT_ID })
    fakeApi({
      'GET /cuenta/pedidos': () => json(200, page([late])),
      [`GET ${ORDER_PATH}`]: () => json(200, { data: late }),
      [`GET /cuenta/pagos/${PAYMENT_ID}`]: () => json(200, { data: paymentOf() }),
    })
    const { wrapper } = await open('/cuenta/pedidos', 'cliente')

    expect(wrapper.text()).not.toContain('El pago no se completó')
  })
})

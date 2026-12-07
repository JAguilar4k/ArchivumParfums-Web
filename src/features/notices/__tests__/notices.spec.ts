import { afterEach, describe, expect, it } from 'vitest'
import { flushPromises } from '@vue/test-utils'

import { fakeApi, json, problem } from '@/api/__tests__/fakeApi'
import { cleanUp, open, page, profile, STORE } from '@/features/storefront/__tests__/fixtures'

afterEach(cleanUp)

const tienda = { id: '0192f0c4-0000-7000-8000-000000000001', nombre: 'ArchivumParfums', slug: STORE }
const unread = {
  id: '0193b0d4-0000-7000-8000-000000000051',
  tipo: 'order_ready',
  titulo: 'Tu pedido está listo',
  mensaje: 'Puedes pasar por <b>tu pedido</b>.',
  tienda,
  creado_en: '2026-12-06T15:00:00+00:00',
  leido_en: null,
}
const read = { ...unread, id: '0193b0d4-0000-7000-8000-000000000052', titulo: 'Recibimos tu pedido', leido_en: '2026-12-05T15:00:00+00:00' }

describe('"Mis avisos"', () => {
  it('lists the notices with their store and tells the unread ones apart', async () => {
    fakeApi({ 'GET /cuenta/avisos': () => json(200, page([unread, read])) })
    const { wrapper } = await open('/cuenta/avisos', 'cliente')
    const cards = wrapper.findAll('.card')

    expect(wrapper.get('h1').text()).toBe('Mis avisos')
    expect(cards.map((card) => card.get('h2').text())).toEqual(['Tu pedido está listo', 'Recibimos tu pedido'])
    expect(cards[0]?.text()).toContain('ArchivumParfums')
    expect(cards.map((card) => card.text().includes('Sin leer'))).toEqual([true, false])
  })

  it('marks a notice as read when it is opened and shows its message as plain text', async () => {
    const { requests } = fakeApi({
      'GET /cuenta/avisos': () => json(200, page([unread])),
      [`POST /cuenta/avisos/${unread.id}/lectura`]: () => json(200, { data: { ...unread, leido_en: '2026-12-07T15:00:00+00:00' } }),
    })
    const { wrapper } = await open('/cuenta/avisos', 'cliente')
    const button = wrapper.get('.card button')

    await button.trigger('click')
    await flushPromises()

    expect(button.attributes('aria-expanded')).toBe('true')
    expect(wrapper.get('.notices__message').text()).toBe('Puedes pasar por <b>tu pedido</b>.')
    expect(wrapper.find('.notices__message b').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Sin leer')

    // Closing it and opening it again sends nothing more.
    await button.trigger('click')
    await button.trigger('click')
    await flushPromises()
    expect(requests.filter((request) => request.method === 'POST')).toHaveLength(1)
  })

  it('keeps a notice unread and says why when the API fails', async () => {
    fakeApi({
      'GET /cuenta/avisos': () => json(200, page([unread])),
      [`POST /cuenta/avisos/${unread.id}/lectura`]: () => problem(500, 'error-interno', 'Error'),
    })
    const { wrapper } = await open('/cuenta/avisos', 'cliente')

    await wrapper.get('.card button').trigger('click')
    await flushPromises()

    expect(wrapper.find('.problem-notice').exists()).toBe(true)
    expect(wrapper.text()).toContain('Sin leer')
  })

  it('marks every notice as read and loads the list again', async () => {
    let allRead = false
    const { requests } = fakeApi({
      'GET /cuenta/avisos': () => json(200, page([allRead ? { ...unread, leido_en: read.leido_en } : unread])),
      'POST /cuenta/avisos/lectura': () => {
        allRead = true

        return new Response(null, { status: 204 })
      },
    })
    const { wrapper } = await open('/cuenta/avisos', 'cliente')

    await wrapper.findAll('button').find((button) => button.text() === 'Marcar todos como leídos')?.trigger('click')
    await flushPromises()

    expect(wrapper.text()).not.toContain('Sin leer')
    expect(wrapper.get('[role="status"].results-summary').text()).toBe('Marcaste todos los avisos como leídos.')
    expect(requests.filter((request) => request.url.includes('/cuenta/avisos'))).toHaveLength(3)
  })

  it('filters the unread notices and keeps the filter in the pages', async () => {
    const { requests } = fakeApi({ 'GET /cuenta/avisos': () => json(200, page([unread], 1, 2)) })
    const { wrapper, router } = await open('/cuenta/avisos', 'cliente')

    await router.push('/cuenta/avisos?no_leidos=1')
    await flushPromises()

    expect(new URL(requests[requests.length - 1]?.url ?? '').searchParams.get('no_leidos')).toBe('1')
    expect(wrapper.get('.pagination a').attributes('href')).toBe('/cuenta/avisos?no_leidos=1&pagina=2')
  })

  it('belongs to the customers only', async () => {
    fakeApi({ [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }) })
    const { router, wrapper } = await open('/cuenta/avisos', 'dueno')

    expect(router.currentRoute.value.name).toBe('forbidden')
    expect(wrapper.find('a[href="/cuenta/avisos"]').exists()).toBe(false)
  })
})

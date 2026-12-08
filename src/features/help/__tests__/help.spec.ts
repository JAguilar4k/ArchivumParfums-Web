import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'

import { fakeApi, json } from '@/api/__tests__/fakeApi'
import { cleanUp, open, profile, STORE } from '@/features/storefront/__tests__/fixtures'

afterEach(cleanUp)

describe('help and glossary', () => {
  it.each([
    ['/panel/servicios', 'Servicios', 'tipos de cita'],
    ['/panel/horarios', 'Horarios', 'a qué horas atiendes'],
  ])('shows the help for %s', async (path, title, text) => {
    fakeApi({
      'GET /panel/servicios': () => json(200, { data: [] }),
      'GET /panel/horario': () => json(200, { data: { tramos: [] } }),
    })
    const { wrapper } = await open(path, 'dueno')
    await wrapper.get('main button[aria-label="Ayuda de esta pantalla"]').trigger('click')
    const drawer = wrapper.get('dialog[open]')
    expect(drawer.get('h2').text()).toBe(title)
    expect(drawer.get('.help-section-body').text()).toContain(text)
  })

  it('shows the section of a public screen and restores focus when the dialog is cancelled', async () => {
    fakeApi({})
    const { wrapper, router } = await open('/iniciar-sesion')
    const trigger = wrapper.get('.app-header button[aria-label="Ayuda de esta pantalla"]')
    await trigger.trigger('click')
    const dialog = wrapper.get('dialog[open]')
    expect(dialog.attributes('aria-modal')).toBe('true')
    expect(dialog.get('h2').text()).toBe('Tu cuenta')
    expect(document.activeElement).toBe(dialog.get('h2').element)
    const drawerText = dialog.get('.help-section-body').text()

    await dialog.trigger('cancel')
    expect(wrapper.find('dialog[open]').exists()).toBe(false)
    expect(document.activeElement).toBe(trigger.element)

    await trigger.trigger('click')
    await wrapper.get('dialog[open] a[href="/ayuda#ayuda-cuenta"]').trigger('click')
    await flushPromises()
    await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/ayuda#ayuda-cuenta'))
    expect(document.activeElement?.id).toBe('ayuda-cuenta')
    expect(wrapper.get('section[aria-labelledby="ayuda-cuenta"] .help-section-body').text()).toBe(drawerText)

    await wrapper.get('.app-header button[aria-label="Ayuda de esta pantalla"]').trigger('click')
    expect(wrapper.get('dialog[open] h2').text()).toBe('Ayuda general')
  })
  it('explains the words of perfumery that the pages use', async () => {
    fakeApi({ [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }) })

    const { wrapper } = await open('/ayuda')

    expect(wrapper.get('h1').text()).toBe('Ayuda y glosario')
    expect(document.title).toBe('Ayuda y glosario · ArchivumParfums')

    const terms = wrapper.findAll('.glossary dt').map((term) => term.attributes('id'))
    expect(terms).toEqual(
      expect.arrayContaining(['concentracion', 'decant', 'familia-olfativa', 'notas', 'ml', 'inteligencia-artificial']),
    )
    expect(wrapper.get('#ml abbr').attributes('title')).toBe('mililitros')
  })

  it('explains the orders, the payments and the states of an order', async () => {
    fakeApi({})

    const { wrapper } = await open('/ayuda')
    const terms = wrapper.findAll('.glossary dt').map((term) => term.attributes('id'))

    expect(wrapper.get('#ayuda-pedidos').text()).toBe('Pedidos y pagos')
    expect(terms).toEqual(expect.arrayContaining(['bajo-pedido', 'pasarela-de-pago', 'por-cobrar-ahora', 'saldo']))
    expect(wrapper.get('#ayuda-pedidos').element.parentElement?.textContent).toContain('Vencido sin pago')
  })

  it('explains the account of a customer and links to its creation', async () => {
    fakeApi({})

    const { wrapper } = await open('/ayuda')
    const section = wrapper.get('[aria-labelledby="ayuda-cuenta"]')

    expect(wrapper.get('#ayuda-cuenta').text()).toBe('Tu cuenta')
    expect(section.get('a').attributes('href')).toBe('/crear-cuenta')
    // The password policy is the API's (#194): the page says where the form tells what is missing, never a rule.
    expect(section.text()).toContain('el formulario indica junto al campo qué le falta')
    expect(section.text()).not.toContain('caracteres')
  })

  it('opens from the footer of a store and goes to the term that a page links', async () => {
    fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`GET /tiendas/${STORE}/perfumes`]: () => json(200, { data: [], links: {}, meta: { current_page: 1, last_page: 1, total: 0 } }),
    })
    const { wrapper, router } = await open(`/tiendas/${STORE}`)

    await wrapper.get('footer a[href="/ayuda"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('help')

    await router.push('/ayuda#decant')
    await flushPromises()
    expect(document.activeElement?.id).toBe('decant')
  })
})

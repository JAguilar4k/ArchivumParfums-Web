import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'

import { fakeApi, json, problem } from '@/api/__tests__/fakeApi'
import type { components } from '@/api/schema'
import { open, plain, profile, STORE } from '@/features/storefront/__tests__/fixtures'

afterEach(() => {
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

function recommendation(origen: 'ia' | 'reglas', razon: string): { data: components['schemas']['RecommendationResource'] } {
  return {
    data: {
      origen,
      preferencias: { notas: ['oud'], momento: 'noche', clima: null, ocasion: null, presupuesto_minimo: null, presupuesto: null },
      perfumes: [
        {
          id: 'p-1',
          marca: 'Maison Archivum',
          nombre: 'Oud Nocturno',
          familia: null,
          foto_url: null,
          razon,
          disponible_para_prueba: true,
          presentaciones: [{ ml: 50, precio_venta: 85000 }],
        },
      ],
    },
  }
}

async function ask(texto: string) {
  const opened = await open(`/tiendas/${STORE}/recomendaciones`)
  await opened.wrapper.get('#texto-recomendacion').setValue(texto)
  await opened.wrapper.get('.recommender form').trigger('submit')
  await flushPromises()

  return opened
}

describe('recommender', () => {
  it('warns next to the text that it goes to an external AI provider', async () => {
    fakeApi({ [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }) })

    const { wrapper } = await open(`/tiendas/${STORE}/recomendaciones`)

    expect(wrapper.get('h1').text()).toBe('Cuéntanos qué te gusta')
    expect(document.title).toBe('Pedir una recomendación · ArchivumParfums')
    expect(wrapper.get('#aviso-ia').text()).toContain('proveedor externo de inteligencia artificial')
    expect(wrapper.get('#pista-recomendacion').text()).toContain('Hasta 1000 caracteres.')
    expect(wrapper.get('#texto-recomendacion').attributes('aria-describedby')).toBe('pista-recomendacion aviso-ia')
  })

  it('shows the perfumes of the AI with their reason as plain text and a link to the detail', async () => {
    const { requests } = fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`POST /tiendas/${STORE}/recomendaciones`]: () =>
        json(200, recommendation('ia', 'Tiene oud y es ideal <img src=x onerror=alert(1)> para la noche.')),
    })

    const { wrapper } = await ask('Algo con oud para la noche')

    expect(await requests[requests.length - 1]?.json()).toEqual({ texto: 'Algo con oud para la noche' })
    expect(wrapper.get('.recommender__origin').text()).toBe('Recomendado con inteligencia artificial.')
    expect(wrapper.get('#results-title').text()).toBe('Te sugerimos 1 perfume')
    expect(wrapper.get('.results-summary[role="status"]').text()).toBe('Te sugerimos 1 perfume.')
    const card = wrapper.get('.recommendation')
    expect(card.get('.recommendation__reason').text()).toBe('Por qué: Tiene oud y es ideal <img src=x onerror=alert(1)> para la noche.')
    expect(card.find('img').exists()).toBe(false)
    expect(card.find('.bottle-art').exists()).toBe(true)
    expect(card.findAll('a')).toHaveLength(1)
    expect(card.get('h3 a').text()).toBe('Oud Nocturno')
    expect(card.get('h3 a').attributes('href')).toBe(`/tiendas/${STORE}/perfumes/p-1`)
    expect(card.get('.recommendation__detail').attributes('aria-hidden')).toBe('true')
    expect(plain(card.get('.recommendation__variants').text())).toBe('Botella de 50 ml · ₡85 000')
  })

  it('shows the returned preferences, responsive photo and lowest bottle price', async () => {
    const answer = recommendation('ia', 'Tiene oud.')
    answer.data.preferencias = {
      notas: ['Oud', 'Incienso'], momento: 'noche', clima: 'frio', ocasion: 'Cena', presupuesto_minimo: null, presupuesto: 95_000,
    }
    Object.assign(answer.data.perfumes[0]!, {
      familia: 'Amaderada',
      foto_url: '/oud.jpg',
      foto_variantes: [{ ancho: 320, url: '/oud-320.jpg' }],
      presentaciones: [{ ml: 100, precio_venta: 94_000 }, { ml: 50, precio_venta: 85_000 }],
    })
    fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`POST /tiendas/${STORE}/recomendaciones`]: () => json(200, answer),
    })

    const { wrapper } = await ask('Algo con oud')
    const tags = wrapper.get('dl[aria-label="Lo que entendimos"]')
    expect(tags.findAll('dt').map((label) => label.text())).toEqual(['Notas', 'Momento', 'Clima', 'Ocasión', 'Presupuesto'])
    expect(tags.findAll('dd span').map((tag) => plain(tag.text()))).toEqual(['Oud', 'Incienso', 'Noche', 'Frío', 'Cena', '₡95 000'])
    const photo = wrapper.get('.recommendation img')
    expect(photo.attributes('src')).toBe('/oud.jpg')
    expect(photo.attributes('srcset')).toBe('/oud-320.jpg 320w')
    expect(plain(wrapper.get('.recommendation__price').text())).toBe('Botella desde ₡85 000')
  })

  it.each([
    { min: 20_000, max: 40_000, shown: 'De ₡20 000 a ₡40 000' },
    { min: 30_000, max: null, shown: 'Desde ₡30 000' },
  ])('shows the range of prices it understood: $shown', async ({ min, max, shown }) => {
    const answer = recommendation('ia', 'Tiene oud.')
    answer.data.preferencias = { notas: [], momento: null, clima: null, ocasion: null, presupuesto_minimo: min, presupuesto: max }
    fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`POST /tiendas/${STORE}/recomendaciones`]: () => json(200, answer),
    })

    const { wrapper } = await ask('Algo con oud')

    expect(plain(wrapper.get('dl[aria-label="Lo que entendimos"] dd').text())).toBe(shown)
  })

  it('opens the booking with the perfumes that can be tried', async () => {
    const answer = recommendation('ia', 'Tiene oud.')
    const base = answer.data.perfumes[0]!
    answer.data.perfumes = [base, { ...base, id: 'p-2', disponible_para_prueba: false }, { ...base, id: 'p-3' }]
    fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`POST /tiendas/${STORE}/recomendaciones`]: () => json(200, answer),
    })

    const { wrapper } = await ask('Algo con oud')
    const link = wrapper.findAll('a').find((item) => item.text() === 'Agendar una prueba con 2 perfumes')

    expect(wrapper.get('#results-title').text()).toBe('Te sugerimos 3 perfumes')
    expect(wrapper.findAll('.recommendation__testable')).toHaveLength(2)
    expect(new URL(link?.attributes('href') ?? '', 'http://x').searchParams.get('perfumes')).toBe('p-1,p-3')
  })

  it('does not offer a trial when no perfume has an open bottle', async () => {
    const answer = recommendation('ia', 'Tiene oud.')
    answer.data.perfumes[0]!.disponible_para_prueba = false
    answer.data.preferencias = { notas: [], momento: null, clima: null, ocasion: null, presupuesto_minimo: null, presupuesto: null }
    fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`POST /tiendas/${STORE}/recomendaciones`]: () => json(200, answer),
    })

    const { wrapper } = await ask('Algo con oud')

    expect(wrapper.get('.recommender').text()).not.toContain('Agendar una prueba')
    expect(wrapper.find('.recommender__preferences').exists()).toBe(false)
    const collection = wrapper.findAll('a').find((item) => item.text() === 'Ver toda la colección')
    expect(collection?.attributes('href')).toBe(`/tiendas/${STORE}/vitrina`)
  })

  it('says when the perfumes come from the rules', async () => {
    fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`POST /tiendas/${STORE}/recomendaciones`]: () => json(200, recommendation('reglas', 'Coincide con la nota oud.')),
    })

    const { wrapper } = await ask('Algo con oud')

    expect(wrapper.get('.recommender__origin').text()).toBe(
      'Recomendado con las reglas de la tienda, sin inteligencia artificial.',
    )
  })

  it('asks for the text before sending it and takes the focus to the field', async () => {
    const { requests } = fakeApi({ [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }) })
    const { wrapper } = await open(`/tiendas/${STORE}/recomendaciones`)

    await wrapper.get('.recommender form').trigger('submit')
    await flushPromises()

    const field = wrapper.get('#texto-recomendacion')
    expect(requests.filter((request) => request.method === 'POST')).toHaveLength(0)
    expect(wrapper.get('#error-texto').text()).toBe('Escribe qué te gusta para recomendarte perfumes.')
    expect(field.attributes('aria-invalid')).toBe('true')
    expect(field.attributes('aria-describedby')).toBe('pista-recomendacion aviso-ia error-texto')
    expect(document.activeElement).toBe(field.element)
  })

  it('shows next to the text why the API rejects its language', async () => {
    const message = 'Escribe tu pedido en español o en inglés.'
    fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`POST /tiendas/${STORE}/recomendaciones`]: () => problem(422, 'texto-recomendacion-invalido', message),
    })

    const { wrapper } = await ask('Ich möchte etwas für den Abend')

    expect(wrapper.get('.field-error').text()).toContain(message)
    expect(document.activeElement?.id).toBe('texto-recomendacion')
  })

  it('says when no perfume matches the description', async () => {
    fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`POST /tiendas/${STORE}/recomendaciones`]: () =>
        json(200, { data: { ...recommendation('reglas', 'x').data, perfumes: [] } }),
    })

    const { wrapper } = await ask('Algo que no existe')

    expect(wrapper.get('.results-summary').text()).toBe(
      'No encontramos perfumes para esa descripción. Prueba con otras palabras.',
    )
    expect(wrapper.find('.recommendations').exists()).toBe(false)
  })

  it('shows the wait, keeps the button busy and sends the text only once', async () => {
    let answer: (response: Response) => void = () => {}
    const { requests } = fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`POST /tiendas/${STORE}/recomendaciones`]: () => new Promise<Response>((resolve) => (answer = resolve)),
    })
    const { wrapper } = await open(`/tiendas/${STORE}/recomendaciones`)
    await wrapper.get('#texto-recomendacion').setValue('Algo con oud')

    await wrapper.get('.recommender form').trigger('submit')
    await wrapper.get('.recommender form').trigger('submit')
    await flushPromises()

    // aria-disabled and not disabled: the button keeps the focus while it waits.
    expect(wrapper.get('.recommender button').attributes('aria-disabled')).toBe('true')
    expect(wrapper.get('.recommender .loading-state').text()).toContain('Puede tardar unos segundos')
    expect(wrapper.get('.recommender .loading-state').attributes('role')).toBe('status')
    expect(requests.filter((request) => request.method === 'POST')).toHaveLength(1)

    answer(json(200, recommendation('ia', 'Tiene oud.')))
    await flushPromises()

    expect(wrapper.find('.recommender .loading-state').exists()).toBe(false)
    expect(wrapper.get('.recommender button').attributes('aria-disabled')).toBeUndefined()
  })

  it('says when to try again after a 429', async () => {
    fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`POST /tiendas/${STORE}/recomendaciones`]: () =>
        problem(429, 'demasiadas-solicitudes', 'Superó el límite de solicitudes.', {}, { 'Retry-After': '40' }),
    })

    const { wrapper } = await ask('Algo con oud')

    expect(wrapper.get('[role="alert"]').text()).toContain('Intenta de nuevo en 40 segundos.')
  })
})

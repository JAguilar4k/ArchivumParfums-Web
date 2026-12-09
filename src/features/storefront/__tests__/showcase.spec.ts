import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'

import { fakeApi, json, pendingResponse, problem } from '@/api/__tests__/fakeApi'
import { open, page, plain, profile, showcasePerfume, STORE } from './fixtures'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

const oud = showcasePerfume('p-1', 'Oud Nocturno', [[50, 85000], [100, 125000]])
const showcasePath = `/tiendas/${STORE}/vitrina`
const openFilters = '.showcase__filter-button'
const notesPath = `/tiendas/${STORE}/notas`
const occasionsPath = `/tiendas/${STORE}/ocasiones`

describe('showcase', () => {
  it('opens the store of VITE_DEFAULT_BUSINESS_SLUG at the root', async () => {
    fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`GET /tiendas/${STORE}/perfumes`]: () => json(200, page([oud])),
    })

    const { router, wrapper } = await open('/')

    expect(router.currentRoute.value.fullPath).toBe(`/tiendas/${STORE}`)
    expect(router.currentRoute.value.name).toBe('store-home')
    expect(wrapper.get('h1').text()).toBe('Inicio')
    expect(document.title).toBe('Inicio · ArchivumParfums')
  })

  it('shows the profile of the store and its perfumes with the prices of the API', async () => {
    fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`GET /tiendas/${STORE}/perfumes`]: () => json(200, page([oud])),
      [`GET /tiendas/${STORE}/perfumes/p-1`]: () => json(200, {
        data: { ...oud, genero: null, descripcion: null, notas: { salida: [], corazon: [], fondo: [] }, decants: [] },
      }),
    })

    const { wrapper, router } = await open(showcasePath)

    expect(wrapper.get('.app-header__name').text()).toBe('ArchivumParfums')
    // The name follows the logo, so the logo is not read twice.
    expect(wrapper.get('.app-header__logo').attributes('alt')).toBe('')
    expect(wrapper.get('h1').text()).toBe('Vitrina')
    expect(document.title).toBe('Vitrina · ArchivumParfums')
    expect(wrapper.get('.app-footer__place').text()).toContain('Escazú, San Rafael')

    const card = wrapper.get('.perfume-card')
    expect(card.get('.perfume-art--display svg.bottle-art').attributes('aria-hidden')).toBe('true')
    expect(card.get('h3 a').attributes('aria-label')).toBe('Maison Archivum Oud Nocturno')
    expect(card.get('h3 a').attributes('href')).toBe(`/tiendas/${STORE}/perfumes/p-1`)
    expect(plain(card.get('.perfume-card__size').text())).toContain('Botella de 50 ml')
    expect(plain(card.get('.perfume-card__price').text())).toBe('₡85 000')
    expect(card.get('abbr').attributes('title')).toBe('mililitros')
    expect(wrapper.get('.results-summary').text()).toBe('Mostrando 1–1 de 1 perfumes')

    await router.push(`/tiendas/${STORE}/perfumes/p-1`)
    await flushPromises()
    expect(wrapper.get('.detail-figure .perfume-art--display svg.bottle-art').attributes('aria-hidden')).toBe('true')
    const larger = wrapper.get('.detail-offer input[value="bottle:p-1-100"]')
    expect(plain(larger.element.parentElement?.textContent ?? '')).toMatch(/Botella de 100 ml\s*₡125 000/)
  })

  it('uses an original photo when the API omits responsive variants', async () => {
    const photo = 'https://archivum.test/storage/perfume.jpg'
    fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`GET /tiendas/${STORE}/perfumes`]: () => json(200, page([{ ...oud, foto_url: photo }])),
    })
    const { wrapper } = await open(showcasePath)
    const image = wrapper.get('.perfume-card .perfume-art img')

    expect(image.attributes('src')).toBe(photo)
    expect(image.attributes('srcset')).toBeUndefined()
    expect(image.attributes('sizes')).toBeUndefined()
  })

  it('shows the desktop sidebar, the search in the toolbar and describes the text and price fields', async () => {
    fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`GET /tiendas/${STORE}/perfumes`]: () => json(200, page([oud])),
    })

    const { wrapper } = await open(showcasePath)
    expect(wrapper.find(openFilters).exists()).toBe(false)
    expect(wrapper.get('aside[aria-labelledby="showcase-filter-title"] h2').text()).toBe('Filtros')

    expect(wrapper.find('aside #texto').exists()).toBe(false)
    const search = wrapper.get('.showcase__tools form[role="search"]')
    expect(search.get('label[for="texto"]').text()).toBe('Buscar')
    expect(search.get('#texto').attributes('aria-describedby')).toBe('pista-texto')
    expect(search.get('#texto').attributes('placeholder')).toBe('Marca, nombre o nota')
    expect(wrapper.get('#showcase-price-hint').text()).toContain('Escribe el importe')
    expect(wrapper.get('label[for="precio_minimo"]').text()).toBe('Mínimo')
    expect(wrapper.get('#showcase-price-min-slider').attributes('aria-label')).toBe('Precio mínimo')
  })

  it('moves focus inside the filter drawer and back to its trigger on Escape', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(max-width: 57rem)',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
    fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`GET /tiendas/${STORE}/perfumes`]: () => json(200, page([oud])),
    })
    const { wrapper } = await open(showcasePath)
    const trigger = wrapper.get<HTMLButtonElement>(openFilters)
    trigger.element.focus()

    await trigger.trigger('click')

    const drawer = wrapper.get<HTMLDialogElement>('#showcase-filter-drawer')
    expect(drawer.element.open).toBe(true)
    expect(document.activeElement?.id).toBe('showcase-filter-title')

    await drawer.trigger('cancel')

    expect(drawer.element.open).toBe(false)
    expect(document.activeElement).toBe(trigger.element)
  })

  it('sends the filters of the URL to the API and fills the form with them', async () => {
    const { requests } = fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`GET /tiendas/${STORE}/perfumes`]: () => json(200, page([oud])),
      [`GET ${notesPath}`]: () => json(200, { data: ['oud'] }),
    })

    const { wrapper, router } = await open(`/tiendas/${STORE}?nota=vainilla&momento=noche&precio_minimo=50000&precio_maximo=90000&orden=precio_desc`)

    expect(router.currentRoute.value.path).toBe(showcasePath)
    const sent = new URL(requests.find((request) => request.url.includes('nota=vainilla'))?.url ?? '')
    expect(Object.fromEntries(sent.searchParams)).toEqual({
      por_pagina: '12', nota: 'vainilla', momento: 'noche', precio_minimo: '50000', precio_maximo: '90000', orden: 'precio_desc',
    })
    expect(wrapper.get<HTMLInputElement>('#nota').element.value).toBe('vainilla')
    expect(wrapper.get<HTMLInputElement>('input[name="momento"][value="noche"]').element.checked).toBe(true)
    expect(plain(wrapper.get<HTMLInputElement>('#precio_maximo').element.value)).toBe('90 000')
    expect(wrapper.get<HTMLSelectElement>('#orden').element.value).toBe('precio_desc')
  })

  it('preloads notes and occasions for the store and suggests only matching entries', async () => {
    const notes = pendingResponse()
    const { requests } = fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`GET /tiendas/${STORE}/perfumes`]: () => json(200, page([oud])),
      [`GET ${notesPath}`]: () => notes.promise,
      [`GET ${occasionsPath}`]: () => json(200, { data: ['Cena', 'Boda'] }),
    })
    const { wrapper } = await open(showcasePath)
    for (const path of [notesPath, occasionsPath]) {
      const reads = requests.filter((request) => new URL(request.url).pathname.endsWith(path))
      expect(reads).toHaveLength(1)
      expect(reads[0]?.credentials).toBe('omit')
    }

    const input = wrapper.get('#nota')
    await input.setValue('Ambar')
    expect(input.attributes('aria-expanded')).toBe('false')
    notes.respond(json(200, { data: ['vetiver', 'Ámbar', 'almizcle', 'Ámbar gris'] }))
    await flushPromises()
    expect(input.attributes('aria-expanded')).toBe('true')
    expect(wrapper.findAll('#nota-suggestions [role="option"]').map((option) => option.text())).toEqual(['Ámbar', 'Ámbar gris'])

    const occasion = wrapper.get('#ocasion')
    await occasion.setValue('bo')
    const option = wrapper.get('#ocasion-suggestions [role="option"]')
    expect(option.text()).toBe('Boda')
    await option.trigger('click')
    expect(wrapper.get<HTMLInputElement>('#ocasion').element.value).toBe('Boda')
  })

  it('navigates suggestions with the arrow keys, selects with Enter and dismisses with Escape', async () => {
    const { requests } = fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`GET /tiendas/${STORE}/perfumes`]: () => json(200, page([oud])),
      [`GET ${notesPath}`]: () => json(200, { data: ['  ámbar gris ', 'ámbar blanco'] }),
    })
    const { wrapper, router } = await open(`${showcasePath}?pagina=3`)
    const note = wrapper.get<HTMLInputElement>('#nota')
    note.element.focus()
    await note.setValue('ambar')
    await note.trigger('keydown', { key: 'ArrowDown' })
    expect(note.attributes('aria-activedescendant')).toBe('nota-suggestions-0')
    await note.trigger('keydown', { key: 'ArrowDown' })
    expect(note.attributes('aria-activedescendant')).toBe('nota-suggestions-1')
    await note.trigger('keydown', { key: 'Escape' })
    expect(note.attributes('aria-activedescendant')).toBeUndefined()
    expect(note.attributes('aria-expanded')).toBe('false')
    expect(note.element.value).toBe('ambar')
    await note.trigger('keydown', { key: 'ArrowUp' })
    await note.trigger('keydown', { key: 'ArrowUp' })
    await note.trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ nota: '  ámbar gris ' })
    expect(new URL(requests[requests.length - 1]?.url ?? '').searchParams.get('nota')).toBe('  ámbar gris ')
    expect(note.attributes('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(note.element)
  })

  it.each([404, 500])('debounces free text when the suggestions request returns %i', async (status) => {
    fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`GET /tiendas/${STORE}/perfumes`]: () => json(200, page([oud])),
      [`GET ${notesPath}`]: () => json(status, {}),
      [`GET ${occasionsPath}`]: () => json(status, {}),
    })
    const { wrapper, router } = await open(`${showcasePath}?nota=oud`)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })

    const input = wrapper.get<HTMLInputElement>('#nota')
    expect(input.element.value).toBe('oud')
    await input.setValue('  vainilla ')
    await wrapper.get('#ocasion').setValue(' reunión ')
    await vi.advanceTimersByTimeAsync(400)
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ nota: 'vainilla', ocasion: 'reunión' })
    expect(input.element.value).toBe('  vainilla ')
  })

  it('applies the toolbar search right away when it is submitted', async () => {
    fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`GET /tiendas/${STORE}/perfumes`]: () => json(200, page([oud])),
    })
    const { wrapper, router } = await open(showcasePath)

    await wrapper.get('#texto').setValue('Noctis')
    await wrapper.get('.showcase__tools form[role="search"]').trigger('submit')
    await flushPromises()

    expect(router.currentRoute.value.query).toEqual({ texto: 'Noctis' })
    expect(wrapper.find('button[aria-label="Buscar perfumes"]').exists()).toBe(true)
  })

  it('debounces writing and applies radio changes immediately, sharing combined filters in the URL', async () => {
    const { requests } = fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`GET /tiendas/${STORE}/perfumes`]: () => json(200, page([oud])),
    })
    const { wrapper, router } = await open(`${showcasePath}?pagina=3`)
    const replace = vi.spyOn(router, 'replace')
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })

    await wrapper.get('#texto').setValue('ou')
    await vi.advanceTimersByTimeAsync(225)
    await wrapper.get('#texto').setValue('oud')
    await vi.advanceTimersByTimeAsync(399)
    expect(router.currentRoute.value.query).toEqual({ pagina: '3' })
    expect(requests.some((request) => request.url.includes('texto='))).toBe(false)

    await vi.advanceTimersByTimeAsync(1)
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ texto: 'oud' })
    expect(replace).toHaveBeenCalledTimes(1)

    await wrapper.get('input[name="clima"][value="frio"]').setValue()
    await flushPromises()

    expect(router.currentRoute.value.query).toEqual({ texto: 'oud', clima: 'frio' })
    const latest = new URL(requests[requests.length - 1]?.url ?? '')
    expect(latest.searchParams.get('texto')).toBe('oud')
    expect(latest.searchParams.get('clima')).toBe('frio')
    expect(latest.searchParams.has('pagina')).toBe(false)
  })

  it('searches between prices written in the editable numbers', async () => {
    const { requests } = fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`GET /tiendas/${STORE}/perfumes`]: () => json(200, page([oud])),
    })
    const { wrapper, router } = await open(showcasePath)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })

    await wrapper.get('#precio_minimo').setValue('50000')
    await wrapper.get('#precio_maximo').setValue('150000')
    await vi.advanceTimersByTimeAsync(400)
    await flushPromises()

    expect(router.currentRoute.value.query).toEqual({ precio_minimo: '50000', precio_maximo: '150000' })
    expect(requests[requests.length - 1]?.url).toContain('precio_minimo=50000')
    expect(requests[requests.length - 1]?.url).toContain('precio_maximo=150000')
  })

  it('edits the numbers over the slider, keeping only the digits and following the handles', async () => {
    fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`GET /tiendas/${STORE}/perfumes`]: () => json(200, page([oud])),
    })
    const { wrapper, router } = await open(showcasePath)
    const minimum = wrapper.get<HTMLInputElement>('#precio_minimo')
    expect(plain(wrapper.get<HTMLInputElement>('#precio_maximo').element.value)).toBe('250 000')
    expect(minimum.element.value).toBe('0')
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })

    await minimum.trigger('focus')
    await minimum.setValue('₡ 40 000')
    await vi.advanceTimersByTimeAsync(400)
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ precio_minimo: '40000' })

    await minimum.trigger('blur')
    expect(plain(minimum.element.value)).toBe('40 000')
    const slider = wrapper.get<HTMLInputElement>('#showcase-price-min-slider')
    slider.element.value = '60000'
    await slider.trigger('input')
    expect(plain(minimum.element.value)).toBe('60 000')
  })

  it('previews the two price handles and commits only when released', async () => {
    const { requests } = fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`GET /tiendas/${STORE}/perfumes`]: () => json(200, page([oud])),
    })
    const { wrapper, router } = await open(showcasePath)
    const min = wrapper.get<HTMLInputElement>('#showcase-price-min-slider')
    const max = wrapper.get<HTMLInputElement>('#showcase-price-max-slider')
    expect(min.element.value).toBe('0')
    expect(max.element.value).toBe('250000')
    expect(requests.some(({ url }) => /precio_(minimo|maximo)/.test(url))).toBe(false)

    min.element.value = '50000'
    await min.trigger('input')
    expect(plain(min.attributes('aria-valuetext') ?? '')).toBe('₡50 000')
    expect(router.currentRoute.value.query).toEqual({})
    await min.trigger('change')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ precio_minimo: '50000' })

    max.element.value = '10000'
    await max.trigger('input')
    expect(max.element.value).toBe('50000')
    await max.trigger('change')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ precio_minimo: '50000', precio_maximo: '50000' })

    await max.setValue('250000')
    await flushPromises()
    await min.setValue('0')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({})
  })

  it('applies the two price orders and omits the parameter for relevance', async () => {
    const { requests } = fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`GET /tiendas/${STORE}/perfumes`]: () => json(200, page([oud])),
    })
    const { wrapper, router } = await open(`${showcasePath}?pagina=2&por_pagina=24`)
    const order = wrapper.get<HTMLSelectElement>('#orden')
    expect(order.element.selectedOptions[0]?.text).toBe('Relevancia')

    for (const value of ['precio_asc', 'precio_desc', '']) {
      await order.setValue(value)
      await flushPromises()
      expect(router.currentRoute.value.query).toEqual(value ? { orden: value, por_pagina: '24' } : { por_pagina: '24' })
      expect(new URL(requests[requests.length - 1]!.url).searchParams.get('orden')).toBe(value || null)
    }
  })

  it('links the next page keeping the filters', async () => {
    const { requests } = fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`GET /tiendas/${STORE}/perfumes`]: () => json(200, page([oud], 1, 3)),
    })

    const { wrapper } = await open(`${showcasePath}?nota=vainilla`)

    expect(wrapper.get('.pagination [aria-current="page"]').text()).toBe('1')
    expect(wrapper.get('.pagination [aria-label="Página 3"]').text()).toBe('3')
    expect(wrapper.get('.pagination a:last-child').text()).toBe('Siguiente')
    expect(wrapper.get('.pagination a:last-child').attributes('href')).toBe(`${showcasePath}?nota=vainilla&pagina=2`)
    expect(wrapper.get('.results-summary').text()).toBe('Mostrando 1–1 de 1 perfumes')
    expect(requests.some((request) => new URL(request.url).searchParams.get('pagina') === '2')).toBe(true)
  })

  it('keeps visible results until the new page size arrives', async () => {
    let finish: (response: Response) => void = () => {}
    const waiting = new Promise<Response>((resolve) => { finish = resolve })
    const other = showcasePerfume('p-2', 'Brisa de Prueba', [[50, 60000]])
    fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`GET /tiendas/${STORE}/perfumes`]: (request) => new URL(request.url).searchParams.get('por_pagina') === '24'
        ? waiting
        : json(200, page([oud])),
    })
    const { wrapper, router } = await open(`${showcasePath}?pagina=2`)

    await wrapper.get('#showcase-page-size').setValue('24')
    await flushPromises()

    expect(router.currentRoute.value.query).toEqual({ por_pagina: '24' })
    expect(wrapper.get('.showcase__results').attributes('aria-busy')).toBe('true')
    expect(wrapper.get('.perfume-card__link').text()).toBe('Oud Nocturno')

    finish(json(200, page([other])))
    await flushPromises()

    expect(wrapper.get('.showcase__results').attributes('aria-busy')).toBe('false')
    expect(wrapper.get('.perfume-card__link').text()).toBe('Brisa de Prueba')
  })

  it('moves the focus to the list after a change of page, because the link used may disappear', async () => {
    fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`GET /tiendas/${STORE}/perfumes`]: (request) =>
        new URL(request.url).searchParams.get('pagina') === '2' ? json(200, page([oud], 2, 2)) : json(200, page([oud], 1, 2)),
    })
    const { wrapper, router } = await open(showcasePath)

    await wrapper.get('.pagination a').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.query).toEqual({ pagina: '2' })
    expect(wrapper.get('.pagination a').text()).toBe('Anterior')
    expect(document.activeElement?.id).toBe('perfumes-titulo')
  })

  it('says when no perfume matches the search', async () => {
    fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`GET /tiendas/${STORE}/perfumes`]: () => json(200, page([])),
    })

    const { wrapper } = await open(`/tiendas/${STORE}?texto=nada`)

    expect(wrapper.get('.results-summary').text()).toContain('No hay perfumes que coincidan con la búsqueda.')
    expect(wrapper.find('.card-list').exists()).toBe(false)
  })

  it('marks the filter that the API rejects', async () => {
    fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`GET /tiendas/${STORE}/perfumes`]: () =>
        problem(422, 'datos-invalidos', 'Los datos enviados no son válidos.', {
          errores: { precio_maximo: ['El precio máximo debe ser al menos 0.'] },
        }),
    })

    const { wrapper } = await open(`/tiendas/${STORE}?precio_maximo=-5`)

    expect(wrapper.get('#error-precio_maximo').text()).toBe('El precio máximo debe ser al menos 0.')
    expect(wrapper.get('#precio_maximo').attributes('aria-invalid')).toBe('true')
  })

  it('shows the note validation error and focuses the text input while suggestions are loading', async () => {
    const notes = pendingResponse()
    fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`GET ${notesPath}`]: () => notes.promise,
      [`GET /tiendas/${STORE}/perfumes`]: () =>
        problem(422, 'datos-invalidos', 'Los datos enviados no son válidos.', {
          errores: { nota: ['Revisa la nota.'] },
        }),
    })

    const { wrapper } = await open(`${showcasePath}?nota=inválida`)
    const note = wrapper.get('#nota')
    expect(note.attributes('aria-describedby')).toContain('error-nota')
    expect(wrapper.get('#error-nota').text()).toBe('Revisa la nota.')
    expect(document.activeElement).toBe(note.element)

    notes.respond(json(404, {}))
    await flushPromises()
    expect(wrapper.get('#nota').attributes('aria-invalid')).toBe('true')
    expect(wrapper.get('#error-nota').text()).toBe('Revisa la nota.')
    expect(document.activeElement).toBe(wrapper.get('#nota').element)
  })

  it('shows "No encontrado" for a store that does not exist', async () => {
    fakeApi({
      'GET /tiendas/no-existe': () => problem(404, 'no-encontrado', 'No existe la tienda solicitada.'),
    })

    const { wrapper } = await open('/tiendas/no-existe')

    expect(wrapper.get('h1').text()).toBe('No encontrado')
    expect(wrapper.find('.showcase').exists()).toBe(false)
  })
})

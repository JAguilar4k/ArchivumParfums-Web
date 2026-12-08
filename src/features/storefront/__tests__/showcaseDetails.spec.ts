import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { fakeApi, json } from '@/api/__tests__/fakeApi'
import { perfumeName } from '../perfumeName'
import { cleanUp, open, page, profile, showcasePerfume, STORE } from './fixtures'

beforeEach(() => setActivePinia(createPinia()))
afterEach(cleanUp)

const showcasePath = `/tiendas/${STORE}/vitrina`

function detailOf(perfume: ReturnType<typeof showcasePerfume>, decants: unknown[]) {
  return { ...perfume, genero: null, descripcion: null, notas: { salida: [], corazon: [], fondo: [] }, decants }
}

describe('names of perfumes', () => {
  it('says the brand once when the name already starts with it', () => {
    expect(perfumeName('4711', '4711 Original Eau de Cologne')).toBe('4711 Original Eau de Cologne')
    expect(perfumeName('Animale', 'animale Sport')).toBe('animale Sport')
    expect(perfumeName('Abercrombie & Fitch', 'Authentic Man')).toBe('Abercrombie & Fitch Authentic Man')
    expect(perfumeName(' ', 'Oud Nocturno')).toBe('Oud Nocturno')
    expect(perfumeName('Montale', 'montale')).toBe('montale')
  })

  it('says the brand when the name only starts with the same letters', () => {
    expect(perfumeName('Dior', 'Diorissimo')).toBe('Dior Diorissimo')
    expect(perfumeName('Dior', 'Dior Homme')).toBe('Dior Homme')
  })

  it('gives a card an accessible name without the brand twice and shows the brand apart from the name', async () => {
    const perfume = { ...showcasePerfume('p-1', '4711 Original Eau de Cologne', [[100, 19000]]), marca: '4711' }
    fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`GET /tiendas/${STORE}/perfumes`]: () => json(200, page([perfume])),
    })

    const { wrapper } = await open(showcasePath)
    const heading = wrapper.get('.perfume-card h3')

    expect(heading.get('a').attributes('aria-label')).toBe('4711 Original Eau de Cologne')
    expect(heading.text().replace(/\s+/g, ' ')).toBe('4711 4711 Original Eau de Cologne')
  })
})

describe('showcase filters', () => {
  it('leaves out the family group when no perfume of the store has a family', async () => {
    const perfume = { ...showcasePerfume('p-1', 'Oud Nocturno', [[50, 85000]]), familia: null }
    fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`GET /tiendas/${STORE}/perfumes`]: () => json(200, page([perfume])),
    })

    const { wrapper } = await open(showcasePath)
    await wrapper.get('.showcase__filter-button').trigger('click')
    const legends = wrapper.findAll('.showcase-filter__group legend').map((legend) => legend.text())

    expect(legends).not.toContain('Familia olfativa')
    expect(legends).toContain('Momento del día')
  })

  it('names on the badge the moment the showcase is filtered by, when the perfume has it', async () => {
    const perfume = showcasePerfume('p-1', 'Oud Nocturno', [[50, 85000]])
    perfume.etiquetas.momento = ['tarde', 'noche']
    fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`GET /tiendas/${STORE}/perfumes`]: () => json(200, page([perfume])),
    })

    const { wrapper, router } = await open(`${showcasePath}?momento=noche`)
    expect(wrapper.get('.perfume-badge').text()).toBe('Noche')

    await router.push(showcasePath)
    await new Promise((resolve) => setTimeout(resolve))
    expect(wrapper.get('.perfume-badge').text()).toBe('Tarde')
  })
})

describe('detail of a perfume', () => {
  it('offers a decant only when the perfume has decants', async () => {
    const perfume = showcasePerfume('p-1', 'Oud Nocturno', [[50, 85000]])
    fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`GET /tiendas/${STORE}/perfumes`]: () => json(200, page([perfume])),
      [`GET /tiendas/${STORE}/perfumes/p-1`]: () => json(200, { data: detailOf(perfume, []) }),
    })

    const { wrapper } = await open(`/tiendas/${STORE}/perfumes/p-1`)

    expect(wrapper.get('.detail-benefits').text()).not.toContain('decant')
    expect(wrapper.text()).not.toContain('Pruébelo')
  })
})

describe('detail of a perfume with decants', () => {
  it('offers to try it in a decant, in the tuteo of the store', async () => {
    const perfume = showcasePerfume('p-1', 'Oud Nocturno', [[50, 85000]])
    const decants = [{ botella_id: 'b-1', presentacion_ml: 100, ml: 5, precio: 9500 }]
    fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`GET /tiendas/${STORE}/perfumes`]: () => json(200, page([perfume])),
      [`GET /tiendas/${STORE}/perfumes/p-1`]: () => json(200, { data: detailOf(perfume, decants) }),
    })

    const { wrapper } = await open(`/tiendas/${STORE}/perfumes/p-1`)

    expect(wrapper.get('.detail-benefits').text()).toContain('Pruébalo en un decant')
  })
})

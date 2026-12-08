import { describe, expect, it } from 'vitest'

import { formFromQuery, queryFromForm, showcaseQuery } from '../filters'

describe('filters', () => {
  it('fill the form from the URL, so a shared search opens with its filters', () => {
    expect(formFromQuery({ texto: 'oud', momento: 'noche', precio_minimo: '0', precio_maximo: '90000', orden: 'precio_desc', otra: 'x' })).toEqual({
      texto: 'oud',
      familia: '',
      nota: '',
      momento: 'noche',
      clima: '',
      ocasion: '',
      precio_minimo: '0',
      precio_maximo: '90000',
      orden: 'precio_desc',
      con_decants: '',
    })
    expect(formFromQuery({ con_decants: '1' }).con_decants).toBe('1')
    expect(formFromQuery({ con_decants: 'si' }).con_decants).toBe('')
  })

  it('put in the URL only the filled filters, trimmed, starting again at the first page', () => {
    const form = { ...formFromQuery({}), texto: '  oud ', clima: 'frio', precio_maximo: '90000' }

    expect(queryFromForm(form)).toEqual({ texto: 'oud', clima: 'frio', precio_maximo: '90000' })
  })

  it('omit default prices and order, and keep an explicitly entered zero', () => {
    expect(queryFromForm(formFromQuery({}))).toEqual({})
    expect(showcaseQuery({})).toEqual({ por_pagina: 12 })
    expect(queryFromForm(formFromQuery({ precio_maximo: '0' }))).toEqual({ precio_maximo: '0' })
    expect(showcaseQuery({ precio_maximo: '0' })).toEqual({ por_pagina: 12, precio_maximo: '0' })
  })

  it('send to the API the filters of the URL and the page after the first one', () => {
    expect(
      showcaseQuery({ texto: 'oud', familia: 'Amaderada', nota: 'vainilla', ocasion: 'cena', momento: 'noche', clima: 'frio', precio_minimo: '20000', precio_maximo: '90000', orden: 'precio_asc', pagina: '2' }),
    ).toEqual({
      por_pagina: 12,
      texto: 'oud',
      familia: 'Amaderada',
      nota: 'vainilla',
      ocasion: 'cena',
      momento: 'noche',
      clima: 'frio',
      precio_minimo: '20000',
      precio_maximo: '90000',
      orden: 'precio_asc',
      pagina: 2,
    })
    expect(showcaseQuery({ pagina: '1' })).toEqual({ por_pagina: 12 })
    expect(showcaseQuery({ pagina: 'muchas' })).toEqual({ por_pagina: 12 })
    expect(showcaseQuery({ por_pagina: '24' })).toEqual({ por_pagina: '24' })
  })

  it('ask the API only for the perfumes with decants when the URL says con_decants=1', () => {
    expect(showcaseQuery({ con_decants: '1' })).toEqual({ por_pagina: 12, con_decants: true })
    expect(showcaseQuery({ con_decants: '0' })).toEqual({ por_pagina: 12 })
    expect(queryFromForm({ ...formFromQuery({}), con_decants: '1' })).toEqual({ con_decants: '1' })
  })
})

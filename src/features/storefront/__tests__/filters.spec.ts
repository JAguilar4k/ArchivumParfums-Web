import { describe, expect, it } from 'vitest'

import { formFromQuery, queryFromForm, showcaseQuery } from '../filters'

describe('filters', () => {
  it('fill the form from the URL, so a shared search opens with its filters', () => {
    expect(formFromQuery({ texto: 'oud', momento: 'noche', precio_maximo: '90000', otra: 'x' })).toEqual({
      texto: 'oud',
      familia: '',
      nota: '',
      momento: 'noche',
      clima: '',
      ocasion: '',
      precio_maximo: '90000',
      con_decants: '',
    })
    expect(formFromQuery({ con_decants: '1' }).con_decants).toBe('1')
    expect(formFromQuery({ con_decants: 'si' }).con_decants).toBe('')
  })

  it('put in the URL only the filled filters, trimmed, starting again at the first page', () => {
    const form = { ...formFromQuery({}), texto: '  oud ', clima: 'frio', precio_maximo: '90000' }

    expect(queryFromForm(form)).toEqual({ texto: 'oud', clima: 'frio', precio_maximo: '90000' })
  })

  it('put in the URL the maximum price that v-model gives as a number', () => {
    const form = { ...formFromQuery({}), precio_maximo: 150000 }

    expect(queryFromForm(form)).toEqual({ precio_maximo: '150000' })
  })

  it('send to the API the filters of the URL and the page after the first one', () => {
    expect(
      showcaseQuery({ texto: 'oud', familia: 'Amaderada', nota: 'vainilla', ocasion: 'cena', momento: 'noche', clima: 'frio', precio_maximo: '90000', pagina: '2' }),
    ).toEqual({
      por_pagina: 12,
      texto: 'oud',
      familia: 'Amaderada',
      nota: 'vainilla',
      ocasion: 'cena',
      momento: 'noche',
      clima: 'frio',
      precio_maximo: '90000',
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

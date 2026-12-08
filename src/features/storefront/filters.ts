import type { LocationQuery, LocationQueryRaw } from 'vue-router'

import type { operations } from '@/api/schema'

/** Query of `GET /tiendas/{tienda}/perfumes`, as the contract defines it. */
export type ShowcaseQuery = NonNullable<operations['catalog.showcase.index']['parameters']['query']>

export type Moment = NonNullable<ShowcaseQuery['momento']>
export type Climate = NonNullable<ShowcaseQuery['clima']>

export const MOMENTS: readonly Moment[] = ['dia', 'tarde', 'noche']
export const CLIMATES: readonly Climate[] = ['calido', 'templado', 'frio']
export const ORDER_LABELS = {
  '': 'Relevancia',
  precio_asc: 'Precio: menor a mayor',
  precio_desc: 'Precio: mayor a menor',
} satisfies Record<NonNullable<ShowcaseQuery['orden']> | '', string>
export const SHOWCASE_PAGE_SIZES = [12, 24, 48] as const
export const SHOWCASE_PAGE_SIZE = SHOWCASE_PAGE_SIZES[0]

export interface FilterForm {
  texto: string
  familia: string
  nota: string
  momento: string
  clima: string
  ocasion: string
  precio_minimo: string
  precio_maximo: string
  orden: string
  /** '1' keeps only the perfumes that offer decants now; empty shows every perfume. */
  con_decants: string
}

const TEXT_FILTERS = ['texto', 'familia', 'nota', 'ocasion'] as const
export const PRICE_FILTERS = ['precio_minimo', 'precio_maximo'] as const
export type PriceFilter = (typeof PRICE_FILTERS)[number]
export type SuggestionFilter = 'nota' | 'ocasion'

/** The form as the URL says, so a shared search opens with the same filters. */
export function formFromQuery(query: LocationQuery): FilterForm {
  return {
    texto: textOf(query.texto),
    familia: textOf(query.familia),
    nota: textOf(query.nota),
    momento: textOf(query.momento),
    clima: textOf(query.clima),
    ocasion: textOf(query.ocasion),
    precio_minimo: textOf(query.precio_minimo),
    precio_maximo: textOf(query.precio_maximo),
    orden: textOf(query.orden),
    con_decants: textOf(query.con_decants) === '1' ? '1' : '',
  }
}

/** The URL query of a search: only the filled filters, and always the first page. */
export function queryFromForm(form: FilterForm, typedSuggestions?: ReadonlySet<SuggestionFilter>): LocationQueryRaw {
  const query: LocationQueryRaw = {}

  for (const [name, value] of Object.entries(form)) {
    if (!value.trim()) continue
    // Store suggestions can have significant whitespace. Only trim freely typed text.
    const exact = (name === 'nota' || name === 'ocasion') && !typedSuggestions?.has(name)
    query[name] = exact ? value : value.trim()
  }

  return query
}

/**
 * The query for the API, from the URL. A value the contract does not allow (an unknown moment or a price that is
 * not a number) goes as it is, so the API answers 422 and the form marks the field.
 */
export function showcaseQuery(query: LocationQuery): ShowcaseQuery {
  const result: ShowcaseQuery = { por_pagina: SHOWCASE_PAGE_SIZE }

  for (const name of TEXT_FILTERS) {
    const text = textOf(query[name])

    if (text) {
      result[name] = text
    }
  }

  const momento = textOf(query.momento)
  const clima = textOf(query.clima)
  const orden = textOf(query.orden)
  const pagina = Number(textOf(query.pagina))
  const perPage = textOf(query.por_pagina)

  if (momento) {
    result.momento = momento as Moment
  }

  if (clima) {
    result.clima = clima as Climate
  }

  for (const field of PRICE_FILTERS) {
    const price = textOf(query[field])
    if (price) result[field] = price as unknown as number
  }

  if (orden) result.orden = orden as NonNullable<ShowcaseQuery['orden']>

  if (textOf(query.con_decants) === '1') {
    result.con_decants = true
  }

  if (Number.isInteger(pagina) && pagina > 1) {
    result.pagina = pagina
  }

  if (perPage) result.por_pagina = perPage as unknown as number

  return result
}

function textOf(value: LocationQuery[string] | undefined): string {
  const first = Array.isArray(value) ? value[0] : value

  return typeof first === 'string' ? first : ''
}

import type { LocationQueryValue } from 'vue-router'

/** The page of a list from `?pagina=`: a whole number from 1, or 1. */
export function pageFromQuery(value: LocationQueryValue | LocationQueryValue[] | undefined): number {
  const page = Number(value)

  return Number.isInteger(page) && page > 1 ? page : 1
}

/** A text of the query, or an empty one. */
export function textFromQuery(value: LocationQueryValue | LocationQueryValue[] | undefined): string {
  return typeof value === 'string' ? value : ''
}

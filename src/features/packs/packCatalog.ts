import type { ApiOutcome } from '@/api/problem'
import type { components } from '@/api/schema'
import { loadPerfume, loadShowcase } from '@/features/storefront/publicStore'

type Perfume = components['schemas']['ShowcasePerfume']
type Decant = components['schemas']['ShowcaseDecantResource']

export interface PackChoice {
  perfume: Perfume
  decant: Decant
}

interface PackCatalogPage {
  choices: PackChoice[]
  lastPage: number
}

const PAGE_SIZE = 6

export async function loadPackCatalog(
  tienda: string, size: number, cap: number | null, page: number,
): Promise<ApiOutcome<PackCatalogPage>> {
  const showcase = await loadShowcase(tienda, { con_decants: true, por_pagina: PAGE_SIZE, pagina: page })
  if (showcase.problem) return showcase

  const perfumes = showcase.data.data
  const details = await Promise.all(perfumes.map((perfume) => loadPerfume(tienda, perfume.id)))
  const choices: PackChoice[] = []

  for (const [index, detail] of details.entries()) {
    if (detail.problem?.kind === 'not-found') continue
    if (detail.problem) return detail

    const perfume = perfumes[index]!
    const { decants, presentaciones } = detail.data.data
    // The backend compares the source presentation's unrounded price per ml, not the rounded decant price.
    const decant = decants.filter((offer) => offer.ml === size && (cap === null || presentaciones.some(
      (bottle) => bottle.ml === offer.presentacion_ml && bottle.precio_venta <= cap * bottle.ml,
    ))).sort((a, b) => a.precio - b.precio)[0]

    if (decant) choices.push({ perfume, decant })
  }

  return { data: { choices, lastPage: showcase.data.meta.last_page }, problem: null }
}

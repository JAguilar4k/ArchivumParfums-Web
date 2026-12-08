import { api } from '@/api/client'
import { callApi } from '@/api/problem'
import type { components } from '@/api/schema'

export type PanelPerfume = components['schemas']['PanelPerfume']
export type PanelVariant = components['schemas']['PanelPerfumeVariant']
export type PerfumeBody = components['schemas']['StorePerfume']

export function uploadPerfumePhoto(perfume: string, file: File) {
  const body = new FormData()
  body.append('foto', file)

  return callApi(() => api.POST('/panel/perfumes/{perfume}/foto', {
    params: { path: { perfume } },
    body: { foto: '' },
    bodySerializer: () => body,
  }))
}

export const MOMENTS = [
  { value: 'dia', label: 'Día' },
  { value: 'tarde', label: 'Tarde' },
  { value: 'noche', label: 'Noche' },
] as const

export const CLIMATES = [
  { value: 'calido', label: 'Cálido' },
  { value: 'templado', label: 'Templado' },
  { value: 'frio', label: 'Frío' },
] as const

export type Moment = (typeof MOMENTS)[number]['value']
export type Climate = (typeof CLIMATES)[number]['value']

/** The lists that the form edits as one text each, for `foldListErrors`. */
export const LIST_FIELDS = ['notas.salida', 'notas.corazon', 'notas.fondo', 'etiquetas.ocasion'] as const

/** Keeps only the values of a vocabulary from a list of the API, which types them as unknown. */
export function known<T extends string>(items: readonly unknown[], vocabulary: readonly { value: T }[]): T[] {
  return vocabulary.map((item) => item.value).filter((value) => items.includes(value))
}

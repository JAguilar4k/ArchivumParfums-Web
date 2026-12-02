import type { components } from '@/api/schema'

export type PanelBottle = components['schemas']['PanelBottle']
export type PanelMovement = components['schemas']['PanelMovement']

const MOVEMENTS: Record<PanelMovement['tipo'], string> = {
  reserva: 'Reserva de un pedido',
  liberacion: 'Liberación de una reserva',
  consumo: 'Decant servido',
  ajuste: 'Ajuste manual',
}

/** The kind of a movement of a bottle, in Spanish. */
export function movementLabel(kind: PanelMovement['tipo']): string {
  return MOVEMENTS[kind]
}

/** The name of a bottle in the pages: its perfume and its size, "Oud Nocturno, 100 ml". */
export function bottleName(bottle: Pick<PanelBottle, 'perfume' | 'presentacion'>): string {
  return `${bottle.perfume.nombre}, ${bottle.presentacion.ml} ml`
}

/** The share of the bottle in each part, for the bar: free, reserved, and the rest already used. */
export function mlShares(bottle: PanelBottle): { free: number; reserved: number } {
  const total = Math.max(bottle.ml_totales, 1)

  return {
    free: Math.round((bottle.ml_disponibles / total) * 100),
    reserved: Math.round((bottle.ml_reservados / total) * 100),
  }
}

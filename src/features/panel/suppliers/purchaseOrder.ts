import type { components } from '@/api/schema'

export type PurchaseOrder = components['schemas']['PurchaseOrderResource']
export type PurchaseOrderStatus = PurchaseOrder['estado']

export const purchaseOrderStates: Record<PurchaseOrderStatus, string> = {
  borrador: 'Borrador',
  enviada: 'Enviada',
  pagada: 'Pagada',
  recibida: 'Recibida',
  cancelada: 'Cancelada',
}

export const purchaseDate = new Intl.DateTimeFormat('es-CR', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'America/Costa_Rica',
})

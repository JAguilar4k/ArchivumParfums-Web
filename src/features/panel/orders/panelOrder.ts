import { isClosed, type Order, type OrderLine, type OrderStatus } from '@/features/orders/order'

/**
 * What the panel offers on an order of the store (#12), after the rules of the API (#85, #86, #87, #98): the client
 * only shows or hides each action from the state that the API reports, and the API has the last word with a 409.
 */

/** The decants reserved for the order can be prepared once it is confirmed or ordered from the supplier (#85). */
export function canPrepare(order: Order): boolean {
  return ['confirmado', 'encargado'].includes(order.estado) && order.lineas.some((line) => line.estado === 'reservada')
}

/**
 * "Listo" by hand is only the case that the API leaves for it (#87): an order with bottles ordered from the supplier
 * whose lines are all received, prepared or unavailable. An order with decants only becomes ready when they are
 * prepared.
 */
export function canMarkReady(order: Order): boolean {
  return (
    order.estado === 'encargado' &&
    order.lineas.every((line) => ['recibida', 'preparada', 'no_disponible'].includes(line.estado))
  )
}

/** The order leaves the store only when it is ready and fully paid (#87). */
export function canDeliver(order: Order): boolean {
  return order.estado === 'listo' && order.pagado >= order.subtotal
}

/** The balance paid in the store, by SINPE or in cash, is recorded while the order is ready and owes it (#98). */
export function canRecordPayment(order: Order): boolean {
  return order.estado === 'listo' && order.saldo > 0
}

/** Only a bottle already ordered from the supplier can turn out unavailable (#86). */
export function canMarkUnavailable(order: Order, line: OrderLine): boolean {
  return order.estado === 'encargado' && line.tipo === 'botella' && line.estado === 'encargada'
}

/** Refunds exist only for a closed order or an unavailable line (R30, R31). */
export function mayHaveRefunds(order: Order): boolean {
  return isClosed(order) || order.lineas.some((line) => line.estado === 'no_disponible')
}

const TONES: Record<OrderStatus, string> = {
  pendiente_de_pago: 'due',
  confirmado: 'ok',
  encargado: 'working',
  listo: 'ready',
  entregado: 'off',
  cancelado: 'off',
  vencido: 'bad',
}

/** The class of the state of an order in the panel; its name in words is always next to it. */
export function stateTone(status: OrderStatus): string {
  return `panel-state--${TONES[status]}`
}

/** The steps of an order and the one it is in, or null when it closed without a delivery. */
export function orderStep(order: Order): number | null {
  switch (order.estado) {
    case 'pendiente_de_pago':
      return 0
    case 'confirmado':
    case 'encargado':
      return 1
    case 'listo':
      return 2
    case 'entregado':
      return 4
    default:
      return null
  }
}

/** What the order holds, in a few words for the list: "Oud Nocturno y 2 decants". */
export function productsSummary(order: Order): string {
  const bottles = order.lineas.filter((line) => line.tipo === 'botella')
  const decants = order.lineas.filter((line) => line.tipo === 'decant').length
  const parts = bottles.map((line) => `${line.perfume ?? 'Perfume'}${line.cantidad > 1 ? ` (${line.cantidad})` : ''}`)

  if (decants > 0) {
    parts.push(decants === 1 ? '1 decant' : `${decants} decants`)
  }

  if (parts.length <= 1) {
    return parts[0] ?? 'Sin productos'
  }

  return `${parts.slice(0, -1).join(', ')} y ${parts[parts.length - 1]}`
}

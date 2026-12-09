import type { components } from '@/api/schema'

interface PaymentMethod {
  label: string
  description: string
  buttonLabel: string
  hint: string
  body: Required<components['schemas']['StorePayment']>
}

export const paymentMethods = {
  card: {
    label: 'Tarjeta',
    description: 'Visa o Mastercard, en la página segura de ONVO.',
    buttonLabel: 'tarjeta',
    hint: 'Se abre la página segura de ONVO para pagar con tarjeta.',
    body: { medio: 'tarjeta', pasarela: 'onvo' },
  },
  sinpe: {
    label: 'SINPE Móvil',
    description: 'Pagas desde la app de tu banco con el número que te muestra ONVO.',
    buttonLabel: 'SINPE Móvil',
    hint: 'Se abre la página segura de ONVO con el número y el monto para tu SINPE Móvil.',
    body: { medio: 'sinpe_movil', pasarela: 'onvo' },
  },
  paypal: {
    label: 'PayPal',
    description: 'Con tu cuenta de PayPal. Se cobra en dólares, al tipo de cambio del día.',
    buttonLabel: 'PayPal',
    hint: 'Se abre la página segura de PayPal. El cobro es en dólares.',
    body: { medio: 'tarjeta', pasarela: 'paypal' },
  },
} satisfies Record<string, PaymentMethod>

export type PaymentMethodId = keyof typeof paymentMethods

export function defaultPaymentMethod(gateway?: string | null): PaymentMethodId {
  return gateway === 'paypal' ? 'paypal' : 'card'
}

export function paymentGatewayName(gateway?: string | null): string | null {
  if (gateway === 'onvo') return 'ONVO'
  if (gateway === 'paypal') return 'PayPal'
  return null
}

export function paymentStartError(
  payment: Pick<components['schemas']['PaymentResource'], 'estado' | 'url_pago' | 'consulta_pendiente' | 'pasarela'>,
  retryHint = 'Intenta de nuevo o prueba con otro método.',
): string {
  const name = paymentGatewayName(payment.pasarela) ?? 'La pasarela de pago'

  if (payment.estado === 'fallido') {
    return `${name} no aceptó este cobro. ${retryHint}`
  }

  if (payment.estado === 'vencido') {
    return `El intento de pago con ${name} venció. Intenta de nuevo o elige otro método.`
  }

  if (payment.estado === 'pendiente' && !payment.url_pago && !payment.consulta_pendiente) {
    return `${name} no devolvió un enlace para pagar. Intenta de nuevo o elige otro método.`
  }

  return ''
}

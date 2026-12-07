import type { components } from '@/api/schema'

export type WaitlistEntry = components['schemas']['CustomerWaitlistEntry']

export const TIME_WINDOWS = [
  { value: 'manana', label: 'Por la mañana' },
  { value: 'tarde', label: 'Por la tarde' },
  { value: 'noche', label: 'Por la noche' },
] as const

export type TimeWindow = (typeof TIME_WINDOWS)[number]['value']

const STATUS_LABELS: Record<WaitlistEntry['estado'], string> = {
  en_espera: 'En espera',
  ofrecida: 'Tienes una cita apartada',
  aceptada: 'Aceptada',
  vencida: 'La oferta venció',
  cancelada: 'Saliste de la lista',
}

/** The state of an entry of the waiting list, written for people. */
export function entryStatusLabel(status: WaitlistEntry['estado']): string {
  return STATUS_LABELS[status]
}

export function timeWindowLabel(window: WaitlistEntry['franja']): string {
  return TIME_WINDOWS.find(({ value }) => value === window)?.label ?? 'A cualquier hora'
}

/** How long an offer stays open, rounded down to minutes. The API has the last word when the clocks differ. */
export function remainingTime(expiresAt: string, now: Date): string {
  const minutes = Math.floor((new Date(expiresAt).getTime() - now.getTime()) / 60_000)

  if (minutes < 0) {
    return 'El plazo para aceptar terminó.'
  }

  if (minutes === 0) {
    return 'Te queda menos de un minuto para aceptar.'
  }

  const hours = Math.floor(minutes / 60)
  const parts = [hours > 0 ? `${hours} h` : '', minutes % 60 > 0 ? `${minutes % 60} min` : ''].filter(Boolean)

  return `Te quedan ${parts.join(' ')} para aceptar.`
}

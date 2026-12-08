import type { components } from '@/api/schema'
import { statusLabel } from '@/features/appointments/appointment'
import { addDays } from '@/features/panel/settings/storeTime'
import { perfumeName } from '@/features/storefront/perfumeName'

export type AgendaAppointment = components['schemas']['StaffAppointmentResource']

/** The days of the agenda in view, both included, and the person it is narrowed to. */
export interface AgendaRange {
  desde: string
  hasta: string
  persona: string
}

/** The event that Reverb sends when an appointment changes (Hexagonal #168). */
export const AGENDA_EVENT = 'agenda.actualizada'

/** Whether a text is a real day of the calendar, `2026-12-07`. */
export function isDay(value: string): boolean {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00Z`) : null

  return date !== null && !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}

/** The Monday of the week of a day. */
export function mondayOf(day: string): string {
  return addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7))
}

/** Every day from one to the other. */
export function daysOf(range: Pick<AgendaRange, 'desde' | 'hasta'>): string[] {
  const days: string[] = []

  for (let day = range.desde; day <= range.hasta; day = addDays(day, 1)) {
    days.push(day)
  }

  return days
}

/** The state of an appointment for the staff: "apartada" is a place held while a customer answers an offer. */
export function staffStatusLabel(status: string): string {
  return status === 'apartada' ? 'Apartada por una oferta' : statusLabel(status)
}

/** The class of the state in the panel, which only adds to its word. */
export function statusClass(status: string): string {
  const classes: Record<string, string> = { confirmada: 'ready', apartada: 'due', atendida: 'ok', no_asistio: 'bad' }

  return `panel-state--${classes[status] ?? 'off'}`
}

/** The perfumes to carry, with their brand. The contract only says it is a list, so each one is checked. */
export function perfumesOf(appointment: Pick<AgendaAppointment, 'perfumes'>): { id: string; name: string }[] {
  return appointment.perfumes.flatMap((item) => {
    const { id, marca, nombre } = (item ?? {}) as Record<string, unknown>

    return typeof id === 'string' && typeof nombre === 'string'
      ? [{ id, name: perfumeName(typeof marca === 'string' ? marca : '', nombre) }]
      : []
  })
}

function isNamed(value: unknown): boolean {
  const named = (value ?? {}) as Record<string, unknown>

  return typeof named.id === 'string' && typeof named.nombre === 'string'
}

/** The appointment of an event of the live agenda, or null when the message is not one. */
export function appointmentOfEvent(payload: unknown): AgendaAppointment | null {
  const cita = (payload as { cita?: Partial<AgendaAppointment> } | null)?.cita

  return cita &&
    [cita.id, cita.estado, cita.inicia_en, cita.termina_en].every((field) => typeof field === 'string') &&
    [cita.cliente, cita.servicio, cita.persona].every(isNamed) &&
    Array.isArray(cita.perfumes)
    ? (cita as AgendaAppointment)
    : null
}

/** The half hour an appointment starts in, `09:30`, on the clock of the store that the API writes. */
function halfHourOf(instant: string): string {
  return `${instant.slice(11, 13)}:${Number(instant.slice(14, 16)) < 30 ? '00' : '30'}`
}

/** The half hours of a day, from its first appointment to the one that starts last. */
export function halfHoursOf(appointments: Pick<AgendaAppointment, 'inicia_en'>[]): string[] {
  const starts = appointments.map((item) => halfHourOf(item.inicia_en)).sort()
  const first = starts[0] ?? ''
  const last = starts[starts.length - 1] ?? ''

  return Array.from({ length: 48 }, (_, index) => `${String(Math.floor(index / 2)).padStart(2, '0')}:${index % 2 ? '30' : '00'}`)
    .filter((hour) => hour >= first && hour <= last)
}

/** The appointments of a person that start in a half hour. */
export function appointmentsAt(appointments: AgendaAppointment[], hour: string, person: string): AgendaAppointment[] {
  return appointments.filter((item) => item.persona.id === person && halfHourOf(item.inicia_en) === hour)
}

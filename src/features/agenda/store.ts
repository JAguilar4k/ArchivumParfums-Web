import { defineStore } from 'pinia'
import { ref } from 'vue'

import { api } from '@/api/client'
import { callApi, type ApiProblem } from '@/api/problem'
import { calendarDayOf } from '@/features/appointments/time'
import type { AgendaAppointment, AgendaRange } from './agenda'

/**
 * The appointments of the days in view (#13). The view asks for them with `load`, and the live updates (#16) change
 * them one by one with `apply`, by the identifier of the appointment: a repeated event changes nothing.
 */
export const useAgendaStore = defineStore('agenda', () => {
  const range = ref<AgendaRange | null>(null)
  const appointments = ref<AgendaAppointment[]>([])
  const loading = ref(false)
  const problem = ref<ApiProblem | null>(null)
  let generation = 0
  // An event that arrives during a request may be newer than its answer.
  let changedDuringRequest = false

  /** Shows other days: the ones in view leave at once. */
  async function load(next: AgendaRange): Promise<void> {
    range.value = next
    appointments.value = []
    loading.value = true
    problem.value = null
    await request()
  }

  /** Asks again for the same days without hiding them, as after a lost connection. */
  async function refresh(): Promise<boolean> {
    return request()
  }

  async function request(): Promise<boolean> {
    const current = ++generation
    const asked = range.value

    if (!asked) return false

    changedDuringRequest = false
    const { desde, hasta, persona } = asked
    const outcome = await callApi(() =>
      api.GET('/panel/citas', { params: { query: { desde, hasta, ...(persona ? { persona } : {}) } } }),
    )

    if (current !== generation) return false

    if (changedDuringRequest) {
      return request()
    }

    // A refresh that fails keeps the appointments in view.
    if (outcome.problem) {
      problem.value = loading.value ? outcome.problem : problem.value
    } else {
      appointments.value = sorted(outcome.data.data)
      problem.value = null
    }

    loading.value = false

    return !outcome.problem
  }

  /** Puts a changed appointment in its place, or takes it out when it left the days or the person in view. */
  function apply(appointment: AgendaAppointment): void {
    if (!range.value) return

    changedDuringRequest = true
    const { desde, hasta, persona } = range.value
    const day = calendarDayOf(appointment.inicia_en)
    const others = appointments.value.filter((item) => item.id !== appointment.id)
    const inView = day >= desde && day <= hasta && (!persona || persona === appointment.persona.id)

    appointments.value = inView ? sorted([...others, appointment]) : others
  }

  /** Changes the state of an appointment in view. */
  function setStatus(id: string, estado: string): void {
    appointments.value = appointments.value.map((item) => (item.id === id ? { ...item, estado } : item))
  }

  /** Forgets the agenda, so the next account of the tab never sees it. */
  function clear(): void {
    generation++
    range.value = null
    appointments.value = []
    loading.value = false
    problem.value = null
  }

  return { range, appointments, loading, problem, load, refresh, apply, setStatus, clear }
})

function sorted(appointments: AgendaAppointment[]): AgendaAppointment[] {
  return [...appointments].sort((a, b) => Date.parse(a.inicia_en) - Date.parse(b.inicia_en))
}

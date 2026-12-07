<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import { RouterLink, useRoute, useRouter, type LocationQueryRaw } from 'vue-router'

import { api } from '@/api/client'
import { callApi, type ApiProblem } from '@/api/problem'
import { calendarDayOf, formatCalendarDay, formatHour, todayIn } from '@/features/appointments/time'
import ConfirmAction from '@/features/panel/ConfirmAction.vue'
import { textFromQuery } from '@/features/panel/query'
import { addDays } from '@/features/panel/settings/storeTime'
import { useSessionStore } from '@/features/session/store'
import { loadProfile } from '@/features/storefront/publicStore'
import ErrorState from '@/shared/ErrorState.vue'
import LoadingState from '@/shared/LoadingState.vue'
import ProblemNotice from '@/shared/ProblemNotice.vue'
import { listen } from '@/shared/realtime/listen'
import { useApiData } from '@/shared/useApiData'
import {
  AGENDA_EVENT,
  appointmentOfEvent,
  daysOf,
  isDay,
  mondayOf,
  perfumesOf,
  staffStatusLabel,
  statusClass,
  type AgendaAppointment,
} from './agenda'
import { useAgendaStore } from './store'

/**
 * "Agenda" of the staff (#13): the appointments of a day or of a week, from `GET /panel/citas`, with the hours of the
 * store. The owner sees those of everyone and may narrow them to one person; a collaborator only receives their own,
 * because the API filters them. Who attended marks a confirmed appointment as attended or not, after a confirmation.
 * The open agenda changes by itself with the events of Reverb (#16).
 */
const route = useRoute()
const router = useRouter()
const session = useSessionStore()
const agenda = useAgendaStore()

const isOwner = computed(() => session.role === 'dueno')
const members = useApiData(() => callApi(() => api.GET('/panel/personal')))
if (isOwner.value) void members.reload()

const zone = ref<string | null>(null)
const today = computed(() => todayIn(zone.value ?? 'America/Costa_Rica'))
const week = computed(() => route.query.vista === 'semana')
const day = computed(() => {
  const asked = textFromQuery(route.query.fecha)

  return isDay(asked) ? asked : today.value
})
const person = computed(() => (isOwner.value ? textFromQuery(route.query.persona) : ''))
const range = computed(() => {
  const desde = week.value ? mondayOf(day.value) : day.value

  return { desde, hasta: week.value ? addDays(desde, 6) : desde, persona: person.value }
})

const heading = useTemplateRef<HTMLElement>('heading')
const notice = ref('')
const attendanceProblem = ref<ApiProblem | null>(null)
const offline = ref(false)
const refreshFailed = ref(false)
const refreshing = ref(false)
const refreshButton = useTemplateRef<HTMLButtonElement>('refreshButton')
let refreshVersion = 0
const filterDay = ref('')
const filterPerson = ref('')

const days = computed(() =>
  daysOf(range.value).map((date) => ({
    date,
    name: formatCalendarDay(date),
    appointments: agenda.appointments.filter((item) => calendarDayOf(item.inicia_en) === date),
  })),
)
const period = computed(() =>
  week.value
    ? `Semana del ${formatCalendarDay(range.value.desde)} al ${formatCalendarDay(range.value.hasta)}`
    : formatCalendarDay(range.value.desde),
)
const summary = computed(() => {
  const count = agenda.appointments.length

  return `${period.value}: ${count === 0 ? 'sin citas' : count === 1 ? '1 cita' : `${count} citas`}.`
})
const step = computed(() => (week.value ? 7 : 1))

/** The same agenda with something else: each link keeps the view, the day and the person it does not change. */
function queryWith(changes: { vista?: string; fecha?: string; persona?: string }): LocationQueryRaw {
  const next = { vista: week.value ? 'semana' : '', fecha: textFromQuery(route.query.fecha), persona: person.value, ...changes }

  return { vista: next.vista || undefined, fecha: next.fecha || undefined, persona: next.persona || undefined }
}

function applyFilter(): void {
  void router.push({ name: 'agenda', query: queryWith({ fecha: filterDay.value, persona: filterPerson.value }) })
}

function showRange(): void {
  filterDay.value = day.value
  filterPerson.value = person.value
  notice.value = ''
  attendanceProblem.value = null
  void agenda.load(range.value)
}

async function start(): Promise<void> {
  const slug = session.account?.tienda?.slug
  const profile = slug ? await loadProfile(slug) : null

  zone.value = profile?.data?.data.zona_horaria ?? 'America/Costa_Rica'
}

// The days depend on the clock of the store, so the first request waits for it.
watch([zone, () => `${range.value.desde}|${range.value.hasta}|${range.value.persona}`], () => {
  if (zone.value && route.name === 'agenda') showRange()
})
void start()

function attendance(appointment: AgendaAppointment, asistio: boolean) {
  return async () => {
    notice.value = ''
    attendanceProblem.value = null
    const outcome = await callApi(() =>
      api.POST('/panel/citas/{cita}/asistencia', { params: { path: { cita: appointment.id } }, body: { asistio } }),
    )

    if (outcome.problem?.kind === 'conflict') {
      await agenda.refresh()

      // The appointment changed in the meantime, so its buttons left with the message they would have shown.
      if (agenda.appointments.find((item) => item.id === appointment.id)?.estado !== 'confirmada') {
        attendanceProblem.value = outcome.problem
        await focusHeading()
      }
    }

    return outcome
  }
}

async function marked(appointment: AgendaAppointment, estado: string): Promise<void> {
  agenda.setStatus(appointment.id, estado)
  notice.value = `La cita de ${appointment.cliente.nombre} quedó como «${staffStatusLabel(estado)}».`
  await focusHeading()
}

async function focusHeading(): Promise<void> {
  await nextTick()
  heading.value?.focus()
}

async function refreshAgenda(): Promise<void> {
  const version = ++refreshVersion
  refreshing.value = true
  const updated = await agenda.refresh()
  if (version !== refreshVersion) return

  refreshing.value = false
  if (updated) {
    const restoreFocus = refreshButton.value === document.activeElement
    offline.value = false
    refreshFailed.value = false
    if (restoreFocus) await focusHeading()
  } else if (offline.value) {
    refreshFailed.value = true
  }
}

// The owner listens to the whole store and a collaborator to their own appointments (#16).
const account = session.account
const channel = isOwner.value
  ? account?.tienda && `business.${account.tienda.id}.agenda`
  : account?.persona_id && `member.${account.persona_id}.agenda`
const stopListening = channel
  ? listen({
      channel,
      event: AGENDA_EVENT,
      onEvent: (payload) => {
        const appointment = appointmentOfEvent(payload)

        if (appointment) agenda.apply(appointment)
      },
      onReady: () => {
        void refreshAgenda()
      },
      onConnection: (connected) => {
        if (!connected) {
          refreshVersion++
          refreshing.value = false
          offline.value = true
        }
      },
    })
  : () => {}

onBeforeUnmount(() => {
  refreshVersion++
  stopListening()
  agenda.clear()
})
</script>

<template>
  <div class="agenda">
    <div class="panel-head">
      <div>
        <p class="panel-head__eyebrow">Agenda</p>
        <h1 ref="heading" tabindex="-1">Agenda</h1>
        <p class="panel-head__lead">
          {{ isOwner ? 'Las citas de la tienda' : 'Tus citas' }} y los perfumes que hay que llevar. Las horas son las de la
          tienda.
        </p>
      </div>
    </div>

    <nav aria-label="Vista de la agenda">
      <ul class="panel-tabs">
        <li>
          <RouterLink :to="{ name: 'agenda', query: queryWith({ vista: '' }) }" :aria-current="week ? undefined : 'page'">Día</RouterLink>
        </li>
        <li>
          <RouterLink :to="{ name: 'agenda', query: queryWith({ vista: 'semana' }) }" :aria-current="week ? 'page' : undefined">Semana</RouterLink>
        </li>
      </ul>
    </nav>

    <form class="panel-toolbar" aria-label="Elegir los días de la agenda" @submit.prevent="applyFilter">
      <div class="form-field">
        <label for="agenda-fecha">Día</label>
        <input id="agenda-fecha" v-model="filterDay" type="date" name="fecha" />
      </div>
      <div v-if="isOwner" class="form-field">
        <label for="agenda-persona">Quién atiende</label>
        <select id="agenda-persona" v-model="filterPerson" name="persona">
          <option value="">Todas las personas</option>
          <option v-for="member in members.data.value?.data ?? []" :key="member.id" :value="member.id">{{ member.nombre }}</option>
        </select>
      </div>
      <button type="submit" class="button--secondary">Ver la agenda</button>
    </form>

    <nav class="panel-pages" aria-label="Cambiar de días">
      <RouterLink :to="{ name: 'agenda', query: queryWith({ fecha: addDays(day, -step) }) }">{{ week ? 'Semana anterior' : 'Día anterior' }}</RouterLink>
      <RouterLink :to="{ name: 'agenda', query: queryWith({ fecha: '' }) }">Hoy</RouterLink>
      <RouterLink :to="{ name: 'agenda', query: queryWith({ fecha: addDays(day, step) }) }">{{ week ? 'Semana siguiente' : 'Día siguiente' }}</RouterLink>
    </nav>

    <p class="status-message" role="status">
      <template v-if="offline">
        {{ refreshFailed ? 'Sin conexión: no se pudo actualizar la agenda. ' : 'Sin conexión: la agenda se pondrá al día cuando vuelva. ' }}
      </template>{{ notice }}
    </p>
    <button
      v-if="offline && refreshFailed"
      ref="refreshButton"
      type="button"
      class="button--secondary"
      :aria-disabled="refreshing || undefined"
      @click="!refreshing && refreshAgenda()"
    >
      Actualizar la agenda
    </button>
    <ProblemNotice v-if="attendanceProblem" :problem="attendanceProblem" />

    <LoadingState v-if="!zone || agenda.loading" message="Cargando la agenda…" />
    <ErrorState v-else-if="agenda.problem" :problem="agenda.problem" @retry="showRange" />
    <template v-else>
      <p class="results-summary" role="status">{{ summary }}</p>
      <section v-for="item in days" :key="item.date" class="panel-section" :aria-labelledby="`agenda-${item.date}`">
        <h2 :id="`agenda-${item.date}`" class="agenda__day">{{ item.name }}<template v-if="item.date === today"> (hoy)</template></h2>
        <p v-if="item.appointments.length === 0">Sin citas.</p>
        <div v-else class="panel-table" role="region" :aria-label="`Citas del ${item.name}`" tabindex="0">
          <table>
            <caption class="visually-hidden">Citas del {{ item.name }}</caption>
            <thead>
              <tr>
                <th scope="col">Hora</th>
                <th scope="col">Cliente</th>
                <th scope="col">Servicio y perfumes</th>
                <th scope="col">Estado</th>
                <th scope="col"><span class="visually-hidden">Asistencia</span></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="appointment in item.appointments" :key="appointment.id">
                <td class="agenda__hour">{{ formatHour(appointment.inicia_en) }} <small>a {{ formatHour(appointment.termina_en) }}</small></td>
                <td :id="`cita-${appointment.id}`">{{ appointment.cliente.nombre }}</td>
                <td>
                  {{ appointment.servicio.nombre }}
                  <small v-if="perfumesOf(appointment).length">Llevar: {{ perfumesOf(appointment).map((perfume) => perfume.name).join(', ') }}</small>
                  <small v-else>Sin perfumes elegidos</small>
                  <small v-if="isOwner">Atiende: {{ appointment.persona.nombre }}</small>
                </td>
                <td><span class="panel-state" :class="statusClass(appointment.estado)">{{ staffStatusLabel(appointment.estado) }}</span></td>
                <td>
                  <div v-if="appointment.estado === 'confirmada'" class="panel-table__actions">
                    <ConfirmAction
                      label="Atendida"
                      :question="`¿Marcar la cita de ${appointment.cliente.nombre} como atendida? No se puede cambiar después.`"
                      confirm-label="Sí, fue atendida"
                      :described-by="`cita-${appointment.id}`"
                      :run="attendance(appointment, true)"
                      secondary
                      @done="marked(appointment, $event.data.estado)"
                    />
                    <ConfirmAction
                      label="No asistió"
                      :question="`¿Marcar que ${appointment.cliente.nombre} no asistió? No se puede cambiar después.`"
                      confirm-label="Sí, no asistió"
                      :described-by="`cita-${appointment.id}`"
                      :run="attendance(appointment, false)"
                      secondary
                      @done="marked(appointment, $event.data.estado)"
                    />
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.agenda .panel-pages {
  margin-block-end: 1.25rem;
}

.agenda__hour {
  white-space: nowrap;
}

.agenda .panel-table tbody tr > :first-child {
  border-inline-start: 3px solid var(--color-accent);
  background: var(--color-surface-alt);
  font-variant-numeric: tabular-nums;
}

.agenda__day::first-letter {
  text-transform: uppercase;
}
</style>

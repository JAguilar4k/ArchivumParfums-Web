<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import { RouterLink, useRoute, useRouter, type LocationQueryRaw } from 'vue-router'

import { api } from '@/api/client'
import { callApi, type ApiProblem } from '@/api/problem'
import { calendarDayOf, formatCalendarDay, todayIn } from '@/features/appointments/time'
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
  appointmentsAt,
  daysOf,
  halfHoursOf,
  isDay,
  mondayOf,
  staffStatusLabel,
  type AgendaAppointment,
} from './agenda'
import AgendaCard from './AgendaCard.vue'
import { useAgendaStore } from './store'

/**
 * "Agenda" of the staff (#13): the appointments of a day or of a week, from `GET /panel/citas`, with the hours of the
 * store. The API filters the appointments by the scope of the session.
 * The open agenda changes by itself with the events of Reverb (#16).
 */
const route = useRoute()
const router = useRouter()
const session = useSessionStore()
const agenda = useAgendaStore()

const canViewAll = computed(() => session.can('appointments:view-all'))
const canFilterPeople = computed(() => canViewAll.value && session.can('staff:manage'))
const members = useApiData(() => callApi(() => api.GET('/panel/personal')))
watch(canFilterPeople, (allowed) => {
  if (allowed) void members.reload()
}, { immediate: true })

const zone = ref<string | null>(null)
const today = computed(() => todayIn(zone.value ?? 'America/Costa_Rica'))
const week = computed(() => route.query.vista === 'semana')
const day = computed(() => {
  const asked = textFromQuery(route.query.fecha)

  return isDay(asked) ? asked : today.value
})
const person = computed(() => (canFilterPeople.value ? textFromQuery(route.query.persona) : ''))
const range = computed(() => {
  const desde = week.value ? mondayOf(day.value) : day.value

  return { desde, hasta: week.value ? addDays(desde, 6) : desde, persona: person.value }
})

const heading = useTemplateRef<HTMLElement>('heading')
const notice = ref('')
const filterNotice = ref('')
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
/** The columns of a day: who attends appointments, and anyone else with an appointment that day. */
const people = computed(() => {
  const columns = new Map<string, { id: string; nombre: string }>()

  for (const member of (canFilterPeople.value ? members.data.value?.data : []) ?? []) {
    if (member.atiende_citas && member.activo && (!person.value || member.id === person.value)) columns.set(member.id, member)
  }
  for (const { persona } of agenda.appointments) {
    if (!columns.has(persona.id)) columns.set(persona.id, persona)
  }

  return [...columns.values()]
})
const step = computed(() => (week.value ? 7 : 1))

/** The same agenda with something else: each link keeps the view, the day and the person it does not change. */
function queryWith(changes: { vista?: string; fecha?: string; persona?: string }): LocationQueryRaw {
  const next = { vista: week.value ? 'semana' : '', fecha: textFromQuery(route.query.fecha), persona: filterPerson.value, ...changes }

  return { vista: next.vista || undefined, fecha: next.fecha || undefined, persona: next.persona || undefined }
}

function changeDay(): void {
  const date = filterDay.value
  if (!date) filterDay.value = today.value
  void router.replace({ name: 'agenda', query: queryWith({ fecha: date }) })
}

function changePerson(): void {
  void router.replace({ name: 'agenda', query: queryWith({ persona: filterPerson.value }) })
}

watch([() => route.query, today, person], ([query], [previousQuery]) => {
  if (route.name !== 'agenda') return

  filterDay.value = day.value
  filterPerson.value = person.value
  if (previousQuery && (query.fecha !== previousQuery.fecha || query.persona !== previousQuery.persona || query.vista !== previousQuery.vista)) {
    const member = members.data.value?.data.find((item) => item.id === person.value)
    const selected = member ? `, atiende ${member.nombre}` : canViewAll.value && !person.value ? ', todas las personas' : ''
    filterNotice.value = `Agenda: ${period.value}${selected}.`
  }
}, { immediate: true })

function showRange(): void {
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

function canMarkAttendance(appointment: AgendaAppointment): boolean {
  return appointment.estado === 'confirmada' && session.can('appointments:attendance') &&
    (canViewAll.value || appointment.persona.id === session.account?.persona_id)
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

const channel = computed(() => {
  const account = session.account
  if (canViewAll.value && account?.tienda) return `business.${account.tienda.id}.agenda`
  if (session.can('appointments:view-own') && account?.persona_id) return `member.${account.persona_id}.agenda`
  return null
})
watch(channel, (channel, _, onCleanup) => {
  if (!channel) return
  onCleanup(listen({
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
  }))
}, { immediate: true })

onBeforeUnmount(() => {
  refreshVersion++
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
          {{ canViewAll ? 'Las citas de la tienda' : 'Tus citas' }} y los perfumes que hay que llevar. Las horas son las de la
          tienda.
        </p>
      </div>
      <div class="form-actions">
        <RouterLink class="button button--secondary" :to="{ name: 'panel-calendar' }">Mi Google Calendar</RouterLink>
        <RouterLink v-if="session.can('business:configure')" class="button button--secondary" :to="{ name: 'panel-blocks' }">Bloquear un horario</RouterLink>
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

    <div v-if="canFilterPeople" class="panel-toolbar">
      <div class="form-field">
        <label for="agenda-persona">Quién atiende</label>
        <select id="agenda-persona" v-model="filterPerson" name="persona" @change="changePerson">
          <option value="">Todas las personas</option>
          <option v-for="member in members.data.value?.data ?? []" :key="member.id" :value="member.id">{{ member.nombre }}</option>
        </select>
      </div>
    </div>

    <nav class="panel-pages" aria-label="Cambiar de días">
      <div class="form-field">
        <label for="agenda-fecha">Día</label>
        <input id="agenda-fecha" v-model="filterDay" type="date" name="fecha" @change="changeDay" />
      </div>
      <RouterLink :to="{ name: 'agenda', query: queryWith({ fecha: addDays(day, -step) }) }">{{ week ? 'Semana anterior' : 'Día anterior' }}</RouterLink>
      <RouterLink :to="{ name: 'agenda', query: queryWith({ fecha: '' }) }">Hoy</RouterLink>
      <RouterLink :to="{ name: 'agenda', query: queryWith({ fecha: addDays(day, step) }) }">{{ week ? 'Semana siguiente' : 'Día siguiente' }}</RouterLink>
    </nav>

    <p class="status-message" :class="{ 'visually-hidden': !offline && !notice }" role="status">
      <template v-if="offline">
        {{ refreshFailed ? 'Sin conexión: no se pudo actualizar la agenda. ' : 'Sin conexión: la agenda se pondrá al día cuando vuelva. ' }}
      </template>{{ notice }}
      <span v-if="filterNotice" class="visually-hidden">{{ filterNotice }}</span>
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
      <!-- A single day already names itself in its heading: the count stays for screen readers only, so the day is not read twice on screen. -->
      <p v-if="week || agenda.appointments.length" :class="week ? 'results-summary' : 'results-summary visually-hidden'" role="status">{{ summary }}</p>
      <section v-for="item in days" :key="item.date" class="panel-section" :aria-labelledby="`agenda-${item.date}`">
        <h2 :id="`agenda-${item.date}`" class="agenda__day">{{ item.name }}<template v-if="item.date === today"> (hoy)</template></h2>
        <p v-if="item.appointments.length === 0">Sin citas.</p>
        <div v-else-if="week" class="agenda__list">
          <AgendaCard v-for="appointment in item.appointments" :key="appointment.id" :appointment="appointment" :show-person="canViewAll">
            <div v-if="canMarkAttendance(appointment)" class="agenda__actions">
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
          </AgendaCard>
        </div>
        <div v-else class="panel-table" role="region" :aria-label="`Citas del ${item.name}`" tabindex="0">
          <table class="agenda__grid" :style="{ minWidth: `${5 + people.length * 15}rem` }">
            <caption class="visually-hidden">Citas del {{ item.name }}, por hora y persona</caption>
            <thead>
              <tr>
                <th scope="col" class="agenda__hour">Hora</th>
                <th v-for="column in people" :key="column.id" scope="col">{{ column.nombre }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="hour in halfHoursOf(item.appointments)" :key="hour">
                <th scope="row" class="agenda__hour">{{ hour }}</th>
                <td v-for="column in people" :key="column.id">
                  <AgendaCard v-for="appointment in appointmentsAt(item.appointments, hour, column.id)" :key="appointment.id" :appointment="appointment" :show-person="false">
                    <div v-if="canMarkAttendance(appointment)" class="agenda__actions">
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
                  </AgendaCard>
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
  align-items: end;
  justify-content: start;
  margin-block-end: 1.25rem;
}

.agenda .panel-pages a {
  min-height: 3rem;
}

.agenda__list {
  display: grid;
  gap: 0.75rem;
}

.agenda__grid {
  table-layout: fixed;
}

.agenda__grid :is(th, td) + :is(th, td) {
  border-inline-start: 1px solid var(--color-divider);
}

.agenda__grid thead th:not(.agenda__hour) {
  color: var(--color-text);
  font-size: 1rem;
  letter-spacing: 0;
  text-transform: none;
  white-space: normal;
}

.agenda__grid tbody :is(th, td) {
  height: 3.5rem;
  padding: 0.4rem;
  vertical-align: top;
}

.agenda__grid .agenda__hour {
  width: 5rem;
  padding: 0.75rem;
}

.agenda__grid tbody .agenda__hour {
  color: var(--color-text-muted);
  font-size: 0.875rem;
  font-variant-numeric: tabular-nums;
  font-weight: 400;
}

.agenda__grid td > * + * {
  margin-block-start: 0.4rem;
}

.agenda__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-block-start: 0.5rem;
}

.agenda__day::first-letter {
  text-transform: uppercase;
}
</style>

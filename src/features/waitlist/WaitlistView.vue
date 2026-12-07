<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, useTemplateRef } from 'vue'
import { RouterLink } from 'vue-router'

import { api } from '@/api/client'
import { callApi, type ApiProblem } from '@/api/problem'
import AppointmentsNav from '@/features/appointments/AppointmentsNav.vue'
import { appointmentTitle } from '@/features/appointments/appointment'
import { formatCalendarDay, formatDay, formatHours } from '@/features/appointments/time'
import ConfirmAction from '@/features/panel/ConfirmAction.vue'
import { defaultBusinessSlug } from '@/shared/config'
import EmptyState from '@/shared/EmptyState.vue'
import ErrorState from '@/shared/ErrorState.vue'
import LoadingState from '@/shared/LoadingState.vue'
import ProblemNotice from '@/shared/ProblemNotice.vue'
import { useApiData } from '@/shared/useApiData'
import { entryStatusLabel, remainingTime, timeWindowLabel, type WaitlistEntry } from './waitlist'

/**
 * "Mi lista de espera" (#14), from `GET /cuenta/lista-de-espera`: the days the customer waits for and the appointments
 * the stores hold for them. An offer says how long it stays open and is accepted with one button; if it expired first,
 * the API answers 409, the page shows its message and loads the list again.
 */
const entries = useApiData(
  () => callApi(() => api.GET('/cuenta/lista-de-espera')),
  (result) => result.data.length === 0,
)
const now = ref(new Date())
const notice = ref('')
const problem = ref<ApiProblem | null>(null)
const accepting = ref<string | null>(null)
const heading = useTemplateRef<HTMLElement>('heading')
let clock: ReturnType<typeof setInterval> | undefined

const title = (entry: WaitlistEntry) => `${entry.servicio.nombre}, el ${formatCalendarDay(entry.fecha)}`
const path = (entry: WaitlistEntry) => ({ params: { path: { entrada: entry.id } } })
const leave = (entry: WaitlistEntry) => callApi(() => api.DELETE('/cuenta/lista-de-espera/{entrada}', path(entry)))

/** Loads the list again and moves the focus to the title, because the button that was used disappears. */
async function refresh(message: string): Promise<void> {
  notice.value = message
  await entries.reload()
  await nextTick()
  heading.value?.focus()
}

async function accept(entry: WaitlistEntry): Promise<void> {
  if (accepting.value) {
    return
  }

  accepting.value = entry.id
  problem.value = null
  notice.value = ''
  const outcome = await callApi(() => api.POST('/cuenta/lista-de-espera/{entrada}/aceptacion', path(entry)))
  accepting.value = null
  problem.value = outcome.problem

  if (!outcome.problem) {
    await refresh('Tu cita quedó confirmada.')
  } else if (outcome.problem.kind === 'conflict') {
    await refresh('')
  }
}

onMounted(() => {
  clock = setInterval(() => (now.value = new Date()), 30_000)
  void entries.reload()
})
onUnmounted(() => clearInterval(clock))
</script>

<template>
  <div class="page waitlist">
    <h1 ref="heading" tabindex="-1">Mi lista de espera</h1>
    <AppointmentsNav />
    <!-- Always in the page, so screen readers announce what an action did. -->
    <p class="results-summary" role="status">{{ notice }}</p>
    <ProblemNotice v-if="problem" :problem="problem" />

    <LoadingState v-if="entries.loading.value" message="Cargando tu lista de espera…" />
    <ErrorState v-else-if="entries.problem.value" :problem="entries.problem.value" @retry="entries.reload" />
    <EmptyState v-else-if="entries.empty.value" message="No estás en ninguna lista de espera.">
      <RouterLink :to="{ name: 'book-appointment', params: { tienda: defaultBusinessSlug() } }" class="action-link">
        Reservar una cita de prueba
      </RouterLink>
    </EmptyState>
    <ul v-else-if="entries.data.value" class="card-list waitlist__entries">
      <li v-for="entry in entries.data.value.data" :key="entry.id" class="card">
        <h2>{{ title(entry) }}</h2>
        <dl class="facts">
          <div>
            <dt>Tienda</dt>
            <dd>{{ entry.tienda.nombre }}</dd>
          </div>
          <div>
            <dt>Estado</dt>
            <dd>{{ entryStatusLabel(entry.estado) }}</dd>
          </div>
          <div v-if="entry.estado === 'en_espera'">
            <dt>Hora que prefieres</dt>
            <dd>{{ timeWindowLabel(entry.franja) }}</dd>
          </div>
          <div v-if="entry.persona && !entry.cita">
            <dt>Persona que prefieres</dt>
            <dd>{{ entry.persona.nombre }}</dd>
          </div>
          <template v-if="entry.estado === 'ofrecida' && entry.cita">
            <div>
              <dt>Cita apartada</dt>
              <dd>
                {{ formatDay(entry.cita.inicia_en) }}, de {{ formatHours(entry.cita.inicia_en, entry.cita.termina_en) }}
              </dd>
            </div>
            <div>
              <dt>Te atiende</dt>
              <dd>{{ entry.cita.persona.nombre }}</dd>
            </div>
          </template>
        </dl>

        <template v-if="entry.estado === 'ofrecida' && entry.oferta_vence_en">
          <p :id="`plazo-${entry.id}`"><strong>{{ remainingTime(entry.oferta_vence_en, now) }}</strong></p>
          <div class="form-actions">
            <button
              type="button"
              :aria-describedby="`plazo-${entry.id}`"
              :aria-disabled="accepting ? 'true' : undefined"
              @click="accept(entry)"
            >
              {{ accepting === entry.id ? 'Aceptando…' : 'Aceptar la cita' }}
            </button>
          </div>
        </template>
        <ConfirmAction
          v-else-if="entry.estado === 'en_espera'"
          label="Salir de la lista"
          secondary
          :question="`¿Salir de la lista de espera de ${title(entry)}? Pierdes tu turno.`"
          confirm-label="Sí, salir de la lista"
          keep-label="No, seguir en la lista"
          :run="() => leave(entry)"
          @done="refresh('Saliste de la lista de espera.')"
        />
        <RouterLink
          v-else-if="entry.estado === 'aceptada' && entry.cita"
          :to="{ name: 'appointment', params: { cita: entry.cita.id } }"
          class="action-link"
        >
          {{ appointmentTitle(entry.cita) }}
        </RouterLink>
      </li>
    </ul>
  </div>
</template>

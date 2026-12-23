<script setup lang="ts">
import { computed, nextTick, onMounted, ref, useTemplateRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { api } from '@/api/client'
import { callApi, type ApiProblem } from '@/api/problem'
import { formatDay } from '@/features/appointments/time'
import ConfirmAction from '@/features/panel/ConfirmAction.vue'
import { textFromQuery } from '@/features/panel/query'
import ErrorState from '@/shared/ErrorState.vue'
import LoadingState from '@/shared/LoadingState.vue'
import { leaveTo } from '@/shared/navigation'
import ProblemNotice from '@/shared/ProblemNotice.vue'
import { useApiData } from '@/shared/useApiData'

/**
 * "Mi Google Calendar" (JAguilar4k/ArchivumParfums-Hexagonal#181): each person who attends appointments connects their
 * own calendar. Google returns to this same view with a `code` and a `state`, which go to the API in the body and leave
 * the address right away.
 */
const route = useRoute()
const router = useRouter()

const heading = useTemplateRef<HTMLElement>('heading')
const notice = ref('')
const connecting = ref(false)
const finishing = ref(false)
const problem = ref<ApiProblem | null>(null)
const cancelled = ref(false)
const connection = useApiData(() => callApi(() => api.GET('/panel/calendario/conexion')))
const current = computed(() => connection.data.value?.data ?? null)
const problemMessages = computed(() => Object.values(problem.value?.fieldErrors ?? {}).flat())

async function connect(): Promise<void> {
  if (connecting.value) return

  connecting.value = true
  problem.value = null
  cancelled.value = false
  notice.value = ''
  const outcome = await callApi(() => api.POST('/panel/calendario/conexion'))

  if (outcome.problem) {
    problem.value = outcome.problem
    connecting.value = false

    return
  }

  leaveTo(outcome.data.data.url)
}

async function finish(code: string, state: string): Promise<void> {
  finishing.value = true
  const outcome = await callApi(() => api.POST('/panel/calendario/conexion/autorizacion', { body: { code, state } }))
  problem.value = outcome.problem
  await connection.reload()
  finishing.value = false

  if (!outcome.problem) await announce('Tu Google Calendar quedó conectado.')
}

async function disconnected(): Promise<void> {
  await connection.reload()
  await announce('Tu Google Calendar quedó desconectado. Tus citas no cambiaron.')
}

async function announce(text: string): Promise<void> {
  notice.value = text
  await nextTick()
  heading.value?.focus()
}

onMounted(async () => {
  if (route.name !== 'panel-calendar-return') {
    await connection.reload()

    return
  }

  const code = textFromQuery(route.query.code)
  const state = textFromQuery(route.query.state)
  finishing.value = code !== '' && state !== ''
  cancelled.value = !finishing.value
  await router.replace({ name: 'panel-calendar' })

  if (finishing.value) await finish(code, state)
  else await connection.reload()
})
</script>

<template>
  <div class="calendar">
    <div class="panel-head">
      <div>
        <p class="panel-head__eyebrow">Agenda</p>
        <h1 ref="heading" tabindex="-1">Mi Google Calendar</h1>
        <p class="panel-head__lead">Conecta tu calendario para tener tus citas junto al resto de tus compromisos.</p>
      </div>
    </div>

    <p class="status-message" :class="{ 'visually-hidden': !notice }" role="status">{{ notice }}</p>

    <LoadingState v-if="finishing" message="Conectando tu calendario…" />
    <LoadingState v-else-if="connection.loading.value" message="Consultando tu calendario…" />
    <ErrorState v-else-if="connection.problem.value" :problem="connection.problem.value" @retry="connection.reload" />
    <section v-else-if="current" class="panel-section" aria-labelledby="calendar-state">
      <h2 id="calendar-state">
        {{ current.requiere_reconexion ? 'Hay que conectarlo de nuevo' : current.conectado ? 'Conectado' : 'Sin conectar' }}
      </h2>
      <p v-if="current.requiere_reconexion">Google dejó de aceptar la conexión. Tus citas siguen en la agenda de la tienda.</p>
      <p v-else-if="current.conectado_en">Tu calendario está conectado desde el {{ formatDay(current.conectado_en) }}.</p>
      <template v-else>
        <p>Google te pedirá dos permisos y hay que aceptar ambos:</p>
        <ul>
          <li>Escribir eventos, para agregar tus citas con el servicio, los perfumes y el lugar.</li>
          <li>Leer tus horas ocupadas. La tienda no ve el nombre ni el detalle de tus eventos.</li>
        </ul>
      </template>

      <p v-if="cancelled" role="alert">No se completó el permiso en Google, así que nada cambió.</p>
      <ProblemNotice v-if="problem" :problem="problem">
        <p v-for="message in problemMessages" :key="message">{{ message }}</p>
      </ProblemNotice>

      <div class="form-actions">
        <button v-if="!current.conectado || current.requiere_reconexion" type="button" :aria-disabled="connecting || undefined" @click="connect">
          {{ connecting ? 'Abriendo Google…' : current.conectado ? 'Conectar de nuevo' : 'Conectar con Google' }}
        </button>
        <ConfirmAction
          v-if="current.conectado"
          label="Desconectar"
          question="¿Desconectar tu Google Calendar? Tus citas en la tienda no cambian."
          confirm-label="Sí, desconectar"
          secondary
          :run="() => callApi(() => api.DELETE('/panel/calendario/conexion'))"
          @done="disconnected"
        />
      </div>
    </section>
  </div>
</template>

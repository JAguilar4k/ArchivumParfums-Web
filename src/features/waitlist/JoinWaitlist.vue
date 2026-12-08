<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from 'vue'
import { RouterLink } from 'vue-router'

import { api } from '@/api/client'
import { callApi, type ApiProblem } from '@/api/problem'
import { formatCalendarDay } from '@/features/appointments/time'
import { useSessionStore } from '@/features/session/store'
import ProblemNotice from '@/shared/ProblemNotice.vue'
import { TIME_WINDOWS, type TimeWindow } from './waitlist'

/**
 * Offers the waiting list for a day without free slots (#14), with `POST /tiendas/{tienda}/lista-de-espera`. It lives
 * inside the form of the booking, so its button does not submit that form. A visitor signs in first and comes back to
 * the same day.
 */
const props = defineProps<{ tienda: string; servicio: string; fecha: string; returnPath: string }>()

const session = useSessionStore()
const window = ref<TimeWindow | ''>('')
const sending = ref(false)
const joined = ref(false)
const problem = ref<ApiProblem | null>(null)
const confirmation = useTemplateRef<HTMLElement>('confirmation')

async function join(): Promise<void> {
  if (sending.value) {
    return
  }

  sending.value = true
  problem.value = null

  const outcome = await callApi(() =>
    api.POST('/tiendas/{tienda}/lista-de-espera', {
      params: { path: { tienda: props.tienda } },
      body: { servicio_id: props.servicio, fecha: props.fecha, franja: window.value || null },
    }),
  )

  sending.value = false
  problem.value = outcome.problem

  if (!outcome.problem) {
    joined.value = true
    await nextTick()
    confirmation.value?.focus()
  }
}
</script>

<template>
  <section class="join-waitlist" aria-labelledby="lista-de-espera-titulo">
    <h2 id="lista-de-espera-titulo">Lista de espera</h2>
    <div v-if="joined" ref="confirmation" tabindex="-1">
      <p>Quedaste en la lista de espera del {{ formatCalendarDay(fecha) }}.</p>
      <RouterLink :to="{ name: 'waitlist' }" class="action-link">Ver mi lista de espera</RouterLink>
    </div>
    <template v-else>
      <p>Si se cancela una cita del {{ formatCalendarDay(fecha) }}, te apartamos el espacio según tu turno.</p>
      <RouterLink
        v-if="!session.isSignedIn"
        :to="{ name: 'sign-in', query: { redirect: returnPath } }"
        class="action-link"
      >
        Inicia sesión para anotarte en la lista de espera
      </RouterLink>
      <template v-else-if="session.role === 'cliente'">
        <div class="form-field">
          <label for="franja">Hora que prefieres (opcional)</label>
          <select id="franja" v-model="window" name="franja">
            <option value="">A cualquier hora</option>
            <option v-for="option in TIME_WINDOWS" :key="option.value" :value="option.value">{{ option.label }}</option>
          </select>
        </div>
        <ProblemNotice v-if="problem" :problem="problem" />
        <div class="form-actions">
          <button type="button" :aria-disabled="sending ? 'true' : undefined" @click="join">
            {{ sending ? 'Anotándote…' : 'Anotarme en la lista de espera' }}
          </button>
        </div>
      </template>
    </template>
  </section>
</template>

<style scoped>
.join-waitlist {
  display: grid;
  gap: 1rem;
}

.join-waitlist h2,
.join-waitlist p {
  margin: 0;
}
</style>

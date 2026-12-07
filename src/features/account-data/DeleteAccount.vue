<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from 'vue'
import { useRouter } from 'vue-router'

import { api } from '@/api/client'
import { callApi, fieldAttributes, type ApiProblem } from '@/api/problem'
import { useSessionStore } from '@/features/session/store'
import FieldError from '@/shared/FieldError.vue'
import ProblemNotice from '@/shared/ProblemNotice.vue'
import { defaultBusinessSlug } from '@/shared/config'

/**
 * "Eliminar mi cuenta" (#19), with `DELETE /cuenta`. Nothing is sent before a step that says what is erased and what
 * the stores keep, and asks for the password. With the 204 the API already closed every session, so the browser only
 * forgets its own.
 */
const session = useSessionStore()
const router = useRouter()

const confirming = ref(false)
const sending = ref(false)
const contrasena = ref('')
const problem = ref<ApiProblem | null>(null)
const startButton = useTemplateRef<HTMLButtonElement>('startButton')
const question = useTemplateRef<HTMLElement>('question')
const password = useTemplateRef<HTMLInputElement>('password')

async function ask(): Promise<void> {
  confirming.value = true
  await nextTick()
  question.value?.focus()
}

async function keep(): Promise<void> {
  if (sending.value) {
    return
  }

  confirming.value = false
  contrasena.value = ''
  problem.value = null
  await nextTick()
  startButton.value?.focus()
}

async function remove(): Promise<void> {
  if (sending.value) {
    return
  }

  sending.value = true
  problem.value = null
  const outcome = await callApi(() => api.DELETE('/cuenta', { body: { contrasena_actual: contrasena.value } }))
  contrasena.value = ''
  sending.value = false

  if (outcome.problem) {
    problem.value = outcome.problem
    await nextTick()
    password.value?.focus()

    return
  }

  session.clear()
  await router.replace({ name: 'storefront', params: { tienda: defaultBusinessSlug() } })
}
</script>

<template>
  <section class="account-panel" aria-labelledby="eliminar-titulo">
    <h2 id="eliminar-titulo">Eliminar mi cuenta</h2>
    <template v-if="!confirming">
      <p>Antes de eliminarla te explicamos qué se borra y qué se conserva.</p>
      <div class="form-actions">
        <button ref="startButton" type="button" class="button--secondary" @click="ask">Eliminar mi cuenta</button>
      </div>
    </template>
    <form v-else class="form" aria-labelledby="eliminar-pregunta" novalidate @submit.prevent="remove">
      <h3 id="eliminar-pregunta" ref="question" tabindex="-1">¿Seguro que quieres eliminar tu cuenta?</h3>
      <p><strong>Se borra:</strong> tu nombre, tu correo y tu teléfono en cada tienda, y se cierran todas tus sesiones.</p>
      <p>
        <strong>Se conserva:</strong> los pedidos, pagos y reembolsos, sin tus datos personales, porque las tiendas deben
        llevar su contabilidad.
      </p>
      <p>No se puede deshacer. Si tienes pedidos en curso o citas pendientes, primero deben terminar.</p>
      <ProblemNotice v-if="problem && problem.kind !== 'validation'" :problem="problem" />
      <div class="form-field">
        <label for="eliminar-contrasena">Tu contraseña actual</label>
        <input
          id="eliminar-contrasena"
          ref="password"
          v-model="contrasena"
          name="contrasena_actual"
          type="password"
          autocomplete="current-password"
          required
          v-bind="fieldAttributes(problem, 'contrasena_actual')"
        />
        <FieldError :problem="problem" field="contrasena_actual" />
      </div>
      <div class="form-actions">
        <button type="submit" :aria-disabled="sending ? 'true' : undefined">
          {{ sending ? 'Eliminando…' : 'Sí, eliminar mi cuenta' }}
        </button>
        <button type="button" class="button--secondary" :aria-disabled="sending ? 'true' : undefined" @click="keep">
          No, conservar mi cuenta
        </button>
      </div>
    </form>
  </section>
</template>

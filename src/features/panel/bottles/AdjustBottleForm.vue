<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from 'vue'

import { api } from '@/api/client'
import { callApi, fieldAttributes, focusFirstInvalidField, type ApiProblem } from '@/api/problem'
import FieldError from '@/shared/FieldError.vue'
import ProblemNotice from '@/shared/ProblemNotice.vue'
import type { PanelBottle } from './bottle'

/**
 * "Ajustar los ml" (#72), with `POST /panel/botellas/{botella}/ajustes`: adds or takes ml from a bottle, such as after
 * a spill or a count, always with a reason. The owner confirms the change first (WCAG 3.3.4). An adjustment that
 * would leave the bottle below what is reserved answers 409, and its message is shown. Emits the bottle as the API
 * answers it.
 */
const props = defineProps<{ bottle: PanelBottle }>()
const emit = defineEmits<{ adjusted: [bottle: PanelBottle, ml: number] }>()

const form = useTemplateRef<HTMLFormElement>('form')
const keepButton = useTemplateRef<HTMLButtonElement>('keepButton')
const submitButton = useTemplateRef<HTMLButtonElement>('submitButton')
const direction = ref<'restar' | 'sumar'>('restar')
const ml = ref('')
const motivo = ref('')
const problem = ref<ApiProblem | null>(null)
const confirming = ref(false)
const sending = ref(false)

const amount = () => Number(ml.value.replace(/[^\d]/g, ''))
const signed = () => (direction.value === 'restar' ? -amount() : amount())

async function ask(): Promise<void> {
  problem.value = null

  if (!motivo.value.trim()) {
    const message = 'Escribe el motivo del ajuste.'
    problem.value = {
      kind: 'validation',
      status: null,
      type: null,
      message,
      fieldErrors: { motivo: [message] },
      requestId: null,
      retryAfterSeconds: null,
    }
    await nextTick()
    if (form.value) focusFirstInvalidField(form.value, problem.value)
    return
  }

  confirming.value = true
  await nextTick()
  keepButton.value?.focus()
}

async function keep(): Promise<void> {
  if (sending.value) return
  confirming.value = false
  await nextTick()
  submitButton.value?.focus()
}

async function send(): Promise<void> {
  if (sending.value) return

  sending.value = true
  const change = signed()
  const outcome = await callApi(() =>
    api.POST('/panel/botellas/{botella}/ajustes', {
      params: { path: { botella: props.bottle.id } },
      body: { ml: change, motivo: motivo.value.trim() },
    }),
  )
  sending.value = false
  confirming.value = false

  if (outcome.problem) {
    problem.value = outcome.problem
    await nextTick()

    if (!form.value || !focusFirstInvalidField(form.value, outcome.problem)) submitButton.value?.focus()

    return
  }

  ml.value = ''
  motivo.value = ''
  emit('adjusted', outcome.data.data.botella, change)
}
</script>

<template>
  <form ref="form" class="panel-box" aria-labelledby="ajuste-titulo" novalidate @submit.prevent="ask">
    <h2 id="ajuste-titulo">Ajustar los ml</h2>
    <p class="field-hint">Para un derrame, una evaporación o un conteo. Queda en el historial con su motivo.</p>
    <ProblemNotice v-if="problem && Object.keys(problem.fieldErrors).length === 0" :problem="problem" />
    <div class="panel-form">
      <fieldset class="panel-form__full">
        <legend>Cambio</legend>
        <div class="panel-choices">
          <label><input v-model="direction" type="radio" name="direccion" value="restar" :disabled="confirming" /> Restar ml</label>
          <label><input v-model="direction" type="radio" name="direccion" value="sumar" :disabled="confirming" /> Sumar ml</label>
        </div>
      </fieldset>
      <div class="form-field panel-form__full">
        <label for="ajuste-ml">Cantidad en ml</label>
        <input id="ajuste-ml" v-model="ml" name="ml" type="text" inputmode="numeric" autocomplete="off" required :readonly="confirming" v-bind="fieldAttributes(problem, 'ml')" />
        <FieldError :problem="problem" field="ml" />
      </div>
      <div class="form-field panel-form__full">
        <label for="ajuste-motivo">Motivo</label>
        <p id="pista-ajuste-motivo" class="field-hint">Obligatorio. Por ejemplo: Se derramó al servir un decant.</p>
        <input id="ajuste-motivo" v-model="motivo" name="motivo" type="text" autocomplete="off" required :readonly="confirming" v-bind="fieldAttributes(problem, 'motivo', 'pista-ajuste-motivo')" />
        <div role="status"><FieldError :problem="problem" field="motivo" /></div>
      </div>
    </div>
    <div v-if="!confirming" class="form-actions">
      <button ref="submitButton" type="submit">Ajustar la botella</button>
    </div>
    <div v-else class="panel-confirm" role="group" aria-labelledby="ajuste-pregunta">
      <p id="ajuste-pregunta">
        ¿{{ direction === 'restar' ? 'Restar' : 'Sumar' }} {{ amount() }} ml a la botella
        con el motivo «{{ motivo.trim() }}»?
      </p>
      <div class="form-actions">
        <button type="button" :aria-disabled="sending ? 'true' : undefined" @click="send">
          {{ sending ? 'Ajustando…' : 'Sí, ajustar' }}
        </button>
        <button ref="keepButton" type="button" class="button--secondary" :aria-disabled="sending ? 'true' : undefined" @click="keep">
          No, corregir los datos
        </button>
      </div>
    </div>
  </form>
</template>

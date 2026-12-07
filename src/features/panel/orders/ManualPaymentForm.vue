<script setup lang="ts">
import { nextTick, ref, useTemplateRef, watch } from 'vue'

import { api } from '@/api/client'
import { callApi, fieldAttributes, focusFirstInvalidField, groupAttributes, type ApiProblem } from '@/api/problem'
import type { Order } from '@/features/orders/order'
import FieldError from '@/shared/FieldError.vue'
import ProblemNotice from '@/shared/ProblemNotice.vue'
import { formatColones } from '@/shared/money'

type ManualPayment = { metodo: 'sinpe' | 'efectivo'; monto: number; referencia: string }

/**
 * "Registrar un pago en la tienda" (#98): the balance that the customer paid on delivery, by SINPE or in cash, with
 * `POST /panel/pedidos/{pedido}/pagos-manuales`. The reference is required and the amount starts at the balance,
 * which the API does not let it go over. Before sending, the owner confirms the amount and the method (WCAG 3.3.4).
 * A 422 marks each field, a 409 is shown in the notice. Emits the amount once the API records it.
 */
const props = defineProps<{ order: Order }>()
const emit = defineEmits<{ recorded: [amount: number] }>()

const form = useTemplateRef<HTMLFormElement>('form')
const keepButton = useTemplateRef<HTMLButtonElement>('keepButton')
const submitButton = useTemplateRef<HTMLButtonElement>('submitButton')
const metodo = ref<ManualPayment['metodo']>('sinpe')
const monto = ref(String(props.order.saldo))
const referencia = ref('')
const confirming = ref(false)
const sending = ref(false)
const problem = ref<ApiProblem | null>(null)

watch(() => props.order.saldo, (saldo) => { monto.value = String(saldo) })

const methodName = (value: ManualPayment['metodo']) => (value === 'sinpe' ? 'SINPE Móvil' : 'efectivo')

function amount(): number {
  return Number(monto.value.replace(/[^\d]/g, ''))
}

async function ask(): Promise<void> {
  problem.value = null

  if (!referencia.value.trim()) {
    const message = 'Escribe la referencia del pago.'
    problem.value = {
      kind: 'validation',
      status: null,
      type: null,
      message,
      fieldErrors: { referencia: [message] },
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
  const payment: ManualPayment = { metodo: metodo.value, monto: amount(), referencia: referencia.value.trim() }
  const outcome = await callApi(() =>
    api.POST('/panel/pedidos/{pedido}/pagos-manuales', { params: { path: { pedido: props.order.id } }, body: payment }),
  )
  sending.value = false
  confirming.value = false

  if (outcome.problem) {
    problem.value = outcome.problem
    await nextTick()

    if (!form.value || !focusFirstInvalidField(form.value, outcome.problem)) {
      submitButton.value?.focus()
    }

    return
  }

  referencia.value = ''
  emit('recorded', outcome.data.data.monto)
}
</script>

<template>
  <form ref="form" class="panel-box" aria-labelledby="pago-manual-titulo" novalidate @submit.prevent="ask">
    <h2 id="pago-manual-titulo">Registrar un pago en la tienda</h2>
    <p class="field-hint">El saldo que el cliente pagó al recoger el pedido. El sistema no cobra nada en línea.</p>
    <ProblemNotice v-if="problem && Object.keys(problem.fieldErrors).length === 0" :problem="problem" />
    <div class="panel-form">
      <fieldset class="panel-form__full" v-bind="groupAttributes(problem, 'metodo')">
        <legend>Método</legend>
        <div class="panel-choices">
          <label><input v-model="metodo" type="radio" name="metodo" value="sinpe" :disabled="confirming" /> SINPE Móvil</label>
          <label><input v-model="metodo" type="radio" name="metodo" value="efectivo" :disabled="confirming" /> Efectivo</label>
        </div>
        <FieldError :problem="problem" field="metodo" />
      </fieldset>
      <div class="form-field panel-form__full">
        <label for="pago-monto">Monto en colones</label>
        <p id="pista-pago-monto" class="field-hint">Saldo por cobrar: {{ formatColones(order.saldo) }}. No puede ser mayor.</p>
        <input
          id="pago-monto"
          v-model="monto"
          name="monto"
          type="text"
          inputmode="numeric"
          autocomplete="off"
          required
          :readonly="confirming"
          v-bind="fieldAttributes(problem, 'monto', 'pista-pago-monto')"
        />
        <FieldError :problem="problem" field="monto" />
      </div>
      <div class="form-field panel-form__full">
        <label for="pago-referencia">Referencia</label>
        <p id="pista-pago-referencia" class="field-hint">
          Obligatoria. Escribe el número del comprobante de SINPE o del recibo del pago en efectivo.
        </p>
        <input
          id="pago-referencia"
          v-model="referencia"
          name="referencia"
          type="text"
          autocomplete="off"
          maxlength="255"
          required
          :readonly="confirming"
          v-bind="fieldAttributes(problem, 'referencia', 'pista-pago-referencia')"
        />
        <div role="status"><FieldError :problem="problem" field="referencia" /></div>
      </div>
    </div>
    <div v-if="!confirming" class="form-actions">
      <button ref="submitButton" type="submit">Registrar el pago</button>
    </div>
    <div v-else class="panel-confirm" role="group" aria-labelledby="pago-pregunta">
      <p id="pago-pregunta">
        ¿Registrar un pago de {{ formatColones(amount()) }} en {{ methodName(metodo) }} con la referencia
        «{{ referencia.trim() }}»? Un pago registrado no se puede borrar.
      </p>
      <div class="form-actions">
        <button type="button" :aria-disabled="sending ? 'true' : undefined" @click="send">
          {{ sending ? 'Registrando…' : 'Sí, registrar el pago' }}
        </button>
        <button ref="keepButton" type="button" class="button--secondary" :aria-disabled="sending ? 'true' : undefined" @click="keep">
          No, corregir los datos
        </button>
      </div>
    </div>
  </form>
</template>

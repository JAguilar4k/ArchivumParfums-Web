<script setup lang="ts">
import { computed, nextTick, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useRouter } from 'vue-router'

import { api } from '@/api/client'
import { callApi, type ApiProblem } from '@/api/problem'
import type { components } from '@/api/schema'
import LoadingState from '@/shared/LoadingState.vue'
import ProblemNotice from '@/shared/ProblemNotice.vue'
import { formatCharge, formatColones } from '@/shared/money'
import { leaveTo } from '@/shared/navigation'
import { amountToPay, type Order, type Payment } from './order'
import { loadOrderStore } from './orderStore'
import { savePendingPayment } from './pendingPayment'

/**
 * Starts the online payment of an order (#130) with `POST /cuenta/pedidos/{pedido}/pagos`, which charges what the
 * API saved, never an amount of the browser. The button is busy from the first click (aria-disabled, so it keeps the
 * focus), so a double click sends one request; the API also answers a repeated request with the payment that is still
 * pending (#92). A hint says beforehand that the payment opens the page of the gateway (WCAG 3.2.5). A gateway that
 * charges in dollars (PayPal) first shows the amount that the API reports, and the focus goes to "Continuar al pago",
 * which reads that amount.
 */
const props = defineProps<{ order: Order }>()

interface PaymentMethod {
  label: string
  description: string
  buttonLabel: string
  hint: string
  body: Required<components['schemas']['StorePayment']>
}

const methods = {
  card: {
    label: 'Tarjeta',
    description: 'Visa o Mastercard, en la página segura de ONVO.',
    buttonLabel: 'tarjeta',
    hint: 'Se abre la página segura de ONVO para pagar con tarjeta.',
    body: { medio: 'tarjeta', pasarela: 'onvo' },
  },
  sinpe: {
    label: 'SINPE Móvil',
    description: 'Pagas desde la app de tu banco con el número que te muestra ONVO.',
    buttonLabel: 'SINPE Móvil',
    hint: 'Se abre la página segura de ONVO con el número y el monto para tu SINPE Móvil.',
    body: { medio: 'sinpe_movil', pasarela: 'onvo' },
  },
  paypal: {
    label: 'PayPal',
    description: 'Con tu cuenta de PayPal. Se cobra en dólares, al tipo de cambio del día.',
    buttonLabel: 'PayPal',
    hint: 'Se abre la página segura de PayPal. El cobro es en dólares.',
    body: { medio: 'tarjeta', pasarela: 'paypal' },
  },
} satisfies Record<string, PaymentMethod>

const router = useRouter()
const methodId = ref<keyof typeof methods | null>(null)
const selected = computed(() => methodId.value ? methods[methodId.value] : null)
const paying = ref(false)
const problem = ref<ApiProblem | null>(null)
const foreignCharge = ref<Payment | null>(null)
const continueButton = useTemplateRef<HTMLButtonElement>('continueButton')

onMounted(async () => {
  const store = await loadOrderStore(props.order.tienda)
  methodId.value = store?.pasarela_por_defecto === 'paypal' ? 'paypal' : 'card'
})

// The amount in dollars belongs to the PayPal payment: choosing another method discards it.
watch(methodId, () => {
  foreignCharge.value = null
})

async function pay(): Promise<void> {
  if (paying.value || !selected.value) {
    return
  }

  const { body } = selected.value
  paying.value = true
  problem.value = null

  const outcome = await callApi(() =>
    api.POST('/cuenta/pedidos/{pedido}/pagos', { params: { path: { pedido: props.order.id } }, body }),
  )

  if (outcome.problem) {
    problem.value = outcome.problem
    paying.value = false

    return
  }

  const payment = outcome.data.data
  savePendingPayment({ orderId: props.order.id, paidBefore: props.order.pagado, paymentId: payment.id })

  if (payment.estado === 'confirmado' || payment.estado === 'fallido' || payment.estado === 'vencido') {
    await router.push({ name: 'payment-processing' })

    return
  }

  if (payment.url_pago && payment.moneda_cobrada !== 'CRC') {
    foreignCharge.value = payment
    paying.value = false
    await nextTick()
    continueButton.value?.focus()

    return
  }

  await goToGateway(payment)
}

/** Opens the checkout of the gateway, or the "procesando" view when the API gave no checkout to open. */
async function goToGateway(payment: Payment): Promise<void> {
  if (!payment.url_pago || !leaveTo(payment.url_pago)) {
    await router.push({ name: 'payment-processing' })
  }
}
</script>

<template>
  <LoadingState v-if="!selected" message="Cargando los métodos de pago…" />
  <div v-else class="pay-order">
    <fieldset class="choice-group" :disabled="paying" :aria-describedby="`metodos-intro-${order.id}`">
      <legend>Métodos de pago</legend>
      <p :id="`metodos-intro-${order.id}`" class="field-hint">Elige cómo quieres pagar. Todos están en modo de prueba.</p>
      <div class="choice-group__options">
        <label v-for="(method, id) in methods" :key="id" class="choice">
          <input
            v-model="methodId"
            type="radio"
            :name="`metodo-${order.id}`"
            :value="id"
            :aria-labelledby="`metodo-${order.id}-${id}`"
            :aria-describedby="`detalle-${order.id}-${id}`"
          />
          <span class="choice__text">
            <strong :id="`metodo-${order.id}-${id}`">{{ method.label }}</strong>
            <span :id="`detalle-${order.id}-${id}`" class="choice__detail">{{ method.description }}</span>
          </span>
        </label>
      </div>
    </fieldset>
    <button
      type="button"
      :aria-disabled="paying ? 'true' : undefined"
      :aria-describedby="`pista-pago-${order.id}`"
      @click="pay"
    >
      Pagar {{ formatColones(amountToPay(order)) }} con {{ selected.buttonLabel }}
    </button>
    <p :id="`pista-pago-${order.id}`" class="field-hint">{{ selected.hint }}</p>
    <div v-if="foreignCharge" class="pay-order__foreign">
      <p :id="`cobro-${order.id}`">
        Esta pasarela cobra en dólares: se te cobrarán
        <strong>{{ formatCharge(foreignCharge.monto_cobrado, foreignCharge.moneda_cobrada) }}</strong>
        por {{ formatColones(foreignCharge.monto) }}.
      </p>
      <button
        ref="continueButton"
        type="button"
        :aria-describedby="`cobro-${order.id}`"
        @click="goToGateway(foreignCharge)"
      >
        Continuar al pago
      </button>
    </div>
    <ProblemNotice v-if="problem" :problem="problem" />
  </div>
</template>

<style scoped>
.pay-order {
  align-items: stretch;
  gap: 0.75rem;
}
</style>

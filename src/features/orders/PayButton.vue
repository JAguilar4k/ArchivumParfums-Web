<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import { api } from '@/api/client'
import { callApi, type ApiProblem } from '@/api/problem'
import ForeignChargeNotice from '@/shared/ForeignChargeNotice.vue'
import LoadingState from '@/shared/LoadingState.vue'
import PaymentMethods from '@/shared/PaymentMethods.vue'
import ProblemNotice from '@/shared/ProblemNotice.vue'
import { formatCharge, formatColones, formatExchangeRate } from '@/shared/money'
import { leaveTo } from '@/shared/navigation'
import { defaultPaymentMethod, paymentGatewayName, paymentMethods, paymentStartError, type PaymentMethodId } from '@/shared/paymentMethods'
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

const router = useRouter()
const methodId = ref<PaymentMethodId | null>(null)
const selected = computed(() => methodId.value ? paymentMethods[methodId.value] : null)
const paying = ref(false)
const problem = ref<ApiProblem | null>(null)
const paymentError = ref('')
const gatewayMismatch = ref(false)
const foreignCharge = ref<Payment | null>(null)
const colonesPerDollar = ref<number | null>(null)

/** An estimate before paying with PayPal, at the rate of the day; the API reports the amount that is charged. */
const dollars = computed(() => {
  if (methodId.value !== 'paypal' || !colonesPerDollar.value) return ''

  const cents = Math.round((amountToPay(props.order) * 100) / colonesPerDollar.value)

  return `Son aproximadamente ${formatCharge(cents, 'USD')}, a ${formatExchangeRate(colonesPerDollar.value)} por dólar.`
})

onMounted(async () => {
  const store = await loadOrderStore(props.order.tienda)
  methodId.value = defaultPaymentMethod(store?.pasarela_por_defecto)
  colonesPerDollar.value = store?.tipo_cambio_vigente ?? null
})

// The amount in dollars belongs to the PayPal payment: choosing another method discards it.
watch(methodId, () => {
  foreignCharge.value = null
  gatewayMismatch.value = false
  paymentError.value = ''
})

async function pay(): Promise<void> {
  if (paying.value || foreignCharge.value || !selected.value) {
    return
  }

  const { body } = selected.value
  paying.value = true
  problem.value = null
  paymentError.value = ''
  gatewayMismatch.value = false
  foreignCharge.value = null

  const outcome = await callApi(() =>
    api.POST('/cuenta/pedidos/{pedido}/pagos', { params: { path: { pedido: props.order.id } }, body }),
  )

  if (outcome.problem) {
    problem.value = outcome.problem
    paying.value = false

    return
  }

  const payment = outcome.data.data
  paymentError.value = paymentStartError(payment, 'Prueba con otro método o con un pedido más pequeño.')
  if (paymentError.value) {
    paying.value = false

    return
  }

  if (payment.estado !== 'confirmado' && payment.pasarela !== body.pasarela) {
    gatewayMismatch.value = true
    paying.value = false

    return
  }

  savePendingPayment({
    orderId: props.order.id, paidBefore: props.order.pagado, paymentId: payment.id, gateway: payment.pasarela,
  })

  if (payment.estado === 'confirmado') {
    await router.push({ name: 'payment-processing' })

    return
  }

  if (payment.url_pago && payment.moneda_cobrada !== 'CRC') {
    foreignCharge.value = payment
    paying.value = false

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
    <PaymentMethods v-model="methodId" :disabled="paying" />
    <button
      type="button"
      :aria-disabled="paying || !!foreignCharge || undefined"
      :aria-busy="paying"
      :aria-describedby="`pista-pago-${order.id}`"
      @click="pay"
    >
      Pagar {{ formatColones(amountToPay(order)) }} con {{ selected.buttonLabel }}
    </button>
    <p :id="`pista-pago-${order.id}`" class="field-hint">{{ selected.hint }} {{ dollars }}</p>
    <ForeignChargeNotice v-if="foreignCharge" :payment="foreignCharge" @continue="goToGateway(foreignCharge)" />
    <ProblemNotice v-if="problem" :problem="problem" />
    <div v-if="paymentError" class="problem-notice" role="alert"><p>{{ paymentError }}</p></div>
    <p class="status-message" role="status">
      <template v-if="paying">Preparando el pago con {{ paymentGatewayName(selected.body.pasarela) }}…</template>
      <template v-else-if="gatewayMismatch">Hay un pago anterior por verificar. Intenta de nuevo en unos minutos.</template>
    </p>
  </div>
</template>

<style scoped>
.pay-order {
  align-items: stretch;
  gap: 0.75rem;
}
</style>

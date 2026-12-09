<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { useRouter } from 'vue-router'

import { api } from '@/api/client'
import { callApi, newRequestId, type ApiProblem } from '@/api/problem'
import type { components } from '@/api/schema'
import { savePendingPayment } from '@/features/orders/pendingPayment'
import ForeignChargeNotice from '@/shared/ForeignChargeNotice.vue'
import PaymentMethods from '@/shared/PaymentMethods.vue'
import ProblemNotice from '@/shared/ProblemNotice.vue'
import { formatColones } from '@/shared/money'
import { leaveTo } from '@/shared/navigation'
import { defaultPaymentMethod, paymentGatewayName, paymentMethods, paymentStartError } from '@/shared/paymentMethods'
import PackCatalog from './PackCatalog.vue'

type PackPayment = NonNullable<components['schemas']['PurchasedPackResource']['pago']>

const props = defineProps<{
  tienda: string
  pack: components['schemas']['PublicPackPlan']
  defaultGateway?: string | null
}>()

const router = useRouter()
const previewOpen = ref(false)
const methodId = ref(defaultPaymentMethod(props.defaultGateway))
const method = computed(() => paymentMethods[methodId.value])
const buying = ref(false)
const problem = ref<ApiProblem | null>(null)
const paymentError = ref('')
const foreignCharge = ref<PackPayment | null>(null)
const hintId = useId()
let attemptKey: string | null = null

watch(methodId, () => { paymentError.value = '' })

async function buy(): Promise<void> {
  if (buying.value || foreignCharge.value) return

  buying.value = true
  problem.value = null
  paymentError.value = ''
  // With no response, the API may already have created the purchase.
  const key = attemptKey ?? newRequestId()
  const outcome = await callApi(() =>
    api.POST('/tiendas/{tienda}/paquetes/{paquete}/compra', {
      params: {
        path: { tienda: props.tienda, paquete: props.pack.id },
        header: { 'Idempotency-Key': key },
      },
      body: method.value.body,
    }),
  )

  attemptKey = outcome.problem?.kind === 'network' ? key : null
  if (outcome.problem) {
    problem.value = outcome.problem
    buying.value = false
    return
  }

  const pack = outcome.data.data
  const payment = pack.pago
  if (payment) {
    paymentError.value = paymentStartError(payment)
    if (paymentError.value) {
      // A pending attempt can still acquire a checkout. Reuse the purchase to check it.
      if (payment.estado === 'pendiente') attemptKey = key
      buying.value = false
      return
    }
  }

  savePendingPayment({ packId: pack.id, paymentId: payment?.id, gateway: payment?.pasarela ?? method.value.body.pasarela })

  if (payment?.estado === 'pendiente' && payment.url_pago && payment.moneda_cobrada !== 'CRC') {
    foreignCharge.value = payment
    buying.value = false
    return
  }

  await goToGateway(payment?.estado === 'pendiente' ? payment.url_pago : null)
}

async function goToGateway(url: string | null): Promise<void> {
  if (!url || !leaveTo(url)) {
    await router.push({ name: 'payment-processing' })
  }
}
</script>

<template>
  <div class="pay-order">
    <PaymentMethods v-model="methodId" :disabled="buying || !!foreignCharge" />
    <button
      type="button"
      :aria-disabled="buying || !!foreignCharge || undefined"
      :aria-busy="buying"
      :aria-describedby="hintId"
      :aria-label="`Pagar ${formatColones(pack.precio)} con ${method.buttonLabel} por ${pack.nombre}`"
      @click="buy"
    >
      Pagar {{ formatColones(pack.precio) }} con {{ method.buttonLabel }}
    </button>
    <p :id="hintId" class="field-hint">{{ method.hint }}</p>
    <p class="status-message" role="status">{{ buying ? `Preparando el pago con ${paymentGatewayName(method.body.pasarela)}…` : '' }}</p>
    <ForeignChargeNotice v-if="foreignCharge" :payment="foreignCharge" @continue="goToGateway(foreignCharge.url_pago)" />
    <div v-if="paymentError" class="problem-notice" role="alert"><p>{{ paymentError }}</p></div>
    <p v-if="problem?.kind === 'forbidden' || problem?.kind === 'not-found'" role="alert">{{ problem.message }}</p>
    <ProblemNotice v-else-if="problem" :problem="problem" />
  </div>
  <details class="pack-preview" @toggle="previewOpen = ($event.target as HTMLDetailsElement).open">
    <summary>Perfumes que puedes canjear</summary>
    <PackCatalog v-if="previewOpen" :tienda="tienda" :size="pack.ml_por_decant" :cap="pack.precio_maximo_por_ml" />
  </details>
</template>

<style scoped>
.pack-preview summary {
  padding-block: 0.625rem;
  font-weight: 600;
  cursor: pointer;
}
</style>

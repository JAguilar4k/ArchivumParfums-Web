<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { RouterLink } from 'vue-router'

import { api } from '@/api/client'
import { callApi, type ApiProblem } from '@/api/problem'
import { loadCustomerPacks } from '@/features/packs/customerPacks'
import { usePageTitle } from '@/shared/pageChanges'
import { paymentGatewayName } from '@/shared/paymentMethods'
import { statusLabel, type Order } from './order'
import OrderSummary from './OrderSummary.vue'
import { clearPendingPayment, POLL_DURATION_MS, POLL_INTERVAL_MS, POLL_WAIT_NOTICE_MS, readPendingPayment, type PendingPayment } from './pendingPayment'

/**
 * "Procesando" (#130): the gateway returns here, to the address of PAYMENTS_RETURN_URL in the API. The view asks
 * `GET /cuenta/pedidos/{pedido}` to see whether the API credited the order. It also reads the payment because a
 * rejected attempt can leave its order waiting for another payment. The verified notice (#94) or reconciliation
 * (#96) handles settlement on the server.
 * Every state is said in one line that is always in the page, so screen readers announce each change, and a problem
 * is said there too, without a second heading of level 1.
 */
type State = 'waiting' | 'confirmed' | 'closed' | 'declined' | 'expired' | 'timeout' | 'missing' | 'failed'
const MAX_POLL_INTERVAL_MS = 30_000

const pending = readPendingPayment()
const isPackPayment = pending !== null && 'packId' in pending
const heading = isPackPayment ? 'Pago del paquete' : 'Pago del pedido'
usePageTitle(() => heading)

const state = ref<State>(pending ? 'waiting' : 'missing')
const order = ref<Order | null>(null)
const closedPack = ref('')
const problem = ref<ApiProblem | null>(null)
const gateway = ref(paymentGatewayName(pending?.gateway))
const longWait = ref(false)
const checking = ref(false)
let pollTimer: ReturnType<typeof setTimeout> | undefined
let noticeTimer: ReturnType<typeof setTimeout> | undefined
let deadlineTimer: ReturnType<typeof setTimeout> | undefined
let controller: AbortController | undefined
let interval = POLL_INTERVAL_MS

const STATE_CLASSES: Record<State, string> = {
  waiting: 'payment-processing__waiting',
  confirmed: 'payment-processing__done',
  closed: 'payment-processing__closed',
  declined: 'payment-processing__declined',
  expired: 'payment-processing__expired',
  timeout: 'payment-processing__timeout',
  missing: 'payment-processing__missing',
  failed: 'payment-processing__failed',
}

const statusText = computed(() => {
  switch (state.value) {
    case 'waiting':
      if (longWait.value) {
        return `Todavía esperamos la confirmación de ${gateway.value ?? 'la pasarela'}. Puedes cerrar esta página: ${isPackPayment ? 'el paquete' : 'el pedido'} se actualizará solo.`
      }
      return 'Procesando tu pago…'
    case 'confirmed':
      return isPackPayment ? 'Pago confirmado. Tu paquete está activo.' : 'Pago confirmado.'
    case 'closed':
      if (isPackPayment) return closedPack.value
      return order.value ? `El pedido está «${statusLabel(order.value.estado)}», así que el pago no se aplicó.` : ''
    case 'declined':
      if (isPackPayment) return 'El pago del paquete fue rechazado. Puedes volver a comprarlo en la tienda.'
      return 'El pago fue rechazado. Consulta el pedido para volver a intentarlo.'
    case 'expired':
      if (isPackPayment) return 'El intento de pago del paquete venció. Puedes volver a comprarlo en la tienda.'
      return 'El intento de pago venció. Consulta el pedido para volver a intentarlo.'
    case 'timeout':
      return `Tu pago sigue en proceso. Verás su estado en «${isPackPayment ? 'Mis paquetes' : 'Mis pedidos'}» cuando la pasarela lo confirme.`
    case 'missing':
      return 'No hay un pago en curso en esta pestaña. Revisa el estado de tus pedidos en «Mis pedidos».'
    case 'failed':
      return failureText(problem.value)
  }

  return ''
})

/** The problem of the order in one sentence: "No encontrado" and "Sin permiso" have no page of their own here. */
function failureText(found: ApiProblem | null): string {
  if (isPackPayment) return found?.message ?? ''

  if (found?.kind === 'not-found') {
    return 'No encontramos el pedido de este pago. Revisa tus pedidos en «Mis pedidos».'
  }

  if (found?.kind === 'forbidden') {
    return 'Tu cuenta no tiene permiso para ver el pedido de este pago.'
  }

  return found?.message ?? ''
}

async function checkPayment(pending: PendingPayment, signal: AbortSignal): Promise<void> {
  let lookupProblem: ApiProblem | null
  if ('packId' in pending) {
    const outcome = await loadCustomerPacks(signal)
    if (signal.aborted) return

    lookupProblem = outcome.problem
    const pack = outcome.data?.data.find(({ id }) => id === pending.packId)

    if (pack?.estado === 'activo') {
      state.value = 'confirmed'
      clearPendingPayment()

      return
    }

    if (pack?.estado === 'vencido' || pack?.estado === 'agotado') {
      state.value = 'closed'
      closedPack.value = pack.estado === 'vencido' ? 'El paquete venció.' : 'Ya usaste todos los decants de este paquete.'
      clearPendingPayment()

      return
    }
  } else {
    const outcome = await callApi(() =>
      api.GET('/cuenta/pedidos/{pedido}', { params: { path: { pedido: pending.orderId } }, signal }),
    )
    if (signal.aborted) return

    lookupProblem = outcome.problem
    if (outcome.data) {
      order.value = outcome.data.data

      if (order.value.pagado > pending.paidBefore) {
        state.value = 'confirmed'
        clearPendingPayment()
        return
      }

      if (order.value.estado === 'cancelado' || order.value.estado === 'vencido') {
        state.value = 'closed'
        clearPendingPayment()
        return
      }
    }
  }

  if (lookupProblem && ['not-found', 'forbidden', 'unauthenticated'].includes(lookupProblem.kind)) {
    problem.value = lookupProblem
    state.value = 'failed'
    return
  }

  const { paymentId } = pending
  if (!paymentId) return

  const payment = await callApi(() =>
    api.GET('/cuenta/pagos/{pago}', { params: { path: { pago: paymentId } }, signal }),
  )
  if (signal.aborted) return

  const result = payment.data?.data
  gateway.value ??= paymentGatewayName(result?.pasarela)
  if (result?.estado === 'fallido' || result?.estado === 'vencido') {
    state.value = result.estado === 'fallido' ? 'declined' : 'expired'
    clearPendingPayment()
  }
}

function clearTimers(): void {
  clearTimeout(pollTimer)
  clearTimeout(noticeTimer)
  clearTimeout(deadlineTimer)
}

async function check(): Promise<void> {
  if (!pending || checking.value) return

  clearTimeout(pollTimer)
  const request = new AbortController()
  controller = request
  checking.value = true
  const manualTimer = state.value === 'timeout'
    ? setTimeout(() => request.abort(), MAX_POLL_INTERVAL_MS)
    : undefined

  try {
    await checkPayment(pending, request.signal)
  } finally {
    clearTimeout(manualTimer)
    checking.value = false
    controller = undefined
  }

  if (state.value === 'waiting' && !request.signal.aborted) {
    pollTimer = setTimeout(() => void check(), interval)
    interval = Math.min(interval * 2, MAX_POLL_INTERVAL_MS)
  } else {
    clearTimers()
  }
}

onMounted(() => {
  if (!pending) return

  noticeTimer = setTimeout(() => { longWait.value = true }, POLL_WAIT_NOTICE_MS)
  deadlineTimer = setTimeout(() => {
    clearTimers()
    state.value = 'timeout'
    controller?.abort()
  }, POLL_DURATION_MS)
  void check()
})

onUnmounted(() => {
  clearTimers()
  controller?.abort()
})
</script>

<template>
  <div class="page payment-processing">
    <h1>{{ heading }}</h1>
    <p class="payment-processing__status" :class="STATE_CLASSES[state]" role="status">{{ statusText }}</p>
    <p v-if="state === 'waiting' && !longWait" class="payment-processing__hint">
      Esta página se actualiza sola cuando la pasarela confirme el pago a la tienda.
    </p>
    <OrderSummary v-if="state === 'confirmed' && order" :order="order" />
    <div class="form-actions">
      <button
        v-if="(state === 'waiting' && longWait) || state === 'timeout'"
        type="button"
        class="button--secondary"
        :aria-disabled="checking || undefined"
        :aria-busy="checking"
        @click="check"
      >
        Consultar de nuevo
      </button>
      <RouterLink v-if="isPackPayment" :to="{ name: 'my-packs' }" class="action-link">Ver mis paquetes</RouterLink>
      <RouterLink v-else :to="{ name: 'orders' }" class="action-link">Ver mis pedidos</RouterLink>
    </div>
  </div>
</template>

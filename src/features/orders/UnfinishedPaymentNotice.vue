<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'

import { api } from '@/api/client'
import { callApi } from '@/api/problem'
import { formatColones } from '@/shared/money'
import { isClosed, orderTitle, type Order } from './order'
import { clearPendingPayment, readPendingPayment } from './pendingPayment'

/**
 * What happened to the payment that this tab sent to the gateway (#130), shown where the customer lands without
 * going through "procesando": the gateway's cancel address ("Mis pedidos") or the back button (the order). The API
 * decides: the order says whether it was credited and the payment whether it failed, expired or still waits. A
 * payment that still waits was not confirmed, so the customer reads that nothing was charged if they left the
 * gateway without paying, and that "Pagar" opens it again. `orderId` limits the notice to one order.
 */
const props = defineProps<{ orderId?: string }>()

type Outcome = 'unfinished' | 'declined' | 'expired' | 'confirmed'

const outcome = ref<Outcome | null>(null)
const order = ref<Order | null>(null)
const amount = ref(0)

onMounted(async () => {
  const pending = readPendingPayment()

  if (!pending || (props.orderId && pending.orderId !== props.orderId)) {
    return
  }

  const orderOutcome = await callApi(() =>
    api.GET('/cuenta/pedidos/{pedido}', { params: { path: { pedido: pending.orderId } } }),
  )

  if (orderOutcome.problem) {
    if (['not-found', 'forbidden'].includes(orderOutcome.problem.kind)) {
      clearPendingPayment()
    }

    return
  }

  order.value = orderOutcome.data.data

  if (order.value.pagado > pending.paidBefore) {
    outcome.value = 'confirmed'
    clearPendingPayment()

    return
  }

  if (isClosed(order.value)) {
    clearPendingPayment()

    return
  }

  if (!pending.paymentId) {
    outcome.value = 'unfinished'

    return
  }

  const paymentId = pending.paymentId
  const payment = await callApi(() => api.GET('/cuenta/pagos/{pago}', { params: { path: { pago: paymentId } } }))

  if (payment.problem) {
    outcome.value = 'unfinished'

    return
  }

  amount.value = payment.data.data.monto

  switch (payment.data.data.estado) {
    case 'pendiente':
      outcome.value = 'unfinished'
      break
    case 'fallido':
      outcome.value = 'declined'
      clearPendingPayment()
      break
    case 'vencido':
      outcome.value = 'expired'
      clearPendingPayment()
      break
    default:
      outcome.value = 'confirmed'
      clearPendingPayment()
  }
})
</script>

<template>
  <!-- Always in the page, so screen readers announce the outcome once the API answers. -->
  <div class="unfinished-payment" role="status">
    <div v-if="outcome && order" class="unfinished-payment__box" :class="`unfinished-payment__box--${outcome}`">
      <template v-if="outcome === 'unfinished'">
        <p class="unfinished-payment__title"><strong>El pago no se completó.</strong></p>
        <p>
          La pasarela todavía no confirma ningún cobro<template v-if="amount"> de {{ formatColones(amount) }}</template>
          para el <RouterLink v-if="!orderId" :to="{ name: 'order', params: { pedido: order.id } }" class="action-link">{{
            orderTitle(order).toLowerCase() }}</RouterLink><template v-else>{{ orderTitle(order).toLowerCase() }}</template>.
          Si saliste de la página de pago sin pagar, no se te cobró nada: puedes volver a intentarlo con «Pagar». Si sí
          pagaste, la confirmación puede tardar unos minutos en aparecer aquí.
        </p>
      </template>
      <p v-else-if="outcome === 'declined'">
        <strong>El pago fue rechazado</strong> y no se hizo ningún cobro. Puedes intentarlo de nuevo con «Pagar».
      </p>
      <p v-else-if="outcome === 'expired'">
        <strong>El intento de pago venció</strong> sin ningún cobro. Puedes intentarlo de nuevo con «Pagar».
      </p>
      <p v-else><strong>Pago confirmado.</strong> La tienda ya lo registró en tu pedido.</p>
    </div>
  </div>
</template>

<style scoped>
/* A bar and a title in words, never color alone, like the other notices. */
.unfinished-payment__box {
  margin-block: 1rem;
  padding: 1rem 1.25rem;
  border-inline-start: 0.375rem solid var(--color-error);
  border-radius: var(--radius);
  background: var(--color-error-background);
}

.unfinished-payment__box--confirmed {
  border-inline-start-color: var(--color-success);
  background: var(--color-success-background);
}

.unfinished-payment__box p {
  margin: 0;
}

.unfinished-payment__box p + p {
  margin-block-start: 0.5rem;
}
</style>

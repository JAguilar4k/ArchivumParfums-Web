<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'

import { api } from '@/api/client'
import { callApi } from '@/api/problem'
import ErrorState from '@/shared/ErrorState.vue'
import LoadingState from '@/shared/LoadingState.vue'
import { usePageTitle } from '@/shared/pageChanges'
import { useApiData } from '@/shared/useApiData'
import CancelOrderButton from './CancelOrderButton.vue'
import { canCancel, canPay, isPastDue, orderTitle, type Order } from './order'
import OrderSummary from './OrderSummary.vue'
import PayButton from './PayButton.vue'
import UnfinishedPaymentNotice from './UnfinishedPaymentNotice.vue'
import { useOrderClock } from './useOrderClock'

/**
 * An order of the customer (#130), from `GET /cuenta/pedidos/{pedido}`: the view that opens after creating it. An
 * order of another account answers 404 and shows "No encontrado". After a cancellation the focus goes to the title,
 * because the button that was used disappears, and a line that screen readers announce says what happened. Back from
 * the gateway without paying, a notice says that the payment was not completed. When the time to pay ends with the
 * page open (R25), the order turns into expired, the actions go away and the same line says so.
 */
const route = useRoute()
const orderId = computed(() => String(route.params.pedido))

const detail = useApiData(() =>
  callApi(() => api.GET('/cuenta/pedidos/{pedido}', { params: { path: { pedido: orderId.value } } })),
)

const order = computed(() => detail.data.value?.data ?? null)
const title = computed(() => (order.value ? orderTitle(order.value) : null))
const heading = useTemplateRef<HTMLElement>('heading')
const notice = ref('')
const now = useOrderClock(() => (order.value ? [order.value] : []))
const pastDue = computed(() => order.value !== null && isPastDue(order.value, now.value))

usePageTitle(() => title.value)

async function cancelled(changed: Order): Promise<void> {
  detail.data.value = { data: changed }
  notice.value = 'Se canceló el pedido.'
  await nextTick()
  heading.value?.focus()
}

// Only for an order that expires while it is shown; the focus moves only if it was on an action that goes away.
watch([() => order.value?.id, pastDue], async ([id, isLate], [previousId, wasLate]) => {
  if (!id || id !== previousId || !isLate || wasLate) {
    return
  }

  const actionHadFocus = document.activeElement?.closest('.pay-order, .cancel-order') != null
  notice.value = 'Se terminó el plazo para pagar este pedido.'
  await nextTick()

  if (actionHadFocus) {
    heading.value?.focus()
  }
})

watch(
  orderId,
  () => {
    notice.value = ''
    void detail.reload()
  },
  { immediate: true },
)
</script>

<template>
  <div class="page order-view">
    <LoadingState v-if="detail.loading.value" message="Cargando el pedido…" />
    <ErrorState v-else-if="detail.problem.value" :problem="detail.problem.value" @retry="detail.reload" />
    <template v-else-if="order">
      <nav class="breadcrumbs" aria-label="Ubicación">
        <ol>
          <li><RouterLink :to="{ name: 'orders' }">Mis pedidos</RouterLink></li>
          <li><span aria-current="page">{{ title }}</span></li>
        </ol>
      </nav>
      <h1 ref="heading" tabindex="-1">{{ title }}</h1>
    </template>
    <!-- Always in the page, so screen readers announce a cancellation. -->
    <p class="results-summary status-message" role="status">{{ notice }}</p>
    <UnfinishedPaymentNotice v-if="!order || !pastDue" :order-id="orderId" :order="order" />
    <template v-if="!detail.loading.value && !detail.problem.value && order">
      <div class="order-view__details">
        <OrderSummary :order="order" />
        <aside v-if="canPay(order, now)" class="card order-view__payment" aria-labelledby="order-payment-title">
          <h2 id="order-payment-title">Pago</h2>
          <PayButton :key="order.id" :order="order" />
          <CancelOrderButton v-if="canCancel(order, now)" :order="order" @cancelled="cancelled" />
        </aside>
      </div>
      <p v-if="order.estado === 'confirmado' && order.por_cobrar_ahora === 0" class="order-view__free">
        No hay nada que cobrar ahora: el pedido quedó confirmado.
      </p>
      <CancelOrderButton v-if="!canPay(order, now) && canCancel(order, now)" :order="order" @cancelled="cancelled" />
      <RouterLink :to="{ name: 'orders' }" class="action-link">Ver todos mis pedidos</RouterLink>
    </template>
  </div>
</template>

<style scoped>
.order-view__details {
  display: grid;
  gap: 1.5rem;
}

.order-view__payment {
  gap: 1rem;
  min-width: 0;
}

@media (min-width: 60rem) {
  .order-view__details:has(.order-view__payment) {
    grid-template-columns: minmax(0, 1fr) minmax(0, 26rem);
    align-items: start;
    gap: 2rem;
  }
}
</style>

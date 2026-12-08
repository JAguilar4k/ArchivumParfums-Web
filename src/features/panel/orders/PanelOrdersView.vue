<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'

import { api } from '@/api/client'
import { callApi } from '@/api/problem'
import { orderTitle, statusLabel, isClosed, type OrderStatus } from '@/features/orders/order'
import EmptyState from '@/shared/EmptyState.vue'
import ErrorState from '@/shared/ErrorState.vue'
import LoadingState from '@/shared/LoadingState.vue'
import { formatColones } from '@/shared/money'
import { useApiData } from '@/shared/useApiData'
import PanelPages from '../PanelPages.vue'
import { pageFromQuery, textFromQuery } from '../query'
import { productsSummary, stateTone } from './panelOrder'

/**
 * "Pedidos" of the panel (#12), from `GET /panel/pedidos`: the orders of the store, newest first, filtered by their
 * state with links that keep the filter and the page in the address. A change of filter or page loads the list
 * again, moves the focus to the title and says what the list shows in a line that screen readers announce.
 */
const STATES: { value: OrderStatus | ''; label: string }[] = [
  { value: '', label: 'Todos' },
  { value: 'pendiente_de_pago', label: 'Pendientes de pago' },
  { value: 'confirmado', label: 'Confirmados' },
  { value: 'encargado', label: 'Encargados' },
  { value: 'listo', label: 'Listos' },
  { value: 'entregado', label: 'Entregados' },
  { value: 'cancelado', label: 'Cancelados' },
  { value: 'vencido', label: 'Vencidos' },
]

const route = useRoute()
const page = computed(() => pageFromQuery(route.query.pagina))
const state = computed(() => {
  const value = textFromQuery(route.query.estado)

  return STATES.some((item) => item.value === value) ? (value as OrderStatus | '') : ''
})
const stateName = computed(() => STATES.find((item) => item.value === state.value)?.label ?? 'Todos')

const orders = useApiData(
  () =>
    callApi(() =>
      api.GET('/panel/pedidos', {
        params: { query: { pagina: page.value, por_pagina: 20, ...(state.value ? { estado: state.value } : {}) } },
      }),
    ),
  (result) => result.data.length === 0,
)

const meta = computed(() => orders.data.value?.meta ?? null)
const heading = useTemplateRef<HTMLElement>('heading')
const notice = ref('')

watch([page, state], async (_, previous) => {
  await orders.reload()

  if (previous[0] === undefined) {
    return
  }

  notice.value = meta.value
    ? `${stateName.value}: ${meta.value.total === 1 ? '1 pedido' : `${meta.value.total} pedidos`}, página ${meta.value.current_page} de ${Math.max(meta.value.last_page, 1)}.`
    : ''
  await nextTick()
  heading.value?.focus()
}, { immediate: true })
</script>

<template>
  <div class="panel-orders">
    <div class="panel-head">
      <div>
        <p class="panel-head__eyebrow">Ventas</p>
        <h1 ref="heading" tabindex="-1">Pedidos</h1>
        <p class="panel-head__lead">
          Los pedidos de la tienda, del más reciente al más antiguo. Abre uno para preparar los decants, registrar un
          pago en la tienda o entregarlo.
        </p>
      </div>
    </div>

    <nav aria-label="Filtrar los pedidos por estado">
      <ul class="panel-tabs">
        <li v-for="item in STATES" :key="item.value">
          <RouterLink
            :to="{ name: 'panel-orders', query: item.value ? { estado: item.value } : {} }"
            :aria-current="state === item.value ? 'page' : undefined"
          >
            {{ item.label }}
          </RouterLink>
        </li>
      </ul>
    </nav>
    <!-- Always in the page, so screen readers announce a new filter or page. -->
    <p class="results-summary" role="status">{{ notice }}</p>

    <LoadingState v-if="orders.loading.value" message="Cargando los pedidos…" />
    <ErrorState v-else-if="orders.problem.value" :problem="orders.problem.value" @retry="orders.reload" />
    <EmptyState
      v-else-if="orders.empty.value"
      :message="state ? `No hay pedidos en «${stateName}».` : 'Todavía no hay pedidos en la tienda.'"
    />
    <template v-else-if="orders.data.value && meta">
      <div class="panel-table" role="region" aria-labelledby="pedidos-tabla" tabindex="0">
        <table>
          <caption id="pedidos-tabla">
            Pedidos: {{ stateName }}, página {{ meta.current_page }} de {{ meta.last_page }}
          </caption>
          <thead>
            <tr>
              <th scope="col">Pedido</th>
              <th scope="col">Cliente</th>
              <th scope="col">Productos</th>
              <th scope="col">Estado</th>
              <th scope="col" class="num">Total</th>
              <th scope="col" class="num">Saldo</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="order in orders.data.value.data" :key="order.id">
              <td>
                <RouterLink :to="{ name: 'panel-order', params: { pedido: order.id } }">{{ orderTitle(order) }}</RouterLink>
              </td>
              <td>{{ order.cliente.nombre ?? 'Cliente' }}</td>
              <td>{{ productsSummary(order) }}</td>
              <td><span class="panel-state" :class="stateTone(order.estado)">{{ statusLabel(order.estado) }}</span></td>
              <td class="num">{{ formatColones(order.subtotal) }}</td>
              <td class="num">
                <template v-if="isClosed(order)">—<span class="visually-hidden">: no se cobra</span></template>
                <template v-else-if="order.estado === 'pendiente_de_pago'">—<span class="visually-hidden">: falta pagar el adelanto</span></template>
                <template v-else>{{ formatColones(order.saldo) }}</template>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <PanelPages :current="meta.current_page" :last="meta.last_page" label="Páginas de los pedidos" />
    </template>
  </div>
</template>

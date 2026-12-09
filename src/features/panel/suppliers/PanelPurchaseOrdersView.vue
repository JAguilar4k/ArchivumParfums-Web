<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'

import { api } from '@/api/client'
import { callApi } from '@/api/problem'
import { useSessionStore } from '@/features/session/store'
import AddButton from '@/shared/AddButton.vue'
import EmptyState from '@/shared/EmptyState.vue'
import ErrorState from '@/shared/ErrorState.vue'
import LoadingState from '@/shared/LoadingState.vue'
import { formatColones } from '@/shared/money'
import SideDrawer from '@/shared/SideDrawer.vue'
import { useApiData } from '@/shared/useApiData'
import PanelPages from '../PanelPages.vue'
import { pageFromQuery, textFromQuery } from '../query'
import PurchaseOrderForm from './PurchaseOrderForm.vue'
import { purchaseDate, purchaseOrderStates, purchaseOrderTones, type PurchaseOrder, type PurchaseOrderStatus } from './purchaseOrder'

const route = useRoute()
const session = useSessionStore()
const page = computed(() => pageFromQuery(route.query.pagina))
const state = computed(() => {
  const value = textFromQuery(route.query.estado)
  return (Object.keys(purchaseOrderStates) as PurchaseOrderStatus[]).find((state) => state === value)
})
const orders = useApiData(
  () => callApi(() => api.GET('/panel/ordenes-de-compra', {
    params: { query: { pagina: page.value, por_pagina: 20, estado: state.value } },
  })),
  (result) => result.data.length === 0,
)
const meta = computed(() => orders.data.value?.meta)
const heading = useTemplateRef<HTMLElement>('heading')
const notice = ref('')
const addLabel = 'Crear una orden de compra'
const addButton = useTemplateRef<InstanceType<typeof AddButton>>('addButton')
const drawerOpen = ref(false)
const sending = ref(false)
const created = ref<PurchaseOrder | null>(null)

async function saved(order: PurchaseOrder): Promise<void> {
  created.value = order
  drawerOpen.value = false
  notice.value = ''
  await orders.reload()
  notice.value = `Se creó la orden de compra para ${order.proveedor.nombre}.`
}

watch([page, state], async (_, previous) => {
  await orders.reload()
  if (previous[0] === undefined) return

  notice.value = meta.value
    ? `${meta.value.total} órdenes de compra. Página ${meta.value.current_page} de ${meta.value.last_page}.`
    : ''
  await nextTick()
  heading.value?.focus()
}, { immediate: true })
</script>

<template>
  <div>
    <div class="panel-head">
      <div>
        <p class="panel-head__eyebrow">Compras</p>
        <h1 ref="heading" tabindex="-1">Órdenes de compra</h1>
        <p class="panel-head__lead">Da seguimiento a lo que le pides al proveedor, desde el envío hasta la recepción.</p>
      </div>
    </div>
    <nav aria-label="Filtrar órdenes de compra por estado">
      <ul class="panel-tabs">
        <li><RouterLink :to="{ name: 'panel-purchase-orders' }" :aria-current="!state ? 'page' : undefined">Todas</RouterLink></li>
        <li v-for="(label, value) in purchaseOrderStates" :key="value">
          <RouterLink :to="{ name: 'panel-purchase-orders', query: { estado: value } }" :aria-current="state === value ? 'page' : undefined">
            {{ label }}
          </RouterLink>
        </li>
      </ul>
    </nav>
    <p class="results-summary status-message" role="status">{{ notice }}</p>
    <p v-if="created">
      <RouterLink class="button button--secondary" :to="{ name: 'panel-purchase-order', params: { orden: created.id } }">
        Ver la orden recién creada
      </RouterLink>
    </p>

    <div v-if="orders.problem.value?.kind !== 'forbidden'" class="panel-table-heading">
      <h2 id="ordenes-de-compra-tabla">Órdenes de compra</h2>
      <AddButton v-if="session.can('orders:manage')" ref="addButton" :label="addLabel" @click="drawerOpen = true" />
    </div>
    <p v-if="!session.can('orders:manage')" class="field-hint">Para crear una orden de compra necesitas acceso a los pedidos.</p>
    <LoadingState v-if="orders.loading.value" message="Cargando las órdenes de compra…" />
    <ErrorState v-else-if="orders.problem.value" :problem="orders.problem.value" @retry="orders.reload" />
    <template v-else-if="orders.data.value && meta">
      <EmptyState v-if="orders.empty.value" message="No hay órdenes de compra en esta página.">
        <button v-if="session.can('orders:manage')" type="button" aria-haspopup="dialog" @click="drawerOpen = true">{{ addLabel }}</button>
      </EmptyState>
      <div v-else class="panel-table" role="region" aria-labelledby="ordenes-de-compra-tabla" tabindex="0">
        <table aria-labelledby="ordenes-de-compra-tabla">
          <thead>
            <tr>
              <th scope="col">Orden</th>
              <th scope="col">Proveedor</th>
              <th scope="col">Estado</th>
              <th scope="col" class="num">Costo total</th>
              <th scope="col" class="num">Pagado</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="order in orders.data.value.data" :key="order.id">
              <td>
                <RouterLink
                  class="purchase-order-link"
                  :to="{ name: 'panel-purchase-order', params: { orden: order.id } }"
                  :aria-label="`Orden de ${order.proveedor.nombre} del ${purchaseDate.format(new Date(order.creada_en))}, código ${order.id}`"
                >
                  {{ purchaseDate.format(new Date(order.creada_en)) }}
                </RouterLink>
              </td>
              <td>{{ order.proveedor.nombre }}</td>
              <td><span class="panel-state" :class="purchaseOrderTones[order.estado]">{{ purchaseOrderStates[order.estado] }}</span></td>
              <td class="num">{{ formatColones(order.costo_total) }}</td>
              <td class="num">{{ formatColones(order.pagado) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <PanelPages :current="meta.current_page" :last="meta.last_page" label="Páginas de órdenes de compra" />
    </template>

    <SideDrawer
      v-model:open="drawerOpen"
      class="panel-form-drawer"
      :trigger="addButton?.button"
      scroll-to-trigger
      :title="addLabel"
      heading-id="orden-compra-form-titulo"
      initial-focus="[name=proveedor_id]"
      :keep-mounted="sending"
    >
      <PurchaseOrderForm v-model:sending="sending" heading-id="orden-compra-form-titulo" @saved="saved" />
    </SideDrawer>
  </div>
</template>

<style scoped>
.purchase-order-link {
  display: inline-flex;
  align-items: center;
  min-block-size: var(--target-size);
  min-inline-size: var(--target-size);
}
</style>

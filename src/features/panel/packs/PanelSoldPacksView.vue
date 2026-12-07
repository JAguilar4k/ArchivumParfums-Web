<script setup lang="ts">
import { computed, nextTick, onMounted, useTemplateRef, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'

import { api } from '@/api/client'
import { callApi } from '@/api/problem'
import type { operations } from '@/api/schema'
import EmptyState from '@/shared/EmptyState.vue'
import ErrorState from '@/shared/ErrorState.vue'
import LoadingState from '@/shared/LoadingState.vue'
import MlAmount from '@/shared/MlAmount.vue'
import { useApiData } from '@/shared/useApiData'
import PanelPages from '../PanelPages.vue'
import { pageFromQuery, textFromQuery } from '../query'

type SoldPackState = NonNullable<NonNullable<operations['decants.packs.sold.index']['parameters']['query']>['estado']>

const states: { value: SoldPackState; label: string; filterLabel: string }[] = [
  { value: 'pendiente_de_pago', label: 'Pendiente de pago', filterLabel: 'Pendientes de pago' },
  { value: 'activo', label: 'Activo', filterLabel: 'Activos' },
  { value: 'agotado', label: 'Agotado', filterLabel: 'Agotados' },
  { value: 'vencido', label: 'Vencido', filterLabel: 'Vencidos' },
]

const stateTones: Partial<Record<string, string>> = {
  pendiente_de_pago: 'panel-state--due',
  activo: 'panel-state--ok',
  agotado: 'panel-state--off',
  vencido: 'panel-state--bad',
}

const route = useRoute()
const heading = useTemplateRef<HTMLElement>('heading')
const page = computed(() => pageFromQuery(route.query.pagina))
const filter = computed(() => {
  const value = textFromQuery(route.query.estado)
  return states.find((state) => state.value === value)
})

const sold = useApiData(
  () => callApi(() => api.GET('/panel/paquetes-vendidos', {
    params: { query: { pagina: page.value, por_pagina: 20, estado: filter.value?.value } },
  })),
  (result) => result.data.length === 0,
)
onMounted(sold.reload)

const meta = computed(() => sold.data.value?.meta)
const notice = computed(() => {
  if (sold.loading.value || !meta.value) return ''
  const { total, current_page, last_page } = meta.value
  const count = total === 1 ? '1 paquete' : `${total} paquetes`
  return `${filter.value?.filterLabel ?? 'Todos'} · ${count} · Página ${current_page} de ${last_page}`
})
const dateTime = new Intl.DateTimeFormat('es-CR', { dateStyle: 'medium', timeStyle: 'short' })

watch([page, filter], async () => {
  void sold.reload()
  await nextTick()
  heading.value?.focus()
})
</script>

<template>
  <ErrorState v-if="sold.problem.value?.kind === 'forbidden'" :problem="sold.problem.value" />
  <div v-else>
    <div class="panel-head">
      <div>
        <p class="panel-head__eyebrow">Ventas</p>
        <h1 ref="heading" tabindex="-1">Paquetes vendidos</h1>
        <p class="panel-head__lead">Consulta el estado y el saldo de los paquetes comprados.</p>
      </div>
    </div>
    <nav aria-label="Filtrar los paquetes vendidos por estado">
      <ul class="panel-tabs">
        <li>
          <RouterLink :to="{ name: 'panel-sold-packs' }" :aria-current="!filter ? 'page' : undefined">Todos</RouterLink>
        </li>
        <li v-for="state in states" :key="state.value">
          <RouterLink
            :to="{ name: 'panel-sold-packs', query: { estado: state.value } }"
            :aria-current="filter?.value === state.value ? 'page' : undefined"
          >
            {{ state.filterLabel }}
          </RouterLink>
        </li>
      </ul>
    </nav>
    <p class="results-summary" role="status">{{ notice }}</p>

    <LoadingState v-if="sold.loading.value" message="Cargando los paquetes vendidos…" />
    <ErrorState v-else-if="sold.problem.value" :problem="sold.problem.value" @retry="sold.reload" />
    <EmptyState
      v-else-if="sold.empty.value"
      :message="filter ? 'No hay paquetes vendidos en este estado.' : 'Todavía no hay paquetes vendidos.'"
    />
    <template v-else-if="sold.data.value && meta">
      <div class="panel-table" role="region" aria-labelledby="paquetes-vendidos-tabla" tabindex="0">
        <table>
          <caption id="paquetes-vendidos-tabla" class="visually-hidden">Paquetes vendidos</caption>
          <thead>
            <tr>
              <th scope="col">Paquete</th>
              <th scope="col">Cliente</th>
              <th scope="col" class="num">Decants restantes</th>
              <th scope="col" class="num">Decants totales</th>
              <th scope="col" class="num">Tamaño por decant</th>
              <th scope="col">Estado</th>
              <th scope="col">Vence</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="pack in sold.data.value.data" :key="pack.id">
              <td>{{ pack.oferta.nombre }}</td>
              <td>{{ pack.cliente.nombre }}</td>
              <td class="num">{{ pack.decants_restantes }}</td>
              <td class="num">{{ pack.decants_totales }}</td>
              <td class="num"><MlAmount :amount="pack.ml_por_decant" /></td>
              <td>
                <span class="panel-state" :class="stateTones[pack.estado] ?? 'panel-state--off'">
                  {{ states.find((state) => state.value === pack.estado)?.label ?? pack.estado }}
                </span>
              </td>
              <td><time :datetime="pack.vence_en">{{ dateTime.format(new Date(pack.vence_en)) }}</time></td>
            </tr>
          </tbody>
        </table>
      </div>
      <PanelPages :current="meta.current_page" :last="meta.last_page" label="Páginas de los paquetes vendidos" />
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'

import { api } from '@/api/client'
import { callApi } from '@/api/problem'
import AddButton from '@/shared/AddButton.vue'
import EmptyState from '@/shared/EmptyState.vue'
import ErrorState from '@/shared/ErrorState.vue'
import LoadingState from '@/shared/LoadingState.vue'
import SideDrawer from '@/shared/SideDrawer.vue'
import { useApiData } from '@/shared/useApiData'
import PanelPages from '../PanelPages.vue'
import { pageFromQuery } from '../query'
import { bottleName, type PanelBottle } from './bottle'
import MlBar from './MlBar.vue'
import RegisterBottleForm from './RegisterBottleForm.vue'

/**
 * "Botellas para decants" of the panel (#12), from `GET /panel/botellas`: each open bottle with its ml in total,
 * left, reserved by orders and free to sell, and the form that registers a new one. After registering one, the list
 * loads again and a line that screen readers announce says so.
 */
const route = useRoute()
const page = computed(() => pageFromQuery(route.query.pagina))

const bottles = useApiData(
  () => callApi(() => api.GET('/panel/botellas', { params: { query: { pagina: page.value, por_pagina: 20 } } })),
  (result) => result.data.length === 0,
)

const meta = computed(() => bottles.data.value?.meta ?? null)
const heading = useTemplateRef<HTMLElement>('heading')
const notice = ref('')
const addLabel = 'Registrar una botella'
const addButton = useTemplateRef<InstanceType<typeof AddButton>>('addButton')
const drawerOpen = ref(false)
const sending = ref(false)
const date = new Intl.DateTimeFormat('es-CR', { dateStyle: 'medium' })

async function registered(bottle: PanelBottle): Promise<void> {
  drawerOpen.value = false
  notice.value = ''
  await bottles.reload()
  notice.value = `Se registró la botella de ${bottleName(bottle)}.`
}

watch(page, async (current, previous) => {
  await bottles.reload()

  if (previous === undefined) return

  notice.value = meta.value ? `Página ${current} de ${meta.value.last_page}.` : ''
  await nextTick()
  heading.value?.focus()
}, { immediate: true })
</script>

<template>
  <div class="panel-bottles">
    <div class="panel-head">
      <div>
        <p class="panel-head__eyebrow">Catálogo</p>
        <h1 ref="heading" tabindex="-1">Botellas para decants</h1>
        <p class="panel-head__lead">
          Las botellas abiertas de las que se sirven decants. Los ml reservados están apartados para pedidos que aún no se
          preparan.
        </p>
      </div>
    </div>
    <!-- Always in the page, so screen readers announce a new bottle or page. -->
    <p class="results-summary status-message" role="status">{{ notice }}</p>

    <div v-if="bottles.problem.value?.kind !== 'forbidden'" class="panel-table-heading">
      <h2 id="botellas-tabla">Botellas<span v-if="meta">, página {{ meta.current_page }} de {{ meta.last_page }}</span></h2>
      <AddButton ref="addButton" :label="addLabel" @click="drawerOpen = true" />
    </div>
    <LoadingState v-if="bottles.loading.value" message="Cargando las botellas…" />
    <ErrorState v-else-if="bottles.problem.value" :problem="bottles.problem.value" @retry="bottles.reload" />
    <EmptyState v-else-if="bottles.empty.value" message="Todavía no hay botellas abiertas.">
      <button type="button" aria-haspopup="dialog" @click="drawerOpen = true">{{ addLabel }}</button>
    </EmptyState>
    <template v-else-if="bottles.data.value && meta">
      <div class="panel-table" role="region" aria-labelledby="botellas-tabla" tabindex="0">
        <table aria-labelledby="botellas-tabla">
          <thead>
            <tr>
              <th scope="col">Botella</th>
              <th scope="col">Mililitros</th>
              <th scope="col">Estado</th>
              <th scope="col">Abierta</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="bottle in bottles.data.value.data" :key="bottle.id">
              <td>
                <RouterLink :to="{ name: 'panel-bottle', params: { botella: bottle.id } }">{{ bottleName(bottle) }}</RouterLink>
                <small>{{ bottle.perfume.marca }}</small>
              </td>
              <td><MlBar :bottle="bottle" /></td>
              <td>
                <span class="panel-state" :class="bottle.estado === 'abierta' ? 'panel-state--ok' : 'panel-state--off'">
                  {{ bottle.estado === 'abierta' ? 'Abierta' : 'Vacía' }}
                </span>
              </td>
              <td>{{ date.format(new Date(bottle.abierta_en)) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <PanelPages :current="meta.current_page" :last="meta.last_page" label="Páginas de las botellas" />
    </template>

    <SideDrawer
      v-model:open="drawerOpen"
      class="panel-form-drawer"
      :trigger="addButton?.button"
      scroll-to-trigger
      title="Registrar una botella abierta"
      heading-id="registrar-botella-titulo"
      initial-focus="#botella-perfume"
      :keep-mounted="sending"
    >
      <RegisterBottleForm v-model:sending="sending" @registered="registered" />
    </SideDrawer>
  </div>
</template>

<script setup lang="ts">
import { computed, inject, nextTick, onMounted, useTemplateRef } from 'vue'
import { RouterLink, useRoute } from 'vue-router'

import { api } from '@/api/client'
import { callApi } from '@/api/problem'
import { useSessionStore } from '@/features/session/store'
import { STORE_PROFILE } from '@/features/storefront/profile'
import EmptyState from '@/shared/EmptyState.vue'
import ErrorState from '@/shared/ErrorState.vue'
import LoadingState from '@/shared/LoadingState.vue'
import MlAmount from '@/shared/MlAmount.vue'
import { formatColones } from '@/shared/money'
import { useApiData } from '@/shared/useApiData'
import PackPurchase from './PackPurchase.vue'

const route = useRoute()
const store = inject(STORE_PROFILE)
const session = useSessionStore()
const tienda = computed(() => String(route.params.tienda))
const heading = useTemplateRef<HTMLElement>('heading')
const packs = useApiData(
  () => callApi(() => api.GET('/tiendas/{tienda}/paquetes', { params: { path: { tienda: tienda.value } } })),
  (result) => result.data.length === 0,
)

onMounted(async () => {
  await packs.reload()
  await nextTick()
  if (route.hash.startsWith('#paquete-') && document.activeElement === heading.value) {
    document.getElementById(route.hash.slice(1))?.focus()
  }
})
</script>

<template>
  <div class="page">
    <h1 ref="heading" tabindex="-1">Paquetes de decants</h1>
    <LoadingState v-if="packs.loading.value" message="Cargando los paquetes…" />
    <ErrorState v-else-if="packs.problem.value" :problem="packs.problem.value" @retry="packs.reload" />
    <EmptyState v-else-if="packs.empty.value" message="Esta tienda todavía no tiene paquetes a la venta." />
    <ul v-else-if="packs.data.value" class="card-list">
      <li v-for="pack in packs.data.value.data" :key="pack.id" class="card">
        <h2 :id="`paquete-${pack.id}`" tabindex="-1">{{ pack.nombre }}</h2>
        <dl class="facts">
          <div><dt>Decants incluidos</dt><dd>{{ pack.cantidad_decants }}</dd></div>
          <div><dt>Contenido por decant</dt><dd><MlAmount :amount="pack.ml_por_decant" /></dd></div>
          <div><dt>Precio</dt><dd>{{ formatColones(pack.precio) }}</dd></div>
          <div><dt>Vigencia</dt><dd>{{ pack.vigencia_dias }} {{ pack.vigencia_dias === 1 ? 'día' : 'días' }}</dd></div>
          <div v-if="pack.precio_maximo_por_ml !== null">
            <dt>Tope de precio por mililitro</dt><dd>{{ formatColones(pack.precio_maximo_por_ml) }}</dd>
          </div>
        </dl>
        <PackPurchase
          v-if="session.role === 'cliente'"
          :tienda="tienda"
          :pack="pack"
          :default-gateway="store?.pasarela_por_defecto"
        />
        <RouterLink
          v-else-if="!session.isSignedIn"
          :to="{ name: 'sign-in', query: { redirect: `${route.path}#paquete-${pack.id}` } }"
          class="button"
          :aria-label="`Inicia sesión para comprar ${pack.nombre}`"
        >
          Inicia sesión para comprar
        </RouterLink>
        <p v-else>Para comprar un paquete, inicia sesión con una cuenta de cliente.</p>
      </li>
    </ul>
  </div>
</template>

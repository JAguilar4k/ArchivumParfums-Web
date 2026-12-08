<script setup lang="ts">
import { onMounted, ref } from 'vue'

import { formatDay, formatHour } from '@/features/appointments/time'
import EmptyState from '@/shared/EmptyState.vue'
import ErrorState from '@/shared/ErrorState.vue'
import LoadingState from '@/shared/LoadingState.vue'
import MlAmount from '@/shared/MlAmount.vue'
import { useApiData } from '@/shared/useApiData'
import { loadCustomerPacks } from './customerPacks'
import PackCatalog from './PackCatalog.vue'

const packs = useApiData(loadCustomerPacks, (result) => result.data.length === 0)
const openPackId = ref('')
const labels = new Map([
  ['pendiente_de_pago', 'Pendiente de pago'],
  ['activo', 'Activo'],
  ['agotado', 'Agotado'],
  ['vencido', 'Vencido'],
])

onMounted(packs.reload)
</script>

<template>
  <div class="page">
    <h1>Mis paquetes</h1>
    <LoadingState v-if="packs.loading.value" message="Cargando tus paquetes…" />
    <ErrorState v-else-if="packs.problem.value" :problem="packs.problem.value" @retry="packs.reload" />
    <EmptyState v-else-if="packs.empty.value" message="Todavía no tienes paquetes." />
    <ul v-else-if="packs.data.value" class="card-list">
      <li v-for="pack in packs.data.value.data" :key="pack.id" class="card">
        <h2>{{ pack.oferta.nombre }}</h2>
        <dl class="facts">
          <div><dt>Tienda</dt><dd>{{ pack.tienda.nombre }}</dd></div>
          <div><dt>Estado</dt><dd>{{ labels.get(pack.estado) ?? 'Estado desconocido' }}</dd></div>
          <div><dt>Decants restantes</dt><dd>{{ pack.decants_restantes }} de {{ pack.decants_totales }}</dd></div>
          <div><dt>Contenido por decant</dt><dd><MlAmount :amount="pack.ml_por_decant" /></dd></div>
          <div>
            <dt>Vencimiento</dt>
            <dd><time :datetime="pack.vence_en">{{ formatDay(pack.vence_en) }}, {{ formatHour(pack.vence_en) }}</time></dd>
          </div>
        </dl>
        <template v-if="pack.estado === 'activo' && pack.decants_restantes > 0">
          <div class="form-actions">
            <button
              type="button"
              :aria-expanded="openPackId === pack.id"
              :aria-controls="`canjes-${pack.id}`"
              @click="openPackId = openPackId === pack.id ? '' : pack.id"
            >{{ openPackId === pack.id ? 'Cerrar selección de decants' : 'Elegir mis decants' }}</button>
          </div>
          <div :id="`canjes-${pack.id}`" :hidden="openPackId !== pack.id">
            <PackCatalog
              v-if="openPackId === pack.id"
              :tienda="pack.tienda.slug"
              :size="pack.ml_por_decant"
              :cap="pack.precio_maximo_por_ml"
              :pack="pack"
            />
          </div>
        </template>
      </li>
    </ul>
  </div>
</template>

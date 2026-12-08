<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'

import { useCartStore } from '@/features/cart/store'
import PerfumeCard from '@/features/storefront/PerfumeCard.vue'
import { perfumeName } from '@/features/storefront/perfumeName'
import ErrorState from '@/shared/ErrorState.vue'
import { useApiData } from '@/shared/useApiData'
import type { CustomerPack } from './customerPacks'
import { loadPackCatalog, type PackChoice } from './packCatalog'

const props = defineProps<{
  tienda: string
  size: number
  cap: number | null
  pack?: CustomerPack
}>()

const cart = useCartStore()
const page = ref(1)
const selected = ref<PackChoice[]>([])
const notice = ref('')
const catalog = useApiData(() => loadPackCatalog(props.tienda, props.size, props.cap, page.value))
const lastPage = computed(() => catalog.data.value?.lastPage ?? 1)
const available = computed(() => props.pack
  ? Math.max(0, props.pack.decants_restantes - cart.packDecantCount(props.tienda, props.pack.id))
  : 0)
const resultNotice = computed(() => {
  if (catalog.loading.value) return 'Buscando perfumes canjeables…'
  if (!catalog.data.value) return ''

  const count = catalog.data.value.choices.length
  const summary = count === 0
    ? 'No hay perfumes canjeables en esta página.'
    : count === 1 ? 'Un perfume canjeable.' : `${count} perfumes canjeables.`
  return lastPage.value > 1 ? `Página ${page.value} de ${lastPage.value}. ${summary}` : summary
})

watch(() => [props.tienda, props.size, props.cap], () => {
  if (props.pack) cart.load(props.tienda)
  page.value = 1
  selected.value = []
  notice.value = ''
  void catalog.reload()
}, { immediate: true })

function paginate(offset: number): void {
  const target = page.value + offset
  if (catalog.loading.value || target < 1 || target > lastPage.value) return

  page.value = target
  void catalog.reload()
}

function isSelected(id: string): boolean {
  return selected.value.some(({ perfume }) => perfume.id === id)
}

function toggle(choice: PackChoice): void {
  notice.value = ''
  if (isSelected(choice.perfume.id)) {
    selected.value = selected.value.filter(({ perfume }) => perfume.id !== choice.perfume.id)
  } else if (selected.value.length < available.value) {
    selected.value.push(choice)
  }
}

function add(): void {
  if (!props.pack || !selected.value.length || selected.value.length > available.value) return

  const decants = selected.value.map(({ perfume, decant }) => ({
    perfumeId: perfume.id,
    perfume: perfumeName(perfume.marca, perfume.nombre),
    bottleId: decant.botella_id,
    ml: decant.ml,
    price: decant.precio,
    family: perfume.familia,
    photo: perfume.foto_variantes?.[0]?.url ?? perfume.foto_url,
  }))
  if (!cart.addPackDecants(props.tienda, props.pack.id, props.pack.decants_restantes, decants)) return

  selected.value = []
  notice.value = decants.length === 1 ? 'Agregaste un canje al carrito.' : `Agregaste ${decants.length} canjes al carrito.`
}
</script>

<template>
  <div class="pack-catalog">
    <p v-if="pack" class="results-summary" role="status">
      {{ available === 0 ? 'Ya elegiste todos los decants del saldo de este paquete en el carrito.'
        : `${selected.length} de ${available} seleccionados.` }}
    </p>
    <p class="results-summary" role="status">{{ resultNotice }}</p>
    <ErrorState v-if="catalog.problem.value" :problem="catalog.problem.value" @retry="catalog.reload" />
    <ul v-else-if="!catalog.loading.value && catalog.data.value?.choices.length" class="pack-catalog__grid" role="list">
      <PerfumeCard
        v-for="choice in catalog.data.value.choices"
        :key="choice.perfume.id"
        :perfume="choice.perfume"
        :slug="tienda"
        :read-only="!pack"
        :checked="isSelected(choice.perfume.id)"
        :disabled="selected.length >= available && !isSelected(choice.perfume.id)"
        compact
        @toggle="toggle(choice)"
      />
    </ul>
    <div v-if="lastPage > 1" class="form-actions" role="group" aria-label="Páginas de perfumes canjeables">
      <button
        type="button"
        class="button--secondary"
        :aria-disabled="catalog.loading.value || page <= 1 || undefined"
        @click="paginate(-1)"
      >Página anterior</button>
      <button
        type="button"
        class="button--secondary"
        :aria-disabled="catalog.loading.value || page >= lastPage || undefined"
        @click="paginate(1)"
      >Página siguiente</button>
    </div>
    <template v-if="pack">
      <div class="form-actions">
        <button type="button" :aria-disabled="!selected.length || selected.length > available || undefined" @click="add">
          Agregar canjes al carrito
        </button>
        <RouterLink class="button button--secondary" :to="{ name: 'cart', params: { tienda } }">Ver el carrito</RouterLink>
      </div>
      <p class="results-summary" role="status">{{ notice }}</p>
    </template>
  </div>
</template>

<style scoped>
.pack-catalog {
  display: grid;
  gap: 0.75rem;
  width: 100%;
}

.pack-catalog__grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr));
  gap: 0.75rem;
  padding: 0;
  list-style: none;
}
</style>

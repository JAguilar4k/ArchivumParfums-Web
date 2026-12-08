<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

import { groupAttributes, type ApiProblem } from '@/api/problem'
import type { components } from '@/api/schema'
import type { ShowcaseQuery } from '@/features/storefront/filters'
import PerfumeCard from '@/features/storefront/PerfumeCard.vue'
import { cachedShowcase, loadShowcase } from '@/features/storefront/publicStore'
import FieldError from '@/shared/FieldError.vue'
import ProblemNotice from '@/shared/ProblemNotice.vue'
import { useApiData } from '@/shared/useApiData'
import type { Named } from './appointment'

type ShowcasePerfume = components['schemas']['ShowcasePerfume']
const PAGE_SIZE = 6
// Only perfumes with an open bottle can be tried at the appointment (R12): con_decants keeps those, so the picker never
// offers one that the booking would reject.
const BASE_QUERY = { por_pagina: PAGE_SIZE, con_decants: true } as const

const props = defineProps<{ tienda: string; max: number; problem: ApiProblem | null }>()
const chosen = defineModel<Named[]>('chosen', { required: true })
const text = ref('')
const query = ref<ShowcaseQuery>({ ...BASE_QUERY })
const showcase = useApiData(
  () => loadShowcase(props.tienda, query.value),
  undefined,
  { cached: () => cachedShowcase(props.tienda, query.value), keepPrevious: true },
)

const results = computed(() => showcase.data.value?.data ?? [])
const meta = computed(() => showcase.data.value?.meta)
const full = computed(() => chosen.value.length >= props.max)
const resultNotice = computed(() => {
  if (showcase.loading.value) return 'Buscando perfumes…'
  if (!meta.value) return ''
  const { total, current_page: page, last_page: pages } = meta.value

  if (total === 0) {
    return query.value.texto
      ? `No hay perfumes que coincidan con «${query.value.texto}».`
      : 'La tienda no tiene ahora perfumes abiertos para probar.'
  }

  const count = total === 1 ? 'Un perfume.' : `${total} perfumes.`
  return pages > 1 ? `${count} Página ${page} de ${pages}.` : count
})

function search(): void {
  query.value = { ...BASE_QUERY, texto: text.value.trim() || undefined }
  void showcase.reload()
}

function paginate(offset: number): void {
  const page = (meta.value?.current_page ?? 1) + offset
  if (showcase.loading.value || page < 1 || page > (meta.value?.last_page ?? 1)) return

  query.value = { ...query.value, pagina: page > 1 ? page : undefined }
  void showcase.reload()
}

function isChosen(id: string): boolean {
  return chosen.value.some((perfume) => perfume.id === id)
}

function toggle(perfume: ShowcasePerfume): void {
  if (isChosen(perfume.id)) {
    chosen.value = chosen.value.filter((item) => item.id !== perfume.id)
  } else if (!full.value) {
    chosen.value = [...chosen.value, { id: perfume.id, nombre: perfume.nombre }]
  }
}

onMounted(showcase.reload)
</script>

<template>
  <fieldset class="choice-group perfume-picker" name="perfumes" tabindex="-1" v-bind="groupAttributes(problem, 'perfumes', 'pista-perfumes')">
    <legend>Perfumes que quieres probar</legend>
    <p id="pista-perfumes" class="field-hint">
      Puedes elegir hasta {{ max === 1 ? 'un perfume' : `${max} perfumes` }}. Solo aparecen los que la tienda tiene abiertos para probar.
    </p>
    <p class="results-summary" role="status">{{ full ? 'Llegaste al máximo. Quita un perfume para elegir otro.' : '' }}</p>
    <FieldError :problem="problem" field="perfumes" />

    <div class="form-field">
      <label for="buscar-perfume">Buscar un perfume por marca o nombre</label>
      <input id="buscar-perfume" v-model="text" type="search" name="buscar-perfume" @keydown.enter.prevent="search" />
    </div>
    <div class="form-actions">
      <button type="button" class="button--secondary" @click="search">Buscar perfumes</button>
    </div>
    <p class="results-summary" role="status">{{ resultNotice }}</p>
    <ProblemNotice v-if="showcase.problem.value" :problem="showcase.problem.value" />

    <ul v-if="results.length > 0" class="perfume-picker__grid" role="list">
      <PerfumeCard
        v-for="perfume in results"
        :key="perfume.id"
        :perfume="perfume"
        :slug="tienda"
        :checked="isChosen(perfume.id)"
        :disabled="full && !isChosen(perfume.id)"
        compact
        @toggle="toggle(perfume)"
      />
    </ul>
    <nav v-if="meta && meta.last_page > 1" class="form-actions" aria-label="Páginas de perfumes para la cita">
      <button
        type="button"
        class="button--secondary"
        :aria-disabled="showcase.loading.value || meta.current_page <= 1 || undefined"
        @click="paginate(-1)"
      >Página anterior</button>
      <button
        type="button"
        class="button--secondary"
        :aria-disabled="showcase.loading.value || meta.current_page >= meta.last_page || undefined"
        @click="paginate(1)"
      >Página siguiente</button>
    </nav>
  </fieldset>
</template>

<style scoped>
.perfume-picker {
  max-width: none;
  padding: 0.75rem;
}

.perfume-picker__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.75rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

@media (min-width: 40rem) {
  .perfume-picker__grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
</style>

<script setup lang="ts">
import { RouterLink, useRoute } from 'vue-router'

/**
 * The pages of a list of the panel, kept in the address (`?pagina=`) with the rest of its query, such as a filter.
 */
defineProps<{ current: number; last: number; label: string }>()

const route = useRoute()

function pageTo(page: number) {
  const query = { ...route.query }

  if (page > 1) {
    query.pagina = String(page)
  } else {
    delete query.pagina
  }

  return { name: route.name ?? undefined, params: route.params, query }
}
</script>

<template>
  <nav v-if="last > 1" class="panel-pages" :aria-label="label">
    <RouterLink v-if="current > 1" :to="pageTo(current - 1)">Página anterior</RouterLink>
    <span>Página <span class="panel-pages__current" aria-current="page">{{ current }}</span> de {{ last }}</span>
    <RouterLink v-if="current < last" :to="pageTo(current + 1)">Página siguiente</RouterLink>
  </nav>
</template>

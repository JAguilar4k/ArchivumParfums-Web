<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'

import { prefetchShowcase } from '@/features/storefront/publicStore'

const props = defineProps<{ tienda: string; families: string[] }>()
const emit = defineEmits<{ navigate: [] }>()
const route = useRoute()
const decantsOnly = computed(() => route.name === 'storefront' && route.query.con_decants === '1')
const showcaseLinks = computed<{ title: string; family?: string }[]>(() => [
  { title: 'Vitrina' },
  ...props.families.slice(0, 5).map((family) => ({ title: family, family })),
])

function preloadDecants(): void {
  void prefetchShowcase(props.tienda, { por_pagina: 12, con_decants: true })
}

function preload(family?: string): void {
  void prefetchShowcase(props.tienda, { por_pagina: 12, ...(family ? { familia: family } : {}) })
}
</script>

<template>
  <nav class="store-categories" aria-label="Categorías">
    <ul>
      <li v-for="link in showcaseLinks" :key="link.family ? `family:${link.family}` : 'showcase'">
        <RouterLink
          v-slot="{ href, navigate }"
          custom
          :to="{ name: 'storefront', params: { tienda }, query: link.family ? { familia: link.family } : {} }"
        >
          <a
            :href="href"
            :aria-current="route.name === 'storefront' && route.query.familia === link.family && !decantsOnly ? 'page' : undefined"
            @pointerenter="preload(link.family)"
            @focusin="preload(link.family)"
            @click="navigate($event); emit('navigate')"
          >{{ link.title }}</a>
        </RouterLink>
      </li>
      <li>
        <RouterLink
          v-slot="{ href, navigate }"
          custom
          :to="{ name: 'storefront', params: { tienda }, query: { con_decants: '1' } }"
        >
          <a
            :href="href"
            :aria-current="decantsOnly ? 'page' : undefined"
            @pointerenter="preloadDecants"
            @focusin="preloadDecants"
            @click="navigate($event); emit('navigate')"
          >Decants</a>
        </RouterLink>
      </li>
      <li>
        <RouterLink :to="{ name: 'store-packs', params: { tienda } }" @click="emit('navigate')">Paquetes de decants</RouterLink>
      </li>
      <li>
        <RouterLink :to="{ name: 'book-appointment', params: { tienda } }" @click="emit('navigate')">Cita de prueba</RouterLink>
      </li>
      <li>
        <RouterLink :to="{ name: 'recommendations', params: { tienda } }" @click="emit('navigate')">Recomendador</RouterLink>
      </li>
      <li><RouterLink :to="{ name: 'help' }" @click="emit('navigate')">Ayuda</RouterLink></li>
    </ul>
  </nav>
</template>

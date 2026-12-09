<script setup lang="ts">
import { computed } from 'vue'

import type { components } from '@/api/schema'

import BottleArt from './BottleArt.vue'

const props = defineProps<{
  id: string
  family?: string | null
  photo?: string | null
  variants?: components['schemas']['ShowcasePerfume']['foto_variantes']
  sizes?: string
  alt?: string
}>()
const srcset = computed(() => props.variants?.map(({ ancho, url }) => `${url} ${ancho}w`).join(', ') || undefined)
</script>

<template>
  <div class="perfume-art">
    <img
      v-if="photo"
      :src="photo"
      :srcset="srcset"
      :sizes="srcset ? sizes : undefined"
      :alt="alt ?? ''"
      width="600"
      height="660"
      loading="lazy"
      decoding="async"
    />
    <BottleArt v-else :id="id" :family="family" />
    <slot />
  </div>
</template>

<style scoped>
.perfume-art {
  position: relative;
  display: grid;
  place-items: center;
  aspect-ratio: 4 / 5;
  overflow: hidden;
  background: radial-gradient(70% 55% at 50% 45%, #3a2b24, #1b1310 70%, #140e0c);
}

.perfume-art img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.perfume-art .bottle-art {
  width: min(56%, var(--bottle-width, 9rem));
  height: auto;
  filter: drop-shadow(0 18px 18px rgb(0 0 0 / 55%));
}

.perfume-art--display .bottle-art {
  position: absolute;
  inset: 0;
  margin: auto;
  width: 84%;
  height: 84%;
}
</style>

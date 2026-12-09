<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'

import type { components } from '@/api/schema'
import { openCartDrawer } from '@/features/cart/drawer'
import { useCartStore } from '@/features/cart/store'
import MlAmount from '@/shared/MlAmount.vue'
import { formatColones } from '@/shared/money'
import { concentrationLabel, tagLabel } from './labels'
import PerfumeArt from './PerfumeArt.vue'
import { perfumeName } from './perfumeName'
import { prefetchPerfume } from './publicStore'

const props = withDefaults(defineProps<{
  perfume: components['schemas']['ShowcasePerfume']
  slug: string
  heading?: 'h2' | 'h3'
  /** The moment of the day that the showcase is filtered by: the badge names it when the perfume has it. */
  moment?: string | null
  compact?: boolean
  readOnly?: boolean
  checked?: boolean
  disabled?: boolean
}>(), { heading: 'h3', moment: undefined })
const emit = defineEmits<{ toggle: [] }>()

const cart = useCartStore()
const fullName = computed(() => perfumeName(props.perfume.marca, props.perfume.nombre))
const smallest = computed(() => [...props.perfume.presentaciones].sort((a, b) => a.ml - b.ml)[0])
const moment = computed(() => {
  const moments = props.perfume.etiquetas.momento
  return props.moment && moments.includes(props.moment) ? props.moment : moments[0]
})

function preload(): void {
  void prefetchPerfume(props.slug, props.perfume.id)
}

function add(event: MouseEvent): void {
  const offer = smallest.value
  if (!offer) return

  cart.addBottle(props.slug, {
    perfumeId: props.perfume.id,
    perfume: fullName.value,
    presentationId: offer.id,
    ml: offer.ml,
    price: offer.precio_venta,
    family: props.perfume.familia,
    photo: props.perfume.foto_variantes?.[0]?.url ?? props.perfume.foto_url,
  })
  openCartDrawer({
    slug: props.slug,
    message: `Se agregó ${props.perfume.nombre}, botella de ${offer.ml} mililitros.`,
    trigger: event.currentTarget as HTMLElement,
  })
}
</script>

<template>
  <li v-if="compact" class="perfume-card--compact">
    <PerfumeArt
      :id="perfume.id"
      :family="perfume.familia"
      :photo="perfume.foto_url"
      :variants="perfume.foto_variantes"
      sizes="auto, (max-width: 40rem) 45vw, 12rem"
    />
    <component :is="readOnly ? 'div' : 'label'" class="perfume-card__choice">
      <input v-if="!readOnly" type="checkbox" :checked="checked" :disabled="disabled" @change="emit('toggle')" />
      <span>
        <strong>{{ perfume.nombre }}</strong>{{ ' ' }}
        <span class="perfume-card__brand">{{ perfume.marca }}</span>
      </span>
    </component>
  </li>
  <li v-else class="perfume-card" @pointerenter="preload" @focusin="preload">
    <PerfumeArt
      class="perfume-art--display"
      :id="perfume.id"
      :family="perfume.familia"
      :photo="perfume.foto_url"
      :variants="perfume.foto_variantes"
      sizes="auto, (max-width: 40rem) 50vw, (max-width: 57rem) 33vw, (max-width: 80rem) 25vw, 19rem"
    >
      <span v-if="moment" class="perfume-badge">{{ tagLabel(moment) }}</span>
    </PerfumeArt>
    <component :is="heading" class="perfume-card__heading">
      <span class="perfume-brand" aria-hidden="true">{{ perfume.marca }}</span>{{ ' ' }}
      <RouterLink
        :to="{ name: 'perfume', params: { tienda: slug, perfume: perfume.id } }"
        :aria-label="fullName"
        class="perfume-card__link perfume-card__name"
      >{{ perfume.nombre }}</RouterLink>
    </component>
    <template v-if="smallest">
      <p class="perfume-card__size">
        Botella de <MlAmount :amount="smallest.ml" /><template v-if="perfume.concentracion"> · {{ concentrationLabel(perfume.concentracion) }}</template>
      </p>
      <p class="perfume-card__price">{{ formatColones(smallest.precio_venta) }}</p>
      <button
        class="button--secondary perfume-card__add"
        type="button"
        :aria-label="`Agregar al carrito: ${perfume.nombre}, botella de ${smallest.ml} ml`"
        @click="add"
      >
        Agregar<span class="perfume-card__add-suffix"> al carrito</span>
      </button>
    </template>
  </li>
</template>

<style src="./catalog.css"></style>

<style scoped>
.perfume-card--compact {
  position: relative;
  min-width: 0;
  border: 1px solid var(--color-border);
  background: var(--color-surface);
  overflow-wrap: break-word;
}

.perfume-card--compact .perfume-art {
  aspect-ratio: 2 / 1;
  --bottle-width: 3rem;
  border-block-end: 1px solid var(--color-divider);
}

.perfume-card--compact:has(input:checked) {
  border-color: var(--color-accent);
  background: var(--color-selected);
}

.perfume-card__choice {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-height: var(--target-size);
  padding: 0.5rem;
  font-weight: 400;
}

.perfume-card__choice input {
  position: relative;
  z-index: 1;
}

label.perfume-card__choice::after {
  position: absolute;
  inset: 0;
  content: '';
  cursor: pointer;
}

.perfume-card__choice:has(input:disabled)::after {
  cursor: default;
}

.perfume-card__choice:has(input:focus-visible)::after {
  outline: 3px solid var(--color-focus);
  outline-offset: 2px;
}

.perfume-card__brand {
  display: block;
  color: var(--color-text-muted);
  font-size: 0.875rem;
}
</style>

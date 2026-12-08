<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import { fieldAttributes, type ApiProblem } from '@/api/problem'
import FieldError from '@/shared/FieldError.vue'
import { formatColones } from '@/shared/money'
import { PRICE_FILTERS, type PriceFilter } from './filters'

const props = defineProps<{
  minimum: string
  maximum: string
  ceiling: number | null
  problem: ApiProblem | null
}>()
const emit = defineEmits<{ edit: [field: PriceFilter, value: string]; choose: [field: PriceFilter, value: string] }>()

const labels = {
  precio_minimo: 'Precio mínimo en colones',
  precio_maximo: 'Precio máximo en colones',
}
const values = computed(() => ({ precio_minimo: props.minimum, precio_maximo: props.maximum }))
const preview = ref<Partial<Record<PriceFilter, number>>>({})

function sliderValue(field: PriceFilter, fallback: number): number {
  const price = values.value[field] === '' ? fallback : Number(values.value[field])
  const value = preview.value[field] ?? (Number.isFinite(price) ? price : fallback)
  return Math.max(0, Math.min(value, props.ceiling ?? 0))
}

const rangeMaximum = computed(() => sliderValue('precio_maximo', props.ceiling ?? 0))
const rangeMinimum = computed(() => Math.min(sliderValue('precio_minimo', 0), rangeMaximum.value))

watch(() => [props.minimum, props.maximum, props.ceiling], () => { preview.value = {} })

function move(field: PriceFilter, event: Event): number {
  const input = event.target as HTMLInputElement
  const price = field === 'precio_minimo'
    ? Math.min(input.valueAsNumber, rangeMaximum.value)
    : Math.max(input.valueAsNumber, rangeMinimum.value)
  input.value = String(price)
  preview.value[field] = price
  return price
}

function commit(field: PriceFilter, event: Event): void {
  const price = move(field, event)
  const defaultPrice = field === 'precio_minimo' ? 0 : props.ceiling
  preview.value = {}
  emit('choose', field, price === defaultPrice ? '' : String(price))
}
</script>

<template>
  <fieldset class="choice-group price-filter">
    <legend>Precio</legend>
    <template v-if="ceiling !== null">
      <div class="price-filter__bounds">
        <label for="showcase-price-min-slider">Mínimo <span aria-hidden="true">{{ formatColones(rangeMinimum) }}</span></label>
        <label for="showcase-price-max-slider">Máximo <span aria-hidden="true">{{ formatColones(rangeMaximum) }}</span></label>
      </div>
      <div class="price-filter__sliders" :class="{ 'price-filter__sliders--at-ceiling': rangeMinimum === ceiling }">
        <input
          id="showcase-price-min-slider"
          type="range"
          min="0"
          :max="ceiling"
          step="1"
          :value="rangeMinimum"
          :disabled="ceiling === 0"
          :aria-valuetext="formatColones(rangeMinimum)"
          @input="move('precio_minimo', $event)"
          @change="commit('precio_minimo', $event)"
        />
        <input
          id="showcase-price-max-slider"
          type="range"
          min="0"
          :max="ceiling"
          step="1"
          :value="rangeMaximum"
          :disabled="ceiling === 0"
          :aria-valuetext="formatColones(rangeMaximum)"
          @input="move('precio_maximo', $event)"
          @change="commit('precio_maximo', $event)"
        />
      </div>
    </template>

    <p id="showcase-price-hint" class="field-hint">Escribe un importe sin puntos ni espacios.</p>
    <div v-for="field in PRICE_FILTERS" :key="field" class="form-field">
      <label :for="field">{{ labels[field] }}</label>
      <input
        :id="field"
        :name="field"
        type="number"
        min="0"
        :max="ceiling ?? undefined"
        step="1"
        inputmode="numeric"
        :placeholder="String(field === 'precio_minimo' ? 0 : ceiling ?? '')"
        :value="values[field]"
        v-bind="fieldAttributes(problem, field, 'showcase-price-hint')"
        @input="emit('edit', field, ($event.target as HTMLInputElement).value)"
      />
      <div role="status"><FieldError :problem="problem" :field="field" /></div>
    </div>
  </fieldset>
</template>

<style scoped>
.price-filter { min-inline-size: 0; margin: 0; padding: 0; border: 0; }
.price-filter legend { margin-block-end: .5rem; }

.price-filter__bounds {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: .5rem;
}

.price-filter__bounds label { overflow-wrap: anywhere; }
.price-filter__bounds label:last-child { text-align: end; }
.price-filter__bounds span { display: block; }

.price-filter__sliders {
  position: relative;
  min-height: var(--target-size);
  background: linear-gradient(var(--color-text), var(--color-text))
    center / calc(100% - var(--target-size)) 2px no-repeat;
}

.price-filter__sliders input {
  position: absolute;
  inset: 0;
  appearance: none;
  min-height: var(--target-size);
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  pointer-events: none;
}

.price-filter__sliders input:focus-visible,
.price-filter__sliders--at-ceiling input:first-child { z-index: 1; }

.price-filter__sliders input::-webkit-slider-thumb {
  appearance: none;
  width: var(--target-size);
  height: var(--target-size);
  border: 0;
  border-radius: 50%;
  background: radial-gradient(circle, var(--color-accent) 0 9px, var(--color-surface) 10px 11px, transparent 12px);
  pointer-events: auto;
  cursor: ew-resize;
}

.price-filter__sliders input::-moz-range-thumb {
  width: var(--target-size);
  height: var(--target-size);
  border: 0;
  border-radius: 50%;
  background: radial-gradient(circle, var(--color-accent) 0 9px, var(--color-surface) 10px 11px, transparent 12px);
  pointer-events: auto;
  cursor: ew-resize;
}

.price-filter__sliders input:focus-visible::-webkit-slider-thumb {
  background: radial-gradient(circle, var(--color-focus) 0 9px, var(--color-surface) 10px 11px, transparent 12px);
}

.price-filter__sliders input:focus-visible::-moz-range-thumb {
  background: radial-gradient(circle, var(--color-focus) 0 9px, var(--color-surface) 10px 11px, transparent 12px);
}

@media (forced-colors: active) {
  .price-filter__sliders {
    --color-text: CanvasText;
    --color-accent: ButtonText;
    --color-surface: Canvas;
    --color-focus: Highlight;
    forced-color-adjust: none;
  }
}
</style>

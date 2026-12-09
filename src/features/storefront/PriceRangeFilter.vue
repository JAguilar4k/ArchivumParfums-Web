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

const labels = { precio_minimo: 'Mínimo', precio_maximo: 'Máximo' }
const sliderLabels = { precio_minimo: 'Precio mínimo', precio_maximo: 'Precio máximo' }
const values = computed(() => ({ precio_minimo: props.minimum, precio_maximo: props.maximum }))
const preview = ref<Partial<Record<PriceFilter, number>>>({})
const editing = ref<PriceFilter | null>(null)
const draft = ref('')
const amounts = new Intl.NumberFormat('es-CR', { maximumFractionDigits: 0 })

function sliderValue(field: PriceFilter, fallback: number): number {
  const price = values.value[field] === '' ? fallback : Number(values.value[field])
  const value = preview.value[field] ?? (Number.isFinite(price) ? price : fallback)
  return Math.max(0, Math.min(value, props.ceiling ?? 0))
}

const rangeMaximum = computed(() => sliderValue('precio_maximo', props.ceiling ?? 0))
const rangeMinimum = computed(() => Math.min(sliderValue('precio_minimo', 0), rangeMaximum.value))

watch(() => [props.minimum, props.maximum, props.ceiling], () => { preview.value = {} })

/** The amount each number shows: what the person types while editing it, else the price of its handle with thousands. */
function shown(field: PriceFilter): string {
  if (editing.value === field) return draft.value
  if (props.ceiling !== null) return amounts.format(field === 'precio_minimo' ? rangeMinimum.value : rangeMaximum.value)
  const price = Number(values.value[field])
  return values.value[field] !== '' && Number.isFinite(price) ? amounts.format(price) : ''
}

function startEditing(field: PriceFilter, event: FocusEvent): void {
  editing.value = field
  draft.value = values.value[field]
  const input = event.target as HTMLInputElement
  input.value = draft.value
  input.select()
}

// Only the digits count, so a space, a point or the colón sign never makes the price invalid; the bound of the store
// (zero or the most expensive perfume) means no filter.
function type(field: PriceFilter, event: Event): void {
  const input = event.target as HTMLInputElement
  draft.value = input.value
  const digits = input.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '')
  const bound = field === 'precio_minimo' ? '0' : String(props.ceiling ?? '')
  emit('edit', field, digits === bound ? '' : digits)
}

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
    <p id="showcase-price-hint" class="visually-hidden">Escribe el importe en colones o mueve el control.</p>
    <div class="price-filter__bounds">
      <div v-for="field in PRICE_FILTERS" :key="field" class="price-filter__bound">
        <label :for="field">{{ labels[field] }}</label>
        <span class="price-filter__amount">
          <span aria-hidden="true">₡</span>
          <input
            :id="field"
            :name="field"
            type="text"
            inputmode="numeric"
            autocomplete="off"
            :value="shown(field)"
            v-bind="fieldAttributes(problem, field, 'showcase-price-hint')"
            @focus="startEditing(field, $event)"
            @blur="editing = null"
            @input="type(field, $event)"
          />
        </span>
      </div>
    </div>
    <div v-if="ceiling !== null" class="price-filter__sliders" :class="{ 'price-filter__sliders--at-ceiling': rangeMinimum === ceiling }">
      <input
        id="showcase-price-min-slider"
        type="range"
        min="0"
        :max="ceiling"
        step="1"
        :value="rangeMinimum"
        :disabled="ceiling === 0"
        :aria-label="sliderLabels.precio_minimo"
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
        :aria-label="sliderLabels.precio_maximo"
        :aria-valuetext="formatColones(rangeMaximum)"
        @input="move('precio_maximo', $event)"
        @change="commit('precio_maximo', $event)"
      />
    </div>
    <div v-for="field in PRICE_FILTERS" :key="`error-${field}`" role="status"><FieldError :problem="problem" :field="field" /></div>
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

.price-filter__bound { display: grid; gap: .125rem; min-inline-size: 0; }
.price-filter__bound:last-child { justify-items: end; text-align: end; }
.price-filter__bound label { font-weight: 600; }

.price-filter__amount {
  display: inline-flex;
  align-items: center;
  gap: .125rem;
  max-inline-size: 100%;
  font-weight: 600;
}

.price-filter__amount input {
  inline-size: 8ch;
  min-inline-size: 0;
  min-block-size: var(--target-size);
  padding-inline: .25rem;
  border: 0;
  border-block-end: 1px dashed var(--color-text);
  background: transparent;
  color: inherit;
  font: inherit;
  font-variant-numeric: tabular-nums;
}

.price-filter__bound:last-child .price-filter__amount input { text-align: end; }
.price-filter__amount input:hover { border-block-end-style: solid; }
.price-filter__amount input[aria-invalid='true'] { border-block-end: 2px solid var(--color-error); }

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

<script setup lang="ts">
import { computed, inject, useTemplateRef } from 'vue'

import { fieldAttributes, focusFirstInvalidField, groupAttributes, type ApiProblem } from '@/api/problem'
import FieldError from '@/shared/FieldError.vue'
import FilterCombobox from './FilterCombobox.vue'
import { CLIMATES, MOMENTS, ORDER_LABELS, type FilterForm } from './filters'
import { tagLabel } from './labels'
import PriceRangeFilter from './PriceRangeFilter.vue'
import { STORE_FAMILIES } from './profile'

const props = defineProps<{
  form: FilterForm
  problem: ApiProblem | null
  notes: string[]
  occasions: string[]
  notesUnavailable: boolean
  occasionsUnavailable: boolean
  priceCeiling: number | null
}>()
const emit = defineEmits<{
  edit: [field: keyof FilterForm, value: string]
  choose: [field: keyof FilterForm, value: string]
  apply: []
  clear: []
}>()

const formElement = useTemplateRef<HTMLFormElement>('formElement')
const families = inject(STORE_FAMILIES)
const choiceGroups = computed(() => ([
  { name: 'familia', title: 'Familia olfativa', any: 'Todas', options: families?.value ?? [] },
  { name: 'momento', title: 'Momento del día', any: 'Cualquiera', options: MOMENTS },
  { name: 'clima', title: 'Clima', any: 'Cualquiera', options: CLIMATES },
  { name: 'con_decants', title: 'Decants', any: 'Todos los perfumes', options: ['1'] },
] as const).filter((group) => group.name !== 'familia' || group.options.length > 0 || props.form.familia !== ''))

function choiceOptions(group: (typeof choiceGroups.value)[number]): string[] {
  const current = props.form[group.name]
  return ['', ...new Set([...group.options, ...(current ? [current] : [])])]
}

function focusInvalid(problem: ApiProblem): void {
  if (formElement.value) focusFirstInvalidField(formElement.value, problem)
}

defineExpose({ focusInvalid })
</script>

<template>
  <form ref="formElement" class="showcase-filter" aria-labelledby="showcase-filter-title" novalidate @submit.prevent="emit('apply')">
    <div class="form-field">
      <label for="orden">Ordenar por</label>
      <select
        id="orden"
        name="orden"
        :value="form.orden"
        v-bind="fieldAttributes(problem, 'orden')"
        @change="emit('choose', 'orden', ($event.target as HTMLSelectElement).value)"
      >
        <option v-for="(label, value) in ORDER_LABELS" :key="value" :value="value">{{ label }}</option>
      </select>
      <div role="status"><FieldError :problem="problem" field="orden" /></div>
    </div>

    <div class="form-field">
      <label for="texto">Marca, nombre o nota</label>
      <p id="pista-texto" class="field-hint">Por ejemplo, Maison Noctis.</p>
      <input
        id="texto"
        name="texto"
        type="search"
        :value="form.texto"
        v-bind="fieldAttributes(problem, 'texto', 'pista-texto')"
        @input="emit('edit', 'texto', ($event.target as HTMLInputElement).value)"
      />
      <div role="status"><FieldError :problem="problem" field="texto" /></div>
    </div>

    <FilterCombobox
      name="nota"
      label="Nota"
      hint="Escribe una nota, por ejemplo, vainilla."
      :value="form.nota"
      :suggestions="notes"
      :unavailable="notesUnavailable"
      :problem="problem"
      @edit="emit('edit', 'nota', $event)"
      @choose="emit('choose', 'nota', $event)"
    />
    <FilterCombobox
      name="ocasion"
      label="Ocasión"
      hint="Escribe una ocasión, por ejemplo, boda."
      :value="form.ocasion"
      :suggestions="occasions"
      :unavailable="occasionsUnavailable"
      :problem="problem"
      @edit="emit('edit', 'ocasion', $event)"
      @choose="emit('choose', 'ocasion', $event)"
    />

    <PriceRangeFilter
      :minimum="form.precio_minimo"
      :maximum="form.precio_maximo"
      :ceiling="priceCeiling"
      :problem="problem"
      @edit="(field, value) => emit('edit', field, value)"
      @choose="(field, value) => emit('choose', field, value)"
    />

    <fieldset
      v-for="group in choiceGroups"
      :key="group.name"
      class="choice-group showcase-filter__group"
      v-bind="groupAttributes(problem, group.name)"
    >
      <legend>{{ group.title }}</legend>
      <div class="showcase-filter__choices">
        <label v-for="choice in choiceOptions(group)" :key="choice" class="showcase-filter__choice">
          <input
            type="radio"
            :name="group.name"
            :value="choice"
            :checked="form[group.name] === choice"
            @change="emit('choose', group.name, choice)"
          />
          <span>{{ !choice ? group.any : group.name === 'con_decants' ? 'Solo con decants' : tagLabel(choice) }}</span>
        </label>
      </div>
      <div role="status"><FieldError :problem="problem" :field="group.name" /></div>
    </fieldset>

    <button type="button" class="button--secondary" @click="emit('clear')">Limpiar</button>
  </form>
</template>

<style scoped>
.showcase-filter { display: grid; gap: 1rem; }
.showcase-filter__group { min-inline-size: 0; margin: 0; padding: 0; border: 0; }
.showcase-filter__group legend { margin-block-end: .5rem; }

.showcase-filter__choices {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 7.5rem), 1fr));
  gap: .5rem;
}

.showcase-filter__choice { position: relative; min-width: 0; }

.showcase-filter__choice input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  opacity: 0;
  cursor: pointer;
}

.showcase-filter__choice span {
  display: grid;
  place-items: center;
  min-height: var(--target-size);
  padding: .25rem .5rem;
  border: 1px solid var(--color-border);
  background: var(--color-surface);
  color: var(--color-text);
  text-align: center;
  overflow-wrap: anywhere;
}

.showcase-filter__choice input:checked + span {
  border-color: var(--color-accent);
  background: var(--color-accent);
  color: var(--color-on-accent);
  font-weight: 700;
}

.showcase-filter__choice input:focus-visible + span {
  outline: 3px solid var(--color-focus);
  outline-offset: 2px;
}
</style>

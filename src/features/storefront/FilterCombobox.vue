<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'

import { fieldAttributes, type ApiProblem } from '@/api/problem'
import FieldError from '@/shared/FieldError.vue'

const props = defineProps<{
  name: string
  label: string
  hint: string
  value: string
  suggestions: string[]
  unavailable: boolean
  problem: ApiProblem | null
}>()
const emit = defineEmits<{ edit: [value: string]; choose: [value: string] }>()

const open = ref(false)
const active = ref(-1)
const listId = computed(() => `${props.name}-suggestions`)

function searchable(text: string): string {
  return text.trim().normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es')
}

const matches = computed(() => {
  const search = searchable(props.value)
  const found = props.suggestions.filter((option) => searchable(option).includes(search))
  if (!search) return found
  // The options that start with the text go first ("Vainilla" before "Absoluto de vainilla"), each group still A-Z.
  const starts = found.filter((option) => searchable(option).startsWith(search))
  return [...starts, ...found.filter((option) => !searchable(option).startsWith(search))]
})
const expanded = computed(() => open.value && matches.value.length > 0)
const activeId = computed(() => expanded.value && matches.value[active.value] !== undefined
  ? `${listId.value}-${active.value}`
  : undefined)

function close(): void {
  open.value = false
  active.value = -1
}

function edit(event: Event): void {
  if ((event as InputEvent).isComposing) return
  open.value = true
  active.value = -1
  emit('edit', (event.target as HTMLInputElement).value)
}

function choose(option: string): void {
  close()
  emit('choose', option)
}

async function move(event: KeyboardEvent, direction: number): Promise<void> {
  const last = matches.value.length - 1
  if (last < 0) return
  event.preventDefault()
  open.value = true
  active.value = active.value < 0 ? (direction > 0 ? 0 : last) : Math.max(0, Math.min(last, active.value + direction))
  await nextTick()
  if (activeId.value) document.getElementById(activeId.value)?.scrollIntoView?.({ block: 'nearest' })
}

function onKeydown(event: KeyboardEvent): void {
  if (event.isComposing) return

  if (event.key === 'ArrowDown') void move(event, 1)
  if (event.key === 'ArrowUp') void move(event, -1)
  if (event.key === 'Escape' && expanded.value) {
    event.preventDefault()
    close()
  }
  const option = matches.value[active.value]
  if (event.key === 'Enter' && expanded.value && option !== undefined) {
    event.preventDefault()
    choose(option)
  }
}
</script>

<template>
  <div class="form-field filter-combobox">
    <label :id="`${name}-label`" :for="name">{{ label }}</label>
    <p :id="`pista-${name}`" class="field-hint">{{ hint }}</p>
    <input
      :id="name"
      :name="name"
      :value="value"
      role="combobox"
      autocomplete="off"
      aria-autocomplete="list"
      :aria-controls="listId"
      :aria-expanded="expanded"
      :aria-activedescendant="activeId"
      v-bind="fieldAttributes(problem, name, `pista-${name}`)"
      @input="edit"
      @compositionend="edit"
      @click="open = true"
      @blur="close"
      @keydown="onKeydown"
    />
    <ul v-show="expanded" :id="listId" class="filter-combobox__options" role="listbox" :aria-labelledby="`${name}-label`">
      <li
        v-for="(option, index) in matches"
        :id="`${listId}-${index}`"
        :key="option"
        role="option"
        :aria-selected="active === index"
        @mousedown.prevent
        @click="choose(option)"
      >{{ option.trim() }}</li>
    </ul>
    <p v-if="unavailable" class="field-hint" role="status">No se pudieron cargar las sugerencias. Puedes escribir tu búsqueda.</p>
    <div role="status"><FieldError :problem="problem" :field="name" /></div>
  </div>
</template>

<style scoped>
.filter-combobox { min-width: 0; }

.filter-combobox__options {
  max-block-size: 13rem;
  overflow: auto;
  margin: 0;
  padding: 0;
  border: 1px solid var(--color-border);
  background: var(--color-surface);
  list-style: none;
}

.filter-combobox__options li {
  display: flex;
  align-items: center;
  min-height: var(--target-size);
  padding: .375rem .75rem;
  color: var(--color-text);
  overflow-wrap: break-word;
  cursor: pointer;
}

.filter-combobox__options li:hover { background: var(--color-surface-alt); }

.filter-combobox__options li[aria-selected='true'] {
  outline: 2px solid var(--color-focus);
  outline-offset: -3px;
  background: var(--color-selected);
}
</style>

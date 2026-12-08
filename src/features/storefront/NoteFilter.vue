<script setup lang="ts">
import { computed, nextTick, onMounted, ref, shallowRef, useTemplateRef } from 'vue'

import { fieldAttributes, groupAttributes, type ApiProblem } from '@/api/problem'
import FieldError from '@/shared/FieldError.vue'
import { cachedNotes, loadNotes } from './publicStore'

const props = defineProps<{ slug: string; value: string; problem: ApiProblem | null }>()
const emit = defineEmits<{ choose: [value: string]; edit: [event: Event] }>()

const notes = shallowRef(cachedNotes(props.slug)?.data ?? null)
const failed = ref(false)
const expanded = ref(false)
const disclosure = useTemplateRef<HTMLButtonElement>('disclosure')
const textInput = useTemplateRef<HTMLInputElement>('textInput')
const allNotes = 'Todas las notas'

const groups = computed(() => {
  const choices = [...(notes.value ?? [])]
  if (props.value && !choices.includes(props.value)) choices.push(props.value)
  choices.sort((a, b) => a.localeCompare(b, 'es'))

  const byLetter = new Map<string, string[]>()
  for (const note of choices) {
    const initial = note.trimStart().normalize('NFD').replace(/\p{M}/gu, '')
    const letter = Array.from(initial)[0]?.toLocaleUpperCase('es') ?? '#'
    const group = byLetter.get(letter) ?? []
    group.push(note)
    byLetter.set(letter, group)
  }
  return Array.from(byLetter).sort(([a], [b]) => a.localeCompare(b, 'es'))
})

function noteLabel(note: string): string {
  const label = note.trimStart()
  const first = Array.from(label)[0] ?? ''
  return first.toLocaleUpperCase('es') + label.slice(first.length)
}

onMounted(async () => {
  if (notes.value !== null) return

  const outcome = await loadNotes(props.slug)
  if (outcome.data) {
    notes.value = outcome.data.data
    return
  }

  const restoreFocus = disclosure.value !== null && document.activeElement === disclosure.value
  failed.value = true
  if (restoreFocus) {
    await nextTick()
    textInput.value?.focus()
  }
})
</script>

<template>
  <div v-if="failed" class="form-field">
    <label for="nota">Nota</label>
    <p id="pista-nota" class="field-hint">Por ejemplo: vainilla.</p>
    <input
      id="nota"
      ref="textInput"
      name="nota"
      :value="value"
      v-bind="fieldAttributes(problem, 'nota', 'pista-nota')"
      @input="emit('edit', $event)"
    />
    <div role="status"><FieldError :problem="problem" field="nota" /></div>
  </div>

  <fieldset v-else class="choice-group note-filter" v-bind="groupAttributes(problem, 'nota', 'pista-nota')">
    <legend>Nota</legend>
    <p id="pista-nota" class="field-hint">Las notas de los perfumes de esta tienda, de la A a la Z.</p>
    <div class="note-filter__index">
      <button
        ref="disclosure"
        type="button"
        name="nota"
        class="button--secondary note-filter__disclosure"
        :aria-expanded="expanded"
        :aria-disabled="notes === null ? 'true' : undefined"
        aria-controls="note-filter-options"
        v-bind="fieldAttributes(problem, 'nota', 'pista-nota')"
        @click="notes !== null && (expanded = !expanded)"
      >
        <span class="note-filter__selection">{{ value ? noteLabel(value) : allNotes }}</span>
        <span v-if="notes" class="note-filter__count">{{ notes.length }} {{ notes.length === 1 ? 'nota' : 'notas' }}</span>
        <span class="note-filter__arrow" aria-hidden="true"></span>
      </button>

      <div v-show="expanded" id="note-filter-options" class="note-filter__options">
        <label class="note-filter__option note-filter__all">
          <input type="radio" name="nota" value="" :checked="!value" @change="emit('choose', '')" />
          <span>
            <span v-if="!value" aria-hidden="true">◆</span>
            {{ allNotes }}
          </span>
        </label>

        <ul class="catalog-list note-filter__groups">
          <li v-for="[letter, choices] in groups" :key="letter" class="note-filter__group">
            <span class="note-filter__letter" aria-hidden="true">{{ letter }}</span>
            <div class="note-filter__row">
              <label v-for="note in choices" :key="note" class="note-filter__option">
                <input type="radio" name="nota" :value="note" :checked="value === note" @change="emit('choose', note)" />
                <span>
                  <span v-if="value === note" aria-hidden="true">◆</span>
                  {{ noteLabel(note) }}
                </span>
              </label>
            </div>
          </li>
        </ul>
      </div>
    </div>
    <p v-if="notes === null" class="field-hint" role="status">Cargando notas…</p>
    <div role="status"><FieldError :problem="problem" field="nota" /></div>
  </fieldset>
</template>

<style scoped>
.note-filter {
  gap: .5rem;
  padding: 0;
  border: 0;
}

.note-filter legend { padding: 0; }

.note-filter__index { border: 1px solid var(--color-accent); }
.note-filter__index:has([aria-invalid='true']) { border-color: var(--color-error); }

button.note-filter__disclosure {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  justify-content: stretch;
  gap: .25rem .75rem;
  width: 100%;
  padding: .5rem .875rem;
  border: 0;
  letter-spacing: normal;
  text-align: start;
  text-transform: none;
}

.note-filter__selection {
  font: italic 400 1.25rem / 1.5 var(--font-display);
  overflow-wrap: anywhere;
}

.note-filter__count {
  color: var(--color-text-muted);
  font-size: .875rem;
  font-weight: 400;
}

.note-filter__arrow {
  grid-column: 3;
  width: .5em;
  height: .5em;
  border: solid currentColor;
  border-width: 0 2px 2px 0;
  transform: rotate(45deg);
}

[aria-expanded='true'] .note-filter__arrow { transform: rotate(225deg); }

.note-filter__options {
  padding: .5rem .875rem;
  border-block-start: 1px solid var(--color-divider);
}

.note-filter__groups { margin-block-start: .5rem; }

.note-filter__group {
  display: flex;
  align-items: flex-start;
  gap: .5rem;
  padding-block: .375rem;
  border-block-start: 1px solid var(--color-divider);
}

.note-filter__letter {
  flex: 0 0 1em;
  color: var(--color-gold);
  font: 400 1.75rem / 1.55 var(--font-display);
}

.note-filter__row {
  display: flex;
  flex-wrap: wrap;
  gap: .25rem;
  min-width: 0;
}

.note-filter__option {
  position: relative;
  display: inline-flex;
  max-width: 100%;
}

.note-filter__option input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
  cursor: pointer;
}

.note-filter__option > span {
  display: flex;
  align-items: center;
  gap: .375rem;
  min-width: var(--target-size);
  min-height: var(--target-size);
  padding: .25rem .625rem;
  border: 1px solid transparent;
  font-weight: 400;
  overflow-wrap: anywhere;
}

.note-filter__all > span { font: italic 400 1.125rem / 1.5 var(--font-display); }
.note-filter__option:hover > span { background: var(--color-surface-alt); }

.note-filter__option input:checked + span {
  border-color: var(--color-accent);
  color: var(--color-link);
  background: var(--color-selected);
}

.note-filter__option input:focus-visible + span {
  outline: 3px solid var(--color-focus);
  outline-offset: 2px;
}

@media (forced-colors: active) {
  .note-filter__option input:focus-visible + span { outline-color: Highlight; }
}
</style>

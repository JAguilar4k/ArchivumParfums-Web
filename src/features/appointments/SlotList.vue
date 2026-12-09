<script setup lang="ts">
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue'

import { fieldAttributes, groupAttributes, type ApiProblem } from '@/api/problem'
import FieldError from '@/shared/FieldError.vue'
import { peopleOf, type Slot } from './appointment'
import { formatCalendarDay, formatHour, formatHours } from './time'

/**
 * The free slots of one day (#129), with who can attend each slot. The value is the start
 * of the slot as the API wrote it, so it goes back to the API unchanged. Its messages are those of `inicia_en`.
 * `withPeople` leaves out who attends when the person is already chosen, as in a new time for an appointment.
 */
const props = withDefaults(defineProps<{
  slots: Slot[]
  day: string
  problem: ApiProblem | null
  withPeople?: boolean
  agenda?: boolean
  chosenPerson?: string
}>(), {
  withPeople: true,
  agenda: false,
  chosenPerson: '',
})
const start = defineModel<string | null>('start', { required: true })
const editing = ref(false)
const selected = computed(() => props.slots.find((slot) => slot.inicia_en === start.value))
const expanded = computed(() => !selected.value || editing.value)
const panelId = useId()
const selectionId = useId()
const panel = useTemplateRef<HTMLFieldSetElement>('panel')
const changeButton = useTemplateRef<HTMLButtonElement>('changeButton')

watch(() => props.problem?.fieldErrors.inicia_en, (messages) => {
  if (messages?.length) editing.value = true
})

async function open(): Promise<void> {
  editing.value = true
  await nextTick()
  const current = panel.value?.querySelector<HTMLButtonElement>('[aria-current="true"]')
  const first = panel.value?.querySelector<HTMLButtonElement>('button[name="inicia_en"]')
  const target = current ?? first
  target?.focus()
}

async function choose(slot: Slot): Promise<void> {
  start.value = slot.inicia_en
  editing.value = false
  await nextTick()
  changeButton.value?.focus()
}

defineExpose({ open })

const rows = computed(() => {
  if (!props.agenda) return props.slots.map((slot) => ({ slot, gapStart: '' }))

  let freeUntil = ''
  const ordered = [...props.slots].sort((first, second) => Date.parse(first.inicia_en) - Date.parse(second.inicia_en))
  return ordered.map((slot) => {
    // Overlapping start times can be offered. Only show a gap after the last covered instant.
    const gapStart = Date.parse(freeUntil) < Date.parse(slot.inicia_en) ? freeUntil : ''
    if (!freeUntil || Date.parse(slot.termina_en) > Date.parse(freeUntil)) freeUntil = slot.termina_en
    return { slot, gapStart }
  })
})
</script>

<template>
  <div v-if="selected" class="slot-list__selection">
    <p :id="selectionId">
      <strong>Franja elegida</strong>
      {{ formatHours(selected.inicia_en, selected.termina_en, agenda) }}
    </p>
    <button
      ref="changeButton"
      type="button"
      class="button--secondary"
      :aria-expanded="expanded"
      :aria-controls="panelId"
      :aria-describedby="selectionId"
      @click="open"
    >Cambiar</button>
  </div>
  <fieldset
    v-show="expanded"
    :id="panelId"
    ref="panel"
    class="choice-group slot-list"
    :class="{ 'slot-list--agenda': agenda }"
    v-bind="groupAttributes(problem, 'inicia_en')"
  >
    <legend :class="{ 'visually-hidden': agenda }">Hora de la cita, el {{ formatCalendarDay(day) }}</legend>
    <div v-if="expanded" class="choice-group__options">
      <template v-for="{ slot, gapStart } in rows" :key="slot.inicia_en">
        <div v-if="gapStart" class="slot-list__row">
          <time :datetime="gapStart" aria-hidden="true">{{ formatHour(gapStart, true) }}</time>
          <p class="slot-list__gap">Sin horas libres de {{ formatHours(gapStart, slot.inicia_en, true) }}</p>
        </div>
        <div :class="{ 'slot-list__row': agenda }">
          <time v-if="agenda" :datetime="slot.inicia_en" aria-hidden="true">{{ formatHour(slot.inicia_en, true) }}</time>
          <button
            type="button"
            class="button--secondary slot-list__option"
            name="inicia_en"
            :value="slot.inicia_en"
            :aria-current="start === slot.inicia_en || undefined"
            v-bind="fieldAttributes(problem, 'inicia_en')"
            @click="choose(slot)"
          >
            <span v-if="agenda" class="choice__text">
              <template v-if="start === slot.inicia_en">
                <span>Tu cita · {{ formatHours(slot.inicia_en, slot.termina_en, true) }}</span>
                <span v-if="chosenPerson">{{ chosenPerson }}</span>
              </template>
              <template v-else>
                <span>Libre</span>
                <span>{{ formatHours(slot.inicia_en, slot.termina_en, true) }}</span>
              </template>
            </span>
            <span v-else class="choice__text">
              {{ formatHours(slot.inicia_en, slot.termina_en) }}
              <span v-if="withPeople && peopleOf(slot)" class="choice__detail">Te atiende {{ peopleOf(slot) }}</span>
            </span>
          </button>
        </div>
      </template>
    </div>
    <FieldError :problem="problem" field="inicia_en" />
  </fieldset>
</template>

<style scoped>
.slot-list__selection {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.slot-list__selection strong {
  display: block;
}

.slot-list--agenda {
  max-width: none;
  padding: 0;
  border: 0;
}

.slot-list__row {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: 0.75rem;
  border-block-start: 1px solid var(--color-divider);
  padding-block: 0.375rem;
}

.slot-list__row time {
  padding-block-start: 0.375rem;
  color: var(--color-text-muted);
  font-variant-numeric: tabular-nums;
}

.slot-list__option {
  width: 100%;
  justify-content: flex-start;
  min-width: 0;
  letter-spacing: normal;
  text-transform: none;
  text-align: start;
  overflow-wrap: break-word;
}

.slot-list__row .slot-list__option,
.slot-list__gap {
  display: flex;
  align-items: center;
  min-height: var(--target-size);
  width: 100%;
  padding: 0.5rem 0.75rem;
}

.slot-list__row .slot-list__option .choice__text {
  flex-flow: row wrap;
  justify-content: space-between;
  gap: 0.25rem 0.75rem;
  width: 100%;
}

.slot-list__row .slot-list__option {
  border-style: dashed;
}

.slot-list__option[aria-current='true'] {
  background: var(--color-accent);
  border: 1px solid var(--color-accent);
  color: var(--color-on-accent);
  font-weight: 700;
}

.slot-list__gap {
  margin: 0;
  border: 1px solid var(--color-divider);
  color: var(--color-text-muted);
  background: repeating-linear-gradient(
    135deg, var(--color-surface), var(--color-surface) 0.5rem,
    var(--color-surface-alt) 0.5rem, var(--color-surface-alt) 1rem
  );
}
</style>

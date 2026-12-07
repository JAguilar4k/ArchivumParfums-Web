<script setup lang="ts">
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue'

import { fieldAttributes, type ApiProblem } from '@/api/problem'
import { calendarDate, dayClock, formatCalendarDay, shiftCalendarDay } from './time'

const props = defineProps<{ selected: string; today: string; problem?: ApiProblem | null }>()
const emit = defineEmits<{ select: [day: string] }>()

const headingId = useId()
const grid = useTemplateRef<HTMLTableElement>('grid')
const focusedDay = ref(props.selected >= props.today ? props.selected : props.today)
const month = computed(() => focusedDay.value.slice(0, 7))
const previousDisabled = computed(() => month.value <= props.today.slice(0, 7))
const monthFormat = new Intl.DateTimeFormat('es-CR', { month: 'long', timeZone: 'UTC' })
const monthTitle = computed(() => {
  const name = monthFormat.format(dayClock(month.value + '-01')!)
  return name.charAt(0).toUpperCase() + name.slice(1) + ' ' + month.value.slice(0, 4)
})
const weekdays = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']

const weeks = computed(() => {
  const first = dayClock(month.value + '-01')!
  const blanks = (first.getUTCDay() + 6) % 7
  first.setUTCMonth(first.getUTCMonth() + 1, 0)
  const days = first.getUTCDate()

  return Array.from({ length: Math.ceil((blanks + days) / 7) }, (_, week) =>
    weekdays.map((_, column) => {
      const day = week * 7 + column - blanks + 1
      return day < 1 || day > days ? '' : month.value + '-' + String(day).padStart(2, '0')
    }),
  )
})

watch([() => props.selected, () => props.today], ([selected, today]) => {
  focusedDay.value = selected >= today ? selected : today
})

function dayInAnotherMonth(day: string, offset: number): string {
  const clock = dayClock(day)!
  const number = clock.getUTCDate()
  clock.setUTCMonth(clock.getUTCMonth() + offset + 1, 0)
  if (clock.getUTCFullYear() > 9999) return day

  clock.setUTCDate(Math.min(number, clock.getUTCDate()))
  return calendarDate(clock)
}

function changeMonth(offset: number): void {
  if (offset < 0 && previousDisabled.value) return

  const target = dayInAnotherMonth(focusedDay.value, offset)
  focusedDay.value = target >= props.today ? target : props.today
}

async function moveFocus(event: KeyboardEvent, day: string): Promise<void> {
  const column = (dayClock(day)!.getUTCDay() + 6) % 7
  let target: string

  switch (event.key) {
    case 'ArrowLeft': target = shiftCalendarDay(day, -1); break
    case 'ArrowRight': target = shiftCalendarDay(day, 1); break
    case 'ArrowUp': target = shiftCalendarDay(day, -7); break
    case 'ArrowDown': target = shiftCalendarDay(day, 7); break
    case 'Home': target = shiftCalendarDay(day, -column); break
    case 'End': target = shiftCalendarDay(day, 6 - column); break
    case 'PageUp': target = dayInAnotherMonth(day, event.shiftKey ? -12 : -1); break
    case 'PageDown': target = dayInAnotherMonth(day, event.shiftKey ? 12 : 1); break
    default: return
  }

  event.preventDefault()
  focusedDay.value = target >= props.today ? target : props.today
  await nextTick()
  grid.value?.querySelector<HTMLButtonElement>('button[tabindex="0"]')?.focus()
}
</script>

<template>
  <section class="month-calendar" :aria-labelledby="headingId">
    <div class="month-calendar__header">
      <h2 :id="headingId" aria-live="polite">{{ monthTitle }}</h2>
      <div class="month-calendar__navigation">
        <button
          type="button"
          class="icon-button"
          aria-label="Mes anterior"
          :aria-disabled="previousDisabled || undefined"
          @click="changeMonth(-1)"
        ><span aria-hidden="true">‹</span></button>
        <button type="button" class="icon-button" aria-label="Mes siguiente" @click="changeMonth(1)">
          <span aria-hidden="true">›</span>
        </button>
      </div>
    </div>
    <table ref="grid" role="grid" :aria-labelledby="headingId">
      <thead>
        <tr>
          <th v-for="weekday in weekdays" :key="weekday" scope="col" :abbr="weekday">
            {{ weekday.charAt(0).toUpperCase() }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(week, row) in weeks" :key="row">
          <td v-for="(day, column) in week" :key="column">
            <button
              v-if="day"
              type="button"
              class="icon-button month-calendar__day"
              :name="day === selected ? 'fecha' : undefined"
              :value="day"
              :aria-label="formatCalendarDay(day).replace(',', '')"
              :aria-pressed="day === selected"
              :aria-current="day === today ? 'date' : undefined"
              v-bind="day === selected ? fieldAttributes(problem ?? null, 'fecha') : {}"
              :tabindex="day === focusedDay ? 0 : -1"
              :disabled="day < today"
              @focus="focusedDay = day"
              @keydown="moveFocus($event, day)"
              @click="emit('select', day)"
            >{{ Number(day.slice(-2)) }}</button>
          </td>
        </tr>
      </tbody>
    </table>
  </section>
</template>

<style scoped>
.month-calendar {
  background: var(--color-surface);
  box-shadow: inset 0 0 0 1px var(--color-divider);
  padding-block: 0.5rem;
  margin-inline: min(0px, calc((100% - 308px) / 2));
}

.month-calendar__header,
.month-calendar__navigation {
  display: flex;
  align-items: center;
}

.month-calendar__header {
  justify-content: space-between;
  padding-inline: 0.5rem;
}

.month-calendar h2 {
  margin: 0;
  font-size: 1.25rem;
}

.month-calendar__navigation button {
  font-size: 1.5rem;
}

.month-calendar table {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
  text-align: center;
}

.month-calendar th {
  color: var(--color-text-muted);
  padding-block: 0.375rem;
}

.month-calendar td {
  padding: 0;
}

.month-calendar__day {
  width: 100%;
  min-width: 44px;
  height: auto;
  min-height: var(--target-size);
  font-weight: 500;
}

.month-calendar__day:hover:not(:disabled, [aria-pressed='true']) {
  background: var(--color-surface-alt);
  color: var(--color-text);
}

.month-calendar__day[aria-current='date'] {
  border: 2px solid var(--color-accent);
}

.month-calendar__day[aria-pressed='true'] {
  background: var(--color-accent);
  color: var(--color-on-accent);
  font-weight: 700;
}

.month-calendar__day:focus-visible {
  outline-offset: -4px;
  position: relative;
}

.month-calendar__day[aria-pressed='true']:focus-visible {
  outline-color: var(--color-on-accent);
}

.month-calendar__day:disabled,
.month-calendar button[aria-disabled='true'] {
  color: var(--color-text-muted);
  cursor: default;
}

.month-calendar__day:disabled {
  text-decoration: line-through;
}

@media (forced-colors: active) {
  .month-calendar__day[aria-pressed='true'] {
    forced-color-adjust: none;
    background: Highlight;
    color: HighlightText;
  }

  .month-calendar__day[aria-pressed='true']:focus-visible {
    outline-color: HighlightText;
  }
}
</style>

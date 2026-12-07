<script setup lang="ts">
import { computed, nextTick, ref, useId, useTemplateRef } from 'vue'

import { fieldAttributes, focusFirstInvalidField, type ApiOutcome, type ApiProblem } from '@/api/problem'
import ErrorState from '@/shared/ErrorState.vue'
import FieldError from '@/shared/FieldError.vue'
import LoadingState from '@/shared/LoadingState.vue'
import ProblemNotice from '@/shared/ProblemNotice.vue'
import type { Range } from './hours'

type Hours = { data: { tramos: { dia_semana: string | number; inicio: string; fin: string }[] } }

/**
 * An editor of the hours of a week by ranges (#55, #56): each day from Monday (1) to Sunday (7) with none, one or
 * several ranges of time. Saving replaces the whole week with `PUT`; a 422, such as two ranges that overlap, marks the
 * range with the message of the API and takes the focus to it. The same editor serves the store and each person.
 */
const props = defineProps<{
  title: string
  intro: string
  load: () => Promise<ApiOutcome<Hours>>
  save: (tramos: Range[]) => Promise<ApiOutcome<Hours>>
}>()

const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']

const id = useId()
const form = useTemplateRef<HTMLFormElement>('form')
const loading = ref(true)
const loadProblem = ref<ApiProblem | null>(null)
const problem = ref<ApiProblem | null>(null)
const sending = ref(false)
const notice = ref('')
const week = ref<{ inicio: string; fin: string }[][]>(DAYS.map(() => []))

function fill(result: Hours): void {
  week.value = DAYS.map((_, index) =>
    result.data.tramos
      .filter((range) => Number(range.dia_semana) === index + 1)
      .map((range) => ({ inicio: range.inicio.slice(0, 5), fin: range.fin.slice(0, 5) })),
  )
}

async function reload(): Promise<void> {
  loading.value = true
  loadProblem.value = null
  const outcome = await props.load()
  loading.value = false

  if (outcome.problem) {
    loadProblem.value = outcome.problem
    return
  }

  fill(outcome.data)
}

void reload()

/** The place of a range in the list that is sent, which the 422 of the API names: `tramos.3.inicio`. */
function indexOf(day: number, position: number): number {
  return week.value.slice(0, day).reduce((sum, ranges) => sum + ranges.length, 0) + position
}

const flat = computed<Range[]>(() =>
  week.value.flatMap((ranges, day) => ranges.map((range) => ({ dia_semana: day + 1, inicio: range.inicio, fin: range.fin }))),
)

async function add(day: number): Promise<void> {
  const ranges = week.value[day]!
  const last = ranges[ranges.length - 1]
  ranges.push(last ? { inicio: last.fin, fin: last.fin } : { inicio: '10:00', fin: '18:00' })
  problem.value = null
  await nextTick()
  document.getElementById(`${id}-${day}-${ranges.length - 1}-inicio`)?.focus()
}

async function remove(day: number, position: number): Promise<void> {
  week.value[day]!.splice(position, 1)
  problem.value = null
  notice.value = `Se quitó un tramo del ${DAYS[day]!.toLowerCase()}. Guarda para aplicar el cambio.`
  await nextTick()
  document.getElementById(`${id}-dia-${day}`)?.focus()
}

async function submit(): Promise<void> {
  if (sending.value) return

  sending.value = true
  problem.value = null
  notice.value = ''
  const outcome = await props.save(flat.value)
  sending.value = false

  if (outcome.problem) {
    problem.value = outcome.problem
    await nextTick()

    if (form.value) focusFirstInvalidField(form.value, outcome.problem)

    return
  }

  fill(outcome.data)
  notice.value = 'Se guardó el horario.'
}
</script>

<template>
  <section class="panel-section" :aria-labelledby="`${id}-titulo`">
    <h2 :id="`${id}-titulo`">{{ title }}</h2>
    <p class="panel-section__intro">{{ intro }}</p>
    <LoadingState v-if="loading" message="Cargando el horario…" />
    <ErrorState v-else-if="loadProblem" :problem="loadProblem" @retry="reload" />
    <form v-else ref="form" class="panel-box" :aria-labelledby="`${id}-titulo`" novalidate @submit.prevent="submit">
      <p class="results-summary status-message" role="status">{{ notice }}</p>
      <ProblemNotice v-if="problem && Object.keys(problem.fieldErrors).length === 0" :problem="problem" />
      <ul class="panel-week">
        <li v-for="(ranges, day) in week" :key="day">
          <h3 :id="`${id}-dia-${day}`" tabindex="-1">{{ DAYS[day] }}</h3>
          <p v-if="ranges.length === 0" class="panel-week__closed">Cerrado</p>
          <div
            v-for="(range, position) in ranges"
            :key="position"
            class="panel-week__range"
            role="group"
            :aria-label="`${DAYS[day]}, tramo ${position + 1}`"
          >
            <div class="form-field">
              <label :for="`${id}-${day}-${position}-inicio`">Desde</label>
              <input
                :id="`${id}-${day}-${position}-inicio`"
                v-model="range.inicio"
                type="time"
                step="900"
                required
                :name="`tramos.${indexOf(day, position)}.inicio`"
                v-bind="fieldAttributes(problem, `tramos.${indexOf(day, position)}.inicio`)"
              />
            </div>
            <div class="form-field">
              <label :for="`${id}-${day}-${position}-fin`">Hasta</label>
              <input
                :id="`${id}-${day}-${position}-fin`"
                v-model="range.fin"
                type="time"
                step="900"
                required
                :name="`tramos.${indexOf(day, position)}.fin`"
                v-bind="fieldAttributes(problem, `tramos.${indexOf(day, position)}.fin`)"
              />
            </div>
            <button type="button" class="button--secondary" @click="remove(day, position)">
              Quitar<span class="visually-hidden"> el tramo {{ position + 1 }} del {{ DAYS[day]!.toLowerCase() }}</span>
            </button>
            <div class="panel-week__error">
              <FieldError :problem="problem" :field="`tramos.${indexOf(day, position)}.inicio`" />
              <FieldError :problem="problem" :field="`tramos.${indexOf(day, position)}.fin`" />
            </div>
          </div>
          <button type="button" class="button--secondary panel-week__add" @click="add(day)">
            Agregar un tramo<span class="visually-hidden"> al {{ DAYS[day]!.toLowerCase() }}</span>
          </button>
        </li>
      </ul>
      <div class="form-actions panel-form-footer">
        <button type="submit" :aria-disabled="sending ? 'true' : undefined">{{ sending ? 'Guardando…' : 'Guardar el horario' }}</button>
      </div>
    </form>
  </section>
</template>

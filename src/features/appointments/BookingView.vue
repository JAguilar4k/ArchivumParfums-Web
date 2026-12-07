<script setup lang="ts">
import { computed, inject, nextTick, onMounted, reactive, ref, useTemplateRef, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'

import { api } from '@/api/client'
import { callApi, fieldAttributes, focusFirstInvalidField, groupAttributes, type ApiProblem } from '@/api/problem'
import { useSessionStore } from '@/features/session/store'
import { STORE_PROFILE } from '@/features/storefront/profile'
import { cachedServices, loadPerfume, loadServices } from '@/features/storefront/publicStore'
import JoinWaitlist from '@/features/waitlist/JoinWaitlist.vue'
import EmptyState from '@/shared/EmptyState.vue'
import ErrorState from '@/shared/ErrorState.vue'
import FieldError from '@/shared/FieldError.vue'
import LoadingState from '@/shared/LoadingState.vue'
import ProblemNotice from '@/shared/ProblemNotice.vue'
import { formatColones } from '@/shared/money'
import { useApiData } from '@/shared/useApiData'
import { namedItems, type Named, type Service } from './appointment'
import MonthCalendar from './MonthCalendar.vue'
import { leaveNotice } from './notice'
import PerfumePicker from './PerfumePicker.vue'
import SlotList from './SlotList.vue'
import { dayClock, formatCalendarDay, formatHours, shiftCalendarDay, todayIn } from './time'
import { useSlots } from './useSlots'

/**
 * "Reservar una cita de prueba" (#129). The customer chooses the service (`GET /tiendas/{tienda}/servicios`), the day,
 * one of the free slots that the API gives for it (`GET /tiendas/{tienda}/disponibilidad`), the person if more than
 * one can attend, and the perfumes to try, and books with `POST /tiendas/{tienda}/citas`. The browser never works out
 * the availability: a 409 says that the slot was taken, asks again for the slots of the same day and keeps the rest of
 * the choice. A visitor signs in first and comes back with the same choice, which travels in the address.
 */
const route = useRoute()
const router = useRouter()
const session = useSessionStore()
const profile = inject(STORE_PROFILE, null)

const tienda = computed(() => String(route.params.tienda))
const services = useApiData(
  () => loadServices(tienda.value),
  (result) => result.data.length === 0,
  { cached: () => cachedServices(tienda.value) },
)
const serviceList = computed<Service[]>(() => services.data.value?.data ?? [])

const today = computed(() => todayIn(profile?.value?.zona_horaria))
const form = reactive({ servicio: '', fecha: today.value, inicio: null as string | null, persona: '' })
const perfumes = ref<Named[]>([])
const slots = useSlots()
const problem = ref<ApiProblem | null>(null)
const sending = ref(false)
const formElement = useTemplateRef<HTMLFormElement>('formElement')
const dayHeading = useTemplateRef<HTMLElement>('dayHeading')
let dayChoice = 0

const service = computed(() => serviceList.value.find((item) => item.id === form.servicio) ?? null)
const chosenSlot = computed(() => slots.slots.value.find((slot) => slot.inicia_en === form.inicio) ?? null)
const people = computed(() => (chosenSlot.value ? namedItems(chosenSlot.value.personas) : []))
const chosenPerson = computed(() =>
  people.value.find((person) => person.id === form.persona)?.nombre
  ?? (people.value.length === 1 ? people.value[0]?.nombre : 'Cualquier persona'),
)
const isCustomer = computed(() => session.role === 'cliente')

/** The choice in the address, so that the sign-in returns to it. */
const choicePath = computed(
  () =>
    router.resolve({
      name: 'book-appointment',
      params: { tienda: tienda.value },
      query: {
        ...(form.servicio ? { servicio: form.servicio } : {}),
        ...(form.fecha ? { fecha: form.fecha } : {}),
        ...(form.inicio ? { inicio: form.inicio } : {}),
        ...(form.persona ? { persona: form.persona } : {}),
        ...(perfumes.value.length > 0 ? { perfumes: perfumes.value.map((perfume) => perfume.id).join(',') } : {}),
      },
    }).fullPath,
)

function describe(item: Service): string {
  const price = item.precio === 0 ? 'sin costo' : formatColones(item.precio)

  return `${item.nombre}: ${item.duracion_minutos} minutos, ${price}`
}

/** A problem of the form found before asking the API, shown and announced like a 422. */
function localProblem(fieldErrors: Record<string, string[]>): ApiProblem {
  return {
    kind: 'validation',
    status: null,
    type: null,
    message: 'Revisa los datos marcados.',
    fieldErrors,
    requestId: null,
    retryAfterSeconds: null,
  }
}

async function showProblem(found: ApiProblem): Promise<void> {
  problem.value = found
  await nextTick()

  if (formElement.value && !focusFirstInvalidField(formElement.value, found) && found.fieldErrors.fecha) {
    dayHeading.value?.focus()
  }
}

async function showSlots(): Promise<void> {
  if (!form.servicio) {
    await showProblem(localProblem({ servicio_id: ['Elige un servicio.'] }))
    return
  }

  problem.value = null
  await slots.load({ tienda: tienda.value, servicio: form.servicio, fecha: form.fecha })
}

function selectDay(day: string): void {
  if (day < today.value) return
  if (day === form.fecha && form.servicio && (slots.loading.value || slots.day.value === day)) return

  form.fecha = day
  void showSlots()
}

async function book(): Promise<void> {
  if (sending.value) {
    return
  }

  if (!form.servicio || !form.inicio) {
    const errors: Record<string, string[]> = {}

    if (!form.servicio) {
      errors.servicio_id = ['Elige un servicio.']
    }

    if (!form.inicio && slots.slots.value.length > 0) {
      errors.inicia_en = ['Elige una hora de la lista.']
    } else if (form.servicio && !form.inicio) {
      errors.fecha = ['Elige un día con horas libres para escoger la hora.']
    }

    await showProblem(localProblem(errors))

    return
  }

  // The recommender can bring more perfumes than the service lets try (Backend #122).
  const max = service.value?.maximo_perfumes ?? 0

  if (max > 0 && perfumes.value.length > max) {
    const allowed = max === 1 ? 'un perfume' : `${max} perfumes`
    await showProblem(localProblem({ perfumes: [`Este servicio permite probar hasta ${allowed}. Quita los que no quieras probar.`] }))

    return
  }

  sending.value = true
  problem.value = null
  const submittedDay = dayChoice

  const outcome = await callApi(() =>
    api.POST('/tiendas/{tienda}/citas', {
      params: { path: { tienda: tienda.value } },
      body: {
        servicio_id: form.servicio,
        inicia_en: form.inicio ?? '',
        persona_id: form.persona || null,
        // A service without perfumes does not show the list, so it sends none.
        perfumes: max > 0 ? perfumes.value.map((perfume) => perfume.id) : [],
      },
    }),
  )

  sending.value = false

  if (outcome.problem) {
    if (outcome.problem.kind === 'conflict') {
      if (submittedDay === dayChoice) {
        await slotTaken(outcome.problem, submittedDay)
      } else {
        problem.value = outcome.problem
      }
    } else if (outcome.problem.kind === 'validation') {
      await showProblem(perfumeMessages(outcome.problem))
    } else {
      problem.value = outcome.problem
    }

    return
  }

  leaveNotice(outcome.data.data.id, 'Se reservó tu cita de prueba.')
  await router.push({ name: 'appointment', params: { cita: outcome.data.data.id } })
}

/** The API marks each perfume that cannot be tried as `perfumes.N`: the list shows them together, with their names. */
function perfumeMessages(found: ApiProblem): ApiProblem {
  const messages = [...(found.fieldErrors.perfumes ?? [])]

  perfumes.value.forEach((perfume, index) => {
    for (const message of found.fieldErrors[`perfumes.${index}`] ?? []) {
      messages.push(`${perfume.nombre}: ${message}`)
    }
  })

  return messages.length > 0 ? { ...found, fieldErrors: { ...found.fieldErrors, perfumes: messages } } : found
}

/**
 * Someone else took the slot first (R14): the message of the API stays, the slots of the same day load again and the
 * focus goes to the first of them, or to the day when none is left. The service, the day and the perfumes stay.
 */
async function slotTaken(found: ApiProblem, submittedDay: number): Promise<void> {
  form.inicio = null
  slots.clear()
  problem.value = found
  await slots.load({ tienda: tienda.value, servicio: form.servicio, fecha: form.fecha })
  await nextTick()
  if (submittedDay !== dayChoice) return

  const firstSlot = formElement.value?.querySelector<HTMLInputElement>('input[name="inicia_en"]')
  const selectedDay = formElement.value?.querySelector<HTMLButtonElement>('button[name="fecha"]')
  const target = firstSlot ?? selectedDay ?? dayHeading.value
  target?.focus()
}

/** The perfumes of the address, with the names that the showcase gives; one that is gone is left out. */
async function perfumesOf(ids: string[]): Promise<Named[]> {
  const found = await Promise.all(
    ids.map(async (id) => {
      const outcome = await loadPerfume(tienda.value, id)

      return outcome.data ? { id, nombre: outcome.data.data.nombre } : null
    }),
  )

  return found.filter((perfume): perfume is Named => perfume !== null)
}

/** Takes up the choice that the address brings back from the sign-in, or from the page of a perfume. */
async function restoreChoice(): Promise<void> {
  const query = route.query
  const text = (value: unknown): string => (typeof value === 'string' ? value : '')
  const asked = text(query.servicio)
  const onlyService = serviceList.value.length === 1 ? serviceList.value[0]?.id : undefined

  form.servicio = serviceList.value.some((item) => item.id === asked) ? asked : (onlyService ?? '')
  const requestedDay = text(query.fecha)
  form.fecha = requestedDay >= today.value && dayClock(requestedDay) ? requestedDay : today.value

  const ids = text(query.perfumes).split(',').filter(Boolean).slice(0, 20)
  const previousPerfumes = perfumes.value
  const restoredPerfumes = perfumesOf(ids).then((found) => {
    if (perfumes.value === previousPerfumes) perfumes.value = found
  })

  if (form.servicio) {
    const restoringDay = dayChoice
    await showSlots()

    const start = text(query.inicio)
    if (restoringDay === dayChoice && !form.inicio && slots.slots.value.some((slot) => slot.inicia_en === start)) {
      form.inicio = start
      form.persona = people.value.some((person) => person.id === text(query.persona)) ? text(query.persona) : ''
    }
  }

  await restoredPerfumes
}

// Another service or another day makes the slots of the list useless: they belong to the previous choice.
watch(
  [() => form.servicio, () => form.fecha],
  () => {
    dayChoice++
    slots.clear()
    form.inicio = null
  },
  { flush: 'sync' },
)
// A person who cannot attend the chosen slot stops being the choice. While no slot is chosen, as after a 409, the
// person stays, and it comes back with the next slot that the person attends.
watch(people, (current) => {
  if (form.persona && chosenSlot.value && !current.some((person) => person.id === form.persona)) {
    form.persona = ''
  }
})

async function loadServicesAndChoice(): Promise<void> {
  await services.reload()

  if (services.data.value) {
    await restoreChoice()
  }
}

onMounted(loadServicesAndChoice)
</script>

<template>
  <div class="page booking">
    <h1>Reservar una cita de prueba</h1>
    <div class="prose">
      <p>
        Elige el día en el calendario, toca una hora libre y completa tu cita. Puedes leer antes
        <RouterLink to="/ayuda#ayuda-citas">cómo funcionan las citas de prueba</RouterLink>.
      </p>
    </div>

    <LoadingState v-if="services.loading.value" message="Cargando los servicios…" />
    <ErrorState v-else-if="services.problem.value" :problem="services.problem.value" @retry="loadServicesAndChoice" />
    <EmptyState v-else-if="services.empty.value" message="Esta tienda todavía no ofrece citas de prueba.">
      <RouterLink :to="{ name: 'storefront', params: { tienda } }" class="action-link">Ver la vitrina</RouterLink>
    </EmptyState>
    <form v-else-if="services.data.value" ref="formElement" class="form booking__form" novalidate @submit.prevent="book">
      <fieldset v-if="serviceList.length > 1" class="choice-group" v-bind="groupAttributes(problem, 'servicio_id')">
        <legend>Servicio</legend>
        <div class="choice-group__options">
          <label v-for="item in serviceList" :key="item.id" class="choice">
            <input v-model="form.servicio" type="radio" name="servicio_id" :value="item.id" @change="showSlots" />
            <span class="choice__text">
              {{ describe(item) }}
              <span class="choice__detail">Hasta {{ item.maximo_perfumes }} perfumes</span>
            </span>
          </label>
        </div>
        <FieldError :problem="problem" field="servicio_id" />
      </fieldset>
      <p v-else-if="service" class="booking__service">Servicio: {{ describe(service) }}.</p>

      <div class="booking__agenda">
        <div class="booking__calendar">
          <MonthCalendar :selected="form.fecha" :today="today" :problem="problem" @select="selectDay" />

          <fieldset
            v-if="people.length > 1"
            class="choice-group"
            v-bind="groupAttributes(problem, 'persona_id', 'pista-persona')"
          >
            <legend>Con quién</legend>
            <p id="pista-persona" class="field-hint">Si no eliges, te atiende quien tenga menos citas ese día.</p>
            <div class="choice-group__options">
              <label class="choice">
                <input
                  v-model="form.persona"
                  type="radio"
                  name="persona_id"
                  value=""
                  v-bind="fieldAttributes(problem, 'persona_id', 'pista-persona')"
                />
                <span>Cualquier persona</span>
              </label>
              <label v-for="person in people" :key="person.id" class="choice">
                <input
                  v-model="form.persona"
                  type="radio"
                  name="persona_id"
                  :value="person.id"
                  v-bind="fieldAttributes(problem, 'persona_id', 'pista-persona')"
                />
                <span>{{ person.nombre }}</span>
              </label>
            </div>
            <FieldError :problem="problem" field="persona_id" />
          </fieldset>
          <FieldError v-else :problem="problem" field="persona_id" />
        </div>

        <section class="booking__day" aria-labelledby="booking-day">
          <div class="booking__day-header">
            <button
              type="button"
              class="icon-button"
              aria-label="Día anterior"
              :aria-disabled="form.fecha <= today || undefined"
              @click="selectDay(shiftCalendarDay(form.fecha, -1))"
            ><span aria-hidden="true">‹</span></button>
            <h2 id="booking-day" ref="dayHeading" tabindex="-1" v-bind="groupAttributes(problem, 'fecha')">
              {{ formatCalendarDay(form.fecha) }}
            </h2>
            <button
              type="button"
              class="icon-button"
              aria-label="Día siguiente"
              @click="selectDay(shiftCalendarDay(form.fecha, 1))"
            ><span aria-hidden="true">›</span></button>
          </div>
          <p class="field-hint">Hora de la tienda. Toca una hora libre para elegirla.</p>
          <FieldError :problem="problem" field="fecha" />
          <p class="results-summary" role="status">{{ slots.loading.value ? 'Buscando horarios libres…' : slots.summary.value }}</p>
          <ProblemNotice v-if="slots.problem.value" :problem="slots.problem.value" />
          <ProblemNotice v-if="problem?.kind === 'conflict'" :problem="problem" />

          <SlotList
            v-if="slots.slots.value.length > 0"
            v-model:start="form.inicio"
            :slots="slots.slots.value"
            :day="slots.day.value"
            :problem="problem"
            :chosen-person="chosenPerson"
            agenda
          />

          <JoinWaitlist
            v-else-if="slots.day.value && !slots.loading.value"
            :key="form.servicio + ' ' + slots.day.value"
            :tienda="tienda"
            :servicio="form.servicio"
            :fecha="slots.day.value"
            :return-path="choicePath"
          />
        </section>

        <aside class="booking__summary" aria-labelledby="booking-summary">
          <h2 id="booking-summary">Nueva cita</h2>
          <dl class="booking__details">
            <div>
              <dt>Día</dt>
              <dd>{{ formatCalendarDay(form.fecha) }}</dd>
            </div>
            <div>
              <dt>Hora de la tienda</dt>
              <dd>{{ chosenSlot ? formatHours(chosenSlot.inicia_en, chosenSlot.termina_en, true) : 'Elige una hora libre.' }}</dd>
            </div>
            <div v-if="chosenSlot">
              <dt>Con quién</dt>
              <dd>{{ chosenPerson }}</dd>
            </div>
            <div v-if="profile?.lugar_cita">
              <dt>Lugar</dt>
              <dd>{{ profile.lugar_cita }}</dd>
            </div>
          </dl>
          <p v-if="!service" class="field-hint">Elige un servicio para ver las horas libres.</p>

          <PerfumePicker
            v-if="service && service.maximo_perfumes > 0"
            v-model:chosen="perfumes"
            :tienda="tienda"
            :max="service.maximo_perfumes"
            :problem="problem"
          />

          <ProblemNotice v-if="problem && problem.kind !== 'validation' && problem.kind !== 'conflict'" :problem="problem" />
          <div class="form-actions">
            <button v-if="isCustomer" type="submit" :aria-disabled="sending ? 'true' : undefined">
              {{ sending ? 'Reservando la cita…' : 'Reservar la cita' }}
            </button>
            <RouterLink
              v-else-if="!session.isSignedIn"
              :to="{ name: 'sign-in', query: { redirect: choicePath } }"
              class="button"
            >
              Inicia sesión para reservar
            </RouterLink>
            <p v-else class="booking__staff">Las citas de prueba se reservan con una cuenta de cliente.</p>
          </div>
          <p class="field-hint">
            Puedes cambiar la hora o cancelarla desde <RouterLink :to="{ name: 'appointments' }">«Mis citas»</RouterLink>.
          </p>
        </aside>
      </div>
    </form>
  </div>
</template>

<style scoped>
.booking__form {
  max-width: none;
}

.booking__agenda,
.booking__calendar,
.booking__day,
.booking__summary {
  display: grid;
  align-content: start;
  min-width: 0;
  gap: 1rem;
}

.booking__agenda {
  align-items: start;
}

.booking__day,
.booking__summary {
  background: var(--color-surface);
  border: 1px solid var(--color-divider);
  padding: 1rem;
  overflow-wrap: anywhere;
}

.booking__day-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  border-block-end: 1px solid var(--color-divider);
  padding-block-end: 0.5rem;
}

.booking__day-header h2,
.booking__summary h2 {
  margin: 0;
  font-size: 1.5rem;
}

.booking__day-header h2::first-letter {
  text-transform: uppercase;
}

.booking__day-header button {
  font-size: 1.5rem;
}

.booking__day-header button[aria-disabled='true'] {
  color: var(--color-text-muted);
  cursor: default;
}

.booking__day .results-summary:empty {
  margin: 0;
}

.booking__summary {
  border-color: var(--color-gold);
}

.booking__details {
  display: grid;
  gap: 0.5rem;
  margin: 0;
}

.booking__details dt {
  color: var(--color-text-muted);
  font-weight: 700;
}

.booking__details dd {
  margin: 0;
}

.booking__summary .form-actions > :is(button, .button) {
  width: 100%;
}

.booking__summary .perfume-picker {
  max-width: none;
  padding-inline: 0.75rem;
}

@media (min-width: 66rem) {
  .booking__agenda {
    grid-template-columns: minmax(308px, 1fr) minmax(0, 1.3fr) minmax(17rem, 1fr);
  }

  .booking__summary {
    position: sticky;
    top: calc(var(--header-block-size, 7rem) + 1rem);
    max-height: max(12rem, calc(100dvh - var(--header-block-size, 7rem) - 2rem));
    overflow: auto;
  }
}
</style>

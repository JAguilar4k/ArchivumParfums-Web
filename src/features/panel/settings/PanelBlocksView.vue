<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { api } from '@/api/client'
import { callApi, fieldAttributes, focusFirstInvalidField, type ApiProblem } from '@/api/problem'
import type { components } from '@/api/schema'
import { formatDay, formatHour, todayIn } from '@/features/appointments/time'
import { useSessionStore } from '@/features/session/store'
import AddButton from '@/shared/AddButton.vue'
import EmptyState from '@/shared/EmptyState.vue'
import ErrorState from '@/shared/ErrorState.vue'
import FieldError from '@/shared/FieldError.vue'
import LoadingState from '@/shared/LoadingState.vue'
import ProblemNotice from '@/shared/ProblemNotice.vue'
import SideDrawer from '@/shared/SideDrawer.vue'
import { useApiData } from '@/shared/useApiData'
import ConfirmAction from '../ConfirmAction.vue'
import { textFromQuery } from '../query'
import { addDays, instantIn, localOf } from './storeTime'

type Block = components['schemas']['PanelScheduleBlock']

/**
 * "Bloqueos de agenda" of the panel (#11): the times when the store, or one person, takes no appointments (#57), from
 * `GET /panel/bloqueos` between two days of the address (the next 30 by default) and for one person or everyone. A
 * block written here can be edited or deleted after a confirmation; one that comes from Google Calendar (#183) is only
 * shown. The hours are those of the clock of the store.
 */
const route = useRoute()
const router = useRouter()
const session = useSessionStore()
const canListStaff = computed(() => session.can('staff:manage'))

const profile = useApiData(() => callApi(() => api.GET('/panel/tienda')))
const members = useApiData(() => callApi(() => api.GET('/panel/personal')))
void profile.reload()
watch(canListStaff, (allowed) => {
  if (allowed) void members.reload()
}, { immediate: true })

const zone = computed(() => profile.data.value?.data.zona_horaria ?? 'America/Costa_Rica')
const today = computed(() => todayIn(zone.value))
const from = computed(() => textFromQuery(route.query.desde) || today.value)
const until = computed(() => textFromQuery(route.query.hasta) || addDays(from.value, 30))
const person = computed(() => canListStaff.value ? textFromQuery(route.query.persona) : '')

const blocks = useApiData(
  () =>
    callApi(() =>
      api.GET('/panel/bloqueos', {
        params: { query: { desde: from.value, hasta: addDays(until.value, 1), ...(person.value ? { persona: person.value } : {}) } },
      }),
    ),
  (result) => result.data.length === 0,
)

const filterFrom = ref('')
const filterUntil = ref('')
const filterPerson = ref('')
const form = useTemplateRef<HTMLFormElement>('form')
const heading = useTemplateRef<HTMLElement>('heading')
const editing = ref<Block | null>(null)
const persona = ref('')
const inicia = ref('')
const termina = ref('')
const motivo = ref('')
const problem = ref<ApiProblem | null>(null)
const sending = ref(false)
const notice = ref('')
const addLabel = 'Agregar un bloqueo'
const addButton = useTemplateRef<InstanceType<typeof AddButton>>('addButton')
const drawerOpen = ref(false)

const nameOf = (id: string | null) =>
  id ? members.data.value?.data.find((member) => member.id === id)?.nombre ?? 'Una persona' : 'Toda la tienda'

let filtering = false

function applyFilter(): void {
  filtering = true
  void router.push({
    name: 'panel-blocks',
    query: {
      desde: filterFrom.value || undefined,
      hasta: filterUntil.value || undefined,
      persona: filterPerson.value || undefined,
    },
  })
}

function edit(block: Block | null): void {
  if (sending.value) return

  editing.value = block
  persona.value = block?.persona_id ?? ''
  inicia.value = block ? localOf(block.inicia_en) : ''
  termina.value = block ? localOf(block.termina_en) : ''
  motivo.value = block?.motivo ?? ''
  problem.value = null
  drawerOpen.value = true
}

async function submit(): Promise<void> {
  if (sending.value) return

  sending.value = true
  problem.value = null
  notice.value = ''
  const body = {
    persona_id: persona.value || null,
    inicia_en: instantIn(zone.value, inicia.value),
    termina_en: instantIn(zone.value, termina.value),
    motivo: motivo.value.trim(),
  }
  const current = editing.value
  const outcome = current
    ? await callApi(() => api.PATCH('/panel/bloqueos/{bloqueo}', { params: { path: { bloqueo: current.id } }, body }))
    : await callApi(() => api.POST('/panel/bloqueos', { body }))
  sending.value = false

  if (outcome.problem) {
    problem.value = outcome.problem
    await nextTick()

    if (form.value) focusFirstInvalidField(form.value, outcome.problem)

    return
  }

  drawerOpen.value = false
  await blocks.reload()
  notice.value = current ? 'Se guardó el bloqueo.' : 'Se agregó el bloqueo.'
}

async function done(message: string): Promise<void> {
  await blocks.reload()
  notice.value = message
  await nextTick()
  heading.value?.focus()
}

const remove = (block: Block) => () =>
  callApi(() => api.DELETE('/panel/bloqueos/{bloqueo}', { params: { path: { bloqueo: block.id } } }))

// A new filter is announced and takes the focus; the first load, or the day of the store arriving, is not.
watch([from, until, person], async () => {
  filterFrom.value = from.value
  filterUntil.value = until.value
  filterPerson.value = person.value
  await blocks.reload()

  if (!filtering) return

  filtering = false

  const total = blocks.data.value?.data.length ?? 0
  notice.value = `${total === 1 ? '1 bloqueo' : `${total} bloqueos`} entre el ${from.value} y el ${until.value}.`
  await nextTick()
  heading.value?.focus()
}, { immediate: true })
</script>

<template>
  <div class="panel-blocks">
    <div class="panel-head">
      <div>
        <p class="panel-head__eyebrow">Tienda</p>
        <h1 ref="heading" tabindex="-1">Bloqueos de agenda</h1>
        <p class="panel-head__lead">
          Las horas en que la tienda o una persona no recibe citas, como un feriado o una salida. Las horas son las de la
          tienda ({{ zone }}).
        </p>
      </div>
    </div>

    <form class="panel-toolbar" aria-label="Filtrar los bloqueos" @submit.prevent="applyFilter">
      <div class="form-field">
        <label for="bloqueos-desde">Desde el día</label>
        <input id="bloqueos-desde" v-model="filterFrom" type="date" name="desde" />
      </div>
      <div class="form-field">
        <label for="bloqueos-hasta">Hasta el día</label>
        <input id="bloqueos-hasta" v-model="filterUntil" type="date" name="hasta" />
      </div>
      <div v-if="canListStaff" class="form-field">
        <label for="bloqueos-persona">Persona</label>
        <select id="bloqueos-persona" v-model="filterPerson" name="persona">
          <option value="">Todas</option>
          <option v-for="member in members.data.value?.data ?? []" :key="member.id" :value="member.id">{{ member.nombre }}</option>
        </select>
      </div>
      <button type="submit" class="button--secondary">Ver los bloqueos</button>
    </form>
    <p class="results-summary status-message" role="status">{{ notice }}</p>

    <div v-if="blocks.problem.value?.kind !== 'forbidden'" class="panel-table-heading">
      <h2 id="bloqueos-tabla">Bloqueos del {{ from }} al {{ until }}</h2>
      <AddButton ref="addButton" :label="addLabel" @click="edit(null)" />
    </div>
    <LoadingState v-if="blocks.loading.value" message="Cargando los bloqueos…" />
    <ErrorState v-else-if="blocks.problem.value" :problem="blocks.problem.value" @retry="blocks.reload" />
    <EmptyState v-else-if="blocks.empty.value" message="No hay bloqueos en esos días.">
      <button type="button" aria-haspopup="dialog" @click="edit(null)">{{ addLabel }}</button>
    </EmptyState>
    <div v-else-if="blocks.data.value" class="panel-table" role="region" aria-labelledby="bloqueos-tabla" tabindex="0">
      <table aria-labelledby="bloqueos-tabla">
        <thead>
          <tr>
            <th scope="col">Cuándo</th>
            <th scope="col">Quién</th>
            <th scope="col">Motivo</th>
            <th scope="col">Origen</th>
            <th scope="col"><span class="visually-hidden">Acciones</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="block in blocks.data.value.data" :key="block.id">
            <td :id="`bloqueo-${block.id}`">
              {{ formatDay(block.inicia_en) }}
              <small>{{ formatHour(block.inicia_en) }} a {{ formatDay(block.termina_en) === formatDay(block.inicia_en) ? '' : `${formatDay(block.termina_en)}, ` }}{{ formatHour(block.termina_en) }}</small>
            </td>
            <td>{{ nameOf(block.persona_id) }}</td>
            <td>{{ block.motivo }}</td>
            <td>{{ block.origen === 'google' ? 'Google Calendar' : 'Panel' }}</td>
            <td>
              <div v-if="block.origen === 'manual'" class="panel-table__actions">
                <button type="button" class="button--secondary" :aria-describedby="`bloqueo-${block.id}`" @click="edit(block)">Editar</button>
                <ConfirmAction
                  label="Borrar"
                  :question="`¿Borrar el bloqueo «${block.motivo}»? Esas horas vuelven a quedar libres para citas.`"
                  confirm-label="Sí, borrar"
                  :described-by="`bloqueo-${block.id}`"
                  :run="remove(block)"
                  secondary
                  @done="done('Se borró el bloqueo.')"
                />
              </div>
              <small v-else>Se cambia en Google Calendar</small>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <SideDrawer
      v-model:open="drawerOpen"
      class="panel-form-drawer"
      :trigger="addButton?.button"
      scroll-to-trigger
      :title="editing ? 'Editar el bloqueo' : addLabel"
      heading-id="bloqueo-form-titulo"
      initial-focus="#bloqueo-persona"
    >
      <form ref="form" class="panel-box" aria-labelledby="bloqueo-form-titulo" novalidate @submit.prevent="submit">
        <ProblemNotice v-if="problem" :problem="problem" />
        <div class="panel-form">
          <div class="form-field panel-form__full">
            <label for="bloqueo-persona">Quién</label>
            <select id="bloqueo-persona" v-model="persona" name="persona_id" v-bind="fieldAttributes(problem, 'persona_id')">
              <option value="">Toda la tienda</option>
              <option v-for="member in members.data.value?.data ?? []" :key="member.id" :value="member.id">{{ member.nombre }}</option>
              <option v-if="editing?.persona_id && !members.data.value?.data.some((member) => member.id === editing?.persona_id)" :value="editing.persona_id">
                Una persona
              </option>
            </select>
            <FieldError :problem="problem" field="persona_id" />
          </div>
          <div class="form-field">
            <label for="bloqueo-inicia">Empieza</label>
            <input id="bloqueo-inicia" v-model="inicia" name="inicia_en" type="datetime-local" step="900" required v-bind="fieldAttributes(problem, 'inicia_en')" />
            <FieldError :problem="problem" field="inicia_en" />
          </div>
          <div class="form-field">
            <label for="bloqueo-termina">Termina</label>
            <input id="bloqueo-termina" v-model="termina" name="termina_en" type="datetime-local" step="900" required v-bind="fieldAttributes(problem, 'termina_en')" />
            <FieldError :problem="problem" field="termina_en" />
          </div>
          <div class="form-field panel-form__full">
            <label for="bloqueo-motivo">Motivo</label>
            <p id="pista-bloqueo-motivo" class="field-hint">Por ejemplo: Feriado, Cita médica.</p>
            <input id="bloqueo-motivo" v-model="motivo" name="motivo" type="text" autocomplete="off" required v-bind="fieldAttributes(problem, 'motivo', 'pista-bloqueo-motivo')" />
            <FieldError :problem="problem" field="motivo" />
          </div>
        </div>
        <div class="form-actions">
          <button type="submit" :aria-disabled="sending ? 'true' : undefined">
            {{ sending ? 'Guardando…' : editing ? 'Guardar el bloqueo' : 'Agregar el bloqueo' }}
          </button>
          <button v-if="editing" type="button" class="button--secondary" @click="drawerOpen = false">Cancelar la edición</button>
        </div>
      </form>
    </SideDrawer>
  </div>
</template>

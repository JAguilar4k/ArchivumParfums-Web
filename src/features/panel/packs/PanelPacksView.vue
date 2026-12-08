<script setup lang="ts">
import { nextTick, onMounted, ref, useTemplateRef } from 'vue'

import { api } from '@/api/client'
import { callApi, fieldAttributes, focusFirstInvalidField, type ApiProblem } from '@/api/problem'
import type { components } from '@/api/schema'
import AddButton from '@/shared/AddButton.vue'
import EmptyState from '@/shared/EmptyState.vue'
import ErrorState from '@/shared/ErrorState.vue'
import FieldError from '@/shared/FieldError.vue'
import LoadingState from '@/shared/LoadingState.vue'
import MlAmount from '@/shared/MlAmount.vue'
import ProblemNotice from '@/shared/ProblemNotice.vue'
import { formatColones } from '@/shared/money'
import SideDrawer from '@/shared/SideDrawer.vue'
import { useApiData } from '@/shared/useApiData'
import ConfirmAction from '../ConfirmAction.vue'

type PackPlan = components['schemas']['PanelDecantPackPlan']
type PackBody = components['schemas']['StoreDecantPackPlan']

const offers = useApiData(
  () => callApi(() => api.GET('/panel/paquetes')),
  (result) => result.data.length === 0,
)
onMounted(offers.reload)

const heading = useTemplateRef<HTMLElement>('heading')
const form = useTemplateRef<HTMLFormElement>('form')
const editing = ref<PackPlan | null>(null)
const name = ref('')
const count = ref<number | ''>('')
const ml = ref<number | ''>('')
const price = ref<number | ''>('')
const days = ref<number | ''>('')
const cap = ref<number | ''>('')
const notice = ref('')
const addLabel = 'Agregar un paquete'
const addButton = useTemplateRef<InstanceType<typeof AddButton>>('addButton')
const drawerOpen = ref(false)
const problem = ref<ApiProblem | null>(null)
const saving = ref(false)

function fillForm(offer: PackPlan | null): void {
  editing.value = offer
  name.value = offer?.nombre ?? ''
  count.value = offer?.cantidad_decants ?? ''
  ml.value = offer?.ml_por_decant ?? ''
  price.value = offer?.precio ?? ''
  days.value = offer?.vigencia_dias ?? ''
  cap.value = offer?.precio_maximo_por_ml ?? ''
  problem.value = null
}

function edit(offer: PackPlan | null): void {
  if (saving.value) return

  fillForm(offer)
  drawerOpen.value = true
}

async function save(): Promise<void> {
  if (saving.value) return

  const current = editing.value
  const body: PackBody = {
    nombre: name.value.trim(),
    cantidad_decants: Number(count.value),
    ml_por_decant: Number(ml.value),
    precio: Number(price.value),
    vigencia_dias: Number(days.value),
    precio_maximo_por_ml: cap.value === '' ? null : Number(cap.value),
  }
  saving.value = true
  problem.value = null
  notice.value = ''

  const outcome = current
    ? await callApi(() => api.PATCH('/panel/paquetes/{paquete}', { params: { path: { paquete: current.id } }, body }))
    : await callApi(() => api.POST('/panel/paquetes', { body: { ...body, activo: false } }))
  saving.value = false

  if (outcome.problem) {
    problem.value = outcome.problem
    await nextTick()
    if (form.value) focusFirstInvalidField(form.value, outcome.problem)
    return
  }

  drawerOpen.value = false
  await offers.reload()
  notice.value = current
    ? `Se guardaron los cambios de «${outcome.data.data.nombre}».`
    : `Se agregó «${outcome.data.data.nombre}». Por ahora está fuera de la venta.`
}

function toggle(offer: PackPlan) {
  return callApi(() =>
    api.PATCH('/panel/paquetes/{paquete}', {
      params: { path: { paquete: offer.id } },
      body: { activo: !offer.activo },
    }),
  )
}

async function toggled(offer: PackPlan): Promise<void> {
  notice.value = ''
  await offers.reload()
  notice.value = offer.activo
    ? `«${offer.nombre}» quedó a la venta.`
    : `«${offer.nombre}» quedó fuera de la venta.`
  await nextTick()
  heading.value?.focus()
}
</script>

<template>
  <ErrorState v-if="offers.problem.value?.kind === 'forbidden'" :problem="offers.problem.value" />
  <div v-else>
    <div class="panel-head">
      <div>
        <p class="panel-head__eyebrow">Catálogo</p>
        <h1 ref="heading" tabindex="-1">Paquetes de decants</h1>
        <p class="panel-head__lead">Configura las ofertas de decants prepagados de la tienda.</p>
      </div>
    </div>
    <p class="results-summary status-message" role="status">{{ notice }}</p>

    <div class="panel-table-heading">
      <h2 id="paquetes-tabla">Ofertas de paquetes</h2>
      <AddButton ref="addButton" :label="addLabel" @click="edit(null)" />
    </div>
    <LoadingState v-if="offers.loading.value" message="Cargando los paquetes…" />
    <ErrorState v-else-if="offers.problem.value" :problem="offers.problem.value" @retry="offers.reload" />
    <EmptyState v-else-if="offers.empty.value" message="Todavía no hay ofertas de paquetes.">
      <button type="button" aria-haspopup="dialog" @click="edit(null)">{{ addLabel }}</button>
    </EmptyState>
    <div v-else-if="offers.data.value" class="panel-table" role="region" aria-labelledby="paquetes-tabla" tabindex="0">
      <table aria-labelledby="paquetes-tabla">
        <thead>
          <tr>
            <th scope="col">Paquete</th>
            <th scope="col" class="num">Precio</th>
            <th scope="col" class="num">Tope por ml</th>
            <th scope="col">Estado</th>
            <th scope="col"><span class="visually-hidden">Acciones</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="offer in offers.data.value.data" :key="offer.id">
            <td>
              <span :id="`paquete-${offer.id}`">{{ offer.nombre }}</span>
              <small>
                {{ offer.cantidad_decants }} × <MlAmount :amount="offer.ml_por_decant" />,
                {{ offer.vigencia_dias === 1 ? '1 día' : `${offer.vigencia_dias} días` }}
              </small>
            </td>
            <td class="num">{{ formatColones(offer.precio) }}</td>
            <td class="num">
              {{ offer.precio_maximo_por_ml === null ? 'Sin tope' : formatColones(offer.precio_maximo_por_ml) }}
            </td>
            <td>
              <span class="panel-state" :class="offer.activo ? 'panel-state--ok' : 'panel-state--off'">
                {{ offer.activo ? 'A la venta' : 'Fuera de la venta' }}
              </span>
            </td>
            <td>
              <div class="panel-table__actions pack-actions">
                <button
                  type="button"
                  :aria-describedby="`paquete-${offer.id}`"
                  :disabled="saving"
                  @click="edit(offer)"
                >
                  Editar
                </button>
                <ConfirmAction
                  :label="offer.activo ? 'Quitar de la venta' : 'Poner a la venta'"
                  :question="offer.activo
                    ? `¿Quitar «${offer.nombre}» de la venta?`
                    : `¿Poner «${offer.nombre}» a la venta?`"
                  :confirm-label="offer.activo ? 'Sí, quitar de la venta' : 'Sí, poner a la venta'"
                  :described-by="`paquete-${offer.id}`"
                  :run="() => toggle(offer)"
                  secondary
                  @done="(result) => toggled(result.data)"
                />
              </div>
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
      :title="editing ? `Editar «${editing.nombre}»` : addLabel"
      heading-id="paquete-form-titulo"
      initial-focus="#paquete-nombre"
    >
      <form ref="form" class="panel-box" aria-labelledby="paquete-form-titulo" @submit.prevent="save">
        <p v-if="!editing" class="field-hint">El paquete se guarda fuera de la venta hasta que decidas ponerlo a la venta.</p>
        <ProblemNotice v-if="problem" :problem="problem" />
        <div class="panel-form">
          <div class="form-field panel-form__full">
            <label for="paquete-nombre">Nombre</label>
            <input id="paquete-nombre" v-model="name" name="nombre" required maxlength="120" :readonly="saving" v-bind="fieldAttributes(problem, 'nombre')" />
            <FieldError :problem="problem" field="nombre" />
          </div>
          <div class="form-field">
            <label for="paquete-cantidad">Cantidad de decants</label>
            <input id="paquete-cantidad" v-model="count" name="cantidad_decants" type="number" inputmode="numeric" required min="1" max="50" :readonly="saving" v-bind="fieldAttributes(problem, 'cantidad_decants')" />
            <FieldError :problem="problem" field="cantidad_decants" />
          </div>
          <div class="form-field">
            <label for="paquete-ml">Mililitros por decant</label>
            <input id="paquete-ml" v-model="ml" name="ml_por_decant" type="number" inputmode="numeric" required min="1" max="32767" :readonly="saving" v-bind="fieldAttributes(problem, 'ml_por_decant')" />
            <FieldError :problem="problem" field="ml_por_decant" />
          </div>
          <div class="form-field">
            <label for="paquete-precio">Precio en colones</label>
            <input id="paquete-precio" v-model="price" name="precio" type="number" inputmode="numeric" required min="1" max="2147483647" :readonly="saving" v-bind="fieldAttributes(problem, 'precio')" />
            <FieldError :problem="problem" field="precio" />
          </div>
          <div class="form-field">
            <label for="paquete-vigencia">Vigencia en días</label>
            <input id="paquete-vigencia" v-model="days" name="vigencia_dias" type="number" inputmode="numeric" required min="1" max="365" :readonly="saving" v-bind="fieldAttributes(problem, 'vigencia_dias')" />
            <FieldError :problem="problem" field="vigencia_dias" />
          </div>
          <div class="form-field panel-form__full">
            <label for="paquete-tope">Tope en colones por ml (opcional)</label>
            <input id="paquete-tope" v-model="cap" name="precio_maximo_por_ml" type="number" inputmode="numeric" min="1" max="2147483647" :readonly="saving" v-bind="fieldAttributes(problem, 'precio_maximo_por_ml')" />
            <FieldError :problem="problem" field="precio_maximo_por_ml" />
          </div>
        </div>
        <div class="form-actions panel-form-footer">
          <button type="submit" :aria-disabled="saving ? 'true' : undefined">{{ saving ? 'Guardando…' : 'Guardar el paquete' }}</button>
          <button v-if="editing" class="button--secondary" type="button" :disabled="saving" @click="drawerOpen = false">Cancelar la edición</button>
        </div>
      </form>
    </SideDrawer>
  </div>
</template>

<style scoped>
.pack-actions:not(:has(.panel-confirm, .problem-notice)) {
  flex-flow: column;
  align-items: stretch;
  white-space: nowrap;
}

.pack-actions:not(:has(.panel-confirm, .problem-notice)) :deep(button) {
  width: 100%;
}
</style>

<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from 'vue'

import { api } from '@/api/client'
import { callApi, fieldAttributes, focusFirstInvalidField, type ApiProblem } from '@/api/problem'
import type { components } from '@/api/schema'
import AddButton from '@/shared/AddButton.vue'
import EmptyState from '@/shared/EmptyState.vue'
import ErrorState from '@/shared/ErrorState.vue'
import FieldError from '@/shared/FieldError.vue'
import LoadingState from '@/shared/LoadingState.vue'
import ProblemNotice from '@/shared/ProblemNotice.vue'
import { formatColones } from '@/shared/money'
import SideDrawer from '@/shared/SideDrawer.vue'
import { useApiData } from '@/shared/useApiData'
import ConfirmAction from '../ConfirmAction.vue'

type Service = components['schemas']['PanelService']

/** The services customers can book, with actions to add, edit or change their availability. */
const services = useApiData(
  () => callApi(() => api.GET('/panel/servicios')),
  (result) => result.data.length === 0,
)
void services.reload()

const form = useTemplateRef<HTMLFormElement>('form')
const heading = useTemplateRef<HTMLElement>('heading')
const editing = ref<Service | null>(null)
const nombre = ref('')
const duracion = ref('30')
const precio = ref('0')
const margen = ref('10')
const maximo = ref('3')
const problem = ref<ApiProblem | null>(null)
const sending = ref(false)
const notice = ref('')
const addLabel = 'Agregar un servicio'
const addButton = useTemplateRef<InstanceType<typeof AddButton>>('addButton')
const drawerOpen = ref(false)

const whole = (value: string) => Number(value.replace(/[^\d]/g, ''))

function edit(service: Service | null): void {
  if (sending.value) return

  editing.value = service
  nombre.value = service?.nombre ?? ''
  duracion.value = String(service?.duracion_minutos ?? 30)
  precio.value = String(service?.precio ?? 0)
  margen.value = String(service?.margen_minutos ?? 10)
  maximo.value = String(service?.maximo_perfumes ?? 3)
  problem.value = null
  drawerOpen.value = true
}

async function submit(): Promise<void> {
  if (sending.value) return

  sending.value = true
  problem.value = null
  notice.value = ''
  const body = {
    nombre: nombre.value.trim(),
    duracion_minutos: whole(duracion.value),
    precio: whole(precio.value),
    margen_minutos: whole(margen.value),
    maximo_perfumes: whole(maximo.value),
  }
  const current = editing.value
  const outcome = current
    ? await callApi(() => api.PATCH('/panel/servicios/{servicio}', { params: { path: { servicio: current.id } }, body }))
    : await callApi(() => api.POST('/panel/servicios', { body }))
  sending.value = false

  if (outcome.problem) {
    problem.value = outcome.problem
    await nextTick()

    if (form.value) focusFirstInvalidField(form.value, outcome.problem)

    return
  }

  drawerOpen.value = false
  await services.reload()
  notice.value = `${current ? 'Se guardó' : 'Se agregó'} el servicio ${outcome.data.data.nombre}.`
}

async function done(message: string): Promise<void> {
  await services.reload()
  notice.value = message
  await nextTick()
  heading.value?.focus()
}

const toggle = (service: Service) => () =>
  callApi(() =>
    api.PATCH('/panel/servicios/{servicio}', { params: { path: { servicio: service.id } }, body: { activo: !service.activo } }),
  )
</script>

<template>
  <div class="panel-services">
    <div class="panel-head">
      <div>
        <p class="panel-head__eyebrow">Tienda</p>
        <h1 ref="heading" tabindex="-1">Servicios</h1>
        <p class="panel-head__lead">Los tipos de cita que tus clientes pueden reservar.</p>
      </div>
    </div>
    <p class="results-summary status-message" role="status">{{ notice }}</p>

    <div>
      <div v-if="services.problem.value?.kind !== 'forbidden'" class="panel-table-heading">
        <h2 id="servicios-tabla">Servicios de la tienda</h2>
        <AddButton ref="addButton" :label="addLabel" @click="edit(null)" />
      </div>
      <LoadingState v-if="services.loading.value" message="Cargando los servicios…" />
      <ErrorState v-else-if="services.problem.value" :problem="services.problem.value" @retry="services.reload" />
      <EmptyState v-else-if="services.empty.value" message="Todavía no hay servicios.">
        <button type="button" aria-haspopup="dialog" @click="edit(null)">{{ addLabel }}</button>
      </EmptyState>
      <div v-else-if="services.data.value" class="panel-table" role="region" aria-labelledby="servicios-tabla" tabindex="0">
        <table aria-labelledby="servicios-tabla">
          <thead>
            <tr>
              <th scope="col">Servicio</th>
              <th scope="col" class="num">Duración</th>
              <th scope="col" class="num">Precio</th>
              <th scope="col" class="num">Perfumes</th>
              <th scope="col">Estado</th>
              <th scope="col"><span class="visually-hidden">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="service in services.data.value.data" :key="service.id">
              <td :id="`servicio-${service.id}`">
                {{ service.nombre }}<small>Margen de {{ service.margen_minutos }} min entre citas</small>
              </td>
              <td class="num">{{ service.duracion_minutos }} min</td>
              <td class="num">{{ service.precio === 0 ? 'Gratis' : formatColones(service.precio) }}</td>
              <td class="num">Hasta {{ service.maximo_perfumes }}</td>
              <td>
                <span class="panel-state" :class="service.activo ? 'panel-state--ok' : 'panel-state--off'">
                  {{ service.activo ? 'Activo' : 'Inactivo' }}
                </span>
              </td>
              <td>
                <div class="panel-table__actions">
                  <button type="button" class="button--secondary" :aria-describedby="`servicio-${service.id}`" @click="edit(service)">
                    Editar
                  </button>
                  <ConfirmAction
                    :label="service.activo ? 'Desactivar' : 'Activar'"
                    :question="service.activo
                      ? `${service.nombre} deja de ofrecerse para reservar. Las citas ya reservadas no cambian. ¿Continuar?`
                      : `${service.nombre} vuelve a ofrecerse para reservar. ¿Continuar?`"
                    :confirm-label="service.activo ? 'Sí, desactivar' : 'Sí, activar'"
                    :described-by="`servicio-${service.id}`"
                    :run="toggle(service)"
                    secondary
                    @done="done(service.activo ? `${service.nombre} quedó inactivo.` : `${service.nombre} quedó activo.`)"
                  />
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <SideDrawer
      v-model:open="drawerOpen"
      class="panel-form-drawer"
      :trigger="addButton?.button"
      scroll-to-trigger
      :title="editing ? `Editar ${editing.nombre}` : addLabel"
      heading-id="servicio-form-titulo"
      initial-focus="#servicio-nombre"
    >
      <form ref="form" class="panel-box" aria-labelledby="servicio-form-titulo" novalidate @submit.prevent="submit">
        <ProblemNotice v-if="problem" :problem="problem" />
        <div class="panel-form">
          <div class="form-field panel-form__full">
            <label for="servicio-nombre">Nombre</label>
            <input id="servicio-nombre" v-model="nombre" name="nombre" type="text" autocomplete="off" required v-bind="fieldAttributes(problem, 'nombre')" />
            <FieldError :problem="problem" field="nombre" />
          </div>
          <div class="form-field">
            <label for="servicio-duracion">Duración en minutos</label>
            <input id="servicio-duracion" v-model="duracion" name="duracion_minutos" type="text" inputmode="numeric" autocomplete="off" required v-bind="fieldAttributes(problem, 'duracion_minutos')" />
            <FieldError :problem="problem" field="duracion_minutos" />
          </div>
          <div class="form-field">
            <label for="servicio-margen">Margen entre citas en minutos</label>
            <input id="servicio-margen" v-model="margen" name="margen_minutos" type="text" inputmode="numeric" autocomplete="off" required v-bind="fieldAttributes(problem, 'margen_minutos')" />
            <FieldError :problem="problem" field="margen_minutos" />
          </div>
          <div class="form-field">
            <label for="servicio-precio">Precio en colones</label>
            <p id="pista-servicio-precio" class="field-hint">0 si la cita es gratis.</p>
            <input id="servicio-precio" v-model="precio" name="precio" type="text" inputmode="numeric" autocomplete="off" required v-bind="fieldAttributes(problem, 'precio', 'pista-servicio-precio')" />
            <FieldError :problem="problem" field="precio" />
          </div>
          <div class="form-field">
            <label for="servicio-maximo">Perfumes por cita</label>
            <p id="pista-servicio-maximo" class="field-hint">Cuántos perfumes puede pedir el cliente para probar.</p>
            <input id="servicio-maximo" v-model="maximo" name="maximo_perfumes" type="text" inputmode="numeric" autocomplete="off" required v-bind="fieldAttributes(problem, 'maximo_perfumes', 'pista-servicio-maximo')" />
            <FieldError :problem="problem" field="maximo_perfumes" />
          </div>
        </div>
        <div class="form-actions panel-form-footer">
          <button type="submit" :aria-disabled="sending ? 'true' : undefined">
            {{ sending ? 'Guardando…' : editing ? 'Guardar el servicio' : 'Agregar el servicio' }}
          </button>
          <button v-if="editing" type="button" class="button--secondary" @click="drawerOpen = false">Cancelar la edición</button>
        </div>
      </form>
    </SideDrawer>
  </div>
</template>

<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from 'vue'

import { api } from '@/api/client'
import { callApi, fieldAttributes, focusFirstInvalidField, type ApiProblem } from '@/api/problem'
import type { components } from '@/api/schema'
import EmptyState from '@/shared/EmptyState.vue'
import ErrorState from '@/shared/ErrorState.vue'
import FieldError from '@/shared/FieldError.vue'
import LoadingState from '@/shared/LoadingState.vue'
import ProblemNotice from '@/shared/ProblemNotice.vue'
import { formatColones } from '@/shared/money'
import { useApiData } from '@/shared/useApiData'
import ConfirmAction from '../ConfirmAction.vue'
import type { Range } from './hours'
import HoursEditor from './HoursEditor.vue'

type Service = components['schemas']['PanelService']

/**
 * "Servicios y horario" of the panel (#11): the services that the customers book (#53), from `/panel/servicios`,
 * with a form that adds one or edits the one chosen and a confirmation to deactivate or activate it, and the hours
 * of the store by ranges (#55) with `GET` and `PUT /panel/horario`.
 */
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

const whole = (value: string) => Number(value.replace(/[^\d]/g, ''))

async function edit(service: Service | null): Promise<void> {
  editing.value = service
  nombre.value = service?.nombre ?? ''
  duracion.value = String(service?.duracion_minutos ?? 30)
  precio.value = String(service?.precio ?? 0)
  margen.value = String(service?.margen_minutos ?? 10)
  maximo.value = String(service?.maximo_perfumes ?? 3)
  problem.value = null
  await nextTick()
  form.value?.querySelector<HTMLInputElement>('input')?.focus()
}

async function submit(): Promise<void> {
  if (sending.value) return

  sending.value = true
  problem.value = null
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

  await done(`${current ? 'Se guardó' : 'Se agregó'} el servicio ${outcome.data.data.nombre}.`)
  editing.value = null
  nombre.value = ''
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

const loadHours = () => callApi(() => api.GET('/panel/horario'))
const saveHours = (tramos: Range[]) => callApi(() => api.PUT('/panel/horario', { body: { tramos } }))
</script>

<template>
  <div class="panel-services">
    <div class="panel-head">
      <div>
        <p class="panel-head__eyebrow">Tienda</p>
        <h1 ref="heading" tabindex="-1">Servicios y horario</h1>
        <p class="panel-head__lead">Las citas que los clientes reservan y las horas en que la tienda las atiende.</p>
      </div>
    </div>
    <p class="results-summary status-message" role="status">{{ notice }}</p>

    <section aria-labelledby="servicios-titulo">
      <h2 id="servicios-titulo" class="visually-hidden">Servicios</h2>
      <LoadingState v-if="services.loading.value" message="Cargando los servicios…" />
      <ErrorState v-else-if="services.problem.value" :problem="services.problem.value" @retry="services.reload" />
      <EmptyState v-else-if="services.empty.value" message="Todavía no hay servicios." />
      <div v-else-if="services.data.value" class="panel-table" role="region" aria-labelledby="servicios-tabla" tabindex="0">
        <table>
          <caption id="servicios-tabla">Servicios de la tienda</caption>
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
    </section>

    <form ref="form" class="panel-box panel-section" aria-labelledby="servicio-form-titulo" novalidate @submit.prevent="submit">
      <h2 id="servicio-form-titulo">{{ editing ? `Editar ${editing.nombre}` : 'Agregar un servicio' }}</h2>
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
        <button v-if="editing" type="button" class="button--secondary" @click="edit(null)">Cancelar la edición</button>
      </div>
    </form>

    <HoursEditor
      title="Horario de la tienda"
      intro="Los tramos en que la tienda atiende citas cada día. Un día sin tramos queda cerrado."
      :load="loadHours"
      :save="saveHours"
    />
  </div>
</template>

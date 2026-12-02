<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from 'vue'

import { api } from '@/api/client'
import { callApi, fieldAttributes, focusFirstInvalidField, type ApiProblem } from '@/api/problem'
import EmptyState from '@/shared/EmptyState.vue'
import ErrorState from '@/shared/ErrorState.vue'
import FieldError from '@/shared/FieldError.vue'
import LoadingState from '@/shared/LoadingState.vue'
import MlAmount from '@/shared/MlAmount.vue'
import ProblemNotice from '@/shared/ProblemNotice.vue'
import { formatColones } from '@/shared/money'
import { useApiData } from '@/shared/useApiData'
import ConfirmAction from '../ConfirmAction.vue'
import type { PanelVariant } from './perfume'

/**
 * The presentations of a perfume (#42), from `/panel/perfumes/{perfume}/presentaciones`: each size in ml with the
 * sale price that the API calculates, or the manual price that replaces it. The owner adds one, changes its price
 * and deactivates or activates it after confirming. The client never calculates a price.
 */
const props = defineProps<{ perfume: string; perfumeName: string }>()

const variants = useApiData(
  () => callApi(() => api.GET('/panel/perfumes/{perfume}/presentaciones', { params: { path: { perfume: props.perfume } } })),
  (result) => result.data.length === 0,
)
void variants.reload()

const form = useTemplateRef<HTMLFormElement>('form')
const heading = useTemplateRef<HTMLElement>('heading')
const editing = ref<string | null>(null)
const ml = ref('')
const precio = ref('')
const problem = ref<ApiProblem | null>(null)
const sending = ref(false)
const notice = ref('')

function startEdit(variant: PanelVariant | null): void {
  editing.value = variant?.id ?? null
  ml.value = variant ? String(variant.ml) : ''
  precio.value = variant?.precio_manual === null || variant?.precio_manual === undefined ? '' : String(variant.precio_manual)
  problem.value = null
  void nextTick(() => form.value?.querySelector<HTMLInputElement>('input')?.focus())
}

const wholeNumber = (value: string) => Number(value.replace(/[^\d]/g, ''))

async function submit(): Promise<void> {
  if (sending.value) return

  sending.value = true
  problem.value = null
  const body = { ml: wholeNumber(ml.value), precio_manual: precio.value.trim() === '' ? null : wholeNumber(precio.value) }
  const outcome = editing.value
    ? await callApi(() =>
        api.PATCH('/panel/perfumes/{perfume}/presentaciones/{presentacion}', {
          params: { path: { perfume: props.perfume, presentacion: editing.value ?? '' } },
          body,
        }),
      )
    : await callApi(() =>
        api.POST('/panel/perfumes/{perfume}/presentaciones', { params: { path: { perfume: props.perfume } }, body }),
      )
  sending.value = false

  if (outcome.problem) {
    problem.value = outcome.problem
    await nextTick()

    if (form.value) focusFirstInvalidField(form.value, outcome.problem)

    return
  }

  await done(`${editing.value ? 'Se guardó' : 'Se agregó'} la presentación de ${outcome.data.data.ml} ml.`)
  startEdit(null)
  await nextTick()
  heading.value?.focus()
}

async function done(message: string): Promise<void> {
  await variants.reload()
  notice.value = message
}

const toggle = (variant: PanelVariant) => () =>
  callApi(() =>
    api.PATCH('/panel/perfumes/{perfume}/presentaciones/{presentacion}', {
      params: { path: { perfume: props.perfume, presentacion: variant.id } },
      body: { activa: !variant.activa },
    }),
  )

async function toggled(variant: PanelVariant): Promise<void> {
  await done(`La presentación de ${variant.ml} ml quedó ${variant.activa ? 'inactiva' : 'activa'}.`)
  await nextTick()
  heading.value?.focus()
}
</script>

<template>
  <section class="panel-section" aria-labelledby="presentaciones-titulo">
    <h2 id="presentaciones-titulo" ref="heading" tabindex="-1">Presentaciones</h2>
    <p class="panel-section__intro">
      El precio de venta lo calcula el sistema. Escribe un precio manual solo si quieres reemplazarlo.
    </p>
    <p class="results-summary status-message" role="status">{{ notice }}</p>

    <LoadingState v-if="variants.loading.value" message="Cargando las presentaciones…" />
    <ErrorState v-else-if="variants.problem.value" :problem="variants.problem.value" @retry="variants.reload" />
    <EmptyState v-else-if="variants.empty.value" :message="`${perfumeName} todavía no tiene presentaciones.`" />
    <div v-else-if="variants.data.value" class="panel-table" role="region" aria-labelledby="presentaciones-tabla" tabindex="0">
      <table>
        <caption id="presentaciones-tabla" class="visually-hidden">Presentaciones de {{ perfumeName }}</caption>
        <thead>
          <tr>
            <th scope="col">Tamaño</th>
            <th scope="col" class="num">Precio de venta</th>
            <th scope="col" class="num">Precio manual</th>
            <th scope="col">Estado</th>
            <th scope="col"><span class="visually-hidden">Acciones</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="variant in variants.data.value.data" :key="variant.id">
            <td :id="`presentacion-${variant.id}`"><MlAmount :amount="variant.ml" /></td>
            <td class="num">{{ variant.precio_venta === null ? 'Sin precio' : formatColones(variant.precio_venta) }}</td>
            <td class="num">{{ variant.precio_manual === null ? '—' : formatColones(variant.precio_manual) }}</td>
            <td>
              <span class="panel-state" :class="variant.activa ? 'panel-state--ok' : 'panel-state--off'">
                {{ variant.activa ? 'Activa' : 'Inactiva' }}
              </span>
            </td>
            <td>
              <div class="panel-table__actions">
                <button type="button" class="button--secondary" :aria-describedby="`presentacion-${variant.id}`" @click="startEdit(variant)">
                  Editar
                </button>
                <ConfirmAction
                  :label="variant.activa ? 'Desactivar' : 'Activar'"
                  :question="variant.activa
                    ? `La presentación de ${variant.ml} ml deja de venderse en la vitrina. ¿Continuar?`
                    : `La presentación de ${variant.ml} ml vuelve a venderse en la vitrina. ¿Continuar?`"
                  :confirm-label="variant.activa ? 'Sí, desactivar' : 'Sí, activar'"
                  :described-by="`presentacion-${variant.id}`"
                  :run="toggle(variant)"
                  secondary
                  @done="toggled(variant)"
                />
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <form ref="form" class="panel-box panel-section" aria-labelledby="presentacion-form-titulo" novalidate @submit.prevent="submit">
      <h3 id="presentacion-form-titulo">{{ editing ? 'Editar la presentación' : 'Agregar una presentación' }}</h3>
      <ProblemNotice v-if="problem" :problem="problem" />
      <div class="panel-form">
        <div class="form-field">
          <label for="presentacion-ml">Tamaño en ml</label>
          <input id="presentacion-ml" v-model="ml" name="ml" type="text" inputmode="numeric" autocomplete="off" required v-bind="fieldAttributes(problem, 'ml')" />
          <FieldError :problem="problem" field="ml" />
        </div>
        <div class="form-field">
          <label for="presentacion-precio">Precio manual en colones (opcional)</label>
          <p id="pista-presentacion-precio" class="field-hint">Déjalo vacío para usar el precio que calcula el sistema.</p>
          <input id="presentacion-precio" v-model="precio" name="precio_manual" type="text" inputmode="numeric" autocomplete="off" v-bind="fieldAttributes(problem, 'precio_manual', 'pista-presentacion-precio')" />
          <FieldError :problem="problem" field="precio_manual" />
        </div>
      </div>
      <div class="form-actions">
        <button type="submit" :aria-disabled="sending ? 'true' : undefined">
          {{ sending ? 'Guardando…' : editing ? 'Guardar la presentación' : 'Agregar la presentación' }}
        </button>
        <button v-if="editing" type="button" class="button--secondary" @click="startEdit(null)">Cancelar la edición</button>
      </div>
    </form>
  </section>
</template>

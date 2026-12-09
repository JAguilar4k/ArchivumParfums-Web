<script setup lang="ts">
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue'
import { RouterLink } from 'vue-router'

import { api } from '@/api/client'
import { callApi, fieldAttributes, focusFirstInvalidField, groupAttributes, type ApiProblem } from '@/api/problem'
import type { components } from '@/api/schema'
import { orderTitle } from '@/features/orders/order'
import { useSessionStore } from '@/features/session/store'
import EmptyState from '@/shared/EmptyState.vue'
import ErrorState from '@/shared/ErrorState.vue'
import FieldError from '@/shared/FieldError.vue'
import LoadingState from '@/shared/LoadingState.vue'
import ProblemNotice from '@/shared/ProblemNotice.vue'
import { useApiData } from '@/shared/useApiData'
import type { PurchaseOrder } from './purchaseOrder'

const props = defineProps<{ draft?: PurchaseOrder; headingId?: string }>()
const emit = defineEmits<{ saved: [order: PurchaseOrder]; cancel: [] }>()
const sending = defineModel<boolean>('sending', { default: false })
const session = useSessionStore()
const canListOrders = computed(() => session.can('orders:manage'))

const id = useId()
const form = useTemplateRef<HTMLFormElement>('form')
const linesHeading = useTemplateRef<HTMLElement>('linesHeading')
const supplierId = ref('')
const notes = ref(props.draft?.notas ?? '')
type PurchaseLine = {
  id: string
  perfume: string
  ml: number | null
  quantity: number | null
  customer: string | null
  order: string
}

const initialLines = props.draft?.lineas.flatMap((line) => line.lineas_de_pedido.map((id, index) => ({
  id,
  perfume: line.perfume,
  ml: line.ml,
  quantity: null,
  customer: null,
  order: `Línea vinculada ${index + 1}`,
}))) ?? []
const selected = ref<PurchaseLine[]>([...initialLines])
const problem = ref<ApiProblem | null>(null)

const suppliers = useApiData(async () => {
  const data: components['schemas']['SupplierResource'][] = []
  let page = 1
  let last = 1

  while (page <= last) {
    const result = await callApi(() =>
      api.GET('/panel/proveedores', { params: { query: { pagina: page, por_pagina: 100 } } }),
    )
    if (result.problem) return { data: null, problem: result.problem }
    data.push(...result.data.data)
    last = result.data.meta.last_page
    page += 1
  }

  return { data, problem: null }
}, (data) => data.length === 0)

if (!props.draft) void suppliers.reload()

const page = ref(1)
const orders = useApiData(() => callApi(() =>
  api.GET('/panel/pedidos', { params: { query: { estado: 'confirmado', pagina: page.value, por_pagina: 20 } } }),
))
const lastPage = computed(() => orders.data.value?.meta.last_page ?? 1)
const candidates = computed(() => (orders.data.value?.data ?? []).flatMap((order) =>
  order.lineas.filter((line) => line.tipo === 'botella' && line.estado === 'pendiente').map((line) => ({
    id: line.id,
    perfume: line.perfume ?? 'Botella',
    ml: line.presentacion_ml,
    quantity: line.cantidad,
    customer: order.cliente.nombre ?? 'Cliente',
    order: orderTitle(order),
  })),
))
const visibleLines = computed(() => [
  ...selected.value.filter((line) => !candidates.value.some((candidate) => candidate.id === line.id)),
  ...candidates.value,
])

watch([page, canListOrders], ([, allowed]) => {
  if (allowed) void orders.reload()
}, { immediate: true })

function toggleLine(line: PurchaseLine, checked: boolean): void {
  // Indexed errors refer to the previous selection.
  problem.value = null
  if (checked) {
    selected.value.push(line)
  } else {
    selected.value = selected.value.filter((item) => item.id !== line.id)
    if (!candidates.value.some((candidate) => candidate.id === line.id)) linesHeading.value?.focus()
  }
}

function lineField(lineId: string): string {
  const index = selected.value.findIndex((line) => line.id === lineId)
  return index >= 0 ? `lineas_de_pedido.${index}` : ''
}

async function submit(): Promise<void> {
  if (sending.value) return
  sending.value = true
  problem.value = null
  const lines = selected.value.map((line) => line.id)
  const draft = props.draft
  const body = { lineas_de_pedido: lines, notas: notes.value.trim() || null }
  const outcome = draft
    ? await callApi(() => api.PATCH('/panel/ordenes-de-compra/{orden}', {
      params: { path: { orden: draft.id } },
      body: lines.join(',') === initialLines.map((line) => line.id).join(',') ? { notas: body.notas } : body,
    }))
    : await callApi(() => api.POST('/panel/ordenes-de-compra', { body: { ...body, proveedor_id: supplierId.value } }))
  sending.value = false

  if (outcome.problem) {
    problem.value = outcome.problem
    await nextTick()
    if (form.value && !focusFirstInvalidField(form.value, outcome.problem) && outcome.problem.fieldErrors.lineas_de_pedido) {
      linesHeading.value?.focus()
    }
    return
  }

  emit('saved', outcome.data.data)
}
</script>

<template>
  <form ref="form" class="panel-box panel-section" :aria-labelledby="headingId ?? `${id}-titulo`" novalidate @submit.prevent="submit">
    <h2 v-if="!headingId" :id="`${id}-titulo`">{{ draft ? 'Editar el borrador' : 'Crear una orden de compra' }}</h2>
    <ProblemNotice v-if="problem" :problem="problem" />
    <div class="panel-form">
      <template v-if="!draft">
        <LoadingState v-if="suppliers.loading.value" message="Cargando los proveedores…" />
        <ErrorState v-else-if="suppliers.problem.value" :problem="suppliers.problem.value" @retry="suppliers.reload" />
        <EmptyState v-else-if="suppliers.empty.value" message="Agrega un proveedor para crear una orden.">
          <RouterLink class="button button--secondary" :to="{ name: 'panel-suppliers' }">Ir a Proveedores</RouterLink>
        </EmptyState>
        <div class="form-field panel-form__full">
          <label :for="`${id}-proveedor`">Proveedor</label>
          <select :id="`${id}-proveedor`" v-model="supplierId" name="proveedor_id" required :disabled="sending" v-bind="fieldAttributes(problem, 'proveedor_id')">
            <option value="">Elige un proveedor</option>
            <option v-for="supplier in suppliers.data.value ?? []" :key="supplier.id" :value="supplier.id">
              {{ supplier.nombre }}{{ supplier.activo ? '' : ' (inactivo)' }}
            </option>
          </select>
          <FieldError :problem="problem" field="proveedor_id" />
        </div>
      </template>
      <p v-if="!canListOrders" class="field-hint panel-form__full">Para cambiar las líneas de la orden necesitas acceso a los pedidos.</p>
      <fieldset v-else class="panel-form__full purchase-lines" v-bind="groupAttributes(problem, 'lineas_de_pedido')">
        <legend ref="linesHeading" tabindex="-1">Líneas de pedidos confirmados</legend>
        <FieldError :problem="problem" field="lineas_de_pedido" />
        <p class="field-hint">Selecciona las botellas que quieres incluir en la orden.</p>
        <div v-if="visibleLines.length" class="panel-table" role="region" :aria-labelledby="`${id}-lineas-tabla`" tabindex="0">
          <table>
            <caption :id="`${id}-lineas-tabla`" class="visually-hidden">Botellas para la orden de compra</caption>
            <thead>
              <tr>
                <th scope="col">Perfume</th>
                <th scope="col" class="num">Presentación</th>
                <th scope="col" class="num">Cantidad</th>
                <th scope="col">Cliente</th>
                <th scope="col">Pedido</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="line in visibleLines" :key="line.id">
                <td>
                  <label class="checkbox-field">
                    <input
                      type="checkbox"
                      :value="line.id"
                      :name="lineField(line.id)"
                      :checked="selected.some((item) => item.id === line.id)"
                      :disabled="sending"
                      v-bind="fieldAttributes(problem, lineField(line.id))"
                      @change="toggleLine(line, ($event.target as HTMLInputElement).checked)"
                    />
                    <span>
                      {{ line.perfume }}<span class="visually-hidden">, {{ line.order }}{{ line.customer ? `, ${line.customer}` : '' }}</span>
                    </span>
                  </label>
                  <FieldError v-if="selected.some((item) => item.id === line.id)" :problem="problem" :field="lineField(line.id)" />
                </td>
                <td class="num">{{ line.ml ? `${line.ml} ml` : '—' }}</td>
                <td class="num">{{ line.quantity ?? '—' }}</td>
                <td>{{ line.customer ?? '—' }}</td>
                <td>{{ line.order }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <LoadingState v-if="orders.loading.value" message="Cargando los pedidos confirmados…" />
        <ErrorState v-else-if="orders.problem.value" :problem="orders.problem.value" @retry="orders.reload" />
        <EmptyState v-else-if="candidates.length === 0" message="No hay líneas de botellas pendientes en esta página de pedidos." />
        <p class="results-summary purchase-lines__count" role="status">{{ selected.length === 1 ? '1 línea seleccionada' : `${selected.length} líneas seleccionadas` }}</p>
        <div v-if="lastPage > 1 || page > 1" class="panel-pages">
          <button type="button" class="button--secondary" :aria-disabled="page <= 1 || orders.loading.value" @click="page > 1 && !orders.loading.value && page--">Pedidos anteriores</button>
          <span role="status">Página {{ page }} de {{ lastPage }}</span>
          <button type="button" class="button--secondary" :aria-disabled="page >= lastPage || orders.loading.value" @click="page < lastPage && !orders.loading.value && page++">Pedidos siguientes</button>
        </div>
      </fieldset>
      <div class="form-field panel-form__full">
        <label :for="`${id}-notas`">Notas (opcional)</label>
        <textarea :id="`${id}-notas`" v-model="notes" name="notas" rows="3" :readonly="sending" v-bind="fieldAttributes(problem, 'notas')" />
        <FieldError :problem="problem" field="notas" />
      </div>
    </div>
    <div class="form-actions">
      <button v-if="draft || suppliers.data.value?.length" type="submit" :aria-disabled="sending ? 'true' : undefined">
        {{ sending ? 'Guardando…' : draft ? 'Guardar el borrador' : 'Crear la orden' }}
      </button>
      <button v-if="draft" type="button" class="button--secondary" :disabled="sending" @click="emit('cancel')">Cancelar la edición</button>
    </div>
  </form>
</template>

<style scoped>
.purchase-lines {
  min-inline-size: 0;
}

.purchase-lines .panel-table {
  margin-block-start: 0.75rem;
}

.purchase-lines table {
  min-width: 36rem;
}

.purchase-lines :is(th, td) {
  padding: 0.5rem 0.75rem;
}

.purchase-lines td {
  overflow-wrap: break-word;
}

.purchase-lines__count {
  margin-block-start: 0.75rem;
}
</style>

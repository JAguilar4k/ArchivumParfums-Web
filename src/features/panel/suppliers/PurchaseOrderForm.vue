<script setup lang="ts">
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue'
import { RouterLink } from 'vue-router'

import { api } from '@/api/client'
import { callApi, fieldAttributes, focusFirstInvalidField, groupAttributes, type ApiProblem } from '@/api/problem'
import type { components } from '@/api/schema'
import { orderTitle } from '@/features/orders/order'
import EmptyState from '@/shared/EmptyState.vue'
import ErrorState from '@/shared/ErrorState.vue'
import FieldError from '@/shared/FieldError.vue'
import LoadingState from '@/shared/LoadingState.vue'
import ProblemNotice from '@/shared/ProblemNotice.vue'
import { useApiData } from '@/shared/useApiData'
import type { PurchaseOrder } from './purchaseOrder'

const props = defineProps<{ draft?: PurchaseOrder }>()
const emit = defineEmits<{ saved: [order: PurchaseOrder]; cancel: [] }>()

const id = useId()
const form = useTemplateRef<HTMLFormElement>('form')
const linesHeading = useTemplateRef<HTMLElement>('linesHeading')
const supplierId = ref('')
const notes = ref(props.draft?.notas ?? '')
const initialLines = props.draft?.lineas.flatMap((line) => line.lineas_de_pedido.map((id, index) => ({
  id,
  label: `${line.perfume}, ${line.ml} ml · Línea vinculada ${index + 1}`,
}))) ?? []
const selected = ref([...initialLines])
const problem = ref<ApiProblem | null>(null)
const sending = ref(false)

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
    label: `${line.perfume ?? 'Botella'}${line.presentacion_ml ? `, ${line.presentacion_ml} ml` : ''} × ${line.cantidad} · ${order.cliente.nombre ?? 'Cliente'} · ${orderTitle(order)}`,
  })),
))
const visibleLines = computed(() => [
  ...selected.value.filter((line) => !candidates.value.some((candidate) => candidate.id === line.id)),
  ...candidates.value,
])

watch(page, orders.reload, { immediate: true })

function toggleLine(line: (typeof initialLines)[number], checked: boolean): void {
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
  <form ref="form" class="panel-box panel-section" :aria-labelledby="`${id}-titulo`" novalidate @submit.prevent="submit">
    <h2 :id="`${id}-titulo`">{{ draft ? 'Editar el borrador' : 'Crear una orden de compra' }}</h2>
    <ProblemNotice v-if="problem" :problem="problem" />
    <div class="panel-form">
      <template v-if="!draft">
        <LoadingState v-if="suppliers.loading.value" message="Cargando los proveedores…" />
        <ErrorState v-else-if="suppliers.problem.value" :problem="suppliers.problem.value" @retry="suppliers.reload" />
        <EmptyState v-else-if="suppliers.empty.value" message="Agrega un proveedor para crear una orden.">
          <RouterLink class="button button--secondary" :to="{ name: 'panel-suppliers' }">Ir a Proveedores</RouterLink>
        </EmptyState>
        <div v-else class="form-field panel-form__full">
          <label :for="`${id}-proveedor`">Proveedor</label>
          <select :id="`${id}-proveedor`" v-model="supplierId" name="proveedor_id" required :disabled="sending" v-bind="fieldAttributes(problem, 'proveedor_id')">
            <option value="">Elige un proveedor</option>
            <option v-for="supplier in suppliers.data.value" :key="supplier.id" :value="supplier.id">
              {{ supplier.nombre }}{{ supplier.activo ? '' : ' (inactivo)' }}
            </option>
          </select>
          <FieldError :problem="problem" field="proveedor_id" />
        </div>
      </template>
      <fieldset class="panel-form__full purchase-lines" v-bind="groupAttributes(problem, 'lineas_de_pedido')">
        <legend ref="linesHeading" tabindex="-1">Líneas de pedidos confirmados</legend>
        <FieldError :problem="problem" field="lineas_de_pedido" />
        <p class="field-hint">Selecciona las botellas que quieres incluir en la orden.</p>
        <p class="results-summary" role="status">{{ selected.length === 1 ? '1 línea seleccionada' : `${selected.length} líneas seleccionadas` }}</p>
        <div v-for="line in visibleLines" :key="line.id">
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
            {{ line.label }}
          </label>
          <FieldError v-if="selected.some((item) => item.id === line.id)" :problem="problem" :field="lineField(line.id)" />
        </div>
        <LoadingState v-if="orders.loading.value" message="Cargando los pedidos confirmados…" />
        <ErrorState v-else-if="orders.problem.value" :problem="orders.problem.value" @retry="orders.reload" />
        <EmptyState v-else-if="candidates.length === 0" message="No hay líneas de botellas pendientes en esta página de pedidos." />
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

.purchase-lines label {
  overflow-wrap: anywhere;
}
</style>

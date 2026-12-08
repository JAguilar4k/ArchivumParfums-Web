<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useRoute } from 'vue-router'

import { api } from '@/api/client'
import { callApi, fieldAttributes, focusFirstInvalidField, type ApiProblem } from '@/api/problem'
import type { components } from '@/api/schema'
import AddButton from '@/shared/AddButton.vue'
import EmptyState from '@/shared/EmptyState.vue'
import ErrorState from '@/shared/ErrorState.vue'
import FieldError from '@/shared/FieldError.vue'
import LoadingState from '@/shared/LoadingState.vue'
import { formatColones } from '@/shared/money'
import ProblemNotice from '@/shared/ProblemNotice.vue'
import SideDrawer from '@/shared/SideDrawer.vue'
import { useApiData } from '@/shared/useApiData'
import ConfirmAction from '../ConfirmAction.vue'
import PanelPages from '../PanelPages.vue'
import { pageFromQuery } from '../query'

type Supplier = components['schemas']['SupplierResource']

const route = useRoute()
const page = computed(() => pageFromQuery(route.query.pagina))
const suppliers = useApiData(
  () => callApi(() => api.GET('/panel/proveedores', { params: { query: { pagina: page.value, por_pagina: 20 } } })),
  (result) => result.data.length === 0,
)
const meta = computed(() => suppliers.data.value?.meta)
const heading = useTemplateRef<HTMLElement>('heading')
const form = useTemplateRef<HTMLFormElement>('form')
const editing = ref<Supplier | null>(null)
const fields = ref({
  nombre: '', contacto: '', telefono: '', correo: '', dias_de_entrega: 21 as number | '', notas: '',
})
const contactFields = [
  { name: 'contacto', label: 'Persona de contacto', type: 'text' },
  { name: 'telefono', label: 'Teléfono', type: 'tel' },
  { name: 'correo', label: 'Correo', type: 'email' },
] as const
const sending = ref(false)
const problem = ref<ApiProblem | null>(null)
const notice = ref('')
const addLabel = 'Agregar un proveedor'
const addButton = useTemplateRef<InstanceType<typeof AddButton>>('addButton')
const drawerOpen = ref(false)

function edit(supplier: Supplier | null): void {
  if (sending.value) return

  editing.value = supplier
  fields.value = {
    nombre: supplier?.nombre ?? '',
    contacto: supplier?.contacto ?? '',
    telefono: supplier?.telefono ?? '',
    correo: supplier?.correo ?? '',
    dias_de_entrega: supplier?.dias_de_entrega ?? 21,
    notas: supplier?.notas ?? '',
  }
  problem.value = null
  drawerOpen.value = true
}

async function submit(): Promise<void> {
  if (sending.value) return

  const current = editing.value
  const values = fields.value
  if (values.dias_de_entrega === '') return

  const body: components['schemas']['StoreSupplier'] = {
    nombre: values.nombre.trim(),
    contacto: values.contacto.trim() || null,
    telefono: values.telefono.trim() || null,
    correo: values.correo.trim() || null,
    dias_de_entrega: values.dias_de_entrega,
    notas: values.notas.trim() || null,
  }

  sending.value = true
  problem.value = null
  notice.value = ''
  const result = current
    ? await callApi(() => api.PATCH('/panel/proveedores/{proveedor}', { params: { path: { proveedor: current.id } }, body }))
    : await callApi(() => api.POST('/panel/proveedores', { body }))
  sending.value = false

  if (result.problem) {
    problem.value = result.problem
    await nextTick()
    if (form.value) focusFirstInvalidField(form.value, result.problem)
    return
  }

  drawerOpen.value = false
  await suppliers.reload()
  notice.value = current ? 'Se guardó el proveedor.' : 'Se agregó el proveedor.'
}

function toggle(supplier: Supplier) {
  return callApi(() => api.PATCH('/panel/proveedores/{proveedor}', {
    params: { path: { proveedor: supplier.id } },
    body: { activo: !supplier.activo },
  }))
}

async function updated(message: string): Promise<void> {
  await suppliers.reload()
  notice.value = message
  await nextTick()
  heading.value?.focus()
}

watch(page, async (_, previous) => {
  await suppliers.reload()
  if (previous === undefined) return

  notice.value = meta.value ? `Página ${meta.value.current_page} de ${meta.value.last_page}.` : ''
  await nextTick()
  heading.value?.focus()
}, { immediate: true })
</script>

<template>
  <div>
    <div class="panel-head">
      <div>
        <p class="panel-head__eyebrow">Compras</p>
        <h1 ref="heading" tabindex="-1">Proveedores</h1>
        <p class="panel-head__lead">Consulta y actualiza los datos de los proveedores de la tienda.</p>
      </div>
    </div>
    <p class="results-summary status-message" role="status">{{ notice }}</p>

    <div v-if="suppliers.problem.value?.kind !== 'forbidden'" class="panel-table-heading">
      <h2 id="proveedores-tabla">Proveedores de la tienda</h2>
      <AddButton ref="addButton" :label="addLabel" @click="edit(null)" />
    </div>
    <LoadingState v-if="suppliers.loading.value" message="Cargando los proveedores…" />
    <ErrorState v-else-if="suppliers.problem.value" :problem="suppliers.problem.value" @retry="suppliers.reload" />
    <template v-else-if="suppliers.data.value && meta">
      <EmptyState v-if="suppliers.empty.value" message="No hay proveedores en esta página.">
        <button type="button" aria-haspopup="dialog" @click="edit(null)">{{ addLabel }}</button>
      </EmptyState>
      <div v-else class="panel-table" role="region" aria-labelledby="proveedores-tabla" tabindex="0">
        <table aria-labelledby="proveedores-tabla">
          <thead>
            <tr>
              <th scope="col">Proveedor</th>
              <th scope="col">Estado</th>
              <th scope="col" class="num">Días de entrega</th>
              <th scope="col" class="num">Órdenes por llegar</th>
              <th scope="col" class="num">Pagado</th>
              <th scope="col" class="num">Por pagar</th>
              <th scope="col"><span class="visually-hidden">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="supplier in suppliers.data.value.data" :key="supplier.id">
              <td :id="`proveedor-${supplier.id}`">
                <b>{{ supplier.nombre }}</b>
                <small v-if="supplier.contacto">{{ supplier.contacto }}</small>
                <small v-if="supplier.telefono">{{ supplier.telefono }}</small>
                <small v-if="supplier.correo">{{ supplier.correo }}</small>
              </td>
              <td>
                <span class="panel-state" :class="supplier.activo ? 'panel-state--ok' : 'panel-state--off'">
                  {{ supplier.activo ? 'Activo' : 'Inactivo' }}
                </span>
              </td>
              <td class="num">{{ supplier.dias_de_entrega }}</td>
              <td class="num">{{ supplier.por_llegar }}</td>
              <td class="num">{{ formatColones(supplier.pagado) }}</td>
              <td class="num">{{ formatColones(supplier.por_pagar) }}</td>
              <td>
                <div class="panel-table__actions">
                  <button type="button" class="button--secondary" :aria-describedby="`proveedor-${supplier.id}`" :disabled="sending" @click="edit(supplier)">Editar</button>
                  <ConfirmAction
                    :label="supplier.activo ? 'Desactivar' : 'Activar'"
                    :question="`¿${supplier.activo ? 'Desactivar' : 'Activar'} a «${supplier.nombre}»?`"
                    :confirm-label="supplier.activo ? 'Sí, desactivar' : 'Sí, activar'"
                    :described-by="`proveedor-${supplier.id}`"
                    :run="() => toggle(supplier)"
                    secondary
                    @done="({ data }) => updated(data.activo ? 'Se activó el proveedor.' : 'Se desactivó el proveedor.')"
                  />
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <PanelPages :current="meta.current_page" :last="meta.last_page" label="Páginas de proveedores" />
    </template>

    <SideDrawer
      v-model:open="drawerOpen"
      class="panel-form-drawer"
      :trigger="addButton?.button"
      scroll-to-trigger
      :title="editing ? `Editar a ${editing.nombre}` : addLabel"
      heading-id="proveedor-form-titulo"
      initial-focus="#proveedor-nombre"
    >
      <form ref="form" class="panel-box" aria-labelledby="proveedor-form-titulo" @submit.prevent="submit">
        <ProblemNotice v-if="problem" :problem="problem" />
        <div class="panel-form">
          <div class="form-field">
            <label for="proveedor-nombre">Nombre</label>
            <input id="proveedor-nombre" v-model="fields.nombre" name="nombre" autocomplete="off" required :readonly="sending" v-bind="fieldAttributes(problem, 'nombre')" />
            <FieldError :problem="problem" field="nombre" />
          </div>
          <div v-for="field in contactFields" :key="field.name" class="form-field">
            <label :for="`proveedor-${field.name}`">{{ field.label }} (opcional)</label>
            <input :id="`proveedor-${field.name}`" v-model="fields[field.name]" :name="field.name" :type="field.type" autocomplete="off" :readonly="sending" v-bind="fieldAttributes(problem, field.name)" />
            <FieldError :problem="problem" :field="field.name" />
          </div>
          <div class="form-field">
            <label for="proveedor-dias">Días de entrega</label>
            <input id="proveedor-dias" v-model="fields.dias_de_entrega" name="dias_de_entrega" type="number" min="0" required :readonly="sending" v-bind="fieldAttributes(problem, 'dias_de_entrega')" />
            <FieldError :problem="problem" field="dias_de_entrega" />
          </div>
          <div class="form-field panel-form__full">
            <label for="proveedor-notas">Notas (opcional)</label>
            <textarea id="proveedor-notas" v-model="fields.notas" name="notas" rows="3" :readonly="sending" v-bind="fieldAttributes(problem, 'notas')" />
            <FieldError :problem="problem" field="notas" />
          </div>
        </div>
        <div class="form-actions">
          <button type="submit" :aria-disabled="sending ? 'true' : undefined">{{ sending ? 'Guardando…' : editing ? 'Guardar el proveedor' : 'Agregar el proveedor' }}</button>
          <button v-if="editing" type="button" class="button--secondary" :disabled="sending" @click="drawerOpen = false">Cancelar la edición</button>
        </div>
      </form>
    </SideDrawer>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, reactive, ref, useTemplateRef, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'

import { api } from '@/api/client'
import { callApi, fieldAttributes, focusFirstInvalidField, type ApiProblem } from '@/api/problem'
import EmptyState from '@/shared/EmptyState.vue'
import ErrorState from '@/shared/ErrorState.vue'
import FieldError from '@/shared/FieldError.vue'
import LoadingState from '@/shared/LoadingState.vue'
import ProblemNotice from '@/shared/ProblemNotice.vue'
import { useApiData } from '@/shared/useApiData'
import PanelPages from '../PanelPages.vue'
import { pageFromQuery } from '../query'
import { COLUMNS, csvHeaders, formatImportDate, IMPORT_STATES, sheetError } from './sheet'

/**
 * "Importar catálogo" (#18): the owner sends the sheet of a supplier and says which column is which, and
 * `POST /panel/importaciones` answers a preview that changes nothing yet. Below, the imports of the store. The headers
 * of a CSV are offered as the columns; those of an Excel sheet are written by hand.
 */
const route = useRoute()
const router = useRouter()
const page = computed(() => pageFromQuery(route.query.pagina))
const heading = useTemplateRef<HTMLElement>('heading')
const form = useTemplateRef<HTMLFormElement>('form')
const input = useTemplateRef<HTMLInputElement>('input')
const supplier = ref('')
const columns = reactive<Record<string, string>>(Object.fromEntries(COLUMNS.map(({ field, label }) => [field, label])))
const headers = ref<string[]>([])
const problem = ref<ApiProblem | null>(null)
const sending = ref(false)

const suppliers = useApiData(
  () => callApi(() => api.GET('/panel/proveedores', { params: { query: { por_pagina: 100 } } })),
  (result) => result.data.length === 0,
)
const imports = useApiData(
  () => callApi(() => api.GET('/panel/importaciones', { params: { query: { pagina: page.value, por_pagina: 20 } } })),
  (result) => result.data.length === 0,
)
const meta = computed(() => imports.data.value?.meta ?? null)

void suppliers.reload()

function localProblem(field: string, message: string): ApiProblem {
  return { kind: 'validation', status: null, type: null, message, fieldErrors: { [field]: [message] }, requestId: null, retryAfterSeconds: null }
}

function chosen(): File | null {
  return input.value?.files?.[0] ?? null
}

/** What stops the form before it is sent, or null. */
function problemBeforeSending(): ApiProblem | null {
  if (!supplier.value) return localProblem('proveedor_id', 'Elige el proveedor de la hoja.')

  const file = chosen()

  if (!file) return localProblem('archivo', 'Elige el archivo antes de subirlo.')

  const error = sheetError(file)

  return error ? localProblem('archivo', error) : null
}

async function choose(): Promise<void> {
  problem.value = null
  headers.value = []
  const file = chosen()

  if (!file) return

  const error = sheetError(file)

  if (error) {
    problem.value = localProblem('archivo', error)

    return
  }

  headers.value = await csvHeaders(file)

  for (const { field } of COLUMNS) {
    columns[field] = headers.value.find((header) => header.toLowerCase() === field) ?? columns[field] ?? ''
  }
}

async function submit(): Promise<void> {
  if (sending.value) return

  problem.value = problemBeforeSending()
  const file = chosen()

  if (!problem.value && file) {
    const body = new FormData()
    body.append('proveedor_id', supplier.value)
    body.append('archivo', file)

    for (const { field } of COLUMNS) {
      body.append(`columnas[${field}]`, columns[field] ?? '')
    }

    sending.value = true
    const outcome = await callApi(() =>
      api.POST('/panel/importaciones', {
        // The body of the contract only says what the form sends; FormData carries it.
        body: { proveedor_id: '', archivo: '', columnas: { marca: '', nombre: '', ml: '', costo: '' } },
        bodySerializer: () => body,
      }),
    )
    sending.value = false

    if (outcome.data) {
      await router.push({ name: 'panel-catalog-import', params: { importacion: outcome.data.data.id } })

      return
    }

    problem.value = outcome.problem
  }

  await nextTick()

  if (form.value && problem.value) {
    focusFirstInvalidField(form.value, problem.value)
  }
}

watch(page, async (_, previous) => {
  await imports.reload()

  if (previous !== undefined) {
    await nextTick()
    heading.value?.focus()
  }
}, { immediate: true })
</script>

<template>
  <div>
    <div class="panel-head">
      <div>
        <p class="panel-head__eyebrow">Catálogo</p>
        <h1 ref="heading" tabindex="-1">Importar catálogo</h1>
        <p class="panel-head__lead">
          Sube la hoja de tu proveedor. Primero ves qué cambiaría y qué filas tienen errores; nada se guarda hasta que confirmes.
        </p>
      </div>
    </div>

    <LoadingState v-if="suppliers.loading.value" message="Cargando los proveedores…" />
    <ErrorState v-else-if="suppliers.problem.value" :problem="suppliers.problem.value" @retry="suppliers.reload" />
    <EmptyState v-else-if="suppliers.empty.value" message="Todavía no hay proveedores en la tienda: registra uno para importar su hoja." />
    <form
      v-else-if="suppliers.data.value"
      ref="form"
      class="panel-box"
      aria-labelledby="importar-titulo"
      novalidate
      @submit.prevent="submit"
    >
      <h2 id="importar-titulo">Subir una hoja</h2>
      <ProblemNotice v-if="problem && problem.kind !== 'validation'" :problem="problem" />
      <div class="form-field">
        <label for="importar-proveedor">Proveedor</label>
        <select id="importar-proveedor" v-model="supplier" name="proveedor_id" required v-bind="fieldAttributes(problem, 'proveedor_id')">
          <option value="" disabled>Elige un proveedor</option>
          <option v-for="item in suppliers.data.value.data" :key="item.id" :value="item.id">{{ item.nombre }}</option>
        </select>
        <FieldError :problem="problem" field="proveedor_id" />
      </div>
      <div class="form-field">
        <label for="importar-archivo">Archivo</label>
        <p id="pista-importar-archivo" class="field-hint">Una hoja CSV o XLSX de hasta 5 MB, con los encabezados en la primera fila.</p>
        <input
          id="importar-archivo"
          ref="input"
          name="archivo"
          type="file"
          accept=".csv,.xlsx"
          required
          v-bind="fieldAttributes(problem, 'archivo', 'pista-importar-archivo')"
          @change="choose"
        />
        <FieldError :problem="problem" field="archivo" />
      </div>
      <fieldset class="catalog-import__columns">
        <legend>Columnas de la hoja</legend>
        <p id="pista-importar-columnas" class="field-hint">Escribe el encabezado de cada columna tal como está en la hoja.</p>
        <div v-for="{ field, label } in COLUMNS" :key="field" class="form-field">
          <label :for="`importar-${field}`">{{ label }}</label>
          <input
            :id="`importar-${field}`"
            v-model="columns[field]"
            :name="`columnas.${field}`"
            type="text"
            list="importar-encabezados"
            autocomplete="off"
            required
            v-bind="fieldAttributes(problem, `columnas.${field}`, 'pista-importar-columnas')"
          />
          <FieldError :problem="problem" :field="`columnas.${field}`" />
        </div>
        <datalist id="importar-encabezados">
          <option v-for="header in headers" :key="header" :value="header" />
        </datalist>
      </fieldset>
      <div class="form-actions">
        <button type="submit" :aria-disabled="sending ? 'true' : undefined">
          {{ sending ? 'Subiendo…' : 'Ver qué cambiaría' }}
        </button>
      </div>
    </form>

    <section class="panel-section" aria-labelledby="importaciones-titulo">
      <h2 id="importaciones-titulo">Importaciones</h2>
      <LoadingState v-if="imports.loading.value" message="Cargando las importaciones…" />
      <ErrorState v-else-if="imports.problem.value" :problem="imports.problem.value" @retry="imports.reload" />
      <EmptyState v-else-if="imports.empty.value" message="Todavía no hay importaciones." />
      <template v-else-if="imports.data.value && meta">
        <div class="panel-table" role="region" aria-label="Tabla de importaciones" tabindex="0">
          <table>
            <thead>
              <tr>
                <th scope="col">Fecha</th>
                <th scope="col">Proveedor</th>
                <th scope="col">Estado</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in imports.data.value.data" :key="item.id">
                <td>
                  <RouterLink :to="{ name: 'panel-catalog-import', params: { importacion: item.id } }">
                    <time :datetime="item.creada_en">{{ formatImportDate(item.creada_en) }}</time>
                  </RouterLink>
                </td>
                <td>{{ item.proveedor.nombre }}</td>
                <td>
                  <span class="panel-state" :class="item.estado === 'confirmed' ? 'panel-state--ok' : 'panel-state--working'">
                    {{ IMPORT_STATES[item.estado] }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <PanelPages :current="meta.current_page" :last="meta.last_page" label="Páginas de las importaciones" />
      </template>
    </section>
  </div>
</template>

<style scoped>
.catalog-import__columns {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr));
  gap: 1rem;
  margin: 0;
  padding: 1rem;
  border: 1px solid var(--color-divider);
}

.catalog-import__columns > .field-hint {
  grid-column: 1 / -1;
}
</style>

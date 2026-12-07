<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'

import { api } from '@/api/client'
import { callApi } from '@/api/problem'
import ErrorState from '@/shared/ErrorState.vue'
import LoadingState from '@/shared/LoadingState.vue'
import { formatColones } from '@/shared/money'
import { useApiData } from '@/shared/useApiData'
import ConfirmAction from '../ConfirmAction.vue'
import { formatImportDate, IMPORT_STATES, rowErrors } from './sheet'

/**
 * The preview of an import (#18), from `GET /panel/importaciones/{importacion}`: what each row of the sheet would
 * create or update, and its errors. The rows with errors are not applied. Once confirmed, it shows what changed.
 */
const route = useRoute()
const id = computed(() => String(route.params.importacion))
const heading = useTemplateRef<HTMLElement>('heading')
const onlyErrors = ref(false)
const notice = ref('')

const preview = useApiData(() =>
  callApi(() => api.GET('/panel/importaciones/{importacion}', { params: { path: { importacion: id.value } } })),
)
const current = computed(() => preview.data.value?.data ?? null)
const rows = computed(() => current.value?.filas ?? [])
const wrongRows = computed(() => rows.value.filter((row) => rowErrors(row).length > 0))
const validCount = computed(() => rows.value.length - wrongRows.value.length)
const shownRows = computed(() => (onlyErrors.value ? wrongRows.value : rows.value))
const question = computed(() => {
  const skipped = wrongRows.value.length

  return `¿Aplicar al catálogo ${countOf(validCount.value)}?${skipped > 0 ? ` ${countOf(skipped)} con errores no se ${skipped === 1 ? 'aplicará' : 'aplicarán'}.` : ''}`
})

const CHANGES = { crear: 'Crear', actualizar: 'Actualizar' } as const

function countOf(count: number): string {
  return count === 1 ? '1 fila' : `${count} filas`
}

function changeLabel(change: 'crear' | 'actualizar' | null): string {
  return change ? CHANGES[change] : '—'
}

function confirm() {
  return callApi(() =>
    api.POST('/panel/importaciones/{importacion}/confirmacion', { params: { path: { importacion: id.value } } }),
  )
}

async function confirmed(): Promise<void> {
  notice.value = 'Se aplicó la importación al catálogo.'
  await preview.reload()
  await nextTick()
  heading.value?.focus()
}

watch(id, () => void preview.reload(), { immediate: true })
</script>

<template>
  <div>
    <div class="panel-head">
      <div>
        <p class="panel-head__eyebrow">Catálogo</p>
        <h1 ref="heading" tabindex="-1">Vista previa de la importación</h1>
        <p v-if="current" class="panel-head__lead">
          {{ current.proveedor.nombre }} · {{ formatImportDate(current.creada_en) }} ·
          <span class="panel-state" :class="current.estado === 'confirmed' ? 'panel-state--ok' : 'panel-state--working'">
            {{ IMPORT_STATES[current.estado] }}
          </span>
        </p>
        <p v-else class="panel-head__lead">Revisa las filas de la hoja antes de confirmar la importación.</p>
      </div>
      <div class="panel-head__actions">
        <RouterLink :to="{ name: 'panel-catalog-imports' }" class="button button--secondary">Volver a las importaciones</RouterLink>
      </div>
    </div>

    <!-- Always in the page, so screen readers announce the confirmation. -->
    <p class="results-summary" role="status">{{ notice }}</p>

    <LoadingState v-if="preview.loading.value" message="Cargando la vista previa…" />
    <ErrorState v-else-if="preview.problem.value" :problem="preview.problem.value" @retry="preview.reload" />
    <template v-else-if="current">
      <section v-if="current.estadisticas" class="panel-box" aria-labelledby="importacion-resultado">
        <h2 id="importacion-resultado">Lo que cambió</h2>
        <dl class="facts">
          <div>
            <dt>Perfumes</dt>
            <dd>{{ current.estadisticas.perfumes.creados }} creados, {{ current.estadisticas.perfumes.actualizados }} actualizados</dd>
          </div>
          <div>
            <dt>Presentaciones</dt>
            <dd>{{ current.estadisticas.presentaciones.creados }} creadas, {{ current.estadisticas.presentaciones.actualizados }} actualizadas</dd>
          </div>
          <div>
            <dt>Costos</dt>
            <dd>{{ current.estadisticas.costos.creados }} creados, {{ current.estadisticas.costos.actualizados }} actualizados</dd>
          </div>
        </dl>
        <p class="field-hint">Los perfumes nuevos quedan inactivos: actívalos en «Perfumes» cuando estén completos.</p>
      </section>
      <section v-else class="panel-box" aria-labelledby="importacion-confirmar">
        <h2 id="importacion-confirmar">Confirmar</h2>
        <ConfirmAction
          v-if="validCount > 0"
          label="Confirmar la importación"
          :question="question"
          confirm-label="Sí, aplicar al catálogo"
          :run="confirm"
          @done="confirmed"
        />
        <p v-else>Ninguna fila se puede aplicar. Corrige la hoja o las columnas y súbela de nuevo.</p>
      </section>

      <section class="panel-section" aria-labelledby="importacion-filas">
        <h2 id="importacion-filas">Filas de la hoja</h2>
        <p class="panel-section__intro">{{ countOf(validCount) }} sin errores y {{ countOf(wrongRows.length) }} con errores.</p>
        <label v-if="wrongRows.length > 0" class="checkbox-field">
          <input id="solo-errores" v-model="onlyErrors" type="checkbox" />
          Mostrar solo las filas con errores
        </label>
        <div class="panel-table" role="region" aria-label="Tabla de filas de la hoja" tabindex="0">
          <table>
            <thead>
              <tr>
                <th scope="col" class="num">Fila</th>
                <th scope="col">Perfume</th>
                <th scope="col" class="num">ml</th>
                <th scope="col" class="num">Costo</th>
                <th scope="col">Cambio en el perfume</th>
                <th scope="col">Cambio en la presentación</th>
                <th scope="col">Cambio en el costo</th>
                <th scope="col">Errores</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in shownRows" :key="row.fila">
                <td class="num">{{ row.fila }}</td>
                <td>{{ row.nombre ?? '—' }}<small>{{ row.marca ?? '—' }}</small></td>
                <td class="num">{{ row.ml ?? '—' }}</td>
                <td class="num">{{ row.costo === null ? '—' : formatColones(row.costo) }}</td>
                <td>{{ changeLabel(row.perfume) }}</td>
                <td>{{ changeLabel(row.presentacion) }}</td>
                <td>{{ changeLabel(row.costo_proveedor) }}</td>
                <td>{{ rowErrors(row).join(' ') || 'Ninguno' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </div>
</template>

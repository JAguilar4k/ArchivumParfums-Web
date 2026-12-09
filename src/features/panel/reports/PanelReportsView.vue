<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { api } from '@/api/client'
import { callApi, fieldAttributes, focusFirstInvalidField, type ApiProblem } from '@/api/problem'
import { todayIn } from '@/features/appointments/time'
import { useSessionStore } from '@/features/session/store'
import { perfumeName } from '@/features/storefront/perfumeName'
import { loadProfile } from '@/features/storefront/publicStore'
import EmptyState from '@/shared/EmptyState.vue'
import ErrorState from '@/shared/ErrorState.vue'
import FieldError from '@/shared/FieldError.vue'
import LoadingState from '@/shared/LoadingState.vue'
import MlAmount from '@/shared/MlAmount.vue'
import { formatColones } from '@/shared/money'
import { useApiData } from '@/shared/useApiData'
import { textFromQuery } from '../query'
import { addDays } from '../settings/storeTime'

const route = useRoute()
const router = useRouter()
const session = useSessionStore()
const form = useTemplateRef<HTMLFormElement>('form')

const timeZone = useApiData(async () => {
  if (session.can('business:configure')) {
    const result = await callApi(() => api.GET('/panel/tienda'))
    if (result.problem) return result
    return { data: result.data.data.zona_horaria, problem: null }
  }

  const slug = session.account?.tienda?.slug
  const result = slug ? await loadProfile(slug) : null
  return { data: result?.data?.data.zona_horaria ?? 'America/Costa_Rica', problem: null }
})
const queryFrom = computed(() => textFromQuery(route.query.desde))
const queryUntil = computed(() => textFromQuery(route.query.hasta))
const needsTimeZone = computed(() => !queryFrom.value || !queryUntil.value)

watch(needsTimeZone, (needed) => {
  if (needed && !timeZone.data.value && !timeZone.loading.value) void timeZone.reload()
}, { immediate: true })

const today = computed(() => timeZone.data.value ? todayIn(timeZone.data.value) : '')
const from = computed(() => queryFrom.value || (today.value ? addDays(today.value, -29) : ''))
const until = computed(() => queryUntil.value || today.value)
const order = computed(() => route.query.orden === 'decants' ? 'decants' : 'botellas')
const limit = computed(() => {
  const value = Number(textFromQuery(route.query.limite) || 10)

  return Number.isFinite(value) ? value : 10
})

const revenue = useApiData(() => callApi(() => api.GET('/panel/reportes/ingresos', {
  params: { query: { desde: from.value, hasta: until.value } },
})))
const bestSellers = useApiData(
  () => callApi(() => api.GET('/panel/reportes/mas-vendidos', {
    params: { query: { desde: from.value, hasta: until.value, orden: order.value, limite: limit.value } },
  })),
  (result) => result.data.length === 0,
)

const filterFrom = ref('')
const filterUntil = ref('')
const filterOrder = ref('')
const filterLimit = ref<number | string>('')

watch([from, until, order, limit], () => {
  filterFrom.value = from.value
  filterUntil.value = until.value
  filterOrder.value = order.value
  filterLimit.value = limit.value
}, { immediate: true })

watch([from, until], ([start, end]) => {
  if (start && end) void revenue.reload()
}, { immediate: true })

watch([from, until, order, limit], ([start, end]) => {
  if (start && end) void bestSellers.reload()
}, { immediate: true })

function applyFilter(): void {
  void router.push({
    name: 'panel-reports',
    query: {
      desde: filterFrom.value,
      hasta: filterUntil.value,
      orden: filterOrder.value,
      limite: filterLimit.value === '' ? undefined : String(filterLimit.value),
    },
  })
}

const validation = computed<ApiProblem | null>(() => {
  const incomeProblem = revenue.problem.value?.kind === 'validation' ? revenue.problem.value : null
  const salesProblem = bestSellers.problem.value?.kind === 'validation' ? bestSellers.problem.value : null

  if (!incomeProblem || !salesProblem) return incomeProblem ?? salesProblem

  const fieldErrors = { ...incomeProblem.fieldErrors }
  for (const [field, messages] of Object.entries(salesProblem.fieldErrors)) {
    fieldErrors[field] = [...new Set([...(fieldErrors[field] ?? []), ...messages])]
  }

  return { ...incomeProblem, fieldErrors }
})

watch([validation, revenue.loading, bestSellers.loading], ([problem, loadingRevenue, loadingSales]) => {
  if (problem && !loadingRevenue && !loadingSales && form.value?.contains(document.activeElement)) {
    focusFirstInvalidField(form.value, problem)
  }
}, { flush: 'post' })

const totals = computed(() => revenue.data.value?.data)
const gatewayNames: Record<string, string> = { onvo: 'ONVO', paypal: 'PayPal', manual: 'Manual' }
</script>

<template>
  <div>
    <div class="panel-head">
      <div>
        <p class="panel-head__eyebrow">Ventas</p>
        <h1>Reportes</h1>
        <p class="panel-head__lead">Consulta los ingresos y los perfumes más vendidos en el período que elijas.</p>
      </div>
    </div>

    <LoadingState v-if="needsTimeZone && timeZone.loading.value" message="Cargando la zona horaria de la tienda…" />
    <ErrorState v-else-if="needsTimeZone && timeZone.problem.value" :problem="timeZone.problem.value" @retry="timeZone.reload" />

    <template v-else>
      <form ref="form" class="panel-toolbar" aria-label="Filtrar los reportes" @submit.prevent="applyFilter">
        <div class="form-field">
          <label for="reportes-desde">Desde el día</label>
          <input id="reportes-desde" v-model="filterFrom" type="date" name="desde" required v-bind="fieldAttributes(validation, 'desde')" />
          <FieldError :problem="validation" field="desde" />
        </div>
        <div class="form-field">
          <label for="reportes-hasta">Hasta el día</label>
          <input id="reportes-hasta" v-model="filterUntil" type="date" name="hasta" required v-bind="fieldAttributes(validation, 'hasta')" />
          <FieldError :problem="validation" field="hasta" />
        </div>
        <div class="form-field">
          <label for="reportes-orden">Orden de los más vendidos</label>
          <select id="reportes-orden" v-model="filterOrder" name="orden" v-bind="fieldAttributes(validation, 'orden')">
            <option value="botellas">Por botellas</option>
            <option value="decants">Por decants</option>
          </select>
          <FieldError :problem="validation" field="orden" />
        </div>
        <div class="form-field">
          <label for="reportes-limite">Cantidad de perfumes</label>
          <input id="reportes-limite" v-model="filterLimit" type="number" name="limite" min="1" max="50" v-bind="fieldAttributes(validation, 'limite')" />
          <FieldError :problem="validation" field="limite" />
        </div>
        <button type="submit" class="button--secondary">Ver los reportes</button>
      </form>

      <section class="panel-section" aria-labelledby="reportes-ingresos">
        <h2 id="reportes-ingresos">Ingresos</h2>
        <p class="visually-hidden" role="status">
          {{ !revenue.loading.value && totals?.pasarelas.length ? 'Se actualizaron los ingresos del período.' : '' }}
        </p>
        <LoadingState v-if="revenue.loading.value" message="Cargando los ingresos…" />
        <ErrorState v-else-if="revenue.problem.value" :problem="revenue.problem.value" @retry="revenue.reload" />
        <template v-else-if="totals">
          <div class="panel-table" role="region" tabindex="0" aria-label="Totales y desglose de cobros">
            <table>
              <caption class="visually-hidden">Ingresos del período</caption>
              <thead>
                <tr>
                  <th scope="col">Pasarela</th>
                  <th scope="col" class="num">Cobrado</th>
                  <th scope="col" class="num">Reembolsado</th>
                  <th scope="col" class="num">Neto</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">Total</th>
                  <td class="num">{{ formatColones(totals.cobrado) }}</td>
                  <td class="num">{{ formatColones(totals.reembolsado) }}</td>
                  <td class="num">{{ formatColones(totals.neto) }}</td>
                </tr>
                <tr v-for="gateway in totals.pasarelas" :key="gateway.pasarela">
                  <th scope="row">{{ gatewayNames[gateway.pasarela] ?? gateway.pasarela }}</th>
                  <td class="num">{{ formatColones(gateway.cobrado) }}</td>
                  <td class="num">{{ formatColones(gateway.reembolsado) }}</td>
                  <td class="num">{{ formatColones(gateway.neto) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <EmptyState v-if="totals.pasarelas.length === 0" role="status" message="No hay cobros ni reembolsos por pasarela en este período." />
        </template>
      </section>

      <section class="panel-section" aria-labelledby="reportes-mas-vendidos">
        <h2 id="reportes-mas-vendidos">Más vendidos</h2>
        <p class="visually-hidden" role="status">
          {{ !bestSellers.loading.value && bestSellers.data.value?.data.length ? 'Se actualizó la lista de perfumes más vendidos.' : '' }}
        </p>
        <LoadingState v-if="bestSellers.loading.value" message="Cargando los perfumes más vendidos…" />
        <ErrorState v-else-if="bestSellers.problem.value" :problem="bestSellers.problem.value" @retry="bestSellers.reload" />
        <EmptyState v-else-if="bestSellers.empty.value" role="status" message="No hay perfumes vendidos en este período." />
        <div v-else-if="bestSellers.data.value" class="panel-table" role="region" tabindex="0" aria-label="Cantidades vendidas por perfume">
          <table>
            <caption class="visually-hidden">Perfumes más vendidos del período</caption>
            <thead>
              <tr>
                <th scope="col">Perfume</th>
                <th scope="col" class="num">Botellas</th>
                <th scope="col" class="num">Decants</th>
                <th scope="col" class="num">Volumen de decants</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in bestSellers.data.value.data" :key="row.perfume.id">
                <th scope="row">{{ perfumeName(row.perfume.marca, row.perfume.nombre) }}</th>
                <td class="num">{{ row.botellas }}</td>
                <td class="num">{{ row.decants }}</td>
                <td class="num"><MlAmount :amount="row.ml_decants" /></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </div>
</template>

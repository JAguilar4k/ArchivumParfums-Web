<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'

import { api } from '@/api/client'
import { callApi, fieldAttributes, type ApiProblem } from '@/api/problem'
import EmptyState from '@/shared/EmptyState.vue'
import ErrorState from '@/shared/ErrorState.vue'
import FieldError from '@/shared/FieldError.vue'
import LoadingState from '@/shared/LoadingState.vue'
import ProblemNotice from '@/shared/ProblemNotice.vue'
import { usePageTitle } from '@/shared/pageChanges'
import { useApiData } from '@/shared/useApiData'
import PanelPages from '../PanelPages.vue'
import { pageFromQuery } from '../query'
import AdjustBottleForm from './AdjustBottleForm.vue'
import { bottleName, movementLabel, type PanelBottle } from './bottle'
import MlBar from './MlBar.vue'

/**
 * A bottle for decants in the panel (#12), from `GET /panel/botellas/{botella}`: its ml, its notes, the adjustment
 * with a reason and the history of its movements from `GET /panel/botellas/{botella}/movimientos`, newest first, with
 * its page in the address.
 */
const route = useRoute()
const router = useRouter()
const bottleId = computed(() => String(route.params.botella))
const page = computed(() => pageFromQuery(route.query.pagina))

const detail = useApiData(() =>
  callApi(() => api.GET('/panel/botellas/{botella}', { params: { path: { botella: bottleId.value } } })),
)
const movements = useApiData(
  () =>
    callApi(() =>
      api.GET('/panel/botellas/{botella}/movimientos', {
        params: { path: { botella: bottleId.value }, query: { pagina: page.value, por_pagina: 20 } },
      }),
    ),
  (result) => result.data.length === 0,
)

const bottle = computed(() => detail.data.value?.data ?? null)
const title = computed(() => (bottle.value ? bottleName(bottle.value) : null))
const meta = computed(() => movements.data.value?.meta ?? null)
const heading = useTemplateRef<HTMLElement>('heading')
const notice = ref('')
const notas = ref('')
const notesProblem = ref<ApiProblem | null>(null)
const savingNotes = ref(false)
const dateTime = new Intl.DateTimeFormat('es-CR', { dateStyle: 'medium', timeStyle: 'short' })

usePageTitle(() => title.value)

watch(bottle, (current) => { notas.value = current?.notas ?? '' })

async function adjusted(next: PanelBottle, ml: number): Promise<void> {
  detail.data.value = { data: next }
  notice.value = `Se ${ml < 0 ? 'restaron' : 'sumaron'} ${Math.abs(ml)} ml. Quedan ${next.ml_disponibles} ml disponibles.`

  if (page.value > 1) {
    await router.replace({ query: {} })
  } else {
    await movements.reload()
  }

  await nextTick()
  heading.value?.focus()
}

async function saveNotes(): Promise<void> {
  if (savingNotes.value) return

  savingNotes.value = true
  notesProblem.value = null
  const outcome = await callApi(() =>
    api.PATCH('/panel/botellas/{botella}', {
      params: { path: { botella: bottleId.value } },
      body: { notas: notas.value.trim() || null },
    }),
  )
  savingNotes.value = false

  if (outcome.problem) {
    notesProblem.value = outcome.problem
    return
  }

  detail.data.value = { data: outcome.data.data }
  notice.value = 'Se guardaron las notas de la botella.'
}

watch(bottleId, () => {
  notice.value = ''
  void detail.reload()
}, { immediate: true })

watch([bottleId, page], () => { void movements.reload() }, { immediate: true })
</script>

<template>
  <div class="panel-bottle">
    <LoadingState v-if="detail.loading.value" message="Cargando la botella…" />
    <ErrorState v-else-if="detail.problem.value" :problem="detail.problem.value" @retry="detail.reload" />
    <template v-else-if="bottle">
      <nav class="breadcrumbs" aria-label="Ubicación">
        <ol>
          <li><RouterLink :to="{ name: 'panel-bottles' }">Botellas para decants</RouterLink></li>
          <li><span aria-current="page">{{ title }}</span></li>
        </ol>
      </nav>
      <div class="panel-head">
        <div>
          <p class="panel-head__eyebrow">Catálogo</p>
          <h1 ref="heading" tabindex="-1">{{ title }}</h1>
          <p class="panel-head__lead">
            {{ bottle.perfume.marca }} · Abierta el {{ dateTime.format(new Date(bottle.abierta_en)) }} ·
            <span class="panel-state" :class="bottle.estado === 'abierta' ? 'panel-state--ok' : 'panel-state--off'">
              {{ bottle.estado === 'abierta' ? 'Abierta' : 'Vacía' }}
            </span>
          </p>
        </div>
      </div>
    </template>
    <!-- Always in the page, so screen readers announce an adjustment. -->
    <p class="results-summary status-message" role="status">{{ notice }}</p>

    <template v-if="!detail.loading.value && !detail.problem.value && bottle">
      <section class="panel-box" aria-labelledby="ml-titulo">
        <h2 id="ml-titulo">Mililitros</h2>
        <dl class="panel-amounts">
          <div><dt>Capacidad</dt><dd>{{ bottle.ml_totales }} ml</dd></div>
          <div><dt>En la botella</dt><dd>{{ bottle.ml_restantes }} ml</dd></div>
          <div><dt>Reservados para pedidos</dt><dd>{{ bottle.ml_reservados }} ml</dd></div>
          <div class="panel-amounts__total"><dt>Disponibles para vender</dt><dd>{{ bottle.ml_disponibles }} ml</dd></div>
        </dl>
        <MlBar :bottle="bottle" />
      </section>

      <div class="panel-columns">
        <AdjustBottleForm :bottle="bottle" @adjusted="adjusted" />
        <form class="panel-box" aria-labelledby="notas-titulo" novalidate @submit.prevent="saveNotes">
          <h2 id="notas-titulo">Notas</h2>
          <ProblemNotice v-if="notesProblem && Object.keys(notesProblem.fieldErrors).length === 0" :problem="notesProblem" />
          <div class="form-field">
            <label for="botella-notas-detalle">Notas de la botella</label>
            <textarea id="botella-notas-detalle" v-model="notas" name="notas" rows="3" v-bind="fieldAttributes(notesProblem, 'notas')" />
            <FieldError :problem="notesProblem" field="notas" />
          </div>
          <div class="form-actions">
            <button type="submit" class="button--secondary" :aria-disabled="savingNotes ? 'true' : undefined">
              {{ savingNotes ? 'Guardando…' : 'Guardar las notas' }}
            </button>
          </div>
        </form>
      </div>

      <section class="panel-section" aria-labelledby="movimientos-titulo">
        <h2 id="movimientos-titulo">Historial de movimientos</h2>
        <LoadingState v-if="movements.loading.value" message="Cargando los movimientos…" />
        <ErrorState v-else-if="movements.problem.value" :problem="movements.problem.value" @retry="movements.reload" />
        <EmptyState v-else-if="movements.empty.value" message="La botella todavía no tiene movimientos." />
        <template v-else-if="movements.data.value && meta">
          <div class="panel-table" role="region" aria-labelledby="movimientos-tabla" tabindex="0">
            <table>
              <caption id="movimientos-tabla">Movimientos, página {{ meta.current_page }} de {{ meta.last_page }}</caption>
              <thead>
                <tr>
                  <th scope="col">Fecha</th>
                  <th scope="col">Movimiento</th>
                  <th scope="col" class="num">Ml</th>
                  <th scope="col">Motivo</th>
                  <th scope="col">Hecho por</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="movement in movements.data.value.data" :key="movement.id">
                  <td>{{ dateTime.format(new Date(movement.fecha)) }}</td>
                  <td>{{ movementLabel(movement.tipo) }}</td>
                  <td class="num">{{ movement.ml > 0 ? `+${movement.ml}` : movement.ml }}</td>
                  <td>{{ movement.motivo ?? '—' }}</td>
                  <td>{{ movement.hecho_por ?? 'El sistema' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <PanelPages :current="meta.current_page" :last="meta.last_page" label="Páginas de los movimientos" />
        </template>
      </section>
    </template>
  </div>
</template>

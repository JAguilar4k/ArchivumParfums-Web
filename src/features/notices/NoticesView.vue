<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'

import { api } from '@/api/client'
import { callApi, type ApiProblem } from '@/api/problem'
import type { components } from '@/api/schema'
import EmptyState from '@/shared/EmptyState.vue'
import ErrorState from '@/shared/ErrorState.vue'
import LoadingState from '@/shared/LoadingState.vue'
import ProblemNotice from '@/shared/ProblemNotice.vue'
import { useApiData } from '@/shared/useApiData'

/**
 * "Mis avisos" (#19), from `GET /cuenta/avisos`: what the stores told the customer, from the newest to the oldest.
 * Opening a notice shows its message, as plain text, and marks it as read. The page and the filter live in the URL
 * (`?pagina=` and `?no_leidos=1`).
 */
type Notice = components['schemas']['CustomerNotice']

const DATE_FORMAT = new Intl.DateTimeFormat('es-CR', { dateStyle: 'long', timeStyle: 'short' })

const route = useRoute()
const onlyUnread = computed(() => route.query.no_leidos === '1')
const page = computed(() => {
  const value = Number(route.query.pagina)

  return Number.isInteger(value) && value > 1 ? value : 1
})

const notices = useApiData(
  () =>
    callApi(() =>
      api.GET('/cuenta/avisos', { params: { query: { pagina: page.value, ...(onlyUnread.value ? { no_leidos: 1 } : {}) } } }),
    ),
  (result) => result.data.length === 0,
)

const meta = computed(() => notices.data.value?.meta ?? null)
const heading = useTemplateRef<HTMLElement>('heading')
const openNotice = ref<string | null>(null)
const problem = ref<ApiProblem | null>(null)
const status = ref('')
const markingAll = ref(false)

/** Shows or hides the message of a notice; the first time, it also marks it as read. */
async function toggle(notice: Notice): Promise<void> {
  openNotice.value = openNotice.value === notice.id ? null : notice.id

  if (openNotice.value === null || notice.leido_en !== null) {
    return
  }

  problem.value = null
  const outcome = await callApi(() =>
    api.POST('/cuenta/avisos/{aviso}/lectura', { params: { path: { aviso: notice.id } } }),
  )

  if (outcome.problem) {
    problem.value = outcome.problem

    return
  }

  const read = outcome.data.data
  const current = notices.data.value

  if (current) {
    notices.data.value = { ...current, data: current.data.map((item) => (item.id === read.id ? read : item)) }
  }
}

async function markAll(): Promise<void> {
  if (markingAll.value) {
    return
  }

  markingAll.value = true
  problem.value = null
  const outcome = await callApi(() => api.POST('/cuenta/avisos/lectura'))
  markingAll.value = false

  if (outcome.problem) {
    problem.value = outcome.problem

    return
  }

  await reloadAndFocus('Marcaste todos los avisos como leídos.')
}

async function reloadAndFocus(message: string): Promise<void> {
  status.value = message
  await notices.reload()
  await nextTick()
  heading.value?.focus()
}

watch([page, onlyUnread], (_current, previous) => {
  openNotice.value = null
  problem.value = null

  if (previous[0] === undefined) {
    void notices.reload()
  } else {
    void reloadAndFocus(`${onlyUnread.value ? 'Avisos sin leer' : 'Todos los avisos'}, página ${page.value}.`)
  }
}, { immediate: true })
</script>

<template>
  <div class="page">
    <h1 ref="heading" tabindex="-1">Mis avisos</h1>
    <!-- Always in the page, so screen readers announce what changed. -->
    <p class="results-summary" role="status">{{ status }}</p>
    <ProblemNotice v-if="problem" :problem="problem" />

    <div class="notices__actions">
      <RouterLink v-if="onlyUnread" :to="{ name: 'notices' }" class="action-link">Ver todos los avisos</RouterLink>
      <RouterLink v-else :to="{ name: 'notices', query: { no_leidos: '1' } }" class="action-link">Ver solo los no leídos</RouterLink>
      <button type="button" class="button--secondary" :aria-disabled="markingAll ? 'true' : undefined" @click="markAll">
        Marcar todos como leídos
      </button>
    </div>

    <LoadingState v-if="notices.loading.value" message="Cargando tus avisos…" />
    <ErrorState v-else-if="notices.problem.value" :problem="notices.problem.value" @retry="notices.reload" />
    <EmptyState v-else-if="notices.empty.value" :message="onlyUnread ? 'No tienes avisos sin leer.' : 'Todavía no tienes avisos.'" />
    <template v-else-if="notices.data.value">
      <ul class="card-list">
        <li v-for="notice in notices.data.value.data" :key="notice.id" class="card">
          <h2>{{ notice.titulo }}</h2>
          <p v-if="notice.leido_en === null" class="notices__unread">Sin leer</p>
          <dl class="facts">
            <div><dt>Tienda</dt><dd>{{ notice.tienda.nombre }}</dd></div>
            <div>
              <dt>Fecha</dt>
              <dd><time :datetime="notice.creado_en">{{ DATE_FORMAT.format(new Date(notice.creado_en)) }}</time></dd>
            </div>
          </dl>
          <p v-show="openNotice === notice.id" :id="`aviso-${notice.id}`" class="notices__message">{{ notice.mensaje }}</p>
          <button
            type="button"
            class="button--secondary"
            :aria-expanded="openNotice === notice.id"
            :aria-controls="`aviso-${notice.id}`"
            :aria-label="`${openNotice === notice.id ? 'Ocultar' : 'Ver'} el aviso: ${notice.titulo}`"
            @click="toggle(notice)"
          >
            {{ openNotice === notice.id ? 'Ocultar' : 'Ver' }} el aviso
          </button>
        </li>
      </ul>
      <nav v-if="meta && meta.last_page > 1" class="pagination" aria-label="Páginas de tus avisos">
        <RouterLink
          v-if="meta.current_page > 1"
          :to="{ name: 'notices', query: { ...route.query, pagina: meta.current_page - 1 } }"
          class="action-link"
        >
          Página anterior
        </RouterLink>
        <span>Página {{ meta.current_page }} de {{ meta.last_page }}</span>
        <RouterLink
          v-if="meta.current_page < meta.last_page"
          :to="{ name: 'notices', query: { ...route.query, pagina: meta.current_page + 1 } }"
          class="action-link"
        >
          Página siguiente
        </RouterLink>
      </nav>
    </template>
  </div>
</template>

<style scoped>
.notices__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-block-end: 1.5rem;
}

.notices__unread {
  font-weight: 700;
}

.notices__message {
  overflow-wrap: break-word;
  white-space: pre-line;
}
</style>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'

import { fieldAttributes, fieldMessages } from '@/api/problem'
import StoreIcon from '@/shared/StoreIcon.vue'
import ErrorState from '@/shared/ErrorState.vue'
import FieldError from '@/shared/FieldError.vue'
import LoadingState from '@/shared/LoadingState.vue'
import { formatColones } from '@/shared/money'
import SideDrawer from '@/shared/SideDrawer.vue'
import { useApiData } from '@/shared/useApiData'
import {
  formFromQuery,
  queryFromForm,
  SHOWCASE_PAGE_SIZES,
  showcaseQuery,
  type FilterForm,
  type SuggestionFilter,
} from './filters'
import { tagLabel } from './labels'
import PerfumeCard from './PerfumeCard.vue'
import { cachedNotes, cachedOccasions, cachedShowcase, loadNotes, loadOccasions, loadShowcase, prefetchShowcase } from './publicStore'
import ShowcaseFilters from './ShowcaseFilters.vue'

const route = useRoute()
const router = useRouter()
const slug = computed(() => String(route.params.tienda))
const compactQuery = window.matchMedia?.('(max-width: 57rem)')
const compact = ref(compactQuery?.matches ?? false)
const filterOpen = ref(false)
const filterButton = useTemplateRef<HTMLButtonElement>('filterButton')
const filterForm = useTemplateRef<InstanceType<typeof ShowcaseFilters>>('filterForm')
const title = useTemplateRef<HTMLElement>('title')
const listTitle = useTemplateRef<HTMLElement>('listTitle')
const searchInput = useTemplateRef<HTMLInputElement>('searchInput')
const focusListAfterLoad = ref(false)
const filterAnnouncement = ref('')
const form = ref(formFromQuery(route.query))
const typedSuggestions = new Set<SuggestionFilter>()
let debounce: ReturnType<typeof setTimeout> | undefined

const panelProps = computed(() => compact.value ? {
  id: 'showcase-filter-drawer',
  class: 'showcase-filter-drawer',
  open: filterOpen.value,
  trigger: filterButton.value,
  headingId: 'showcase-filter-title',
  title: 'Filtros',
  side: 'left',
  closeLabel: 'Cerrar el panel de filtros',
} : {
  class: 'showcase__sidebar',
  'aria-labelledby': 'showcase-filter-title',
})

const query = computed(() => showcaseQuery(route.query))
const showcase = useApiData(
  () => loadShowcase(slug.value, query.value),
  (page) => page.data.length === 0,
  { cached: () => cachedShowcase(slug.value, query.value), keepPrevious: true },
)
const notes = useApiData(() => loadNotes(slug.value), undefined, { cached: () => cachedNotes(slug.value) })
const occasions = useApiData(() => loadOccasions(slug.value), undefined, { cached: () => cachedOccasions(slug.value) })
const priceCeiling = ref<number | null>(null)

const meta = computed(() => showcase.data.value?.meta)
const problem = computed(() => showcase.problem.value)
const perPage = computed(() => String(query.value.por_pagina))
const options = computed(() => [...new Set([perPage.value, ...SHOWCASE_PAGE_SIZES.map(String)])].sort((a, b) => Number(a) - Number(b)))
const summary = computed(() => {
  const page = meta.value
  if (!page) return ''
  if (page.total === 0) return 'No hay perfumes que coincidan con la búsqueda. Prueba con menos filtros.'
  return `Mostrando ${page.from ?? 0}–${page.to ?? 0} de ${page.total} perfumes`
})
const pageNumbers = computed(() => {
  if (!meta.value) return []
  const { current_page: current, last_page: last } = meta.value
  if (last <= 7) return Array.from({ length: last }, (_, index) => index + 1)

  const start = Math.max(2, Math.min(current - 1, last - 3))
  const numbers = [1, start, start + 1, start + 2, last]
  if (start > 2) numbers.splice(1, 0, -1)
  if (start + 2 < last - 1) numbers.splice(-1, 0, -2)
  return numbers
})

const filterTitles: Record<Exclude<keyof FilterForm, 'orden'>, string> = {
  texto: 'Búsqueda',
  familia: 'Familia',
  momento: 'Momento',
  clima: 'Clima',
  nota: 'Nota',
  ocasion: 'Ocasión',
  precio_minimo: 'Precio mínimo',
  precio_maximo: 'Precio máximo',
  con_decants: 'Decants',
}
const filterKeys = Object.keys(filterTitles) as (keyof typeof filterTitles)[]
const formKeys = [...filterKeys, 'orden'] as const
const active = computed(() => {
  const applied = formFromQuery(route.query)
  return filterKeys.flatMap((key) => {
    const value = applied[key].trim()
    if (!value) return []
    const label = key === 'con_decants'
      ? 'Disponibles'
      : (key === 'precio_minimo' || key === 'precio_maximo') && Number.isFinite(Number(value))
        ? formatColones(Number(value))
        : tagLabel(value)
    return [{ key, title: filterTitles[key], label }]
  })
})

watch(slug, () => {
  if (route.name !== 'storefront') return
  void notes.reload()
  void occasions.reload()
}, { immediate: true })

watch(
  [slug, () => route.query],
  async ([store], [previousStore], onCleanup) => {
    if (route.name !== 'storefront') return
    let current = true
    onCleanup(() => { current = false })
    clearTimeout(debounce)
    const nextForm = formFromQuery(route.query)
    const applied = queryFromForm(nextForm)
    const draft = queryFromForm(form.value, typedSuggestions)
    if (store !== previousStore || formKeys.some((key) => applied[key] !== draft[key])) {
      typedSuggestions.clear()
      form.value = nextForm
    }
    if (store !== previousStore) {
      priceCeiling.value = null
      showcase.data.value = null
    }
    await showcase.reload()
    if (!current || route.name !== 'storefront') return

    const validation = problem.value
    if (validation?.kind === 'validation' && fieldMessages(validation, 'texto').length) {
      searchInput.value?.focus()
    } else if (validation?.kind === 'validation' && formKeys.some((key) => fieldMessages(validation, key).length)) {
      if (compact.value) filterOpen.value = true
      await nextTick()
      filterForm.value?.focusInvalid(validation)
    }
    if (focusListAfterLoad.value) {
      focusListAfterLoad.value = false
      await nextTick()
      listTitle.value?.focus({ preventScroll: true })
    }
  },
  { immediate: true },
)

watch(meta, (page) => {
  if (page) priceCeiling.value = page.precio_tope ?? null
  if (page && page.current_page < page.last_page) preloadPage(page.current_page + 1)
})

async function changeLayout(event: MediaQueryListEvent): Promise<void> {
  const focused = document.activeElement
  const focusFilters = filterOpen.value || focused === filterButton.value || focused?.closest('.showcase__sidebar')
  filterOpen.value = false
  compact.value = event.matches
  if (focusFilters) {
    await nextTick()
    const target = compact.value ? filterButton.value : document.getElementById('showcase-filter-title')
    target?.focus({ preventScroll: true })
  }
}
onMounted(() => compactQuery?.addEventListener('change', changeLayout))
onBeforeUnmount(() => {
  clearTimeout(debounce)
  compactQuery?.removeEventListener('change', changeLayout)
})

function applyFilters(): void {
  clearTimeout(debounce)
  const filters = queryFromForm(form.value, typedSuggestions)
  const applied = queryFromForm(formFromQuery(route.query))
  if (formKeys.every((key) => filters[key] === applied[key])) return

  if (route.query.por_pagina) filters.por_pagina = route.query.por_pagina
  void router.replace({ name: 'storefront', params: { tienda: slug.value }, query: filters })
}

function editText(name: keyof FilterForm, value: string): void {
  if (name === 'nota' || name === 'ocasion') typedSuggestions.add(name)
  form.value[name] = value
  clearTimeout(debounce)
  debounce = setTimeout(applyFilters, 400)
}

function choose(name: keyof FilterForm, value: string): void {
  if (name === 'nota' || name === 'ocasion') typedSuggestions.delete(name)
  form.value[name] = value
  applyFilters()
}

async function removeFilter(name: keyof typeof filterTitles): Promise<void> {
  choose(name, '')
  await nextTick()
  title.value?.focus()
  filterAnnouncement.value = `Se quitó el filtro ${filterTitles[name]}.`
}

async function clearFilters(keepFocus: boolean): Promise<void> {
  typedSuggestions.clear()
  form.value = formFromQuery({})
  applyFilters()
  if (!keepFocus) {
    await nextTick()
    title.value?.focus()
  }
  filterAnnouncement.value = 'Se quitaron todos los filtros.'
}

function changePerPage(event: Event): void {
  const newSize = (event.target as HTMLSelectElement).value
  void router.push({
    name: 'storefront', params: { tienda: slug.value }, query: { ...route.query, pagina: undefined, por_pagina: newSize },
  })
}

function pageLink(page: number) {
  return { name: 'storefront', params: { tienda: slug.value }, query: { ...route.query, pagina: String(page) } }
}

function preloadPage(page: number): void {
  const params = { ...query.value, pagina: page > 1 ? page : undefined }
  void prefetchShowcase(slug.value, params)
}
</script>

<template>
  <div class="showcase">
    <nav class="breadcrumbs" aria-label="Ubicación">
      <ol>
        <li><RouterLink :to="{ name: 'store-home', params: { tienda: slug } }">Inicio</RouterLink></li>
        <li><span aria-current="page">Vitrina</span></li>
      </ol>
    </nav>

    <header class="showcase__masthead">
      <p class="showcase__eyebrow">Colección</p>
      <h1 ref="title" class="showcase__title" tabindex="-1">Vitrina</h1>
    </header>

    <div class="showcase__tools">
      <button
        v-if="compact"
        ref="filterButton"
        type="button"
        class="button--secondary showcase__filter-button"
        aria-haspopup="dialog"
        aria-controls="showcase-filter-drawer"
        @click="filterOpen = true"
      >
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M3 6h18M7 12h10m-7 6h4" />
        </svg>
        Filtros ({{ active.length }})
      </button>
      <p class="results-summary showcase__summary" :role="filterOpen ? undefined : 'status'">{{ summary }}</p>
      <form class="showcase__search" role="search" aria-label="Buscar en la vitrina" @submit.prevent="applyFilters">
        <label for="texto">Buscar</label>
        <div class="showcase__search-box">
          <input
            id="texto"
            ref="searchInput"
            name="texto"
            type="search"
            placeholder="Marca, nombre o nota"
            enterkeyhint="search"
            :value="form.texto"
            v-bind="fieldAttributes(problem, 'texto', 'pista-texto')"
            @input="editText('texto', ($event.target as HTMLInputElement).value)"
          />
          <button type="submit" class="icon-button showcase__search-button" aria-label="Buscar perfumes">
            <StoreIcon name="search" />
          </button>
        </div>
        <p id="pista-texto" class="visually-hidden">Escribe una marca, un nombre o una nota, por ejemplo, Maison Noctis.</p>
        <div class="showcase__search-error" role="status"><FieldError :problem="problem" field="texto" /></div>
      </form>
      <div class="showcase__per-page">
        <label for="showcase-page-size">Por página</label>
        <select
          id="showcase-page-size"
          name="por_pagina"
          :value="perPage"
          v-bind="fieldAttributes(problem, 'por_pagina')"
          @change="changePerPage"
        >
          <option v-for="size in options" :key="size" :value="size">{{ size }}</option>
        </select>
        <FieldError :problem="problem" field="por_pagina" />
      </div>
    </div>

    <ul v-if="active.length" class="catalog-list showcase__chips" aria-label="Filtros aplicados">
      <li v-for="filter in active" :key="filter.key">
        <button
          type="button"
          class="showcase__chip"
          :aria-label="`Quitar filtro ${filter.title}: ${filter.label}`"
          @click="removeFilter(filter.key)"
        >
          {{ filter.title }}: {{ filter.label }} <span aria-hidden="true">×</span>
        </button>
      </li>
      <li><button type="button" class="showcase__clear" @click="clearFilters(false)">Quitar todos</button></li>
    </ul>
    <p class="visually-hidden" role="status">{{ filterAnnouncement }}</p>

    <div class="showcase__layout">
      <component :is="compact ? SideDrawer : 'aside'" v-bind="panelProps" @update:open="filterOpen = $event">
        <div class="showcase__filter-content">
          <h2 v-if="!compact" id="showcase-filter-title" tabindex="-1">Filtros</h2>
          <ShowcaseFilters
            ref="filterForm"
            :form="form"
            :problem="problem"
            :notes="notes.data.value?.data ?? []"
            :occasions="occasions.data.value?.data ?? []"
            :notes-unavailable="notes.problem.value !== null"
            :occasions-unavailable="occasions.problem.value !== null"
            :price-ceiling="priceCeiling"
            @edit="editText"
            @choose="choose"
            @apply="applyFilters"
            @clear="clearFilters(true)"
          />
        </div>
        <template v-if="compact" #footer>
          <p class="results-summary" role="status">{{ summary }}</p>
        </template>
      </component>

      <section class="showcase__listing" aria-labelledby="perfumes-titulo">
        <h2 id="perfumes-titulo" ref="listTitle" class="visually-hidden" tabindex="-1">Perfumes</h2>
        <div class="showcase__results" :aria-busy="showcase.loading.value">
          <LoadingState v-if="showcase.loading.value && !showcase.data.value" message="Cargando perfumes…" />
          <ErrorState v-if="problem && problem.kind !== 'validation'" :problem="problem" @retry="showcase.reload" />
          <ul v-if="showcase.data.value?.data.length" class="catalog-grid card-list">
            <PerfumeCard
              v-for="perfume in showcase.data.value.data"
              :key="perfume.id"
              :perfume="perfume"
              :slug="slug"
              :moment="query.momento"
            />
          </ul>
        </div>

        <nav v-if="meta && meta.last_page > 1" class="showcase__pagination pagination" aria-label="Páginas de la vitrina">
          <RouterLink
            v-if="meta.current_page > 1"
            class="button button--secondary"
            :to="pageLink(meta.current_page - 1)"
            @click="focusListAfterLoad = true"
            @pointerenter="preloadPage(meta.current_page - 1)"
            @focusin="preloadPage(meta.current_page - 1)"
          >Anterior</RouterLink>
          <span v-else class="showcase__page-end">Anterior</span>

          <template v-for="page in pageNumbers" :key="page">
            <span v-if="page < 0" aria-hidden="true">…</span>
            <span v-else-if="page === meta.current_page" class="showcase__page-current" aria-current="page">{{ page }}</span>
            <RouterLink
              v-else
              class="button button--secondary showcase__page-link"
              :aria-label="`Página ${page}`"
              :to="pageLink(page)"
              @click="focusListAfterLoad = true"
              @pointerenter="preloadPage(page)"
              @focusin="preloadPage(page)"
            >{{ page }}</RouterLink>
          </template>

          <RouterLink
            v-if="meta.current_page < meta.last_page"
            class="button button--secondary"
            :to="pageLink(meta.current_page + 1)"
            @click="focusListAfterLoad = true"
            @pointerenter="preloadPage(meta.current_page + 1)"
            @focusin="preloadPage(meta.current_page + 1)"
          >Siguiente</RouterLink>
          <span v-else class="showcase__page-end">Siguiente</span>
        </nav>
      </section>
    </div>
  </div>
</template>

<style scoped>
.showcase {
  display: grid;
  gap: 1rem;
}

.showcase__title {
  margin-block: .25rem .5rem;
  font-size: clamp(2.25rem, 4.4vw, 3.75rem);
  font-weight: 400;
}

.showcase__tools {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr) max-content;
  align-items: center;
  gap: .75rem 1rem;
  padding-block: .75rem;
  border-block: 1px solid var(--color-divider);
}

.showcase__summary { color: var(--color-text-muted); }

.showcase__search {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: .375rem .5rem;
  justify-self: center;
  inline-size: min(100%, 28rem);
  font-weight: 600;
}

.showcase__search-box {
  display: grid;
  grid-template-columns: minmax(0, 1fr) var(--target-size);
  align-items: stretch;
}

.showcase__search-box input {
  min-inline-size: 0;
  border-inline-end: 0;
  font-weight: 400;
}

.showcase__search-box input::placeholder { color: var(--color-text-muted); opacity: 1; }

.showcase__search-button {
  inline-size: var(--target-size);
  block-size: auto;
  min-block-size: var(--target-size);
  border: 1px solid var(--color-text);
  border-radius: 0;
}

.showcase__search-error { grid-column: 1 / -1; }
.showcase__search-error:empty { display: none; }

.showcase__layout {
  display: grid;
  grid-template-columns: minmax(15rem, 18rem) minmax(0, 1fr);
  align-items: start;
  gap: 1.25rem;
}

.showcase__sidebar {
  position: sticky;
  inset-block-start: calc(var(--header-block-size, 7rem) + 1rem);
  max-block-size: calc(100dvh - var(--header-block-size, 7rem) - 2rem);
  overflow: auto;
  scroll-padding-block: 1rem;
  border: 1px solid var(--color-divider);
  background: var(--color-surface);
}

.showcase__filter-content { padding: 1rem; }
.showcase__filter-content h2 { margin-block-end: 1rem; font-size: 1.5rem; }
.showcase-filter-drawer { --drawer-width: 24rem; }

.showcase__per-page {
  display: grid;
  grid-template-columns: auto minmax(4.75rem, auto);
  align-items: center;
  gap: .375rem .5rem;
  font-weight: 600;
}

.showcase__per-page .field-error { grid-column: 1 / -1; }

.showcase__chips { display: flex; flex-wrap: wrap; gap: .5rem; }
.showcase__chips li { min-width: 0; }

.showcase__chip {
  border: 1px solid var(--color-accent);
  background: var(--color-selected);
  color: var(--color-link);
  overflow-wrap: break-word;
}

.showcase__clear {
  padding-inline: .5rem;
  border-color: transparent;
  background: transparent;
  color: var(--color-link);
  text-decoration: underline;
}

.showcase__chip:hover,
.showcase__clear:hover { text-decoration: underline; }

.showcase__results[aria-busy='true'] :deep(.perfume-art img),
.showcase__results[aria-busy='true'] :deep(.perfume-art svg) { opacity: .55; }

.showcase__results .catalog-grid {
  grid-template-columns: repeat(3, minmax(0, 1fr));
  margin-block: .5rem 2.5rem;
}

.showcase__pagination { justify-content: center; flex-wrap: wrap; }

.showcase__pagination .button {
  border-color: var(--color-text);
  color: var(--color-text);
}

.showcase__pagination .showcase__page-link { padding-inline: .625rem; border-width: 1px; }

.showcase__page-end,
.showcase__page-current {
  display: inline-grid;
  place-items: center;
  min-height: var(--target-size);
  min-width: var(--target-size);
  padding-inline: .75rem;
  border: 1px solid var(--color-divider);
  border-radius: 0;
  color: var(--color-text-muted);
}

.showcase__page-current {
  border-color: var(--color-accent);
  background: var(--color-accent);
  color: var(--color-on-accent);
  font-weight: 700;
}

@media (57rem < width <= 72rem) {
  .showcase__results .catalog-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@media (max-width: 57rem) {
  .showcase__layout { grid-template-columns: minmax(0, 1fr); }
  .showcase__tools { grid-template-columns: max-content minmax(0, 1fr) max-content; }
  .showcase__search { grid-column: 1 / -1; grid-row: 2; inline-size: 100%; }
  .showcase__filter-button { border-color: var(--color-text); color: var(--color-text); }
  .showcase__summary { justify-self: center; }
}

@media (max-width: 40rem) {
  .showcase__tools { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .showcase__filter-button { justify-self: start; padding-inline: .75rem; }
  .showcase__per-page { justify-self: end; grid-template-columns: minmax(0, auto) minmax(3.75rem, auto); }
  .showcase__summary { grid-column: 1 / -1; grid-row: 1; text-align: center; font-size: .9375rem; }
  .showcase__search { grid-row: 3; }
  .showcase__results .catalog-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>

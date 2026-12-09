<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'

import { api } from '@/api/client'
import { callApi } from '@/api/problem'
import EmptyState from '@/shared/EmptyState.vue'
import ErrorState from '@/shared/ErrorState.vue'
import LoadingState from '@/shared/LoadingState.vue'
import { useApiData } from '@/shared/useApiData'
import PanelPages from '../PanelPages.vue'
import { pageFromQuery, textFromQuery } from '../query'

/**
 * "Perfumes" of the panel (#12), from `GET /panel/perfumes`: every perfume of the store, active or not, with a search
 * by brand or name and a filter of the ones without a photo that live in the address (`?texto=`, `?sin_foto=1`). A new
 * search or page moves the focus to the title and says
 * how many perfumes it found in a line that screen readers announce.
 */
const route = useRoute()
const router = useRouter()
const page = computed(() => pageFromQuery(route.query.pagina))
const text = computed(() => textFromQuery(route.query.texto))
const withoutPhoto = computed(() => route.query.sin_foto === '1')
const search = ref(text.value)
const onlyWithoutPhoto = ref(withoutPhoto.value)

const perfumes = useApiData(
  () =>
    callApi(() =>
      api.GET('/panel/perfumes', {
        params: {
          query: {
            pagina: page.value,
            por_pagina: 20,
            ...(text.value ? { texto: text.value } : {}),
            ...(withoutPhoto.value ? { sin_foto: true } : {}),
          },
        },
      }),
    ),
  (result) => result.data.length === 0,
)

const meta = computed(() => perfumes.data.value?.meta ?? null)
const heading = useTemplateRef<HTMLElement>('heading')
const notice = ref('')
const criteria = computed(() => `${withoutPhoto.value ? ' sin foto' : ''}${text.value ? ` con «${text.value}»` : ''}`)

async function submit(): Promise<void> {
  const value = search.value.trim()
  await router.push({
    name: 'panel-perfumes',
    query: { ...(value ? { texto: value } : {}), ...(onlyWithoutPhoto.value ? { sin_foto: '1' } : {}) },
  })
}

watch([page, text, withoutPhoto], async (_, previous) => {
  search.value = text.value
  onlyWithoutPhoto.value = withoutPhoto.value
  await perfumes.reload()

  if (previous[0] === undefined) {
    return
  }

  const total = meta.value?.total ?? 0
  notice.value = `${total === 1 ? '1 perfume' : `${total} perfumes`}${criteria.value}.`
  await nextTick()
  heading.value?.focus()
}, { immediate: true })
</script>

<template>
  <div class="panel-perfumes">
    <div class="panel-head">
      <div>
        <p class="panel-head__eyebrow">Catálogo</p>
        <h1 ref="heading" tabindex="-1">Perfumes</h1>
        <p class="panel-head__lead">
          Todos los perfumes de la tienda. Un perfume inactivo no aparece en la vitrina, pero conserva sus pedidos.
        </p>
      </div>
      <div class="panel-head__actions">
        <RouterLink :to="{ name: 'panel-perfume-new' }" class="button">Agregar un perfume</RouterLink>
      </div>
    </div>

    <form class="panel-toolbar" role="search" aria-label="Buscar perfumes de la tienda" @submit.prevent="submit">
      <div class="form-field">
        <label for="perfumes-texto">Marca o nombre</label>
        <input id="perfumes-texto" v-model="search" name="texto" type="search" autocomplete="off" />
      </div>
      <label class="checkbox-field"><input v-model="onlyWithoutPhoto" name="sin_foto" type="checkbox" /> Sin foto</label>
      <button type="submit" class="button--secondary">Buscar</button>
    </form>
    <!-- Always in the page, so screen readers announce a new search or page. -->
    <p class="results-summary" role="status">{{ notice }}</p>

    <LoadingState v-if="perfumes.loading.value" message="Cargando los perfumes…" />
    <ErrorState v-else-if="perfumes.problem.value" :problem="perfumes.problem.value" @retry="perfumes.reload" />
    <EmptyState
      v-else-if="perfumes.empty.value"
      :message="criteria ? `No hay perfumes${criteria}.` : 'Todavía no hay perfumes en la tienda.'"
    />
    <template v-else-if="perfumes.data.value && meta">
      <div class="panel-table" role="region" aria-labelledby="perfumes-tabla" tabindex="0">
        <table>
          <caption id="perfumes-tabla">Perfumes, página {{ meta.current_page }} de {{ meta.last_page }}</caption>
          <thead>
            <tr>
              <th scope="col">Perfume</th>
              <th scope="col">Familia</th>
              <th scope="col">Concentración</th>
              <th scope="col" class="num">Presentaciones</th>
              <th scope="col">Estado</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="perfume in perfumes.data.value.data" :key="perfume.id">
              <td>
                <RouterLink :to="{ name: 'panel-perfume', params: { perfume: perfume.id } }">{{ perfume.nombre }}</RouterLink>
                <small>{{ perfume.marca }}</small>
              </td>
              <td>{{ perfume.familia ?? '—' }}</td>
              <td>{{ perfume.concentracion ?? '—' }}</td>
              <td class="num">{{ perfume.presentaciones.length }}</td>
              <td>
                <span class="panel-state" :class="perfume.activo ? 'panel-state--ok' : 'panel-state--off'">
                  {{ perfume.activo ? 'Activo' : 'Inactivo' }}
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <PanelPages :current="meta.current_page" :last="meta.last_page" label="Páginas de los perfumes" />
    </template>
  </div>
</template>

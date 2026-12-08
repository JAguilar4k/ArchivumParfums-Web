<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'

import { api } from '@/api/client'
import { callApi, type ApiProblem } from '@/api/problem'
import ErrorState from '@/shared/ErrorState.vue'
import LoadingState from '@/shared/LoadingState.vue'
import { usePageTitle } from '@/shared/pageChanges'
import { useApiData } from '@/shared/useApiData'
import ConfirmAction from '../ConfirmAction.vue'
import { uploadPerfumePhoto, type PanelPerfume, type PerfumeBody } from './perfume'
import PerfumeForm from './PerfumeForm.vue'
import PhotoSection from './PhotoSection.vue'
import VariantsSection from './VariantsSection.vue'

/**
 * A perfume of the store in the panel (#12): a new one at `/panel/perfumes/nuevo`, with `POST /panel/perfumes`, or an
 * existing one from `GET /panel/perfumes/{perfume}`, with its data, its photo and its presentations. Deactivating it
 * hides it from the showcase without deleting it, after a confirmation. After saving, a line that screen readers
 * announce says so and the focus goes to the title.
 */
const route = useRoute()
const router = useRouter()
const perfumeId = computed(() => (typeof route.params.perfume === 'string' ? route.params.perfume : null))

const detail = useApiData(() =>
  callApi(() => api.GET('/panel/perfumes/{perfume}', { params: { path: { perfume: perfumeId.value ?? '' } } })),
)

const perfume = computed(() => (perfumeId.value ? detail.data.value?.data ?? null : null))
const title = computed(() => (perfumeId.value ? perfume.value?.nombre ?? null : 'Agregar un perfume'))
const heading = useTemplateRef<HTMLElement>('heading')
const notice = ref('')
const formKey = ref(0)
const photoFile = ref<File | null>(null)
const createdPhoto = ref<{ perfume: string; url: string | null; problem: ApiProblem | null } | null>(null)

usePageTitle(() => title.value)

async function save(body: PerfumeBody) {
  const id = perfumeId.value
  if (id) return callApi(() => api.PATCH('/panel/perfumes/{perfume}', { params: { path: { perfume: id } }, body }))

  const file = photoFile.value
  const result = await callApi(() => api.POST('/panel/perfumes', { body }))
  if (result.data && file) {
    const perfume = result.data.data.id
    const photo = await uploadPerfumePhoto(perfume, file)
    createdPhoto.value = { perfume, url: photo.data?.data.foto_url ?? null, problem: photo.problem }
    if (!photo.problem) photoFile.value = null
  }

  return result
}

async function saved(result: PanelPerfume, message: string): Promise<void> {
  if (!perfumeId.value) {
    await router.push({ name: 'panel-perfume', params: { perfume: result.id }, query: { creado: '1' } })

    return
  }

  detail.data.value = { data: result }
  formKey.value += 1
  notice.value = message
  await nextTick()
  heading.value?.focus()
}

const toggle = () =>
  callApi(() =>
    api.PATCH('/panel/perfumes/{perfume}', {
      params: { path: { perfume: perfumeId.value ?? '' } },
      body: { activo: !perfume.value?.activo },
    }),
  )

function photoUploaded(url: string): void {
  if (!createdPhoto.value?.problem) return

  createdPhoto.value.url = url
  createdPhoto.value.problem = null
  notice.value = ''
}

async function loadDetail(): Promise<void> {
  await detail.reload()

  if (route.query.creado && detail.data.value) {
    const name = detail.data.value.data.nombre
    if (createdPhoto.value?.problem) {
      notice.value = `Se agregó ${name}. No se pudo subir la foto. Puedes volver a intentarlo en la sección Foto.`
    } else if (createdPhoto.value?.url) {
      notice.value = `Se agregó ${name} y se subió su foto. Ahora agrega sus presentaciones.`
    } else {
      notice.value = `Se agregó ${name}. Ahora agrega sus presentaciones y, si quieres, una foto.`
    }
    await router.replace({ query: {} })
  }
}

watch(perfumeId, (id) => {
  notice.value = ''
  if (id !== createdPhoto.value?.perfume) {
    photoFile.value = null
    createdPhoto.value = null
  }

  if (id) void loadDetail()
}, { immediate: true })
</script>

<template>
  <div class="panel-perfume">
    <LoadingState v-if="perfumeId && detail.loading.value" message="Cargando el perfume…" />
    <ErrorState v-else-if="perfumeId && detail.problem.value" :problem="detail.problem.value" @retry="loadDetail" />
    <template v-else-if="!perfumeId || perfume">
      <nav class="breadcrumbs" aria-label="Ubicación">
        <ol>
          <li><RouterLink :to="{ name: 'panel-perfumes' }">Perfumes</RouterLink></li>
          <li><span aria-current="page">{{ title }}</span></li>
        </ol>
      </nav>
      <div class="panel-head">
        <div>
          <p class="panel-head__eyebrow">Catálogo</p>
          <h1 ref="heading" tabindex="-1">{{ title }}</h1>
          <p v-if="perfume" class="panel-head__lead">
            {{ perfume.marca }} · Estado:
            <span class="panel-state" :class="perfume.activo ? 'panel-state--ok' : 'panel-state--off'">
              {{ perfume.activo ? 'Activo, se ve en la vitrina' : 'Inactivo, no se ve en la vitrina' }}
            </span>
          </p>
          <p v-else class="panel-head__lead">Agrega los datos y, si quieres, elige una foto. Después podrás agregar las presentaciones.</p>
        </div>
        <div v-if="perfume" class="panel-head__actions">
          <ConfirmAction
            :label="perfume.activo ? 'Desactivar el perfume' : 'Activar el perfume'"
            :question="perfume.activo
              ? `${perfume.nombre} deja de aparecer en la vitrina. Sus pedidos no cambian. ¿Continuar?`
              : `${perfume.nombre} vuelve a aparecer en la vitrina. ¿Continuar?`"
            :confirm-label="perfume.activo ? 'Sí, desactivar' : 'Sí, activar'"
            :run="toggle"
            secondary
            @done="(result) => saved(result.data, result.data.activo ? 'El perfume quedó activo.' : 'El perfume quedó inactivo.')"
          />
        </div>
      </div>
    </template>
    <!-- Always in the page, so screen readers announce what was saved. -->
    <p class="results-summary status-message" role="status">{{ notice }}</p>

    <template v-if="!perfumeId || perfume">
      <div :class="perfume ? 'panel-columns' : 'panel-section'">
        <PerfumeForm
          :key="formKey"
          :perfume="perfume"
          :submit-label="perfume ? 'Guardar los cambios' : 'Agregar el perfume'"
          :save="save"
          @saved="(result) => saved(result, 'Se guardaron los datos del perfume.')"
        >
          <template v-if="!perfume" #photo="{ busy }">
            <PhotoSection v-model:file="photoFile" :busy="busy" />
          </template>
        </PerfumeForm>
        <PhotoSection
          v-if="perfume"
          :key="perfume.id"
          v-model:file="photoFile"
          :perfume="perfume.id"
          :perfume-name="perfume.nombre"
          :initial-url="createdPhoto?.url"
          :initial-problem="createdPhoto?.problem"
          @uploaded="photoUploaded"
        />
      </div>
      <VariantsSection v-if="perfume" :perfume="perfume.id" :perfume-name="perfume.nombre" />
    </template>
  </div>
</template>

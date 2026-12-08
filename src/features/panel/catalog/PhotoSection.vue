<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from 'vue'

import { api } from '@/api/client'
import { callApi, fieldAttributes, type ApiProblem } from '@/api/problem'
import FieldError from '@/shared/FieldError.vue'
import ProblemNotice from '@/shared/ProblemNotice.vue'

/**
 * The photo of a perfume (#40), with `POST /panel/perfumes/{perfume}/foto`: a PNG, JPG or WebP file of up to 2 MB
 * that replaces the current one in the showcase. The API checks the file and answers 422 otherwise.
 */
const props = defineProps<{ perfume: string; perfumeName: string }>()

const input = useTemplateRef<HTMLInputElement>('input')
const problem = ref<ApiProblem | null>(null)
const sending = ref(false)
const photo = ref<string | null>(null)
const notice = ref('')

async function submit(): Promise<void> {
  const file = input.value?.files?.[0]

  if (sending.value) return

  if (!file) {
    problem.value = {
      kind: 'validation',
      status: null,
      type: null,
      message: 'Elige una foto antes de subirla.',
      fieldErrors: { foto: ['Elige una foto en formato PNG, JPG o WebP.'] },
      requestId: null,
      retryAfterSeconds: null,
    }
    await nextTick()
    input.value?.focus()

    return
  }

  const body = new FormData()
  body.append('foto', file)
  sending.value = true
  problem.value = null
  notice.value = ''
  const outcome = await callApi(() =>
    api.POST('/panel/perfumes/{perfume}/foto', {
      params: { path: { perfume: props.perfume } },
      body: { foto: '' },
      bodySerializer: () => body,
    }),
  )
  sending.value = false

  if (outcome.problem) {
    problem.value = outcome.problem
    await nextTick()
    input.value?.focus()

    return
  }

  photo.value = outcome.data.data.foto_url
  notice.value = 'Se subió la foto. Ya aparece en la vitrina.'
  if (input.value) input.value.value = ''
}
</script>

<template>
  <form class="panel-box" aria-labelledby="foto-titulo" novalidate @submit.prevent="submit">
    <h2 id="foto-titulo">Foto</h2>
    <p class="results-summary status-message" role="status">{{ notice }}</p>
    <img v-if="photo" :src="photo" :alt="`Foto nueva de ${perfumeName}`" class="panel-photo" width="160" height="200" />
    <ProblemNotice v-if="problem && problem.kind !== 'validation'" :problem="problem" />
    <div class="form-field">
      <label for="perfume-foto">Archivo de la foto</label>
      <p id="pista-perfume-foto" class="field-hint">PNG, JPG o WebP de hasta 2 MB. Reemplaza la foto actual.</p>
      <input
        id="perfume-foto"
        ref="input"
        name="foto"
        type="file"
        accept="image/png,image/jpeg,image/webp"
        v-bind="fieldAttributes(problem, 'foto', 'pista-perfume-foto')"
      />
      <FieldError :problem="problem" field="foto" />
    </div>
    <div class="form-actions panel-form-footer">
      <button type="submit" class="button--secondary" :aria-disabled="sending ? 'true' : undefined">
        {{ sending ? 'Subiendo…' : 'Subir la foto' }}
      </button>
    </div>
  </form>
</template>

<style scoped>
.panel-photo {
  width: 10rem;
  height: auto;
  margin-block-end: 1rem;
  border: 1px solid var(--color-divider);
  object-fit: contain;
}
</style>

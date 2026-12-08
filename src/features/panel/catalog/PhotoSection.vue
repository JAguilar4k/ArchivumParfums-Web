<script setup lang="ts">
import { nextTick, ref, useTemplateRef, watch } from 'vue'

import { fieldAttributes, type ApiProblem } from '@/api/problem'
import FieldError from '@/shared/FieldError.vue'
import ProblemNotice from '@/shared/ProblemNotice.vue'
import { uploadPerfumePhoto } from './perfume'

/**
 * The photo of a perfume (#40), with `POST /panel/perfumes/{perfume}/foto`: a PNG, JPG or WebP file of up to 2 MB
 * that replaces the current one in the showcase. The API checks the file and answers 422 otherwise.
 */
const props = defineProps<{
  perfume?: string
  perfumeName?: string
  busy?: boolean
  initialUrl?: string | null
  initialProblem?: ApiProblem | null
}>()
const file = defineModel<File | null>('file', { required: true })
const emit = defineEmits<{ uploaded: [url: string] }>()

const input = useTemplateRef<HTMLInputElement>('input')
const problem = ref(props.initialProblem ?? null)
const sending = ref(false)
const photo = ref(props.initialUrl ?? null)
const preview = ref<string | null>(null)
const notice = ref('')

watch(file, (selected, _, onCleanup) => {
  if (!selected) {
    preview.value = null
    return
  }

  const url = URL.createObjectURL(selected)
  preview.value = url
  onCleanup(() => URL.revokeObjectURL(url))
}, { immediate: true })

function choosePhoto(): void {
  file.value = input.value?.files?.[0] ?? null
  problem.value = null
  notice.value = ''
}

async function submit(): Promise<void> {
  if (!props.perfume || sending.value) return

  if (!file.value) {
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

  sending.value = true
  problem.value = null
  notice.value = ''
  const outcome = await uploadPerfumePhoto(props.perfume, file.value)
  sending.value = false

  if (outcome.problem) {
    problem.value = outcome.problem
    await nextTick()
    input.value?.focus()

    return
  }

  photo.value = outcome.data.data.foto_url
  notice.value = 'Se subió la foto. Ya aparece en la vitrina.'
  file.value = null
  if (input.value) input.value.value = ''
  emit('uploaded', outcome.data.data.foto_url)
}
</script>

<template>
  <component :is="perfume ? 'form' : 'section'" class="panel-box" aria-labelledby="foto-titulo" :novalidate="perfume ? true : undefined" @submit.prevent="submit">
    <h2 id="foto-titulo">Foto</h2>
    <p v-if="perfume" class="results-summary status-message" role="status">{{ notice }}</p>
    <img v-if="preview" :src="preview" alt="Vista previa de la foto" class="panel-photo" width="160" height="200" />
    <img v-else-if="photo" :src="photo" :alt="`Foto nueva de ${perfumeName}`" class="panel-photo" width="160" height="200" />
    <ProblemNotice v-if="problem && !problem.fieldErrors.foto?.length" :problem="problem" />
    <div class="form-field">
      <label for="perfume-foto">Archivo de la foto</label>
      <p id="pista-perfume-foto" class="field-hint">
        PNG, JPG o WebP de hasta 2 MB.
        {{ perfume ? 'Reemplaza la foto actual.' : 'La foto se sube al agregar el perfume.' }}
      </p>
      <input
        id="perfume-foto"
        ref="input"
        name="foto"
        type="file"
        accept="image/png,image/jpeg,image/webp"
        :disabled="busy || sending"
        @change="choosePhoto"
        v-bind="fieldAttributes(problem, 'foto', 'pista-perfume-foto')"
      />
      <FieldError :problem="problem" field="foto" />
    </div>
    <div v-if="perfume" class="form-actions panel-form-footer">
      <button type="submit" class="button--secondary" :aria-disabled="sending ? 'true' : undefined">
        {{ sending ? 'Subiendo…' : 'Subir la foto' }}
      </button>
    </div>
  </component>
</template>

<style scoped>
input::file-selector-button {
  min-height: var(--target-size);
  padding-inline: 0.5rem;
  border: 1px solid var(--color-border);
  border-radius: var(--field-radius);
  background: var(--color-surface-alt);
  color: var(--color-text);
  font: inherit;
}

.panel-photo {
  width: 10rem;
  height: auto;
  margin-block-end: 1rem;
  border: 1px solid var(--color-divider);
  object-fit: contain;
}
</style>

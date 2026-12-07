<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, useTemplateRef } from 'vue'

import { api } from '@/api/client'
import { callApi, fieldAttributes, type ApiProblem } from '@/api/problem'
import FieldError from '@/shared/FieldError.vue'
import ProblemNotice from '@/shared/ProblemNotice.vue'

/**
 * The logo of the store (#44), with `POST /panel/tienda/logo`: the file chosen is shown before it is sent, and the
 * client warns at once when it is not a PNG, JPG or WebP or weighs more than 2 MB. The API checks it again and has the
 * last word.
 */
defineProps<{ current: string | null }>()
const emit = defineEmits<{ uploaded: [url: string] }>()

const TYPES = ['image/png', 'image/jpeg', 'image/webp']
const MAX_BYTES = 2 * 1024 * 1024

const input = useTemplateRef<HTMLInputElement>('input')
const preview = ref<string | null>(null)
const problem = ref<ApiProblem | null>(null)
const sending = ref(false)
const notice = ref('')

function localProblem(message: string): ApiProblem {
  return { kind: 'validation', status: null, type: null, message, fieldErrors: { logo: [message] }, requestId: null, retryAfterSeconds: null }
}

function chosen(): File | null {
  return input.value?.files?.[0] ?? null
}

function clearPreview(): void {
  if (preview.value) URL.revokeObjectURL(preview.value)
  preview.value = null
}

function choose(): void {
  clearPreview()
  problem.value = null
  notice.value = ''
  const file = chosen()

  if (!file) return

  if (!TYPES.includes(file.type)) {
    problem.value = localProblem('El logo debe ser una imagen PNG, JPG o WebP.')
    return
  }

  if (file.size > MAX_BYTES) {
    problem.value = localProblem('El logo pesa más de 2 MB. Elige un archivo más liviano.')
    return
  }

  preview.value = URL.createObjectURL(file)
}

async function submit(): Promise<void> {
  if (sending.value) return

  const file = chosen()

  if (!file || problem.value) {
    problem.value ??= localProblem('Elige el archivo del logo antes de subirlo.')
    await nextTick()
    input.value?.focus()
    return
  }

  const body = new FormData()
  body.append('logo', file)
  sending.value = true
  const outcome = await callApi(() =>
    api.POST('/panel/tienda/logo', { body: { logo: '' }, bodySerializer: () => body }),
  )
  sending.value = false

  if (outcome.problem) {
    problem.value = outcome.problem
    await nextTick()
    input.value?.focus()
    return
  }

  clearPreview()
  if (input.value) input.value.value = ''
  notice.value = 'Se subió el logo. Ya aparece en la tienda.'
  emit('uploaded', outcome.data.data.logo_url)
}

onBeforeUnmount(clearPreview)
</script>

<template>
  <form class="panel-box" aria-labelledby="logo-titulo" novalidate @submit.prevent="submit">
    <h2 id="logo-titulo">Logo</h2>
    <p class="results-summary status-message" role="status">{{ notice }}</p>
    <div class="panel-logo">
      <figure v-if="preview || current" class="panel-logo__figure">
        <img :src="preview ?? current ?? ''" alt="" width="96" height="96" />
        <figcaption>{{ preview ? 'Vista previa del logo nuevo' : 'Logo actual' }}</figcaption>
      </figure>
      <p v-else class="field-hint">La tienda todavía no tiene logo: se muestra su monograma.</p>
    </div>
    <ProblemNotice v-if="problem && problem.kind !== 'validation'" :problem="problem" />
    <div class="form-field">
      <label for="tienda-logo">Archivo del logo</label>
      <p id="pista-tienda-logo" class="field-hint">PNG, JPG o WebP de hasta 2 MB, mejor cuadrado.</p>
      <input
        id="tienda-logo"
        ref="input"
        name="logo"
        type="file"
        accept="image/png,image/jpeg,image/webp"
        v-bind="fieldAttributes(problem, 'logo', 'pista-tienda-logo')"
        @change="choose"
      />
      <FieldError :problem="problem" field="logo" />
    </div>
    <div class="form-actions panel-form-footer">
      <button type="submit" class="button--secondary" :aria-disabled="sending ? 'true' : undefined">
        {{ sending ? 'Subiendo…' : 'Subir el logo' }}
      </button>
    </div>
  </form>
</template>

<style scoped>
.panel-logo__figure {
  display: flex;
  align-items: center;
  gap: 1rem;
  margin: 0 0 1rem;
}

.panel-logo__figure img {
  width: 6rem;
  height: 6rem;
  border: 1px solid var(--color-accent);
  border-radius: 50%;
  object-fit: cover;
}
</style>

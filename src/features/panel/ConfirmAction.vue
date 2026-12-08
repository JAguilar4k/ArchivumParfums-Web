<script setup lang="ts" generic="T">
import { nextTick, ref, useId, useTemplateRef } from 'vue'

import type { ApiOutcome, ApiProblem } from '@/api/problem'
import ProblemNotice from '@/shared/ProblemNotice.vue'

/**
 * An action of the panel that changes something, asked before it runs (WCAG 3.3.6), as "Cancelar el pedido" does
 * for the customer: the question takes the place of the button, the focus goes to the choice that changes nothing,
 * and comes back to the button when the owner keeps things as they are. When the API refuses the action, such as
 * with a 409, its message is shown under the button. Emits what the API answered; the view moves the focus if the
 * button disappears.
 */
const props = defineProps<{
  label: string
  question: string
  confirmLabel: string
  keepLabel?: string
  describedBy?: string
  secondary?: boolean
  disabled?: boolean
  validate?: () => boolean
  run: () => Promise<ApiOutcome<T>>
}>()
const emit = defineEmits<{ done: [data: T]; failed: [problem: ApiProblem] }>()

const id = useId()
const confirming = ref(false)
const sending = ref(false)
const problem = ref<ApiProblem | null>(null)
const startButton = useTemplateRef<HTMLButtonElement>('startButton')
const keepButton = useTemplateRef<HTMLButtonElement>('keepButton')

async function ask(): Promise<void> {
  if (props.disabled || props.validate?.() === false) return

  confirming.value = true
  problem.value = null
  await nextTick()
  keepButton.value?.focus()
}

async function keep(): Promise<void> {
  if (sending.value) {
    return
  }

  confirming.value = false
  await nextTick()
  startButton.value?.focus()
}

async function confirm(): Promise<void> {
  if (sending.value || props.disabled) {
    return
  }

  if (props.validate?.() === false) {
    confirming.value = false
    return
  }

  sending.value = true
  problem.value = null
  const outcome = await props.run()
  sending.value = false
  confirming.value = false

  if (outcome.problem) {
    problem.value = outcome.problem
    await nextTick()
    startButton.value?.focus()
    emit('failed', outcome.problem)

    return
  }

  emit('done', outcome.data)
}
</script>

<template>
  <div class="panel-action">
    <button
      v-if="!confirming"
      ref="startButton"
      type="button"
      :class="{ 'button--secondary': secondary }"
      :aria-describedby="describedBy"
      :aria-disabled="disabled ? 'true' : undefined"
      @click="ask"
    >
      {{ label }}
    </button>
    <div v-else class="panel-confirm" role="group" :aria-labelledby="`${id}-pregunta`">
      <p :id="`${id}-pregunta`">{{ question }}</p>
      <div class="form-actions">
        <button type="button" :aria-disabled="sending || disabled ? 'true' : undefined" @click="confirm">
          {{ sending ? 'Enviando…' : confirmLabel }}
        </button>
        <button
          ref="keepButton"
          type="button"
          class="button--secondary"
          :aria-disabled="sending ? 'true' : undefined"
          @click="keep"
        >
          {{ keepLabel ?? 'No, volver' }}
        </button>
      </div>
    </div>
    <ProblemNotice v-if="problem" :problem="problem" />
  </div>
</template>

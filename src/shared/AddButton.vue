<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'

import StoreIcon from './StoreIcon.vue'

defineProps<{ label: string }>()
const emit = defineEmits<{ click: [] }>()

const button = useTemplateRef<HTMLButtonElement>('button')
defineExpose({ button })

const hovered = ref(false)
const focused = ref(false)
const dismissed = ref(false)
const visible = computed(() => (hovered.value || focused.value) && !dismissed.value)

function show(state: 'hover' | 'focus'): void {
  if (state === 'hover') hovered.value = true
  else focused.value = true
  dismissed.value = false
}

function dismissOnEscape(event: KeyboardEvent): void {
  if (event.key === 'Escape') dismissed.value = true
}

watch(visible, (shown, _, onCleanup) => {
  if (!shown) return
  window.addEventListener('keydown', dismissOnEscape)
  onCleanup(() => window.removeEventListener('keydown', dismissOnEscape))
})

function add(): void {
  dismissed.value = true
  emit('click')
}
</script>

<template>
  <span class="add-button" @pointerenter="show('hover')" @pointerleave="hovered = false">
    <button
      ref="button"
      type="button"
      class="icon-button add-button__control"
      :aria-label="label"
      aria-haspopup="dialog"
      @focus="show('focus')"
      @blur="focused = false"
      @click="add"
    >
      <StoreIcon name="plus" :size="20" />
    </button>
    <span v-if="visible" class="add-button__hint" aria-hidden="true">{{ label }}</span>
  </span>
</template>

<style scoped>
.add-button {
  position: relative;
  display: inline-flex;
  flex: none;
}

.add-button__control {
  inline-size: max(44px, var(--target-size));
  block-size: max(44px, var(--target-size));
  border: 1px solid var(--color-border);
}

.add-button__hint {
  position: absolute;
  z-index: 1;
  inset-block-start: 100%;
  inset-inline-end: 0;
  inline-size: max-content;
  max-inline-size: min(14rem, calc(100vw - 3rem));
  padding: 0.35rem 0.65rem;
  border: 1px solid var(--color-border);
  background: var(--color-surface);
  color: var(--color-text);
  font-size: 0.875rem;
  overflow-wrap: break-word;
}
</style>

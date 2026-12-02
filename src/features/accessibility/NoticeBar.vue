<script setup lang="ts">
import { computed, ref } from 'vue'

import StoreIcon from '@/shared/StoreIcon.vue'
import { useAccessibility } from './options'

/**
 * The notices of the store move in a slow loop. The pause button stops them (WCAG 2.2.2), and with the animations
 * off in the accessibility menu they stay still and the button is not needed. The second copy of the list only
 * closes the loop, so a screen reader reads each notice once.
 */
const props = defineProps<{ notices: string[] }>()

const { state } = useAccessibility()
const paused = ref(false)
const still = computed(() => state.movimiento === 'off')
const items = computed(() => props.notices.filter(Boolean))
</script>

<template>
  <aside class="notice-bar" :class="{ 'notice-bar--paused': paused, 'notice-bar--still': still }" aria-label="Avisos de la tienda">
    <div class="notice-bar__view">
      <div class="notice-bar__track">
        <ul class="notice-bar__group">
          <li v-for="notice in items" :key="notice">{{ notice }}</li>
        </ul>
        <ul v-if="!still" class="notice-bar__group" aria-hidden="true">
          <li v-for="notice in items" :key="notice">{{ notice }}</li>
        </ul>
      </div>
    </div>
    <button
      v-if="!still"
      type="button"
      class="notice-bar__pause"
      :aria-pressed="paused"
      @click="paused = !paused"
    >
      <StoreIcon :name="paused ? 'play' : 'pause'" :size="16" />
      <span class="visually-hidden">Pausar los avisos</span>
    </button>
  </aside>
</template>

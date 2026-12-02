<script setup lang="ts">
import { computed } from 'vue'

import { mlShares, type PanelBottle } from './bottle'

/**
 * The ml of a bottle (#71): a bar with what is free and what is reserved, and the same numbers in words, since the
 * bar alone says nothing to a screen reader or without colors.
 */
const props = defineProps<{ bottle: PanelBottle }>()
const shares = computed(() => mlShares(props.bottle))
</script>

<template>
  <div class="panel-ml">
    <div class="panel-ml__bar" aria-hidden="true">
      <span class="panel-ml__free" :style="{ width: `${shares.free}%` }" />
      <span class="panel-ml__reserved" :style="{ width: `${shares.reserved}%` }" />
    </div>
    <small>
      {{ bottle.ml_disponibles }} ml disponibles, {{ bottle.ml_reservados }} reservados, {{ bottle.ml_restantes }} de
      {{ bottle.ml_totales }} en la botella
    </small>
  </div>
</template>

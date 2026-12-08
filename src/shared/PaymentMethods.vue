<script setup lang="ts">
import { useId } from 'vue'

import { paymentMethods, type PaymentMethodId } from './paymentMethods'

defineProps<{ disabled: boolean }>()
const selected = defineModel<PaymentMethodId | null>({ required: true })
const group = useId()
</script>

<template>
  <fieldset class="choice-group" :disabled="disabled" :aria-describedby="`${group}-intro`">
    <legend>Métodos de pago</legend>
    <p :id="`${group}-intro`" class="field-hint">Elige cómo quieres pagar. Todos están en modo de prueba.</p>
    <div class="choice-group__options">
      <label v-for="(method, id) in paymentMethods" :key="id" class="choice">
        <input
          v-model="selected"
          type="radio"
          :name="group"
          :value="id"
          :aria-labelledby="`${group}-${id}`"
          :aria-describedby="`${group}-${id}-detail`"
        />
        <span class="choice__text">
          <strong :id="`${group}-${id}`">{{ method.label }}</strong>
          <span :id="`${group}-${id}-detail`" class="choice__detail">{{ method.description }}</span>
        </span>
      </label>
    </div>
  </fieldset>
</template>

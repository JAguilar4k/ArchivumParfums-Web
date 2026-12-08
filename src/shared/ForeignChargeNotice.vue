<script setup lang="ts">
import { onMounted, useId, useTemplateRef } from 'vue'

import { formatCharge, formatColones } from './money'

defineProps<{ payment: { monto: number; monto_cobrado: number; moneda_cobrada: string } }>()
const emit = defineEmits<{ continue: [] }>()
const chargeId = useId()
const button = useTemplateRef<HTMLButtonElement>('button')

onMounted(() => button.value?.focus())
</script>

<template>
  <div class="pay-order__foreign">
    <p :id="chargeId">
      Esta pasarela cobra en dólares: se te cobrarán
      <strong>{{ formatCharge(payment.monto_cobrado, payment.moneda_cobrada) }}</strong>
      por {{ formatColones(payment.monto) }}.
    </p>
    <button ref="button" type="button" :aria-describedby="chargeId" @click="emit('continue')">
      Continuar al pago
    </button>
  </div>
</template>

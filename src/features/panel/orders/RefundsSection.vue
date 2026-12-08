<script setup lang="ts">
import { nextTick, shallowRef, useTemplateRef } from 'vue'

import { api } from '@/api/client'
import { callApi } from '@/api/problem'
import type { components } from '@/api/schema'
import type { Order } from '@/features/orders/order'
import { formatColones } from '@/shared/money'
import ConfirmAction from '../ConfirmAction.vue'

type Refund = components['schemas']['RefundResource']

/**
 * The refunds of an order (#97), with `POST /panel/pedidos/{pedido}/reembolsos`: the API registers them on its own
 * when the order is cancelled or a line is unavailable, with the amount it calculates. This lists them with their
 * state and asks the provider again for those still pending, after the owner confirms it.
 */
const props = defineProps<{ order: Order }>()

const REFUND_STATES: Record<Refund['estado'], string> = {
  confirmado: 'Devuelto',
  pendiente: 'Pendiente',
  fallido: 'Falló',
}

const refundTones: Record<Refund['estado'], string> = {
  confirmado: 'panel-state--ok',
  pendiente: 'panel-state--due',
  fallido: 'panel-state--bad',
}

const refunds = shallowRef<Refund[] | null>(null)
const heading = useTemplateRef<HTMLElement>('heading')

function run() {
  return callApi(() => api.POST('/panel/pedidos/{pedido}/reembolsos', { params: { path: { pedido: props.order.id } } }))
}

async function shown(result: { data: Refund[] }): Promise<void> {
  refunds.value = result.data
  await nextTick()
  heading.value?.focus()
}

const lineName = (refund: Refund) => {
  const line = refund.linea ? props.order.lineas.find((item) => item.id === refund.linea) : null

  return line ? `${line.perfume ?? 'Perfume'}, línea no disponible` : 'Pedido cancelado'
}
</script>

<template>
  <section class="panel-section" aria-labelledby="reembolsos-titulo">
    <h2 id="reembolsos-titulo">Reembolsos</h2>
    <p class="panel-section__intro">
      El sistema devuelve lo pagado cuando el pedido se cancela o una botella no está disponible. Aquí ves cada
      reembolso y vuelves a pedir al proveedor los pendientes.
    </p>
    <ConfirmAction
      label="Revisar los reembolsos"
      question="Se consultan los reembolsos del pedido y se vuelven a pedir al proveedor los que siguen pendientes. ¿Continuar?"
      confirm-label="Sí, revisar los reembolsos"
      :run="run"
      secondary
      @done="shown"
    />
    <template v-if="refunds">
      <h3 ref="heading" tabindex="-1">
        {{ refunds.length === 0 ? 'El pedido no tiene reembolsos.' : `Reembolsos del pedido: ${refunds.length}` }}
      </h3>
      <div v-if="refunds.length > 0" class="panel-table" role="region" aria-labelledby="reembolsos-tabla" tabindex="0">
        <table>
          <caption id="reembolsos-tabla" class="visually-hidden">Reembolsos del pedido</caption>
          <thead>
            <tr>
              <th scope="col">Motivo</th>
              <th scope="col">Estado</th>
              <th scope="col" class="num">Monto</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="refund in refunds" :key="refund.id">
              <td>{{ lineName(refund) }}<small v-if="refund.consulta_pendiente">Falta confirmar con el proveedor</small></td>
              <td><span class="panel-state" :class="refundTones[refund.estado]">{{ REFUND_STATES[refund.estado] }}</span></td>
              <td class="num">{{ formatColones(refund.monto) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </section>
</template>

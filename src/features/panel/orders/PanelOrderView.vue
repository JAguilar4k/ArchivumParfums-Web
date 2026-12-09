<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'

import { api } from '@/api/client'
import { callApi } from '@/api/problem'
import { isClosed, lineStatusLabel, orderTitle, statusLabel, type Order, type OrderLine } from '@/features/orders/order'
import { useSessionStore } from '@/features/session/store'
import ErrorState from '@/shared/ErrorState.vue'
import LoadingState from '@/shared/LoadingState.vue'
import MlAmount from '@/shared/MlAmount.vue'
import { formatColones } from '@/shared/money'
import { usePageTitle } from '@/shared/pageChanges'
import { useApiData } from '@/shared/useApiData'
import ConfirmAction from '../ConfirmAction.vue'
import ManualPaymentForm from './ManualPaymentForm.vue'
import RefundsSection from './RefundsSection.vue'
import {
  canDeliver,
  canMarkReady,
  canMarkUnavailable,
  canPrepare,
  canRecordPayment,
  mayHaveRefunds,
  orderStep,
  stateTone,
} from './panelOrder'

/**
 * An order of the store in the panel (#12), from `GET /panel/pedidos/{pedido}`: its steps, its products and its
 * amounts as the API reports them, and the actions that its state admits. Each action is confirmed first; after it,
 * the order is the one the API answers, the focus goes to the title, because the button used may disappear, and a
 * line that screen readers announce says what happened.
 */
const route = useRoute()
const session = useSessionStore()
const orderId = computed(() => String(route.params.pedido))

const detail = useApiData(() =>
  callApi(() => api.GET('/panel/pedidos/{pedido}', { params: { path: { pedido: orderId.value } } })),
)

const order = computed(() => detail.data.value?.data ?? null)
const title = computed(() => (order.value ? orderTitle(order.value) : null))
const step = computed(() => (order.value ? orderStep(order.value) : null))
const heading = useTemplateRef<HTMLElement>('heading')
const notice = ref('')

const lineTones: Record<OrderLine['estado'], string> = {
  pendiente: 'panel-state--due',
  encargada: 'panel-state--working',
  recibida: 'panel-state--ok',
  no_disponible: 'panel-state--bad',
  reservada: 'panel-state--working',
  preparada: 'panel-state--ok',
  liberada: 'panel-state--off',
}

const STEPS = [
  { name: 'Pago', hint: 'El cliente paga el depósito o el total' },
  { name: 'Preparación', hint: 'Encargar las botellas y preparar los decants' },
  { name: 'Listo', hint: 'El pedido espera al cliente' },
  { name: 'Entrega', hint: 'Cobrar el saldo y entregar' },
]

usePageTitle(() => title.value)

async function changed(next: Order, message: string): Promise<void> {
  detail.data.value = { data: next }
  notice.value = message
  await nextTick()
  heading.value?.focus()
}

async function paid(amount: number): Promise<void> {
  await detail.reload()
  notice.value = `Se registró un pago de ${formatColones(amount)}.`
  await nextTick()
  heading.value?.focus()
}

const path = () => ({ params: { path: { pedido: orderId.value } } })
const prepare = () => callApi(() => api.POST('/panel/pedidos/{pedido}/preparacion', path()))
const ready = () => callApi(() => api.POST('/panel/pedidos/{pedido}/listo', path()))
const deliver = () => callApi(() => api.POST('/panel/pedidos/{pedido}/entrega', path()))
const unavailable = (line: OrderLine) => () =>
  callApi(() =>
    api.POST('/panel/pedidos/{pedido}/lineas/{linea}/no-disponible', {
      params: { path: { pedido: orderId.value, linea: line.id } },
    }),
  )

function lineName(line: OrderLine): string {
  return line.perfume ?? 'Perfume'
}

watch(orderId, () => {
  notice.value = ''
  void detail.reload()
}, { immediate: true })
</script>

<template>
  <div class="panel-order">
    <LoadingState v-if="detail.loading.value" message="Cargando el pedido…" />
    <ErrorState v-else-if="detail.problem.value" :problem="detail.problem.value" @retry="detail.reload" />
    <template v-else-if="order">
      <nav class="breadcrumbs" aria-label="Ubicación">
        <ol>
          <li><RouterLink :to="{ name: 'panel-orders' }">Pedidos</RouterLink></li>
          <li><span aria-current="page">{{ title }}</span></li>
        </ol>
      </nav>
      <div class="panel-head">
        <div>
          <p class="panel-head__eyebrow">Ventas</p>
          <h1 ref="heading" tabindex="-1">{{ title }}</h1>
          <p class="panel-head__lead">
            Pedido de {{ order.cliente.nombre ?? 'un cliente' }} ·
            Estado: <span class="panel-state" :class="stateTone(order.estado)">{{ statusLabel(order.estado) }}</span>
          </p>
        </div>
        <div class="panel-head__actions">
          <ConfirmAction
            v-if="canPrepare(order)"
            label="Preparar los decants"
            question="Se descuentan de cada botella los ml reservados para los decants del pedido. ¿Ya los serviste?"
            confirm-label="Sí, preparar los decants"
            :run="prepare"
            @done="(result) => changed(result.data, 'Se prepararon los decants del pedido.')"
          />
          <ConfirmAction
            v-if="canMarkReady(order)"
            label="Marcar como listo"
            question="El pedido queda listo para que el cliente lo recoja. ¿Continuar?"
            confirm-label="Sí, marcar como listo"
            :run="ready"
            @done="(result) => changed(result.data, 'El pedido quedó listo para entregar.')"
          />
          <ConfirmAction
            v-if="canDeliver(order)"
            label="Entregar el pedido"
            question="El pedido queda entregado al cliente y ya no admite cambios. ¿Continuar?"
            confirm-label="Sí, entregar el pedido"
            :run="deliver"
            @done="(result) => changed(result.data, 'Se entregó el pedido.')"
          />
        </div>
      </div>
    </template>
    <!-- Always in the page, so screen readers announce what an action did. -->
    <p class="results-summary status-message" role="status">{{ notice }}</p>

    <template v-if="!detail.loading.value && !detail.problem.value && order">
      <ol v-if="step !== null" class="panel-steps" aria-label="Avance del pedido">
        <li
          v-for="(item, index) in STEPS"
          :key="item.name"
          :class="{ 'panel-steps__current': index === step }"
          :aria-current="index === step ? 'step' : undefined"
        >
          <b>{{ item.name }}<span class="visually-hidden">{{ index < step ? ': hecho' : '' }}</span></b>
          {{ item.hint }}
        </li>
      </ol>
      <p v-else class="panel-confirm">
        {{ order.estado === 'cancelado' ? 'El pedido se canceló' : 'El pedido venció sin pago' }}: no sigue ningún paso.
      </p>

      <section class="panel-section" aria-labelledby="productos-titulo">
        <h2 id="productos-titulo">Productos</h2>
        <p class="panel-section__intro">
          Si una botella encargada no llega, márcala como no disponible: el sistema devuelve lo que el cliente pagó por
          ella.
        </p>
        <div class="panel-table" role="region" aria-labelledby="productos-tabla" tabindex="0">
          <table>
            <caption id="productos-tabla" class="visually-hidden">Productos del pedido</caption>
            <thead>
              <tr>
                <th scope="col">Producto</th>
                <th scope="col" class="num">Cantidad</th>
                <th scope="col" class="num">Precio</th>
                <th scope="col">Estado</th>
                <th scope="col"><span class="visually-hidden">Acciones</span></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="line in order.lineas" :key="line.id">
                <td :id="`linea-${line.id}`">
                  <b>{{ lineName(line) }}</b>
                  <small v-if="line.tipo === 'botella'">
                    Botella de <MlAmount v-if="line.presentacion_ml" :amount="line.presentacion_ml" /><template v-else>?</template>
                  </small>
                  <small v-else>Decant de <MlAmount v-if="line.ml" :amount="line.ml" /><template v-else>?</template></small>
                </td>
                <td class="num">{{ line.cantidad }}</td>
                <td class="num">{{ formatColones(line.precio_unitario) }}</td>
                <td>
                  <template v-if="isClosed(order)">—</template>
                  <span v-else class="panel-state" :class="lineTones[line.estado]">{{ lineStatusLabel(line.estado) }}</span>
                </td>
                <td>
                  <div class="panel-table__actions">
                    <ConfirmAction
                      v-if="canMarkUnavailable(order, line)"
                      label="Marcar no disponible"
                      :question="`¿${lineName(line)} no está disponible? Se quita del pedido y se devuelve al cliente lo que pagó por esa botella.`"
                      confirm-label="Sí, no está disponible"
                      :described-by="`linea-${line.id}`"
                      :run="unavailable(line)"
                      secondary
                      @done="(result) => changed(result.data, `${lineName(line)} quedó como no disponible.`)"
                    />
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <div class="panel-columns">
        <section class="panel-box" aria-labelledby="cobro-titulo">
          <h2 id="cobro-titulo">Cobro</h2>
          <dl class="panel-amounts">
            <div><dt>Subtotal</dt><dd>{{ formatColones(order.subtotal) }}</dd></div>
            <div v-if="order.estado === 'pendiente_de_pago'"><dt>Por cobrar ahora</dt><dd>{{ formatColones(order.por_cobrar_ahora) }}</dd></div>
            <div><dt>Pagado</dt><dd>{{ formatColones(order.pagado) }}</dd></div>
            <div v-if="!isClosed(order)" class="panel-amounts__total"><dt>Saldo por cobrar</dt><dd>{{ formatColones(order.saldo) }}</dd></div>
          </dl>
        </section>
        <!-- Only an owner records a payment on delivery (R29). -->
        <ManualPaymentForm v-if="session.role === 'dueno' && canRecordPayment(order)" :order="order" @recorded="paid" />
      </div>

      <RefundsSection v-if="session.can('payments:record') && mayHaveRefunds(order)" :order="order" />
    </template>
  </div>
</template>

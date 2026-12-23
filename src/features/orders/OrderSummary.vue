<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'

import MlAmount from '@/shared/MlAmount.vue'
import { formatColones } from '@/shared/money'
import { isClosed, isPastDue, lineStatusLabel, shownStatus, statusLabel, type Order } from './order'
import { useOrderClock } from './useOrderClock'

/**
 * An order with the amounts exactly as the API calculated them (#130): the client adds nothing up. The time to pay is
 * a rule of the store (R25), so the summary says until when the order waits for its payment. The lines of a cancelled
 * or expired order keep the state they had, such as "Pendiente", but none of them goes on: the status of the order
 * says it, so the lines leave out theirs. The deadline speaks of decants only when the order holds some.
 */
const props = defineProps<{ order: Order }>()

const now = useOrderClock(() => [props.order])
/** An order whose time to pay ended owes nothing either, as an expired one. */
const closed = computed(() => isClosed({ estado: shownStatus(props.order, now.value) }))
/** Only decants are held for the order while it waits for its payment: an order of bottles alone frees nothing. */
const holdsDecants = computed(() => props.order.lineas.some((line) => line.tipo === 'decant'))
const dateTime = new Intl.DateTimeFormat('es-CR', { dateStyle: 'long', timeStyle: 'short' })
</script>

<template>
  <section class="page-section order-summary" :aria-labelledby="`resumen-${order.id}`">
    <h2 :id="`resumen-${order.id}`">Resumen del pedido</h2>
    <dl class="facts">
      <div>
        <dt>Tienda</dt>
        <dd>{{ order.tienda.nombre ?? 'La tienda' }}</dd>
      </div>
      <div>
        <dt>Estado</dt>
        <dd class="order-summary__status">{{ statusLabel(shownStatus(order, now)) }}</dd>
      </div>
      <div>
        <dt>Subtotal</dt>
        <dd>{{ formatColones(order.subtotal) }}</dd>
      </div>
      <div>
        <dt>Por cobrar ahora</dt>
        <dd>{{ formatColones(order.por_cobrar_ahora) }}</dd>
      </div>
      <div>
        <dt>Pagado</dt>
        <dd>{{ formatColones(order.pagado) }}</dd>
      </div>
      <div v-if="!closed">
        <dt>Saldo</dt>
        <dd>{{ formatColones(order.saldo) }}</dd>
      </div>
    </dl>
    <p>
      Consulta en la ayuda <RouterLink to="/ayuda#ayuda-pedidos">qué significan los montos y los estados de un pedido</RouterLink>.
    </p>
    <p v-if="isPastDue(order, now) && order.vence_en" class="order-summary__deadline">
      El plazo para pagar venció el {{ dateTime.format(new Date(order.vence_en)) }}<template v-if="holdsDecants">
        y tus decants vuelven a quedar disponibles para otras personas</template>. Si todavía lo quieres, crea el pedido de
      nuevo.
    </p>
    <p v-else-if="order.estado === 'pendiente_de_pago' && order.vence_en" class="order-summary__deadline">
      Si no se paga antes del {{ dateTime.format(new Date(order.vence_en)) }}, el pedido vence<template v-if="holdsDecants">
        y tus decants vuelven a quedar disponibles para otras personas</template><template v-else> y tendrías que crearlo
        de nuevo</template>.
    </p>

    <h3>Productos</h3>
    <ul class="order-summary__lines">
      <li v-for="line in order.lineas" :key="line.id">
        <template v-if="line.tipo === 'botella'">
          {{ line.perfume ?? 'Perfume' }} · {{ line.cantidad }} {{ line.cantidad === 1 ? 'botella' : 'botellas' }} de
          <MlAmount v-if="line.presentacion_ml" :amount="line.presentacion_ml" /><template v-else>?</template> ·
          {{ formatColones(line.precio_unitario) }} cada una<template v-if="!closed"> · {{ lineStatusLabel(line.estado) }}</template>
        </template>
        <template v-else>
          {{ line.perfume ?? 'Perfume' }} · decant de <MlAmount v-if="line.ml" :amount="line.ml" /><template v-else>?</template> ·
          {{ formatColones(line.precio_unitario) }}<template v-if="!closed"> · {{ lineStatusLabel(line.estado) }}</template>
        </template>
      </li>
    </ul>
  </section>
</template>

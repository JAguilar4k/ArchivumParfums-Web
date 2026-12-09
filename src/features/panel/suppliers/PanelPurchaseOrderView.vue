<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'

import { api } from '@/api/client'
import { callApi, fieldAttributes, focusFirstInvalidField, groupAttributes, type ApiProblem } from '@/api/problem'
import EmptyState from '@/shared/EmptyState.vue'
import ErrorState from '@/shared/ErrorState.vue'
import FieldError from '@/shared/FieldError.vue'
import LoadingState from '@/shared/LoadingState.vue'
import { formatColones } from '@/shared/money'
import { useApiData } from '@/shared/useApiData'
import ConfirmAction from '../ConfirmAction.vue'
import PurchaseOrderForm from './PurchaseOrderForm.vue'
import { purchaseDate, purchaseOrderStates, purchaseOrderTones, type PurchaseOrder } from './purchaseOrder'

const route = useRoute()
const orderId = computed(() => String(route.params.orden))
const detail = useApiData(() => callApi(() => api.GET('/panel/ordenes-de-compra/{orden}', {
  params: { path: { orden: orderId.value } },
})))
const order = computed(() => detail.data.value?.data)
const heading = useTemplateRef<HTMLElement>('heading')
const paymentForm = useTemplateRef<HTMLFormElement>('paymentForm')
const receiptForm = useTemplateRef<HTMLFormElement>('receiptForm')
const receiptHeading = useTemplateRef<HTMLElement>('receiptHeading')
const editor = useTemplateRef<HTMLElement>('editor')
const editing = ref(false)
const amount = ref<number | ''>('')
const reference = ref('')
const quantities = ref<Record<string, number | ''>>({})
const paymentProblem = ref<ApiProblem | null>(null)
const receiptProblem = ref<ApiProblem | null>(null)
const notice = ref('')
type Action = 'envio' | 'pago' | 'recepcion' | 'cancelacion'
const pending = ref<Action | null>(null)

watch(orderId, () => {
  notice.value = ''
  editing.value = false
  amount.value = ''
  reference.value = ''
  quantities.value = {}
  paymentProblem.value = null
  receiptProblem.value = null
  void detail.reload()
}, { immediate: true })

async function run(action: Action) {
  pending.value = action
  notice.value = ''
  const params = { path: { orden: orderId.value } }
  try {
    switch (action) {
      case 'envio':
        return await callApi(() => api.POST('/panel/ordenes-de-compra/{orden}/envio', { params }))
      case 'pago':
        paymentProblem.value = null
        return await callApi(() => api.POST('/panel/ordenes-de-compra/{orden}/pago', {
          params,
          body: { monto: Number(amount.value), referencia: reference.value.trim() || null },
        }))
      case 'recepcion': {
        receiptProblem.value = null
        const lineas = (order.value?.lineas ?? []).map((line) => ({
          id: line.id,
          cantidad: Number(quantities.value[line.id]),
        }))
        return await callApi(() => api.POST('/panel/ordenes-de-compra/{orden}/recepcion', { params, body: { lineas } }))
      }
      case 'cancelacion':
        return await callApi(() => api.POST('/panel/ordenes-de-compra/{orden}/cancelacion', { params }))
    }
  } finally {
    pending.value = null
  }
}

async function changed(next: PurchaseOrder, message: string): Promise<void> {
  if (next.id !== orderId.value) return

  editing.value = false
  detail.data.value = { data: next }
  notice.value = message
  await nextTick()
  heading.value?.focus()
}

async function edit(open: boolean): Promise<void> {
  editing.value = open
  await nextTick()
  if (open) editor.value?.querySelector<HTMLElement>('input, textarea')?.focus()
  else heading.value?.focus()
}

async function paymentFailed(problem: ApiProblem): Promise<void> {
  paymentProblem.value = problem
  await nextTick()
  if (paymentForm.value) focusFirstInvalidField(paymentForm.value, problem)
}

async function receiptFailed(problem: ApiProblem): Promise<void> {
  const fieldErrors = { ...problem.fieldErrors }
  // The line ID is sent with the quantity and has no separate control.
  order.value?.lineas.forEach((_, index) => {
    const idErrors = fieldErrors[`lineas.${index}.id`]
    if (idErrors) {
      const quantityField = `lineas.${index}.cantidad`
      fieldErrors[quantityField] = [...(fieldErrors[quantityField] ?? []), ...idErrors]
    }
  })
  const mapped = { ...problem, fieldErrors }
  receiptProblem.value = mapped
  await nextTick()
  if (receiptForm.value && !focusFirstInvalidField(receiptForm.value, mapped) && fieldErrors.lineas) {
    receiptHeading.value?.focus()
  }
}
</script>

<template>
  <div>
    <nav class="breadcrumbs" aria-label="Ubicación">
      <ol>
        <li><RouterLink :to="{ name: 'panel-purchase-orders' }">Órdenes de compra</RouterLink></li>
        <li><span aria-current="page">Detalle</span></li>
      </ol>
    </nav>
    <div class="panel-head">
      <div>
        <p class="panel-head__eyebrow">Compras</p>
        <h1 ref="heading" tabindex="-1">Orden de compra</h1>
        <p v-if="order && !detail.loading.value" class="panel-head__lead">
          {{ order.proveedor.nombre }} ·
          <span class="panel-state" :class="purchaseOrderTones[order.estado]">{{ purchaseOrderStates[order.estado] }}</span>
        </p>
        <p v-else class="panel-head__lead">Consulta los productos y el seguimiento de la compra.</p>
      </div>
      <div v-if="order && !detail.loading.value && !editing" class="panel-head__actions">
        <button v-if="order.estado === 'borrador'" type="button" class="button--secondary" :disabled="pending !== null" @click="edit(true)">Editar el borrador</button>
        <ConfirmAction
          v-if="order.estado === 'borrador'"
          label="Registrar el envío"
          question="¿Ya enviaste esta orden al proveedor?"
          confirm-label="Sí, registrar el envío"
          :disabled="pending !== null"
          :run="() => run('envio')"
          @done="({ data }) => changed(data, 'Se registró el envío de la orden.')"
        />
        <ConfirmAction
          v-if="order.estado === 'borrador' || order.estado === 'enviada'"
          :key="order.estado"
          label="Cancelar la orden"
          question="¿Quieres cancelar esta orden de compra?"
          confirm-label="Sí, cancelar la orden"
          :disabled="pending !== null"
          :run="() => run('cancelacion')"
          secondary
          @done="({ data }) => changed(data, 'Se canceló la orden de compra.')"
        />
      </div>
    </div>
    <p class="results-summary status-message" role="status">{{ notice }}</p>

    <LoadingState v-if="detail.loading.value" message="Cargando la orden de compra…" />
    <ErrorState v-else-if="detail.problem.value" :problem="detail.problem.value" @retry="detail.reload" />
    <template v-else-if="order">
      <div v-if="editing" ref="editor">
        <PurchaseOrderForm :draft="order" @saved="(data) => changed(data, 'Se guardó el borrador.')" @cancel="edit(false)" />
      </div>

      <section class="panel-section" aria-labelledby="compra-lineas">
        <h2 id="compra-lineas">Líneas de la orden</h2>
        <EmptyState v-if="order.lineas.length === 0" message="Esta orden no tiene líneas." />
        <div v-else class="panel-table" role="region" tabindex="0" aria-label="Cantidades y costos por presentación">
          <table>
            <thead>
              <tr>
                <th scope="col">Presentación</th>
                <th scope="col" class="num">Cantidad pedida</th>
                <th scope="col" class="num">Cantidad recibida</th>
                <th scope="col" class="num">Costo unitario</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="line in order.lineas" :key="line.id">
                <td><b>{{ line.perfume }}</b><small>{{ line.ml }} ml</small></td>
                <td class="num">{{ line.cantidad }}</td>
                <td class="num">{{ line.cantidad_recibida }}</td>
                <td class="num">{{ formatColones(line.costo_unitario) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="panel-box panel-section" aria-labelledby="compra-resumen">
        <h2 id="compra-resumen">Resumen</h2>
        <dl class="panel-amounts purchase-summary">
          <div><dt>Costo total</dt><dd>{{ formatColones(order.costo_total) }}</dd></div>
          <div><dt>Pagado</dt><dd>{{ formatColones(order.pagado) }}</dd></div>
          <div><dt>Creada</dt><dd>{{ purchaseDate.format(new Date(order.creada_en)) }}</dd></div>
          <div v-if="order.enviada_en"><dt>Enviada</dt><dd>{{ purchaseDate.format(new Date(order.enviada_en)) }}</dd></div>
          <div v-if="order.esperada_en"><dt>Llegada esperada</dt><dd>{{ purchaseDate.format(new Date(order.esperada_en)) }}</dd></div>
          <div v-if="order.recibida_en"><dt>Recibida</dt><dd>{{ purchaseDate.format(new Date(order.recibida_en)) }}</dd></div>
          <div v-if="order.referencia"><dt>Referencia del pago</dt><dd>{{ order.referencia }}</dd></div>
          <div v-if="order.notas"><dt>Notas</dt><dd>{{ order.notas }}</dd></div>
        </dl>
      </section>

      <form v-if="order.estado === 'enviada'" ref="paymentForm" class="panel-box panel-section" aria-labelledby="compra-pago" @submit.prevent>
        <h2 id="compra-pago">Pago al proveedor</h2>
        <div class="panel-form">
          <div class="form-field">
            <label for="compra-monto">Monto pagado en colones</label>
            <input id="compra-monto" v-model="amount" name="monto" type="number" min="1" step="1" required :readonly="pending !== null" v-bind="fieldAttributes(paymentProblem, 'monto')" />
            <FieldError :problem="paymentProblem" field="monto" />
          </div>
          <div class="form-field">
            <label for="compra-referencia">Referencia (opcional)</label>
            <input id="compra-referencia" v-model="reference" name="referencia" autocomplete="off" :readonly="pending !== null" v-bind="fieldAttributes(paymentProblem, 'referencia')" />
            <FieldError :problem="paymentProblem" field="referencia" />
          </div>
        </div>
        <div class="form-actions">
          <ConfirmAction
            label="Registrar el pago"
            :question="`¿Registrar un pago de ${formatColones(Number(amount))} al proveedor?`"
            confirm-label="Sí, registrar el pago"
            :validate="() => paymentForm?.reportValidity() ?? false"
            :disabled="pending !== null"
            :run="() => run('pago')"
            @failed="paymentFailed"
            @done="({ data }) => changed(data, 'Se registró el pago al proveedor.')"
          />
        </div>
      </form>

      <form v-if="order.estado === 'pagada' && order.lineas.length > 0" ref="receiptForm" class="panel-box panel-section" aria-labelledby="compra-recepcion" @submit.prevent>
        <h2 id="compra-recepcion" ref="receiptHeading" tabindex="-1" v-bind="groupAttributes(receiptProblem, 'lineas')">Recepción de la orden</h2>
        <p class="panel-section__intro">Indica cuántas botellas recibiste de cada presentación. Escribe 0 si no llegó ninguna.</p>
        <FieldError :problem="receiptProblem" field="lineas" />
        <div class="panel-form">
          <div v-for="(line, index) in order.lineas" :key="line.id" class="form-field">
            <label :for="`recibir-${line.id}`">Cantidad recibida de {{ line.perfume }}, {{ line.ml }} ml</label>
            <p :id="`pedida-${line.id}`" class="field-hint">Cantidad pedida: {{ line.cantidad }}</p>
            <input
              :id="`recibir-${line.id}`"
              v-model="quantities[line.id]"
              :name="`lineas.${index}.cantidad`"
              type="number"
              min="0"
              :max="line.cantidad"
              step="1"
              required
              :readonly="pending !== null"
              v-bind="fieldAttributes(receiptProblem, `lineas.${index}.cantidad`, `pedida-${line.id}`)"
            />
            <FieldError :problem="receiptProblem" :field="`lineas.${index}.cantidad`" />
          </div>
        </div>
        <div class="form-actions">
          <ConfirmAction
            label="Registrar la recepción"
            question="¿Confirmas las cantidades recibidas? La orden quedará como recibida."
            confirm-label="Sí, registrar la recepción"
            :validate="() => receiptForm?.reportValidity() ?? false"
            :disabled="pending !== null"
            :run="() => run('recepcion')"
            @failed="receiptFailed"
            @done="({ data }) => changed(data, 'Se registró la recepción de la orden.')"
          />
        </div>
      </form>
    </template>
  </div>
</template>

<style scoped>
.purchase-summary {
  overflow-wrap: break-word;
}
</style>

<script setup lang="ts">
import { computed, inject, nextTick, ref, useTemplateRef, watch } from 'vue'

import { api } from '@/api/client'
import { callApi, fieldAttributes, focusFirstInvalidField, type ApiProblem } from '@/api/problem'
import type { components } from '@/api/schema'
import { formatCalendarDay } from '@/features/appointments/time'
import { useSessionStore } from '@/features/session/store'
import { STORE_FRAME } from '@/features/storefront/profile'
import { clearPublicStoreCache } from '@/features/storefront/publicStore'
import ErrorState from '@/shared/ErrorState.vue'
import FieldError from '@/shared/FieldError.vue'
import LoadingState from '@/shared/LoadingState.vue'
import { formatExchangeRate } from '@/shared/money'
import ProblemNotice from '@/shared/ProblemNotice.vue'
import { useApiData } from '@/shared/useApiData'
import { foldListErrors, listToText, textToList } from '../fieldLists'
import LogoSection from './LogoSection.vue'

type Profile = components['schemas']['BusinessProfileResource']
type Settings = Profile['ajustes']
type NumberSetting = Exclude<keyof Settings, 'tamanos_decant_ml' | 'recordatorios_horas' | 'pasarela_por_defecto' | 'tipo_cambio_usd' | 'tipo_cambio_vigente'>

/**
 * "Datos y ajustes" of the panel (#11): the profile of the store and its rules (#33), from `GET` and `PATCH
 * /panel/tienda`, and its logo (#44). The lists, such as the sizes of a decant, are written separated by commas. A 422
 * marks each field and takes the focus to the first one; after saving, the store frame loads its public profile again,
 * so the header shows the new name or logo.
 */
type NumberField = { key: NumberSetting; label: string; hint: string }

const ORDER_FIELDS: NumberField[] = [
  { key: 'margen_botella', label: 'Margen de una botella en colones', hint: 'Lo que se suma al costo para calcular el precio de venta.' },
  { key: 'vencimiento_sin_pago_minutos', label: 'Minutos para pagar un pedido', hint: 'Después de ese tiempo sin pago, el pedido vence y libera sus decants.' },
]

const APPOINTMENT_FIELDS: NumberField[] = [
  { key: 'anticipacion_minima_horas', label: 'Anticipación mínima de una cita, en horas', hint: 'Cuánto antes hay que reservar.' },
  { key: 'horizonte_reserva_dias', label: 'Días hacia adelante para reservar', hint: 'Hasta cuándo se puede reservar una cita.' },
  { key: 'plazo_cambio_cita_horas', label: 'Plazo para cambiar o cancelar una cita, en horas', hint: 'Después de ese plazo el cliente ya no la cambia.' },
  { key: 'apartado_lista_espera_horas', label: 'Horas que se aparta un perfume de la lista de espera', hint: 'Cuánto espera el aviso antes de pasar a la siguiente persona.' },
]

const NUMBERS = [...ORDER_FIELDS, ...APPOINTMENT_FIELDS]

const session = useSessionStore()
const frame = inject(STORE_FRAME, null)
const profile = useApiData(() => callApi(() => api.GET('/panel/tienda')))
void profile.reload()

const form = useTemplateRef<HTMLFormElement>('form')
const heading = useTemplateRef<HTMLElement>('heading')
const nombre = ref('')
const lugar = ref('')
const zona = ref('')
const numbers = ref<Record<NumberSetting, string>>({
  margen_botella: '', anticipacion_minima_horas: '', horizonte_reserva_dias: '', plazo_cambio_cita_horas: '',
  apartado_lista_espera_horas: '', vencimiento_sin_pago_minutos: '',
})
const tamanos = ref('')
const recordatorios = ref('')
const pasarela = ref<'onvo' | 'paypal'>('onvo')
const cambio = ref('')
const rate = ref<Settings['tipo_cambio_vigente']>(null)
const problem = ref<ApiProblem | null>(null)
const sending = ref(false)
const notice = ref('')

const logo = computed(() => {
  const publicProfile = frame?.profile.data.value?.data

  return publicProfile && publicProfile.slug === session.account?.tienda?.slug ? publicProfile.logo_url ?? null : null
})

function fill(value: Profile): void {
  nombre.value = value.nombre
  lugar.value = value.lugar_cita ?? ''
  zona.value = value.zona_horaria
  for (const { key } of NUMBERS) numbers.value[key] = String(value.ajustes[key])
  tamanos.value = listToText(value.ajustes.tamanos_decant_ml)
  recordatorios.value = listToText(value.ajustes.recordatorios_horas)
  pasarela.value = value.ajustes.pasarela_por_defecto === 'paypal' ? 'paypal' : 'onvo'
  rate.value = value.ajustes.tipo_cambio_vigente
  cambio.value = value.ajustes.tipo_cambio_usd === null ? '' : String(value.ajustes.tipo_cambio_usd)
}

watch(() => profile.data.value, (value) => { if (value) fill(value.data) }, { immediate: true })

/** The rate that PayPal charges use now (Backend #96): the one of Hacienda, or the one typed here. */
const currentRate = computed(() => {
  if (!rate.value) return 'Hoy no hay tipo de cambio: tus clientes no pueden pagar con PayPal.'

  const amount = formatExchangeRate(rate.value.valor)

  return rate.value.fecha ? `Hoy se usa ${amount}, venta de Hacienda del ${formatCalendarDay(rate.value.fecha)}.` : `Hoy se usa este respaldo: ${amount}.`
})

const whole = (value: string) => Number(value.replace(/[^\d]/g, ''))
const wholeList = (value: string) => textToList(value).map(whole)

async function refreshFrame(): Promise<void> {
  clearPublicStoreCache()
  await frame?.profile.reload()
}

async function submit(): Promise<void> {
  if (sending.value) return

  sending.value = true
  problem.value = null
  notice.value = ''
  const ajustes = Object.fromEntries(NUMBERS.map(({ key }) => [key, whole(numbers.value[key])])) as Record<NumberSetting, number>
  const outcome = await callApi(() =>
    api.PATCH('/panel/tienda', {
      body: {
        nombre: nombre.value.trim(),
        lugar_cita: lugar.value.trim() || null,
        zona_horaria: zona.value.trim(),
        ajustes: {
          ...ajustes,
          tamanos_decant_ml: wholeList(tamanos.value),
          recordatorios_horas: wholeList(recordatorios.value),
          pasarela_por_defecto: pasarela.value,
          tipo_cambio_usd: cambio.value.trim() ? Number(cambio.value.replace(',', '.')) : null,
        },
      },
    }),
  )
  sending.value = false

  if (outcome.problem) {
    problem.value = foldListErrors(outcome.problem, ['ajustes.tamanos_decant_ml', 'ajustes.recordatorios_horas'])
    await nextTick()

    if (form.value && problem.value) focusFirstInvalidField(form.value, problem.value)

    return
  }

  profile.data.value = outcome.data
  notice.value = 'Se guardaron los datos de la tienda.'
  await nextTick()
  heading.value?.focus()
  await refreshFrame()
}
</script>

<template>
  <div class="panel-store">
    <div class="panel-head">
      <div>
        <p class="panel-head__eyebrow">Tienda</p>
        <h1 ref="heading" tabindex="-1">Datos y ajustes</h1>
        <p class="panel-head__lead">Cómo se presenta la tienda y las reglas de sus citas, pedidos y precios.</p>
      </div>
    </div>
    <p class="results-summary status-message" role="status">{{ notice }}</p>

    <LoadingState v-if="profile.loading.value" message="Cargando los datos de la tienda…" />
    <ErrorState v-else-if="profile.problem.value" :problem="profile.problem.value" @retry="profile.reload" />
    <div v-else-if="profile.data.value" class="panel-columns panel-store__columns">
      <form ref="form" class="panel-form-cards" aria-labelledby="tienda-datos-titulo" novalidate @submit.prevent="submit">
        <ProblemNotice v-if="problem" :problem="problem" />
        <section class="panel-box" aria-labelledby="tienda-datos-titulo">
          <h2 id="tienda-datos-titulo">Datos de la tienda</h2>
          <div class="panel-form">
            <div class="form-field panel-form__full">
              <label for="tienda-nombre">Nombre</label>
              <input id="tienda-nombre" v-model="nombre" name="nombre" type="text" autocomplete="organization" required v-bind="fieldAttributes(problem, 'nombre')" />
              <FieldError :problem="problem" field="nombre" />
            </div>
            <div class="form-field">
              <label for="tienda-lugar">Lugar de las citas (opcional)</label>
              <p id="pista-tienda-lugar" class="field-hint">Por ejemplo, San Carlos, Costa Rica.</p>
              <input id="tienda-lugar" v-model="lugar" name="lugar_cita" type="text" autocomplete="off" v-bind="fieldAttributes(problem, 'lugar_cita', 'pista-tienda-lugar')" />
              <FieldError :problem="problem" field="lugar_cita" />
            </div>
            <div class="form-field">
              <label for="tienda-zona">Zona horaria</label>
              <p id="pista-tienda-zona" class="field-hint">Por ejemplo, America/Costa_Rica.</p>
              <input id="tienda-zona" v-model="zona" name="zona_horaria" type="text" autocomplete="off" autocapitalize="none" :spellcheck="false" required v-bind="fieldAttributes(problem, 'zona_horaria', 'pista-tienda-zona')" />
              <FieldError :problem="problem" field="zona_horaria" />
            </div>
          </div>
        </section>

        <section class="panel-box" aria-labelledby="tienda-pedidos-titulo">
          <h2 id="tienda-pedidos-titulo">Pedidos y pagos</h2>
          <div class="panel-form">
            <div v-for="item in ORDER_FIELDS" :key="item.key" class="form-field">
              <label :for="`ajuste-${item.key}`">{{ item.label }}</label>
              <p :id="`pista-ajuste-${item.key}`" class="field-hint">{{ item.hint }}</p>
              <input
                :id="`ajuste-${item.key}`"
                v-model="numbers[item.key]"
                :name="`ajustes.${item.key}`"
                type="text"
                inputmode="numeric"
                autocomplete="off"
                required
                v-bind="fieldAttributes(problem, `ajustes.${item.key}`, `pista-ajuste-${item.key}`)"
              />
              <FieldError :problem="problem" :field="`ajustes.${item.key}`" />
            </div>
            <div class="form-field">
              <label for="ajuste-tamanos">Tamaños de un decant en ml</label>
              <p id="pista-ajuste-tamanos" class="field-hint">Separados por comas. Por ejemplo: 2, 5, 10.</p>
              <input id="ajuste-tamanos" v-model="tamanos" name="ajustes.tamanos_decant_ml" type="text" autocomplete="off" required v-bind="fieldAttributes(problem, 'ajustes.tamanos_decant_ml', 'pista-ajuste-tamanos')" />
              <FieldError :problem="problem" field="ajustes.tamanos_decant_ml" />
            </div>
            <fieldset>
              <legend>Pasarela de pago preferida</legend>
              <div class="panel-choices">
                <label><input v-model="pasarela" type="radio" name="ajustes.pasarela_por_defecto" value="onvo" /> ONVO</label>
                <label><input v-model="pasarela" type="radio" name="ajustes.pasarela_por_defecto" value="paypal" /> PayPal</label>
              </div>
              <FieldError :problem="problem" field="ajustes.pasarela_por_defecto" />
            </fieldset>
            <div class="form-field">
              <label for="ajuste-cambio">Tipo de cambio de respaldo (opcional)</label>
              <p id="pista-ajuste-cambio" class="field-hint">Colones por dólar para cobrar con PayPal, solo si Hacienda no responde. {{ currentRate }}</p>
              <input id="ajuste-cambio" v-model="cambio" name="ajustes.tipo_cambio_usd" type="text" inputmode="decimal" autocomplete="off" v-bind="fieldAttributes(problem, 'ajustes.tipo_cambio_usd', 'pista-ajuste-cambio')" />
              <FieldError :problem="problem" field="ajustes.tipo_cambio_usd" />
            </div>
          </div>
        </section>

        <section class="panel-box" aria-labelledby="tienda-citas-titulo">
          <h2 id="tienda-citas-titulo">Citas</h2>
          <div class="panel-form">
            <div v-for="item in APPOINTMENT_FIELDS" :key="item.key" class="form-field">
              <label :for="`ajuste-${item.key}`">{{ item.label }}</label>
              <p :id="`pista-ajuste-${item.key}`" class="field-hint">{{ item.hint }}</p>
              <input
                :id="`ajuste-${item.key}`"
                v-model="numbers[item.key]"
                :name="`ajustes.${item.key}`"
                type="text"
                inputmode="numeric"
                autocomplete="off"
                required
                v-bind="fieldAttributes(problem, `ajustes.${item.key}`, `pista-ajuste-${item.key}`)"
              />
              <FieldError :problem="problem" :field="`ajustes.${item.key}`" />
            </div>
            <div class="form-field">
              <label for="ajuste-recordatorios">Recordatorios de una cita, en horas antes</label>
              <p id="pista-ajuste-recordatorios" class="field-hint">Separados por comas. Por ejemplo: 24, 2.</p>
              <input id="ajuste-recordatorios" v-model="recordatorios" name="ajustes.recordatorios_horas" type="text" autocomplete="off" v-bind="fieldAttributes(problem, 'ajustes.recordatorios_horas', 'pista-ajuste-recordatorios')" />
              <FieldError :problem="problem" field="ajustes.recordatorios_horas" />
            </div>
          </div>
        </section>
        <div class="form-actions panel-form-footer">
          <button type="submit" :aria-disabled="sending ? 'true' : undefined">{{ sending ? 'Guardando…' : 'Guardar los datos' }}</button>
        </div>
      </form>
      <LogoSection :current="logo" @uploaded="refreshFrame" />
    </div>
  </div>
</template>

<style scoped>
/* The logo goes beside the first card, so the cards of orders and appointments use the whole width. */
@media (width > 75rem) {
  .panel-store__columns {
    grid-template-columns: minmax(0, 2fr) minmax(16rem, 1fr);
    margin-block-start: 1rem;
  }

  .panel-store__columns > .panel-form-cards {
    display: contents;
  }

  .panel-form-cards > * {
    grid-column: 1 / -1;
    grid-row: 1;
  }

  .panel-form-cards > section:first-of-type {
    grid-area: 2 / 1;
    align-self: stretch;
  }

  .panel-store__columns > :last-child {
    grid-area: 2 / 2;
  }

  .panel-form-cards > section:nth-of-type(2) {
    grid-row: 3;
  }

  .panel-form-cards > section:nth-of-type(3) {
    grid-row: 4;
  }

  .panel-form-cards > .panel-form-footer {
    grid-row: 5;
  }
}
</style>

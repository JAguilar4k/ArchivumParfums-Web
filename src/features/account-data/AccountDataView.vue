<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue'

import { api } from '@/api/client'
import { callApi, fieldAttributes, focusFirstInvalidField, type ApiProblem } from '@/api/problem'
import { useSessionStore } from '@/features/session/store'
import ErrorState from '@/shared/ErrorState.vue'
import FieldError from '@/shared/FieldError.vue'
import LoadingState from '@/shared/LoadingState.vue'
import ProblemNotice from '@/shared/ProblemNotice.vue'
import { useApiData } from '@/shared/useApiData'
import DeleteAccount from './DeleteAccount.vue'

/**
 * "Mis datos" (#19): the customer corrects the name, the email and the phone that each store has, downloads everything
 * the system knows about them and deletes the account (Ley 8968). The data comes from `GET /cuenta/datos`, whose file
 * is the download too. Only what changed is sent, and a new email asks for the current password.
 */
const session = useSessionStore()
const form = useTemplateRef<HTMLFormElement>('form')
const nombre = ref('')
const correo = ref('')
const contrasenaActual = ref('')
const telefonos = ref<string[]>([])
const avisosWhatsApp = ref<boolean[]>([])
const problem = ref<ApiProblem | null>(null)
const status = ref('')
const sending = ref(false)
const downloading = ref(false)

const saved = useApiData(async () => {
  const outcome = await callApi(() => api.GET('/cuenta/datos'))

  if (outcome.data) {
    nombre.value = outcome.data.cuenta.nombre
    correo.value = outcome.data.cuenta.correo
    telefonos.value = outcome.data.tiendas.map((tienda) => tienda.telefono ?? '')
    avisosWhatsApp.value = outcome.data.tiendas.map((tienda) => Boolean(tienda.whatsapp_aceptado_en))
  }

  return outcome
})
const stores = computed(() => saved.data.value?.tiendas ?? [])
const emailChanged = computed(() => saved.data.value !== null && correo.value.trim() !== saved.data.value.cuenta.correo)

void saved.reload()

async function save(): Promise<void> {
  const current = saved.data.value

  if (sending.value || !current) {
    return
  }

  problem.value = null
  status.value = ''

  const nameChanged = nombre.value.trim() !== current.cuenta.nombre
  const phonesChanged = current.tiendas.some(
    (tienda, index) =>
      telefonos.value[index]?.trim() !== (tienda.telefono ?? '') || avisosWhatsApp.value[index] !== Boolean(tienda.whatsapp_aceptado_en),
  )

  if (!nameChanged && !emailChanged.value && !phonesChanged) {
    status.value = 'No hay cambios que guardar.'

    return
  }

  sending.value = true
  const outcome = await callApi(() =>
    api.PATCH('/cuenta', {
      body: {
        ...(nameChanged ? { nombre: nombre.value.trim() } : {}),
        ...(emailChanged.value ? { correo: correo.value.trim(), contrasena_actual: contrasenaActual.value } : {}),
        // Every phone goes, so telefonos.0 in a 422 is the first one of the form.
        ...(phonesChanged
          ? {
              telefonos: current.tiendas.map((tienda, index) => {
                const telefono = telefonos.value[index]?.trim() || null

                // Without a phone there is nowhere to send the notices, so clearing it withdraws the consent too.
                return { tienda: tienda.id, telefono, acepta_whatsapp: telefono !== null && avisosWhatsApp.value[index] === true }
              }),
            }
          : {}),
      },
    }),
  )
  contrasenaActual.value = ''
  sending.value = false

  if (outcome.problem) {
    problem.value = outcome.problem
    await nextTick()

    if (form.value) {
      focusFirstInvalidField(form.value, outcome.problem)
    }

    return
  }

  status.value = 'Se guardaron tus datos.'
  await Promise.all([session.reloadAccount(), saved.reload()])
}

/** Asks for the file with the token in the header, never in an address, and saves it with the name the API gives it. */
async function download(): Promise<void> {
  if (downloading.value) {
    return
  }

  downloading.value = true
  problem.value = null
  status.value = ''
  let fileName = 'mis-datos.json'
  const outcome = await callApi(async () => {
    const result = await api.GET('/cuenta/datos')
    fileName = /filename="([^"]+)"/.exec(result.response.headers.get('Content-Disposition') ?? '')?.[1] ?? fileName

    return result
  })
  downloading.value = false

  if (outcome.problem) {
    problem.value = outcome.problem

    return
  }

  const url = URL.createObjectURL(new Blob([JSON.stringify(outcome.data, null, 2)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  URL.revokeObjectURL(url)
  status.value = `Se descargó el archivo ${fileName}.`
}
</script>

<template>
  <div class="page account-page">
    <div class="account-page__header">
      <h1>Mis datos</h1>
      <p class="form-intro">Corrige tus datos, descarga todo lo que guardamos sobre ti o elimina tu cuenta.</p>
    </div>

    <!-- Always in the page, so screen readers announce what was saved. -->
    <p class="status-message" role="status">{{ status }}</p>
    <ProblemNotice v-if="problem" :problem="problem" />

    <LoadingState v-if="saved.loading.value && !saved.data.value" message="Cargando tus datos…" />
    <ErrorState v-else-if="saved.problem.value" :problem="saved.problem.value" @retry="saved.reload" />
    <div v-else-if="saved.data.value" class="account-page__columns">
      <form ref="form" class="form account-panel" aria-labelledby="corregir-titulo" novalidate @submit.prevent="save">
        <h2 id="corregir-titulo">Corregir mis datos</h2>

        <div class="form-field">
          <label for="nombre">Nombre</label>
          <input
            id="nombre"
            v-model="nombre"
            name="nombre"
            type="text"
            autocomplete="name"
            required
            v-bind="fieldAttributes(problem, 'nombre')"
          />
          <FieldError :problem="problem" field="nombre" />
        </div>

        <div class="form-field">
          <label for="correo">Correo</label>
          <p id="pista-correo" class="field-hint">Con este correo inicias sesión. Para cambiarlo te pedimos tu contraseña.</p>
          <input
            id="correo"
            v-model="correo"
            name="correo"
            type="email"
            autocomplete="email"
            required
            v-bind="fieldAttributes(problem, 'correo', 'pista-correo')"
          />
          <FieldError :problem="problem" field="correo" />
        </div>

        <div v-if="emailChanged" class="form-field">
          <label for="contrasena_actual">Contraseña actual</label>
          <input
            id="contrasena_actual"
            v-model="contrasenaActual"
            name="contrasena_actual"
            type="password"
            autocomplete="current-password"
            required
            v-bind="fieldAttributes(problem, 'contrasena_actual')"
          />
          <FieldError :problem="problem" field="contrasena_actual" />
        </div>

        <div v-for="(tienda, index) in stores" :key="tienda.id" class="form-field">
          <label :for="`telefono-${index}`">Teléfono en {{ tienda.nombre }}</label>
          <p :id="`pista-telefono-${index}`" class="field-hint">Opcional. Déjalo vacío para borrarlo de esa tienda.</p>
          <input
            :id="`telefono-${index}`"
            v-model="telefonos[index]"
            :name="`telefonos.${index}.telefono`"
            type="tel"
            autocomplete="tel"
            v-bind="fieldAttributes(problem, `telefonos.${index}.telefono`, `pista-telefono-${index}`)"
          />
          <FieldError :problem="problem" :field="`telefonos.${index}.telefono`" />
          <label class="checkbox-field">
            <input
              :id="`whatsapp-${index}`"
              v-model="avisosWhatsApp[index]"
              :name="`telefonos.${index}.acepta_whatsapp`"
              type="checkbox"
              v-bind="fieldAttributes(problem, `telefonos.${index}.acepta_whatsapp`, `pista-whatsapp-${index}`)"
            />
            Acepto recibir por WhatsApp las confirmaciones de mis pedidos y citas en {{ tienda.nombre }}
          </label>
          <p :id="`pista-whatsapp-${index}`" class="field-hint">
            Escribe el teléfono con el código de país, por ejemplo +506 8888 0001. Puedes retirar tu permiso cuando quieras.
          </p>
          <FieldError :problem="problem" :field="`telefonos.${index}.acepta_whatsapp`" />
        </div>
        <FieldError :problem="problem" field="telefonos" />

        <div class="form-actions">
          <!-- aria-disabled and not disabled: the button keeps the focus while the request is on its way. -->
          <button type="submit" :aria-disabled="sending ? 'true' : undefined">
            {{ sending ? 'Guardando…' : 'Guardar mis datos' }}
          </button>
        </div>
      </form>

      <div class="account-data__side">
        <section class="account-panel" aria-labelledby="descargar-titulo">
          <h2 id="descargar-titulo">Descargar mis datos</h2>
          <p>Un archivo JSON con tu cuenta, tus citas, pedidos, pagos, paquetes y avisos en cada tienda.</p>
          <div class="form-actions">
            <button type="button" class="button--secondary" :aria-disabled="downloading ? 'true' : undefined" @click="download">
              {{ downloading ? 'Descargando…' : 'Descargar mis datos' }}
            </button>
          </div>
        </section>
        <DeleteAccount />
      </div>
    </div>
  </div>
</template>

<style scoped>
.account-data__side {
  display: grid;
  align-content: start;
  gap: 1.5rem;
}
</style>

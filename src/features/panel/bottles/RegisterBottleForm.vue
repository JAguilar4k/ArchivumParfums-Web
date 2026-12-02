<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'

import { api } from '@/api/client'
import { callApi, fieldAttributes, focusFirstInvalidField, type ApiProblem } from '@/api/problem'
import ErrorState from '@/shared/ErrorState.vue'
import FieldError from '@/shared/FieldError.vue'
import ProblemNotice from '@/shared/ProblemNotice.vue'
import { useApiData } from '@/shared/useApiData'
import type { PanelBottle } from './bottle'

/**
 * "Registrar una botella abierta" (#71), with `POST /panel/botellas`: the presentation of a perfume of the store that
 * the owner opens to sell decants, the day it was opened and, for a bottle already in use, the ml it still holds.
 * The perfumes come from `GET /panel/perfumes` and their presentations from the presentations of the one chosen.
 */
const emit = defineEmits<{ registered: [bottle: PanelBottle] }>()

const form = useTemplateRef<HTMLFormElement>('form')
const perfume = ref('')
const presentacion = ref('')
const restantes = ref('')
const abierta = ref(new Date().toLocaleDateString('en-CA'))
const notas = ref('')
const problem = ref<ApiProblem | null>(null)
const sending = ref(false)

const perfumes = useApiData(() => callApi(() => api.GET('/panel/perfumes', { params: { query: { por_pagina: 100 } } })))
void perfumes.reload()

const variants = useApiData(() =>
  callApi(() => api.GET('/panel/perfumes/{perfume}/presentaciones', { params: { path: { perfume: perfume.value } } })),
)
const options = computed(() => (perfume.value ? variants.data.value?.data ?? [] : []))

watch(perfume, (id) => {
  presentacion.value = ''

  if (id) void variants.reload()
})

async function submit(): Promise<void> {
  if (sending.value) return

  sending.value = true
  problem.value = null
  const remaining = restantes.value.trim()
  const outcome = await callApi(() =>
    api.POST('/panel/botellas', {
      body: {
        presentacion_id: presentacion.value,
        ...(remaining ? { ml_restantes: Number(remaining.replace(/[^\d]/g, '')) } : {}),
        abierta_en: abierta.value ? new Date(`${abierta.value}T12:00:00`).toISOString() : '',
        notas: notas.value.trim() || null,
      },
    }),
  )
  sending.value = false

  if (outcome.problem) {
    problem.value = outcome.problem
    await nextTick()

    if (form.value) focusFirstInvalidField(form.value, outcome.problem)

    return
  }

  perfume.value = ''
  restantes.value = ''
  notas.value = ''
  emit('registered', outcome.data.data)
}
</script>

<template>
  <form ref="form" class="panel-box" aria-labelledby="registrar-botella-titulo" novalidate @submit.prevent="submit">
    <h2 id="registrar-botella-titulo">Registrar una botella abierta</h2>
    <ErrorState v-if="perfumes.problem.value" :problem="perfumes.problem.value" @retry="perfumes.reload" />
    <ProblemNotice v-if="problem" :problem="problem" />
    <div class="panel-form">
      <div class="form-field panel-form__full">
        <label for="botella-perfume">Perfume</label>
        <select id="botella-perfume" v-model="perfume" name="perfume" required>
          <option value="">{{ perfumes.loading.value ? 'Cargando los perfumes…' : 'Elige un perfume' }}</option>
          <option v-for="item in perfumes.data.value?.data ?? []" :key="item.id" :value="item.id">
            {{ item.marca }} · {{ item.nombre }}
          </option>
        </select>
      </div>
      <div class="form-field panel-form__full">
        <label for="botella-presentacion">Presentación</label>
        <p id="pista-botella-presentacion" class="field-hint">
          {{ perfume ? 'El tamaño de la botella que abres.' : 'Primero elige el perfume.' }}
        </p>
        <select
          id="botella-presentacion"
          v-model="presentacion"
          name="presentacion_id"
          required
          v-bind="fieldAttributes(problem, 'presentacion_id', 'pista-botella-presentacion')"
        >
          <option value="">{{ perfume && variants.loading.value ? 'Cargando las presentaciones…' : 'Elige una presentación' }}</option>
          <option v-for="item in options" :key="item.id" :value="item.id">{{ item.ml }} ml</option>
        </select>
        <FieldError :problem="problem" field="presentacion_id" />
      </div>
      <div class="form-field">
        <label for="botella-abierta">Día en que se abrió</label>
        <input id="botella-abierta" v-model="abierta" name="abierta_en" type="date" required v-bind="fieldAttributes(problem, 'abierta_en')" />
        <FieldError :problem="problem" field="abierta_en" />
      </div>
      <div class="form-field">
        <label for="botella-restantes">Ml que le quedan (opcional)</label>
        <p id="pista-botella-restantes" class="field-hint">Solo si ya se usó. Vacío: la botella está llena.</p>
        <input
          id="botella-restantes"
          v-model="restantes"
          name="ml_restantes"
          type="text"
          inputmode="numeric"
          autocomplete="off"
          v-bind="fieldAttributes(problem, 'ml_restantes', 'pista-botella-restantes')"
        />
        <FieldError :problem="problem" field="ml_restantes" />
      </div>
      <div class="form-field panel-form__full">
        <label for="botella-notas">Notas (opcional)</label>
        <input id="botella-notas" v-model="notas" name="notas" type="text" autocomplete="off" v-bind="fieldAttributes(problem, 'notas')" />
        <FieldError :problem="problem" field="notas" />
      </div>
    </div>
    <div class="form-actions">
      <button type="submit" :aria-disabled="sending ? 'true' : undefined">{{ sending ? 'Registrando…' : 'Registrar la botella' }}</button>
    </div>
  </form>
</template>

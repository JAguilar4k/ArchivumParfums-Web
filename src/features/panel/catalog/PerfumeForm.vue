<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from 'vue'

import { fieldAttributes, focusFirstInvalidField, groupAttributes, type ApiOutcome, type ApiProblem } from '@/api/problem'
import FieldError from '@/shared/FieldError.vue'
import ProblemNotice from '@/shared/ProblemNotice.vue'
import { foldListErrors, listToText, textToList } from '../fieldLists'
import { CLIMATES, known, LIST_FIELDS, MOMENTS, type Climate, type Moment, type PanelPerfume, type PerfumeBody } from './perfume'

/**
 * The data of a perfume (#40), to create it or to edit it: brand, name, details, the notes of each layer and the
 * labels that the showcase filters by. The notes and the occasions are written separated by commas. A 422 marks each
 * field with its message and takes the focus to the first one. `save` sends the body and returns what the API
 * answered; the view decides what comes next.
 */
const props = defineProps<{
  perfume?: PanelPerfume | null
  submitLabel: string
  save: (body: PerfumeBody) => Promise<ApiOutcome<{ data: PanelPerfume }>>
}>()
const emit = defineEmits<{ saved: [perfume: PanelPerfume] }>()

const form = useTemplateRef<HTMLFormElement>('form')
const marca = ref(props.perfume?.marca ?? '')
const nombre = ref(props.perfume?.nombre ?? '')
const concentracion = ref(props.perfume?.concentracion ?? '')
const genero = ref(props.perfume?.genero ?? '')
const familia = ref(props.perfume?.familia ?? '')
const descripcion = ref(props.perfume?.descripcion ?? '')
const salida = ref(listToText(props.perfume?.notas.salida))
const corazon = ref(listToText(props.perfume?.notas.corazon))
const fondo = ref(listToText(props.perfume?.notas.fondo))
const momento = ref<Moment[]>(known(props.perfume?.etiquetas.momento ?? [], MOMENTS))
const clima = ref<Climate[]>(known(props.perfume?.etiquetas.clima ?? [], CLIMATES))
const ocasion = ref(listToText(props.perfume?.etiquetas.ocasion))
const problem = ref<ApiProblem | null>(null)
const sending = ref(false)

const optional = (value: string) => value.trim() || null

async function submit(): Promise<void> {
  if (sending.value) return

  sending.value = true
  problem.value = null
  const outcome = await props.save({
    marca: marca.value.trim(),
    nombre: nombre.value.trim(),
    concentracion: optional(concentracion.value),
    genero: optional(genero.value),
    familia: optional(familia.value),
    descripcion: optional(descripcion.value),
    notas: { salida: textToList(salida.value), corazon: textToList(corazon.value), fondo: textToList(fondo.value) },
    etiquetas: { momento: momento.value, clima: clima.value, ocasion: textToList(ocasion.value) },
  })
  sending.value = false

  if (outcome.problem) {
    problem.value = foldListErrors(outcome.problem, LIST_FIELDS)
    await nextTick()

    if (form.value && problem.value) {
      focusFirstInvalidField(form.value, problem.value)
    }

    return
  }

  emit('saved', outcome.data.data)
}
</script>

<template>
  <form ref="form" class="panel-form-cards" :class="{ 'perfume-form--new': !perfume }" aria-labelledby="perfume-datos-titulo" novalidate @submit.prevent="submit">
    <ProblemNotice v-if="problem" :problem="problem" />
    <section class="panel-box" aria-labelledby="perfume-datos-titulo">
      <h2 id="perfume-datos-titulo">Datos del perfume</h2>
      <div class="panel-form">
        <div class="form-field">
          <label for="perfume-marca">Marca</label>
          <input id="perfume-marca" v-model="marca" name="marca" type="text" autocomplete="off" required v-bind="fieldAttributes(problem, 'marca')" />
          <FieldError :problem="problem" field="marca" />
        </div>
        <div class="form-field">
          <label for="perfume-nombre">Nombre</label>
          <input id="perfume-nombre" v-model="nombre" name="nombre" type="text" autocomplete="off" required v-bind="fieldAttributes(problem, 'nombre')" />
          <FieldError :problem="problem" field="nombre" />
        </div>
        <div class="form-field">
          <label for="perfume-concentracion">Concentración (opcional)</label>
          <p id="pista-perfume-concentracion" class="field-hint">Por ejemplo, Eau de Parfum.</p>
          <input id="perfume-concentracion" v-model="concentracion" name="concentracion" type="text" autocomplete="off" v-bind="fieldAttributes(problem, 'concentracion', 'pista-perfume-concentracion')" />
          <FieldError :problem="problem" field="concentracion" />
        </div>
        <div class="form-field">
          <label for="perfume-genero">Género (opcional)</label>
          <p id="pista-perfume-genero" class="field-hint">Por ejemplo, Unisex.</p>
          <input id="perfume-genero" v-model="genero" name="genero" type="text" autocomplete="off" v-bind="fieldAttributes(problem, 'genero', 'pista-perfume-genero')" />
          <FieldError :problem="problem" field="genero" />
        </div>
        <div class="form-field panel-form__full">
          <label for="perfume-familia">Familia olfativa (opcional)</label>
          <p id="pista-perfume-familia" class="field-hint">La vitrina agrupa y filtra por ella: Amaderada, Floral, Cítrica…</p>
          <input id="perfume-familia" v-model="familia" name="familia" type="text" autocomplete="off" v-bind="fieldAttributes(problem, 'familia', 'pista-perfume-familia')" />
          <FieldError :problem="problem" field="familia" />
        </div>
        <div class="form-field panel-form__full">
          <label for="perfume-descripcion">Descripción (opcional)</label>
          <textarea id="perfume-descripcion" v-model="descripcion" name="descripcion" rows="4" v-bind="fieldAttributes(problem, 'descripcion')" />
          <FieldError :problem="problem" field="descripcion" />
        </div>
      </div>
    </section>
    <slot name="photo" :busy="sending" />
    <section class="panel-box" aria-labelledby="perfume-etiquetas-titulo">
      <h2 id="perfume-etiquetas-titulo">Etiquetas para los filtros</h2>
      <div class="panel-form">
        <fieldset v-bind="groupAttributes(problem, 'etiquetas.momento')">
          <legend>Momento del día</legend>
          <div class="panel-choices">
            <label v-for="item in MOMENTS" :key="item.value">
              <input v-model="momento" type="checkbox" name="etiquetas.momento" :value="item.value" /> {{ item.label }}
            </label>
          </div>
          <FieldError :problem="problem" field="etiquetas.momento" />
        </fieldset>
        <fieldset v-bind="groupAttributes(problem, 'etiquetas.clima')">
          <legend>Clima</legend>
          <div class="panel-choices">
            <label v-for="item in CLIMATES" :key="item.value">
              <input v-model="clima" type="checkbox" name="etiquetas.clima" :value="item.value" /> {{ item.label }}
            </label>
          </div>
          <FieldError :problem="problem" field="etiquetas.clima" />
        </fieldset>
        <div class="form-field panel-form__full">
          <label for="perfume-ocasion">Ocasiones (opcional)</label>
          <p id="pista-perfume-ocasion" class="field-hint">Separadas por comas. Por ejemplo: Cena, Oficina.</p>
          <input id="perfume-ocasion" v-model="ocasion" name="etiquetas.ocasion" type="text" autocomplete="off" v-bind="fieldAttributes(problem, 'etiquetas.ocasion', 'pista-perfume-ocasion')" />
          <FieldError :problem="problem" field="etiquetas.ocasion" />
        </div>
      </div>
    </section>

    <section class="panel-box" aria-labelledby="perfume-notas-titulo">
      <h2 id="perfume-notas-titulo">Notas olfativas</h2>
      <!-- The hint names the three layers, so it sits with them in their own group. -->
      <fieldset class="panel-fieldset">
        <legend>Notas</legend>
        <p id="pista-perfume-notas" class="field-hint">
          Escribe las notas de cada capa separadas por comas. Por ejemplo: Bergamota, Pimienta rosa.
        </p>
        <div class="panel-form">
          <div class="form-field">
            <label for="perfume-salida">Notas de salida</label>
            <input id="perfume-salida" v-model="salida" name="notas.salida" type="text" autocomplete="off" v-bind="fieldAttributes(problem, 'notas.salida', 'pista-perfume-notas')" />
            <FieldError :problem="problem" field="notas.salida" />
          </div>
          <div class="form-field">
            <label for="perfume-corazon">Notas de corazón</label>
            <input id="perfume-corazon" v-model="corazon" name="notas.corazon" type="text" autocomplete="off" v-bind="fieldAttributes(problem, 'notas.corazon', 'pista-perfume-notas')" />
            <FieldError :problem="problem" field="notas.corazon" />
          </div>
          <div class="form-field panel-form__full">
            <label for="perfume-fondo">Notas de fondo</label>
            <input id="perfume-fondo" v-model="fondo" name="notas.fondo" type="text" autocomplete="off" v-bind="fieldAttributes(problem, 'notas.fondo', 'pista-perfume-notas')" />
            <FieldError :problem="problem" field="notas.fondo" />
          </div>
        </div>
      </fieldset>
    </section>
    <div class="form-actions panel-form-footer">
      <button type="submit" :aria-disabled="sending ? 'true' : undefined">{{ sending ? 'Guardando…' : submitLabel }}</button>
    </div>
  </form>
</template>

<style scoped>
@media (width > 48rem) {
  .perfume-form--new {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .perfume-form--new > section:first-of-type {
    grid-row: span 2;
  }

  .perfume-form--new > :is(.problem-notice, section:last-of-type, .panel-form-footer) {
    grid-column: 1 / -1;
  }
}
</style>

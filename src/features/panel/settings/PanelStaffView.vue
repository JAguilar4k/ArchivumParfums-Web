<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from 'vue'
import { RouterLink } from 'vue-router'

import { api } from '@/api/client'
import { callApi, fieldAttributes, focusFirstInvalidField, type ApiProblem } from '@/api/problem'
import EmptyState from '@/shared/EmptyState.vue'
import ErrorState from '@/shared/ErrorState.vue'
import FieldError from '@/shared/FieldError.vue'
import LoadingState from '@/shared/LoadingState.vue'
import ProblemNotice from '@/shared/ProblemNotice.vue'
import { useApiData } from '@/shared/useApiData'
import { roleLabel, type Member } from './member'

/**
 * "Personal" of the panel (#11): the people of the store (#106), from `GET /panel/personal`, and the form that adds one
 * with `POST /panel/personal`. The password lives only in this form and is cleared after each attempt; the new person
 * signs in with it. Each person opens on its own page to edit it and set the hours it attends.
 */
const members = useApiData(
  () => callApi(() => api.GET('/panel/personal')),
  (result) => result.data.length === 0,
)
void members.reload()

const form = useTemplateRef<HTMLFormElement>('form')
const heading = useTemplateRef<HTMLElement>('heading')
const nombre = ref('')
const correo = ref('')
const contrasena = ref('')
const showPassword = ref(false)
const rol = ref<Member['rol']>('colaborador')
const atiende = ref(true)
const problem = ref<ApiProblem | null>(null)
const sending = ref(false)
const notice = ref('')

async function submit(): Promise<void> {
  if (sending.value) return

  sending.value = true
  problem.value = null
  notice.value = ''
  const outcome = await callApi(() =>
    api.POST('/panel/personal', {
      body: { nombre: nombre.value.trim(), correo: correo.value.trim(), contrasena: contrasena.value, rol: rol.value, atiende_citas: atiende.value },
    }),
  )
  contrasena.value = ''
  sending.value = false

  if (outcome.problem) {
    problem.value = outcome.problem
    await nextTick()

    if (form.value) focusFirstInvalidField(form.value, outcome.problem)

    return
  }

  notice.value = `Se agregó a ${outcome.data.data.nombre}. Ya puede iniciar sesión con ${outcome.data.data.correo}.`
  nombre.value = ''
  correo.value = ''
  showPassword.value = false
  await members.reload()
  await nextTick()
  heading.value?.focus()
}
</script>

<template>
  <div class="panel-staff">
    <div class="panel-head">
      <div>
        <p class="panel-head__eyebrow">Tienda</p>
        <h1 ref="heading" tabindex="-1">Personal</h1>
        <p class="panel-head__lead">Las personas que trabajan en la tienda, quién atiende citas y en qué horario.</p>
      </div>
    </div>
    <p class="results-summary status-message" role="status">{{ notice }}</p>

    <LoadingState v-if="members.loading.value" message="Cargando el personal…" />
    <ErrorState v-else-if="members.problem.value" :problem="members.problem.value" @retry="members.reload" />
    <EmptyState v-else-if="members.empty.value" message="Todavía no hay personal." />
    <div v-else-if="members.data.value" class="panel-table" role="region" aria-labelledby="personal-tabla" tabindex="0">
      <table>
        <caption id="personal-tabla">Personal de la tienda</caption>
        <thead>
          <tr>
            <th scope="col">Persona</th>
            <th scope="col">Rol</th>
            <th scope="col">Citas</th>
            <th scope="col">Estado</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="member in members.data.value.data" :key="member.id">
            <td>
              <RouterLink :to="{ name: 'panel-member', params: { persona: member.id } }">{{ member.nombre }}</RouterLink>
              <small>{{ member.correo }}</small>
            </td>
            <td>{{ roleLabel(member.rol) }}</td>
            <td>{{ member.atiende_citas ? 'Atiende citas' : 'No atiende citas' }}</td>
            <td>
              <span class="panel-state" :class="member.activo ? 'panel-state--ok' : 'panel-state--off'">
                {{ member.activo ? 'Activa' : 'Inactiva' }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <form ref="form" class="panel-box panel-section" aria-labelledby="persona-form-titulo" novalidate @submit.prevent="submit">
      <h2 id="persona-form-titulo">Agregar una persona</h2>
      <ProblemNotice v-if="problem" :problem="problem" />
      <div class="panel-form">
        <div class="form-field">
          <label for="persona-nombre">Nombre</label>
          <input id="persona-nombre" v-model="nombre" name="nombre" type="text" autocomplete="off" required v-bind="fieldAttributes(problem, 'nombre')" />
          <FieldError :problem="problem" field="nombre" />
        </div>
        <div class="form-field">
          <label for="persona-correo">Correo</label>
          <p id="pista-persona-correo" class="field-hint">Con este correo iniciará sesión.</p>
          <input id="persona-correo" v-model="correo" name="correo" type="email" autocomplete="off" required v-bind="fieldAttributes(problem, 'correo', 'pista-persona-correo')" />
          <FieldError :problem="problem" field="correo" />
        </div>
        <div class="form-field panel-form__full">
          <label for="persona-contrasena">Contraseña inicial</label>
          <p id="pista-persona-contrasena" class="field-hint">Entrégasela por un medio privado; podrá cambiarla en su cuenta.</p>
          <input
            id="persona-contrasena"
            v-model="contrasena"
            name="contrasena"
            :type="showPassword ? 'text' : 'password'"
            autocomplete="new-password"
            autocapitalize="none"
            :spellcheck="false"
            required
            v-bind="fieldAttributes(problem, 'contrasena', 'pista-persona-contrasena')"
          />
          <FieldError :problem="problem" field="contrasena" />
          <label class="checkbox-field"><input v-model="showPassword" type="checkbox" /> Mostrar la contraseña</label>
        </div>
        <fieldset>
          <legend>Rol</legend>
          <div class="panel-choices">
            <label><input v-model="rol" type="radio" name="rol" value="colaborador" /> Colaborador</label>
            <label><input v-model="rol" type="radio" name="rol" value="dueno" /> Dueño</label>
          </div>
          <FieldError :problem="problem" field="rol" />
        </fieldset>
        <fieldset>
          <legend>Citas</legend>
          <label class="checkbox-field"><input v-model="atiende" type="checkbox" name="atiende_citas" /> Atiende citas de prueba</label>
        </fieldset>
      </div>
      <div class="form-actions panel-form-footer">
        <button type="submit" :aria-disabled="sending ? 'true' : undefined">{{ sending ? 'Agregando…' : 'Agregar la persona' }}</button>
      </div>
    </form>
  </div>
</template>

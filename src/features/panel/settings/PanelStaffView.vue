<script setup lang="ts">
import { nextTick, ref, useTemplateRef, watch } from 'vue'
import { RouterLink } from 'vue-router'

import { api } from '@/api/client'
import { callApi, fieldAttributes, focusFirstInvalidField, type ApiProblem } from '@/api/problem'
import { useSessionStore } from '@/features/session/store'
import AddButton from '@/shared/AddButton.vue'
import EmptyState from '@/shared/EmptyState.vue'
import ErrorState from '@/shared/ErrorState.vue'
import FieldError from '@/shared/FieldError.vue'
import LoadingState from '@/shared/LoadingState.vue'
import ProblemNotice from '@/shared/ProblemNotice.vue'
import SideDrawer from '@/shared/SideDrawer.vue'
import { useApiData } from '@/shared/useApiData'
import { useStoreRoles } from '../roles/roles'
import StaffSessionNotice from '../roles/StaffSessionNotice.vue'
import { roleLabel } from './member'
import StaffRoleSelect from './StaffRoleSelect.vue'

/**
 * "Personal" of the panel (#11): the people of the store (#106), from `GET /panel/personal`, and the form that adds one
 * with `POST /panel/personal`. The password lives only in this form and is cleared after each attempt; the new person
 * signs in with it. Each person opens on its own page to edit it and set the hours it attends.
 */
const session = useSessionStore()
const roles = useStoreRoles()
const members = useApiData(
  () => callApi(() => api.GET('/panel/personal')),
  (result) => result.data.length === 0,
)
watch(() => session.can('staff:manage'), (allowed) => {
  if (allowed) void members.reload()
}, { immediate: true })

const form = useTemplateRef<HTMLFormElement>('form')
const nombre = ref('')
const correo = ref('')
const contrasena = ref('')
const showPassword = ref(false)
const selectedRole = ref('')
const atiende = ref(true)
const problem = ref<ApiProblem | null>(null)
const sending = ref(false)
const notice = ref('')
const addLabel = 'Agregar una persona'
const addButton = useTemplateRef<InstanceType<typeof AddButton>>('addButton')
const drawerOpen = ref(false)

watch(roles.unavailable, (legacy) => {
  if (legacy && !selectedRole.value) selectedRole.value = 'colaborador'
})

watch(drawerOpen, (open) => {
  if (open) return

  contrasena.value = ''
  showPassword.value = false
})

function addPerson(): void {
  if (sending.value || !session.can('staff:manage')) return

  nombre.value = ''
  correo.value = ''
  selectedRole.value = roles.unavailable.value ? 'colaborador' : ''
  atiende.value = true
  problem.value = null
  drawerOpen.value = true
  if (!roles.data.value && !roles.unavailable.value) void roles.reload()
}

async function submit(): Promise<void> {
  if (sending.value || !session.can('staff:manage') || roles.loading.value ||
    (roles.problem.value && !roles.unavailable.value)) return

  sending.value = true
  problem.value = null
  notice.value = ''
  const outcome = await callApi(() =>
    api.POST('/panel/personal', {
      body: { nombre: nombre.value.trim(), correo: correo.value.trim(), contrasena: contrasena.value, rol: selectedRole.value, atiende_citas: atiende.value },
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

  drawerOpen.value = false
  await members.reload()
  notice.value = `Se agregó a ${outcome.data.data.nombre}. Ya puede iniciar sesión con ${outcome.data.data.correo}.`
}
</script>

<template>
  <div class="panel-staff">
    <div class="panel-head">
      <div>
        <p class="panel-head__eyebrow">Tienda</p>
        <h1>Personal</h1>
        <p class="panel-head__lead">Las personas que trabajan en la tienda, quién atiende citas y en qué horario.</p>
      </div>
    </div>
    <StaffSessionNotice v-if="session.refreshStaffSession" />
    <template v-else>
      <p class="results-summary status-message" role="status">{{ notice }}</p>

      <div v-if="members.problem.value?.kind !== 'forbidden'" class="panel-table-heading">
        <h2 id="personal-tabla">Personal de la tienda</h2>
        <AddButton ref="addButton" :label="addLabel" @click="addPerson" />
      </div>
      <LoadingState v-if="members.loading.value" message="Cargando el personal…" />
      <ErrorState v-else-if="members.problem.value" :problem="members.problem.value" @retry="members.reload" />
      <EmptyState v-else-if="members.empty.value" message="Todavía no hay personal.">
        <button type="button" aria-haspopup="dialog" @click="addPerson">{{ addLabel }}</button>
      </EmptyState>
      <div v-else-if="members.data.value" class="panel-table" role="region" aria-labelledby="personal-tabla" tabindex="0">
        <table aria-labelledby="personal-tabla">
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
              <td>{{ roleLabel(member) }}</td>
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

      <SideDrawer
        v-model:open="drawerOpen"
        class="panel-form-drawer"
        :trigger="addButton?.button"
        scroll-to-trigger
        :title="addLabel"
        heading-id="persona-form-titulo"
        initial-focus="#persona-nombre"
      >
        <form ref="form" class="panel-box" aria-labelledby="persona-form-titulo" novalidate @submit.prevent="submit">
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
            <div>
              <LoadingState v-if="roles.loading.value" message="Cargando los roles…" />
              <ErrorState v-else-if="roles.problem.value && !roles.unavailable.value" :problem="roles.problem.value" @retry="roles.reload" />
              <StaffRoleSelect
                v-else
                id="persona-rol"
                v-model="selectedRole"
                :roles="roles.data.value?.data ?? []"
                :legacy="roles.unavailable.value"
                :disabled="sending"
                :problem="problem"
              />
            </div>
            <fieldset>
              <legend>Citas</legend>
              <label class="checkbox-field"><input v-model="atiende" type="checkbox" name="atiende_citas" /> Atiende citas de prueba</label>
            </fieldset>
          </div>
          <div class="form-actions panel-form-footer">
            <button type="submit" :aria-disabled="sending || roles.loading.value || (roles.problem.value && !roles.unavailable.value) || undefined">
              {{ sending ? 'Agregando…' : 'Agregar la persona' }}
            </button>
          </div>
        </form>
      </SideDrawer>
    </template>
  </div>
</template>

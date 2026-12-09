<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'

import { api } from '@/api/client'
import { callApi, fieldAttributes, focusFirstInvalidField, groupAttributes, type ApiProblem } from '@/api/problem'
import { useSessionStore } from '@/features/session/store'
import AddButton from '@/shared/AddButton.vue'
import ErrorState from '@/shared/ErrorState.vue'
import FieldError from '@/shared/FieldError.vue'
import LoadingState from '@/shared/LoadingState.vue'
import ProblemNotice from '@/shared/ProblemNotice.vue'
import SideDrawer from '@/shared/SideDrawer.vue'
import { useApiData } from '@/shared/useApiData'
import ConfirmAction from '../ConfirmAction.vue'
import { useStoreRoles, type RoleFields, type StoreRole } from './roles'
import StaffSessionNotice from './StaffSessionNotice.vue'

const session = useSessionStore()
const roles = useStoreRoles()
const permissions = useApiData(() => callApi(() => api.GET('/panel/permisos')))
const choices = computed(() => permissions.data.value?.data ?? [])
const descriptions = computed(() => new Map(choices.value.map(({ clave, descripcion }) => [clave, descripcion])))
const heading = useTemplateRef<HTMLElement>('heading')
const form = useTemplateRef<HTMLFormElement>('form')
const addButton = useTemplateRef<InstanceType<typeof AddButton>>('addButton')
const trigger = ref<HTMLElement | null>(null)
const drawerOpen = ref(false)
const editing = ref<StoreRole | null>(null)
const roleName = ref('')
const selected = ref<string[]>([])
const permissionsChanged = computed(() => editing.value !== null &&
  (selected.value.length !== editing.value.permisos.length ||
    editing.value.permisos.some((permission) => !selected.value.includes(permission))))
const problem = ref<ApiProblem | null>(null)
const sending = ref(false)
const notice = ref('')

watch(() => session.can('staff:manage'), (allowed) => {
  if (allowed) void Promise.all([roles.reload(), permissions.reload()])
}, { immediate: true })

function openDrawer(role: StoreRole | null, opener?: HTMLElement): void {
  if (sending.value) return
  trigger.value = opener ?? addButton.value?.button ?? null
  editing.value = role
  roleName.value = role?.nombre ?? ''
  selected.value = [...(role?.permisos ?? [])]
  problem.value = null
  drawerOpen.value = true
}

async function showProblem(issue: ApiProblem): Promise<void> {
  const errors = issue.fieldErrors
  const permissionErrors = Object.entries(errors)
    .filter(([field]) => field === 'permisos' || field.startsWith('permisos.'))
    .flatMap(([, messages]) => messages)
  problem.value = permissionErrors.length
    ? { ...issue, fieldErrors: { ...errors, permisos: [...new Set(permissionErrors)] } }
    : issue
  await nextTick()
  if (form.value) focusFirstInvalidField(form.value, problem.value)
}

async function save(): Promise<void> {
  if (sending.value || !session.can('staff:manage')) return
  if (!selected.value.length) {
    await showProblem({
      kind: 'validation', status: null, type: null, message: 'Revisa los datos del rol.',
      fieldErrors: { permisos: ['Elige al menos un permiso.'] }, requestId: null, retryAfterSeconds: null,
    })
    return
  }

  sending.value = true
  problem.value = null
  notice.value = ''
  const current = editing.value
  const body = { nombre: roleName.value.trim(), permisos: selected.value as RoleFields['permisos'] }
  const result = current
    ? await callApi(() => api.PATCH('/panel/roles/{rol}', {
      params: { path: { rol: current.id } },
      body: permissionsChanged.value ? body : { nombre: body.nombre },
    }))
    : await callApi(() => api.POST('/panel/roles', { body }))
  sending.value = false

  if (result.problem) {
    await showProblem(result.problem)
    return
  }

  const role = result.data.data
  const updated = [...(roles.data.value?.data ?? []).filter((item) => item.id !== role.id), role]
  roles.data.value = { data: updated.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')) }
  drawerOpen.value = false
  notice.value = current ? 'Se guardó el rol ' + role.nombre + '.' : 'Se agregó el rol ' + role.nombre + '.'
}

async function remove(role: StoreRole) {
  const result = await callApi(() => api.DELETE('/panel/roles/{rol}', { params: { path: { rol: role.id } } }))
  if (result.problem?.status === 409) {
    return { data: null, problem: { ...result.problem, message: 'Hay personas con este rol. Asígnales otro rol antes de borrarlo.' } }
  }
  return result
}

async function removed(role: StoreRole): Promise<void> {
  roles.data.value = { data: roles.data.value?.data.filter((item) => item.id !== role.id) ?? [] }
  notice.value = 'Se borró el rol ' + role.nombre + '.'
  await nextTick()
  heading.value?.focus()
}
</script>

<template>
  <div class="panel-roles">
    <div class="panel-head">
      <div>
        <p class="panel-head__eyebrow">Tienda</p>
        <h1 ref="heading" tabindex="-1">Roles y permisos</h1>
        <p class="panel-head__lead">Elige qué puede hacer el personal de tu tienda.</p>
      </div>
    </div>

    <StaffSessionNotice v-if="session.refreshStaffSession || roles.unavailable.value" />
    <template v-else>
      <p class="results-summary status-message" role="status">{{ notice }}</p>
      <LoadingState v-if="roles.loading.value || permissions.loading.value" message="Cargando los roles y permisos…" />
      <ErrorState v-else-if="roles.problem.value" :problem="roles.problem.value" @retry="roles.reload" />
      <ErrorState v-else-if="permissions.problem.value" :problem="permissions.problem.value" @retry="permissions.reload" />
      <template v-else-if="roles.data.value && permissions.data.value">
        <div class="panel-table-heading">
          <h2 id="roles-tabla">Roles de la tienda</h2>
          <AddButton ref="addButton" label="Agregar un rol" @click="openDrawer(null)" />
        </div>
        <div class="panel-table roles-table" role="region" aria-labelledby="roles-tabla" tabindex="0">
          <table aria-labelledby="roles-tabla">
            <thead>
              <tr>
                <th scope="col">Rol</th>
                <th scope="col">Permisos</th>
                <th scope="col">Acciones</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Dueño <span class="panel-state">Fijo</span></th>
                <td>
                  <ul>
                    <li v-for="choice in choices" :key="choice.clave">{{ choice.descripcion }}</li>
                    <li v-if="!descriptions.has('staff:manage')">Administrar el personal y los roles</li>
                  </ul>
                </td>
                <td>—</td>
              </tr>
              <tr v-for="role in roles.data.value.data" :key="role.id">
                <th :id="'rol-' + role.id" scope="row">{{ role.nombre }}</th>
                <td>
                  <ul>
                    <li v-for="permission in role.permisos" :key="permission">{{ descriptions.get(permission) ?? permission }}</li>
                  </ul>
                </td>
                <td>
                  <div class="panel-table__actions">
                    <button type="button" class="button--secondary" aria-haspopup="dialog" :aria-describedby="'rol-' + role.id" @click="openDrawer(role, $event.currentTarget as HTMLElement)">
                      Editar
                    </button>
                    <ConfirmAction
                      label="Borrar"
                      :question="'¿Quieres borrar el rol «' + role.nombre + '»?'"
                      confirm-label="Sí, borrar"
                      :described-by="'rol-' + role.id"
                      :run="() => remove(role)"
                      secondary
                      @done="removed(role)"
                    />
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>

      <SideDrawer
        v-model:open="drawerOpen"
        class="panel-form-drawer"
        :trigger="trigger"
        :title="editing ? 'Editar ' + editing.nombre : 'Agregar un rol'"
        heading-id="rol-form-titulo"
        initial-focus="#rol-nombre"
        scroll-to-trigger
      >
        <form ref="form" class="panel-box" aria-labelledby="rol-form-titulo" novalidate @submit.prevent="save">
          <ProblemNotice v-if="problem" :problem="problem" />
          <div class="panel-form">
            <div class="form-field panel-form__full">
              <label for="rol-nombre">Nombre</label>
              <input id="rol-nombre" v-model="roleName" name="nombre" required v-bind="fieldAttributes(problem, 'nombre')" />
              <FieldError :problem="problem" field="nombre" />
            </div>
            <fieldset class="panel-form__full" v-bind="groupAttributes(problem, 'permisos', 'rol-permisos-ayuda')">
              <legend>Permisos</legend>
              <p id="rol-permisos-ayuda" class="field-hint">Elige al menos un permiso.</p>
              <FieldError :problem="problem" field="permisos" />
              <label v-for="choice in choices" :key="choice.clave" class="checkbox-field">
                <input v-model="selected" type="checkbox" name="permisos" :value="choice.clave" v-bind="fieldAttributes(problem, 'permisos')" />
                <span>{{ choice.descripcion }}</span>
              </label>
            </fieldset>
          </div>
          <p v-if="permissionsChanged" id="rol-aviso-sesion" class="status-message" role="alert">
            Las personas con este rol tendrán que volver a iniciar sesión.
          </p>
          <div class="form-actions panel-form-footer">
            <button type="submit" :aria-disabled="sending || undefined" :aria-describedby="permissionsChanged ? 'rol-aviso-sesion' : undefined">
              {{ sending ? 'Guardando…' : 'Guardar el rol' }}
            </button>
          </div>
        </form>
      </SideDrawer>
    </template>
  </div>
</template>

<style scoped>
.roles-table table {
  min-width: 0;
}

.roles-table :is(th, td) {
  padding-inline: clamp(0.4rem, 2vw, 1.25rem);
  overflow-wrap: break-word;
  vertical-align: top;
}

.roles-table ul {
  margin: 0;
  padding-inline-start: 1em;
}

.roles-table .panel-table__actions {
  justify-content: start;
}
</style>

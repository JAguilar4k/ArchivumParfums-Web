<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'

import { api } from '@/api/client'
import { callApi, fieldAttributes, focusFirstInvalidField, type ApiProblem } from '@/api/problem'
import { useSessionStore } from '@/features/session/store'
import ErrorState from '@/shared/ErrorState.vue'
import FieldError from '@/shared/FieldError.vue'
import LoadingState from '@/shared/LoadingState.vue'
import ProblemNotice from '@/shared/ProblemNotice.vue'
import { usePageTitle } from '@/shared/pageChanges'
import { useApiData } from '@/shared/useApiData'
import ConfirmAction from '../ConfirmAction.vue'
import { useStoreRoles } from '../roles/roles'
import StaffSessionNotice from '../roles/StaffSessionNotice.vue'
import type { Range } from './hours'
import HoursEditor from './HoursEditor.vue'
import { roleLabel, roleValue, type Member } from './member'
import StaffRoleSelect from './StaffRoleSelect.vue'

/**
 * A person of the store in the panel (#11): its name, role and whether it attends appointments, with `PATCH
 * /panel/personal/{persona}`, a confirmation to deactivate or activate it, and the hours it attends (#56) with `GET` and
 * `PUT /panel/personal/{persona}/horario`.
 */
const route = useRoute()
const session = useSessionStore()
const roles = useStoreRoles()
const personId = computed(() => String(route.params.persona))
const detail = useApiData(() => callApi(() => api.GET('/panel/personal/{persona}', { params: { path: { persona: personId.value } } })))

const member = computed(() => detail.data.value?.data ?? null)
const form = useTemplateRef<HTMLFormElement>('form')
const heading = useTemplateRef<HTMLElement>('heading')
const nombre = ref('')
const selectedRole = ref('')
const roleChanged = computed(() => member.value !== null && selectedRole.value !== roleValue(member.value))
const atiende = ref(false)
const problem = ref<ApiProblem | null>(null)
const sending = ref(false)
const notice = ref('')

usePageTitle(() => member.value?.nombre)

watch(member, (value) => {
  if (!value) return
  nombre.value = value.nombre
  selectedRole.value = roleValue(value)
  atiende.value = value.atiende_citas
})

async function changed(value: Member, message: string): Promise<void> {
  detail.data.value = { data: value }
  notice.value = message
  await nextTick()
  heading.value?.focus()
}

async function submit(): Promise<void> {
  if (sending.value || !session.can('staff:manage')) return

  sending.value = true
  problem.value = null
  const outcome = await callApi(() =>
    api.PATCH('/panel/personal/{persona}', {
      params: { path: { persona: personId.value } },
      body: {
        nombre: nombre.value.trim(),
        atiende_citas: atiende.value,
        ...(roleChanged.value ? { rol: selectedRole.value } : {}),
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

  await changed(outcome.data.data, 'Se guardaron los datos de la persona.')
}

const toggle = () =>
  callApi(() =>
    api.PATCH('/panel/personal/{persona}', { params: { path: { persona: personId.value } }, body: { activo: !member.value?.activo } }),
  )

const loadHours = () => callApi(() => api.GET('/panel/personal/{persona}/horario', { params: { path: { persona: personId.value } } }))
const saveHours = (tramos: Range[]) =>
  callApi(() => api.PUT('/panel/personal/{persona}/horario', { params: { path: { persona: personId.value } }, body: { tramos } }))

const canManageStaff = computed(() => session.can('staff:manage'))
watch([personId, canManageStaff], ([, allowed]) => {
  notice.value = ''
  if (allowed) void detail.reload()
}, { immediate: true })

watch(canManageStaff, (allowed) => {
  if (allowed) void roles.reload()
}, { immediate: true })
</script>

<template>
  <div class="panel-member">
    <template v-if="session.refreshStaffSession">
      <h1>Personal</h1>
      <StaffSessionNotice />
    </template>
    <LoadingState v-else-if="detail.loading.value" message="Cargando la persona…" />
    <ErrorState v-else-if="detail.problem.value" :problem="detail.problem.value" @retry="detail.reload" />
    <template v-else-if="member">
      <nav class="breadcrumbs" aria-label="Ubicación">
        <ol>
          <li><RouterLink :to="{ name: 'panel-staff' }">Personal</RouterLink></li>
          <li><span aria-current="page">{{ member.nombre }}</span></li>
        </ol>
      </nav>
      <div class="panel-head">
        <div>
          <p class="panel-head__eyebrow">Tienda</p>
          <h1 ref="heading" tabindex="-1">{{ member.nombre }}</h1>
          <p class="panel-head__lead">
            {{ roleLabel(member) }} ·
            {{ member.correo }} ·
            <span class="panel-state" :class="member.activo ? 'panel-state--ok' : 'panel-state--off'">
              {{ member.activo ? 'Activa' : 'Inactiva, no puede iniciar sesión' }}
            </span>
          </p>
        </div>
        <div class="panel-head__actions">
          <ConfirmAction
            :label="member.activo ? 'Desactivar la cuenta' : 'Activar la cuenta'"
            :question="member.activo
              ? `${member.nombre} ya no podrá iniciar sesión ni recibir citas. ¿Continuar?`
              : `${member.nombre} vuelve a poder iniciar sesión. ¿Continuar?`"
            :confirm-label="member.activo ? 'Sí, desactivar' : 'Sí, activar'"
            :run="toggle"
            secondary
            @done="(result) => changed(result.data, result.data.activo ? 'La cuenta quedó activa.' : 'La cuenta quedó inactiva.')"
          />
        </div>
      </div>
    </template>
    <p class="results-summary status-message" role="status">{{ notice }}</p>

    <template v-if="!session.refreshStaffSession && !detail.loading.value && !detail.problem.value && member">
      <form ref="form" class="panel-box" aria-labelledby="persona-datos-titulo" novalidate @submit.prevent="submit">
        <h2 id="persona-datos-titulo">Datos</h2>
        <ProblemNotice v-if="problem" :problem="problem" />
        <div class="panel-form">
          <div class="form-field panel-form__full">
            <label for="persona-editar-nombre">Nombre</label>
            <input id="persona-editar-nombre" v-model="nombre" name="nombre" type="text" autocomplete="off" required v-bind="fieldAttributes(problem, 'nombre')" />
            <FieldError :problem="problem" field="nombre" />
          </div>
          <div>
            <LoadingState v-if="roles.loading.value" message="Cargando los roles…" />
            <ErrorState v-else-if="roles.problem.value && !roles.unavailable.value" :problem="roles.problem.value" @retry="roles.reload" />
            <StaffRoleSelect
              id="persona-editar-rol"
              v-model="selectedRole"
              :roles="roles.data.value?.data ?? []"
              :legacy="roles.unavailable.value"
              :disabled="sending || roles.loading.value || Boolean(roles.problem.value && !roles.unavailable.value)"
              :current-name="roleLabel(member)"
              :problem="problem"
            />
          </div>
          <fieldset>
            <legend>Citas</legend>
            <label class="checkbox-field"><input v-model="atiende" type="checkbox" name="atiende_citas" /> Atiende citas de prueba</label>
            <FieldError :problem="problem" field="atiende_citas" />
          </fieldset>
        </div>
        <p v-if="roleChanged" id="persona-aviso-sesion" class="status-message" role="alert">
          Esta persona tendrá que volver a iniciar sesión.
        </p>
        <div class="form-actions panel-form-footer">
          <button type="submit" :aria-disabled="sending || undefined" :aria-describedby="roleChanged ? 'persona-aviso-sesion' : undefined">
            {{ sending ? 'Guardando…' : 'Guardar los datos' }}
          </button>
        </div>
      </form>

      <HoursEditor
        v-if="session.can('business:configure')"
        :key="member.id"
        :title="`Horario de ${member.nombre}`"
        intro="Las horas en que esta persona atiende citas, dentro del horario de la tienda."
        :load="loadHours"
        :save="saveHours"
      />
    </template>
  </div>
</template>

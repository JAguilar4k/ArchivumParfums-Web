<script setup lang="ts">
import { computed } from 'vue'

import { fieldAttributes, type ApiProblem } from '@/api/problem'
import FieldError from '@/shared/FieldError.vue'
import type { StoreRole } from '../roles/roles'

const props = defineProps<{
  id: string
  roles: StoreRole[]
  legacy: boolean
  disabled: boolean
  problem: ApiProblem | null
  currentName?: string
}>()
const role = defineModel<string>({ required: true })
const hasOption = computed(() => !role.value || role.value === 'dueno' ||
  (props.legacy && role.value === 'colaborador') || props.roles.some((item) => item.id === role.value))
</script>

<template>
  <div class="form-field">
    <label :for="id">Rol</label>
    <select :id="id" v-model="role" name="rol" required :disabled="disabled" v-bind="fieldAttributes(problem, 'rol')">
      <option value="" disabled>Elige un rol</option>
      <option value="dueno">Dueño</option>
      <option v-if="legacy" value="colaborador">Colaborador</option>
      <option v-for="item in roles" :key="item.id" :value="item.id">{{ item.nombre }}</option>
      <option v-if="!hasOption" :value="role">{{ currentName }}</option>
    </select>
    <FieldError :problem="problem" field="rol" />
  </div>
</template>

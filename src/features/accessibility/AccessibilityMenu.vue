<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'

import SideDrawer from '@/shared/SideDrawer.vue'
import StoreIcon from '@/shared/StoreIcon.vue'
import { useAccessibility, type AccessibilityName } from './options'

const props = defineProps<{ dark: boolean }>()
const emit = defineEmits<{ 'update:dark': [dark: boolean] }>()

const { state, reset } = useAccessibility()
const open = ref(false)
const trigger = useTemplateRef<HTMLButtonElement>('trigger')

const colors = computed({
  get: () => (props.dark ? 'oscuro' : 'claro'),
  set: (value: string) => emit('update:dark', value === 'oscuro'),
})

const groups: {
  name: AccessibilityName
  legend: string
  hint?: string
  choices: { value: string; label: string; sample?: string }[]
}[] = [
  {
    name: 'letra',
    legend: 'Tamaño del texto',
    choices: [
      { value: 'a', label: 'Normal', sample: 'A' },
      { value: 'aa', label: 'Grande', sample: 'AA' },
      { value: 'aaa', label: 'Muy grande', sample: 'AAA' },
    ],
  },
  {
    name: 'movimiento',
    legend: 'Animaciones',
    hint: 'Detenidas: el aviso superior queda quieto y las tarjetas no se mueven al pasar el cursor.',
    choices: [{ value: 'on', label: 'Activadas' }, { value: 'off', label: 'Detenidas' }],
  },
  {
    name: 'contraste',
    legend: 'Contraste',
    hint: 'Alto: textos más oscuros o más claros y bordes más visibles.',
    choices: [{ value: 'normal', label: 'Normal' }, { value: 'alto', label: 'Alto' }],
  },
]

const switches: { name: 'espaciado' | 'enlaces' | 'titulos'; label: string; on: string; off: string }[] = [
  { name: 'espaciado', label: 'Más espacio entre líneas, letras y palabras', on: 'si', off: 'no' },
  { name: 'enlaces', label: 'Subrayar todos los enlaces', on: 'si', off: 'no' },
  { name: 'titulos', label: 'Títulos con letra sencilla', on: 'sencillos', off: 'normales' },
]

function choose(name: AccessibilityName, value: string): void {
  Object.assign(state, { [name]: value })
}

function toggle(item: (typeof switches)[number], on: boolean): void {
  Object.assign(state, { [item.name]: on ? item.on : item.off })
}

function restore(): void {
  reset()
  emit('update:dark', true)
}
</script>

<template>
  <button
    ref="trigger"
    type="button"
    class="header-tool accessibility-trigger"
    aria-haspopup="dialog"
    @click="open = true"
  >
    <StoreIcon name="access" :size="20" />
    <span class="accessibility-trigger__label">Accesibilidad</span>
  </button>
  <SideDrawer
    v-model:open="open"
    :trigger="trigger"
    title="Accesibilidad"
    heading-id="accessibility-title"
    close-label="Cerrar las opciones de accesibilidad"
  >
    <div class="accessibility-menu">
      <p class="accessibility-menu__intro">
        La tienda se muestra de forma normal. Activa solo lo que te sirva; queda guardado en este navegador.
      </p>
      <fieldset v-for="group in groups" :key="group.name" class="accessibility-menu__group">
        <legend>{{ group.legend }}</legend>
        <p v-if="group.hint" :id="`accessibility-hint-${group.name}`" class="accessibility-menu__hint">{{ group.hint }}</p>
        <div class="accessibility-menu__choices">
          <label v-for="choice in group.choices" :key="choice.value">
            <input
              type="radio"
              :name="`accesibilidad-${group.name}`"
              :value="choice.value"
              :checked="state[group.name] === choice.value"
              :aria-describedby="group.hint ? `accessibility-hint-${group.name}` : undefined"
              @change="choose(group.name, choice.value)"
            />
            <span>
              <i v-if="choice.sample" :class="`accessibility-menu__sample accessibility-menu__sample--${choice.value}`" aria-hidden="true">{{ choice.sample }}</i>
              {{ choice.label }}
            </span>
          </label>
        </div>
      </fieldset>
      <fieldset class="accessibility-menu__group">
        <legend>Colores</legend>
        <p id="accessibility-hint-colores" class="accessibility-menu__hint">Claro: fondo marfil y texto oscuro.</p>
        <div class="accessibility-menu__choices">
          <label v-for="choice in [{ value: 'oscuro', label: 'Oscuro' }, { value: 'claro', label: 'Claro' }]" :key="choice.value">
            <input
              v-model="colors"
              type="radio"
              name="accesibilidad-colores"
              :value="choice.value"
              aria-describedby="accessibility-hint-colores"
            />
            <span>{{ choice.label }}</span>
          </label>
        </div>
      </fieldset>
      <fieldset class="accessibility-menu__group">
        <legend>Lectura</legend>
        <label v-for="item in switches" :key="item.name" class="accessibility-menu__switch">
          <input
            type="checkbox"
            role="switch"
            :checked="state[item.name] === item.on"
            @change="toggle(item, ($event.target as HTMLInputElement).checked)"
          />
          <span class="accessibility-menu__track" aria-hidden="true"></span>
          <span>{{ item.label }}</span>
        </label>
      </fieldset>
    </div>
    <template #footer>
      <div class="accessibility-menu__actions">
        <button type="button" class="button--secondary" @click="restore">Restablecer</button>
        <button type="button" @click="open = false">Listo</button>
      </div>
    </template>
  </SideDrawer>
</template>

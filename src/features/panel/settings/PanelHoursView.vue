<script setup lang="ts">
import { api } from '@/api/client'
import { callApi } from '@/api/problem'
import type { Range } from './hours'
import HoursEditor from './HoursEditor.vue'

const loadHours = () => callApi(() => api.GET('/panel/horario'))
const saveHours = (tramos: Range[]) => callApi(() => api.PUT('/panel/horario', { body: { tramos } }))
</script>

<template>
  <div>
    <div class="panel-head">
      <div>
        <p class="panel-head__eyebrow">Tienda</p>
        <h1>Horarios</h1>
      </div>
    </div>
    <HoursEditor
      title="Horario de la tienda"
      intro="Define los tramos en que la tienda atiende citas cada día. Un día sin tramos queda cerrado."
      :load="loadHours"
      :save="saveHours"
    />
  </div>
</template>

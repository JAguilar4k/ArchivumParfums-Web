<script setup lang="ts">
import { formatHour } from '@/features/appointments/time'
import { perfumesOf, staffStatusLabel, statusClass, type AgendaAppointment } from './agenda'

/** An appointment of the agenda, with its actions in the slot. */
defineProps<{ appointment: AgendaAppointment; showPerson: boolean }>()
</script>

<template>
  <article class="agenda-card" :class="{ 'agenda-card--off': appointment.estado === 'cancelada' }" :aria-labelledby="`cita-${appointment.id}`">
    <p :id="`cita-${appointment.id}`" class="agenda-card__title">
      <span class="agenda-card__hour">{{ formatHour(appointment.inicia_en) }} a {{ formatHour(appointment.termina_en) }}</span>
      · {{ appointment.cliente.nombre }}
    </p>
    <p>{{ appointment.servicio.nombre }}</p>
    <p v-if="perfumesOf(appointment).length">Llevar: {{ perfumesOf(appointment).map((perfume) => perfume.name).join(', ') }}</p>
    <p v-else>Sin perfumes elegidos</p>
    <p v-if="showPerson">Atiende: {{ appointment.persona.nombre }}</p>
    <p><span class="panel-state" :class="statusClass(appointment.estado)">{{ staffStatusLabel(appointment.estado) }}</span></p>
    <slot />
  </article>
</template>

<style scoped>
.agenda-card {
  display: grid;
  gap: 0.25rem;
  padding: 0.75rem;
  border-inline-start: 3px solid var(--color-accent);
  background: var(--color-surface-alt);
  overflow-wrap: break-word;
}

.agenda-card--off {
  border-inline-start-color: var(--color-border);
}

.agenda-card p {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 0.9375rem;
}

.agenda-card .agenda-card__title {
  color: var(--color-text);
  font-weight: 700;
}

.agenda-card__hour {
  font-variant-numeric: tabular-nums;
}
</style>

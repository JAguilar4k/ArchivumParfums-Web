<script setup lang="ts">
import { RouterView } from 'vue-router'

import SidebarLayout from '@/shared/SidebarLayout.vue'

const groups = [
  {
    id: 'purchases',
    label: 'Compras',
    links: [
      { name: 'orders', label: 'Mis pedidos', icon: 'bag', under: ['order'] },
      { name: 'my-packs', label: 'Mis paquetes', icon: 'box' },
    ],
  },
  {
    id: 'appointments',
    label: 'Citas',
    links: [
      { name: 'appointments', label: 'Mis citas', icon: 'calendar', under: ['appointment', 'reschedule-appointment'] },
      { name: 'past-appointments', label: 'Mis citas pasadas', icon: 'clock' },
      { name: 'waitlist', label: 'Lista de espera', icon: 'list' },
    ],
  },
  {
    id: 'account',
    label: 'Cuenta',
    links: [
      { name: 'notices', label: 'Mis avisos', icon: 'chat' },
      { name: 'account-data', label: 'Mis datos', icon: 'account' },
    ],
  },
] as const
</script>

<template>
  <SidebarLayout label="Secciones de mi cuenta" menu-label="Mi cuenta" :groups="groups">
    <RouterView />
  </SidebarLayout>
</template>

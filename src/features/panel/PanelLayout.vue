<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, RouterView } from 'vue-router'

import { useSessionStore } from '@/features/session/store'
import SidebarLayout from '@/shared/SidebarLayout.vue'
import StoreIcon from '@/shared/StoreIcon.vue'

import './panel.css'

const session = useSessionStore()

const all = [
  {
    id: 'citas',
    label: 'Agenda',
    links: [{ name: 'agenda', label: 'Agenda', icon: 'calendar', under: [] }],
  },
  {
    id: 'ventas',
    label: 'Ventas',
    links: [
      { name: 'panel-orders', label: 'Pedidos', icon: 'bag', under: ['panel-order'] },
      { name: 'panel-sold-packs', label: 'Paquetes vendidos', icon: 'box', under: [] },
      { name: 'panel-reports', label: 'Reportes', icon: 'chart', under: [] },
    ],
  },
  {
    id: 'catalogo',
    label: 'Catálogo',
    links: [
      { name: 'panel-perfumes', label: 'Perfumes', icon: 'perfume', under: ['panel-perfume', 'panel-perfume-new'] },
      { name: 'panel-catalog-imports', label: 'Importar catálogo', icon: 'upload', under: ['panel-catalog-import'] },
      { name: 'panel-bottles', label: 'Botellas para decants', icon: 'drop', under: ['panel-bottle'] },
      { name: 'panel-packs', label: 'Paquetes de decants', icon: 'box', under: [] },
    ],
  },
  {
    id: 'compras',
    label: 'Compras',
    links: [
      { name: 'panel-suppliers', label: 'Proveedores', icon: 'people', under: [] },
      { name: 'panel-purchase-orders', label: 'Órdenes de compra', icon: 'list', under: ['panel-purchase-order'] },
    ],
  },
  {
    id: 'tienda',
    label: 'Tienda',
    links: [
      { name: 'panel-services', label: 'Servicios', icon: 'list', under: [] },
      { name: 'panel-hours', label: 'Horarios', icon: 'clock', under: [] },
      { name: 'panel-blocks', label: 'Bloqueos de agenda', icon: 'calendar', under: [] },
      { name: 'panel-staff', label: 'Personal', icon: 'people', under: ['panel-member'] },
      { name: 'panel-store', label: 'Datos y ajustes', icon: 'shop', under: [] },
    ],
  },
] as const

// A collaborator only opens the agenda (#13); the API decides the permissions all the same.
const isPlatform = computed(() => session.role === 'administrador_plataforma')
const groups = computed(() => {
  if (isPlatform.value) {
    return [{
      id: 'plataforma',
      label: 'Plataforma',
      links: [{ name: 'platform-businesses', label: 'Tiendas', icon: 'shop', under: [] }],
    }] as const
  }

  return all.filter((group) => session.role === 'dueno' || group.id === 'citas')
})

const roleLabel = computed(() => {
  if (isPlatform.value) return 'Administrador de la plataforma'
  return session.role === 'dueno' ? 'Dueño' : 'Colaborador'
})
</script>

<template>
  <SidebarLayout
    class="panel"
    :label="isPlatform ? 'Secciones de la plataforma' : 'Secciones del panel'"
    :menu-label="isPlatform ? 'Menú de la plataforma' : 'Menú del panel'"
    :groups="groups"
  >
    <template #identity>
      <div class="panel__store">
        <p class="panel__store-name">{{ isPlatform ? 'Administración' : session.account?.tienda?.nombre ?? 'Tu tienda' }}</p>
        <RouterLink
          v-if="!isPlatform && session.account?.tienda?.slug"
          class="panel__shop action-link"
          :to="{ name: 'store-home', params: { tienda: session.account.tienda.slug } }"
        >
          <StoreIcon name="shop" :size="20" /> Ver la tienda
        </RouterLink>
        <p class="panel__identity">
          <StoreIcon name="account" :size="20" />
          <span>
            <strong>{{ session.account?.nombre }}</strong>
            <span class="panel__store-role">{{ roleLabel }}</span>
          </span>
        </p>
      </div>
    </template>
    <RouterView />
  </SidebarLayout>
</template>

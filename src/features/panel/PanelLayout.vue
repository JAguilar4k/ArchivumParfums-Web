<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, RouterView, useRoute } from 'vue-router'

import { useSessionStore } from '@/features/session/store'

import './panel.css'

/**
 * The frame of the panel of the store (#12): the sections on one side and the view on the other. A section is
 * marked as the current page in its own list and in the views under it, such as an order inside "Pedidos". The
 * names of the groups are not headings, so the first heading of the page stays the title of the view.
 */
const session = useSessionStore()
const route = useRoute()

const all = [
  {
    id: 'citas',
    label: 'Citas',
    links: [{ name: 'agenda', label: 'Agenda', under: [] }],
  },
  {
    id: 'ventas',
    label: 'Ventas',
    links: [
      { name: 'panel-orders', label: 'Pedidos', under: ['panel-order'] },
      { name: 'panel-sold-packs', label: 'Paquetes vendidos', under: [] },
      { name: 'panel-reports', label: 'Reportes', under: [] },
    ],
  },
  {
    id: 'catalogo',
    label: 'Catálogo',
    links: [
      { name: 'panel-perfumes', label: 'Perfumes', under: ['panel-perfume', 'panel-perfume-new'] },
      { name: 'panel-catalog-imports', label: 'Importar catálogo', under: ['panel-catalog-import'] },
      { name: 'panel-bottles', label: 'Botellas para decants', under: ['panel-bottle'] },
      { name: 'panel-packs', label: 'Paquetes de decants', under: [] },
    ],
  },
  {
    id: 'compras',
    label: 'Compras',
    links: [
      { name: 'panel-suppliers', label: 'Proveedores', under: [] },
      { name: 'panel-purchase-orders', label: 'Órdenes de compra', under: ['panel-purchase-order'] },
    ],
  },
  {
    id: 'tienda',
    label: 'Tienda',
    links: [
      { name: 'panel-services', label: 'Servicios y horario', under: [] },
      { name: 'panel-blocks', label: 'Bloqueos de agenda', under: [] },
      { name: 'panel-staff', label: 'Personal', under: ['panel-member'] },
      { name: 'panel-store', label: 'Datos y ajustes', under: [] },
    ],
  },
] as const

// A collaborator only opens the agenda (#13); the API decides the permissions all the same.
const groups = computed(() => all.filter((group) => session.role === 'dueno' || group.id === 'citas'))

const current = computed(() => String(route.name ?? ''))

function isCurrent(link: { name: string; under: readonly string[] }): boolean {
  return current.value === link.name || link.under.includes(current.value)
}
</script>

<template>
  <div class="panel">
    <div class="panel__side">
      <p class="panel__store">
        <span class="panel__store-name">{{ session.account?.tienda?.nombre ?? 'Tu tienda' }}</span>
        <span class="panel__store-role">{{ session.role === 'dueno' ? 'Panel de la tienda' : 'Agenda del personal' }}</span>
      </p>
      <nav aria-label="Secciones del panel">
        <div class="panel__groups">
          <div v-for="group in groups" :key="group.id" class="panel__group">
            <p :id="`panel-grupo-${group.id}`" class="panel__group-label">{{ group.label }}</p>
            <ul :aria-labelledby="`panel-grupo-${group.id}`">
              <li v-for="link in group.links" :key="link.name">
                <RouterLink :to="{ name: link.name }" :aria-current="isCurrent(link) ? 'page' : undefined">
                  {{ link.label }}
                </RouterLink>
              </li>
            </ul>
          </div>
        </div>
      </nav>
    </div>
    <div class="panel__main">
      <RouterView />
    </div>
  </div>
</template>

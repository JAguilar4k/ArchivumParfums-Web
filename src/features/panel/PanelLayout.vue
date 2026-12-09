<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, RouterView } from 'vue-router'

import { visiblePanelGroups } from '@/features/session/panelAccess'
import { useSessionStore } from '@/features/session/store'
import SidebarLayout from '@/shared/SidebarLayout.vue'
import StoreIcon from '@/shared/StoreIcon.vue'

import './panel.css'

const session = useSessionStore()

const isPlatform = computed(() => session.role === 'administrador_plataforma')
const groups = computed(() => {
  if (isPlatform.value) {
    return [{
      id: 'plataforma',
      label: 'Plataforma',
      links: [{ name: 'platform-businesses', label: 'Tiendas', icon: 'shop', under: [] }],
    }] as const
  }

  return visiblePanelGroups(session)
})

const roleLabel = computed(() => {
  if (isPlatform.value) return 'Administrador de la plataforma'
  return session.account?.rol_nombre ?? (session.role === 'dueno' ? 'Dueño' : 'Colaborador')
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

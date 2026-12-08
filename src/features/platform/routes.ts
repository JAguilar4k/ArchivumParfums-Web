import type { RouteRecordRaw } from 'vue-router'

/**
 * The businesses of the whole platform (#347). Only the administrator of the platform opens it; the API checks the
 * same with the ability `platform:businesses`.
 */
export const platformRoutes: RouteRecordRaw[] = [
  {
    path: '/plataforma/tiendas',
    component: () => import('@/features/panel/PanelLayout.vue'),
    meta: { roles: ['administrador_plataforma'], screenHelp: true },
    children: [{
      path: '',
      name: 'platform-businesses',
      component: () => import('./BusinessesView.vue'),
      meta: { title: 'Tiendas de la plataforma' },
    }],
  },
]

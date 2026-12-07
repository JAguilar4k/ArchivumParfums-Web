import type { RouteRecordRaw } from 'vue-router'

/** The notices of the customer (#19). */
export const noticeRoutes: RouteRecordRaw[] = [
  {
    path: '/cuenta/avisos',
    name: 'notices',
    component: () => import('./NoticesView.vue'),
    meta: { roles: ['cliente'], title: 'Mis avisos' },
  },
]

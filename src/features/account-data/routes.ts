import type { RouteRecordRaw } from 'vue-router'

/** The personal data of the customer (#19). */
export const accountDataRoutes: RouteRecordRaw[] = [
  {
    path: '/cuenta/datos',
    name: 'account-data',
    component: () => import('./AccountDataView.vue'),
    meta: { roles: ['cliente'], title: 'Mis datos' },
  },
]

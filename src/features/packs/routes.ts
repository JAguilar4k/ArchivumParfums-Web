import type { RouteRecordRaw } from 'vue-router'

export const storePacksRoute: RouteRecordRaw = {
  path: 'paquetes',
  name: 'store-packs',
  component: () => import('./StorePacksView.vue'),
  meta: { title: 'Paquetes de decants' },
}

export const myPacksRoute: RouteRecordRaw = {
  path: '/cuenta/paquetes-comprados',
  name: 'my-packs',
  component: () => import('./MyPacksView.vue'),
  meta: { roles: ['cliente'], title: 'Mis paquetes' },
}

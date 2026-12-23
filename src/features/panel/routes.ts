import type { RouteRecordRaw } from 'vue-router'

import { agendaRoute } from '@/features/agenda/routes'
import { calendarRoutes } from '@/features/calendar/routes'

export const panelRoutes: RouteRecordRaw[] = [
  {
    path: '/panel',
    component: () => import('./PanelLayout.vue'),
    meta: { roles: ['dueno', 'colaborador'], screenHelp: true },
    children: [
      { path: '', name: 'panel', component: () => import('@/shared/ForbiddenView.vue') },
      agendaRoute,
      ...calendarRoutes,
      {
        path: 'pedidos',
        name: 'panel-orders',
        component: () => import('./orders/PanelOrdersView.vue'),
        meta: { title: 'Pedidos de la tienda', permissions: ['orders:manage'] },
      },
      {
        path: 'pedidos/:pedido',
        name: 'panel-order',
        component: () => import('./orders/PanelOrderView.vue'),
        // The view replaces it with the date of the order once it arrives.
        meta: { title: 'Pedido de la tienda', permissions: ['orders:manage'] },
      },
      {
        path: 'perfumes',
        name: 'panel-perfumes',
        component: () => import('./catalog/PanelPerfumesView.vue'),
        meta: { title: 'Perfumes de la tienda', permissions: ['catalog:manage'] },
      },
      {
        path: 'perfumes/nuevo',
        name: 'panel-perfume-new',
        component: () => import('./catalog/PanelPerfumeView.vue'),
        meta: { title: 'Agregar un perfume', permissions: ['catalog:manage'] },
      },
      {
        path: 'perfumes/:perfume',
        name: 'panel-perfume',
        component: () => import('./catalog/PanelPerfumeView.vue'),
        meta: { title: 'Perfume de la tienda', permissions: ['catalog:manage'] },
      },
      {
        path: 'importaciones',
        name: 'panel-catalog-imports',
        component: () => import('./catalog-imports/PanelCatalogImportsView.vue'),
        meta: { title: 'Importar catálogo', permissions: ['catalog:manage'] },
      },
      {
        path: 'importaciones/:importacion',
        name: 'panel-catalog-import',
        component: () => import('./catalog-imports/PanelCatalogImportView.vue'),
        meta: { title: 'Vista previa de la importación', permissions: ['catalog:manage'] },
      },
      {
        path: 'botellas',
        name: 'panel-bottles',
        component: () => import('./bottles/PanelBottlesView.vue'),
        meta: { title: 'Botellas para decants', permissions: ['catalog:manage'] },
      },
      {
        path: 'botellas/:botella',
        name: 'panel-bottle',
        component: () => import('./bottles/PanelBottleView.vue'),
        meta: { title: 'Botella para decants', permissions: ['catalog:manage'] },
      },
      {
        path: 'paquetes',
        name: 'panel-packs',
        component: () => import('./packs/PanelPacksView.vue'),
        meta: { title: 'Paquetes de decants', permissions: ['packs:manage'] },
      },
      {
        path: 'paquetes-vendidos',
        name: 'panel-sold-packs',
        component: () => import('./packs/PanelSoldPacksView.vue'),
        meta: { title: 'Paquetes vendidos', permissions: ['packs:manage'] },
      },
      {
        path: 'reportes',
        name: 'panel-reports',
        component: () => import('./reports/PanelReportsView.vue'),
        meta: { title: 'Reportes', permissions: ['reports:view'] },
      },
      {
        path: 'proveedores',
        name: 'panel-suppliers',
        component: () => import('./suppliers/PanelSuppliersView.vue'),
        meta: { title: 'Proveedores', permissions: ['catalog:manage'] },
      },
      {
        path: 'ordenes-de-compra',
        name: 'panel-purchase-orders',
        component: () => import('./suppliers/PanelPurchaseOrdersView.vue'),
        meta: { title: 'Órdenes de compra', permissions: ['catalog:manage'] },
      },
      {
        path: 'ordenes-de-compra/:orden',
        name: 'panel-purchase-order',
        component: () => import('./suppliers/PanelPurchaseOrderView.vue'),
        meta: { title: 'Orden de compra', permissions: ['catalog:manage'] },
      },
      {
        path: 'tienda',
        name: 'panel-store',
        component: () => import('./settings/PanelStoreView.vue'),
        meta: { title: 'Datos y ajustes de la tienda', permissions: ['business:configure'] },
      },
      {
        path: 'servicios',
        name: 'panel-services',
        component: () => import('./settings/PanelServicesView.vue'),
        meta: { title: 'Servicios', permissions: ['business:configure'] },
      },
      {
        path: 'horarios',
        name: 'panel-hours',
        component: () => import('./settings/PanelHoursView.vue'),
        meta: { title: 'Horarios', permissions: ['business:configure'] },
      },
      {
        path: 'bloqueos',
        name: 'panel-blocks',
        component: () => import('./settings/PanelBlocksView.vue'),
        meta: { title: 'Bloqueos de agenda', permissions: ['business:configure'] },
      },
      {
        path: 'personal',
        name: 'panel-staff',
        component: () => import('./settings/PanelStaffView.vue'),
        meta: { title: 'Personal de la tienda', permissions: ['staff:manage'] },
      },
      {
        path: 'roles',
        name: 'panel-roles',
        component: () => import('./roles/PanelRolesView.vue'),
        meta: { title: 'Roles y permisos', permissions: ['staff:manage'] },
      },
      {
        path: 'personal/:persona',
        name: 'panel-member',
        component: () => import('./settings/PanelMemberView.vue'),
        meta: { title: 'Persona de la tienda', permissions: ['staff:manage'] },
      },
    ],
  },
]

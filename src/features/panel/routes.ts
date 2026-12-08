import type { RouteRecordRaw } from 'vue-router'

import { agendaRoute } from '@/features/agenda/routes'

/**
 * The panel of the store (#12), for its owner. Every view asks for a session with the role `dueno`, which the children
 * inherit, except the agenda (#13), which also opens for a collaborator; a collaborator who opens one by its address sees "Sin permiso", and the API answers 403 all the same
 * (abilities `orders:manage`, `payments:record`, `catalog:manage` and `business:configure`).
 */
export const panelRoutes: RouteRecordRaw[] = [
  {
    path: '/panel',
    component: () => import('./PanelLayout.vue'),
    meta: { roles: ['dueno'], screenHelp: true },
    children: [
      { path: '', name: 'panel', redirect: { name: 'panel-orders' } },
      agendaRoute,
      {
        path: 'pedidos',
        name: 'panel-orders',
        component: () => import('./orders/PanelOrdersView.vue'),
        meta: { title: 'Pedidos de la tienda' },
      },
      {
        path: 'pedidos/:pedido',
        name: 'panel-order',
        component: () => import('./orders/PanelOrderView.vue'),
        // The view replaces it with the date of the order once it arrives.
        meta: { title: 'Pedido de la tienda' },
      },
      {
        path: 'perfumes',
        name: 'panel-perfumes',
        component: () => import('./catalog/PanelPerfumesView.vue'),
        meta: { title: 'Perfumes de la tienda' },
      },
      {
        path: 'perfumes/nuevo',
        name: 'panel-perfume-new',
        component: () => import('./catalog/PanelPerfumeView.vue'),
        meta: { title: 'Agregar un perfume' },
      },
      {
        path: 'perfumes/:perfume',
        name: 'panel-perfume',
        component: () => import('./catalog/PanelPerfumeView.vue'),
        meta: { title: 'Perfume de la tienda' },
      },
      {
        path: 'importaciones',
        name: 'panel-catalog-imports',
        component: () => import('./catalog-imports/PanelCatalogImportsView.vue'),
        meta: { title: 'Importar catálogo' },
      },
      {
        path: 'importaciones/:importacion',
        name: 'panel-catalog-import',
        component: () => import('./catalog-imports/PanelCatalogImportView.vue'),
        meta: { title: 'Vista previa de la importación' },
      },
      {
        path: 'botellas',
        name: 'panel-bottles',
        component: () => import('./bottles/PanelBottlesView.vue'),
        meta: { title: 'Botellas para decants' },
      },
      {
        path: 'botellas/:botella',
        name: 'panel-bottle',
        component: () => import('./bottles/PanelBottleView.vue'),
        meta: { title: 'Botella para decants' },
      },
      {
        path: 'paquetes',
        name: 'panel-packs',
        component: () => import('./packs/PanelPacksView.vue'),
        meta: { title: 'Paquetes de decants' },
      },
      {
        path: 'paquetes-vendidos',
        name: 'panel-sold-packs',
        component: () => import('./packs/PanelSoldPacksView.vue'),
        meta: { title: 'Paquetes vendidos' },
      },
      {
        path: 'reportes',
        name: 'panel-reports',
        component: () => import('./reports/PanelReportsView.vue'),
        meta: { title: 'Reportes' },
      },
      {
        path: 'proveedores',
        name: 'panel-suppliers',
        component: () => import('./suppliers/PanelSuppliersView.vue'),
        meta: { title: 'Proveedores' },
      },
      {
        path: 'ordenes-de-compra',
        name: 'panel-purchase-orders',
        component: () => import('./suppliers/PanelPurchaseOrdersView.vue'),
        meta: { title: 'Órdenes de compra' },
      },
      {
        path: 'ordenes-de-compra/:orden',
        name: 'panel-purchase-order',
        component: () => import('./suppliers/PanelPurchaseOrderView.vue'),
        meta: { title: 'Orden de compra' },
      },
      {
        path: 'tienda',
        name: 'panel-store',
        component: () => import('./settings/PanelStoreView.vue'),
        meta: { title: 'Datos y ajustes de la tienda' },
      },
      {
        path: 'servicios',
        name: 'panel-services',
        component: () => import('./settings/PanelServicesView.vue'),
        meta: { title: 'Servicios' },
      },
      {
        path: 'horarios',
        name: 'panel-hours',
        component: () => import('./settings/PanelHoursView.vue'),
        meta: { title: 'Horarios' },
      },
      {
        path: 'bloqueos',
        name: 'panel-blocks',
        component: () => import('./settings/PanelBlocksView.vue'),
        meta: { title: 'Bloqueos de agenda' },
      },
      {
        path: 'personal',
        name: 'panel-staff',
        component: () => import('./settings/PanelStaffView.vue'),
        meta: { title: 'Personal de la tienda' },
      },
      {
        path: 'personal/:persona',
        name: 'panel-member',
        component: () => import('./settings/PanelMemberView.vue'),
        meta: { title: 'Persona de la tienda' },
      },
    ],
  },
]

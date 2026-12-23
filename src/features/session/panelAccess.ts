import type { components } from '@/api/schema'
import type { Role } from './store'

export type PanelPermission = components['schemas']['StoreRoleRequest']['permisos'][number] | 'staff:manage'

export interface PanelSession {
  role: Role | null
  permissions?: readonly string[]
}

export const agendaPermissions = ['appointments:view-all', 'appointments:view-own'] as const

export function hasPanelPermission(session: PanelSession, permission: PanelPermission): boolean {
  if (session.role !== 'dueno' && session.role !== 'colaborador') return false
  if (session.permissions !== undefined) return session.permissions.includes(permission)
  return session.role === 'dueno' || permission === 'appointments:view-own' || permission === 'appointments:attendance'
}

export function needsStaffSignIn(session: PanelSession): boolean {
  return session.role === 'dueno' && session.permissions !== undefined && !hasPanelPermission(session, 'staff:manage')
}

const panelGroups = [
  {
    id: 'citas',
    label: 'Agenda',
    links: [{ name: 'agenda', permissions: agendaPermissions, label: 'Agenda', icon: 'calendar', under: ['panel-calendar', 'panel-calendar-return'] }],
  },
  {
    id: 'ventas',
    label: 'Ventas',
    links: [
      { name: 'panel-orders', permissions: ['orders:manage'], label: 'Pedidos', icon: 'bag', under: ['panel-order'] },
      { name: 'panel-sold-packs', permissions: ['packs:manage'], label: 'Paquetes vendidos', icon: 'box', under: [] },
      { name: 'panel-reports', permissions: ['reports:view'], label: 'Reportes', icon: 'chart', under: [] },
    ],
  },
  {
    id: 'catalogo',
    label: 'Catálogo',
    links: [
      { name: 'panel-perfumes', permissions: ['catalog:manage'], label: 'Perfumes', icon: 'perfume', under: ['panel-perfume', 'panel-perfume-new'] },
      { name: 'panel-catalog-imports', permissions: ['catalog:manage'], label: 'Importar catálogo', icon: 'upload', under: ['panel-catalog-import'] },
      { name: 'panel-bottles', permissions: ['catalog:manage'], label: 'Botellas para decants', icon: 'drop', under: ['panel-bottle'] },
      { name: 'panel-packs', permissions: ['packs:manage'], label: 'Paquetes de decants', icon: 'box', under: [] },
    ],
  },
  {
    id: 'compras',
    label: 'Compras',
    links: [
      { name: 'panel-suppliers', permissions: ['catalog:manage'], label: 'Proveedores', icon: 'people', under: [] },
      { name: 'panel-purchase-orders', permissions: ['catalog:manage'], label: 'Órdenes de compra', icon: 'list', under: ['panel-purchase-order'] },
    ],
  },
  {
    id: 'tienda',
    label: 'Tienda',
    links: [
      { name: 'panel-services', permissions: ['business:configure'], label: 'Servicios', icon: 'list', under: [] },
      { name: 'panel-hours', permissions: ['business:configure'], label: 'Horarios', icon: 'clock', under: [] },
      { name: 'panel-blocks', permissions: ['business:configure'], label: 'Bloqueos de agenda', icon: 'calendar', under: [] },
      { name: 'panel-staff', permissions: ['staff:manage'], label: 'Personal', icon: 'people', under: ['panel-member'] },
      { name: 'panel-roles', permissions: ['staff:manage'], label: 'Roles y permisos', icon: 'list', under: [] },
      { name: 'panel-store', permissions: ['business:configure'], label: 'Datos y ajustes', icon: 'shop', under: [] },
    ],
  },
] as const

export function visiblePanelGroups(session: PanelSession) {
  return panelGroups.map((group) => ({
    ...group,
    links: group.links.filter((link) => session.role === 'dueno' || link.permissions.some((permission) => hasPanelPermission(session, permission))),
  })).filter((group) => group.links.length > 0)
}

export function firstPanelSection(session: PanelSession): string | undefined {
  if (session.role === 'dueno') return 'panel-orders'
  return visiblePanelGroups(session)[0]?.links[0]?.name
}

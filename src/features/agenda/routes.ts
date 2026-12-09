import type { RouteRecordRaw } from 'vue-router'

import { agendaPermissions } from '@/features/session/panelAccess'

export const agendaRoute: RouteRecordRaw = {
  path: 'agenda',
  name: 'agenda',
  component: () => import('./AgendaView.vue'),
  meta: { title: 'Agenda', permissions: agendaPermissions },
}

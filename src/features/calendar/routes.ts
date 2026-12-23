import type { RouteRecordRaw } from 'vue-router'

import { agendaPermissions } from '@/features/session/panelAccess'

const meta = { title: 'Mi Google Calendar', permissions: agendaPermissions }

export const calendarRoutes: RouteRecordRaw[] = [
  { path: 'calendario', name: 'panel-calendar', component: () => import('./CalendarView.vue'), meta },
  // Google returns here with the code of the authorization: this path is registered in its OAuth client (#181).
  { path: 'calendario/autorizacion', name: 'panel-calendar-return', component: () => import('./CalendarView.vue'), meta },
]

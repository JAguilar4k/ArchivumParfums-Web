import type { RouteRecordRaw } from 'vue-router'

/** The agenda of the staff (#13), inside the panel: the only view of it that a collaborator opens too. */
export const agendaRoute: RouteRecordRaw = {
  path: 'agenda',
  name: 'agenda',
  component: () => import('./AgendaView.vue'),
  meta: { title: 'Agenda', roles: ['dueno', 'colaborador'] },
}

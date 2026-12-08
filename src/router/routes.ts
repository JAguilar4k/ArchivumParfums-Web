import type { RouteRecordRaw } from 'vue-router'

import { accountDataRoutes } from '@/features/account-data/routes'
import { appointmentRoutes } from '@/features/appointments/routes'
import { errorRoutes } from '@/features/errors/routes'
import { helpRoutes } from '@/features/help/routes'
import { noticeRoutes } from '@/features/notices/routes'
import { orderRoutes, paymentProcessingRoute } from '@/features/orders/routes'
import { myPacksRoute } from '@/features/packs/routes'
import { panelRoutes } from '@/features/panel/routes'
import { platformRoutes } from '@/features/platform/routes'
import { registrationRoutes } from '@/features/registration/routes'
import { sessionRoutes } from '@/features/session/routes'
import { storefrontRoutes } from '@/features/storefront/routes'

declare module 'vue-router' {
  interface RouteMeta {
    /** The layout provides a help button in the screen header. */
    screenHelp?: boolean
  }
}

// Each feature exports its own routes from src/features/<feature>/routes.ts.
// errorRoutes goes last, because it catches every path that nothing else matches.
export const routes: RouteRecordRaw[] = [
  ...storefrontRoutes,
  {
    path: '/cuenta',
    component: () => import('@/features/account/AccountLayout.vue'),
    redirect: { name: 'orders' },
    meta: { roles: ['cliente'], screenHelp: true },
    children: [...orderRoutes, myPacksRoute, ...appointmentRoutes, ...noticeRoutes, ...accountDataRoutes],
  },
  paymentProcessingRoute,
  ...sessionRoutes,
  ...helpRoutes,
  ...registrationRoutes,
  ...platformRoutes,
  ...panelRoutes,
  ...errorRoutes,
]

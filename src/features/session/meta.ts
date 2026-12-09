import type { Role } from './store'
import type { PanelPermission } from './panelAccess'

declare module 'vue-router' {
  interface RouteMeta {
    /**
     * Roles that may open the route (#126). A route without it is public. A
     * child route inherits the roles of its parent.
     */
    roles?: readonly Role[]
    /** At least one of these permissions is needed to open the section. */
    permissions?: readonly PanelPermission[]
  }
}

export {}

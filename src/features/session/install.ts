import type { Router } from 'vue-router'

import { setUnauthenticatedHandler } from '@/api/client'
import { redirectTarget, sessionGuard } from './guards'
import { useSessionStore } from './store'

/**
 * Connects the session with the router (#126). It runs once in main.ts, after
 * Pinia and before the router, so the guard also applies to the first route.
 *
 * - The saved session comes back when the browser opens and stays in sync with other tabs.
 * - A 401 to a request with a token ends the session and opens the sign-in,
 *   which returns to the route that was open.
 * - Every navigation goes through the guard by role.
 */
export function installSession(router: Router): void {
  const session = useSessionStore()
  session.restore()

  session.onExternalChange(() => {
    const current = router.currentRoute.value
    const target = sessionGuard(current, session)
    if (target === true) return

    if (current.name === 'sign-in' && session.isSignedIn && current.query.redirect) {
      void router.replace(redirectTarget(current.query.redirect))
    } else {
      void router.replace(target)
    }
  })

  setUnauthenticatedHandler(() => {
    if (session.syncPersistedSession() && session.isSignedIn) return
    session.clear()

    const current = router.currentRoute.value

    if (current.name !== 'sign-in') {
      void router.push({ name: 'sign-in', query: { redirect: current.fullPath } })
    }
  })

  router.beforeEach((to) => sessionGuard(to, session))
}

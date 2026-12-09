import { defineStore } from 'pinia'
import { computed, onScopeDispose, ref } from 'vue'

import { api, setTokenProvider } from '@/api/client'
import { callApi, type ApiProblem } from '@/api/problem'
import type { components } from '@/api/schema'
import { hasPanelPermission, needsStaffSignIn, visiblePanelGroups, type PanelPermission } from './panelAccess'

/** The account that owns the token, from `GET /cuenta`. */
export type Account = components['schemas']['CurrentAccountResource'] &
  Partial<Pick<components['schemas']['SessionAccountResource'], 'rol_nombre' | 'permisos'>>

export type Role = Account['rol']

/** Key of the session in localStorage. */
export const STORAGE_KEY = 'archivum.session'

/** Name of this device in the tokens of the account. */
export const DEVICE_NAME = 'archivum-web'

/** The token is renewed this long before `vence_en`. */
export const RENEW_BEFORE_MS = 5 * 60 * 1000

/** When a renewal fails without a 401, it is tried again after this long. */
export const RENEW_RETRY_MS = 30 * 1000

interface StoredSession {
  token: string
  expiresAt: string
  account: Account
}

const SIGN_IN_INTERRUPTED: ApiProblem = {
  kind: 'other',
  status: null,
  type: null,
  message: 'Se interrumpió el inicio de sesión. Intenta de nuevo.',
  fieldErrors: {},
  requestId: null,
  retryAfterSeconds: null,
}

/**
 * The session of the browser (#126): the token, when it expires and the
 * account with its role and store. The token lives in localStorage across tabs
 * and browser restarts, never in the URL or logs. It is renewed before it expires. The role only
 * guides the navigation: the API decides the permissions (#102, #104).
 */
export const useSessionStore = defineStore('session', () => {
  const token = ref<string | null>(null)
  const expiresAt = ref<string | null>(null)
  const account = ref<Account | null>(null)
  let sessionVersion = 0
  let storedToken: string | null = null
  let renewalTimer: ReturnType<typeof setTimeout> | null = null
  let expiryTimer: ReturnType<typeof setTimeout> | null = null
  let onSessionChange: (() => void) | undefined
  // The email of an account just created whose sign-in failed (#194). Only in memory: never in storage or the URL.
  let rememberedEmail: string | null = null

  const isSignedIn = computed(() => token.value !== null && account.value !== null)
  const role = computed<Role | null>(() => account.value?.rol ?? null)
  const permissions = computed(() => account.value?.permisos)
  const panelSession = computed(() => ({ role: role.value, permissions: permissions.value }))
  const refreshStaffSession = computed(() => needsStaffSignIn(panelSession.value))
  const panelEntry = computed(() => {
    const links = visiblePanelGroups(panelSession.value).flatMap((group) => group.links)
    if (links.length === 0) return null
    if (links.length === 1 && links[0]?.name === 'agenda' && !can('appointments:view-all')) return 'agenda'
    return 'panel'
  })

  function can(permission: PanelPermission): boolean {
    return hasPanelPermission(panelSession.value, permission)
  }

  // Every request of the api client carries the token of this session.
  setTokenProvider(() => token.value)
  window.addEventListener('storage', handleStorage)
  onScopeDispose(() => {
    window.removeEventListener('storage', handleStorage)
    stopTimers()
  })

  /** Signs in and loads the account. Returns the problem when it fails. */
  async function signIn(correo: string, contrasena: string): Promise<ApiProblem | null> {
    clear()
    const version = sessionVersion
    const created = await callApi(() =>
      api.POST('/sesiones', { body: { correo, contrasena, dispositivo: DEVICE_NAME } }),
    )

    if (created.problem) {
      return created.problem
    }

    if (version !== sessionVersion) return SIGN_IN_INTERRUPTED

    token.value = created.data.data.token
    expiresAt.value = created.data.data.vence_en

    const current = await callApi(() => api.GET('/cuenta'))

    if (version !== sessionVersion) return current.problem ?? SIGN_IN_INTERRUPTED

    if (current.problem) {
      clear()

      return current.problem
    }

    account.value = current.data.data
    save()
    scheduleRenewal()

    return null
  }

  /** Reads the account again after the customer corrects it (#19). A failure keeps the one it had. */
  async function reloadAccount(): Promise<void> {
    const id = account.value?.id
    if (!token.value || !id) return

    const version = sessionVersion
    const current = await callApi(() => api.GET('/cuenta'))

    if (version === sessionVersion && !syncPersistedSession() && token.value && account.value?.id === id && current.data?.data.id === id) {
      account.value = current.data.data
      save()
    }
  }

  /** Revokes the token in the API and forgets the session in the browser. */
  async function signOut(): Promise<void> {
    syncPersistedSession()
    const revoked = token.value ? callApi(() => api.DELETE('/sesiones/actual')) : null
    clear()
    await revoked
  }

  /** Swaps the token for a new one while it is still valid. */
  async function renew(): Promise<void> {
    const previousToken = token.value
    if (!previousToken || !account.value) return

    const version = sessionVersion
    const isCurrent = () => version === sessionVersion && token.value === previousToken
    const renewCurrent = async () => {
      if (!isCurrent() || syncPersistedSession() || hasExpired()) return

      const renewed = await callApi(() => api.POST('/sesiones/actual/renovacion'))
      if (!isCurrent() || syncPersistedSession()) return

      if (renewed.problem) {
        if (renewed.problem.kind === 'unauthenticated' || hasExpired()) {
          clear()
          onSessionChange?.()
        } else {
          renewalTimer = setTimeout(() => void renew(), RENEW_RETRY_MS)
        }
        return
      }

      token.value = renewed.data.data.token
      expiresAt.value = renewed.data.data.vence_en
      save()
      scheduleRenewal()
    }

    // The API swaps the old token. Only one tab should send it for renewal.
    if (storedToken && navigator.locks) {
      try {
        await navigator.locks.request(STORAGE_KEY, renewCurrent)
        return
      } catch {
        // Some browser contexts cannot use locks. Recheck storage before trying directly.
      }
    }
    await renewCurrent()
  }

  /** Keeps an email for the sign-in to show, once, when a new account could not sign in by itself (#194). */
  function rememberEmail(correo: string): void {
    rememberedEmail = correo
  }

  /** The remembered email, which is forgotten as it is read. */
  function takeRememberedEmail(): string {
    const correo = rememberedEmail ?? ''
    rememberedEmail = null

    return correo
  }

  /** Restores the browser's saved session and removes the legacy copy from this tab. */
  function restore(): void {
    try {
      sessionStorage.removeItem(STORAGE_KEY)
    } catch {
      // Storage may be unavailable (private mode).
    }
    const stored = read()
    if (stored) applyStored(stored)
    else clear()
  }

  /** Forgets the token and the account, in memory and in localStorage. */
  function clear(): void {
    reset()

    try {
      localStorage.removeItem(STORAGE_KEY)
    } catch {
      // Storage may be unavailable (private mode): there is nothing to remove.
    }
  }

  function reset(): void {
    sessionVersion++
    stopTimers()
    storedToken = null
    token.value = null
    expiresAt.value = null
    account.value = null
  }

  function stopTimers(): void {
    if (renewalTimer !== null) clearTimeout(renewalTimer)
    if (expiryTimer !== null) clearTimeout(expiryTimer)
    renewalTimer = null
    expiryTimer = null
  }

  function scheduleRenewal(): void {
    stopTimers()
    const delay = Date.parse(expiresAt.value ?? '') - Date.now()
    renewalTimer = setTimeout(() => void renew(), Math.max(0, delay - RENEW_BEFORE_MS))
    expiryTimer = setTimeout(() => {
      if (syncPersistedSession()) return
      clear()
      onSessionChange?.()
    }, Math.max(0, delay))
  }

  function hasExpired(): boolean {
    return !expiresAt.value || Date.parse(expiresAt.value) <= Date.now()
  }

  function save(): void {
    if (!token.value || !expiresAt.value || !account.value) {
      return
    }

    const stored: StoredSession = { token: token.value, expiresAt: expiresAt.value, account: account.value }

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stored))
      storedToken = stored.token
    } catch {
      // Without storage the session lasts until the tab reloads.
    }
  }

  /** Undefined means storage is unavailable. Null means there is no valid saved session. */
  function read(): StoredSession | null | undefined {
    let raw: string | null
    try {
      raw = localStorage.getItem(STORAGE_KEY)
    } catch {
      return undefined
    }

    if (!raw) return null
    try {
      const stored = JSON.parse(raw) as StoredSession | null
      return stored?.token && stored.account?.id && Date.parse(stored.expiresAt) > Date.now() ? stored : null
    } catch {
      return null
    }
  }

  function applyStored(stored: StoredSession): void {
    const changed = stored.token !== token.value || stored.expiresAt !== expiresAt.value
    if (changed) sessionVersion++
    storedToken = stored.token
    token.value = stored.token
    expiresAt.value = stored.expiresAt
    account.value = stored.account
    if (changed) scheduleRenewal()
  }

  /** Checks for a rotation or sign-out before the queued storage event arrives. */
  function syncPersistedSession(): boolean {
    if (!storedToken) return false
    const stored = read()
    if (stored === undefined || (stored?.token ?? null) === storedToken) return false
    if (!stored && hasExpired()) return false

    applyStorageChange(stored)
    return true
  }

  function handleStorage(event: StorageEvent): void {
    if (event.key !== STORAGE_KEY && event.key !== null) return
    try {
      if (event.storageArea !== localStorage) return
    } catch {
      return
    }
    // Read the latest value in case more than one change was queued.
    const stored = read()
    if (stored !== undefined) applyStorageChange(stored)
  }

  function applyStorageChange(stored: StoredSession | null): void {
    if (stored) applyStored(stored)
    else reset()
    onSessionChange?.()
  }

  function onExternalChange(callback: () => void): void {
    onSessionChange = callback
  }

  return {
    token,
    expiresAt,
    account,
    isSignedIn,
    role,
    permissions,
    panelEntry,
    refreshStaffSession,
    can,
    signIn,
    signOut,
    reloadAccount,
    renew,
    restore,
    clear,
    onExternalChange,
    syncPersistedSession,
    rememberEmail,
    takeRememberedEmail,
  }
})

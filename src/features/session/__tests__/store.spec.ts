import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, disposePinia, getActivePinia, setActivePinia } from 'pinia'

import { fakeApi, json, pendingResponse, problem } from '@/api/__tests__/fakeApi'
import { DEVICE_NAME, RENEW_BEFORE_MS, STORAGE_KEY, useSessionStore } from '../store'
import { accountOf, tokenResponse } from './accounts'

const NOW = Date.parse('2026-11-16T12:00:00Z')
const IN_ONE_HOUR = '2026-11-16T13:00:00Z'

beforeEach(() => {
  vi.useFakeTimers({ now: NOW })
  setActivePinia(createPinia())
  localStorage.clear()
  sessionStorage.clear()
})

afterEach(() => {
  disposePinia(getActivePinia()!)
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('signIn', () => {
  it('creates the token, loads the account and keeps them in localStorage without the password', async () => {
    const { requests } = fakeApi({
      'POST /sesiones': () => tokenResponse('1|primero', IN_ONE_HOUR),
      'GET /cuenta': () => json(200, { data: accountOf('dueno') }),
    })
    const session = useSessionStore()

    expect(await session.signIn('duena@example.test', 'secreto-largo')).toBeNull()

    expect(await requests[0]?.json()).toEqual({
      correo: 'duena@example.test',
      contrasena: 'secreto-largo',
      dispositivo: DEVICE_NAME,
    })
    expect(requests[1]?.headers.get('Authorization')).toBe('Bearer 1|primero')
    expect(session.isSignedIn).toBe(true)
    expect(session.role).toBe('dueno')
    expect(session.account?.tienda?.slug).toBe('archivum')

    const stored = localStorage.getItem(STORAGE_KEY) ?? ''
    expect(JSON.parse(stored)).toMatchObject({ token: '1|primero', expiresAt: IN_ONE_HOUR })
    expect(stored).not.toContain('secreto-largo')
    expect(sessionStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it('returns the message of wrong credentials and keeps nobody signed in', async () => {
    fakeApi({
      'POST /sesiones': () => problem(401, 'credenciales-invalidas', 'El correo o la contraseña no son correctos.'),
    })
    const session = useSessionStore()

    const failure = await session.signIn('duena@example.test', 'otra')

    expect(failure).toMatchObject({ kind: 'unauthenticated', message: 'El correo o la contraseña no son correctos.' })
    expect(session.isSignedIn).toBe(false)
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it('keeps the session in memory if storage is unavailable', async () => {
    for (const method of ['getItem', 'setItem', 'removeItem'] as const) {
      vi.spyOn(Storage.prototype, method).mockImplementation(() => { throw new DOMException('Storage unavailable') })
    }
    fakeApi({
      'POST /sesiones': () => tokenResponse('1|primero', IN_ONE_HOUR),
      'GET /cuenta': () => json(200, { data: accountOf('cliente') }),
      'DELETE /sesiones/actual': () => new Response(null, { status: 204 }),
    })
    const session = useSessionStore()
    session.restore()

    expect(await session.signIn('ana@example.test', 'secreto-largo')).toBeNull()
    expect(session.isSignedIn).toBe(true)
    await session.signOut()
    expect(session.isSignedIn).toBe(false)
  })

  it.each(['token', 'account'])('discards a late sign-in %s after signing out', async (stage) => {
    const response = pendingResponse()
    const { requests } = fakeApi({
      'POST /sesiones': () => stage === 'token' ? response.promise : tokenResponse('1|primero', IN_ONE_HOUR),
      'GET /cuenta': () => stage === 'account' ? response.promise : json(200, { data: accountOf('cliente') }),
      'DELETE /sesiones/actual': () => new Response(null, { status: 204 }),
    })
    const session = useSessionStore()
    const signingIn = session.signIn('ana@example.test', 'secreto-largo')
    await vi.waitFor(() => expect(requests).toHaveLength(stage === 'token' ? 1 : 2))

    await session.signOut()
    response.respond(stage === 'token'
      ? tokenResponse('1|primero', IN_ONE_HOUR)
      : json(200, { data: accountOf('cliente') }))
    await signingIn

    expect(session.token).toBeNull()
    expect(session.account).toBeNull()
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })
})

describe('reloadAccount', () => {
  it.each(['sign-out', 'other account', 'renewal'])('handles a reload that finishes after %s', async (change) => {
    const original = accountOf('cliente')
    const other = { ...accountOf('dueno'), id: '0193b0d4-0000-7000-8000-000000000021' }
    const updated = { ...original, nombre: 'Ana Actualizada' }
    const response = pendingResponse()
    const { requests } = fakeApi({
      'POST /sesiones': async (request) => {
        const { correo } = await request.json()
        return tokenResponse(correo === 'ana@example.test' ? '1|primero' : '2|otra', IN_ONE_HOUR)
      },
      'GET /cuenta': (request) => {
        if (request.headers.get('Authorization') === 'Bearer 2|otra') return json(200, { data: other })

        return requests.length === 3 ? response.promise : json(200, { data: original })
      },
      'POST /sesiones/actual/renovacion': () => tokenResponse('3|renovado', IN_ONE_HOUR),
      'DELETE /sesiones/actual': () => new Response(null, { status: 204 }),
    })
    const session = useSessionStore()
    await session.signIn('ana@example.test', 'secreto-largo')
    const reloading = session.reloadAccount()
    await vi.waitFor(() => expect(requests).toHaveLength(3))

    if (change === 'sign-out') await session.signOut()
    else if (change === 'other account') await session.signIn('dana@example.test', 'secreto-largo')
    else await session.renew()

    response.respond(json(200, { data: updated }))
    await reloading

    const expected = change === 'sign-out' ? null : change === 'other account' ? other : updated
    expect(session.account).toEqual(expected)
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')?.account ?? null).toEqual(expected)
  })
})

describe('signOut', () => {
  it('revokes the token in the API and forgets the session in the browser', async () => {
    const { requests } = fakeApi({
      'POST /sesiones': () => tokenResponse('1|primero', IN_ONE_HOUR),
      'GET /cuenta': () => json(200, { data: accountOf('cliente') }),
      'DELETE /sesiones/actual': () => new Response(null, { status: 204 }),
    })
    const session = useSessionStore()
    await session.signIn('ana@example.test', 'secreto-largo')

    await session.signOut()

    const revoke = requests[2]
    expect(revoke?.method).toBe('DELETE')
    expect(revoke?.headers.get('Authorization')).toBe('Bearer 1|primero')
    expect(session.token).toBeNull()
    expect(session.account).toBeNull()
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })
})

describe('renewal', () => {
  it('adopts the token rotated in another tab before a late renewal can overwrite it', async () => {
    const response = pendingResponse()
    const account = accountOf('cliente')
    const { requests } = fakeApi({
      'POST /sesiones': () => tokenResponse('1|primero', IN_ONE_HOUR),
      'GET /cuenta': () => json(200, { data: account }),
      'POST /sesiones/actual/renovacion': () => response.promise,
    })
    const session = useSessionStore()
    await session.signIn('ana@example.test', 'secreto-largo')
    const renewing = session.renew()
    await vi.waitFor(() => expect(requests).toHaveLength(3))

    localStorage.setItem(STORAGE_KEY, JSON.stringify({ token: '2|otra-pestana', expiresAt: IN_ONE_HOUR, account }))
    response.respond(tokenResponse('3|tardio', IN_ONE_HOUR))
    await renewing

    expect(session.token).toBe('2|otra-pestana')
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '')).toMatchObject({ token: '2|otra-pestana' })
  })

  it('forgets an expired token while renewal is still waiting for a response', async () => {
    const response = pendingResponse()
    fakeApi({
      'POST /sesiones': () => tokenResponse('1|primero', IN_ONE_HOUR),
      'GET /cuenta': () => json(200, { data: accountOf('cliente') }),
      'POST /sesiones/actual/renovacion': () => response.promise,
    })
    const session = useSessionStore()
    await session.signIn('ana@example.test', 'secreto-largo')
    const renewing = session.renew()

    await vi.advanceTimersByTimeAsync(60 * 60 * 1000)
    expect(session.isSignedIn).toBe(false)
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()

    response.respond(tokenResponse('2|tardio', '2026-11-16T14:00:00Z'))
    await renewing
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it('never restores a token when renewal finishes after signing out', async () => {
    const response = pendingResponse()
    const { requests } = fakeApi({
      'POST /sesiones': () => tokenResponse('1|primero', IN_ONE_HOUR),
      'GET /cuenta': () => json(200, { data: accountOf('cliente') }),
      'POST /sesiones/actual/renovacion': () => response.promise,
      'DELETE /sesiones/actual': () => new Response(null, { status: 204 }),
    })
    const session = useSessionStore()
    await session.signIn('ana@example.test', 'secreto-largo')
    const renewing = session.renew()
    await vi.waitFor(() => expect(requests).toHaveLength(3))

    await session.signOut()
    response.respond(tokenResponse('2|segundo', IN_ONE_HOUR))
    await renewing

    expect(session.token).toBeNull()
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it('renews the token before vence_en and keeps the new one', async () => {
    const { requests } = fakeApi({
      'POST /sesiones': () => tokenResponse('1|primero', IN_ONE_HOUR),
      'GET /cuenta': () => json(200, { data: accountOf('cliente') }),
      'POST /sesiones/actual/renovacion': () => tokenResponse('2|segundo', '2026-11-16T14:00:00Z'),
    })
    const session = useSessionStore()
    await session.signIn('ana@example.test', 'secreto-largo')

    await vi.advanceTimersByTimeAsync(60 * 60 * 1000 - RENEW_BEFORE_MS - 1)
    expect(requests).toHaveLength(2)

    await vi.advanceTimersByTimeAsync(1)

    expect(requests[2]?.headers.get('Authorization')).toBe('Bearer 1|primero')
    expect(session.token).toBe('2|segundo')
    expect(session.expiresAt).toBe('2026-11-16T14:00:00Z')
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '')).toMatchObject({ token: '2|segundo' })
  })

  it('ends the session when the token can no longer be renewed', async () => {
    fakeApi({
      'POST /sesiones': () => tokenResponse('1|primero', IN_ONE_HOUR),
      'GET /cuenta': () => json(200, { data: accountOf('cliente') }),
      'POST /sesiones/actual/renovacion': () => problem(401, 'no-autenticado', 'Debe iniciar sesión.'),
    })
    const session = useSessionStore()
    await session.signIn('ana@example.test', 'secreto-largo')

    await vi.advanceTimersByTimeAsync(60 * 60 * 1000)

    expect(session.isSignedIn).toBe(false)
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it('tries again when the renewal gets no response and the token is still valid', async () => {
    let attempts = 0
    fakeApi({
      'POST /sesiones': () => tokenResponse('1|primero', IN_ONE_HOUR),
      'GET /cuenta': () => json(200, { data: accountOf('cliente') }),
      'POST /sesiones/actual/renovacion': () => {
        attempts += 1

        if (attempts === 1) {
          throw new TypeError('Failed to fetch')
        }

        return tokenResponse('2|segundo', '2026-11-16T14:00:00Z')
      },
    })
    const session = useSessionStore()
    await session.signIn('ana@example.test', 'secreto-largo')

    await vi.advanceTimersByTimeAsync(60 * 60 * 1000 - RENEW_BEFORE_MS)
    expect(session.token).toBe('1|primero')

    await vi.advanceTimersByTimeAsync(30 * 1000)
    expect(session.token).toBe('2|segundo')
  })
})

describe('restore', () => {
  it('restores the saved session in a new store instance', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ token: '1|guardado', expiresAt: IN_ONE_HOUR, account: accountOf('colaborador') }),
    )
    const session = useSessionStore()

    session.restore()

    expect(session.token).toBe('1|guardado')
    expect(session.role).toBe('colaborador')
  })

  it('removes the tab-only legacy token without starting a session from it', () => {
    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ token: '1|anterior', expiresAt: IN_ONE_HOUR, account: accountOf('cliente') }),
    )
    const session = useSessionStore()

    session.restore()

    expect(session.isSignedIn).toBe(false)
    expect(sessionStorage.getItem(STORAGE_KEY)).toBeNull()
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it('forgets a stored session whose token already expired', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ token: '1|vencido', expiresAt: '2026-11-16T11:59:59Z', account: accountOf('cliente') }),
    )
    const session = useSessionStore()

    session.restore()

    expect(session.isSignedIn).toBe(false)
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })
})

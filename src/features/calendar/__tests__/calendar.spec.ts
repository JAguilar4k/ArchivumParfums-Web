import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeApi, json, problem } from '@/api/__tests__/fakeApi'
import { cleanUp, open } from '@/features/storefront/__tests__/fixtures'
import { leaveTo } from '@/shared/navigation'

vi.mock('@/shared/navigation', () => ({ leaveTo: vi.fn(() => true) }))

const GOOGLE = 'https://accounts.google.com/o/oauth2/v2/auth?state=abc'
const disconnected = { conectado: false, conectado_en: null, requiere_reconexion: false }
const connected = { conectado: true, conectado_en: '2026-12-23T10:00:00-06:00', requiere_reconexion: false }

type Wrapper = Awaited<ReturnType<typeof open>>['wrapper']

async function press(wrapper: Wrapper, name: string): Promise<void> {
  const button = wrapper.findAll('button').find((item) => item.text() === name)
  if (!button) throw new Error(`No button named ${name}`)

  await button.trigger('click')
  await flushPromises()
}

async function openCalendar(path = '/panel/calendario') {
  const opened = await open(path, 'colaborador')
  await vi.waitFor(() => expect(opened.wrapper.find('#calendar-state').exists()).toBe(true))

  return opened
}

describe('the Google Calendar of the person who attends', () => {
  beforeEach(() => vi.mocked(leaveTo).mockClear())
  afterEach(cleanUp)

  it('goes to Google with the address of the API', async () => {
    fakeApi({
      'GET /panel/calendario/conexion': () => json(200, { data: disconnected }),
      'POST /panel/calendario/conexion': () => json(200, { data: { url: GOOGLE } }),
    })
    const { wrapper } = await openCalendar()

    expect(wrapper.get('h1').text()).toBe('Mi Google Calendar')
    expect(wrapper.get('#calendar-state').text()).toBe('Sin conectar')
    await press(wrapper, 'Conectar con Google')

    expect(leaveTo).toHaveBeenCalledExactlyOnceWith(GOOGLE)
  })

  it('sends the code of Google in the body once and takes it out of the address', async () => {
    let current: unknown = disconnected
    const bodies: unknown[] = []
    fakeApi({
      'GET /panel/calendario/conexion': () => json(200, { data: current }),
      'POST /panel/calendario/conexion/autorizacion': async (request: Request) => {
        bodies.push(await request.json())
        current = connected

        return json(200, { data: connected })
      },
    })
    const { wrapper, router } = await openCalendar('/panel/calendario/autorizacion?code=codigo&state=abc')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Tu Google Calendar quedó conectado.'))

    expect(bodies).toEqual([{ code: 'codigo', state: 'abc' }])
    expect(router.currentRoute.value.fullPath).toBe('/panel/calendario')
    expect(wrapper.text()).toContain('conectado desde el miércoles, 23 de diciembre de 2026')
  })

  it('explains an authorization that expired and lets the person start again', async () => {
    fakeApi({
      'GET /panel/calendario/conexion': () => json(200, { data: disconnected }),
      'POST /panel/calendario/conexion/autorizacion': () =>
        problem(422, 'datos-invalidos', 'Los datos enviados no son válidos.', { errores: { state: ['La autorización venció o ya se usó. Conecta el calendario otra vez.'] } }),
    })
    const { wrapper } = await openCalendar('/panel/calendario/autorizacion?code=codigo&state=viejo')
    await vi.waitFor(() => expect(wrapper.find('[role="alert"]').exists()).toBe(true))

    expect(wrapper.get('[role="alert"]').text()).toContain('La autorización venció o ya se usó.')
    expect(wrapper.text()).toContain('Conectar con Google')
  })

  it('says nothing changed when the person refuses the permission in Google', async () => {
    const { requests } = fakeApi({ 'GET /panel/calendario/conexion': () => json(200, { data: disconnected }) })
    const { wrapper } = await openCalendar('/panel/calendario/autorizacion?error=access_denied&state=abc')

    expect(wrapper.get('[role="alert"]').text()).toBe('No se completó el permiso en Google, así que nada cambió.')
    expect(requests.filter((request) => request.method === 'POST')).toHaveLength(0)
  })

  it('asks to connect again when Google rejected the access', async () => {
    fakeApi({ 'GET /panel/calendario/conexion': () => json(200, { data: { ...connected, requiere_reconexion: true } }) })
    const { wrapper } = await openCalendar()

    expect(wrapper.get('#calendar-state').text()).toBe('Hay que conectarlo de nuevo')
    expect(wrapper.findAll('button').map((button) => button.text())).toEqual(expect.arrayContaining(['Conectar de nuevo', 'Desconectar']))
  })

  it('disconnects after asking and keeps the connection when Google does not answer', async () => {
    let current: unknown = connected
    let available = false
    fakeApi({
      'GET /panel/calendario/conexion': () => json(200, { data: current }),
      'DELETE /panel/calendario/conexion': () => {
        if (!available) return problem(503, 'servicio-no-disponible', 'El servicio no está disponible en este momento.')
        current = disconnected

        return new Response(null, { status: 204 })
      },
    })
    const { wrapper } = await openCalendar()

    await press(wrapper, 'Desconectar')
    await press(wrapper, 'Sí, desconectar')
    expect(wrapper.get('[role="alert"]').text()).toContain('El servicio no está disponible en este momento.')
    expect(wrapper.get('#calendar-state').text()).toBe('Conectado')

    available = true
    await press(wrapper, 'Desconectar')
    await press(wrapper, 'Sí, desconectar')
    await vi.waitFor(() => expect(wrapper.get('#calendar-state').text()).toBe('Sin conectar'))
    expect(wrapper.text()).toContain('Tus citas no cambiaron.')
  })

  it('has nothing for whoever does not attend appointments', async () => {
    fakeApi({ 'GET /panel/calendario/conexion': () => problem(403, 'prohibido', 'No tiene permiso para realizar esta acción.') })
    const { wrapper } = await open('/panel/calendario', 'colaborador')
    await flushPromises()

    expect(wrapper.text()).toContain('Sin permiso')
    expect(wrapper.text()).not.toContain('Conectar con Google')
  })
})

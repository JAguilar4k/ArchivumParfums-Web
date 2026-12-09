import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeApi, json, pendingResponse, problem } from '@/api/__tests__/fakeApi'
import { cleanUp, open, profile } from '@/features/storefront/__tests__/fixtures'
import type { RealtimeConnection } from '@/shared/realtime/echo'
import { appointmentsAt, halfHoursOf, isDay, mondayOf, type AgendaAppointment } from '../agenda'
import { useAgendaStore } from '../store'

const { connect } = vi.hoisted(() => ({ connect: vi.fn() }))
vi.mock('@/shared/realtime/echo', () => ({ connect }))

const STORE_ID = '0193b0d4-0000-7000-8000-000000000030'
const MEMBER_ID = '0193b0d4-0000-7000-8000-000000000031'
const OTHER_ID = '0193b0d4-0000-7000-8000-000000000032'
const CITA = '0193b0d4-0000-7000-8000-0000000000a1'

function citaOf(changes: Partial<AgendaAppointment> = {}): AgendaAppointment {
  return {
    id: CITA,
    estado: 'confirmada',
    cliente: { id: 'c-1', nombre: 'Ana Cliente' },
    servicio: { id: 's-1', nombre: 'Prueba de olores' },
    persona: { id: MEMBER_ID, nombre: 'Leo Colaborador' },
    inicia_en: '2026-12-09T09:00:00-06:00',
    termina_en: '2026-12-09T09:45:00-06:00',
    perfumes: [{ id: 'pf-1', marca: 'Maison Noctis', nombre: 'Oud Nocturno' }],
    ...changes,
  }
}

const members = [
  { id: MEMBER_ID, nombre: 'Leo Colaborador', correo: 'leo@example.test', rol: 'colaborador', atiende_citas: true, activo: true },
]

function agendaApi(citas: () => AgendaAppointment[], routes: Parameters<typeof fakeApi>[0] = {}) {
  return fakeApi({
    'GET /tiendas/archivum': () => json(200, { data: { ...profile, slug: 'archivum' } }),
    'GET /panel/personal': () => json(200, { data: members }),
    'GET /panel/citas': () => json(200, { data: citas() }),
    ...routes,
  })
}

async function openAgenda(query = '?fecha=2026-12-09', role: 'dueno' | 'colaborador' = 'dueno', permissions?: string[]) {
  const opened = await open(`/panel/agenda${query}`, role, permissions)
  await vi.waitFor(() => expect(opened.wrapper.find('.agenda__day').exists()).toBe(true))

  return opened
}

type Wrapper = Awaited<ReturnType<typeof open>>['wrapper']

async function press(wrapper: Wrapper, name: string): Promise<void> {
  const button = wrapper.findAll('button').find((item) => item.text() === name)

  if (!button) throw new Error(`No button named ${name}`)

  await button.trigger('click')
  await flushPromises()
}

function agendaRequests(requests: Request[]): URL[] {
  return requests.map((request) => new URL(request.url)).filter((url) => url.pathname.endsWith('/panel/citas'))
}

describe('the days of the agenda', () => {
  it('starts the week on Monday', () => {
    expect(['2026-12-07', '2026-12-09', '2026-12-13', '2026-12-14'].map(mondayOf)).toEqual([
      '2026-12-07', '2026-12-07', '2026-12-07', '2026-12-14',
    ])
  })

  it('only takes real days', () => {
    expect(['2026-12-09', '2026-02-30', '2026-13-01', 'mañana', ''].map(isDay)).toEqual([true, false, false, false, false])
  })
})

describe('the hours of a day', () => {
  it('goes by half hours from the first appointment to the last one', () => {
    const day = (hour: string) => citaOf({ id: hour, inicia_en: `2026-12-09T${hour}:00-06:00` })
    const appointments = [day('11:15'), day('09:45'), citaOf({ id: 'otra', persona: { id: OTHER_ID, nombre: 'Otra' }, inicia_en: '2026-12-09T09:30:00-06:00' })]

    expect(halfHoursOf(appointments)).toEqual(['09:30', '10:00', '10:30', '11:00'])
    expect(halfHoursOf([])).toEqual([])
    expect(appointmentsAt(appointments, '09:30', MEMBER_ID).map((item) => item.id)).toEqual(['09:45'])
  })
})

describe('the agenda of the staff', () => {
  afterEach(() => {
    cleanUp()
    vi.useRealTimers()
  })

  it('shows the owner the appointments of a day and narrows them to one person', async () => {
    const { requests } = agendaApi(() => [citaOf()])
    const { wrapper, router } = await openAgenda()

    expect(wrapper.get('h1').text()).toBe('Agenda')
    expect(wrapper.get('nav[aria-label="Secciones del panel"] [aria-current="page"]').text()).toBe('Agenda')
    expect(wrapper.get('.results-summary').text()).toBe('miércoles, 9 de diciembre de 2026: 1 cita.')
    // The day heading already names the day: the count is only announced, not shown twice.
    expect(wrapper.get('.results-summary').classes()).toContain('visually-hidden')

    expect(wrapper.findAll('thead th').map((title) => title.text())).toEqual(['Hora', 'Leo Colaborador'])
    expect(wrapper.get('tbody th').text()).toBe('09:00')
    const row = wrapper.get('.agenda-card').text()
    for (const text of ['Ana Cliente', 'Prueba de olores', 'Llevar: Maison Noctis Oud Nocturno', 'Confirmada']) {
      expect(row).toContain(text)
    }
    // The hour of the store, whatever the clock of the browser says.
    expect(row).toMatch(/9:00\sa\.\sm\. a 9:45\sa\.\sm\./)

    await wrapper.get('#agenda-persona').setValue(MEMBER_ID)
    await flushPromises()

    expect(router.currentRoute.value.query).toEqual({ fecha: '2026-12-09', persona: MEMBER_ID })
    expect(wrapper.get('.status-message[role="status"]').text()).toContain('atiende Leo Colaborador')
    const asked = agendaRequests(requests)
    expect(Object.fromEntries(asked[asked.length - 1]!.searchParams)).toEqual({
      desde: '2026-12-09', hasta: '2026-12-09', persona: MEMBER_ID,
    })
  })

  it('replaces the route when a date is picked in the navigation row', async () => {
    const { requests } = agendaApi(() => [])
    const { wrapper, router } = await openAgenda()
    const replace = vi.spyOn(router, 'replace')
    const date = wrapper.get('.panel-pages input[type="date"]')

    await date.setValue('2026-12-10')
    await flushPromises()

    expect(replace).toHaveBeenCalledOnce()
    expect(router.currentRoute.value.query).toEqual({ fecha: '2026-12-10' })
    expect(agendaRequests(requests).slice(-1)[0]?.searchParams.get('desde')).toBe('2026-12-10')
    expect(wrapper.get('.status-message[role="status"]').text()).toContain('10 de diciembre de 2026')
    expect(wrapper.findAll('button').some((button) => button.text() === 'Ver la agenda')).toBe(false)
  })

  it('keeps the chosen person on both navigation links and syncs filters from the route', async () => {
    const { requests } = agendaApi(() => [])
    const { wrapper, router } = await openAgenda()
    const select = wrapper.get<HTMLSelectElement>('#agenda-persona')
    const date = wrapper.get<HTMLInputElement>('#agenda-fecha')

    await select.setValue(MEMBER_ID)
    await flushPromises()
    for (const [label, expectedDay] of [['Día anterior', '2026-12-08'], ['Día siguiente', '2026-12-09']]) {
      await wrapper.findAll('.panel-pages a').find((link) => link.text() === label)!.trigger('click')
      await flushPromises()

      expect(router.currentRoute.value.query).toEqual({ fecha: expectedDay, persona: MEMBER_ID })
      expect(select.element.value).toBe(MEMBER_ID)
      expect(date.element.value).toBe(expectedDay)
      expect(agendaRequests(requests).slice(-1)[0]?.searchParams.get('persona')).toBe(MEMBER_ID)
    }

    await router.push({ name: 'agenda', query: { fecha: '2026-12-11' } })
    expect(select.element.value).toBe('')
    expect(date.element.value).toBe('2026-12-11')
  })

  it('shows a week and asks again for the days when they change', async () => {
    const { requests } = agendaApi(() => [citaOf(), citaOf({ id: 'otra', inicia_en: '2026-12-11T14:00:00-06:00', termina_en: '2026-12-11T14:45:00-06:00' })])
    const { wrapper } = await openAgenda('?vista=semana&fecha=2026-12-09')

    expect(wrapper.findAll('h2').filter((title) => title.classes('agenda__day'))).toHaveLength(7)
    expect(wrapper.findAll('.agenda-card')).toHaveLength(2)

    await wrapper.findAll('.panel-pages a').find((link) => link.text() === 'Semana siguiente')!.trigger('click')
    await flushPromises()

    expect(agendaRequests(requests).map((url) => `${url.searchParams.get('desde')} ${url.searchParams.get('hasta')}`)).toEqual([
      '2026-12-07 2026-12-13', '2026-12-14 2026-12-20',
    ])
  })

  it('opens today in the time zone of the store', async () => {
    // Already the 10th in Madrid and UTC, still the 9th in the store.
    vi.useFakeTimers({ now: new Date('2026-12-10T03:00:00Z'), toFake: ['Date'] })
    const { requests } = agendaApi(() => [])
    const { wrapper } = await openAgenda('')

    expect(agendaRequests(requests)[0]?.searchParams.get('desde')).toBe('2026-12-09')
    expect(wrapper.get('.panel-section .agenda__day').text()).toContain('9 de diciembre de 2026')
    expect(wrapper.get('.panel-section p').text()).toBe('Sin citas.')
    expect(wrapper.find('.results-summary').exists()).toBe(false)
    expect(wrapper.text().match(/sin citas/gi)).toHaveLength(1)
  })

  it('shows a collaborator only the agenda, without the people of the store', async () => {
    const { requests } = agendaApi(() => [citaOf()])
    const { wrapper } = await openAgenda(`?fecha=2026-12-09&persona=${OTHER_ID}`, 'colaborador')

    expect(wrapper.find('#agenda-persona').exists()).toBe(false)
    expect(wrapper.findAll('nav[aria-label="Secciones del panel"] a').map((link) => link.text())).toEqual(['Agenda'])
    expect(wrapper.get('.agenda-card').text()).not.toContain('Leo Colaborador')
    expect(requests.some((request) => request.url.endsWith('/panel/personal'))).toBe(false)
    expect(agendaRequests(requests)[0]?.searchParams.has('persona')).toBe(false)
  })

  it('shows "Sin permiso" to a customer', async () => {
    fakeApi({})
    const { wrapper } = await open('/panel/agenda', 'cliente')

    expect(wrapper.get('h1').text()).toBe('Sin permiso')
  })

  it('shows the store agenda with view-all and skips staff and attendance without their permissions', async () => {
    const { requests } = agendaApi(() => [citaOf()])
    const { wrapper } = await openAgenda(`?fecha=2026-12-09&persona=${OTHER_ID}`, 'colaborador', ['appointments:view-all'])

    expect(wrapper.get('.panel-head__lead').text()).toContain('Las citas de la tienda')
    expect(wrapper.get('.agenda__grid').text()).toContain('Leo Colaborador')
    expect(wrapper.find('.agenda__actions').exists()).toBe(false)
    expect(wrapper.find('a[href="/panel/bloqueos"]').exists()).toBe(false)
    expect(wrapper.find('#agenda-persona').exists()).toBe(false)
    expect(requests.some((request) => request.url.endsWith('/panel/personal'))).toBe(false)
    expect(agendaRequests(requests)[0]?.searchParams.has('persona')).toBe(false)
  })

  it('marks an appointment as attended after a confirmation', async () => {
    const { requests } = agendaApi(() => [citaOf()], {
      [`POST /panel/citas/${CITA}/asistencia`]: () => json(200, { data: { id: CITA, estado: 'atendida' } }),
    })
    const { wrapper } = await openAgenda('?fecha=2026-12-09', 'colaborador')

    await press(wrapper, 'Atendida')
    expect(requests.some((request) => request.method === 'POST')).toBe(false)
    await press(wrapper, 'Sí, fue atendida')

    expect(await requests.find((request) => request.method === 'POST')?.json()).toEqual({ asistio: true })
    expect(wrapper.get('.agenda-card .panel-state').text()).toBe('Atendida')
    expect(wrapper.get('.status-message').text()).toBe('La cita de Ana Cliente quedó como «Atendida».')
    expect(document.activeElement).toBe(wrapper.get('h1').element)
    expect(wrapper.findAll('.agenda-card button')).toHaveLength(0)
  })

  it('explains an appointment that can no longer be marked and brings its state up to date', async () => {
    let estado = 'confirmada'
    agendaApi(() => [citaOf({ estado })], {
      [`POST /panel/citas/${CITA}/asistencia`]: () => {
        estado = 'cancelada'

        return problem(409, 'conflicto', 'Solo se marca la asistencia de una cita confirmada.')
      },
    })
    const { wrapper } = await openAgenda()

    await press(wrapper, 'No asistió')
    await press(wrapper, 'Sí, no asistió')

    expect(wrapper.get('.agenda-card .panel-state').text()).toBe('Cancelada')
    expect(wrapper.get('.problem-notice').text()).toContain('Solo se marca la asistencia de una cita confirmada.')
  })

  it('offers to try again when the agenda does not load', async () => {
    agendaApi(() => [], { 'GET /panel/citas': () => problem(500, 'error-interno', 'Algo falló.') })
    const { wrapper } = await open('/panel/agenda', 'dueno')
    await vi.waitFor(() => expect(wrapper.find('[role="alert"]').exists()).toBe(true))

    expect(wrapper.findAll('button').some((button) => /otra vez|de nuevo|Reintentar/i.test(button.text()))).toBe(true)
  })
})

describe('the live agenda', () => {
  let subscription: Parameters<RealtimeConnection['subscribe']>
  let changeState: (connected: boolean) => void
  const close = vi.fn()

  beforeEach(() => {
    vi.stubEnv('VITE_REVERB_APP_KEY', 'clave-de-prueba')
    vi.stubEnv('VITE_REVERB_HOST', 'reverb.test')
    close.mockReset()
    connect.mockReset().mockImplementation((): RealtimeConnection => ({
      subscribe: (...args) => { subscription = args },
      onStateChange: (listener) => { changeState = listener },
      close,
    }))
  })

  afterEach(() => {
    cleanUp()
    vi.unstubAllEnvs()
  })

  async function openLive(role: 'dueno' | 'colaborador' = 'dueno', query?: string) {
    const opened = await openAgenda(query, role)
    await vi.waitFor(() => expect(connect).toHaveBeenCalledOnce())

    return opened
  }

  async function receive(tipo: string, cita: unknown): Promise<void> {
    subscription[2]({ tipo, cita })
    await flushPromises()
  }

  it.each([
    ['dueno', `business.${STORE_ID}.agenda`],
    ['colaborador', `member.${MEMBER_ID}.agenda`],
  ] as const)('subscribes the %s to their channel and stops on leaving', async (role, channel) => {
    agendaApi(() => [])
    const { router } = await openLive(role)

    expect(subscription.slice(0, 2)).toEqual([channel, 'agenda.actualizada'])

    await router.push('/ayuda')
    await vi.waitFor(() => expect(close).toHaveBeenCalledOnce())
    expect(useAgendaStore().appointments).toEqual([])
  })

  it('joins the store channel for a custom role with view-all', async () => {
    agendaApi(() => [])
    await openAgenda(undefined, 'colaborador', ['appointments:view-all'])
    await vi.waitFor(() => expect(connect).toHaveBeenCalledOnce())
    expect(subscription[0]).toBe(`business.${STORE_ID}.agenda`)
  })

  it('adds, moves and changes an appointment without asking the API, and never repeats it', async () => {
    const { requests } = agendaApi(() => [])
    const { wrapper } = await openLive()

    await receive('creada', citaOf())
    await receive('creada', citaOf())
    expect(wrapper.findAll('.agenda-card')).toHaveLength(1)

    await receive('cancelada', citaOf({ estado: 'cancelada' }))
    expect(wrapper.get('.agenda-card .panel-state').text()).toBe('Cancelada')

    await receive('reprogramada', citaOf({ inicia_en: '2026-12-10T09:00:00-06:00', termina_en: '2026-12-10T09:45:00-06:00' }))
    expect(wrapper.findAll('.agenda-card')).toHaveLength(0)
    expect(agendaRequests(requests)).toHaveLength(1)
  })

  it('ignores an appointment out of view, of another person or badly written', async () => {
    agendaApi(() => [])
    const { wrapper } = await openLive('dueno', `?fecha=2026-12-09&persona=${MEMBER_ID}`)

    await receive('creada', citaOf({ inicia_en: '2026-12-08T09:00:00-06:00' }))
    await receive('creada', citaOf({ persona: { id: OTHER_ID, nombre: 'Otra Persona' } }))
    await receive('creada', { id: CITA })
    await receive('creada', null)

    expect(wrapper.findAll('.agenda-card')).toHaveLength(0)
  })

  it('stays offline until the agenda refresh succeeds, with a retry after failure', async () => {
    const reconnect = pendingResponse()
    const load = vi.fn<() => Response | Promise<Response>>()
      .mockReturnValueOnce(json(200, { data: [] }))
      .mockReturnValueOnce(reconnect.promise)
      .mockReturnValueOnce(json(200, { data: [citaOf()] }))
    const { requests } = agendaApi(() => [], { 'GET /panel/citas': load })
    const { wrapper } = await openLive()

    changeState(false)
    await flushPromises()
    expect(wrapper.get('.status-message').text()).toContain('Sin conexión')

    changeState(true)
    await flushPromises()
    expect(wrapper.get('.status-message').text()).toContain('Sin conexión')

    subscription[3]()
    await flushPromises()
    expect(wrapper.get('.status-message').text()).toContain('Sin conexión')
    expect(agendaRequests(requests)).toHaveLength(2)

    reconnect.respond(problem(503, 'no-disponible', 'La agenda no está disponible.'))
    await flushPromises()
    expect(wrapper.get('.status-message').text()).toContain('Sin conexión')

    const retry = wrapper.get<HTMLButtonElement>('.status-message + button')
    expect(retry.text()).toBe('Actualizar la agenda')
    retry.element.focus()
    await retry.trigger('click')
    await flushPromises()

    expect(wrapper.get('.status-message').text()).not.toContain('Sin conexión')
    expect(wrapper.findAll('.agenda-card')).toHaveLength(1)
    expect(agendaRequests(requests)).toHaveLength(3)
    expect(document.activeElement).toBe(wrapper.get('h1').element)
  })

  it('does not connect without the key of Reverb', async () => {
    vi.stubEnv('VITE_REVERB_APP_KEY', '')
    agendaApi(() => [])
    await openAgenda()
    await flushPromises()

    expect(connect).not.toHaveBeenCalled()
  })
})

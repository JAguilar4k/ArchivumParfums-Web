import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'

import { fakeApi, json, pendingResponse, problem } from '@/api/__tests__/fakeApi'
import { cleanUp, open, page, plain, profile, STORE } from '@/features/storefront/__tests__/fixtures'
import { ANA, APPOINTMENT_ID, appointmentOf, DAY, LUIS, PERFUME, serviceOf, showcaseOf, slotAt } from './fixtures'

afterEach(cleanUp)

const BOOKING = `/tiendas/${STORE}/citas/nueva`
const DATED_BOOKING = BOOKING + '?fecha=' + DAY
const OTHER = { id: '0193b0d4-0000-7000-8000-000000000332', nombre: 'Cuero Blanco' }

/** The answers of the API that the page of the booking asks for, plus those of each test. */
function storeApi(extra: Record<string, (request: Request) => Response | Promise<Response>> = {}) {
  return fakeApi({
    [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
    [`GET /tiendas/${STORE}/servicios`]: () => json(200, { data: [serviceOf()] }),
    [`GET /tiendas/${STORE}/perfumes`]: () => json(200, page(showcaseOf([PERFUME, OTHER]))),
    [`GET /tiendas/${STORE}/disponibilidad`]: () => json(200, { data: [slotAt('09:00'), slotAt('10:00', [ANA])] }),
    ...extra,
  })
}

function button(wrapper: Awaited<ReturnType<typeof open>>['wrapper'], text: string) {
  const found = wrapper.findAll('button').find((candidate) => plain(candidate.text()) === text)

  if (!found) {
    throw new Error(`No button "${text}"`)
  }

  return found
}

describe('booking an appointment', () => {
  it.each([
    { field: 'day', available: true },
    { field: 'service', available: false },
  ])('discards a late availability response after changing the $field', async ({ field, available }) => {
    const response = pendingResponse()
    const current = pendingResponse()
    const otherService = serviceOf({ id: 'other-service', nombre: 'Otra prueba' })
    const availability = vi.fn(() => current.promise).mockImplementationOnce(() => response.promise)
    storeApi({
      [`GET /tiendas/${STORE}/servicios`]: () => json(200, { data: [serviceOf(), otherService] }),
      [`GET /tiendas/${STORE}/disponibilidad`]: availability,
    })
    const { wrapper } = await open(DATED_BOOKING, 'cliente')
    await wrapper.get('input[name="servicio_id"]').setValue(true)
    expect(availability).toHaveBeenCalledOnce()

    if (field === 'day') {
      await wrapper.get('button[aria-label="Día siguiente"]').trigger('click')
    } else {
      await wrapper.get('input[value="other-service"]').setValue(true)
    }

    response.respond(json(200, { data: available ? [slotAt('09:00')] : [] }))
    await flushPromises()

    expect(availability).toHaveBeenCalledTimes(2)
    expect(wrapper.get('.booking__day [role="status"]').text()).toBe('Buscando horarios libres…')
    expect(wrapper.find('button[name="inicia_en"]').exists()).toBe(false)
    expect(wrapper.find('.join-waitlist').exists()).toBe(false)
    current.respond(json(200, { data: [slotAt('11:00')] }))
    await flushPromises()
    expect(wrapper.get('button[name="inicia_en"]').attributes('value')).toBe(slotAt('11:00').inicia_en)
  })

  it('books a slot with the chosen person and perfumes, and opens the appointment with its day, hour and place', async () => {
    const { requests } = storeApi({
      [`POST /tiendas/${STORE}/citas`]: () => json(201, { data: appointmentOf() }),
      [`GET /cuenta/citas/${APPOINTMENT_ID}`]: () => json(200, { data: appointmentOf() }),
    })
    const { wrapper, router } = await open(DATED_BOOKING, 'cliente')

    expect(wrapper.get('h1').text()).toBe('Reservar una cita de prueba')
    expect(wrapper.get('.booking__details dd').text()).toBe('Prueba de olores: 45 minutos, sin costo')

    const availability = requests.find((request) => request.url.includes('/disponibilidad'))
    expect(Object.fromEntries(new URL(availability?.url ?? 'http://x').searchParams)).toEqual({
      servicio: serviceOf().id,
      fecha: DAY,
    })
    expect(plain(wrapper.get('.booking .results-summary').text())).toBe(
      'Hay 2 horarios libres el sábado, 23 de noviembre de 2030.',
    )
    expect(plain(wrapper.get('.slot-list legend').text())).toBe('Hora de la cita, el sábado, 23 de noviembre de 2030')
    expect(wrapper.get('.slot-list__option').text()).toMatch(/Libre\s*09:00 a 09:45/)
    expect(wrapper.get('.slot-list__gap').text()).toBe('Sin horas libres de 09:45 a 10:00')

    await wrapper.get(`button[value="${slotAt('09:00').inicia_en}"]`).trigger('click')
    await wrapper.get('input[name="persona_id"][value="' + LUIS.id + '"]').setValue(true)
    expect(wrapper.find('.slot-list__option').exists()).toBe(false)
    expect(plain(wrapper.get('.slot-list__selection').text())).toContain('Franja elegida 09:00 a 09:45')
    expect(wrapper.get('.booking__details').text()).toContain(LUIS.nombre)
    expect(wrapper.get('.booking__place').text()).toContain(profile.lugar_cita)
    await wrapper.get('input[type="checkbox"]').setValue(true)
    expect(wrapper.get('.perfume-picker__count').text()).toBe('Elegidos: 1 de 5')

    await wrapper.get('form.booking__form').trigger('submit')
    await flushPromises()

    const booking = requests.find((request) => request.method === 'POST')
    expect(await booking?.clone().json()).toEqual({
      servicio_id: serviceOf().id,
      inicia_en: `${DAY}T09:00:00-06:00`,
      persona_id: LUIS.id,
      perfumes: [PERFUME.id],
    })
    // The page of the appointment loads lazily, like every view.
    await vi.waitFor(() => expect(wrapper.find('.appointment-view .facts').exists()).toBe(true))
    expect(router.currentRoute.value.fullPath).toBe(`/cuenta/citas/${APPOINTMENT_ID}`)
    expect(wrapper.get('h1').text()).toBe('Cita del sábado, 23 de noviembre de 2030, 9:00 a. m.')
    expect(wrapper.get('.appointment-view [role="status"]').text()).toBe('Se reservó tu cita de prueba.')
    expect(plain(wrapper.get('.facts').text())).toContain('De 9:00 a. m. a 9:45 a. m., hora de la tienda')
    expect(wrapper.get('.facts').text()).toContain('Te atiendeLuis Mora')
    expect(wrapper.get('.facts').text()).toContain('LugarEscazú, San Rafael, 200 m norte del parque central')
  })

  it('says that the slot was taken, asks again for the slots of the day and keeps the rest of the choice', async () => {
    let answers = 0
    const { requests } = storeApi({
      [`GET /tiendas/${STORE}/disponibilidad`]: () =>
        json(200, { data: answers++ === 0 ? [slotAt('09:00'), slotAt('10:00')] : [slotAt('10:00')] }),
      [`POST /tiendas/${STORE}/citas`]: () => problem(409, 'conflicto', 'Ese horario ya no está disponible.'),
    })
    const { wrapper } = await open(DATED_BOOKING, 'cliente')

    await wrapper.get(`button[value="${slotAt('09:00').inicia_en}"]`).trigger('click')
    await wrapper.get('input[name="persona_id"][value="' + LUIS.id + '"]').setValue(true)
    await wrapper.get('input[type="checkbox"]').setValue(true)
    await wrapper.get('form.booking__form').trigger('submit')
    await flushPromises()

    expect(requests.filter((request) => request.url.includes('/disponibilidad'))).toHaveLength(2)
    expect(wrapper.get('[role="alert"]').text()).toBe('Ese horario ya no está disponible.')
    expect(plain(wrapper.get('.booking .results-summary').text())).toBe('Hay un horario libre el sábado, 23 de noviembre de 2030.')
    expect(wrapper.findAll('button[name="inicia_en"]').map((option) => (option.element as HTMLButtonElement).value)).toEqual([
      slotAt('10:00').inicia_en,
    ])
    // The focus goes to the hours that are left, none chosen; the day, the person and the perfume stay.
    expect(document.activeElement).toBe(wrapper.get('button[name="inicia_en"]').element)
    expect(wrapper.get('button[name="inicia_en"]').attributes('aria-current')).toBeUndefined()
    expect(wrapper.get('button[name="fecha"]').attributes('value')).toBe(DAY)
    expect(wrapper.get('.perfume-picker__count').text()).toBe('Elegidos: 1 de 5')

    await wrapper.get(`button[value="${slotAt('10:00').inicia_en}"]`).trigger('click')

    expect(wrapper.get<HTMLInputElement>('input[name="persona_id"][value="' + LUIS.id + '"]').element.checked).toBe(true)
  })

  it('lets go of the chosen person when the next slot is not theirs', async () => {
    storeApi({
      [`GET /tiendas/${STORE}/disponibilidad`]: () => json(200, { data: [slotAt('09:00'), slotAt('10:00', [ANA]), slotAt('11:00')] }),
    })
    const { wrapper } = await open(DATED_BOOKING, 'cliente')

    await wrapper.get(`button[value="${slotAt('09:00').inicia_en}"]`).trigger('click')
    await wrapper.get('input[name="persona_id"][value="' + LUIS.id + '"]').setValue(true)
    await button(wrapper, 'Cambiar').trigger('click')
    await wrapper.get(`button[value="${slotAt('10:00').inicia_en}"]`).trigger('click')
    await button(wrapper, 'Cambiar').trigger('click')
    await wrapper.get(`button[value="${slotAt('11:00').inicia_en}"]`).trigger('click')

    expect(wrapper.get<HTMLInputElement>('input[name="persona_id"][value=""]').element.checked).toBe(true)
  })

  it('marks the perfumes with the message of a 422', async () => {
    storeApi({
      [`POST /tiendas/${STORE}/citas`]: () =>
        problem(422, 'datos-invalidos', 'Los datos no son válidos.', {
          errores: { perfumes: ['Alguno de los perfumes no está disponible en esta tienda.'] },
        }),
    })
    const { wrapper } = await open(DATED_BOOKING, 'cliente')

    await wrapper.get(`button[value="${slotAt('09:00').inicia_en}"]`).trigger('click')
    await wrapper.get('input[type="checkbox"]').setValue(true)
    await wrapper.get('form.booking__form').trigger('submit')
    await flushPromises()

    expect(wrapper.get('#error-perfumes').text()).toBe('Alguno de los perfumes no está disponible en esta tienda.')
    expect(wrapper.get('.perfume-picker').attributes('aria-describedby')).toBe('pista-perfumes error-perfumes')
  })

  it('names the perfume that the store cannot give to smell', async () => {
    storeApi({
      [`POST /tiendas/${STORE}/citas`]: () =>
        problem(422, 'datos-invalidos', 'Los datos no son válidos.', {
          errores: { 'perfumes.0': ['La tienda no tiene una botella abierta de este perfume para probarlo.'] },
        }),
    })
    const { wrapper } = await open(DATED_BOOKING, 'cliente')

    await wrapper.get(`button[value="${slotAt('09:00').inicia_en}"]`).trigger('click')
    await wrapper.get('input[type="checkbox"]').setValue(true)
    await wrapper.get('form.booking__form').trigger('submit')
    await flushPromises()

    expect(wrapper.get('#error-perfumes').text()).toBe(
      `${PERFUME.nombre}: La tienda no tiene una botella abierta de este perfume para probarlo.`,
    )
    expect(document.activeElement).toBe(wrapper.get('.perfume-picker').element)
  })

  it('asks to choose when the address brings more perfumes than the service lets try', async () => {
    const { requests } = storeApi({
      [`GET /tiendas/${STORE}/servicios`]: () => json(200, { data: [serviceOf({ maximo_perfumes: 1 })] }),
      [`GET /tiendas/${STORE}/perfumes/${PERFUME.id}`]: () => json(200, { data: { ...PERFUME, marca: 'Maison Archivum' } }),
      [`GET /tiendas/${STORE}/perfumes/${OTHER.id}`]: () => json(200, { data: { ...OTHER, marca: 'Maison Archivum' } }),
    })
    const { wrapper } = await open(`${BOOKING}?fecha=${DAY}&perfumes=${PERFUME.id},${OTHER.id}`, 'cliente')

    await wrapper.get(`button[value="${slotAt('09:00').inicia_en}"]`).trigger('click')
    await wrapper.get('form.booking__form').trigger('submit')
    await flushPromises()

    expect(wrapper.get('#error-perfumes').text()).toBe(
      'Este servicio permite probar hasta un perfume. Quita los que no quieras probar.',
    )
    expect(requests.some((request) => request.method === 'POST')).toBe(false)
  })

  it('asks for a service when a date is picked without one', async () => {
    const { requests } = storeApi({
      [`GET /tiendas/${STORE}/servicios`]: () => json(200, { data: [serviceOf(), serviceOf({ id: 'other-service' })] }),
    })
    const { wrapper } = await open(DATED_BOOKING, 'cliente')

    await wrapper.get('button[value="2030-11-24"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('#error-servicio_id').text()).toBe('Elige un servicio.')
    expect(document.activeElement).toBe(wrapper.get('input[name="servicio_id"]').element)
    expect(requests.some((request) => request.url.includes('/disponibilidad'))).toBe(false)
  })

  it('marks today in the store time zone and loads hours only for the selected day', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2030-11-23T03:00:00Z'))
    try {
      const { requests } = storeApi({
        [`GET /tiendas/${STORE}/disponibilidad`]: () => json(200, { data: [] }),
      })
      const { wrapper } = await open(BOOKING, 'cliente')
      const selected = wrapper.get('button[aria-current="date"]')
      expect(selected.attributes('value')).toBe('2030-11-22')
      expect(selected.attributes('aria-pressed')).toBe('false')
      expect(wrapper.find('.booking__day').exists()).toBe(false)
      expect(requests.some(({ url }) => url.includes('/disponibilidad'))).toBe(false)

      await wrapper.get('button[value="' + DAY + '"]').trigger('click')
      await flushPromises()
      const dates = requests.filter(({ url }) => url.includes('/disponibilidad'))
        .map(({ url }) => new URL(url).searchParams.get('fecha'))
      expect(dates).toEqual([DAY])
      expect(wrapper.get('button[name="fecha"]').attributes('value')).toBe(DAY)
    } finally {
      vi.useRealTimers()
    }
  })

  it('opens the slot panel from the calendar and returns focus to Cambiar after each choice', async () => {
    storeApi({
      [`GET /tiendas/${STORE}/disponibilidad`]: (request) =>
        json(200, { data: new URL(request.url).searchParams.get('fecha') === DAY ? [slotAt('09:00'), slotAt('10:00')] : [] }),
    })
    const { wrapper } = await open(BOOKING + '?fecha=2030-11-22', 'cliente')
    expect(wrapper.find('button[name="inicia_en"]').exists()).toBe(false)

    await wrapper.get(`button[value="${DAY}"]`).trigger('click')
    expect(document.activeElement).toBe(wrapper.get('#booking-day').element)
    await flushPromises()

    const time = `button[value="${slotAt('10:00').inicia_en}"]`
    await wrapper.get(time).trigger('click')
    expect(wrapper.find(time).exists()).toBe(false)
    expect(button(wrapper, 'Cambiar').attributes('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(button(wrapper, 'Cambiar').element)

    await button(wrapper, 'Cambiar').trigger('click')
    expect(button(wrapper, 'Cambiar').attributes('aria-expanded')).toBe('true')
    expect(document.activeElement).toBe(wrapper.get(time).element)
    await wrapper.get(time).trigger('click')
    expect(wrapper.find(time).exists()).toBe(false)
    expect(document.activeElement).toBe(button(wrapper, 'Cambiar').element)
  })

  it('shows photos and bottle drawings, and keeps the choice across pages and searches', async () => {
    const photo = 'https://example.test/ambar.webp'
    const { requests } = storeApi({
      [`GET /tiendas/${STORE}/perfumes`]: (request) => {
        const query = new URL(request.url).searchParams
        const next = query.get('pagina') === '2'
        const search = query.get('texto') === 'Cuero'
        const items = showcaseOf(next || search ? [OTHER] : [PERFUME])
        return json(200, page(items.map((item) => ({ ...item, foto_url: next || search ? null : photo })),
          next ? 2 : 1, search ? 1 : 2))
      },
    })
    const { wrapper } = await open(DATED_BOOKING, 'cliente')
    expect(wrapper.get('.perfume-picker img').attributes('src')).toBe(photo)
    expect(wrapper.get('.perfume-picker label:has(input[type="checkbox"])').text()).toContain('Maison Archivum')
    await wrapper.get('input[type="checkbox"]').setValue(true)
    await button(wrapper, 'Página siguiente').trigger('click')
    await flushPromises()

    expect(wrapper.find('.perfume-picker .bottle-art').exists()).toBe(true)
    expect(wrapper.get('.perfume-picker label:has(input[type="checkbox"])').text()).toContain(OTHER.nombre)
    expect(wrapper.get('.perfume-picker__chosen').text()).toContain(PERFUME.nombre)
    expect(wrapper.get('input[type="checkbox"]').element).toHaveProperty('checked', false)

    await wrapper.get('input[type="search"]').setValue(' Cuero ')
    await button(wrapper, 'Buscar perfumes').trigger('click')
    await flushPromises()

    const pages = requests.map(({ url }) => new URL(url))
      .filter((url) => url.pathname === `/api/v1/tiendas/${STORE}/perfumes` && url.searchParams.get('por_pagina') === '6')
      .map((url) => Object.fromEntries(url.searchParams))
    // Every search asks only for the perfumes with an open bottle, the ones the booking accepts.
    const openOnly = { por_pagina: '6', con_decants: 'true' }
    expect(pages).toEqual([openOnly, { ...openOnly, pagina: '2' }, { ...openOnly, texto: 'Cuero' }])
    expect(wrapper.find('.perfume-picker nav').exists()).toBe(false)
    expect(wrapper.get('.perfume-picker__chosen').text()).toContain(PERFUME.nombre)
  })

  it('keeps the perfumes up to the maximum of the service', async () => {
    storeApi({ [`GET /tiendas/${STORE}/servicios`]: () => json(200, { data: [serviceOf({ maximo_perfumes: 1 })] }) })
    const { wrapper } = await open(DATED_BOOKING, 'cliente')

    const [first, second] = wrapper.findAll<HTMLInputElement>('.perfume-picker input[type="checkbox"]')
    await first!.setValue(true)

    expect(wrapper.get('.perfume-picker__count').text()).toBe('Elegidos: 1 de 1')
    expect(wrapper.get('.booking__summary').text()).toContain(PERFUME.nombre)
    expect(first!.element.checked).toBe(true)
    expect(second!.element.disabled).toBe(true)

    await wrapper.get(`button[aria-label="Quitar ${PERFUME.nombre}"]`).trigger('click')

    expect(wrapper.get('.perfume-picker__count').text()).toBe('Elegidos: 0 de 1')
    expect(document.activeElement).toBe(wrapper.get('.perfume-picker__count').element)
    expect(wrapper.find('.perfume-picker__chosen').exists()).toBe(false)
    expect(first!.element.checked).toBe(false)
    expect(second!.element.disabled).toBe(false)
    await second!.setValue(true)
    await second!.setValue(false)
    expect(wrapper.get('.perfume-picker__count').text()).toBe('Elegidos: 0 de 1')
  })

  it('sends a visitor to the sign-in with the choice, and comes back to the same choice', async () => {
    storeApi({ [`GET /tiendas/${STORE}/perfumes/${PERFUME.id}`]: () => json(200, { data: { ...PERFUME, marca: 'Maison Archivum' } }) })
    const first = await open(DATED_BOOKING)

    await first.wrapper.get(`button[value="${slotAt('09:00').inicia_en}"]`).trigger('click')
    await first.wrapper.get('input[name="persona_id"][value="' + ANA.id + '"]').setValue(true)
    await first.wrapper.get('input[type="checkbox"]').setValue(true)

    const signIn = first.wrapper.findAll('a').find((link) => link.text() === 'Inicia sesión para reservar')
    const target = new URL(signIn?.attributes('href') ?? '', 'http://x').searchParams.get('redirect') ?? ''
    const choice = new URL(target, 'http://x').searchParams

    expect(choice.get('servicio')).toBe(serviceOf().id)
    expect(choice.get('fecha')).toBe(DAY)
    expect(choice.get('inicio')).toBe(slotAt('09:00').inicia_en)
    expect(choice.get('persona')).toBe(ANA.id)
    expect(choice.get('perfumes')).toBe(PERFUME.id)

    first.wrapper.unmount()
    const back = await open(target, 'cliente')

    expect(back.wrapper.get('button[name="fecha"]').attributes('value')).toBe(DAY)
    expect(plain(back.wrapper.get('.slot-list__selection').text())).toContain('Franja elegida 09:00 a 09:45')
    expect(button(back.wrapper, 'Cambiar').attributes('aria-expanded')).toBe('false')
    expect(back.wrapper.get<HTMLInputElement>('input[name="persona_id"][value="' + ANA.id + '"]').element.checked).toBe(true)
    expect(back.wrapper.get('.perfume-picker__chosen').text()).toContain('Ámbar Nocturno')
    expect(back.wrapper.findAll('button').some((candidate) => candidate.text() === 'Reservar la cita')).toBe(true)
  })

  it('tells the staff of a store that appointments are booked with a customer account', async () => {
    storeApi()
    const { wrapper } = await open(BOOKING, 'dueno')

    expect(wrapper.get('.booking__staff').text()).toBe('Las citas de prueba se reservan con una cuenta de cliente.')
    expect(wrapper.findAll('button').some((candidate) => candidate.text() === 'Reservar la cita')).toBe(false)
  })
})

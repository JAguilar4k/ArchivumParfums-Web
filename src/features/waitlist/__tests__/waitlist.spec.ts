import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'

import { fakeApi, json, problem } from '@/api/__tests__/fakeApi'
import { DAY, LUIS, SERVICE_ID, serviceOf } from '@/features/appointments/__tests__/fixtures'
import { cleanUp, open, page, plain, profile, STORE } from '@/features/storefront/__tests__/fixtures'
import { remainingTime, type WaitlistEntry } from '../waitlist'

afterEach(cleanUp)

const ENTRY_ID = '0193b0d4-0000-7000-8000-000000000401'
const APPOINTMENT_ID = '0193b0d4-0000-7000-8000-000000000402'
const JOIN = `POST /tiendas/${STORE}/lista-de-espera`

type Wrapper = Awaited<ReturnType<typeof open>>['wrapper']

function entryOf(overrides: Partial<WaitlistEntry> = {}): WaitlistEntry {
  return {
    id: ENTRY_ID,
    tienda: { id: '0193b0d4-0000-7000-8000-000000000030', nombre: 'ArchivumParfums', slug: STORE },
    servicio: { id: SERVICE_ID, nombre: 'Prueba de olores' },
    fecha: DAY,
    franja: 'tarde',
    persona: null,
    estado: 'en_espera',
    oferta_vence_en: null,
    cita: null,
    ...overrides,
  }
}

const offer = (): WaitlistEntry =>
  entryOf({
    estado: 'ofrecida',
    oferta_vence_en: new Date(Date.now() + 80.5 * 60_000).toISOString(),
    cita: {
      id: APPOINTMENT_ID,
      estado: 'apartada',
      inicia_en: `${DAY}T15:00:00-06:00`,
      termina_en: `${DAY}T15:45:00-06:00`,
      persona: LUIS,
    },
  })

function button(wrapper: Wrapper, text: string) {
  const found = wrapper.findAll('button').find((candidate) => plain(candidate.text()) === text)

  if (!found) {
    throw new Error(`No button "${text}"`)
  }

  return found
}

async function click(wrapper: Wrapper, text: string): Promise<void> {
  await button(wrapper, text).trigger('click')
  await flushPromises()
}

describe('joining the waiting list from the booking', () => {
  function bookingApi(join: () => Response = () => json(201, { data: entryOf() })) {
    return fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`GET /tiendas/${STORE}/servicios`]: () => json(200, { data: [serviceOf()] }),
      [`GET /tiendas/${STORE}/perfumes`]: () => json(200, page([])),
      [`GET /tiendas/${STORE}/disponibilidad`]: () => json(200, { data: [] }),
      [JOIN]: join,
    })
  }

  async function chooseDay(wrapper: Wrapper): Promise<void> {
    await wrapper.get('#fecha').setValue(DAY)
    await click(wrapper, 'Ver los horarios libres')
  }

  it('joins a day without free slots with the preferred time', async () => {
    const { requests } = bookingApi()
    const { wrapper } = await open(`/tiendas/${STORE}/citas/nueva`, 'cliente')
    expect(wrapper.find('.join-waitlist').exists()).toBe(false)

    await chooseDay(wrapper)
    await wrapper.get('#franja').setValue('tarde')
    await click(wrapper, 'Anotarme en la lista de espera')

    const request = requests.find(({ method }) => method === 'POST')
    expect(await request?.clone().json()).toEqual({ servicio_id: SERVICE_ID, fecha: DAY, franja: 'tarde' })
    expect(plain(wrapper.get('.join-waitlist').text())).toContain(
      'Quedaste en la lista de espera del sábado, 23 de noviembre de 2030.',
    )
    expect(wrapper.get('.join-waitlist a').attributes('href')).toBe('/cuenta/lista-de-espera')
  })

  it('explains the conflict of an entry that already exists', async () => {
    bookingApi(() => problem(409, 'conflicto', 'Ya tienes una entrada activa para ese servicio y esa fecha.'))
    const { wrapper } = await open(`/tiendas/${STORE}/citas/nueva`, 'cliente')

    await chooseDay(wrapper)
    await click(wrapper, 'Anotarme en la lista de espera')

    expect(wrapper.get('.join-waitlist [role="alert"]').text()).toContain('Ya tienes una entrada activa')
  })

  it('asks a visitor to sign in and comes back to the same day', async () => {
    bookingApi()
    const { wrapper } = await open(`/tiendas/${STORE}/citas/nueva`)

    await chooseDay(wrapper)

    expect(decodeURIComponent(wrapper.get('.join-waitlist a').attributes('href') ?? '')).toContain(`fecha=${DAY}`)
  })
})

describe('my waiting list', () => {
  it('leaves the list after confirming it', async () => {
    let entries = [entryOf()]
    const { requests } = fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      'GET /cuenta/lista-de-espera': () => json(200, { data: entries }),
      [`DELETE /cuenta/lista-de-espera/${ENTRY_ID}`]: () => {
        entries = []

        return new Response(null, { status: 204 })
      },
    })
    const { wrapper } = await open('/cuenta/lista-de-espera', 'cliente')

    expect(plain(wrapper.get('.waitlist__entries h2').text())).toBe('Prueba de olores, el sábado, 23 de noviembre de 2030')
    expect(wrapper.get('.waitlist__entries .facts').text()).toContain('Por la tarde')

    await click(wrapper, 'Salir de la lista')
    await click(wrapper, 'Sí, salir de la lista')

    expect(requests.some(({ method }) => method === 'DELETE')).toBe(true)
    expect(wrapper.get('.waitlist [role="status"]').text()).toBe('Saliste de la lista de espera.')
    expect(wrapper.get('.empty-state').text()).toContain('No estás en ninguna lista de espera.')
  })

  it('accepts an offer with its remaining time and links to the confirmed appointment', async () => {
    let entry = offer()
    fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      'GET /cuenta/lista-de-espera': () => json(200, { data: [entry] }),
      [`POST /cuenta/lista-de-espera/${ENTRY_ID}/aceptacion`]: () => {
        entry = { ...entry, estado: 'aceptada', oferta_vence_en: null }

        return json(200, { data: entry })
      },
    })
    const { wrapper } = await open('/cuenta/lista-de-espera', 'cliente')

    expect(plain(wrapper.text())).toContain('Te quedan 1 h 20 min para aceptar.')
    await click(wrapper, 'Aceptar la cita')

    expect(wrapper.get('.waitlist [role="status"]').text()).toBe('Tu cita quedó confirmada.')
    expect(document.activeElement).toBe(wrapper.get('h1').element)
    expect(wrapper.get('.waitlist__entries a').attributes('href')).toBe(`/cuenta/citas/${APPOINTMENT_ID}`)
  })

  it('shows the conflict of an expired offer and loads the list again', async () => {
    let entry = offer()
    fakeApi({
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      'GET /cuenta/lista-de-espera': () => json(200, { data: [entry] }),
      [`POST /cuenta/lista-de-espera/${ENTRY_ID}/aceptacion`]: () => {
        entry = entryOf({ estado: 'vencida' })

        return problem(409, 'conflicto', 'La oferta de la lista de espera ya venció.')
      },
    })
    const { wrapper } = await open('/cuenta/lista-de-espera', 'cliente')

    await click(wrapper, 'Aceptar la cita')

    await vi.waitFor(() => expect(wrapper.get('.waitlist__entries .facts').text()).toContain('La oferta venció'))
    expect(wrapper.get('.waitlist [role="alert"]').text()).toContain('ya venció')
    expect(wrapper.text()).not.toContain('Aceptar la cita')
  })
})

describe('the remaining time of an offer', () => {
  it.each([
    ['2030-11-23T12:00:00Z', 'Te quedan 2 h para aceptar.'],
    ['2030-11-23T10:05:30Z', 'Te quedan 5 min para aceptar.'],
    ['2030-11-23T10:00:30Z', 'Te queda menos de un minuto para aceptar.'],
    ['2030-11-23T09:59:00Z', 'El plazo para aceptar terminó.'],
  ])('until %s', (expiresAt, text) => {
    expect(remainingTime(expiresAt, new Date('2030-11-23T10:00:00Z'))).toBe(text)
  })
})

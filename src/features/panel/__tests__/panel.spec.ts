import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'

import { fakeApi, json, problem } from '@/api/__tests__/fakeApi'
import { orderOf, ORDER_ID } from '@/features/orders/__tests__/fixtures'
import { cleanUp, open, page } from '@/features/storefront/__tests__/fixtures'
import type { PanelBottle } from '../bottles/bottle'
import { checkAddDrawer } from './addDrawer'

afterEach(() => {
  vi.restoreAllMocks()
  cleanUp()
})

const BOTTLE_ID = '0193b0d4-0000-7000-8000-0000000000c1'

function bottleOf(changes: Partial<PanelBottle> = {}): PanelBottle {
  return {
    id: BOTTLE_ID,
    presentacion_id: 'p-1-100',
    perfume: { id: 'pf-1', marca: 'Maison Noctis', nombre: 'Oud Nocturno' },
    presentacion: { id: 'p-1-100', ml: 100 },
    ml_totales: 100,
    ml_restantes: 80,
    ml_reservados: 10,
    ml_disponibles: 70,
    estado: 'abierta',
    abierta_en: '2026-11-01T12:00:00-06:00',
    notas: null,
    ...changes,
  }
}

function buttonNamed(wrapper: Awaited<ReturnType<typeof open>>['wrapper'], name: string) {
  const button = wrapper.findAll('button').find((item) => item.text() === name)

  if (!button) throw new Error(`No button named ${name}`)

  return button
}

describe('the panel of the store', () => {
  it('registers a bottle in the drawer, reloads the table and announces the result', async () => {
    const bottle = bottleOf()
    let registered = false
    const { requests } = fakeApi({
      'GET /panel/botellas': () => json(200, page(registered ? [bottle] : [])),
      'GET /panel/perfumes': () => json(200, page([bottle.perfume])),
      'GET /panel/perfumes/pf-1/presentaciones': () => json(200, { data: [bottle.presentacion] }),
      'POST /panel/botellas': () => {
        registered = true
        return json(201, { data: bottle })
      },
    })
    const { wrapper } = await open('/panel/botellas', 'dueno')
    expect(requests.some((request) => new URL(request.url).pathname.endsWith('/panel/perfumes'))).toBe(false)

    const trigger = await checkAddDrawer(wrapper, 'Registrar una botella', '#botella-perfume')
    expect(wrapper.get('.empty-state button').text()).toBe('Registrar una botella')
    await wrapper.get('.empty-state button').trigger('click')
    await flushPromises()
    await wrapper.get('#botella-perfume').setValue(bottle.perfume.id)
    await flushPromises()
    await wrapper.get('#botella-presentacion').setValue(bottle.presentacion.id)
    await wrapper.get('#botella-restantes').setValue('80')
    await wrapper.get('#botella-abierta').setValue('2026-11-01')
    await wrapper.get('dialog[open] form').trigger('submit')
    await flushPromises()

    expect(await requests.find((request) => request.method === 'POST')?.json()).toMatchObject({
      presentacion_id: bottle.presentacion.id,
      ml_restantes: 80,
    })
    expect(wrapper.find('dialog[open]').exists()).toBe(false)
    expect(document.activeElement).toBe(trigger.element)
    expect(wrapper.get('.status-message[role="status"]').text()).toBe('Se registró la botella de Oud Nocturno, 100 ml.')
    expect(wrapper.get('tbody a').text()).toBe('Oud Nocturno, 100 ml')
  })

  it('opens on the orders of the store and filters them by state from the address', async () => {
    const { requests } = fakeApi({ 'GET /panel/pedidos': () => json(200, page([orderOf({ estado: 'listo', pagado: 72000, saldo: 62500 })])) })
    const { wrapper, router } = await open('/panel', 'dueno')

    expect(router.currentRoute.value.name).toBe('panel-orders')
    expect(wrapper.get('h1').text()).toBe('Pedidos')
    expect(wrapper.get('nav[aria-label="Secciones del panel"] [aria-current="page"]').text()).toBe('Pedidos')
    expect(wrapper.get('tbody tr').text()).toContain('Ana Cliente')
    expect(wrapper.get('tbody tr').text()).toContain('Listo para entregar')

    await router.push({ name: 'panel-orders', query: { estado: 'listo' } })
    await flushPromises()

    const last = new URL(requests[requests.length - 1]?.url ?? '')
    expect(last.searchParams.get('estado')).toBe('listo')
    expect(wrapper.get('.panel-tabs [aria-current="page"]').text()).toBe('Listos')
    expect(wrapper.get('.results-summary[role="status"]').text()).toBe('Listos: 1 pedido, página 1 de 1.')
    expect(document.activeElement).toBe(wrapper.get('h1').element)
  })

  it('shows no balance for an order that is still waiting for its deposit', async () => {
    fakeApi({ 'GET /panel/pedidos': () => json(200, page([orderOf({ estado: 'pendiente_de_pago', pagado: 0, saldo: 62500 })])) })
    const { wrapper } = await open('/panel/pedidos', 'dueno')

    const cells = wrapper.findAll('tbody tr td')
    const balance = cells[cells.length - 1]
    expect(balance?.text()).toBe('—: falta pagar el adelanto')
  })

  it('shows "Sin permiso" to a collaborator who opens the panel by its address', async () => {
    fakeApi({})
    const { wrapper } = await open('/panel/pedidos', 'colaborador')

    expect(wrapper.get('h1').text()).toBe('Sin permiso')
  })

  it('prepares the decants of an order after a confirmation and announces it', async () => {
    const confirmed = orderOf({ estado: 'confirmado', por_cobrar_ahora: 0, pagado: 72000, saldo: 62500 })
    const { requests } = fakeApi({
      [`GET /panel/pedidos/${ORDER_ID}`]: () => json(200, { data: confirmed }),
      [`POST /panel/pedidos/${ORDER_ID}/preparacion`]: () =>
        json(200, { data: { ...confirmed, lineas: confirmed.lineas.map((line) => line.tipo === 'decant' ? { ...line, estado: 'preparada' } : line) } }),
    })
    const { wrapper } = await open(`/panel/pedidos/${ORDER_ID}`, 'dueno')

    await buttonNamed(wrapper, 'Preparar los decants').trigger('click')
    expect(document.activeElement?.textContent?.trim()).toBe('No, volver')
    expect(requests.some((request) => request.method === 'POST')).toBe(false)

    await buttonNamed(wrapper, 'Sí, preparar los decants').trigger('click')
    await flushPromises()

    expect(requests.filter((request) => request.method === 'POST')).toHaveLength(1)
    expect(wrapper.get('.status-message[role="status"]').text()).toBe('Se prepararon los decants del pedido.')
    expect(wrapper.text()).toContain('Preparada')
    expect(wrapper.findAll('button').some((button) => button.text() === 'Preparar los decants')).toBe(false)
  })

  it('explains the 409 of an order that cannot be delivered yet', async () => {
    const ready = orderOf({ estado: 'listo', pagado: 134500, saldo: 0 })
    fakeApi({
      [`GET /panel/pedidos/${ORDER_ID}`]: () => json(200, { data: ready }),
      [`POST /panel/pedidos/${ORDER_ID}/entrega`]: () =>
        problem(409, 'conflicto', 'El reembolso pendiente debe resolverse antes de entregar el pedido.'),
    })
    const { wrapper } = await open(`/panel/pedidos/${ORDER_ID}`, 'dueno')

    await buttonNamed(wrapper, 'Entregar el pedido').trigger('click')
    await buttonNamed(wrapper, 'Sí, entregar el pedido').trigger('click')
    await flushPromises()

    expect(wrapper.get('.problem-notice[role="alert"]').text()).toBe('El reembolso pendiente debe resolverse antes de entregar el pedido.')
    expect(document.activeElement?.textContent?.trim()).toBe('Entregar el pedido')
  })

  it.each([
    ['sinpe', 'SINPE Móvil', 'Comprobante 0042'],
    ['efectivo', 'efectivo', 'Recibo 0042'],
  ])('requires a reference before confirming the balance paid by %s', async (method, label, reference) => {
    let paid = false
    const ready = orderOf({ estado: 'listo', pagado: 72000, saldo: 62500 })
    const { requests } = fakeApi({
      [`GET /panel/pedidos/${ORDER_ID}`]: () =>
        json(200, { data: paid ? { ...ready, pagado: 134500, saldo: 0 } : ready }),
      [`POST /panel/pedidos/${ORDER_ID}/pagos-manuales`]: () => {
        paid = true

        return json(201, {
          data: {
            id: 'pm-1', proposito: 'saldo', monto: 62500, pasarela: 'manual', estado: 'confirmado', metodo: method,
            referencia: reference, registrado_por: { id: 'u-1', nombre: 'Dana Dueña' }, registrado_en: '2026-11-20T10:00:00-06:00',
          },
        })
      },
    })
    const { wrapper } = await open(`/panel/pedidos/${ORDER_ID}`, 'dueno')

    expect((wrapper.get('#pago-monto').element as HTMLInputElement).value).toBe('62500')
    const form = wrapper.get('form[aria-labelledby="pago-manual-titulo"]')
    const input = form.get('#pago-referencia')
    await form.get(`input[name="metodo"][value="${method}"]`).setValue(true)
    await input.setValue('   ')
    await form.trigger('submit')

    expect(form.find('#pago-pregunta').exists()).toBe(false)
    expect(form.get('[role="status"] .field-error').text()).toBe('Escribe la referencia del pago.')
    expect(input.attributes('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(input.element)
    expect(requests.some((request) => request.method === 'POST')).toBe(false)

    await input.setValue(` ${reference} `)
    await form.trigger('submit')
    expect(form.get('#pago-pregunta').text()).toContain(label)
    expect(requests.some((request) => request.method === 'POST')).toBe(false)

    await buttonNamed(wrapper, 'Sí, registrar el pago').trigger('click')
    await flushPromises()

    const payment = requests.find((request) => request.method === 'POST')
    expect(await payment?.json()).toEqual({ metodo: method, monto: 62500, referencia: reference })
    expect(wrapper.get('.status-message[role="status"]').text()).toMatch(/^Se registró un pago de ₡\s?62\s?500\.$/)
    expect(wrapper.find('form[aria-labelledby="pago-manual-titulo"]').exists()).toBe(false)
    expect(wrapper.findAll('button').some((button) => button.text() === 'Entregar el pedido')).toBe(true)
  })

  it('requires a reason to adjust the ml of a bottle and explains a 409 from the API', async () => {
    let refuse = true
    const { requests } = fakeApi({
      [`GET /panel/botellas/${BOTTLE_ID}`]: () => json(200, { data: bottleOf() }),
      [`GET /panel/botellas/${BOTTLE_ID}/movimientos`]: () => json(200, page([])),
      [`POST /panel/botellas/${BOTTLE_ID}/ajustes`]: () =>
        refuse
          ? problem(409, 'conflicto', 'La botella no tiene suficientes ml disponibles para esa operación o está vacía.')
          : json(201, {
              data: {
                movimiento: { id: 'm-1', tipo: 'ajuste', ml: -3, motivo: 'Derrame', fecha: '2026-11-20T10:00:00-06:00', hecho_por: 'Dana Dueña', linea_pedido_id: null, canjeado: false },
                botella: bottleOf({ ml_restantes: 77, ml_disponibles: 67 }),
              },
            }),
    })
    const { wrapper } = await open(`/panel/botellas/${BOTTLE_ID}`, 'dueno')

    expect(wrapper.get('h1').text()).toBe('Oud Nocturno, 100 ml')
    const form = wrapper.get('form[aria-labelledby="ajuste-titulo"]')
    const reason = form.get('#ajuste-motivo')
    await form.get('#ajuste-ml').setValue('90')
    await reason.setValue('   ')
    await form.trigger('submit')

    expect(form.find('#ajuste-pregunta').exists()).toBe(false)
    expect(form.get('[role="status"] .field-error').text()).toBe('Escribe el motivo del ajuste.')
    expect(reason.attributes('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(reason.element)
    expect(requests.some((request) => request.method === 'POST')).toBe(false)

    await reason.setValue('Conteo')
    await form.trigger('submit')
    expect(requests.some((request) => request.method === 'POST')).toBe(false)
    await buttonNamed(wrapper, 'Sí, ajustar').trigger('click')
    await flushPromises()

    expect(form.get('.problem-notice[role="alert"]').text())
      .toBe('La botella no tiene suficientes ml disponibles para esa operación o está vacía.')
    expect(document.activeElement).toBe(buttonNamed(wrapper, 'Ajustar la botella').element)

    refuse = false
    await form.get('#ajuste-ml').setValue('3')
    await reason.setValue(' Derrame ')
    await form.trigger('submit')
    await buttonNamed(wrapper, 'Sí, ajustar').trigger('click')
    await flushPromises()

    const adjustments = requests.filter((request) => request.method === 'POST')
    expect(await adjustments[adjustments.length - 1]?.json()).toEqual({ ml: -3, motivo: 'Derrame' })
    expect(wrapper.get('.status-message[role="status"]').text()).toBe('Se restaron 3 ml. Quedan 67 ml disponibles.')
    expect(document.activeElement).toBe(wrapper.get('h1').element)
  })
})

describe('the perfumes of the panel', () => {
  const created = {
    id: '0193b0d4-0000-7000-8000-0000000000d1', marca: 'Maison Noctis', nombre: 'Sal Marina', concentracion: null, genero: null,
    familia: 'Acuática', descripcion: null, notas: { salida: ['Sal', 'Limón'], corazon: [], fondo: ['Ámbar'] },
    etiquetas: { momento: ['dia'], clima: ['calido'], ocasion: ['Playa'] }, activo: true, presentaciones: [],
  }

  it('lists only the perfumes without a photo and says so', async () => {
    const { requests } = fakeApi({ 'GET /panel/perfumes': () => json(200, page([created])) })
    const { wrapper, router } = await open('/panel/perfumes', 'dueno')

    await wrapper.get('input[name="sin_foto"]').setValue(true)
    await wrapper.get('form[role="search"]').trigger('submit')
    await flushPromises()

    expect(router.currentRoute.value.query).toEqual({ sin_foto: '1' })
    expect(new URL(requests.slice(-1)[0]!.url).searchParams.get('sin_foto')).toBe('true')
    expect(wrapper.get('.results-summary').text()).toBe('1 perfume sin foto.')
  })

  it('creates a perfume with its notes by layer and its labels, then opens it to add presentations', async () => {
    const { requests } = fakeApi({
      'POST /panel/perfumes': () => json(201, { data: created }),
      [`GET /panel/perfumes/${created.id}`]: () => json(200, { data: created }),
      [`GET /panel/perfumes/${created.id}/presentaciones`]: () => json(200, { data: [] }),
    })
    const { wrapper, router } = await open('/panel/perfumes/nuevo', 'dueno')

    expect(wrapper.get('h1').text()).toBe('Agregar un perfume')
    // The hint of the notes sits in their own group, not below the description.
    const notes = wrapper.get('#pista-perfume-notas').element.closest('fieldset')
    expect(notes?.querySelector('legend')?.textContent).toBe('Notas')
    expect(['#perfume-salida', '#perfume-corazon', '#perfume-fondo'].every((id) => notes?.querySelector(id))).toBe(true)
    expect(wrapper.get('#perfume-corazon').attributes('aria-describedby')).toContain('pista-perfume-notas')
    await wrapper.get('#perfume-marca').setValue('Maison Noctis')
    await wrapper.get('#perfume-nombre').setValue('Sal Marina')
    await wrapper.get('#perfume-familia').setValue('Acuática')
    await wrapper.get('#perfume-salida').setValue('Sal, Limón')
    await wrapper.get('#perfume-fondo').setValue('Ámbar')
    await wrapper.get('input[name="etiquetas.momento"][value="dia"]').setValue(true)
    await wrapper.get('input[name="etiquetas.clima"][value="calido"]').setValue(true)
    await wrapper.get('#perfume-ocasion').setValue('Playa')
    await wrapper.get('form[aria-labelledby="perfume-datos-titulo"]').trigger('submit')
    await flushPromises()

    expect(await requests.find((request) => request.method === 'POST')?.json()).toEqual({
      marca: 'Maison Noctis', nombre: 'Sal Marina', concentracion: null, genero: null, familia: 'Acuática', descripcion: null,
      notas: { salida: ['Sal', 'Limón'], corazon: [], fondo: ['Ámbar'] },
      etiquetas: { momento: ['dia'], clima: ['calido'], ocasion: ['Playa'] },
    })
    expect(router.currentRoute.value.name).toBe('panel-perfume')
    expect(wrapper.get('h1').text()).toBe('Sal Marina')
    expect(wrapper.get('.status-message[role="status"]').text()).toBe('Se agregó Sal Marina. Ahora agrega sus presentaciones y, si quieres, una foto.')
    expect(wrapper.text()).toContain('Sal Marina todavía no tiene presentaciones.')
    expect(requests.filter((request) => request.method === 'POST')).toHaveLength(1)
  })

  it.each([false, true])('previews and uploads the photo after creation (retry: %s)', async (retry) => {
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', class extends URL {
      static createObjectURL = () => 'blob:perfume-photo'
      static revokeObjectURL = revokeObjectURL
    })
    const photoUrl = 'https://example.test/sal-marina.png'
    const path = `/panel/perfumes/${created.id}`
    let attempts = 0
    const { requests } = fakeApi({
      'POST /panel/perfumes': () => json(201, { data: created }),
      [`GET ${path}`]: () => json(200, { data: created }),
      [`GET ${path}/presentaciones`]: () => json(200, { data: [] }),
      [`POST ${path}/foto`]: () => {
        attempts++
        return retry && attempts === 1
          ? problem(503, 'no-disponible', 'No se pudo subir la foto.')
          : json(201, { data: { foto_url: photoUrl } })
      },
    })
    const { wrapper } = await open('/panel/perfumes/nuevo', 'dueno')
    const photo = wrapper.get('#perfume-foto')
    const file = new File(['photo'], 'sal-marina.png', { type: 'image/png' })
    const append = vi.spyOn(FormData.prototype, 'append')
    Object.defineProperty(photo.element, 'files', { value: [file] })
    await photo.trigger('change')

    expect(wrapper.get('img[alt="Vista previa de la foto"]').attributes('src')).toBe('blob:perfume-photo')
    expect(requests.some((request) => request.method === 'POST')).toBe(false)

    await wrapper.get('#perfume-marca').setValue(created.marca)
    await wrapper.get('#perfume-nombre').setValue(created.nombre)
    await wrapper.get('form[aria-labelledby="perfume-datos-titulo"]').trigger('submit')
    await vi.waitFor(() => expect(wrapper.get('h1').text()).toBe(created.nombre))

    const posts = () => requests.filter((request) => request.method === 'POST')
    expect(posts().map((request) => new URL(request.url).pathname)).toEqual([
      '/api/v1/panel/perfumes', `/api/v1${path}/foto`,
    ])
    expect(append).toHaveBeenCalledWith('foto', file)
    expect(posts()[1]?.headers.get('content-type')).toMatch(/^multipart\/form-data; boundary=/)

    const notice = wrapper.get('.panel-perfume > .status-message')
    expect(notice.text()).toContain(retry ? 'Puedes volver a intentarlo' : 'se subió su foto')
    expect(wrapper.find('img[alt="Vista previa de la foto"]').exists()).toBe(retry)

    if (retry) {
      await wrapper.get('form[aria-labelledby="foto-titulo"]').trigger('submit')
      await flushPromises()
    }

    expect(posts().map((request) => new URL(request.url).pathname)).toEqual([
      '/api/v1/panel/perfumes', `/api/v1${path}/foto`, ...(retry ? [`/api/v1${path}/foto`] : []),
    ])
    expect(notice.text()).not.toContain('No se pudo subir la foto')
    expect(wrapper.get('img[alt="Foto nueva de Sal Marina"]').attributes('src')).toBe(photoUrl)
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:perfume-photo')
  })
})

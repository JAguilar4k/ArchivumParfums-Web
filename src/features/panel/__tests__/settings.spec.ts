import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'

import { fakeApi, json, problem } from '@/api/__tests__/fakeApi'
import { cleanUp, open, profile, STORE } from '@/features/storefront/__tests__/fixtures'
import { offsetIn } from '../settings/storeTime'
import { checkAddDrawer } from './addDrawer'

afterEach(cleanUp)

const PROFILE = {
  id: '0193b0d4-0000-7000-8000-000000000030', nombre: 'ArchivumParfums', slug: 'archivum', lugar_cita: 'San Carlos', zona_horaria: 'America/Costa_Rica',
  ajustes: {
    margen_botella: 20000, tamanos_decant_ml: [2, 5, 10], anticipacion_minima_horas: 2, horizonte_reserva_dias: 30, plazo_cambio_cita_horas: 12,
    apartado_lista_espera_horas: 24, vencimiento_sin_pago_minutos: 30, recordatorios_horas: [24, 2], pasarela_por_defecto: 'onvo', tipo_cambio_usd: null,
    tipo_cambio_vigente: { valor: 445.79, fecha: '2026-12-08', fuente: 'hacienda' },
  },
}
const PERSON = '0193b0d4-0000-7000-8000-000000000021'
const MEMBER = { id: PERSON, nombre: 'Leo Colaborador', correo: 'leo@example.test', rol: 'colaborador', atiende_citas: true, activo: true }
const SHOP_ROLE = { id: '0193b0d4-0000-7000-8000-000000000022', nombre: 'Recepción', permisos: ['appointments:view-all'] }

describe('the settings of the store in the panel', () => {
  it('saves the profile and its settings, and marks a field and an item of a list from a 422', async () => {
    let refuse = true
    const { requests } = fakeApi({
      'GET /panel/tienda': () => json(200, { data: PROFILE }),
      'PATCH /panel/tienda': () => refuse
        ? problem(422, 'datos-invalidos', 'Revisa los datos.', { errores: { zona_horaria: ['La zona horaria no es válida.'], 'ajustes.tamanos_decant_ml.1': ['Ese tamaño está repetido.'] } })
        : json(200, { data: { ...PROFILE, nombre: 'Archivum' } }),
    })
    const { wrapper } = await open('/panel/tienda', 'dueno')

    expect((wrapper.get('#ajuste-tamanos').element as HTMLInputElement).value).toBe('2, 5, 10')
    expect(wrapper.get('#pista-ajuste-cambio').text()).toContain('Hoy se usa ₡445,79, venta de Hacienda del martes, 8 de diciembre de 2026.')
    await wrapper.get('#tienda-zona').setValue('Marte/Olympus')
    await wrapper.get('#ajuste-tamanos').setValue('2, 2')
    await wrapper.get('form[aria-labelledby="tienda-datos-titulo"]').trigger('submit')
    await flushPromises()

    expect(wrapper.get('#tienda-zona').attributes('aria-invalid')).toBe('true')
    expect(wrapper.get('#ajuste-tamanos').attributes('aria-invalid')).toBe('true')
    expect(wrapper.text()).toContain('Ese tamaño está repetido.')
    expect(document.activeElement?.id).toBe('tienda-zona')

    refuse = false
    await wrapper.get('#tienda-zona').setValue('America/Costa_Rica')
    await wrapper.get('#ajuste-tamanos').setValue('2, 5')
    await wrapper.get('#tienda-nombre').setValue('Archivum')
    await wrapper.get('form[aria-labelledby="tienda-datos-titulo"]').trigger('submit')
    await flushPromises()

    const body = await requests.filter((request) => request.method === 'PATCH').pop()?.json()
    expect(body.nombre).toBe('Archivum')
    expect(body.ajustes.tamanos_decant_ml).toEqual([2, 5])
    expect(body.ajustes.recordatorios_horas).toEqual([24, 2])
    expect(wrapper.get('.status-message[role="status"]').text()).toBe('Se guardaron los datos de la tienda.')
  })

  it('warns before uploading a logo that is not an image of up to 2 MB', async () => {
    const { requests } = fakeApi({ 'GET /panel/tienda': () => json(200, { data: PROFILE }) })
    const { wrapper } = await open('/panel/tienda', 'dueno')

    const input = wrapper.get('#tienda-logo')
    Object.defineProperty(input.element, 'files', { value: [new File(['x'], 'logo.gif', { type: 'image/gif' })], configurable: true })
    await input.trigger('change')

    expect(input.attributes('aria-invalid')).toBe('true')
    expect(wrapper.text()).toContain('El logo debe ser una imagen PNG, JPG o WebP.')

    await wrapper.get('form[aria-labelledby="logo-titulo"]').trigger('submit')
    await flushPromises()
    expect(requests.some((request) => request.url.includes('/logo'))).toBe(false)
  })

  it('previews and discards a selected logo before uploading while keeping the current logo', async () => {
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', class extends URL {
      static createObjectURL = () => 'blob:logo-preview'
      static revokeObjectURL = revokeObjectURL
    })
    const { requests } = fakeApi({
      'GET /panel/tienda': () => json(200, { data: PROFILE }),
      [`GET /tiendas/${STORE}`]: () => json(200, { data: { ...profile, slug: PROFILE.slug } }),
    })
    const { wrapper } = await open('/panel/tienda', 'dueno')
    const form = wrapper.get('form[aria-labelledby="logo-titulo"]')
    const input = form.get('#tienda-logo')
    const file = new File(['logo'], 'logo.png', { type: 'image/png' })
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
    await input.trigger('change')

    expect(form.get('figcaption').text()).toBe('Vista previa del logo nuevo')
    expect(form.get('figure img').attributes('src')).toBe('blob:logo-preview')
    const discard = form.get('button[type="button"]')
    expect(discard.text()).toBe('Descartar')
    await discard.trigger('click')

    expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith('blob:logo-preview')
    expect(form.get('figcaption').text()).toBe('Logo actual')
    expect(form.get('figure img').attributes('src')).toBe(profile.logo_url)
    expect(form.get('[role="status"]').text()).toBe('Se descartó el archivo seleccionado.')
    expect(document.activeElement).toBe(input.element)
    expect(form.findAll('button').some((button) => button.text() === 'Descartar')).toBe(false)
    await form.trigger('submit')
    await flushPromises()
    expect(requests.some((request) => request.url.includes('/logo'))).toBe(false)
  })

  it('takes the logo away after asking and shows that the store has none', async () => {
    let logo: string | null = 'https://archivos.test/logo.png'
    const { requests } = fakeApi({
      'GET /panel/tienda': () => json(200, { data: PROFILE }),
      [`GET /tiendas/${STORE}`]: () => json(200, { data: { ...profile, slug: PROFILE.slug, logo_url: logo } }),
      'DELETE /panel/tienda/logo': () => {
        logo = null
        return new Response(null, { status: 204 })
      },
    })
    const { wrapper } = await open('/panel/tienda', 'dueno')
    const form = wrapper.get('form[aria-labelledby="logo-titulo"]')
    const buttonNamed = (name: string) => form.findAll('button').find((button) => button.text() === name)!

    await buttonNamed('Quitar el logo').trigger('click')
    expect(requests.some((request) => request.method === 'DELETE')).toBe(false)
    await buttonNamed('Sí, quitar el logo').trigger('click')
    await flushPromises()

    expect(form.get('[role="status"]').text()).toBe('Se quitó el logo. La tienda muestra su monograma.')
    expect(form.find('figure').exists()).toBe(false)
    expect(document.activeElement).toBe(form.get('#tienda-logo').element)
  })

  it('shows "Sin permiso" when the API answers 403', async () => {
    fakeApi({ 'GET /panel/servicios': () => problem(403, 'prohibido', 'No tienes permiso.') })
    const { wrapper } = await open('/panel/servicios', 'dueno')

    expect(wrapper.findAll('h1').map((title) => title.text())).toContain('Sin permiso')
  })

  it('adds and edits services in the drawer and keeps store hours on their own route', async () => {
    const service = { id: 's-1', nombre: 'Prueba guiada', duracion_minutos: 45, precio: 2000, margen_minutos: 10, maximo_perfumes: 3, activo: true }
    let added = false
    const { requests } = fakeApi({
      'GET /panel/servicios': () => json(200, { data: added ? [service] : [] }),
      'POST /panel/servicios': () => {
        added = true
        return json(201, { data: service })
      },
    })
    const { wrapper } = await open('/panel/servicios', 'dueno')
    expect(wrapper.get('h1').text()).toBe('Servicios')
    expect(document.title).toMatch(/^Servicios · /)
    expect(wrapper.get('a[href="/panel/horarios"]').text()).toBe('Horarios')
    expect(requests.some((request) => request.url.endsWith('/panel/horario'))).toBe(false)

    const trigger = await checkAddDrawer(wrapper, 'Agregar un servicio', '#servicio-nombre')
    const emptyAction = wrapper.get('.empty-state button')
    expect(emptyAction.text()).toBe('Agregar un servicio')
    await emptyAction.trigger('click')
    await wrapper.get('#servicio-nombre').setValue(service.nombre)
    await wrapper.get('#servicio-duracion').setValue('45')
    await wrapper.get('#servicio-precio').setValue('2000')
    await wrapper.get('dialog[open] form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('dialog[open]').exists()).toBe(false)
    expect(document.activeElement).toBe(trigger.element)
    expect(wrapper.get('.status-message[role="status"]').text()).toBe('Se agregó el servicio Prueba guiada.')
    expect(wrapper.get('tbody').text()).toContain(service.nombre)
    expect(await requests.find((request) => request.method === 'POST')?.json()).toMatchObject({ nombre: service.nombre, duracion_minutos: 45, precio: 2000 })

    await wrapper.get('tbody .panel-table__actions > button').trigger('click')
    const drawer = wrapper.get('dialog[open]')
    expect(drawer.get('h2').text()).toBe(`Editar ${service.nombre}`)
    expect(drawer.get<HTMLInputElement>('#servicio-nombre').element.value).toBe(service.nombre)
    expect(drawer.get<HTMLInputElement>('#servicio-duracion').element.value).toBe('45')
  })

  it('edits the hours of the week by ranges and marks the range that overlaps', async () => {
    let refuse = true
    const { requests } = fakeApi({
      'GET /panel/horario': () => json(200, { data: { tramos: [{ dia_semana: '1', inicio: '10:00', fin: '13:00' }] } }),
      'PUT /panel/horario': () => refuse
        ? problem(422, 'datos-invalidos', 'Revisa el horario.', { errores: { 'tramos.1.inicio': ['Este tramo se traslapa con otro del mismo día.'] } })
        : json(200, { data: { tramos: [{ dia_semana: '1', inicio: '10:00', fin: '13:00' }, { dia_semana: '1', inicio: '14:00', fin: '18:00' }] } }),
    })
    const { wrapper } = await open('/panel/horarios', 'dueno')

    expect(wrapper.get('h1').text()).toBe('Horarios')
    expect(document.title).toMatch(/^Horarios · /)
    expect(wrapper.get('a[href="/panel/horarios"][aria-current="page"]').text()).toBe('Horarios')
    expect(requests.some((request) => request.url.endsWith('/panel/servicios'))).toBe(false)
    expect(wrapper.findAll('.panel-week > li')).toHaveLength(7)
    const monday = wrapper.findAll('.panel-week > li')[0]!
    await monday.findAll('button').find((button) => button.text().startsWith('Agregar un tramo'))!.trigger('click')
    const added = monday.findAll('input[type="time"]')
    expect(added).toHaveLength(4)
    expect(document.activeElement).toBe(added[2]!.element)
    await added[2]!.setValue('12:00')
    await added[3]!.setValue('18:00')
    await wrapper.get('.panel-week').element.closest('form')!.dispatchEvent(new Event('submit'))
    await flushPromises()

    expect(await requests.find((request) => request.method === 'PUT')?.json()).toEqual({
      tramos: [{ dia_semana: 1, inicio: '10:00', fin: '13:00' }, { dia_semana: 1, inicio: '12:00', fin: '18:00' }],
    })
    expect(added[2]!.attributes('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(added[2]!.element)
    expect(monday.text()).toContain('Este tramo se traslapa con otro del mismo día.')

    refuse = false
    await added[2]!.setValue('14:00')
    await wrapper.get('.panel-week').element.closest('form')!.dispatchEvent(new Event('submit'))
    await flushPromises()
    expect(wrapper.text()).toContain('Se guardó el horario.')
  })

  it('adds a person who attends appointments and clears the password', async () => {
    let added = false
    const { requests } = fakeApi({
      'GET /panel/roles': () => problem(404, 'no-encontrado', 'No existe esta ruta.'),
      'GET /panel/personal': () => json(200, { data: added ? [MEMBER] : [] }),
      'POST /panel/personal': () => {
        added = true

        return json(201, { data: MEMBER })
      },
    })
    const { wrapper } = await open('/panel/personal', 'dueno')

    const trigger = await checkAddDrawer(wrapper, 'Agregar una persona', '#persona-nombre')
    expect(wrapper.get('.empty-state button').text()).toBe('Agregar una persona')
    await wrapper.get('.empty-state button').trigger('click')
    await wrapper.get('#persona-nombre').setValue('Leo Colaborador')
    await wrapper.get('#persona-correo').setValue('leo@example.test')
    await wrapper.get('#persona-contrasena').setValue('una-frase-secreta-larga')
    await wrapper.get('form[aria-labelledby="persona-form-titulo"]').trigger('submit')
    await flushPromises()

    expect(await requests.find((request) => request.method === 'POST')?.json()).toEqual({
      nombre: 'Leo Colaborador', correo: 'leo@example.test', contrasena: 'una-frase-secreta-larga', rol: 'colaborador', atiende_citas: true,
    })
    expect(wrapper.find('dialog[open]').exists()).toBe(false)
    expect(document.activeElement).toBe(trigger.element)
    expect(wrapper.get('.status-message[role="status"]').text()).toBe('Se agregó a Leo Colaborador. Ya puede iniciar sesión con leo@example.test.')
    expect(wrapper.get('tbody').text()).toContain('Atiende citas')
    expect(wrapper.get('tbody a').attributes('href')).toBe(`/panel/personal/${PERSON}`)

    await trigger.trigger('click')
    expect(wrapper.get<HTMLInputElement>('#persona-contrasena').element.value).toBe('')
  })

  it('offers a store role by id and shows its name in the staff list', async () => {
    const assigned = { ...MEMBER, rol_id: SHOP_ROLE.id, rol_nombre: SHOP_ROLE.nombre }
    let added = false
    const { requests } = fakeApi({
      'GET /panel/roles': () => json(200, { data: [SHOP_ROLE] }),
      'GET /panel/personal': () => json(200, { data: added ? [assigned] : [] }),
      'POST /panel/personal': () => {
        added = true
        return json(201, { data: assigned })
      },
    })
    const { wrapper } = await open('/panel/personal', 'dueno', ['staff:manage'])
    await wrapper.get('button[aria-label="Agregar una persona"]').trigger('click')
    await flushPromises()
    const drawer = wrapper.get('dialog[open]')
    expect(drawer.get('#persona-rol').findAll('option').map((option) => option.text())).toEqual(['Elige un rol', 'Dueño', 'Recepción'])
    await drawer.get('#persona-rol').setValue(SHOP_ROLE.id)
    await drawer.get('#persona-nombre').setValue(MEMBER.nombre)
    await drawer.get('#persona-correo').setValue(MEMBER.correo)
    await drawer.get('#persona-contrasena').setValue('una-frase-inicial-larga')
    await drawer.get('form').trigger('submit')
    await flushPromises()

    expect(await requests.find((request) => request.method === 'POST')?.json()).toMatchObject({ rol: SHOP_ROLE.id })
    expect(wrapper.get('tbody').text()).toContain('Recepción')
  })

  it('edits staff without resending the role, then warns before changing it to Dueño', async () => {
    let member = { ...MEMBER, rol_id: SHOP_ROLE.id as string | null, rol_nombre: SHOP_ROLE.nombre }
    const { requests } = fakeApi({
      'GET /panel/roles': () => json(200, { data: [SHOP_ROLE] }),
      ['GET /panel/personal/' + PERSON]: () => json(200, { data: member }),
      ['PATCH /panel/personal/' + PERSON]: async (request) => {
        const { nombre, rol } = await request.clone().json()
        member = rol ? { ...member, nombre, rol, rol_id: null, rol_nombre: 'Dueño' } : { ...member, nombre }
        return json(200, { data: member })
      },
    })
    const { wrapper } = await open('/panel/personal/' + PERSON, 'dueno', ['staff:manage'])
    const form = wrapper.get('form[aria-labelledby="persona-datos-titulo"]')
    const role = form.get<HTMLSelectElement>('select[name="rol"]')
    expect(role.element.value).toBe(SHOP_ROLE.id)
    expect(requests.some((request) => request.url.endsWith('/horario'))).toBe(false)
    await form.get('input[name="nombre"]').setValue('Leo')
    await form.trigger('submit')
    await flushPromises()

    const patches = () => requests.filter((request) => request.method === 'PATCH')
    expect(await patches()[0]?.json()).toEqual({ nombre: 'Leo', atiende_citas: true })
    await role.setValue('dueno')
    expect(form.get('[role="alert"]').text()).toBe('Esta persona tendrá que volver a iniciar sesión.')
    expect(patches()).toHaveLength(1)
    await form.trigger('submit')
    await flushPromises()

    expect(await patches()[1]?.json()).toMatchObject({ rol: 'dueno' })
    expect(wrapper.get('.panel-head__lead').text()).toContain('Dueño')
  })

  it('asks an owner with old permissions to sign in again on both staff pages', async () => {
    const { requests } = fakeApi({})
    const { wrapper, router } = await open('/panel/personal', 'dueno', ['business:configure'])
    expect(wrapper.get('[role="alert"]').text()).toContain('Cierra sesión y vuelve a iniciarla')
    expect(wrapper.find('nav[aria-label="Secciones del panel"] a[href="/panel/roles"]').exists()).toBe(true)

    await router.push('/panel/roles')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('Cierra sesión y vuelve a iniciarla')
    expect(requests.filter((request) => new URL(request.url).pathname.startsWith('/api/v1/panel/'))).toHaveLength(0)
  })

  it('lists the blocks of the agenda and only lets edit those written in the panel', async () => {
    const { requests } = fakeApi({
      'GET /panel/tienda': () => json(200, { data: PROFILE }),
      'GET /panel/personal': () => json(200, { data: [MEMBER] }),
      'GET /panel/bloqueos': () => json(200, {
        data: [
          { id: 'b-1', persona_id: null, inicia_en: '2035-12-24T00:00:00-06:00', termina_en: '2035-12-25T00:00:00-06:00', motivo: 'Nochebuena', origen: 'manual' },
          { id: 'b-2', persona_id: PERSON, inicia_en: '2035-12-26T09:00:00-06:00', termina_en: '2035-12-26T11:00:00-06:00', motivo: 'Ocupado', origen: 'google' },
        ],
      }),
      'POST /panel/bloqueos': () => json(201, { data: {} }),
    })
    const { wrapper } = await open('/panel/bloqueos?desde=2035-12-01&hasta=2035-12-31', 'dueno')

    const rows = wrapper.findAll('tbody tr')
    expect(rows[0]!.text()).toContain('Toda la tienda')
    expect(rows[0]!.findAll('button').map((button) => button.text())).toEqual(['Editar', 'Borrar'])
    expect(rows[1]!.text()).toContain('Leo Colaborador')
    expect(rows[1]!.text()).toContain('Se cambia en Google Calendar')
    expect(rows[1]!.findAll('button')).toHaveLength(0)
    const list = requests.find((request) => request.url.includes('/panel/bloqueos'))
    expect(new URL(list!.url).searchParams.get('hasta')).toBe('2036-01-01')

    const trigger = await checkAddDrawer(wrapper, 'Agregar un bloqueo', '#bloqueo-persona')
    await rows[0]!.get('button').trigger('click')
    const drawer = wrapper.get('dialog[open]')
    expect(drawer.get('h2').text()).toBe('Editar el bloqueo')
    expect(drawer.get<HTMLInputElement>('#bloqueo-motivo').element.value).toBe('Nochebuena')
    expect(drawer.get<HTMLInputElement>('#bloqueo-inicia').element.value).toBe('2035-12-24T00:00')
    await drawer.trigger('cancel')

    await trigger.trigger('click')
    await wrapper.get('#bloqueo-inicia').setValue('2035-12-31T09:00')
    await wrapper.get('#bloqueo-termina').setValue('2035-12-31T12:00')
    await wrapper.get('#bloqueo-motivo').setValue('Inventario')
    await wrapper.get('form[aria-labelledby="bloqueo-form-titulo"]').trigger('submit')
    await flushPromises()

    expect(await requests.find((request) => request.method === 'POST')?.json()).toEqual({
      persona_id: null, inicia_en: '2035-12-31T09:00:00-06:00', termina_en: '2035-12-31T12:00:00-06:00', motivo: 'Inventario',
    })
    expect(wrapper.find('dialog[open]').exists()).toBe(false)
    expect(document.activeElement).toBe(trigger.element)
    expect(wrapper.get('.status-message[role="status"]').text()).toBe('Se agregó el bloqueo.')
  })

  it('writes an hour of the store with its own offset', () => {
    expect(offsetIn('America/Costa_Rica', '2026-12-02T10:00')).toBe('-06:00')
  })
})

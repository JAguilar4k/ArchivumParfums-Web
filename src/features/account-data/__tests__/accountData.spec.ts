import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'

import { fakeApi, json, problem } from '@/api/__tests__/fakeApi'
import { accountOf } from '@/features/session/__tests__/accounts'
import { STORAGE_KEY, useSessionStore } from '@/features/session/store'
import { cleanUp, open, page, profile, STORE } from '@/features/storefront/__tests__/fixtures'

afterEach(() => {
  cleanUp()
  vi.restoreAllMocks()
})

const history = { citas: [], lista_de_espera: [], pedidos: [], pagos: [], paquetes_comprados: [], avisos: [] }
const stores = [
  { id: '0192f0c4-0000-7000-8000-000000000001', nombre: 'ArchivumParfums', telefono: '8888-0001', whatsapp_aceptado_en: null, ...history },
  { id: '0192f0c4-0000-7000-8000-000000000003', nombre: 'Aromas del Valle', telefono: null, whatsapp_aceptado_en: null, ...history },
]

function exported() {
  return {
    cuenta: {
      id: '0193b0d4-0000-7000-8000-000000000020',
      nombre: 'Ana Cliente',
      correo: 'cuenta@example.test',
      privacidad_aceptada_en: null,
      version_aviso_privacidad: null,
    },
    tiendas: stores,
  }
}

const exportedRoute = {
  'GET /cuenta/datos': () =>
    new Response(JSON.stringify(exported()), {
      headers: { 'Content-Type': 'application/json', 'Content-Disposition': 'attachment; filename="mis-datos-ana.json"' },
    }),
}

type Wrapper = Awaited<ReturnType<typeof open>>['wrapper']

async function press(wrapper: Wrapper, text: string): Promise<void> {
  const button = wrapper.findAll('button').find((item) => item.text() === text)

  if (button?.attributes('type') === 'submit') {
    await wrapper.findAll('form').find((form) => form.element.contains(button.element))?.trigger('submit')
  } else {
    await button?.trigger('click')
  }

  await flushPromises()
}

describe('"Mis datos"', () => {
  it('saves the file of the API with its name, and the token goes in the header', async () => {
    const { requests } = fakeApi(exportedRoute)
    let blob: Blob | null = null
    vi.stubGlobal('URL', Object.assign(URL, {
      createObjectURL: vi.fn((value: Blob) => {
        blob = value

        return 'blob:datos'
      }),
      revokeObjectURL: vi.fn(),
    }))
    const clicked = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      expect([this.download, this.href]).toEqual(['mis-datos-ana.json', 'blob:datos'])
    })
    const { wrapper } = await open('/cuenta/datos', 'cliente')

    await press(wrapper, 'Descargar mis datos')

    expect(clicked).toHaveBeenCalledOnce()
    expect(JSON.parse(await (blob as unknown as Blob).text())).toEqual(exported())
    expect(requests[requests.length - 1]?.headers.get('Authorization')).toBe('Bearer 1|prueba')
    expect(requests[requests.length - 1]?.url).not.toContain('prueba')
    expect(wrapper.get('.status-message').text()).toBe('Se descargó el archivo mis-datos-ana.json.')
  })

  it('sends only what changed, and the new name reaches the session', async () => {
    const { requests } = fakeApi({
      ...exportedRoute,
      'PATCH /cuenta': () => new Response(null, { status: 204 }),
      'GET /cuenta': () => json(200, { data: { ...accountOf('cliente'), nombre: 'Ana Nueva' } }),
    })
    const { wrapper } = await open('/cuenta/datos', 'cliente')

    await press(wrapper, 'Guardar mis datos')
    expect(requests.some((request) => request.method === 'PATCH')).toBe(false)
    expect(wrapper.get('.status-message').text()).toBe('No hay cambios que guardar.')

    await wrapper.get('#nombre').setValue('Ana Nueva')
    await press(wrapper, 'Guardar mis datos')

    expect(await requests.find((request) => request.method === 'PATCH')?.json()).toEqual({ nombre: 'Ana Nueva' })
    expect(wrapper.get('.status-message').text()).toBe('Se guardaron tus datos.')
    expect(useSessionStore().account?.nombre).toBe('Ana Nueva')
  })

  it('asks for the password to change the email and marks each field of a 422', async () => {
    const { requests } = fakeApi({
      ...exportedRoute,
      'PATCH /cuenta': () =>
        problem(422, 'datos-invalidos', 'Revisa los datos.', {
          errores: { contrasena_actual: ['La contraseña actual no es correcta.'], 'telefonos.1.telefono': ['El teléfono no es válido.'] },
        }),
    })
    const { wrapper } = await open('/cuenta/datos', 'cliente')
    expect(wrapper.find('#contrasena_actual').exists()).toBe(false)

    await wrapper.get('#correo').setValue('ana@example.test')
    await wrapper.get('#contrasena_actual').setValue('otra-frase')
    await wrapper.get('#telefono-1').setValue('abc')
    await press(wrapper, 'Guardar mis datos')

    expect(await requests[requests.length - 1]?.json()).toEqual({
      correo: 'ana@example.test',
      contrasena_actual: 'otra-frase',
      telefonos: [
        { tienda: stores[0]?.id, telefono: '8888-0001', acepta_whatsapp: false },
        { tienda: stores[1]?.id, telefono: 'abc', acepta_whatsapp: false },
      ],
    })
    expect(wrapper.get('#error-contrasena_actual').text()).toBe('La contraseña actual no es correcta.')
    expect(wrapper.get('#telefono-1').attributes('aria-invalid')).toBe('true')
    expect(document.activeElement?.id).toBe('contrasena_actual')
    expect((wrapper.get('#contrasena_actual').element as HTMLInputElement).value).toBe('')
  })

  it('accepts and withdraws the notices by WhatsApp of one store', async () => {
    const accepted = { ...exported(), tiendas: [{ ...stores[0], telefono: '+50688880001', whatsapp_aceptado_en: '2026-12-23T10:00:00+00:00' }, stores[1]] }
    let current: unknown = exported()
    const { requests } = fakeApi({
      'GET /cuenta/datos': () => json(200, current),
      'PATCH /cuenta': () => {
        current = accepted

        return new Response(null, { status: 204 })
      },
      'GET /cuenta': () => json(200, { data: accountOf('cliente') }),
    })
    const { wrapper } = await open('/cuenta/datos', 'cliente')
    const checkbox = () => wrapper.get('#whatsapp-0').element as HTMLInputElement
    const sent = async () => {
      const patches = requests.filter((request) => request.method === 'PATCH')

      return (await patches[patches.length - 1]?.clone().json())?.telefonos[0]
    }
    expect(checkbox().checked).toBe(false)

    await wrapper.get('#telefono-0').setValue('+506 8888 0001')
    await wrapper.get('#whatsapp-0').setValue(true)
    await press(wrapper, 'Guardar mis datos')

    expect(await sent()).toEqual({ tienda: stores[0]?.id, telefono: '+506 8888 0001', acepta_whatsapp: true })
    expect(checkbox().checked).toBe(true)

    await wrapper.get('#whatsapp-0').setValue(false)
    await press(wrapper, 'Guardar mis datos')

    expect(await sent()).toEqual({ tienda: stores[0]?.id, telefono: '+50688880001', acepta_whatsapp: false })
  })

  it('clears a phone that is left empty', async () => {
    const { requests } = fakeApi({
      ...exportedRoute,
      'PATCH /cuenta': () => new Response(null, { status: 204 }),
      'GET /cuenta': () => json(200, { data: accountOf('cliente') }),
    })
    const { wrapper } = await open('/cuenta/datos', 'cliente')

    await wrapper.get('#telefono-0').setValue('')
    await press(wrapper, 'Guardar mis datos')

    expect(await requests.find((request) => request.method === 'PATCH')?.json()).toEqual({
      telefonos: [
        { tienda: stores[0]?.id, telefono: null, acepta_whatsapp: false },
        { tienda: stores[1]?.id, telefono: null, acepta_whatsapp: false },
      ],
    })
  })

  it('belongs to the customers only', async () => {
    fakeApi({ [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }) })
    const { router } = await open('/cuenta/datos', 'colaborador')

    expect(router.currentRoute.value.name).toBe('forbidden')
  })
})

describe('"Eliminar mi cuenta"', () => {
  it('sends nothing before the step that explains it, and keeps the account when the customer goes back', async () => {
    const { requests } = fakeApi(exportedRoute)
    const { wrapper } = await open('/cuenta/datos', 'cliente')

    await press(wrapper, 'Eliminar mi cuenta')
    expect(wrapper.text()).toContain('Se borra: tu nombre, tu correo y tu teléfono')
    expect(wrapper.text()).toContain('Se conserva: los pedidos, pagos y reembolsos')
    expect(document.activeElement?.id).toBe('eliminar-pregunta')

    await press(wrapper, 'No, conservar mi cuenta')
    expect(wrapper.find('#eliminar-contrasena').exists()).toBe(false)
    expect(requests.some((request) => request.method === 'DELETE')).toBe(false)
  })

  it('shows a wrong password without closing the session', async () => {
    fakeApi({
      ...exportedRoute,
      'DELETE /cuenta': () =>
        problem(422, 'datos-invalidos', 'Revisa los datos.', { errores: { contrasena_actual: ['La contraseña actual no es correcta.'] } }),
    })
    const { wrapper, router } = await open('/cuenta/datos', 'cliente')

    await press(wrapper, 'Eliminar mi cuenta')
    await wrapper.get('#eliminar-contrasena').setValue('otra-frase')
    await press(wrapper, 'Sí, eliminar mi cuenta')

    expect(wrapper.get('#error-contrasena_actual').text()).toBe('La contraseña actual no es correcta.')
    expect(document.activeElement?.id).toBe('eliminar-contrasena')
    expect(useSessionStore().isSignedIn).toBe(true)
    expect(router.currentRoute.value.name).toBe('account-data')
  })

  it('explains the 409 of an account with orders in progress', async () => {
    fakeApi({ ...exportedRoute, 'DELETE /cuenta': () => problem(409, 'conflicto', 'Tiene pedidos en curso.') })
    const { wrapper } = await open('/cuenta/datos', 'cliente')

    await press(wrapper, 'Eliminar mi cuenta')
    await press(wrapper, 'Sí, eliminar mi cuenta')

    expect(wrapper.get('.problem-notice').text()).toContain('Tiene pedidos en curso.')
  })

  it('forgets the session and opens the showcase with the 204', async () => {
    const { requests } = fakeApi({
      ...exportedRoute,
      'DELETE /cuenta': () => new Response(null, { status: 204 }),
      [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
      [`GET /tiendas/${STORE}/perfumes`]: () => json(200, page([])),
    })
    const { wrapper, router } = await open('/cuenta/datos', 'cliente')

    await press(wrapper, 'Eliminar mi cuenta')
    await wrapper.get('#eliminar-contrasena').setValue('una-frase-secreta')
    await press(wrapper, 'Sí, eliminar mi cuenta')

    expect(await requests.find((request) => request.url.endsWith('/cuenta') && request.method === 'DELETE')?.json()).toEqual({
      contrasena_actual: 'una-frase-secreta',
    })
    expect(requests.some((request) => request.url.includes('/sesiones'))).toBe(false)
    expect(useSessionStore().isSignedIn).toBe(false)
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    // The showcase is a module that loads when it opens.
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('storefront'))
  })
})

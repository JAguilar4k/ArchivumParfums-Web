import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { fakeApi, json, problem } from '@/api/__tests__/fakeApi'
import { cleanUp, open } from '@/features/storefront/__tests__/fixtures'
import { checkAddDrawer } from './addDrawer'

const collaborator = { id: 'rol-1', nombre: 'Colaborador', permisos: ['appointments:view-own'] }
const permissions = [
  { clave: 'appointments:view-own', descripcion: 'Ver tus citas' },
  { clave: 'catalog:manage', descripcion: 'Administrar el catálogo' },
]

function roleApi(extra: Parameters<typeof fakeApi>[0] = {}) {
  return fakeApi({
    'GET /panel/roles': () => json(200, { data: [collaborator] }),
    'GET /panel/permisos': () => json(200, { data: permissions }),
    ...extra,
  })
}

async function openRoles() {
  return open('/panel/roles', 'dueno', ['staff:manage'])
}

afterEach(cleanUp)

describe('roles and permissions in the panel', () => {
  it('lists the fixed owner and editable collaborator with the permission descriptions', async () => {
    roleApi()
    const { wrapper } = await openRoles()

    const [owner, editable] = wrapper.findAll('tbody tr')
    expect(owner?.text()).toContain('Dueño Fijo')
    expect(owner?.text()).toContain('Ver tus citas')
    expect(owner?.text()).toContain('Administrar el catálogo')
    expect(owner?.findAll('button')).toHaveLength(0)
    expect(editable?.text()).toContain('Colaborador')
    expect(editable?.text()).toContain('Ver tus citas')
    expect(editable?.findAll('button').map((button) => button.text())).toEqual(['Editar', 'Borrar'])
  })

  it('requires a permission before creating a role and returns focus to Add', async () => {
    const { requests } = roleApi({
      'POST /panel/roles': () => json(201, { data: { id: 'rol-2', nombre: 'Catálogo', permisos: ['catalog:manage'] } }),
    })
    const { wrapper } = await openRoles()
    const trigger = await checkAddDrawer(wrapper, 'Agregar un rol', '#rol-nombre')
    await trigger.trigger('click')
    const drawer = wrapper.get('dialog[open]')
    await drawer.get('#rol-nombre').setValue('Catálogo')
    await drawer.get('form').trigger('submit')
    expect(drawer.get('#error-permisos').text()).toBe('Elige al menos un permiso.')
    expect(requests.some((request) => request.method === 'POST')).toBe(false)

    await drawer.get('input[value="catalog:manage"]').setValue(true)
    await drawer.get('form').trigger('submit')
    await flushPromises()

    expect(await requests.find((request) => request.method === 'POST')?.json()).toEqual({ nombre: 'Catálogo', permisos: ['catalog:manage'] })
    expect(wrapper.get('tbody').text()).toContain('Catálogo')
    expect(wrapper.find('dialog[open]').exists()).toBe(false)
    expect(document.activeElement).toBe(trigger.element)
  })

  it('prefills the editable role and warns before submitting changed permissions', async () => {
    const { requests } = roleApi({
      'PATCH /panel/roles/rol-1': () => json(200, { data: { ...collaborator, permisos: ['appointments:view-own', 'catalog:manage'] } }),
    })
    const { wrapper } = await openRoles()
    const edit = wrapper.get('tbody button[aria-haspopup="dialog"]')
    await edit.trigger('click')
    const drawer = wrapper.get('dialog[open]')
    expect(drawer.get<HTMLInputElement>('#rol-nombre').element.value).toBe('Colaborador')
    expect(drawer.get<HTMLInputElement>('input[value="appointments:view-own"]').element.checked).toBe(true)
    expect(drawer.find('[role="alert"]').exists()).toBe(false)
    await drawer.get('input[value="catalog:manage"]').setValue(true)
    expect(drawer.get('[role="alert"]').text()).toContain('volver a iniciar sesión')
    expect(requests.some((request) => request.method === 'PATCH')).toBe(false)
    await drawer.get('form').trigger('submit')
    await flushPromises()

    expect(await requests.find((request) => request.method === 'PATCH')?.json()).toEqual({
      nombre: 'Colaborador', permisos: ['appointments:view-own', 'catalog:manage'],
    })
    expect(wrapper.get('tbody tr:nth-child(2)').text()).toContain('Administrar el catálogo')
    expect(document.activeElement).toBe(edit.element)
  })

  it('shows 422 errors next to the name and permissions and focuses the name', async () => {
    roleApi({
      'POST /panel/roles': () => problem(422, 'datos-invalidos', 'Revisa los datos.', {
        errores: { nombre: ['Ya existe ese nombre.'], 'permisos.0': ['Ese permiso no está disponible.'] },
      }),
    })
    const { wrapper } = await openRoles()
    await wrapper.get('button[aria-label="Agregar un rol"]').trigger('click')
    const drawer = wrapper.get('dialog[open]')
    await drawer.get('#rol-nombre').setValue('Colaborador')
    await drawer.get('input[value="catalog:manage"]').setValue(true)
    await drawer.get('form').trigger('submit')
    await flushPromises()

    expect(drawer.get('#error-nombre').text()).toBe('Ya existe ese nombre.')
    expect(drawer.get('fieldset #error-permisos').text()).toBe('Ese permiso no está disponible.')
    expect(drawer.get('#rol-nombre').attributes('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(drawer.get('#rol-nombre').element)
  })

  it('confirms deletion, explains the assigned-role conflict and removes the role on success', async () => {
    let assigned = true
    const { requests } = roleApi({
      'DELETE /panel/roles/rol-1': () => assigned
        ? problem(409, 'conflicto', 'Rol en uso.')
        : new Response(null, { status: 204 }),
    })
    const { wrapper } = await openRoles()
    const row = wrapper.get('tbody tr:nth-child(2)')
    const press = (label: string) => row.findAll('button').find((button) => button.text() === label)!.trigger('click')
    await press('Borrar')
    expect(requests.some((request) => request.method === 'DELETE')).toBe(false)
    await press('Sí, borrar')
    await flushPromises()
    expect(row.get('[role="alert"]').text()).toContain('Hay personas con este rol.')

    assigned = false
    await press('Borrar')
    await press('Sí, borrar')
    await flushPromises()
    expect(wrapper.findAll('tbody tr')).toHaveLength(1)
    expect(document.activeElement).toBe(wrapper.get('h1').element)
  })
})

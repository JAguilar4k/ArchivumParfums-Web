import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { fakeApi, json, problem } from '@/api/__tests__/fakeApi'
import type { components } from '@/api/schema'
import { cleanUp, open, page, plain } from '@/features/storefront/__tests__/fixtures'
import { checkAddDrawer } from '../../__tests__/addDrawer'

afterEach(cleanUp)

const plan: components['schemas']['PanelDecantPackPlan'] = {
  id: '0193b0d4-0000-7000-8000-0000000000e1',
  nombre: 'Selección de verano',
  cantidad_decants: 5,
  ml_por_decant: 5,
  precio: 18000,
  vigencia_dias: 180,
  precio_maximo_por_ml: 500,
  activo: false,
}

describe('decant packs in the owner panel', () => {
  it('creates an offer off sale, edits its fields and confirms both sale changes', async () => {
    let offers: components['schemas']['PanelDecantPackPlan'][] = []
    const { requests } = fakeApi({
      'GET /panel/paquetes': () => json(200, { data: offers }),
      'POST /panel/paquetes': () => {
        offers = [plan]
        return json(201, { data: plan })
      },
      [`PATCH /panel/paquetes/${plan.id}`]: async (request) => {
        const updated = { ...offers[0], ...await request.clone().json() }
        offers = [updated]
        return json(200, { data: updated })
      },
    })
    const { wrapper } = await open('/panel/paquetes', 'dueno')

    expect(wrapper.get('[aria-current="page"][href="/panel/paquetes"]').text()).toBe('Paquetes de decants')
    const trigger = await checkAddDrawer(wrapper, 'Agregar un paquete', '#paquete-nombre')
    expect(wrapper.get('.empty-state p').text()).toBe('Todavía no hay ofertas de paquetes.')
    expect(wrapper.get('.empty-state button').text()).toBe('Agregar un paquete')
    await wrapper.get('.empty-state button').trigger('click')
    const form = wrapper.get('dialog[open] form')
    await form.get('#paquete-nombre').setValue(' Selección de verano ')
    await form.get('#paquete-cantidad').setValue('5')
    await form.get('#paquete-ml').setValue('5')
    await form.get('#paquete-precio').setValue('18000')
    await form.get('#paquete-vigencia').setValue('180')
    await form.get('#paquete-tope').setValue('500')
    await form.trigger('submit')
    await flushPromises()

    const create = requests.find((request) => request.method === 'POST')
    expect(await create?.json()).toEqual({
      nombre: 'Selección de verano',
      cantidad_decants: 5,
      ml_por_decant: 5,
      precio: 18000,
      vigencia_dias: 180,
      precio_maximo_por_ml: 500,
      activo: false,
    })
    expect(wrapper.get('tbody tr').text()).toContain('Fuera de la venta')
    expect(wrapper.get('.status-message[role="status"]').text()).toContain('Se agregó «Selección de verano».')
    expect(wrapper.find('dialog[open]').exists()).toBe(false)
    expect(document.activeElement).toBe(trigger.element)

    await wrapper.get('tbody [type="button"]').trigger('click')
    const editForm = wrapper.get('dialog[open] form')
    expect(document.activeElement).toBe(editForm.get('#paquete-nombre').element)
    expect(editForm.get<HTMLInputElement>('#paquete-nombre').element.value).toBe(plan.nombre)
    expect(editForm.get<HTMLInputElement>('#paquete-tope').element.value).toBe('500')
    await editForm.get('#paquete-nombre').setValue('Selección de invierno')
    await editForm.get('#paquete-precio').setValue('19500')
    await editForm.get('#paquete-tope').setValue('')
    await editForm.trigger('submit')
    await flushPromises()

    const edits = requests.filter((request) => request.method === 'PATCH')
    expect(edits).toHaveLength(1)
    expect(await edits[0]?.json()).toEqual({
      nombre: 'Selección de invierno',
      cantidad_decants: 5,
      ml_por_decant: 5,
      precio: 19500,
      vigencia_dias: 180,
      precio_maximo_por_ml: null,
    })
    const row = wrapper.get('tbody tr')
    expect(plain(row.text())).toContain('₡19 500')
    expect(row.text()).toContain('Sin tope')

    for (const active of [true, false]) {
      const action = wrapper.get('tbody tr .panel-action')
      const label = active ? 'Poner a la venta' : 'Quitar de la venta'
      const count = requests.filter((request) => request.method === 'PATCH').length
      expect(action.get('button').text()).toBe(label)
      await action.get('button').trigger('click')
      expect(action.get('[role="group"]').text()).toContain('Selección de invierno')
      expect(document.activeElement?.textContent?.trim()).toBe('No, volver')
      expect(requests.filter((request) => request.method === 'PATCH')).toHaveLength(count)
      await action.get('[role="group"] button').trigger('click')
      await flushPromises()

      const updates = requests.filter((request) => request.method === 'PATCH')
      expect(updates).toHaveLength(count + 1)
      expect(await updates[count]?.json()).toEqual({ activo: active })
      expect(wrapper.get('tbody tr').text()).toContain(active ? 'A la venta' : 'Fuera de la venta')
      expect(wrapper.get('.status-message[role="status"]').text()).toContain(active ? 'quedó a la venta' : 'quedó fuera de la venta')
    }
  })

  it('shows the API validation for a size the store does not sell and focuses it', async () => {
    fakeApi({
      'GET /panel/paquetes': () => json(200, { data: [] }),
      'POST /panel/paquetes': () =>
        problem(422, 'datos-invalidos', 'Revisa los datos.', {
          errores: { ml_por_decant: ['La tienda no ofrece ese tamaño de decant.'] },
        }),
    })
    const { wrapper } = await open('/panel/paquetes', 'dueno')
    await wrapper.get('.panel-table-heading button').trigger('click')
    const form = wrapper.get('form[aria-labelledby="paquete-form-titulo"]')
    const size = form.get('#paquete-ml')
    await form.get('#paquete-nombre').setValue(plan.nombre)
    await form.get('#paquete-cantidad').setValue('5')
    await size.setValue('7')
    await form.get('#paquete-precio').setValue('18000')
    await form.get('#paquete-vigencia').setValue('180')
    await form.trigger('submit')
    await flushPromises()

    expect(form.get('.field-error').text()).toBe('La tienda no ofrece ese tamaño de decant.')
    expect(size.attributes('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(size.element)
    expect(size.attributes('aria-describedby')).toBe(form.get('.field-error').attributes('id'))
  })

  it('filters and pages the sold packs using the URL and shows the API balance and status', async () => {
    const purchased: components['schemas']['PanelSoldPack'] = {
      id: 'pack-1',
      cliente: { nombre: 'Ana Cliente' },
      oferta: { id: plan.id, nombre: plan.nombre },
      decants_totales: 5,
      decants_restantes: 2,
      ml_por_decant: 5,
      estado: 'vencido',
      vence_en: '2026-11-30T21:00:00Z',
    }
    const { requests } = fakeApi({
      'GET /panel/paquetes-vendidos': (request) => {
        const query = new URL(request.url).searchParams
        const current = Number(query.get('pagina'))
        const filtered = query.get('estado') === 'vencido'
        return json(200, page(filtered ? [purchased] : [], current, filtered ? 2 : 1))
      },
    })
    const { wrapper, router } = await open('/panel/paquetes-vendidos?estado=vencido', 'dueno')

    expect(wrapper.get('[aria-current="page"][href="/panel/paquetes-vendidos"]').text()).toBe('Paquetes vendidos')
    expect(wrapper.get('.panel-tabs [aria-current="page"]').text()).toBe('Vencidos')
    expect(wrapper.get('tbody tr').findAll('td').map((cell) => plain(cell.text())).slice(0, 6))
      .toEqual(['Selección de verano', 'Ana Cliente', '2', '5', '5 ml', 'Vencido'])
    expect(wrapper.get('time').attributes('datetime')).toBe(purchased.vence_en)

    const next = wrapper.get('.panel-pages a')
    expect(next.attributes('href')).toBe('/panel/paquetes-vendidos?estado=vencido&pagina=2')
    await next.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ estado: 'vencido', pagina: '2' })
    expect(wrapper.get('.results-summary[role="status"]').text()).toContain('Página 2 de 2')
    expect(document.activeElement).toBe(wrapper.get('h1').element)

    await wrapper.get('.panel-tabs a[href$="estado=agotado"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ estado: 'agotado' })
    expect(wrapper.get('.empty-state').text()).toBe('No hay paquetes vendidos en este estado.')
    await wrapper.get('.panel-tabs a[href="/panel/paquetes-vendidos"]').trigger('click')
    await flushPromises()

    const calls = requests.map((request) => new URL(request.url))
      .filter((url) => url.pathname === '/api/v1/panel/paquetes-vendidos')
    expect(calls.map(({ searchParams: query }) => {
      return [query.get('estado'), query.get('pagina'), query.get('por_pagina')]
    })).toEqual([['vencido', '1', '20'], ['vencido', '2', '20'], ['agotado', '1', '20'], [null, '1', '20']])
  })

  it.each(['/panel/paquetes', '/panel/paquetes-vendidos'])('blocks a collaborator at %s', async (path) => {
    const { requests } = fakeApi({})
    const { wrapper } = await open(path, 'colaborador')

    expect(wrapper.get('h1').text()).toBe('Sin permiso')
    expect(wrapper.find('nav[aria-label="Secciones del panel"]').exists()).toBe(false)
    expect(requests.some((request) => new URL(request.url).pathname.startsWith('/api/v1/panel/'))).toBe(false)
  })

  it.each(['/panel/paquetes', '/panel/paquetes-vendidos'])('shows "Sin permiso" when the API denies %s', async (path) => {
    fakeApi({ [`GET ${path}`]: () => problem(403, 'sin-permiso', 'Acción no permitida.') })
    const { wrapper } = await open(path, 'dueno')

    expect(wrapper.findAll('h1').map((heading) => heading.text())).toEqual(['Sin permiso'])
    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.find('table').exists()).toBe(false)
  })
})

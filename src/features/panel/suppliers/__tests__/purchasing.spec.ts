import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { fakeApi, json, problem } from '@/api/__tests__/fakeApi'
import type { components } from '@/api/schema'
import { cleanUp, open, page, plain } from '@/features/storefront/__tests__/fixtures'
import { checkAddDrawer } from '../../__tests__/addDrawer'
import type { PurchaseOrder } from '../purchaseOrder'

const supplier: components['schemas']['SupplierResource'] = {
  id: '0193b0d4-0000-7000-8000-000000000041', nombre: 'Distribuidora Aroma', contacto: 'Ana Proveedora',
  activo: true, dias_de_entrega: 21, telefono: null, correo: null, notas: null, por_llegar: 1, pagado: 15000, por_pagar: 45000,
}
const customerLine = '0193b0d4-0000-7000-8000-000000000042'
const secondCustomerLine = '0193b0d4-0000-7000-8000-000000000043'
const purchase: PurchaseOrder = {
  id: '0193b0d4-0000-7000-8000-000000000044', estado: 'borrador',
  proveedor: { id: supplier.id, nombre: supplier.nombre }, costo_total: 45000, pagado: 0, referencia: null,
  notas: null, creada_en: '2026-12-01T16:00:00Z', enviada_en: null, esperada_en: null, recibida_en: null,
  lineas: [
    {
      id: '0193b0d4-0000-7000-8000-000000000045', presentacion_id: '0193b0d4-0000-7000-8000-000000000046',
      perfume: 'Noche de Cedro', ml: 100, cantidad: 2, costo_unitario: 15000, cantidad_recibida: 0,
      lineas_de_pedido: [customerLine],
    },
    {
      id: '0193b0d4-0000-7000-8000-000000000047', presentacion_id: '0193b0d4-0000-7000-8000-000000000048',
      perfume: 'Luz de Ámbar', ml: 50, cantidad: 1, costo_unitario: 15000, cantidad_recibida: 0,
      lineas_de_pedido: [secondCustomerLine],
    },
  ],
}
const confirmedOrder = {
  id: '0193b0d4-0000-7000-8000-000000000049', cliente: { nombre: 'Ana Cliente' },
  creado_en: '2026-11-30T16:00:00Z', estado: 'confirmado',
  lineas: purchase.lineas.map((line) => ({
    id: line.lineas_de_pedido[0], tipo: 'botella', estado: 'pendiente',
    perfume: line.perfume, presentacion_ml: line.ml, cantidad: line.cantidad,
  })),
}
const supplierPath = `/panel/proveedores/${supplier.id}`
const listPath = '/panel/ordenes-de-compra'
const detailPath = `${listPath}/${purchase.id}`

function button(wrapper: Awaited<ReturnType<typeof open>>['wrapper'], label: string) {
  const result = wrapper.findAll('button').find((item) => item.text() === label)
  if (!result) throw new Error(`Missing button: ${label}`)
  return result
}

async function openPurchase(state: PurchaseOrder['estado'], handlers: Parameters<typeof fakeApi>[0] = {}) {
  const { requests } = fakeApi({
    [`GET ${detailPath}`]: () => json(200, { data: { ...purchase, estado: state } }),
    'GET /panel/pedidos': () => json(200, page([confirmedOrder])),
    ...handlers,
  })
  const { wrapper } = await open(detailPath, 'dueno')
  await vi.waitFor(() => expect(wrapper.get('tbody').text()).toContain('Noche de Cedro'))
  return { wrapper, requests }
}

describe('Suppliers in the owner panel', () => {
  afterEach(cleanUp)

  it('lists the supplier with balances, creates another, then edits the original', async () => {
    let current = supplier
    let added = false
    const created = { ...supplier, id: 'new-supplier', nombre: 'Nuevo aroma' }
    const { requests } = fakeApi({
      'GET /panel/proveedores': () => json(200, page(added ? [current, created] : [current])),
      'POST /panel/proveedores': () => {
        added = true
        return json(201, { data: created })
      },
      [`PATCH ${supplierPath}`]: async (request) => {
        current = { ...current, ...await request.clone().json() }
        return json(200, { data: current })
      },
    })
    const { wrapper } = await open('/panel/proveedores', 'dueno')
    await vi.waitFor(() => expect(wrapper.get('tbody').text()).toContain(supplier.nombre))
    expect(plain(wrapper.get('tbody').text())).toContain('₡45 000')

    const trigger = await checkAddDrawer(wrapper, 'Agregar un proveedor', '#proveedor-nombre')
    await trigger.trigger('click')
    await wrapper.get('#proveedor-nombre').setValue(created.nombre)
    await wrapper.get('form.panel-box').trigger('submit')
    await vi.waitFor(() => expect(wrapper.get('.status-message[role="status"]').text()).toContain('Se agregó el proveedor.'))
    expect(wrapper.find('dialog[open]').exists()).toBe(false)
    expect(document.activeElement).toBe(trigger.element)
    expect(wrapper.get('tbody').text()).toContain(created.nombre)
    const post = requests.find((request) => request.method === 'POST')
    expect(await post?.json()).toMatchObject({ nombre: created.nombre, dias_de_entrega: 21 })

    await button(wrapper, 'Editar').trigger('click')
    expect(document.activeElement?.id).toBe('proveedor-nombre')
    expect(wrapper.get('dialog[open] h2').text()).toBe(`Editar a ${supplier.nombre}`)
    expect(wrapper.get<HTMLInputElement>('#proveedor-nombre').element.value).toBe(supplier.nombre)
    await wrapper.get('#proveedor-dias').setValue(30)
    await wrapper.get('form.panel-box').trigger('submit')
    await vi.waitFor(() => expect(wrapper.get('.results-summary').text()).toContain('Se guardó el proveedor.'))
    expect(await requests.find((request) => request.method === 'PATCH')?.json()).toMatchObject({
      nombre: supplier.nombre, dias_de_entrega: 30,
    })
  })

  it('marks and focuses a supplier field refused by the API', async () => {
    fakeApi({
      'GET /panel/proveedores': () => json(200, page([])),
      'POST /panel/proveedores': () => problem(422, 'datos-invalidos', 'Revisa los datos.', {
        errores: { correo: ['Escribe un correo válido.'] },
      }),
    })
    const { wrapper } = await open('/panel/proveedores', 'dueno')
    await wrapper.get('.empty-state button').trigger('click')
    await wrapper.get('#proveedor-correo').setValue('correo')
    await wrapper.get('form.panel-box').trigger('submit')
    await vi.waitFor(() => expect(wrapper.get('#error-correo').text()).toBe('Escribe un correo válido.'))
    expect(wrapper.get('#proveedor-correo').attributes('aria-invalid')).toBe('true')
    expect(document.activeElement?.id).toBe('proveedor-correo')
  })

  it.each([
    { active: true, label: 'Desactivar', confirm: 'Sí, desactivar', state: 'Inactivo' },
    { active: false, label: 'Activar', confirm: 'Sí, activar', state: 'Activo' },
  ])('confirms $label before changing activo', async ({ active, label, confirm, state }) => {
    let current = { ...supplier, activo: active }
    const { requests } = fakeApi({
      'GET /panel/proveedores': () => json(200, page([current])),
      [`PATCH ${supplierPath}`]: () => {
        current = { ...current, activo: !active }
        return json(200, { data: current })
      },
    })
    const { wrapper } = await open('/panel/proveedores', 'dueno')
    await vi.waitFor(() => expect(wrapper.find('tbody').exists()).toBe(true))
    await button(wrapper, label).trigger('click')
    expect(document.activeElement?.textContent?.trim()).toBe('No, volver')
    expect(requests.some((request) => request.method === 'PATCH')).toBe(false)
    await button(wrapper, confirm).trigger('click')
    await vi.waitFor(() => expect(wrapper.get('tbody .panel-state').text()).toBe(state))
    expect(await requests.find((request) => request.method === 'PATCH')?.json()).toEqual({ activo: !active })
  })
})

describe('Purchase orders in the owner panel', () => {
  afterEach(cleanUp)

  it('lists the requested page and state, and resets the page when filtering', async () => {
    const { requests } = fakeApi({
      [`GET ${listPath}`]: (request) => {
        const query = new URL(request.url).searchParams
        return json(200, page([{ ...purchase, estado: query.get('estado') }], Number(query.get('pagina')), 3))
      },
      'GET /panel/proveedores': () => json(200, page([supplier])),
      'GET /panel/pedidos': () => json(200, page([])),
    })
    const { wrapper, router } = await open(`${listPath}?estado=pagada&pagina=2`, 'dueno')
    await vi.waitFor(() => expect(wrapper.get('tbody').text()).toContain('Pagada'))
    expect(wrapper.get('tbody a').attributes('href')).toBe(detailPath)
    expect(wrapper.get('nav[aria-label="Páginas de órdenes de compra"]').text()).toContain('Página 2 de 3')
    await wrapper.get('a[href="/panel/ordenes-de-compra?estado=recibida"]').trigger('click')
    await vi.waitFor(() => expect(wrapper.get('tbody').text()).toContain('Recibida'))
    expect(router.currentRoute.value.query).toEqual({ estado: 'recibida' })
    expect(requests.filter((request) => new URL(request.url).pathname.endsWith(listPath)).map((request) => {
      const query = new URL(request.url).searchParams
      return [query.get('pagina'), query.get('estado')]
    })).toEqual([['2', 'pagada'], ['1', 'recibida']])
  })

  it('creates a draft from a supplier and selected customer lines and shows an indexed 422 next to its checkbox', async () => {
    let created = false
    let attempt = 0
    const { requests } = fakeApi({
      [`GET ${listPath}`]: () => json(200, page(created ? [purchase] : [])),
      'GET /panel/proveedores': () => json(200, page([supplier])),
      'GET /panel/pedidos': (request) => {
        const current = Number(new URL(request.url).searchParams.get('pagina'))
        return json(200, page([{ ...confirmedOrder, lineas: confirmedOrder.lineas.slice(current - 1, current) }], current, 2))
      },
      [`POST ${listPath}`]: () => {
        attempt += 1
        if (attempt === 1) {
          return problem(422, 'datos-invalidos', 'Revisa los datos.', {
            errores: { 'lineas_de_pedido.1': ['La línea no está disponible.'] },
          })
        }
        created = true
        return json(201, { data: purchase })
      },
    })
    const { wrapper } = await open(listPath, 'dueno')
    const trigger = await checkAddDrawer(wrapper, 'Crear una orden de compra', 'select[name="proveedor_id"]')
    expect(wrapper.get('.empty-state button').text()).toBe('Crear una orden de compra')
    await wrapper.get('.empty-state button').trigger('click')
    const first = `input[value="${customerLine}"]`
    const second = `input[value="${secondCustomerLine}"]`
    await vi.waitFor(() => expect(wrapper.find(first).exists()).toBe(true))
    const lines = wrapper.get('.purchase-lines')
    expect(lines.findAll('thead th').map((cell) => cell.text())).toEqual(['Perfume', 'Presentación', 'Cantidad', 'Cliente', 'Pedido'])
    expect(lines.findAll('tbody td').slice(1, 4).map((cell) => cell.text())).toEqual(['100 ml', '2', 'Ana Cliente'])
    await wrapper.get('select[name="proveedor_id"]').setValue(supplier.id)
    await wrapper.get(first).setValue(true)
    expect(lines.get('.purchase-lines__count[role="status"]').text()).toBe('1 línea seleccionada')
    await button(wrapper, 'Pedidos siguientes').trigger('click')
    await vi.waitFor(() => expect(wrapper.find(second).exists()).toBe(true))
    expect((wrapper.get(first).element as HTMLInputElement).checked).toBe(true)
    await wrapper.get(second).setValue(true)
    await wrapper.get('textarea[name="notas"]').setValue('Entregar en tienda')
    await wrapper.get('form.panel-box').trigger('submit')
    await vi.waitFor(() => expect(wrapper.get('#error-lineas_de_pedido-1').text()).toBe('La línea no está disponible.'))
    expect(wrapper.get(second).attributes('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(wrapper.get(second).element)
    await wrapper.get(second).setValue(false)
    await wrapper.get('form.panel-box').trigger('submit')
    await vi.waitFor(() => expect(wrapper.get('tbody').text()).toContain('Borrador'))

    const posts = requests.filter((request) => request.method === 'POST')
    expect(await posts[0]?.json()).toEqual({
      proveedor_id: supplier.id, lineas_de_pedido: [customerLine, secondCustomerLine], notas: 'Entregar en tienda',
    })
    expect(await posts[1]?.json()).toMatchObject({ lineas_de_pedido: [customerLine] })
    expect(wrapper.get('.status-message[role="status"]').text()).toContain('Se creó la orden de compra')
    expect(wrapper.find('dialog[open]').exists()).toBe(false)
    expect(document.activeElement).toBe(trigger.element)
  })

  it('saves draft notes without replacing the existing lines', async () => {
    const { wrapper, requests } = await openPurchase('borrador', {
      [`PATCH ${detailPath}`]: () => json(200, { data: { ...purchase, notas: 'Entregar en tienda' } }),
    })
    await button(wrapper, 'Editar el borrador').trigger('click')
    await wrapper.get('textarea[name="notas"]').setValue('Entregar en tienda')
    await wrapper.get('form.panel-box').trigger('submit')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Se guardó el borrador.'))
    expect(await requests.find((request) => request.method === 'PATCH')?.json()).toEqual({ notas: 'Entregar en tienda' })
  })

  it('confirms the shipment, payment and receipt with the quantities of every line', async () => {
    const sent = { ...purchase, estado: 'enviada' }
    const paid = { ...sent, estado: 'pagada', pagado: 45000, referencia: 'Factura 810' }
    const received = {
      ...paid, estado: 'recibida',
      lineas: purchase.lineas.map((line, index) => ({ ...line, cantidad_recibida: index === 0 ? 1 : 0 })),
    }
    const { wrapper, requests } = await openPurchase('borrador', {
      [`POST ${detailPath}/envio`]: () => json(200, { data: sent }),
      [`POST ${detailPath}/pago`]: () => json(200, { data: paid }),
      [`POST ${detailPath}/recepcion`]: () => json(200, { data: received }),
    })
    await button(wrapper, 'Registrar el envío').trigger('click')
    expect(requests.some((request) => request.method === 'POST')).toBe(false)
    await button(wrapper, 'Sí, registrar el envío').trigger('click')
    await vi.waitFor(() => expect(wrapper.find('#compra-monto').exists()).toBe(true))
    expect(document.activeElement?.textContent).toBe('Orden de compra')
    await wrapper.get('#compra-monto').setValue(45000)
    await wrapper.get('#compra-referencia').setValue('Factura 810')
    await button(wrapper, 'Registrar el pago').trigger('click')
    await button(wrapper, 'Sí, registrar el pago').trigger('click')
    await vi.waitFor(() => expect(wrapper.findAll('input[name^="lineas."]')).toHaveLength(2))
    await wrapper.get('input[name="lineas.0.cantidad"]').setValue(1)
    await wrapper.get('input[name="lineas.1.cantidad"]').setValue(0)
    await button(wrapper, 'Registrar la recepción').trigger('click')
    await button(wrapper, 'Sí, registrar la recepción').trigger('click')
    await vi.waitFor(() => expect(wrapper.get('.results-summary').text()).toBe('Se registró la recepción de la orden.'))
    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.get('.panel-state').text()).toBe('Recibida')
    const posts = requests.filter((request) => request.method === 'POST')
    expect(posts.map((request) => new URL(request.url).pathname.split('/').pop())).toEqual(['envio', 'pago', 'recepcion'])
    expect(posts[0]?.body).toBeNull()
    expect(await posts[1]?.json()).toEqual({ monto: 45000, referencia: 'Factura 810' })
    expect(await posts[2]?.json()).toEqual({
      lineas: purchase.lineas.map((line, index) => ({ id: line.id, cantidad: index === 0 ? 1 : 0 })),
    })
  })

  it('keeps the receipt quantities and focuses the field the API rejects', async () => {
    const { wrapper } = await openPurchase('pagada', {
      [`POST ${detailPath}/recepcion`]: () => problem(422, 'datos-invalidos', 'Revisa los datos.', {
        errores: { 'lineas.1.cantidad': ['Revisa la cantidad de esta presentación.'] },
      }),
    })
    await wrapper.get('input[name="lineas.0.cantidad"]').setValue(1)
    const quantity = wrapper.get<HTMLInputElement>('input[name="lineas.1.cantidad"]')
    await quantity.setValue(0)
    await button(wrapper, 'Registrar la recepción').trigger('click')
    await button(wrapper, 'Sí, registrar la recepción').trigger('click')
    await vi.waitFor(() => expect(wrapper.get('#error-lineas-1-cantidad').text()).toContain('Revisa la cantidad'))
    expect(quantity.element.value).toBe('0')
    expect(quantity.attributes('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(quantity.element)
  })

  it.each(['borrador', 'enviada'] as const)('confirms cancellation in state %s', async (state) => {
    const { wrapper, requests } = await openPurchase(state, {
      [`POST ${detailPath}/cancelacion`]: () => json(200, { data: { ...purchase, estado: 'cancelada' } }),
    })
    await button(wrapper, 'Cancelar la orden').trigger('click')
    await button(wrapper, 'Sí, cancelar la orden').trigger('click')
    await vi.waitFor(() => expect(wrapper.get('.panel-state').text()).toBe('Cancelada'))
    expect(wrapper.find('.panel-head__actions button').exists()).toBe(false)
    expect(requests.find((request) => request.method === 'POST')?.body).toBeNull()
  })

  it('shows the API conflict message and keeps the displayed order state', async () => {
    const { wrapper } = await openPurchase('borrador', {
      [`POST ${detailPath}/envio`]: () => problem(409, 'conflicto', 'Otra persona ya registró el envío de esta orden.'),
    })
    await button(wrapper, 'Registrar el envío').trigger('click')
    await button(wrapper, 'Sí, registrar el envío').trigger('click')
    await flushPromises()
    expect(wrapper.get('.panel-action [role="alert"]').text()).toBe('Otra persona ya registró el envío de esta orden.')
    expect(wrapper.get('.panel-state').text()).toBe('Borrador')
    expect(document.activeElement?.textContent?.trim()).toBe('Registrar el envío')
  })
})

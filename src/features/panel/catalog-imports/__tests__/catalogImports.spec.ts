import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { fakeApi, json, problem } from '@/api/__tests__/fakeApi'
import { cleanUp, open, page } from '@/features/storefront/__tests__/fixtures'
import { csvHeaders, sheetError } from '../sheet'

const IMPORT = '0193b0d4-0000-7000-8000-000000000040'
const SUPPLIER = { id: '0193b0d4-0000-7000-8000-000000000041', nombre: 'Distribuidora Aroma' }
const SUMMARY = { id: IMPORT, proveedor: SUPPLIER, estado: 'previewed', creada_en: '2026-12-01T16:00:00Z' }
const ROW = { fila: 2, marca: 'Maison Archivum', nombre: 'Noche', ml: 100, costo: 45000, perfume: 'crear', presentacion: 'crear', costo_proveedor: 'crear', errores: {} }
const WRONG = { fila: 3, marca: 'Maison Archivum', nombre: null, ml: null, costo: 30000, perfume: null, presentacion: null, costo_proveedor: null, errores: { nombre: 'Falta el nombre.', ml: 'Los ml no son válidos.' } }
const PREVIEW = { ...SUMMARY, columnas: { marca: 'Marca', nombre: 'Nombre', ml: 'ML', costo: 'Costo' }, filas: [ROW, WRONG], estadisticas: null }
const COUNT = { creados: 1, actualizados: 0 }
const STATS = { perfumes: COUNT, presentaciones: COUNT, costos: COUNT }

async function openImports(handlers: Parameters<typeof fakeApi>[0] = {}) {
  const { requests } = fakeApi({
    'GET /panel/proveedores': () => json(200, page([SUPPLIER])),
    'GET /panel/importaciones': () => json(200, page([SUMMARY])),
    ...handlers,
  })
  const { wrapper, router } = await open('/panel/importaciones', 'dueno')
  await vi.waitFor(() => expect(wrapper.find('#importar-archivo').exists()).toBe(true))

  return { wrapper, router, requests }
}

async function choose(wrapper: Awaited<ReturnType<typeof openImports>>['wrapper'], file: File) {
  const input = wrapper.get('#importar-archivo')
  Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
  await input.trigger('change')
  await flushPromises()
}

const sheet = () => new File(['Casa;Nombre;ML;Costo\nMaison;Noche;100;45000'], 'lista.csv', { type: 'text/csv' })

describe('the sheet of a supplier', () => {
  it('takes a CSV or an XLSX of up to 5 MB', () => {
    expect(sheetError(sheet())).toBeNull()
    expect(sheetError(new File(['x'], 'lista.xlsx'))).toBeNull()
    expect(sheetError(new File(['x'], 'lista.pdf', { type: 'application/pdf' }))).toBe('El archivo debe ser una hoja CSV o XLSX.')
    expect(sheetError(new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'lista.csv'))).toBe('El archivo pesa más de 5 MB. Elige uno más liviano.')
  })

  it('reads the headers of a CSV and none of an Excel sheet', async () => {
    expect(await csvHeaders(sheet())).toEqual(['Casa', 'Nombre', 'ML', 'Costo'])
    expect(await csvHeaders(new File(['﻿"Marca",Nombre\r\n'], 'lista.csv'))).toEqual(['Marca', 'Nombre'])
    expect(await csvHeaders(new File(['x'], 'lista.xlsx'))).toEqual([])
  })
})

describe('"Importar catálogo" in the panel', () => {
  afterEach(cleanUp)

  it('lists the imports and stops a file that is not a sheet before sending it', async () => {
    const { wrapper, requests } = await openImports()

    expect(wrapper.get('tbody').text()).toContain('Distribuidora Aroma')
    expect(wrapper.get('tbody').text()).toContain('Vista previa')

    await wrapper.get('#importar-proveedor').setValue(SUPPLIER.id)
    await choose(wrapper, new File(['x'], 'foto.png', { type: 'image/png' }))
    expect(wrapper.get('#importar-archivo').attributes('aria-invalid')).toBe('true')

    await wrapper.get('form.panel-box').trigger('submit')
    await flushPromises()
    expect(wrapper.text()).toContain('El archivo debe ser una hoja CSV o XLSX.')
    expect(requests.some((request) => request.method === 'POST')).toBe(false)
  })

  it('marks the file that the API refuses and the column it did not find', async () => {
    const { wrapper } = await openImports({
      'POST /panel/importaciones': () => problem(422, 'datos-invalidos', 'Revisa los datos.', {
        errores: { archivo: ['El archivo no es una hoja CSV o XLSX.'], 'columnas.marca': ['La hoja no tiene esa columna.'] },
      }),
    })

    await wrapper.get('#importar-proveedor').setValue(SUPPLIER.id)
    await choose(wrapper, sheet())
    await wrapper.get('form.panel-box').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('El archivo no es una hoja CSV o XLSX.')
    expect(wrapper.get('#importar-marca').attributes('aria-invalid')).toBe('true')
    expect(document.activeElement?.id).toBe('importar-archivo')
  })

  it('sends the sheet with its columns and opens the preview', async () => {
    const { wrapper, router, requests } = await openImports({
      'POST /panel/importaciones': () => json(201, { data: PREVIEW }),
      [`GET /panel/importaciones/${IMPORT}`]: () => json(200, { data: PREVIEW }),
    })

    await wrapper.get('#importar-proveedor').setValue(SUPPLIER.id)
    await choose(wrapper, sheet())
    expect(wrapper.findAll('#importar-encabezados option').map((option) => option.attributes('value'))).toEqual(['Casa', 'Nombre', 'ML', 'Costo'])
    await wrapper.get('#importar-marca').setValue('Casa')
    await wrapper.get('form.panel-box').trigger('submit')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('panel-catalog-import'))

    const sent = (await requests.find((request) => request.method === 'POST')?.text()) ?? ''
    const body = sent.replace(/\s+/g, ' ')
    expect(body).toContain('name="proveedor_id" ' + SUPPLIER.id)
    expect(body).toContain('name="columnas[marca]" Casa')
  })

  it('shows the errors of each row and applies the rest when the owner confirms', async () => {
    let done = false
    const { requests } = fakeApi({
      [`GET /panel/importaciones/${IMPORT}`]: () => json(200, { data: done ? { ...PREVIEW, estado: 'confirmed', estadisticas: STATS } : PREVIEW }),
      [`POST /panel/importaciones/${IMPORT}/confirmacion`]: () => {
        done = true

        return json(200, { data: STATS })
      },
    })
    const { wrapper } = await open(`/panel/importaciones/${IMPORT}`, 'dueno')
    await vi.waitFor(() => expect(wrapper.findAll('tbody tr')).toHaveLength(2))

    expect(wrapper.text()).toContain('1 fila sin errores y 1 fila con errores.')
    await wrapper.get('#solo-errores').setValue(true)
    expect(wrapper.findAll('tbody tr')).toHaveLength(1)
    expect(wrapper.get('tbody').text()).toContain('Falta el nombre. Los ml no son válidos.')

    await wrapper.findAll('button').find((button) => button.text() === 'Confirmar la importación')?.trigger('click')
    expect(wrapper.text()).toContain('¿Aplicar al catálogo 1 fila? 1 fila con errores no se aplicará.')
    await wrapper.findAll('button').find((button) => button.text() === 'Sí, aplicar al catálogo')?.trigger('click')
    await flushPromises()

    expect(requests.some((request) => request.method === 'POST')).toBe(true)
    expect(wrapper.text()).toContain('Lo que cambió')
    expect(wrapper.findAll('button').some((button) => button.text() === 'Confirmar la importación')).toBe(false)
  })

  it('says why the API did not confirm it again', async () => {
    fakeApi({
      [`GET /panel/importaciones/${IMPORT}`]: () => json(200, { data: PREVIEW }),
      [`POST /panel/importaciones/${IMPORT}/confirmacion`]: () => problem(409, 'conflicto', 'Esta importación ya se confirmó.'),
    })
    const { wrapper } = await open(`/panel/importaciones/${IMPORT}`, 'dueno')
    await vi.waitFor(() => expect(wrapper.findAll('tbody tr')).toHaveLength(2))

    await wrapper.findAll('button').find((button) => button.text() === 'Confirmar la importación')?.trigger('click')
    await wrapper.findAll('button').find((button) => button.text() === 'Sí, aplicar al catálogo')?.trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('Esta importación ya se confirmó.')
  })

  it('offers no confirmation when every row has errors', async () => {
    fakeApi({ [`GET /panel/importaciones/${IMPORT}`]: () => json(200, { data: { ...PREVIEW, filas: [WRONG] } }) })
    const { wrapper } = await open(`/panel/importaciones/${IMPORT}`, 'dueno')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Ninguna fila se puede aplicar.'))

    expect(wrapper.findAll('button').some((button) => button.text() === 'Confirmar la importación')).toBe(false)
  })

  it('is not for a collaborator', async () => {
    const { requests } = fakeApi({})
    const { wrapper } = await open('/panel/importaciones', 'colaborador')

    expect(wrapper.findAll('h1').map((title) => title.text())).toContain('Sin permiso')
    expect(requests.some((request) => request.url.includes('/panel/importaciones'))).toBe(false)
  })
})

import { describe, expect, it } from 'vitest'

import type { ApiProblem } from '@/api/problem'
import { orderOf } from '@/features/orders/__tests__/fixtures'
import { foldListErrors, listToText, textToList } from '../fieldLists'
import { canDeliver, canMarkReady, canMarkUnavailable, canPrepare, canRecordPayment, productsSummary } from '../orders/panelOrder'

describe('the actions of an order in the panel', () => {
  const [bottle, decant] = orderOf().lineas

  it('prepares the reserved decants of a confirmed or ordered order only', () => {
    expect(canPrepare(orderOf({ estado: 'confirmado' }))).toBe(true)
    expect(canPrepare(orderOf({ estado: 'encargado' }))).toBe(true)
    expect(canPrepare(orderOf({ estado: 'pendiente_de_pago' }))).toBe(false)
    expect(canPrepare(orderOf({ estado: 'confirmado', lineas: [bottle!] }))).toBe(false)
  })

  it('marks as ready by hand only an ordered order whose lines all arrived', () => {
    const arrived = [{ ...bottle!, estado: 'recibida' as const }, { ...decant!, estado: 'preparada' as const }]
    expect(canMarkReady(orderOf({ estado: 'encargado', lineas: arrived }))).toBe(true)
    expect(canMarkReady(orderOf({ estado: 'encargado' }))).toBe(false)
    expect(canMarkReady(orderOf({ estado: 'confirmado', lineas: arrived }))).toBe(false)
  })

  it('delivers a ready order only when fully paid, and records a payment while it owes', () => {
    expect(canDeliver(orderOf({ estado: 'listo', pagado: 134500, saldo: 0 }))).toBe(true)
    expect(canDeliver(orderOf({ estado: 'listo', pagado: 72000, saldo: 62500 }))).toBe(false)
    expect(canRecordPayment(orderOf({ estado: 'listo', saldo: 62500 }))).toBe(true)
    expect(canRecordPayment(orderOf({ estado: 'listo', saldo: 0 }))).toBe(false)
    expect(canRecordPayment(orderOf({ estado: 'confirmado', saldo: 62500 }))).toBe(false)
  })

  it('marks unavailable only a bottle ordered from the supplier', () => {
    const ordered = orderOf({ estado: 'encargado' })
    expect(canMarkUnavailable(ordered, { ...bottle!, estado: 'encargada' })).toBe(true)
    expect(canMarkUnavailable(ordered, { ...bottle!, estado: 'recibida' })).toBe(false)
    expect(canMarkUnavailable(ordered, { ...decant!, estado: 'encargada' })).toBe(false)
  })

  it('names what an order holds in a few words', () => {
    expect(productsSummary(orderOf())).toBe('Oud Nocturno y 1 decant')
  })
})

describe('the lists of a perfume edited as text', () => {
  it('splits and joins the items by commas, without blanks', () => {
    expect(textToList(' Bergamota, , Pimienta rosa ')).toEqual(['Bergamota', 'Pimienta rosa'])
    expect(listToText(['Bergamota', 'Pimienta rosa'])).toBe('Bergamota, Pimienta rosa')
  })

  it('gives the messages of each item to the field of its list', () => {
    const problem = {
      kind: 'validation', status: 422, type: 'datos-invalidos', message: 'Revisa los datos.', requestId: null, retryAfterSeconds: null,
      fieldErrors: { 'notas.salida.0': ['Repetida.'], 'notas.salida.2': ['Repetida.'], marca: ['Falta.'] },
    } satisfies ApiProblem

    expect(foldListErrors(problem, ['notas.salida'])?.fieldErrors).toEqual({ 'notas.salida': ['Repetida.'], marca: ['Falta.'] })
  })
})

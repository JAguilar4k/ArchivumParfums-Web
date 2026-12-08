import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { fakeApi, json, problem } from '@/api/__tests__/fakeApi'
import type { components } from '@/api/schema'
import { cleanUp, open, plain } from '@/features/storefront/__tests__/fixtures'

const REVENUE = '/panel/reportes/ingresos'
const BEST_SELLERS = '/panel/reportes/mas-vendidos'
const PERIOD = { desde: '2026-11-01', hasta: '2026-11-30' }
const REPORTS = `/panel/reportes?${new URLSearchParams(PERIOD)}`
const TOTALS: components['schemas']['RevenueResource'] = {
  ...PERIOD,
  cobrado: 28500,
  reembolsado: 1700,
  neto: 26800,
  pasarelas: [
    { pasarela: 'onvo', cobrado: 15500, reembolsado: 1200, neto: 14300 },
    { pasarela: 'paypal', cobrado: 13000, reembolsado: 500, neto: 12500 },
  ],
}
const SALES: components['schemas']['PerfumeSalesResource'][] = [
  { perfume: { id: '1', marca: 'Maison Archivum', nombre: 'Bruma' }, botellas: 1, decants: 9, ml_decants: 45 },
  { perfume: { id: '2', marca: 'Maison Archivum', nombre: 'Sol' }, botellas: 6, decants: 2, ml_decants: 10 },
]

function reportsApi(handlers: Parameters<typeof fakeApi>[0] = {}) {
  return fakeApi({
    'GET /panel/tienda': () => json(200, { data: { zona_horaria: 'Asia/Tokyo' } }),
    [`GET ${REVENUE}`]: () => json(200, { data: TOTALS }),
    [`GET ${BEST_SELLERS}`]: () => json(200, { data: SALES }),
    ...handlers,
  })
}

function reportQueries(requests: Request[], path: string) {
  return requests.map((request) => new URL(request.url))
    .filter((url) => url.pathname === `/api/v1${path}`)
    .map((url) => Object.fromEntries(url.searchParams))
}

describe('the reports of the owner', () => {
  afterEach(() => {
    cleanUp()
    vi.useRealTimers()
  })

  it('asks for 30 inclusive calendar days in the time zone of the store', async () => {
    vi.setSystemTime(new Date('2026-12-06T16:30:00Z'))
    const { requests } = reportsApi()
    const { wrapper } = await open('/panel/reportes', 'dueno')
    await vi.waitFor(() => expect(wrapper.findAll('.panel-table')).toHaveLength(2))

    const period = { desde: '2026-11-08', hasta: '2026-12-07' }
    expect(reportQueries(requests, REVENUE)).toEqual([period])
    expect(reportQueries(requests, BEST_SELLERS)).toEqual([{ ...period, orden: 'botellas', limite: '10' }])
    expect(wrapper.get<HTMLInputElement>('#reportes-desde').element.value).toBe(period.desde)
    expect(wrapper.get<HTMLInputElement>('#reportes-hasta').element.value).toBe(period.hasta)
    expect(wrapper.get('ul[aria-labelledby="panel-grupo-ventas"] [aria-current="page"]').text()).toBe('Reportes')
  })

  it('shows the amounts from the API and keeps its sales order', async () => {
    reportsApi()
    const { wrapper } = await open(`${REPORTS}&orden=decants&limite=2`, 'dueno')
    await vi.waitFor(() => expect(wrapper.findAll('.panel-table')).toHaveLength(2))

    const income = wrapper.get('[aria-label="Totales y desglose de cobros"][role="region"][tabindex="0"]')
    expect(income.findAll('tbody th').map((cell) => cell.text())).toEqual(['Total', 'ONVO', 'PayPal'])
    expect(income.findAll('tbody td').map((cell) => plain(cell.text()))).toEqual([
      '₡28 500', '₡1 700', '₡26 800', '₡15 500', '₡1 200', '₡14 300', '₡13 000', '₡500', '₡12 500',
    ])
    const sales = wrapper.get('[aria-label="Cantidades vendidas por perfume"][role="region"][tabindex="0"]')
    expect(sales.findAll('tbody th').map((cell) => cell.text())).toEqual(['Maison Archivum Bruma', 'Maison Archivum Sol'])
    expect(sales.findAll('tbody td').map((cell) => plain(cell.text()))).toEqual(['1', '9', '45 ml', '6', '2', '10 ml'])
  })

  it('keeps the filters in the address and restores them on back navigation', async () => {
    const { requests } = reportsApi()
    const { wrapper, router } = await open(REPORTS, 'dueno')
    await vi.waitFor(() => expect(wrapper.findAll('.panel-table')).toHaveLength(2))

    await wrapper.get('#reportes-desde').setValue('2026-11-02')
    await wrapper.get('#reportes-hasta').setValue('2026-11-24')
    await wrapper.get('#reportes-orden').setValue('decants')
    await wrapper.get('#reportes-limite').setValue('7')
    await wrapper.get('form[aria-label="Filtrar los reportes"]').trigger('submit')
    await flushPromises()

    const period = { desde: '2026-11-02', hasta: '2026-11-24' }
    const filters = { ...period, orden: 'decants', limite: '7' }
    expect(router.currentRoute.value.query).toEqual(filters)
    expect(reportQueries(requests, REVENUE)).toEqual([PERIOD, period])
    expect(reportQueries(requests, BEST_SELLERS)).toEqual([{ ...PERIOD, orden: 'botellas', limite: '10' }, filters])

    router.back()
    await vi.waitFor(() => expect(wrapper.get<HTMLInputElement>('#reportes-desde').element.value).toBe(PERIOD.desde))
    expect(wrapper.get<HTMLSelectElement>('#reportes-orden').element.value).toBe('botellas')
    expect(wrapper.get<HTMLInputElement>('#reportes-limite').element.value).toBe('10')
  })

  it('puts 422 errors from both reports next to their fields and focuses the first', async () => {
    reportsApi({
      [`GET ${REVENUE}`]: (request) => new URL(request.url).searchParams.get('hasta') === PERIOD.hasta
        ? json(200, { data: TOTALS })
        : problem(422, 'datos-invalidos', 'Revisa el período.', { errores: { hasta: ['El último día debe ser posterior al primero.'] } }),
      [`GET ${BEST_SELLERS}`]: (request) => new URL(request.url).searchParams.get('hasta') === PERIOD.hasta
        ? json(200, { data: SALES })
        : problem(422, 'datos-invalidos', 'Revisa los filtros.', {
          errores: { hasta: ['El último día debe ser posterior al primero.'], limite: ['La cantidad no puede superar 50.'] },
        }),
    })
    const { wrapper } = await open(REPORTS, 'dueno')
    await vi.waitFor(() => expect(wrapper.findAll('.panel-table')).toHaveLength(2))
    await wrapper.get('#reportes-hasta').setValue('2026-10-01')
    const submit = wrapper.get<HTMLButtonElement>('form[aria-label="Filtrar los reportes"] button')
    submit.element.focus()
    await submit.trigger('click')
    await flushPromises()

    expect(wrapper.get('#reportes-hasta').attributes('aria-describedby')).toBe('error-hasta')
    expect(wrapper.get('#reportes-limite').attributes('aria-invalid')).toBe('true')
    expect(wrapper.get('#error-hasta').text()).toBe('El último día debe ser posterior al primero.')
    expect(wrapper.get('#error-limite').text()).toBe('La cantidad no puede superar 50.')
    expect(document.activeElement?.id).toBe('reportes-hasta')
  })

  it('shows loading, retries a failed report and announces empty results', async () => {
    let finishRevenue!: (response: Response) => void
    const firstRevenue = new Promise<Response>((resolve) => { finishRevenue = resolve })
    const { requests } = reportsApi({
      [`GET ${REVENUE}`]: () => reportQueries(requests, REVENUE).length === 1
        ? firstRevenue
        : json(200, { data: { ...PERIOD, cobrado: 0, reembolsado: 0, neto: 0, pasarelas: [] } }),
      [`GET ${BEST_SELLERS}`]: () => json(200, { data: [] }),
    })
    const { wrapper } = await open(REPORTS, 'dueno')
    await vi.waitFor(() => expect(wrapper.get('.loading-state[role="status"]').text()).toBe('Cargando los ingresos…'))
    expect(wrapper.get('.empty-state[role="status"]').text()).toBe('No hay perfumes vendidos en este período.')

    finishRevenue(problem(500, 'error-interno', 'Ocurrió un error.'))
    await flushPromises()
    await wrapper.get('.error-state button').trigger('click')
    await flushPromises()

    expect(wrapper.findAll('.empty-state[role="status"]').map((state) => state.text())).toEqual([
      'No hay cobros ni reembolsos por pasarela en este período.', 'No hay perfumes vendidos en este período.',
    ])
    expect(wrapper.findAll('tbody td').map((cell) => cell.text())).toEqual(['₡0', '₡0', '₡0'])
    expect(reportQueries(requests, REVENUE)).toHaveLength(2)
    expect(reportQueries(requests, BEST_SELLERS)).toHaveLength(1)
  })

  it('keeps the reports out of the collaborator panel', async () => {
    const { requests } = reportsApi()
    const { wrapper } = await open(REPORTS, 'colaborador')
    await vi.waitFor(() => expect(wrapper.get('h1').text()).toBe('Sin permiso'))
    expect(reportQueries(requests, REVENUE)).toHaveLength(0)
    expect(reportQueries(requests, BEST_SELLERS)).toHaveLength(0)
  })
})

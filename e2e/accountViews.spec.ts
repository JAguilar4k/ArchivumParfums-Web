import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { owner } from './demo'
import { mockApi } from './mockApi'
import { signIn } from './signIn'

const tags = ['wcag2a', 'wcag2aa', 'wcag2aaa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']

const store = { id: '0192f0c4-0000-7000-8000-000000000001', nombre: 'ArchivumParfums', slug: 'archivumparfums' }
const notice = {
  id: '0193b0d4-0000-7000-8000-000000000051', tipo: 'order_ready', titulo: 'Tu pedido está listo',
  mensaje: 'Puedes pasar por tu pedido.', tienda: store, creado_en: '2026-12-06T15:00:00+00:00', leido_en: null,
}
const waiting = {
  id: '0193b0d4-0000-7000-8000-000000000401', tienda: store, servicio: { id: '0193b0d4-0000-7000-8000-000000000402', nombre: 'Prueba de olores' },
  fecha: '2035-12-12', franja: 'tarde', persona: null, estado: 'en_espera', oferta_vence_en: null, cita: null,
}
const history = { citas: [], lista_de_espera: [], pedidos: [], pagos: [], paquetes_comprados: [], avisos: [] }
const exported = {
  cuenta: { id: '0193b0d4-0000-7000-8000-000000000020', nombre: 'Ana Cliente', correo: 'ana@example.test', privacidad_aceptada_en: null, version_aviso_privacidad: null },
  tiendas: [{ id: store.id, nombre: store.nombre, telefono: '8888-0001', whatsapp_aceptado_en: null, ...history }],
}
const supplier = {
  id: '0193b0d4-0000-7000-8000-000000000041', nombre: 'Distribuidora Aroma', contacto: 'Ana Proveedora',
  telefono: null, correo: null, notas: null, activo: true, dias_de_entrega: 21, por_llegar: 2, pagado: 45000, por_pagar: 45000,
}
const purchase = {
  id: '0193b0d4-0000-7000-8000-000000000042', estado: 'pagada',
  proveedor: { id: supplier.id, nombre: supplier.nombre }, costo_total: 45000, pagado: 45000, referencia: 'Factura 810',
  notas: null, creada_en: '2026-12-01T16:00:00Z', enviada_en: '2026-12-02T16:00:00Z',
  esperada_en: '2026-12-23T16:00:00Z', recibida_en: null,
  lineas: [{
    id: '0193b0d4-0000-7000-8000-000000000043', presentacion_id: '0193b0d4-0000-7000-8000-000000000044',
    perfume: 'Noche de Cedro', ml: 100, cantidad: 1, costo_unitario: 45000, cantidad_recibida: 0, lineas_de_pedido: [],
  }],
}
const sentPurchase = {
  ...purchase, id: '0193b0d4-0000-7000-8000-000000000045', estado: 'enviada', pagado: 0, referencia: null,
}
const confirmedOrder = {
  id: '0193b0d4-0000-7000-8000-000000000046', cliente: { nombre: 'Ana Cliente' },
  creado_en: '2026-11-30T16:00:00Z', estado: 'confirmado',
  lineas: [{
    id: '0193b0d4-0000-7000-8000-000000000047', tipo: 'botella', estado: 'pendiente',
    perfume: 'Bosque de ámbar', presentacion_ml: 100, cantidad: 1,
  }],
}
const catalogImport = { id: '0193b0d4-0000-7000-8000-000000000040', proveedor: { id: supplier.id, nombre: supplier.nombre }, estado: 'previewed', creada_en: '2026-12-01T16:00:00Z' }
const preview = {
  ...catalogImport,
  columnas: { marca: 'Marca', nombre: 'Nombre', ml: 'ML', costo: 'Costo' },
  filas: [
    { fila: 2, marca: 'Maison Archivum', nombre: 'Noche', ml: 100, costo: 45000, perfume: 'crear', presentacion: 'crear', costo_proveedor: 'crear', errores: {} },
    { fila: 3, marca: 'Maison Archivum', nombre: null, ml: null, costo: 30000, perfume: null, presentacion: null, costo_proveedor: null, errores: { nombre: 'Falta el nombre.' } },
  ],
  estadisticas: null,
}
const plan = { id: '0193b0d4-0000-7000-8000-0000000000e1', nombre: 'Selección de verano', cantidad_decants: 5, ml_por_decant: 5, precio: 18000, vigencia_dias: 180, precio_maximo_por_ml: 500, activo: true }
const soldPack = {
  id: '0193b0d4-0000-7000-8000-0000000000e2', cliente: { nombre: 'Ana Cliente' }, oferta: { id: plan.id, nombre: plan.nombre },
  decants_totales: 5, decants_restantes: 2, ml_por_decant: 5, estado: 'vencido', vence_en: '2026-11-30T21:00:00Z',
}
const bestSeller = {
  perfume: { id: '0193b0d4-0000-7000-8000-0000000000e3', marca: 'Maison Archivum', nombre: 'Bruma' },
  botellas: 4, decants: 9, ml_decants: 45,
}

const agendaDay = '2035-12-12'
const appointment = {
  id: '0193b0d4-0000-7000-8000-0000000000f1', estado: 'confirmada', cliente: { id: '0193b0d4-0000-7000-8000-0000000000f2', nombre: 'Ana Cliente' },
  servicio: waiting.servicio, persona: { id: '0193b0d4-0000-7000-8000-0000000000f3', nombre: 'Leo Colaborador' },
  inicia_en: `${agendaDay}T09:00:00-06:00`, termina_en: `${agendaDay}T09:45:00-06:00`,
  perfumes: [{ id: '0193b0d4-0000-7000-8000-0000000000f4', marca: 'Maison Noctis', nombre: 'Oud Nocturno' }],
}

function paginated(data: unknown[]) {
  return {
    data,
    links: { first: null, last: null, prev: null, next: null },
    meta: { current_page: 1, from: 1, last_page: 1, links: [], path: null, per_page: 20, to: data.length, total: data.length },
  }
}

/** The simulated API and, over it, what these views read. */
async function mockViews(page: Page) {
  await mockApi(page)

  for (const [path, body] of [
    ['/cuenta/avisos', paginated([notice])],
    ['/cuenta/lista-de-espera', paginated([waiting])],
    ['/cuenta/datos', exported],
    ['/panel/proveedores', paginated([supplier])],
    ['/panel/ordenes-de-compra', paginated([purchase, sentPurchase])],
    [`/panel/ordenes-de-compra/${purchase.id}`, { data: purchase }],
    [`/panel/ordenes-de-compra/${sentPurchase.id}`, { data: sentPurchase }],
    ['/panel/importaciones', paginated([catalogImport])],
    [`/panel/importaciones/${catalogImport.id}`, { data: preview }],
    ['/panel/paquetes', { data: [plan] }],
    ['/panel/personal', { data: [{ ...appointment.persona, correo: 'leo@example.test', rol: 'colaborador', activo: true, atiende_citas: true }] }],
    ['/panel/paquetes-vendidos', paginated([soldPack])],
    ['/panel/reportes/ingresos', {
      data: {
        desde: '2026-12-01', hasta: '2026-12-07', cobrado: 20000, reembolsado: 2000, neto: 18000,
        pasarelas: [{ pasarela: 'onvo', cobrado: 20000, reembolsado: 2000, neto: 18000 }],
      },
    }],
    ['/panel/reportes/mas-vendidos', { data: [bestSeller] }],
  ] as const) {
    await page.route((url) => url.pathname === `/api/v1${path}`, (route) => route.fulfill({ json: body }))
  }
  await page.route((url) => url.pathname === '/api/v1/panel/citas', (route) => {
    const query = new URL(route.request().url()).searchParams
    const includesDay = (query.get('desde') ?? '') <= agendaDay && agendaDay <= (query.get('hasta') ?? '')
    const person = query.get('persona')
    return route.fulfill({ json: { data: includesDay && (!person || person === appointment.persona.id) ? [appointment] : [] } })
  })
  await page.route(
    (url) => url.pathname === '/api/v1/panel/pedidos' && url.searchParams.get('estado') === 'confirmado',
    (route) => route.fulfill({ json: paginated([confirmedOrder]) }),
  )
}

async function audit(page: Page, name: string) {
  await test.step(name, async () => {
    // At the top of the page: the sticky header must not cover part of a link while axe measures it.
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    const { violations } = await new AxeBuilder({ page }).withTags(tags).analyze()
    const findings = violations.map(({ id, nodes }) => ({ id, nodes: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })) }))
    expect.soft(findings, name).toEqual([])
    expect.soft(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), `Anchura en ${name}`).toBe(false)
  })
}

const customerViews = [
  ['/ayuda', 'Ayuda y glosario', 'Decant'],
  ['/cuenta/citas', 'Mis citas', 'Cita del'],
  ['/cuenta/pedidos', 'Mis pedidos', 'Pedido del'],
  ['/cuenta/avisos', 'Mis avisos', notice.titulo],
  ['/cuenta/lista-de-espera', 'Mi lista de espera', waiting.servicio.nombre],
  ['/cuenta/datos', 'Mis datos', 'Descarga'],
] as const

const ownerViews = [
  [`/panel/agenda?fecha=${agendaDay}`, 'Agenda', appointment.cliente.nombre],
  [`/panel/agenda?vista=semana&fecha=${agendaDay}`, 'Agenda', 'Sin citas.'],
  ['/panel/importaciones', 'Importar catálogo', supplier.nombre],
  [`/panel/importaciones/${catalogImport.id}`, 'Vista previa de la importación', 'Falta el nombre.'],
  ['/panel/paquetes', 'Paquetes de decants', plan.nombre],
  ['/panel/paquetes-vendidos', 'Paquetes vendidos', soldPack.cliente.nombre],
  ['/panel/reportes?desde=2026-12-01&hasta=2026-12-07', 'Reportes', bestSeller.perfume.nombre],
  ['/panel/proveedores', 'Proveedores', supplier.contacto],
  ['/panel/ordenes-de-compra', 'Órdenes de compra', supplier.nombre],
  [`/panel/ordenes-de-compra/${purchase.id}`, 'Orden de compra', 'Recepción de la orden'],
  [`/panel/ordenes-de-compra/${sentPurchase.id}`, 'Orden de compra', 'Pago al proveedor'],
] as const

const addLabels: Record<string, string> = {
  '/panel/paquetes': 'Agregar un paquete',
  '/panel/proveedores': 'Agregar un proveedor',
  '/panel/ordenes-de-compra': 'Crear una orden de compra',
}

for (const colorScheme of ['light', 'dark'] as const) {
  for (const width of [1280, 320]) {
    for (const [who, email, views] of [['customer', undefined, customerViews], ['owner', owner.correo, ownerViews]] as const) {
      test(`the account and panel views of the ${who} pass axe with the ${colorScheme} theme at ${width} px`, async ({ page }) => {
        test.setTimeout(90_000)
        await page.setViewportSize({ width, height: 844 })
        await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
        await page.addInitScript(({ theme, ownerPanel }) => {
          localStorage.setItem('archivum.theme', theme)
          if (ownerPanel) localStorage.setItem('archivum.accesibilidad', JSON.stringify({ contraste: 'alto' }))
        }, { theme: colorScheme, ownerPanel: who === 'owner' })
        await mockViews(page)
        await page.goto('/iniciar-sesion')
        await signIn(page, email)
        await expect(page).not.toHaveURL(/iniciar-sesion/)
        if (who === 'owner') await expect(page.locator('html')).toHaveAttribute('data-contraste', 'alto')

        for (const [path, title, text] of views) {
          await page.goto(path)
          await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
          await expect(page.getByRole('main').getByText(text).first()).toBeAttached()
          await audit(page, title)

          const addLabel = addLabels[path]
          if (addLabel) {
            const add = page.locator('.panel-table-heading').getByRole('button', { name: addLabel })
            await add.click()
            const dialog = page.getByRole('dialog', { name: addLabel })
            await expect(dialog.getByLabel(path === '/panel/ordenes-de-compra' ? 'Proveedor' : 'Nombre', { exact: true })).toBeFocused()
            if (path === '/panel/ordenes-de-compra') {
              await expect(dialog.getByText(confirmedOrder.lineas[0]!.perfume, { exact: false }).first()).toBeVisible()
            }
            if (width === 320) expect((await dialog.boundingBox())!.width).toBe(width)
            await audit(page, `${title} con el formulario abierto`)
            await page.keyboard.press('Escape')
            await expect(dialog).toBeHidden()
            await expect(add).toBeFocused()
          }

          if (path === '/cuenta/pedidos') {
            const sidebar = page.getByRole('navigation', { name: 'Secciones de mi cuenta' })
            if (width === 320) {
              const menu = page.getByRole('button', { name: 'Mi cuenta', exact: true })
              await expect(menu).toHaveAttribute('aria-expanded', 'false')
              await expect(sidebar).toBeHidden()
              await menu.press('Enter')
              await expect(menu).toHaveAttribute('aria-expanded', 'true')
              await expect(sidebar.getByRole('link', { name: 'Mis citas pasadas' })).toBeVisible()
              await audit(page, 'Menú de Mi cuenta abierto')
              await menu.press('Enter')
            } else {
              await expect(sidebar.getByRole('link', { name: 'Mis pedidos' })).toHaveAttribute('aria-current', 'page')
            }

            const help = page.getByRole('main').getByRole('button', { name: 'Ayuda de esta pantalla' })
            await expect(page.getByRole('banner').getByRole('button', { name: 'Ayuda de esta pantalla' })).toHaveCount(0)
            await help.press('Enter')
            const dialog = page.getByRole('dialog', { name: 'Pedidos y pagos' })
            await expect(dialog.getByRole('heading', { name: 'Pedidos y pagos' })).toBeFocused()
            await audit(page, 'Ayuda de Mis pedidos')
            await page.keyboard.press('Escape')
            await expect(dialog).toBeHidden()
            await expect(help).toBeFocused()
            await help.click()
            await dialog.getByRole('link', { name: 'Ver toda la ayuda' }).click()
            await expect(page).toHaveURL(/\/ayuda#ayuda-pedidos$/)
            await expect(page.locator('#ayuda-pedidos')).toBeFocused()
          }

          if (path === `/panel/agenda?fecha=${agendaDay}`) {
            const person = page.getByLabel('Quién atiende')
            const date = page.getByRole('navigation', { name: 'Cambiar de días' }).getByLabel('Día')
            await person.selectOption(appointment.persona.id)
            await expect(page).toHaveURL(new RegExp(`persona=${appointment.persona.id}`))
            await expect(page.locator('.agenda .status-message')).toContainText(`atiende ${appointment.persona.nombre}`)
            await page.getByRole('link', { name: 'Día anterior' }).click()
            await expect(date).toHaveValue('2035-12-11')
            await expect(person).toHaveValue(appointment.persona.id)
            await expect(page.getByText('Sin citas.', { exact: true })).toHaveCount(1)
            await expect(page.locator('.agenda .results-summary')).toHaveCount(0)
            await audit(page, 'Agenda filtrada sin citas')
            await date.fill(agendaDay)
            await expect(page.getByRole('main').getByText(appointment.cliente.nombre).first()).toBeVisible()
          }
        }
      })
    }
  }
}

test('shares sign-in and sign-out across tabs and restores the session on reload', async ({ page, context }) => {
  const other = await context.newPage()
  await Promise.all([mockApi(page), mockApi(other)])
  await Promise.all([page.goto('/cuenta/pedidos'), other.goto('/cuenta/pedidos')])
  await expect(other).toHaveURL(/iniciar-sesion/)

  await signIn(page)
  await expect(page).toHaveURL(/\/cuenta\/pedidos$/)
  await expect(other).toHaveURL(/^[^?]+\/cuenta\/pedidos$/)
  await other.reload()
  await expect(other.getByRole('heading', { level: 1, name: 'Mis pedidos' })).toBeVisible()

  await page.getByRole('button', { name: 'Menú de mi cuenta' }).click()
  await page.getByRole('button', { name: 'Cerrar sesión' }).click()
  await expect(other).toHaveURL(/iniciar-sesion/)
  await expect(other.getByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeVisible()
})

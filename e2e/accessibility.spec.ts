import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test'
import { appointmentDay, demoOrder, featuredPerfume, ordersPath, packPlan, perfumePath, platformAdmin, showcasePath, storePath, storeProfile } from './demo'
import { mockApi } from './mockApi'
import { signIn } from './signIn'

const tags = ['wcag2a', 'wcag2aa', 'wcag2aaa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']

async function audit(page: Page, name: string) {
  await test.step(name, async () => {
    const { violations } = await new AxeBuilder({ page }).withTags(tags).analyze()
    const findings = violations.map(({ id, nodes }) => ({
      id,
      nodes: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })),
    }))
    expect.soft(findings, name).toEqual([])
  })
}

async function capture(page: Page, info: TestInfo, name: string, fullPage = false) {
  await page.evaluate(() => document.fonts.ready)
  const path = info.outputPath(`${name}.png`)
  await page.screenshot({ path, animations: 'disabled', fullPage })
  await info.attach(name, { path, contentType: 'image/png' })
}

async function openFilter(page: Page) {
  const sidebar = page.getByRole('complementary', { name: 'Filtros', exact: true })
  if (await sidebar.isVisible()) return sidebar

  await page.getByRole('button', { name: /^Filtros \(/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Filtros', exact: true })
  await expect(dialog).toBeVisible()
  return dialog
}

async function addBottle(page: Page) {
  await page.getByRole('button', { name: /^Agregar al carrito la botella/ }).click()
  const dialog = page.getByRole('dialog', { name: /^Tu carrito/ })
  await expect(dialog).toBeVisible()
  return dialog
}

async function expectCenteredBottle(frame: Locator) {
  const bottle = frame.locator('svg.bottle-art')
  await expect(bottle).toBeVisible()
  const [art, illustration] = await Promise.all([frame.boundingBox(), bottle.boundingBox()])
  if (!art || !illustration) throw new Error('The bottle and its frame must be rendered.')

  expect(illustration.height / art.height).toBeGreaterThanOrEqual(0.8)
  expect(Math.abs(illustration.x + illustration.width / 2 - (art.x + art.width / 2))).toBeLessThan(2)
  expect(Math.abs(illustration.y + illustration.height / 2 - (art.y + art.height / 2))).toBeLessThan(2)
}

for (const colorScheme of ['light', 'dark'] as const) {
  for (const width of [1280, 390]) {
    test(`axe WCAG 2.2 and screenshots with ${colorScheme} theme at ${width} px`, async ({ page }, info) => {
      test.setTimeout(120_000)
      await page.setViewportSize({ width, height: width === 1280 ? 960 : 844 })
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      // The store opens in Noir; the light colors are the choice of the visitor, kept in this browser.
      await page.addInitScript((theme) => localStorage.setItem('archivum.theme', theme), colorScheme)
      await page.clock.install()
      const api = await mockApi(page)

      await page.goto('/')
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Inicio')
      await expect(page.getByRole('main').getByRole('link', { name: /Sal Marina/ })).toBeVisible()
      await expect(page.locator('html')).toHaveCSS('color-scheme', colorScheme)
      const brand = page.getByRole('banner').getByRole('link', { name: storeProfile.nombre })
      await expect(brand.locator('svg.app-header__monogram')).toHaveCSS('width', '40px')

      const hero = page.getByRole('region', { name: 'Una fragancia también guarda memoria' })
      await expect(hero.locator('.home-eyebrow')).toHaveText(`Perfumería de nicho · ${storeProfile.lugar_cita}`)
      await expect(hero.getByRole('link', { name: 'Descubrir la colección' })).toHaveAttribute('href', showcasePath)
      await expect(hero.getByRole('link', { name: 'Reservar una cita' })).toHaveAttribute('href', `${storePath}/citas/nueva`)

      const illustration = hero.locator('svg.home-hero__art')
      await expect(illustration).toBeVisible()
      await expect(illustration).toHaveAttribute('aria-hidden', 'true')
      const [copy, art] = await Promise.all([hero.locator('.home-hero__copy').boundingBox(), illustration.boundingBox()])
      if (!copy || !art) throw new Error('The hero copy and illustration must be rendered.')
      if (width === 1280) {
        expect(art.x).toBeGreaterThan(copy.x + copy.width)
      } else {
        expect(art.y).toBeGreaterThan(copy.y + copy.height)
        expect(art.width).toBeLessThan(copy.width)
      }

      await capture(page, info, `inicio-${colorScheme}-${width}`, true)
      await audit(page, 'Inicio')
      const homeHelp = page.getByRole('banner').getByRole('button', { name: 'Ayuda de esta pantalla' })
      await homeHelp.click()
      await expect(page.getByRole('dialog', { name: 'Ayuda general' })).toBeVisible()
      await audit(page, 'Inicio con ayuda lateral')
      await page.keyboard.press('Escape')
      await expect(homeHelp).toBeFocused()

      await page.goto(`${showcasePath}?precio_maximo=300000`)
      await expect(page.getByRole('main').getByRole('link', { name: /Oud Nocturno/ })).toBeVisible()
      await expectCenteredBottle(page.locator('.perfume-card').filter({ hasText: featuredPerfume.nombre }).locator('.perfume-art'))
      await audit(page, 'Vitrina y fichas de filtros')
      const filters = await openFilter(page)
      await capture(page, info, `vitrina-filtrar-${colorScheme}-${width}`)
      await audit(page, 'Vitrina con panel de filtros')
      for (const [name, text, suggestion] of [['Nota', 'ou', 'Oud'], ['Ocasión', 'ce', 'Cena']] as const) {
        const combo = filters.getByRole('combobox', { name, exact: true })
        await combo.fill(text)
        const option = filters.getByRole('option', { name: suggestion, exact: true })
        await expect(option).toBeVisible()
        await combo.press('ArrowDown')
        await expect(combo).toBeFocused()
        await expect(option).toHaveAttribute('aria-selected', 'true')
        await audit(page, `Vitrina con sugerencias de ${name.toLowerCase()}`)
        await combo.press('Escape')
      }

      await page.goto(perfumePath())
      await expect(page.getByRole('heading', { level: 1, name: featuredPerfume.nombre })).toBeVisible()
      await expectCenteredBottle(page.locator('.detail-figure .perfume-art'))
      await expect(page.getByRole('main').getByRole('heading', { name: 'Completa tu selección' })).toBeVisible()
      await audit(page, 'Detalle con opciones y sugerencias')
      const drawer = await addBottle(page)
      await capture(page, info, `detalle-carrito-${colorScheme}-${width}`)
      await audit(page, 'Detalle con carrito lateral abierto')
      await drawer.getByRole('link', { name: 'Hacer el pedido' }).click()
      await expect(page.getByRole('heading', { level: 1, name: 'Carrito' })).toBeVisible()
      await audit(page, 'Carrito de la tienda')

      for (const [path, label] of [
        ['/iniciar-sesion', /^Iniciar sesión$/],
        ['/crear-cuenta', /^Crear (una )?cuenta$/],
        [`${storePath}/recomendaciones?texto=Un+perfume+con+oud`, /^Cuéntanos qué te gusta$/],
      ] as const) {
        await page.goto(path)
        const h1 = page.getByRole('heading', { level: 1, name: label })
        await expect(h1).toBeVisible()
        await expect(page.getByRole('main').locator('form').first()).toBeVisible()
        if (path === '/iniciar-sesion') await capture(page, info, `mi-cuenta-${colorScheme}-${width}`)
        if (path.includes('/recomendaciones')) {
          await expect(page.getByRole('heading', { name: 'Te sugerimos 2 perfumes' })).toBeVisible()
        }
        await audit(page, await h1.innerText())
      }

      await page.goto(`${storePath}/citas/nueva?fecha=${appointmentDay}`)
      const booking = page.getByRole('main')
      await expect(booking.getByRole('grid')).toBeVisible()
      const time = booking.getByRole('button', { name: /09:00 a 09:45/ })
      await expect(time).toBeVisible()
      await audit(page, 'Calendario de citas y horas libres')
      await time.click()
      await expect(booking.getByRole('group', { name: 'Con quién' })).toBeVisible()
      await capture(page, info, `cita-calendario-${colorScheme}-${width}`)
      await audit(page, 'Calendario con hora elegida y personas disponibles')

      // The administrator of the platform (#347) lands on its page after signing in.
      await page.goto('/iniciar-sesion')
      await signIn(page, platformAdmin.correo)
      await expect(page.getByRole('heading', { level: 1, name: 'Tiendas de la plataforma' })).toBeVisible()
      await expect(page.getByRole('link', { name: 'Ver la vitrina de Esencias del Norte' })).toBeVisible()
      await capture(page, info, `plataforma-tiendas-${colorScheme}-${width}`, true)
      await audit(page, 'Tiendas de la plataforma')
      const form = page.getByRole('form', { name: 'Registrar una tienda' })
      await form.getByLabel('Nombre de la tienda').fill('ArchivumParfums')
      await form.getByLabel('Dirección de la vitrina').fill('archivumparfums')
      await form.getByRole('button', { name: 'Registrar la tienda' }).click()
      await expect(form.getByLabel('Dirección de la vitrina')).toBeFocused()
      // Back to the top: the sticky header must not cover part of a link while axe measures it.
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await audit(page, 'Tiendas de la plataforma con errores')

      await page.getByRole('button', { name: 'Menú de mi cuenta' }).click()
      await page.getByRole('button', { name: 'Cerrar sesión' }).click()
      await expect(page.getByRole('heading', { level: 1, name: 'Inicio' })).toBeVisible()
      await page.goto(`${storePath}/paquetes`)
      await expect(page.getByRole('heading', { level: 2, name: packPlan.nombre })).toBeVisible()
      await audit(page, 'Paquetes de decants para visitantes')
      await page.getByRole('link', { name: `Inicia sesión para comprar ${packPlan.nombre}` }).click()
      await signIn(page)

      const methods = page.getByRole('group', { name: 'Métodos de pago' })
      await expect(methods.getByRole('radio', { name: 'Tarjeta' })).toBeChecked()
      await page.getByText('Perfumes que puedes canjear', { exact: true }).click()
      await expect(page.locator('.pack-preview').getByText(featuredPerfume.nombre, { exact: true })).toBeVisible()
      await audit(page, 'Paquetes de decants con métodos de pago')
      await methods.getByRole('radio', { name: 'PayPal' }).check()
      await page.getByRole('button', { name: /^Pagar .+ con PayPal/ }).click()
      const continuePayment = page.getByRole('button', { name: 'Continuar al pago' })
      await expect(continuePayment).toBeFocused()
      await audit(page, 'Paquetes de decants con cobro en dólares')
      await continuePayment.click()

      await expect(page.getByRole('heading', { level: 1, name: 'Pago del paquete' })).toBeVisible()
      await expect(page.locator('.payment-processing [role="status"]')).toHaveText('Procesando tu pago…')
      await audit(page, 'Pago del paquete en proceso')
      await page.getByRole('link', { name: 'Ver mis paquetes' }).click()
      await expect(page.getByRole('heading', { level: 1, name: 'Mis paquetes' })).toBeVisible()
      await expect(page.getByRole('main').getByText('Pendiente de pago')).toBeVisible()
      await audit(page, 'Mis paquetes')
      await page.getByRole('main').getByRole('button', { name: 'Ayuda de esta pantalla' }).click()
      await expect(page.getByRole('dialog', { name: 'Paquetes de decants' })).toBeVisible()
      await audit(page, 'Ayuda de Mis paquetes')
      await page.keyboard.press('Escape')

      await page.goto(perfumePath())
      await page.getByRole('radio', { name: /^Decant de 5/ }).check()
      await page.getByRole('button', { name: 'Agregar al carrito el decant de 5 mililitros' }).click()
      await page.getByRole('dialog', { name: /^Tu carrito/ }).getByRole('link', { name: 'Hacer el pedido' }).click()
      await page.getByLabel('Cómo pagar este decant').selectOption({ label: `${packPlan.nombre} (3 de saldo)` })
      await audit(page, 'Carrito con canje de paquete')

      await page.goto(`${ordersPath}/${demoOrder.id}`)
      await page.getByRole('button', { name: /^Pagar .+ con tarjeta$/ }).click()
      const orderPayment = page.locator('.payment-processing')
      await expect(orderPayment.getByRole('status')).toHaveText('Procesando tu pago…')
      await page.clock.fastForward(20_000)
      await expect(orderPayment.getByRole('status')).toHaveText(
        'Todavía esperamos la confirmación de ONVO. Puedes cerrar esta página: el pedido se actualizará solo.',
      )
      await audit(page, 'Pago del pedido a la espera de confirmación')
      const checked = page.waitForRequest((request) => request.method() === 'GET'
        && new URL(request.url()).pathname === `/api/v1${ordersPath}/${demoOrder.id}`)
      await orderPayment.getByRole('button', { name: 'Consultar de nuevo' }).click()
      await checked
      await expect(orderPayment.getByRole('link', { name: 'Ver mis pedidos' })).toHaveAttribute('href', ordersPath)

      api.confirmPackPurchase()
      await page.goto('/cuenta/paquetes-comprados')
      const purchased = page.getByRole('main').locator('.card').filter({ hasText: '5 de 5' })
      const choose = purchased.getByRole('button', { name: 'Elegir mis decants' })
      await choose.press('Enter')
      const perfume = purchased.getByRole('checkbox', { name: /Sal Marina/ })
      await expect(perfume).toBeVisible()
      await perfume.check()
      await expect(purchased.getByRole('status').filter({ hasText: '1 de 5 seleccionados.' })).toBeVisible()
      await audit(page, 'Elegir los decants de un paquete')
      await purchased.getByRole('button', { name: 'Agregar canjes al carrito' }).click()
      await expect(purchased.getByRole('status').filter({ hasText: 'Agregaste un canje al carrito.' })).toBeVisible()
      await purchased.getByRole('link', { name: 'Ver el carrito' }).click()
      await page.waitForURL('**/carrito')
      await page.reload()
      const redemption = page.locator('.cart-line').filter({ hasText: 'Sal Marina' })
      await expect(redemption.getByText('Cubierto con 1 decant de tu paquete')).toBeVisible()
    })
  }
}

test('does not overflow horizontally at 320 px in pages or drawers', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 })
  await mockApi(page)
  for (const [path, name] of [
    ['/', 'Inicio'],
    [showcasePath, 'Vitrina'],
    [perfumePath(), featuredPerfume.nombre],
    ['/iniciar-sesion', 'Iniciar sesión'],
    ['/crear-cuenta', /^Crear (una )?cuenta$/],
    [`${storePath}/citas/nueva`, 'Reservar una cita de prueba'],
    [`${storePath}/recomendaciones?texto=Un+perfume+con+oud`, 'Cuéntanos qué te gusta'],
    [`${storePath}/paquetes`, 'Paquetes de decants'],
  ] as const) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
    if (path === '/') await expect(page.getByRole('main').getByRole('link', { name: /Sal Marina/ })).toBeVisible()
    if (path === showcasePath) {
      const filters = await openFilter(page)
      await filters.getByRole('combobox', { name: 'Nota', exact: true }).fill('ou')
      const note = filters.getByRole('option', { name: 'Oud', exact: true })
      await expect(note).toBeVisible()
      const option = await note.boundingBox()
      expect(option?.width).toBeGreaterThanOrEqual(44)
      expect(option?.height).toBeGreaterThanOrEqual(44)
    }
    if (path === perfumePath()) await addBottle(page)
    if (path.includes('/recomendaciones')) {
      await expect(page.getByRole('heading', { name: 'Te sugerimos 2 perfumes' })).toBeVisible()
    }
    if (path.endsWith('/citas/nueva')) await expect(page.getByRole('grid')).toBeVisible()

    const overflows = await page.evaluate(() => {
      const width = document.documentElement.clientWidth
      const overflow = Array.from(document.querySelectorAll<HTMLElement>('html, [role="dialog"], dialog[open]'))
        .filter((element) => element.scrollWidth > element.clientWidth)
        .map((element) => `${element.tagName} ${element.className} (${element.scrollWidth} > ${element.clientWidth})`)
      if (overflow.length === 0) return []

      const beyondViewport = Array.from(document.querySelectorAll<HTMLElement>('main *, header *, footer *'))
        .filter((element) => Math.ceil(element.getBoundingClientRect().right) > width)
        .slice(0, 8)
        .map((element) => `${element.tagName} ${element.classList.value}`)
      return [...overflow, ...beyondViewport]
    })
    expect.soft(overflows, `Anchura en ${path}`).toEqual([])
  }
})

test('does not overflow horizontally at 320 px in "Tiendas de la plataforma"', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 })
  await mockApi(page)
  await page.goto('/iniciar-sesion')
  await signIn(page, platformAdmin.correo)
  await expect(page.getByRole('heading', { level: 1, name: 'Tiendas de la plataforma' })).toBeVisible()

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
  expect(overflow).toBe(false)
})

test('keeps the accessibility options across pages and passes axe with the largest text and high contrast', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockApi(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Accesibilidad' }).click()
  const menu = page.getByRole('dialog', { name: 'Accesibilidad' })
  await expect(menu).toBeVisible()
  await audit(page, 'Menú de accesibilidad')

  await menu.getByRole('radio', { name: /Muy grande/ }).check()
  await menu.getByRole('radio', { name: 'Detenidas' }).check()
  await menu.getByRole('radio', { name: 'Alto' }).check()
  await menu.getByRole('radio', { name: 'Claro' }).check()
  await menu.getByRole('switch', { name: 'Subrayar todos los enlaces' }).check()
  await menu.getByRole('button', { name: 'Listo' }).click()
  await expect(page.getByRole('button', { name: 'Accesibilidad' })).toBeFocused()

  const html = page.locator('html')
  await expect(html).toHaveAttribute('data-letra', 'aaa')
  await expect(html).toHaveAttribute('data-theme', 'light')
  await expect(page.getByRole('button', { name: 'Pausar los avisos' })).toHaveCount(0)

  await page.goto(showcasePath)
  await expect(html).toHaveAttribute('data-letra', 'aaa')
  await expect(html).toHaveAttribute('data-contraste', 'alto')
  await expect(page.getByRole('main').getByRole('link', { name: /Oud Nocturno/ })).toBeVisible()
  await audit(page, 'Vitrina con letra AAA, contraste alto y colores claros')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)

  await page.goto(`${storePath}/citas/nueva?fecha=${appointmentDay}`)
  await expect(page.getByRole('grid')).toBeVisible()
  await page.getByRole('button', { name: /09:00 a 09:45/ }).click()
  await audit(page, 'Calendario de citas con letra AAA y contraste alto')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)

  await page.getByRole('button', { name: 'Accesibilidad' }).click()
  await menu.getByRole('button', { name: 'Restablecer' }).click()
  await expect(html).toHaveAttribute('data-letra', 'a')
  await expect(html).toHaveAttribute('data-theme', 'dark')
})

test('pauses the moving notices with a button', async ({ page }) => {
  await mockApi(page)
  await page.goto('/')
  const pause = page.getByRole('button', { name: 'Pausar los avisos' })
  await expect(pause).toHaveAttribute('aria-pressed', 'false')
  await pause.click()
  await expect(pause).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.notice-bar__track')).toHaveCSS('animation-play-state', 'paused')
})

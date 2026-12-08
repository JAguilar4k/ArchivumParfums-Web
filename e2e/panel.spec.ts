import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { owner, panelBottle, panelMembers, panelOrders, panelPath, panelPerfume } from './demo'
import { mockApi } from './mockApi'
import { signIn } from './signIn'

const tags = ['wcag2a', 'wcag2aa', 'wcag2aaa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']

async function audit(page: Page, name: string) {
  await test.step(name, async () => {
    // At the top of the page: the sticky header must not cover part of a link while axe measures it.
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    const { violations } = await new AxeBuilder({ page }).withTags(tags).analyze()
    const findings = violations.map(({ id, nodes }) => ({ id, nodes: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })) }))
    expect.soft(findings, name).toEqual([])
  })
}

async function noOverflow(page: Page, name: string) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
  expect.soft(overflow, `Anchura en ${name}`).toBe(false)
}

const [ready] = panelOrders

for (const colorScheme of ['light', 'dark'] as const) {
  for (const width of [1280, 390]) {
    test(`the panel of the store passes axe with the ${colorScheme} theme at ${width} px`, async ({ page }) => {
      test.setTimeout(120_000)
      await page.setViewportSize({ width, height: width === 1280 ? 960 : 844 })
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      await page.addInitScript((theme) => {
        localStorage.setItem('archivum.theme', theme)
        localStorage.setItem('archivum.accesibilidad', JSON.stringify({ contraste: 'alto' }))
      }, colorScheme)
      await mockApi(page)

      // The owner lands on the orders of the store after signing in.
      await page.goto('/iniciar-sesion')
      await signIn(page, owner.correo)
      await expect(page.getByRole('heading', { level: 1, name: 'Pedidos' })).toBeVisible()
      await expect(page).toHaveURL(`${panelPath}/pedidos`)
      await expect(page.locator('html')).toHaveAttribute('data-contraste', 'alto')
      await audit(page, 'Pedidos del panel')

      await page.getByRole('link', { name: 'Encargados' }).click()
      await expect(page.getByRole('status').filter({ hasText: 'Encargados: 1 pedido' })).toBeVisible()
      await page.getByRole('link', { name: /^Pedido del/ }).click()
      await expect(page.getByRole('heading', { level: 1, name: /^Pedido del/ })).toBeVisible()
      await page.getByRole('button', { name: 'Marcar no disponible' }).click()
      await expect(page.getByRole('button', { name: 'No, volver' })).toBeFocused()
      await audit(page, 'Pedido encargado con la confirmación abierta')

      await page.goto(`${panelPath}/pedidos/${ready!.id}`)
      await expect(page.getByRole('heading', { level: 1, name: /^Pedido del/ })).toBeVisible()
      await expect(page.getByRole('form', { name: 'Registrar un pago en la tienda' })).toBeVisible()
      await audit(page, 'Pedido listo con el pago en la tienda')

      await page.goto(`${panelPath}/perfumes`)
      await expect(page.getByRole('link', { name: panelPerfume.nombre })).toBeVisible()
      await audit(page, 'Perfumes del panel')
      await page.getByRole('link', { name: panelPerfume.nombre }).click()
      await expect(page.getByRole('heading', { level: 1, name: panelPerfume.nombre })).toBeVisible()
      await expect(page.getByLabel('Notas de fondo')).toHaveValue('Ámbar, Cuero')
      await audit(page, 'Perfume del panel')
      await page.goto(`${panelPath}/perfumes/nuevo`)
      await expect(page.getByRole('heading', { level: 1, name: 'Agregar un perfume' })).toBeVisible()
      const photo = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV9sAAAAASUVORK5CYII='
      await page.getByLabel('Archivo de la foto').setInputFiles({
        name: 'perfume.png',
        mimeType: 'image/png',
        buffer: Buffer.from(photo, 'base64'),
      })
      await expect(page.getByRole('img', { name: 'Vista previa de la foto' })).toBeVisible()
      await audit(page, 'Agregar un perfume con foto')
      await noOverflow(page, 'Agregar un perfume con foto')

      await page.route((url) => url.pathname === '/api/v1/panel/perfumes', (route) =>
        route.request().method() === 'POST' ? route.fulfill({ status: 201, json: { data: panelPerfume } }) : route.fallback(),
      )
      await page.route((url) => url.pathname === `/api/v1/panel/perfumes/${panelPerfume.id}/foto`, (route) => {
        expect(route.request().method()).toBe('POST')
        expect(route.request().postDataBuffer()?.toString()).toContain('name="foto"; filename="perfume.png"')
        return route.fulfill({ status: 201, json: { data: { foto_url: `data:image/png;base64,${photo}` } } })
      })
      await page.getByLabel('Marca', { exact: true }).fill(panelPerfume.marca)
      await page.getByLabel('Nombre', { exact: true }).fill(panelPerfume.nombre)
      await page.getByRole('button', { name: 'Agregar el perfume' }).click()
      await expect(page.getByRole('heading', { level: 1, name: panelPerfume.nombre })).toBeVisible()
      await expect(page.getByRole('status').filter({ hasText: 'se subió su foto' })).toBeVisible()

      await page.goto(`${panelPath}/botellas`)
      await expect(page.getByRole('link', { name: 'Oud Nocturno, 100 ml' })).toBeVisible()
      await audit(page, 'Botellas del panel')
      await page.goto(`${panelPath}/botellas/${panelBottle.id}`)
      await expect(page.getByRole('heading', { level: 1, name: 'Oud Nocturno, 100 ml' })).toBeVisible()
      await audit(page, 'Botella del panel')

      for (const [path, name] of [
        ['/panel/servicios', 'Servicios y horario'],
        ['/panel/bloqueos?desde=2035-12-01&hasta=2035-12-31', 'Bloqueos de agenda'],
        ['/panel/personal', 'Personal'],
        [`/panel/personal/${panelMembers[1]!.id}`, panelMembers[1]!.nombre],
        ['/panel/tienda', 'Datos y ajustes'],
      ] as const) {
        await page.goto(path)
        await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
        await expect(page.getByRole('main').locator('form').first()).toBeVisible()
        await audit(page, name)
      }
    })
  }
}

test('explains the 409 of an adjustment and keeps the panel within 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 })
  await mockApi(page)
  await page.goto('/iniciar-sesion')
  await signIn(page, owner.correo)
  await expect(page.getByRole('heading', { level: 1, name: 'Pedidos' })).toBeVisible()
  await noOverflow(page, 'Pedidos')

  await page.goto(`${panelPath}/pedidos/${ready!.id}`)
  await expect(page.getByRole('heading', { level: 1, name: /^Pedido del/ })).toBeVisible()
  await noOverflow(page, 'Pedido')

  await page.goto(`${panelPath}/perfumes/${panelPerfume.id}`)
  await expect(page.getByRole('heading', { level: 1, name: panelPerfume.nombre })).toBeVisible()
  await noOverflow(page, 'Perfume')

  await page.goto(`${panelPath}/botellas/${panelBottle.id}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Oud Nocturno, 100 ml' })).toBeVisible()
  await noOverflow(page, 'Botella')

  for (const path of ['/panel/servicios', '/panel/bloqueos', '/panel/personal', `/panel/personal/${panelMembers[1]!.id}`, '/panel/tienda']) {
    await page.goto(path)
    await expect(page.getByRole('main').locator('form').first()).toBeVisible()
    await noOverflow(page, path)
  }
  await page.goto(`${panelPath}/botellas/${panelBottle.id}`)
  const adjust = page.getByRole('form', { name: 'Ajustar los ml' })
  await adjust.getByLabel('Cantidad en ml').fill('90')
  await adjust.getByLabel('Motivo').fill('Conteo')
  await adjust.getByRole('button', { name: 'Ajustar la botella' }).click()
  await adjust.getByRole('button', { name: 'Sí, ajustar' }).click()
  await expect(adjust.getByRole('alert')).toHaveText('La botella no tiene suficientes ml disponibles para esa operación o está vacía.')
  await expect(adjust.getByRole('button', { name: 'Ajustar la botella' })).toBeFocused()
})

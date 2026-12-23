import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { catalogStaff, owner, panelBottle, panelMembers, panelOrders, panelPath, panelPerfume } from './demo'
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
const settingsViews = [
  ['/panel/servicios', 'Servicios', 'Agregar un servicio', 'Nombre'],
  ['/panel/horarios', 'Horarios'],
  ['/panel/bloqueos?desde=2035-12-01&hasta=2035-12-31', 'Bloqueos de agenda', 'Agregar un bloqueo', 'Quién'],
  ['/panel/personal', 'Personal', 'Agregar una persona', 'Nombre'],
  ['/panel/roles', 'Roles y permisos', 'Agregar un rol', 'Nombre'],
  [`/panel/personal/${panelMembers[1]!.id}`, panelMembers[1]!.nombre],
  ['/panel/tienda', 'Datos y ajustes'],
] as const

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
      const api = await mockApi(page)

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

      for (const [path, name, addLabel, firstField] of settingsViews) {
        await page.goto(path)
        await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
        if (!addLabel) await expect(page.getByRole('main').locator('form').first()).toBeVisible()
        else await expect(page.getByRole('main').getByRole('table')).toBeVisible()
        await audit(page, name)

        if (path === '/panel/tienda') {
          const logo = page.getByRole('form', { name: 'Logo' })
          const file = logo.getByLabel('Archivo del logo')
          await file.setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: Buffer.from(photo, 'base64') })
          await expect(logo.getByText('Vista previa del logo nuevo')).toBeVisible()
          await audit(page, 'Vista previa del logo')
          await logo.getByRole('button', { name: 'Descartar' }).click()
          await expect(file).toBeFocused()
          await expect(file).toHaveValue('')
          await expect(logo.getByRole('status')).toHaveText('Se descartó el archivo seleccionado.')
          expect(api.requests.filter((request) => request.method() === 'POST' && request.url().endsWith('/panel/tienda/logo'))).toHaveLength(0)
        }

        if (!addLabel || !firstField) continue
        const add = page.locator('.panel-table-heading').getByRole('button', { name: addLabel })
        if (path === '/panel/servicios') {
          const hint = page.locator('.panel-table-heading').getByText(addLabel, { exact: true })
          if (width === 1280) {
            await add.hover()
            await expect(hint).toBeVisible()
            const buttonBox = (await add.boundingBox())!
            const hintBox = (await hint.boundingBox())!
            expect(buttonBox.width).toBeGreaterThanOrEqual(44)
            expect(buttonBox.height).toBeGreaterThanOrEqual(44)
            expect(hintBox.y).toBeGreaterThanOrEqual(buttonBox.y + buttonBox.height)
            await page.mouse.move(buttonBox.x + buttonBox.width / 2, hintBox.y + hintBox.height / 2, { steps: 5 })
            await expect(hint).toBeVisible()
            await page.mouse.move(0, 0)
          }
          await add.focus()
          await expect(hint).toBeVisible()
          await page.keyboard.press('Escape')
          await expect(hint).toBeHidden()
          await expect(add).toBeFocused()
        }
        await add.press('Enter')
        const drawer = page.getByRole('dialog', { name: addLabel })
        await expect(drawer.getByLabel(firstField, { exact: true })).toBeFocused()
        if (width === 390) expect((await drawer.boundingBox())!.width).toBe(width)
        await audit(page, `${name} con el formulario abierto`)
        await page.keyboard.press('Escape')
        await expect(drawer).toBeHidden()
        await expect(add).toBeFocused()
      }
    })
  }
}

test('the Google Calendar of the panel passes axe and fits in 320 px', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mockApi(page)
  await page.goto('/iniciar-sesion')
  await signIn(page, owner.correo)
  await expect(page.getByRole('heading', { level: 1, name: 'Pedidos' })).toBeVisible()

  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    await page.setViewportSize({ width: 1280, height: 960 })
    await page.goto('/panel/agenda')
    await page.getByRole('link', { name: 'Mi Google Calendar' }).click()
    await expect(page.getByRole('heading', { level: 2, name: 'Conectado' })).toBeVisible()
    await audit(page, `Mi Google Calendar, ${colorScheme}`)

    await page.setViewportSize({ width: 320, height: 800 })
    await page.getByRole('button', { name: 'Desconectar' }).click()
    await expect(page.getByRole('button', { name: 'No, volver' })).toBeFocused()
    await audit(page, `Desconectar, ${colorScheme}`)
    await noOverflow(page, 'Mi Google Calendar')
  }
})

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

  for (const [path, name, addLabel] of [
    ...settingsViews,
    ['/panel/botellas', 'Botellas para decants', 'Registrar una botella'],
  ] as const) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
    if (!addLabel) await expect(page.getByRole('main').locator('form').first()).toBeVisible()
    else await expect(page.locator('.panel-table-heading').getByRole('button', { name: addLabel })).toBeVisible()
    await noOverflow(page, path)
    if (addLabel) {
      await page.locator('.panel-table-heading').getByRole('button', { name: addLabel }).click()
      const drawer = page.getByRole('dialog', { name: path === '/panel/botellas' ? 'Registrar una botella abierta' : addLabel })
      await expect(drawer).toBeVisible()
      await noOverflow(page, `${path} con el formulario abierto`)
      expect((await drawer.boundingBox())!.width).toBeCloseTo(320)
    }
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

test('creates and edits a role, and explains why an assigned role cannot be deleted', async ({ page }) => {
  await mockApi(page)
  await page.goto('/panel/roles')
  await signIn(page, owner.correo)
  const menu = page.getByRole('navigation', { name: 'Secciones del panel' })
  await expect(menu.getByRole('list', { name: 'Tienda' }).getByRole('link', { name: 'Roles y permisos' })).toBeVisible()
  const fixed = page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'Dueño Fijo' }) })
  await expect(fixed).toContainText('Administrar el catálogo')
  await expect(fixed.getByRole('button')).toHaveCount(0)

  await page.getByRole('button', { name: 'Agregar un rol' }).click()
  const drawer = page.getByRole('dialog')
  await drawer.getByRole('textbox', { name: 'Nombre' }).fill('Recepción')
  await drawer.getByRole('checkbox', { name: 'Ver todas las citas' }).check()
  await drawer.getByRole('button', { name: 'Guardar el rol' }).click()
  await expect(drawer).toBeHidden()
  const created = page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'Recepción' }) })
  await expect(created).toContainText('Ver todas las citas')

  const assigned = page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'Colaborador' }) })
  await assigned.getByRole('button', { name: 'Editar' }).click()
  await expect(drawer.getByRole('checkbox', { name: 'Ver tus citas' })).toBeChecked()
  await drawer.getByRole('checkbox', { name: 'Administrar el catálogo' }).check()
  await expect(drawer.getByRole('alert')).toHaveText('Las personas con este rol tendrán que volver a iniciar sesión.')
  await drawer.getByRole('button', { name: 'Guardar el rol' }).click()
  await expect(assigned).toContainText('Administrar el catálogo')
  await expect(assigned.getByRole('button', { name: 'Editar' })).toBeFocused()

  await assigned.getByRole('button', { name: 'Borrar', exact: true }).click()
  await expect(assigned.getByRole('button', { name: 'No, volver' })).toBeFocused()
  await assigned.getByRole('button', { name: 'Sí, borrar' }).click()
  await expect(assigned.getByRole('alert')).toContainText('Hay personas con este rol.')
  await expect(assigned.getByRole('rowheader')).toHaveText('Colaborador')
})

test('opens the first permitted section and guards direct URLs for a custom role', async ({ page }) => {
  const api = await mockApi(page)
  await page.goto('/iniciar-sesion')
  await signIn(page, catalogStaff.correo)
  await expect(page).toHaveURL('/panel/perfumes')
  const menu = page.getByRole('navigation', { name: 'Secciones del panel' })
  await expect(menu.getByRole('link', { name: 'Perfumes', exact: true })).toBeVisible()
  await expect(menu.getByRole('link', { name: 'Roles y permisos' })).toHaveCount(0)
  await expect(menu.getByRole('link', { name: 'Agenda', exact: true })).toHaveCount(0)

  await page.goto('/panel/roles')
  await expect(page.getByRole('heading', { level: 1, name: 'Sin permiso' })).toBeVisible()
  expect(api.requests.some((request) => request.url().endsWith('/panel/roles'))).toBe(false)
})

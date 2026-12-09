import { expect, test } from '@playwright/test'
import { featuredPerfume, followingPerfume, perfumePath, showcasePath, storePath } from './demo'
import { mockApi } from './mockApi'

test('opens Inicio, redirects old filters, and preserves the catalog URL and page size', async ({ page }) => {
  await mockApi(page)
  await page.goto('/')
  await expect(page).toHaveURL(storePath)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Inicio')
  await expect(page).toHaveTitle(/^Inicio · /)
  await expect(page.getByRole('heading', { level: 2, name: 'Una fragancia también guarda memoria' })).toBeVisible()
  await expect(page.getByRole('main').getByRole('link', { name: 'Descubrir la colección' })).toHaveAttribute('href', showcasePath)

  await page.goto(`${storePath}?familia=Floral&momento=dia`)
  await expect(page).toHaveURL(`${showcasePath}?familia=Floral&momento=dia`)
  await expect(page.getByRole('main').getByRole('link', { name: /Alba de Azahar/ })).toBeVisible()
  await expect(page.getByRole('main').getByRole('link', { name: /Jardín de Orquídeas/ })).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('complementary', { name: 'Filtros' })).toBeVisible()
  await expect(page.getByRole('list', { name: 'Filtros aplicados' }).getByRole('button', { name: /^Quitar filtro/ })).toHaveCount(2)
  await page.getByRole('button', { name: 'Quitar todos' }).click()
  await expect(page).toHaveURL(showcasePath)

  await expect(page.getByRole('main').getByRole('status').filter({ hasText: /Mostrando 1–12 de 14 perfumes/ })).toBeVisible()
  await page.getByRole('link', { name: 'Siguiente', exact: true }).click()
  await expect(page.getByRole('link', { name: new RegExp(followingPerfume.nombre) })).toBeVisible()
  await expect(page.locator('[aria-current="page"]').filter({ hasText: /^2$/ })).toBeVisible()
  await page.getByLabel('Por página').selectOption('24')
  await expect(page).toHaveURL(`${showcasePath}?por_pagina=24`)
  await expect(page.getByRole('main').getByRole('status').filter({ hasText: /Mostrando 1–14 de 14 perfumes/ })).toBeVisible()
})

test('opens the perfume from any part of its card, except from the button of the cart', async ({ page }) => {
  await mockApi(page)
  await page.goto(showcasePath)
  const link = page.getByRole('link', { name: `${featuredPerfume.marca} ${featuredPerfume.nombre}`, exact: true })
  const card = page.locator('.perfume-card').filter({ has: link })

  await card.getByRole('button', { name: /^Agregar al carrito/ }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page).toHaveURL(showcasePath)
  await page.keyboard.press('Escape')

  await card.click({ position: { x: 40, y: 80 } })
  await expect(page).toHaveURL(perfumePath())
})

test('keeps drawn decants on Inicio and shows the perfume photo in the filtered showcase', async ({ page, baseURL }) => {
  const photo = new URL('/favicon.ico', baseURL).href
  await mockApi(page, { featuredPhoto: { foto_url: photo } })
  await page.goto('/')

  await expect(page.locator('.home-moment--dia .bottle-art')).toBeVisible()
  const decants = page.getByRole('region', { name: 'Prueba y elige una fragancia' })
  await expect(decants.locator('img')).toHaveCount(0)
  await expect(decants.locator('.home-split__art .bottle-art')).toHaveCount(3)
  await decants.getByRole('link', { name: 'Ver perfumes con decants' }).click()
  await expect(page).toHaveURL(`${showcasePath}?con_decants=1`)
  const featured = page.locator('.perfume-card').filter({ hasText: featuredPerfume.nombre })
  await expect(featured.locator('img')).toHaveAttribute('src', photo)
})

test('requests a smaller photo for a catalog card than for the perfume detail', async ({ page }) => {
  const media = 'https://media.archivum.test'
  const variant = (width: number) => `${media}/cdn-cgi/image/width=${width},fit=contain/perfume.jpg`
  await page.setViewportSize({ width: 390, height: 844 })
  await mockApi(page, {
    featuredPhoto: {
      foto_url: `${media}/perfume.jpg`,
      foto_variantes: [320, 640, 960].map((ancho) => ({ ancho, url: variant(ancho) })),
    },
  })
  await page.route(`${media}/**`, (route) => {
    const width = Number(new URL(route.request().url()).pathname.match(/width=(\d+)/)?.[1] ?? 960)
    return route.fulfill({
      contentType: 'image/svg+xml',
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${width}"></svg>`,
    })
  })

  await page.goto(`${showcasePath}?texto=${encodeURIComponent(featuredPerfume.nombre)}`)
  const perfumeName = `${featuredPerfume.marca} ${featuredPerfume.nombre}`
  const link = page.getByRole('link', { name: perfumeName, exact: true })
  const thumbnail = page.locator('.perfume-card').filter({ has: link }).locator('img')
  await thumbnail.scrollIntoViewIfNeeded()
  await expect(thumbnail).toHaveAttribute('alt', '')
  await expect.poll(() => thumbnail.evaluate((image) => (image as HTMLImageElement).currentSrc)).toBe(variant(320))

  await link.click()
  const photo = page.getByRole('img', { name: `Botella de ${perfumeName}` })
  await photo.scrollIntoViewIfNeeded()
  await expect.poll(() => photo.evaluate((image) => (image as HTMLImageElement).currentSrc)).toBe(variant(640))
})

test('displays the original perfume photo when a transformation redirects', async ({ page, baseURL }) => {
  const original = new URL('/favicon.ico', baseURL).href
  const variant = new URL('/cdn-cgi/image/width=640,fit=contain,format=auto,onerror=redirect/perfume.jpg', baseURL).href
  await page.setViewportSize({ width: 390, height: 844 })
  await mockApi(page, { featuredPhoto: {
    foto_url: original,
    foto_variantes: [{ ancho: 640, url: variant }],
  } })
  await page.route((url) => url.href === variant, (route) => route.fulfill({
    status: 307,
    headers: { location: original },
  }))

  await page.goto(perfumePath())
  const photo = page.getByRole('img', { name: `Botella de ${featuredPerfume.marca} ${featuredPerfume.nombre}` })
  await photo.scrollIntoViewIfNeeded()
  await expect.poll(() => photo.evaluate((image) => (image as HTMLImageElement).currentSrc)).toBe(variant)
  await expect.poll(() => photo.evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
})

test('applies and announces the catalog filters in the mobile dialog', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockApi(page, { slowSearch: { text: 'Noctis', delayMs: 750 } })
  await page.goto(`${showcasePath}?pagina=2`)
  await expect(page.getByRole('main').getByRole('link', { name: new RegExp(followingPerfume.nombre) })).toBeVisible()

  const text = page.getByRole('search', { name: 'Buscar en la vitrina' }).getByRole('searchbox', { name: 'Buscar' })
  await text.fill('Noctis')
  await expect.poll(() => new URL(page.url()).searchParams.get('texto')).toBe('Noctis')
  await expect(page.locator('main [aria-busy="true"]')).toContainText(followingPerfume.nombre)
  await expect.poll(() => new URL(page.url()).searchParams.has('pagina')).toBe(false)

  const filter = page.getByRole('button', { name: 'Filtros (1)' })
  await filter.click()
  const dialog = page.getByRole('dialog', { name: 'Filtros', exact: true })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('heading', { name: 'Filtros' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(dialog.getByRole('button', { name: 'Cerrar el panel de filtros' })).toBeFocused()
  await expect(dialog.getByRole('searchbox')).toHaveCount(0)

  await dialog.getByRole('radio', { name: 'Amaderada' }).check()
  await dialog.getByRole('radio', { name: 'Noche' }).check()
  await dialog.getByRole('radio', { name: 'Frío' }).check()
  const note = dialog.getByRole('combobox', { name: 'Nota', exact: true })
  await note.fill('ou')
  await expect(dialog.getByRole('option', { name: 'Oud', exact: true })).toBeVisible()
  await note.press('Escape')
  await expect(note).toHaveAttribute('aria-expanded', 'false')
  await expect(dialog).toBeVisible()
  await note.press('ArrowDown')
  await note.press('Enter')
  await expect(note).toHaveValue('Oud')

  const occasion = dialog.getByRole('combobox', { name: 'Ocasión', exact: true })
  await occasion.fill('ce')
  await dialog.getByRole('option', { name: 'Cena', exact: true }).click()
  await expect(occasion).toHaveValue('Cena')

  await dialog.getByRole('textbox', { name: 'Mínimo', exact: true }).fill('170000')
  const price = dialog.getByRole('textbox', { name: 'Máximo', exact: true })
  await price.fill('190 000')

  await expect.poll(() => Object.fromEntries(new URL(page.url()).searchParams)).toEqual({
    texto: 'Noctis', familia: 'Amaderada', momento: 'noche', clima: 'frio', nota: 'Oud', ocasion: 'Cena',
    precio_minimo: '170000', precio_maximo: '190000',
  })
  await expect(dialog.getByRole('status').filter({ hasText: 'Mostrando 1–1 de 1 perfumes' })).toBeVisible()

  await price.fill('-1')
  await expect.poll(() => new URL(page.url()).searchParams.get('precio_maximo')).toBe('1')
  await price.fill('₡190 000')
  await expect.poll(() => new URL(page.url()).searchParams.get('precio_maximo')).toBe('190000')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Filtros (8)' })).toBeFocused()
  await expect(page.getByRole('main').getByRole('link', { name: new RegExp(featuredPerfume.nombre) })).toBeVisible()

  await page.goto(`${showcasePath}?texto=sin-coincidencias`)
  await expect(page.getByRole('main').getByText(/No hay perfumes que coincidan/).first()).toBeVisible()
  await page.goto(`/tiendas/inexistente/vitrina`)
  await expect(page.getByRole('heading', { level: 1, name: 'No encontrado' })).toBeVisible()
  await page.goto(`${storePath}/perfumes/inexistente`)
  await expect(page.getByRole('heading', { level: 1, name: 'No encontrado' })).toBeVisible()
})

test('uses the desktop panel to set a price handle and change the order', async ({ page }) => {
  const { requests } = await mockApi(page)
  await page.goto(showcasePath)
  const panel = page.getByRole('complementary', { name: 'Filtros' })
  const maximum = panel.getByRole('slider', { name: 'Precio máximo' })
  const order = panel.getByLabel('Ordenar por')
  const results = page.locator('.perfume-card__link')
  await expect(maximum).toHaveValue('270000')
  await expect(order).toHaveValue('')
  expect(requests.filter((request) => new URL(request.url()).pathname.endsWith('/perfumes')).every((request) => {
    const query = new URL(request.url()).searchParams
    return !query.has('precio_minimo') && !query.has('precio_maximo') && !query.has('orden')
  })).toBe(true)

  await maximum.press('ArrowLeft')
  await expect.poll(() => new URL(page.url()).searchParams.get('precio_maximo')).toBe('269999')
  await maximum.press('End')
  await expect(page).toHaveURL(showcasePath)

  await order.selectOption('precio_asc')
  await expect(page).toHaveURL(`${showcasePath}?orden=precio_asc`)
  await expect(results.first()).toHaveAccessibleName(/Alba de Azahar/)
  await order.selectOption('precio_desc')
  await expect(results.first()).toHaveAccessibleName(/Tabaco Dulce/)
  await order.selectOption('')
  await expect(page).toHaveURL(showcasePath)
  await expect(results.first()).toHaveAccessibleName(/Sal Marina/)
})

test('keeps the header, theme, help anchors, and route focus working on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ colorScheme: 'light' })
  await mockApi(page)
  await page.goto('/')
  // Noir is the default even when the system prefers light colors.
  await expect(page.getByRole('button', { name: 'Activar el tema claro' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Activar el tema claro' }).click()
  await page.getByRole('button', { name: 'Activar el tema oscuro' }).click()
  await expect(page.getByRole('button', { name: 'Activar el tema claro' })).toHaveAttribute('aria-pressed', 'true')
  await page.reload()
  await expect(page.getByRole('button', { name: 'Activar el tema claro' })).toBeVisible()

  await expect(page.getByRole('link', { name: 'Escribir a la tienda por WhatsApp' })).toHaveAttribute('href', 'https://wa.me/50600000000')
  await expect(page.getByRole('banner').getByRole('button', { name: 'Buscar perfumes' })).toHaveCount(0)
  await page.getByRole('contentinfo').getByRole('link', { name: 'Vitrina', exact: true }).click()
  await expect(page).toHaveURL(showcasePath)
  await expect(page.getByRole('heading', { level: 1, name: 'Vitrina' })).toBeFocused()
  const search = page.getByRole('search', { name: 'Buscar en la vitrina' }).getByRole('searchbox', { name: 'Buscar' })
  await search.fill('Noctis')
  await search.press('Enter')
  await expect(page).toHaveURL(`${showcasePath}?texto=Noctis`)
  await expect(search).toBeFocused()
  await expect(page).toHaveTitle(/^Vitrina/)
  await expect(page.getByRole('main')).toHaveCount(1)

  const menu = page.getByRole('button', { name: 'Abrir el menú' })
  await menu.click()
  await page.getByRole('dialog').getByRole('link', { name: 'Decants', exact: true }).click()
  await expect(page).toHaveURL(`${showcasePath}?con_decants=1`)
  await expect(page.getByRole('button', { name: 'Quitar filtro Decants: Disponibles' })).toBeVisible()
  await expect(page.getByRole('main').getByRole('link', { name: /Oud Nocturno/ })).toBeVisible()
  await expect(page.getByRole('main').getByRole('link', { name: /Alba de Azahar/ })).toHaveCount(0)

  await page.getByRole('button', { name: 'Abrir el menú' }).click()
  await page.getByRole('dialog').getByRole('link', { name: 'Ayuda', exact: true }).click()
  await expect(page).toHaveURL('/ayuda')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

  await page.goto('/ayuda#decant')
  await expect(page.locator('#decant')).toBeFocused()
  const header = await page.locator('.app-header').boundingBox()
  const entry = await page.locator('#decant').boundingBox()
  expect(entry!.y).toBeGreaterThanOrEqual(header!.y + header!.height)

  const skip = page.getByRole('link', { name: 'Saltar al contenido' })
  await skip.focus()
  await skip.press('Enter')
  await expect(page.getByRole('main')).toBeFocused()
  await page.goto('/no-existe')
  await expect(page.getByRole('heading', { level: 1, name: 'No encontrado' })).toBeVisible()
  await page.goto(perfumePath())
  await expect(page.getByRole('heading', { level: 1, name: featuredPerfume.nombre })).toBeVisible()
})

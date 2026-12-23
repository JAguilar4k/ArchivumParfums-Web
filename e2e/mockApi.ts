import type { Page, Request, Route } from '@playwright/test'
import { setTimeout as delay } from 'node:timers/promises'
import type { components } from '../src/api/schema'
import {
  appointmentDay,
  catalogStaff,
  collaboratorRole,
  customer,
  customerPack,
  demoAppointment,
  demoOrder,
  featuredPerfume,
  owner,
  packPlan,
  panelBlocks,
  panelBottle,
  panelHours,
  panelMembers,
  panelMovements,
  panelOrders,
  panelPerfume,
  panelPermissions,
  panelProfile,
  panelServices,
  panelVariants,
  perfumes,
  platformAdmin,
  platformBusinesses,
  recommendation,
  service,
  slot,
  storeProfile,
  storeSlug,
} from './demo'

type Schemas = components['schemas']
type Perfume = Schemas['ShowcasePerfumeDetail']

interface Options {
  refreshDelayMs?: number
  slowSearch?: { text: string; delayMs: number }
  firstSlotTaken?: boolean
  /** The time of the browser, when the test fixes it. */
  now?: Date
  soldOutOnFirstCheckout?: boolean
  rejectFirstPayment?: boolean
  featuredPhoto?: Pick<Perfume, 'foto_url' | 'foto_variantes'>
}

function json(route: Route, data: unknown, status = 200) {
  return route.fulfill({ status, json: data })
}

function problem(route: Route, status: number, type: string, detail: string, errores?: Record<string, string[]>) {
  return route.fulfill({
    status,
    contentType: 'application/problem+json',
    body: JSON.stringify({
      status,
      type: `https://api.example.test/problemas/${type}`,
      title: detail,
      detail,
      instance: `urn:uuid:${route.request().headers()['x-request-id']}`,
      errores,
    }),
  })
}

function notFound(route: Route) {
  return problem(route, 404, 'no-encontrado', 'Ese recurso no está disponible.')
}

function paginated<T>(items: readonly T[], count: number, page: number) {
  const start = (page - 1) * count
  const data = items.slice(start, start + count)
  return {
    data,
    links: { first: null, last: null, prev: null, next: null },
    meta: {
      current_page: page,
      from: data.length ? start + 1 : null,
      last_page: Math.max(1, Math.ceil(items.length / count)),
      links: [],
      path: null,
      per_page: count,
      to: data.length ? start + data.length : null,
      total: items.length,
    },
  }
}

function matches(actual: string, wanted: string | null): boolean {
  return !wanted || actual.toLocaleLowerCase('es').includes(wanted.toLocaleLowerCase('es'))
}

function filteredPerfumes(catalog: Perfume[], query: URLSearchParams): Perfume[] {
  const minimum = Number(query.get('precio_minimo') ?? 0)
  const maximum = Number(query.get('precio_maximo') ?? Infinity)
  const hasPrice = query.has('precio_minimo') || query.has('precio_maximo')
  const filtered = catalog.filter((perfume) => {
    const notes = Object.values(perfume.notas).flat().join(' ')
    const { momento, clima, ocasion } = perfume.etiquetas

    return matches(`${perfume.marca} ${perfume.nombre} ${notes}`, query.get('texto'))
      && matches(perfume.familia ?? '', query.get('familia'))
      && matches(notes, query.get('nota'))
      && matches(ocasion.join(' '), query.get('ocasion'))
      && (!query.has('momento') || momento.includes(query.get('momento')))
      && (!query.has('clima') || clima.includes(query.get('clima')))
      && (!hasPrice || perfume.presentaciones.some((bottle) => bottle.precio_venta >= minimum && bottle.precio_venta <= maximum))
      && (!['1', 'true'].includes(query.get('con_decants') ?? '') || perfume.decants.length > 0)
  })

  const order = query.get('orden')
  if (order === 'precio_asc' || order === 'precio_desc') {
    const lowest = (perfume: Perfume) => Math.min(...perfume.presentaciones.map((bottle) => bottle.precio_venta))
    filtered.sort((a, b) => order === 'precio_asc' ? lowest(a) - lowest(b) : lowest(b) - lowest(a))
  }
  return filtered
}

export async function mockApi(page: Page, options: Options = {}) {
  const requests: Request[] = []
  const roles = new Map([[collaboratorRole.id, collaboratorRole]])
  const previouslyServed = new Set<string>()
  const featuredPhoto = options.featuredPhoto
  const storePerfumes = featuredPhoto
    ? perfumes.map((perfume) => perfume.id === featuredPerfume.id ? { ...perfume, ...featuredPhoto } : perfume)
    : perfumes
  const secondStore = 'esencias-del-norte'
  let appointment = { ...demoAppointment }
  let order = { ...demoOrder }
  let payment: Schemas['PaymentResource'] | null = null
  const packs = [{ ...customerPack }]
  const purchases = new Map<string, Schemas['PurchasedPackResource']>()
  let slotTaken = false
  let soldOut = false

  await page.route('**/sandbox-pago', (route) => route.fulfill({
    status: 302,
    headers: { Location: '/pagos/procesando?estado=exito' },
  }))

  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname.slice('/api/v1'.length)
    const parts = path.split('/').slice(1)
    const method = request.method()
    const body: unknown = request.postDataJSON()
    const authorization = request.headers().authorization ?? ''
    const panelAccount = authorization.endsWith('demo-owner') ? owner : authorization.endsWith('demo-catalog') ? catalogStaff : null
    requests.push(request)

    if (path === '/cuentas' && method === 'POST') {
      return json(route, { data: customer }, 201)
    }

    if (path === '/sesiones' && method === 'POST') {
      const payload = body as Schemas['StoreSessionRequest']
      const token = payload.correo === owner.correo
        ? 'demo-owner'
        : payload.correo === catalogStaff.correo
          ? 'demo-catalog'
          : payload.correo === platformAdmin.correo ? 'demo-platform' : 'demo-customer'
      return json(route, { data: { token, tipo: 'Bearer', vence_en: new Date((options.now ?? new Date()).getTime() + 3_600_000).toISOString() } }, 201)
    }

    if (path === '/sesiones/actual' && method === 'DELETE') {
      return route.fulfill({ status: 204 })
    }

    if (path === '/plataforma/tiendas') {
      if (!request.headers().authorization?.endsWith('demo-platform')) {
        return problem(route, 403, 'prohibido', 'No tiene permiso para esta acción.')
      }

      if (method === 'POST') {
        const payload = body as Schemas['StorePlatformBusinessRequest']
        if (platformBusinesses.some((business) => business.slug === payload.slug)) {
          return problem(route, 422, 'datos-invalidos', 'Los datos enviados no son válidos.', { slug: ['Ya existe una tienda con ese slug.'] })
        }
        return json(route, { data: { id: '0193b0d4-0000-7000-8000-000000000032', nombre: payload.nombre, slug: payload.slug, zona_horaria: 'America/Costa_Rica' } }, 201)
      }

      return json(route, { data: platformBusinesses })
    }

    if (parts[0] === 'panel') {
      if (!panelAccount || (panelAccount === catalogStaff && parts[1] !== 'perfumes')) {
        return problem(route, 403, 'prohibido', 'No tiene permiso para esta acción.')
      }

      if (path === '/panel/permisos' && method === 'GET') {
        return json(route, { data: panelPermissions })
      }

      if (parts[1] === 'roles') {
        const currentRole = roles.get(parts[2] ?? '')
        if (method === 'GET') {
          if (parts.length === 2) return json(route, { data: [...roles.values()] })
          return currentRole ? json(route, { data: currentRole }) : notFound(route)
        }
        if (method === 'DELETE' && currentRole) {
          if (panelMembers.some((member) => member.rol_id === currentRole.id)) {
            return problem(route, 409, 'conflicto', 'Hay personas con este rol.')
          }
          roles.delete(currentRole.id)
          return route.fulfill({ status: 204 })
        }
        if (method === 'POST' || (method === 'PATCH' && currentRole)) {
          const changes = body as Schemas['SaveRoleRequest']
          const role = {
            id: currentRole?.id ?? '0193b0d4-0000-7000-8000-000000000028',
            nombre: changes.nombre ?? currentRole?.nombre ?? '',
            permisos: changes.permisos ?? currentRole?.permisos ?? [],
          }
          if (!role.nombre || [...roles.values()].some((item) => item.id !== role.id && item.nombre === role.nombre)) {
            return problem(route, 422, 'datos-invalidos', 'Revisa el nombre.', { nombre: ['Escribe un nombre de rol distinto.'] })
          }
          if (!role.permisos.length) {
            return problem(route, 422, 'datos-invalidos', 'Revisa los permisos.', { permisos: ['Elige al menos un permiso.'] })
          }
          roles.set(role.id, role)
          return json(route, { data: role }, method === 'POST' ? 201 : 200)
        }
        return notFound(route)
      }

      if (path === '/panel/citas' && method === 'GET') {
        return json(route, { data: [] })
      }

      if (path === '/panel/calendario/conexion') {
        return json(route, { data: { conectado: true, conectado_en: '2035-12-01T10:00:00-06:00', requiere_reconexion: false } })
      }

      if (path === '/panel/tienda') {
        return json(route, { data: panelProfile })
      }

      if (path === '/panel/servicios') {
        return json(route, { data: panelServices })
      }

      if (path === '/panel/horario' || (parts[1] === 'personal' && parts[3] === 'horario')) {
        return json(route, { data: panelHours })
      }

      if (path === '/panel/personal') {
        return json(route, { data: panelMembers })
      }

      const member = panelMembers.find((item) => item.id === parts[2])
      if (parts[1] === 'personal' && member && parts.length === 3) {
        return json(route, { data: member })
      }

      if (path === '/panel/bloqueos') {
        return json(route, { data: panelBlocks })
      }

      if (path === '/panel/pedidos') {
        const estado = url.searchParams.get('estado')
        return json(route, paginated(panelOrders.filter((item) => !estado || item.estado === estado), 20, 1))
      }

      const panelOrder = panelOrders.find((item) => item.id === parts[2])
      if (parts[1] === 'pedidos' && panelOrder && parts.length === 3) {
        return json(route, { data: panelOrder })
      }

      if (parts[1] === 'pedidos' && panelOrder && parts[3] === 'entrega') {
        return problem(route, 409, 'conflicto', 'El pedido todavía tiene saldo por cobrar.')
      }

      if (path === '/panel/perfumes') {
        return json(route, paginated([panelPerfume], 20, 1))
      }

      if (path === `/panel/perfumes/${panelPerfume.id}`) {
        return json(route, { data: panelPerfume })
      }

      if (path === `/panel/perfumes/${panelPerfume.id}/presentaciones`) {
        return json(route, { data: panelVariants })
      }

      if (path === '/panel/botellas') {
        return json(route, paginated([panelBottle], 20, 1))
      }

      if (path === `/panel/botellas/${panelBottle.id}`) {
        return json(route, { data: panelBottle })
      }

      if (path === `/panel/botellas/${panelBottle.id}/movimientos`) {
        return json(route, paginated(panelMovements, 20, 1))
      }

      if (path === `/panel/botellas/${panelBottle.id}/ajustes`) {
        return problem(route, 409, 'conflicto', 'La botella no tiene suficientes ml disponibles para esa operación o está vacía.')
      }

      return notFound(route)
    }

    if (parts[0] === 'cuenta') {
      if (!request.headers().authorization) {
        return problem(route, 401, 'no-autenticado', 'Inicia sesión para continuar.')
      }

      if (path === '/cuenta' && method === 'GET') {
        const account = panelAccount ?? (authorization.endsWith('demo-platform') ? platformAdmin : customer)
        return json(route, { data: account })
      }

      if (path === '/cuenta/pedidos') {
        return json(route, paginated([order], 12, 1))
      }

      if (path === '/cuenta/paquetes-comprados' && method === 'GET') {
        return json(route, { data: packs })
      }

      if (parts[1] === 'pagos' && payment && parts[2] === payment.id && method === 'GET') {
        return json(route, { data: payment })
      }

      if (parts[1] === 'pagos' && method === 'GET') {
        const packPayment = [...purchases.values()].find((purchase) => purchase.pago?.id === parts[2])?.pago
        if (packPayment) return json(route, { data: packPayment })
      }

      if (parts[1] === 'pedidos' && parts[2] === order.id) {
        if (parts[3] === 'pagos' && method === 'POST') {
          const { medio = 'tarjeta', pasarela = storeProfile.pasarela_por_defecto } = (body ?? {}) as Schemas['StorePayment']
          if (pasarela === 'paypal' && medio === 'sinpe_movil') {
            return problem(route, 422, 'datos-invalidos', 'Elige una pasarela compatible con el medio de pago.', {
              pasarela: ['PayPal no admite SINPE Móvil.'],
            })
          }

          const rejected = options.rejectFirstPayment && !payment
          payment = {
            id: '0193b0d4-0000-7000-8000-0000000000b1',
            proposito: 'deposito',
            monto: order.por_cobrar_ahora,
            moneda_cobrada: pasarela === 'paypal' ? 'USD' : 'CRC',
            monto_cobrado: pasarela === 'paypal' ? 19_870 : order.por_cobrar_ahora,
            pasarela,
            estado: rejected ? 'fallido' : 'pendiente',
            url_pago: rejected ? null : `${url.origin}/sandbox-pago`,
            medio,
            consulta_pendiente: false,
          }
          return json(route, { data: payment }, 201)
        }

        if (parts[3] === 'cancelacion' && method === 'POST') {
          order = { ...order, estado: 'cancelado', cancelado_en: new Date().toISOString() }
        }

        return json(route, { data: order })
      }

      if (path === '/cuenta/citas') {
        const past = { ...demoAppointment, id: `${demoAppointment.id.slice(0, -1)}2`, estado: 'atendida',
          inicia_en: '2025-11-23T09:00:00-06:00', termina_en: '2025-11-23T09:45:00-06:00' }
        return json(route, paginated([url.searchParams.get('periodo') === 'pasadas' ? past : appointment], 12, 1))
      }

      if (parts[1] === 'citas' && parts[2] === appointment.id) {
        if (method === 'PATCH') {
          const { inicia_en } = body as Schemas['RescheduleAppointmentRequest']
          appointment = { ...appointment, inicia_en, termina_en: inicia_en.replace(':00:00', ':45:00') }
        }
        if (parts[3] === 'cancelacion' && method === 'POST') {
          appointment = { ...appointment, estado: 'cancelada' }
        }

        return json(route, { data: appointment })
      }

      return notFound(route)
    }

    if (parts[0] !== 'tiendas' || (parts[1] !== storeSlug && parts[1] !== secondStore)) {
      return notFound(route)
    }

    if (parts.length === 2) {
      const profile = parts[1] === storeSlug ? storeProfile : { ...storeProfile, slug: secondStore, nombre: 'Esencias del Norte' }
      return json(route, { data: profile })
    }

    if ((parts[2] === 'notas' || parts[2] === 'ocasiones') && parts.length === 3 && method === 'GET') {
      const catalog = parts[1] === storeSlug ? storePerfumes : []
      const values = catalog.flatMap((perfume) => parts[2] === 'notas' ? Object.values(perfume.notas).flat() : perfume.etiquetas.ocasion)
      return json(route, { data: [...new Set(values)].sort((a, b) => a.localeCompare(b, 'es')) })
    }

    if (parts[2] === 'perfumes' && method === 'GET') {
      if (options.refreshDelayMs && previouslyServed.has(url.href)) {
        await delay(options.refreshDelayMs)
      }
      previouslyServed.add(url.href)

      const catalog = parts[1] === storeSlug ? storePerfumes : []
      if (parts[3]) {
        const perfume = catalog.find((item) => item.id === parts[3])
        return perfume
          ? json(route, { data: { ...perfume, decants: soldOut ? [] : perfume.decants } })
          : notFound(route)
      }

      if (options.slowSearch && url.searchParams.get('texto') === options.slowSearch.text) {
        await delay(options.slowSearch.delayMs)
      }
      for (const field of ['precio_minimo', 'precio_maximo']) {
        const price = Number(url.searchParams.get(field))
        if (!Number.isInteger(price) || price < 0) {
          return problem(route, 422, 'datos-invalidos', 'Revisa el intervalo de precios.', { [field]: ['Escribe un precio de cero o más.'] })
        }
      }

      const filtered = filteredPerfumes(catalog, url.searchParams)
      const response = paginated(filtered, Number(url.searchParams.get('por_pagina') ?? 12), Number(url.searchParams.get('pagina') ?? 1))
      const precio_tope = Math.max(0, ...catalog.flatMap((perfume) => perfume.presentaciones.map((bottle) => bottle.precio_venta)))
      return json(route, { ...response, meta: { ...response.meta, precio_tope } })
    }

    if (parts[2] === 'servicios') {
      return json(route, { data: [service] })
    }

    if (parts[2] === 'disponibilidad') {
      const hours = slotTaken ? [slot('10'), slot('11')] : [slot('09'), slot('10')]
      return json(route, { data: url.searchParams.get('fecha') === appointmentDay ? hours : [] })
    }

    if (parts[2] === 'citas' && method === 'POST') {
      if (options.firstSlotTaken && !slotTaken) {
        slotTaken = true
        return problem(route, 409, 'conflicto', 'Ese horario ya no está disponible.')
      }
      const { inicia_en } = body as Schemas['StoreAppointment']
      appointment = { ...appointment, inicia_en, termina_en: inicia_en.replace(':00:00', ':45:00') }
      return json(route, { data: appointment }, 201)
    }

    if (parts[2] === 'pedidos' && method === 'POST') {
      if (options.soldOutOnFirstCheckout && !soldOut) {
        soldOut = true
        return problem(route, 409, 'conflicto', 'Ya no quedan mililitros disponibles.')
      }
      const { lineas } = body as Schemas['StoreOrder']
      const redemptions = lineas.filter((line) => line.paquete_id)
      for (const line of redemptions) {
        const pack = packs.find(({ id }) => id === line.paquete_id)
        const count = redemptions.filter(({ paquete_id }) => paquete_id === line.paquete_id).length
        if (!pack || pack.estado !== 'activo' || pack.decants_restantes < count) {
          return problem(route, 409, 'conflicto', 'El paquete ya no tiene decants disponibles.')
        }
      }
      for (const line of redemptions) {
        const pack = packs.find(({ id }) => id === line.paquete_id)!
        pack.decants_restantes--
        if (pack.decants_restantes === 0) pack.estado = 'agotado'
      }
      order = { ...order, lineas: lineas.map((line, index) => ({
        id: `linea-${index}`,
        perfume: featuredPerfume.nombre,
        botella_id: line.botella_id ?? null,
        presentacion_id: line.presentacion_id ?? null,
        tipo: line.botella_id ? 'decant' : 'botella',
        cantidad: line.cantidad ?? 1,
        ml: line.ml ?? null,
        presentacion_ml: line.presentacion_id ? 50 : null,
        precio_unitario: line.paquete_id ? 0 : (line.botella_id ? 9_500 : 185_000),
        paquete_id: line.paquete_id ?? null,
        estado: 'pendiente',
      })) }
      return json(route, { data: order }, 201)
    }

    if (parts[2] === 'recomendaciones' && method === 'POST') {
      const { texto } = body as Schemas['StoreRecommendation']
      return texto === 'Una solicitud de prueba demasiado breve'
        ? problem(route, 422, 'datos-invalidos', 'Amplíe la descripción.', { texto: ['Amplíe la descripción.'] })
        : json(route, { data: recommendation })
    }

    if (parts[2] === 'paquetes' && parts.length === 3 && method === 'GET') {
      return json(route, { data: parts[1] === storeSlug ? [packPlan] : [] })
    }

    if (parts[2] === 'paquetes' && parts[3] === packPlan.id && parts[4] === 'compra' && method === 'POST') {
      if (!request.headers().authorization) {
        return problem(route, 401, 'no-autenticado', 'Inicia sesión para continuar.')
      }
      if (parts[1] !== storeSlug) return notFound(route)

      const key = request.headers()['idempotency-key']
      if (!key) return problem(route, 400, 'solicitud-invalida', 'Falta la llave de idempotencia.')
      const previous = purchases.get(key)
      if (previous) return json(route, { data: previous })

      const { medio = 'tarjeta', pasarela = 'onvo' } = (body ?? {}) as Schemas['StorePackPurchase']
      const pack = { ...customerPack, id: key, estado: 'pendiente_de_pago', decants_restantes: packPlan.cantidad_decants }
      const purchase: Schemas['PurchasedPackResource'] = {
        id: pack.id,
        paquete_id: packPlan.id,
        estado: 'pendiente_de_pago',
        decants_totales: pack.decants_totales,
        decants_restantes: pack.decants_restantes,
        ml_por_decant: pack.ml_por_decant,
        precio_maximo_por_ml: packPlan.precio_maximo_por_ml,
        vence_en: pack.vence_en,
        pago: {
          id: `pago-${key}`,
          estado: 'pendiente',
          medio,
          pasarela,
          monto: packPlan.precio,
          moneda_cobrada: pasarela === 'paypal' ? 'USD' : 'CRC',
          monto_cobrado: pasarela === 'paypal' ? 5882 : packPlan.precio,
          url_pago: `${url.origin}/sandbox-pago`,
          consulta_pendiente: false,
        },
      }
      packs.push(pack)
      purchases.set(key, purchase)
      return json(route, { data: purchase }, 201)
    }

    return notFound(route)
  })

  return {
    requests,
    confirmPackPurchase() {
      const pack = packs.find(({ estado }) => estado === 'pendiente_de_pago')
      if (!pack) throw new Error('The test must buy a pack before confirming its payment.')
      pack.estado = 'activo'
    },
    confirmPayment() {
      if (payment) payment = { ...payment, estado: 'confirmado' }
      order = { ...order, estado: 'confirmado', pagado: order.por_cobrar_ahora, por_cobrar_ahora: 0 }
    },
    rejectPayment() {
      if (!payment) throw new Error('The test must start a payment before rejecting it.')
      payment = { ...payment, estado: 'fallido', url_pago: null }
    },
  }
}

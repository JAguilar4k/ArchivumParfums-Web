import type { components } from '../src/api/schema'

type Schemas = components['schemas']
type Perfume = Schemas['ShowcasePerfumeDetail']

export const storeSlug = 'archivumparfums'
export const storePath = `/tiendas/${storeSlug}`
export const showcasePath = `${storePath}/vitrina`
// Built apart and then typed, so the same data compiles with the contract before and after the API publishes
// pasarela_por_defecto (Hexagonal #371): only an object literal is checked for properties the type does not have.
const storeProfileData = {
  slug: storeSlug,
  nombre: 'ArchivumParfums',
  logo_url: null,
  lugar_cita: 'San Carlos, Costa Rica',
  zona_horaria: 'America/Costa_Rica',
  pasarela_por_defecto: 'onvo' as const,
  tipo_cambio_vigente: 445.79,
}
export const storeProfile: Schemas['PublicBusiness'] = storeProfileData

export const packPlan: Schemas['PublicPackPlan'] = {
  id: '0193b0d4-0000-7000-8000-000000000041',
  nombre: 'Cinco decants de 5 ml',
  cantidad_decants: 5,
  ml_por_decant: 5,
  precio: 30_000,
  vigencia_dias: 180,
  precio_maximo_por_ml: 2_500,
}

export const customerPack: Schemas['CustomerPack'] = {
  id: '0193b0d4-0000-7000-8000-000000000042',
  tienda: { id: '0193b0d4-0000-7000-8000-000000000031', nombre: storeProfile.nombre, slug: storeSlug },
  oferta: { id: packPlan.id, nombre: packPlan.nombre },
  decants_totales: 5,
  decants_restantes: 3,
  ml_por_decant: 5,
  precio_maximo_por_ml: packPlan.precio_maximo_por_ml,
  estado: 'activo',
  vence_en: '2027-06-01T12:00:00-06:00',
}

function perfumeId(number: number): string {
  return `0193b0d4-0000-7000-8000-${number.toString(16).padStart(12, '0')}`
}

function perfume(number: number, marca: string, nombre: string, familia: string, precio: number): Perfume {
  const id = number * 4
  return {
    id: perfumeId(id),
    marca,
    nombre,
    familia,
    concentracion: 'EDP',
    genero: 'unisex',
    foto_url: null,
    descripcion: null,
    notas: { salida: ['Bergamota'], corazon: ['Rosa', 'Incienso'], fondo: ['Oud', 'Vainilla'] },
    etiquetas: { momento: ['noche'], clima: ['frio'], ocasion: ['Cena'] },
    presentaciones: [
      { id: perfumeId(id + 1), ml: 50, precio_venta: precio },
      { id: perfumeId(id + 2), ml: 100, precio_venta: precio + 60_000 },
    ],
    decants: [{ botella_id: perfumeId(id + 3), presentacion_ml: 100, ml: 5, precio: 9_500 }],
  }
}

export const featuredPerfume = perfume(101, 'Maison Noctis', 'Oud Nocturno', 'Amaderada', 185_000)
export const followingPerfume = perfume(201, 'Casa Sotobosque', 'Vetiver de Montaña', 'Amaderada', 135_000)

const alba = perfume(103, 'Casa Aurora', 'Alba de Azahar', 'Floral', 98_000)
alba.etiquetas = { momento: ['dia'], clima: ['calido'], ocasion: ['Boda'] }
alba.notas.corazon = ['Azahar']
// Without an open bottle, so the filter of decants leaves it out.
alba.decants = []

export const perfumes = [
  perfume(102, 'Atelier Brisa', 'Sal Marina', 'Acuática', 120_000),
  alba,
  perfume(104, 'Casa Aurora', 'Neroli de Abril', 'Cítrica', 115_000),
  perfume(105, 'Estudio Lumbre', 'Bergamota y Miel', 'Cítrica', 99_000),
  featuredPerfume,
  perfume(106, 'Maison Noctis', 'Tabaco Dulce', 'Oriental', 210_000),
  perfume(107, 'Niebla Botánica', 'Cedro y Bruma', 'Amaderada', 135_000),
  perfume(108, 'Niebla Botánica', 'Jardín de Orquídeas', 'Floral', 160_000),
  perfume(109, 'Niebla Botánica', 'Lluvia de Pino', 'Aromática', 102_000),
  perfume(110, 'Casa Sotobosque', 'Bosque de Ámbar', 'Amaderada', 140_000),
  perfume(111, 'Casa Sotobosque', 'Cuero Antiguo', 'Amaderada', 175_000),
  perfume(122, 'Casa Sotobosque', 'Enebro Gris', 'Aromática', 116_000),
  followingPerfume,
  perfume(202, 'Taller Rocío', 'Última Marea', 'Acuática', 108_000),
]

export function perfumePath(id = featuredPerfume.id): string {
  return `${storePath}/perfumes/${id}`
}

export const customer: Schemas['CurrentAccountResource'] = {
  id: '0193b0d4-0000-7000-8000-000000000020',
  nombre: 'Ana Cliente',
  correo: 'cliente@example.test',
  rol: 'cliente',
  tienda: null,
  persona_id: null,
}

export const demoStore = { id: '0193b0d4-0000-7000-8000-000000000030', slug: storeSlug, nombre: storeProfile.nombre }
export const panelPermissions = [
  { clave: 'business:configure', descripcion: 'Configurar la tienda, sus servicios y horarios' },
  { clave: 'catalog:manage', descripcion: 'Administrar el catálogo' },
  { clave: 'appointments:view-all', descripcion: 'Ver todas las citas' },
  { clave: 'appointments:view-own', descripcion: 'Ver tus citas' },
  { clave: 'appointments:attendance', descripcion: 'Marcar la asistencia a citas' },
  { clave: 'appointments:book-for-customer', descripcion: 'Reservar citas para un cliente' },
  { clave: 'orders:manage', descripcion: 'Administrar los pedidos' },
  { clave: 'payments:record', descripcion: 'Registrar pagos y reembolsos' },
  { clave: 'packs:manage', descripcion: 'Administrar los paquetes' },
  { clave: 'reports:view', descripcion: 'Ver los reportes' },
]
export const collaboratorRole: Schemas['RoleResource'] = {
  id: '0193b0d4-0000-7000-8000-000000000025', nombre: 'Colaborador',
  permisos: ['appointments:view-own', 'appointments:attendance'],
}
export const owner: Schemas['SessionAccountResource'] = {
  ...customer,
  nombre: 'Cuenta Dueña',
  correo: 'duena@example.test',
  rol: 'dueno',
  tienda: demoStore,
  persona_id: '0193b0d4-0000-7000-8000-000000000020',
  rol_nombre: 'Dueño',
  permisos: [...panelPermissions.map(({ clave }) => clave).filter((clave) => clave !== 'appointments:view-own'), 'staff:manage'],
}

export const catalogStaff: Schemas['SessionAccountResource'] = {
  ...owner,
  id: '0193b0d4-0000-7000-8000-000000000026',
  nombre: 'Cuenta de Catálogo',
  correo: 'catalogo@example.test',
  rol: 'colaborador',
  rol_nombre: 'Catálogo',
  permisos: ['catalog:manage'],
  persona_id: '0193b0d4-0000-7000-8000-000000000027',
}

// The administrator of the platform (#347) belongs to no store.
export const platformAdmin: Schemas['CurrentAccountResource'] = {
  ...customer,
  nombre: 'Equipo de desarrollo',
  correo: 'dev@example.test',
  rol: 'administrador_plataforma',
  tienda: null,
}

export const platformBusinesses: Schemas['PlatformBusinessResource'][] = [
  { id: demoStore.id, nombre: storeProfile.nombre, slug: storeSlug, zona_horaria: 'America/Costa_Rica' },
  { id: '0193b0d4-0000-7000-8000-000000000031', nombre: 'Esencias del Norte', slug: 'esencias-del-norte', zona_horaria: 'America/Costa_Rica' },
]

export const service: Schemas['PublicService'] = {
  id: '0193b0d4-0000-7000-8000-000000000301',
  nombre: 'Prueba de olores',
  duracion_minutos: 45,
  precio: 0,
  maximo_perfumes: 5,
}
export const appointmentDay = '2035-11-24'
export const appointmentsPath = '/cuenta/citas'
const person = { id: '0193b0d4-0000-7000-8000-000000000311', nombre: 'Asesora de prueba' }
const secondPerson = { id: '0193b0d4-0000-7000-8000-000000000312', nombre: 'Asesor de prueba' }

export function slot(hour: string): Schemas['AvailableSlotResource'] {
  return {
    inicia_en: `${appointmentDay}T${hour}:00:00-06:00`,
    termina_en: `${appointmentDay}T${hour}:45:00-06:00`,
    personas: [person, secondPerson],
  }
}

export const demoAppointment: Schemas['CustomerAppointmentResource'] = {
  id: '0193b0d4-0000-7000-8000-000000000321',
  tienda: demoStore,
  estado: 'confirmada',
  servicio: service,
  persona: person,
  inicia_en: slot('09').inicia_en,
  termina_en: slot('09').termina_en,
  lugar_cita: storeProfile.lugar_cita,
  perfumes: [{ id: featuredPerfume.id, nombre: featuredPerfume.nombre }],
}

export const ordersPath = '/cuenta/pedidos'
export const demoOrder: Schemas['OrderResource'] = {
  id: '0193b0d4-0000-7000-8000-0000000000a1',
  tienda: { id: demoStore.id, nombre: demoStore.nombre },
  cliente: customer,
  estado: 'pendiente_de_pago',
  subtotal: 194_500,
  por_cobrar_ahora: 102_000,
  pagado: 0,
  saldo: 194_500,
  creado_en: '2026-11-15T18:00:00-06:00',
  vence_en: '2035-11-24T18:30:00-06:00',
  cancelado_en: null,
  lineas: [],
}

export const recommendation: Schemas['RecommendationResource'] = {
  origen: 'ia',
  preferencias: { notas: ['Oud', 'Incienso'], momento: 'noche', clima: 'frio', ocasion: 'Cena', presupuesto_minimo: null, presupuesto: null },
  perfumes: [{
    id: featuredPerfume.id,
    marca: featuredPerfume.marca,
    nombre: featuredPerfume.nombre,
    familia: featuredPerfume.familia,
    foto_url: null,
    foto_variantes: [],
    razon: 'Combina oud e incienso para una cena de noche.',
    disponible_para_prueba: true,
    presentaciones: featuredPerfume.presentaciones,
  }, {
    id: alba.id,
    marca: alba.marca,
    nombre: alba.nombre,
    familia: alba.familia,
    foto_url: null,
    foto_variantes: [],
    razon: 'El azahar aporta una alternativa floral para la cena.',
    disponible_para_prueba: false,
    presentaciones: alba.presentaciones,
  }],
}

// The panel of the store (#12), for the owner.
export const panelPath = '/panel'
const panelLine = (id: string, changes: Partial<Schemas['OrderLineResource']>): Schemas['OrderLineResource'] => ({
  id, tipo: 'botella', presentacion_id: featuredPerfume.presentaciones[0]!.id, botella_id: null, perfume: featuredPerfume.nombre,
  ml: null, presentacion_ml: 50, cantidad: 1, precio_unitario: 185_000, paquete_id: null, estado: 'pendiente', ...changes,
})
export const panelOrders: Schemas['OrderResource'][] = [
  {
    ...demoOrder,
    id: '0193b0d4-0000-7000-8000-0000000000e1',
    estado: 'listo',
    subtotal: 194_500,
    por_cobrar_ahora: 0,
    pagado: 102_000,
    saldo: 92_500,
    creado_en: '2026-11-29T10:42:00-06:00',
    vence_en: null,
    lineas: [
      panelLine('0193b0d4-0000-7000-8000-0000000000f1', { estado: 'recibida' }),
      panelLine('0193b0d4-0000-7000-8000-0000000000f2', { tipo: 'decant', presentacion_id: null, botella_id: 'b-1', ml: 5, presentacion_ml: null, precio_unitario: 9_500, estado: 'preparada' }),
    ],
  },
  {
    ...demoOrder,
    id: '0193b0d4-0000-7000-8000-0000000000e2',
    estado: 'encargado',
    pagado: 102_000,
    saldo: 92_500,
    creado_en: '2026-11-28T16:20:00-06:00',
    vence_en: null,
    lineas: [
      panelLine('0193b0d4-0000-7000-8000-0000000000f3', { estado: 'encargada' }),
      panelLine('0193b0d4-0000-7000-8000-0000000000f4', { tipo: 'decant', presentacion_id: null, botella_id: 'b-1', ml: 5, presentacion_ml: null, precio_unitario: 9_500, estado: 'reservada' }),
    ],
  },
]
export const panelPerfume: Schemas['PanelPerfume'] = {
  id: featuredPerfume.id,
  marca: featuredPerfume.marca,
  nombre: featuredPerfume.nombre,
  concentracion: 'Eau de Parfum',
  genero: 'Unisex',
  familia: 'Amaderada',
  descripcion: 'Oud ahumado con un fondo de ámbar.',
  notas: { salida: ['Azafrán'], corazon: ['Oud'], fondo: ['Ámbar', 'Cuero'] },
  etiquetas: { momento: ['noche'], clima: ['frio'], ocasion: ['Cena'] },
  activo: true,
  presentaciones: featuredPerfume.presentaciones,
}
export const panelVariants: Schemas['PanelPerfumeVariant'][] = featuredPerfume.presentaciones.map((variant, index) => ({
  id: variant.id, ml: variant.ml, precio_venta: variant.precio_venta, precio_manual: index === 0 ? null : variant.precio_venta, activa: true,
}))
export const panelBottle: Schemas['PanelBottle'] = {
  id: '0193b0d4-0000-7000-8000-0000000000c1',
  presentacion_id: featuredPerfume.presentaciones[1]!.id,
  perfume: { id: featuredPerfume.id, marca: featuredPerfume.marca, nombre: featuredPerfume.nombre },
  presentacion: { id: featuredPerfume.presentaciones[1]!.id, ml: 100 },
  ml_totales: 100,
  ml_restantes: 80,
  ml_reservados: 10,
  ml_disponibles: 70,
  estado: 'abierta',
  abierta_en: '2026-11-01T12:00:00-06:00',
  notas: 'En la vitrina del mostrador',
}
export const panelMovements: Schemas['PanelMovement'][] = [
  { id: 'm-2', tipo: 'reserva', ml: -10, motivo: null, fecha: '2026-11-28T16:20:00-06:00', hecho_por: null, linea_pedido_id: 'l-1', canjeado: false },
  { id: 'm-1', tipo: 'ajuste', ml: -10, motivo: 'Derrame al servir', fecha: '2026-11-20T10:00:00-06:00', hecho_por: 'Cuenta Dueña', linea_pedido_id: null, canjeado: false },
]
export const panelProfile: Schemas['BusinessProfileResource'] = {
  id: demoStore.id, nombre: storeProfile.nombre, slug: storeSlug, lugar_cita: 'San Carlos, Costa Rica', zona_horaria: 'America/Costa_Rica',
  ajustes: {
    margen_botella: 20_000, tamanos_decant_ml: [2, 5, 10], anticipacion_minima_horas: 2, horizonte_reserva_dias: 30, plazo_cambio_cita_horas: 12,
    apartado_lista_espera_horas: 24, vencimiento_sin_pago_minutos: 30, recordatorios_horas: [24, 2], pasarela_por_defecto: 'onvo', tipo_cambio_usd: null,
    tipo_cambio_vigente: { valor: 445.79, fecha: '2026-12-08', fuente: 'hacienda' },
  },
}
export const panelServices: Schemas['PanelService'][] = [
  { id: service.id, nombre: service.nombre, duracion_minutos: 45, precio: 0, margen_minutos: 10, maximo_perfumes: 3, activo: true },
]
export const panelHours = { tramos: [1, 2, 3, 4, 5].map((day) => ({ dia_semana: String(day), inicio: '10:00', fin: '18:00' })) }
export const panelMembers: Schemas['MemberResource'][] = [
  { id: '0193b0d4-0000-7000-8000-000000000020', nombre: owner.nombre, correo: owner.correo, rol: 'dueno', rol_id: null, rol_nombre: 'Dueño', atiende_citas: true, activo: true },
  { id: '0193b0d4-0000-7000-8000-000000000021', nombre: 'Leo Colaborador', correo: 'leo@example.test', rol: 'colaborador', rol_id: collaboratorRole.id, rol_nombre: collaboratorRole.nombre, atiende_citas: true, activo: true },
]
export const panelBlocks: Schemas['PanelScheduleBlock'][] = [
  { id: '0193b0d4-0000-7000-8000-000000000071', persona_id: null, inicia_en: '2035-12-24T00:00:00-06:00', termina_en: '2035-12-25T00:00:00-06:00', motivo: 'Nochebuena', origen: 'manual' },
  { id: '0193b0d4-0000-7000-8000-000000000072', persona_id: '0193b0d4-0000-7000-8000-000000000021', inicia_en: '2035-12-26T09:00:00-06:00', termina_en: '2035-12-26T11:00:00-06:00', motivo: 'Ocupado', origen: 'google' },
]

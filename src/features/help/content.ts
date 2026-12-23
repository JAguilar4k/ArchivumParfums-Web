export interface HelpSection {
  id: string
  title: string
  paragraphs: (string | { before: string; to: string; label: string; after: string })[]
  glossary?: {
    id: string
    title: string
    definitions: { term: string; description: string }[]
  }
}

export const generalHelp: HelpSection = {
  id: 'ayuda-general',
  title: 'Ayuda general',
  paragraphs: ['Aquí se explica cómo usar la tienda y qué significan las palabras de perfumería que aparecen en sus páginas.'],
}

export const helpSections: HelpSection[] = [
  {
    id: 'ayuda-buscar',
    title: 'Buscar un perfume',
    paragraphs: [
      'En la vitrina puedes buscar por marca, nombre o nota, y filtrar por familia olfativa, momento del día, clima, ocasión, precio o decants disponibles. La lista cambia sola con cada filtro. En el celular, los filtros se abren con el botón «Filtros». «Limpiar», en el panel de filtros, o «Quitar todos», junto a los filtros elegidos, muestran otra vez todos los perfumes.',
      'Cada perfume tiene su propia página, con sus notas, cuándo usarlo y los precios de sus botellas y decants.',
    ],
  },
  {
    id: 'ayuda-recomendacion',
    title: 'Pedir una recomendación',
    paragraphs: [
      'En «Pedir una recomendación» describe con tus palabras lo que te gusta: notas, momento del día, clima, ocasión o cuánto quieres gastar. Puedes escribir en español o en inglés. La página te sugiere hasta cinco perfumes de la tienda y te dice por qué.',
      'El texto se envía a un proveedor externo de inteligencia artificial. No escribas tu nombre, correo, teléfono ni otros datos personales. Si ese servicio no responde, la tienda recomienda con sus propias reglas y la página lo indica.',
    ],
  },
  {
    id: 'ayuda-cuenta',
    title: 'Tu cuenta',
    paragraphs: [
      {
        before: 'Para hacer pedidos necesitas una cuenta de cliente. Puedes',
        to: '/crear-cuenta',
        label: 'crear una cuenta de cliente',
        after: 'con tu nombre, tu correo y una contraseña, después de leer y aceptar el aviso de privacidad. Al crearla, la tienda inicia tu sesión. Si la contraseña no es válida, el formulario indica junto al campo qué le falta.',
      },
      '«Mostrar la contraseña» te deja revisar lo que escribiste. Tu navegador o tu gestor de contraseñas también puede llenar el correo y la contraseña.',
      'Las cuentas del personal de la tienda no se crean aquí: las crea la persona dueña de la tienda.',
    ],
  },
  {
    id: 'ayuda-pedidos',
    title: 'Pedidos y pagos',
    paragraphs: [
      'Agrega al carrito las botellas y los decants que quieras desde la página de cada perfume. En el carrito puedes cambiar la cantidad de botellas o quitar productos. Para crear el pedido necesitas iniciar sesión.',
      'Al crear el pedido, la tienda calcula el subtotal y lo que se cobra ahora: los decants completos y una parte de las botellas. Tienes un tiempo para pagarlo, y la página del pedido dice hasta cuándo. Si no lo pagas a tiempo, el pedido vence y, si tiene decants, sus decants vuelven a quedar disponibles para otras personas.',
      '«Pagar» abre la página segura de la pasarela de pago. Al volver, la tienda muestra el pago cuando la pasarela lo confirma, lo que puede tardar unos segundos. Con PayPal el cobro es en dólares, y la página te muestra el monto antes de continuar.',
      'Puedes cancelar un pedido mientras no se hayan encargado sus botellas ni preparado sus decants. Si ya pagaste algo, se te devolverá todo lo pagado.',
    ],
    glossary: {
      id: 'estados-del-pedido',
      title: 'Estados de un pedido',
      definitions: [
        { term: 'Pendiente de pago', description: 'El pedido espera el pago de lo que se cobra ahora.' },
        { term: 'Confirmado', description: 'La tienda recibió el pago y prepara el pedido.' },
        { term: 'Encargado al proveedor', description: 'La tienda pidió las botellas a su proveedor.' },
        { term: 'Listo para entregar', description: 'El pedido está listo. Si queda saldo, se paga antes de la entrega.' },
        { term: 'Entregado', description: 'El pedido ya se entregó.' },
        { term: 'Cancelado', description: 'El pedido se canceló. Si había un pago, se devuelve.' },
        { term: 'Vencido sin pago', description: 'Pasó el tiempo para pagar y el pago no llegó.' },
      ],
    },
  },
  {
    id: 'ayuda-paquetes',
    title: 'Paquetes de decants',
    paragraphs: [
      'Un paquete te da varios decants del mismo tamaño por un solo precio. Se puede usar cuando la tienda confirma el pago, y hasta la fecha en que vence.',
      'En «Mis paquetes» pulsa «Elegir mis decants» y marca los perfumes que quieras, hasta el saldo del paquete. Se agregan al carrito sin costo y el pedido los descuenta de tu saldo.',
    ],
  },
  {
    id: 'ayuda-citas',
    title: 'Citas de prueba',
    paragraphs: [
      {
        before: 'En una',
        to: '/ayuda#prueba-de-olores',
        label: 'prueba de olores',
        after: 'tú hueles y pruebas en la piel los perfumes que quieras, con la ayuda de una persona de la tienda. Para reservarla, elige el día en el calendario y escoge una hora de las que aparecen. «Cambiar» te deja escoger otra. Las horas son siempre las de la tienda, aunque estés en otro país.',
      },
      'Puedes escoger quién te atiende o dejar que la tienda asigne a la persona con menos citas ese día. También puedes elegir los perfumes que quieres probar, para que la tienda los tenga listos. Para reservar necesitas iniciar sesión con una cuenta de cliente; si inicias sesión a mitad de la reserva, vuelves a ella con lo que ya habías elegido.',
      'Si otra persona reserva la misma hora antes que tú, la página te lo dice y te muestra otra vez los horarios que quedan libres. En «Mis citas» puedes cambiar la hora de una cita o cancelarla, hasta el plazo que da la tienda. Si el plazo ya pasó, la página te lo explica.',
    ],
    glossary: {
      id: 'estados-de-la-cita',
      title: 'Estados de una cita',
      definitions: [
        { term: 'Confirmada', description: 'La cita está reservada y la tienda la espera.' },
        { term: 'Apartada para ti', description: 'La tienda te guarda un espacio que se liberó, por un tiempo corto.' },
        { term: 'Cancelada', description: 'La cita se canceló y su espacio quedó libre.' },
        { term: 'Atendida', description: 'La cita ya se hizo.' },
        { term: 'No asistió', description: 'La persona no llegó a la cita.' },
        { term: 'Vencida', description: 'Pasó el tiempo para aceptar un espacio apartado.' },
      ],
    },
  },
]

function staffHelp(id: string, title: string, ...paragraphs: string[]): HelpSection {
  return { id, title, paragraphs }
}

// The help of the screens of the staff, which the public help page does not show.
const ordersHelp = staffHelp('ayuda-panel-pedidos', 'Pedidos de la tienda',
  'Aquí están los pedidos de tus clientes. Filtra por estado y abre uno para ver sus líneas, sus pagos y lo que falta por cobrar.',
  'Dentro del pedido puedes preparar los decants, marcarlo como listo o entregado y registrar el saldo que te pagaron en la entrega.',
)
const perfumesHelp = staffHelp('ayuda-panel-perfumes', 'Perfumes',
  'Cada perfume lleva sus datos, sus notas, sus etiquetas y una foto. Las presentaciones son los tamaños de botella que vendes.',
  'Un perfume aparece en la vitrina si está activo y tiene al menos una presentación activa con precio. El precio sale del costo más barato de tus proveedores más tu margen, o del precio que escribas a mano.',
)
const importsHelp = staffHelp('ayuda-panel-importar', 'Importar catálogo',
  'Sube la hoja de tu proveedor en CSV o XLSX y di qué columna es la marca, el nombre, los ml y el costo.',
  'Antes de guardar ves una vista previa con los errores de cada fila. Importar agrega o actualiza perfumes y costos, pero nunca borra.',
)
const bottlesHelp = staffHelp('ayuda-panel-botellas', 'Botellas para decants',
  'Registra las botellas que abres para vender decants. Cada una muestra los ml que quedan y los que están reservados por pedidos.',
  'Si se derrama o sobra perfume, ajusta los ml y escribe el motivo: queda en el historial de la botella.',
)
const packsHelp = staffHelp('ayuda-panel-paquetes', 'Paquetes de decants',
  'Define cuántos decants trae el paquete, de qué tamaño, su precio y cuántos días dura. El precio máximo por ml decide qué perfumes se pueden canjear.',
  'Quitar un paquete de la venta no afecta a quienes ya lo compraron: su saldo sigue en «Paquetes vendidos».',
)
const reportsHelp = staffHelp('ayuda-panel-reportes', 'Reportes',
  'Elige las fechas para ver tus ventas, tus cobros y los perfumes que más se venden en ese período.',
)
const suppliersHelp = staffHelp('ayuda-panel-proveedores', 'Proveedores',
  'Guarda a quién le compras y cuánto le debes. Un proveedor inactivo no se puede usar en órdenes nuevas.',
)
const purchasesHelp = staffHelp('ayuda-panel-compras', 'Órdenes de compra',
  'Marca las botellas de pedidos confirmados que quieres encargar y crea la orden. Se queda en borrador hasta que la envías.',
  'Cuando llegue, registra cuántas botellas recibiste: los pedidos de tus clientes avanzan solos.',
)
const storeHelp = staffHelp('ayuda-panel-tienda', 'Datos y ajustes',
  'Aquí cambias el nombre, el logo, el lugar de las citas y las reglas de tu tienda: márgenes, plazos, tamaños de decant y recordatorios.',
  'PayPal cobra en dólares con el tipo de cambio de Hacienda del día. El que escribas aquí se usa solo si Hacienda no responde.',
)
const servicesHelp = staffHelp('ayuda-panel-servicios', 'Servicios',
  'Los servicios son los tipos de cita que tus clientes pueden reservar, con su duración y cuántos perfumes se prueban.',
)
const hoursHelp = staffHelp('ayuda-panel-horarios', 'Horarios',
  'El horario dice qué días y a qué horas atiendes. Las horas libres de la reserva salen de ahí.',
)
const blocksHelp = staffHelp('ayuda-panel-bloqueos', 'Bloqueos de agenda',
  'Bloquea las horas en las que una persona no puede atender, por ejemplo por vacaciones. Nadie podrá reservar en ese espacio.',
)
const staffMembersHelp = staffHelp('ayuda-panel-personal', 'Personal',
  'Agrega a las personas que trabajan contigo y di quiénes atienden citas. Un colaborador solo ve su agenda.',
)
const calendarHelp = staffHelp('ayuda-panel-calendario', 'Mi Google Calendar',
  'Si atiendes citas, conecta tu calendario de Google. Google te pide permiso para agregar tus citas y para leer tus horas ocupadas, sin mostrar a la tienda qué tienes.',
  'Si aparece «Hay que conectarlo de nuevo», presiona «Conectar de nuevo» y acepta los dos permisos.',
)

const staffHelpByRoute: Record<string, HelpSection> = {
  agenda: staffHelp('ayuda-panel-agenda', 'Agenda',
    'Muestra las citas del día o de la semana. Cambia de día con el calendario o con «Día anterior» y «Día siguiente». Si eres la persona dueña, también puedes ver solo las citas de alguien.',
    'Después de cada cita, márcala como atendida o di que la persona no asistió. Las citas nuevas aparecen sin recargar la página.',
  ),
  'panel-calendar': calendarHelp,
  'panel-calendar-return': calendarHelp,
  'panel-orders': ordersHelp,
  'panel-order': ordersHelp,
  'panel-perfumes': perfumesHelp,
  'panel-perfume-new': perfumesHelp,
  'panel-perfume': perfumesHelp,
  'panel-catalog-imports': importsHelp,
  'panel-catalog-import': importsHelp,
  'panel-bottles': bottlesHelp,
  'panel-bottle': bottlesHelp,
  'panel-packs': packsHelp,
  'panel-sold-packs': packsHelp,
  'panel-reports': reportsHelp,
  'panel-suppliers': suppliersHelp,
  'panel-purchase-orders': purchasesHelp,
  'panel-purchase-order': purchasesHelp,
  'panel-store': storeHelp,
  'panel-services': servicesHelp,
  'panel-hours': hoursHelp,
  'panel-blocks': blocksHelp,
  'panel-staff': staffMembersHelp,
  'panel-member': staffMembersHelp,
  'platform-businesses': staffHelp('ayuda-plataforma', 'Tiendas de la plataforma',
    'Aquí registras una tienda nueva con su persona dueña. El identificador es el que aparece en la dirección de la tienda y no se puede repetir.',
  ),
}

const sectionByRoute: Record<string, string> = {
  storefront: 'ayuda-buscar',
  perfume: 'ayuda-buscar',
  recommendations: 'ayuda-recomendacion',
  'sign-in': 'ayuda-cuenta',
  register: 'ayuda-cuenta',
  'account-data': 'ayuda-cuenta',
  cart: 'ayuda-pedidos',
  orders: 'ayuda-pedidos',
  order: 'ayuda-pedidos',
  'payment-processing': 'ayuda-pedidos',
  'book-appointment': 'ayuda-citas',
  'store-packs': 'ayuda-paquetes',
  'my-packs': 'ayuda-paquetes',
  waitlist: 'ayuda-citas',
  appointments: 'ayuda-citas',
  'past-appointments': 'ayuda-citas',
  appointment: 'ayuda-citas',
  'reschedule-appointment': 'ayuda-citas',
}

export function helpForRoute(name: unknown): HelpSection {
  if (typeof name !== 'string') return generalHelp

  return staffHelpByRoute[name] ?? helpSections.find((section) => section.id === sectionByRoute[name]) ?? generalHelp
}

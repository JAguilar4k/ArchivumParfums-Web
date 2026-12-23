import { onScopeDispose, readonly, ref, watch, type Ref } from 'vue'

import { isPastDue, type Order } from './order'

/** The longest wait of `setTimeout`; a longer one would fire at once. */
const MAX_TIMEOUT_MS = 2 ** 31 - 1

/**
 * The current time for the rules of the orders shown (R25). It moves when the next time to pay ends, so the page
 * treats that order as expired without a reload, and when the tab is shown again, because a hidden tab or a suspended
 * computer delays the timers.
 */
export function useOrderClock(orders: () => readonly Order[]): Readonly<Ref<number>> {
  const now = ref(Date.now())
  let timer: ReturnType<typeof setTimeout> | undefined

  function tick(): void {
    clearTimeout(timer)
    now.value = Date.now()

    const deadlines = orders()
      .filter((order) => order.estado === 'pendiente_de_pago' && order.vence_en && !isPastDue(order, now.value))
      .map((order) => Date.parse(order.vence_en ?? ''))
      .filter(Number.isFinite)

    if (deadlines.length > 0) {
      timer = setTimeout(tick, Math.min(Math.min(...deadlines) - now.value, MAX_TIMEOUT_MS))
    }
  }

  watch(orders, tick, { immediate: true })
  document.addEventListener('visibilitychange', tick)
  onScopeDispose(() => {
    clearTimeout(timer)
    document.removeEventListener('visibilitychange', tick)
  })

  return readonly(now)
}

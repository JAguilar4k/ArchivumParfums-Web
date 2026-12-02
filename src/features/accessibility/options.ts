import { reactive, watch } from 'vue'

/**
 * Optional reading aids of the store (#15). The store opens with its normal look; a visitor turns on only what helps
 * them: a larger text (WCAG 1.4.4), no motion (2.2.2, 2.3.3), a higher contrast (1.4.6), more spacing (1.4.12),
 * underlined links (1.4.1) and plain headings. The colors (1.4.8) live in useTheme. Each option is an attribute of
 * <html>, so the styles apply them, and index.html restores them before the first paint.
 */
export const ACCESSIBILITY_STORAGE_KEY = 'archivum.accesibilidad'

export const ACCESSIBILITY_OPTIONS = {
  letra: ['a', 'aa', 'aaa'],
  movimiento: ['on', 'off'],
  contraste: ['normal', 'alto'],
  espaciado: ['no', 'si'],
  enlaces: ['no', 'si'],
  titulos: ['normales', 'sencillos'],
} as const

type Options = typeof ACCESSIBILITY_OPTIONS
export type AccessibilityName = keyof Options
export type AccessibilityState = { [name in AccessibilityName]: Options[name][number] }

const names = Object.keys(ACCESSIBILITY_OPTIONS) as AccessibilityName[]

function reducedMotion(): boolean {
  try {
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  } catch {
    return false
  }
}

export function defaultAccessibility(): AccessibilityState {
  return {
    letra: 'a',
    movimiento: reducedMotion() ? 'off' : 'on',
    contraste: 'normal',
    espaciado: 'no',
    enlaces: 'no',
    titulos: 'normales',
  }
}

function isValue<Name extends AccessibilityName>(name: Name, value: unknown): value is AccessibilityState[Name] {
  return (ACCESSIBILITY_OPTIONS[name] as readonly unknown[]).includes(value)
}

function saved(): Partial<AccessibilityState> {
  let stored: unknown = null

  try {
    stored = JSON.parse(localStorage.getItem(ACCESSIBILITY_STORAGE_KEY) ?? '{}')
  } catch {
    return {}
  }

  if (!stored || typeof stored !== 'object') return {}

  const result: Partial<Record<AccessibilityName, unknown>> = {}
  for (const name of names) {
    const value = (stored as Record<string, unknown>)[name]
    if (isValue(name, value)) result[name] = value
  }

  return result as Partial<AccessibilityState>
}

let shared: AccessibilityState | null = null

/** The options of this browser, shared by the header button, the notice bar and the menu. */
export function useAccessibility() {
  if (!shared) {
    const state = reactive({ ...defaultAccessibility(), ...saved() }) as AccessibilityState
    shared = state

    watch(state, (current) => {
      const base = defaultAccessibility()
      const changes: Partial<AccessibilityState> = {}

      for (const name of names) {
        document.documentElement.dataset[name] = current[name]
        if (current[name] !== base[name]) Object.assign(changes, { [name]: current[name] })
      }

      try {
        localStorage.setItem(ACCESSIBILITY_STORAGE_KEY, JSON.stringify(changes))
      } catch {
        // Without storage the options last for this visit.
      }
    }, { deep: true, immediate: true, flush: 'sync' })
  }

  const state = shared

  function reset(): void {
    Object.assign(state, defaultAccessibility())
  }

  return { state, reset }
}

/** Forgets the shared state, so each test starts from the stored options. */
export function resetAccessibilityForTests(): void {
  shared = null
}

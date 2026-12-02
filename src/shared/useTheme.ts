import { ref, watch } from 'vue'

export const THEME_STORAGE_KEY = 'archivum.theme'
type Theme = 'light' | 'dark'

function savedTheme(): Theme | null {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY)
    return stored === 'dark' || stored === 'light' ? stored : null
  } catch {
    return null
  }
}

/**
 * The store opens in Noir, its dark look, and the visitor may switch to the light colors (WCAG 1.4.8). The choice is
 * kept in this browser; index.html applies it before the first paint.
 */
export function useTheme() {
  const dark = ref(savedTheme() !== 'light')

  watch(dark, (active) => {
    document.documentElement.dataset.theme = active ? 'dark' : 'light'
  }, { immediate: true, flush: 'sync' })

  function toggleTheme(): void {
    dark.value = !dark.value
    try {
      localStorage.setItem(THEME_STORAGE_KEY, dark.value ? 'dark' : 'light')
    } catch {
      // The selection lasts for the current tab when storage is unavailable.
    }
  }

  return { dark, toggleTheme }
}

/** The two tones of the glass of a studio bottle, by olfactory family (Noir, #15). */
const tints = new Map<string, readonly [string, string]>([
  ['amaderada', ['#e6b06a', '#9c5a1c']],
  ['floral', ['#f1c6cc', '#c27b8a']],
  ['acuatica', ['#cfe6ee', '#6fa1b6']],
  ['oriental', ['#b5523f', '#5a1a1f']],
  ['citrica', ['#f3e2a0', '#c9a43c']],
  ['aromatica', ['#d3e0bf', '#7f9867']],
])

const fallback = ['#5b3440', '#1d0c12'] as const

function key(family: string | null | undefined): string {
  return family?.trim().normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase() ?? ''
}

export function bottleTint(family: string | null | undefined): readonly [string, string] {
  return tints.get(key(family)) ?? fallback
}

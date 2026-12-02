import { afterEach, describe, expect, it, vi } from 'vitest'

import { ACCESSIBILITY_STORAGE_KEY, resetAccessibilityForTests, useAccessibility } from '../options'

afterEach(() => {
  localStorage.clear()
  resetAccessibilityForTests()
  vi.unstubAllGlobals()
  for (const name of ['letra', 'movimiento', 'contraste', 'espaciado', 'enlaces', 'titulos']) {
    delete document.documentElement.dataset[name]
  }
})

describe('accessibility options', () => {
  it('starts with the normal look and stores only what the visitor changes', () => {
    const { state } = useAccessibility()
    expect(document.documentElement.dataset.letra).toBe('a')
    expect(localStorage.getItem(ACCESSIBILITY_STORAGE_KEY)).toBe('{}')

    state.letra = 'aaa'
    state.enlaces = 'si'
    expect(document.documentElement.dataset.letra).toBe('aaa')
    expect(document.documentElement.dataset.enlaces).toBe('si')
    expect(JSON.parse(localStorage.getItem(ACCESSIBILITY_STORAGE_KEY) ?? '')).toEqual({ letra: 'aaa', enlaces: 'si' })
  })

  it('restores the stored options and ignores values it does not know', () => {
    localStorage.setItem(ACCESSIBILITY_STORAGE_KEY, JSON.stringify({ letra: 'aa', contraste: 'maximo', titulos: 'sencillos' }))
    const { state, reset } = useAccessibility()

    expect(state.letra).toBe('aa')
    expect(state.contraste).toBe('normal')
    expect(document.documentElement.dataset.titulos).toBe('sencillos')

    reset()
    expect(state.letra).toBe('a')
    expect(localStorage.getItem(ACCESSIBILITY_STORAGE_KEY)).toBe('{}')
  })

  it('stops the animations by default when the system asks for less motion', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce') }))
    const { state } = useAccessibility()

    expect(state.movimiento).toBe('off')
    expect(document.documentElement.dataset.movimiento).toBe('off')
  })
})

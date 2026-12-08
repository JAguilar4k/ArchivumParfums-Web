import { expect } from 'vitest'

import type { open } from '@/features/storefront/__tests__/fixtures'

export async function checkAddDrawer(
  wrapper: Awaited<ReturnType<typeof open>>['wrapper'],
  label: string,
  firstField: string,
) {
  const trigger = wrapper.get(`.panel-table-heading button[aria-label="${label}"]`)
  expect(trigger.attributes('type')).toBe('button')
  expect(wrapper.find('dialog[open]').exists()).toBe(false)

  await trigger.trigger('click')
  const drawer = wrapper.get('dialog[open]')
  expect(document.activeElement).toBe(drawer.get(firstField).element)

  // A native modal dialog sends cancel when Escape is pressed.
  await drawer.trigger('cancel')
  expect(wrapper.find('dialog[open]').exists()).toBe(false)
  expect(document.activeElement).toBe(trigger.element)
  return trigger
}

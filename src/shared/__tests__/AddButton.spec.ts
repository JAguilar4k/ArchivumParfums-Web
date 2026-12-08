import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { describe, expect, it } from 'vitest'

import AddButton from '../AddButton.vue'

describe('AddButton', () => {
  it('shows the same hint on hover and allows Escape from outside the trigger', async () => {
    const wrapper = mount(AddButton, { props: { label: 'Agregar un servicio' }, attachTo: document.body })
    try {
      expect(wrapper.find('.add-button__hint').exists()).toBe(false)
      await wrapper.trigger('pointerenter')
      const hint = wrapper.get('.add-button__hint')
      expect(hint.text()).toBe(wrapper.get('button').attributes('aria-label'))
      expect(hint.attributes('aria-hidden')).toBe('true')
      expect(hint.attributes('role')).toBeUndefined()
      expect(wrapper.get('button').attributes('aria-describedby')).toBeUndefined()

      const previouslyFocused = document.activeElement
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
      await nextTick()
      expect(wrapper.find('.add-button__hint').exists()).toBe(false)
      expect(document.activeElement).toBe(previouslyFocused)
    } finally {
      wrapper.unmount()
    }
  })

  it('shows the hint on focus, dismisses it without moving focus and shows it again on refocus', async () => {
    const wrapper = mount(AddButton, { props: { label: 'Agregar un servicio' }, attachTo: document.body })
    try {
      const button = wrapper.get<HTMLButtonElement>('button').element
      button.focus()
      await nextTick()
      expect(wrapper.get('.add-button__hint').text()).toBe('Agregar un servicio')

      button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      await nextTick()
      expect(wrapper.find('.add-button__hint').exists()).toBe(false)
      expect(document.activeElement).toBe(button)

      button.blur()
      button.focus()
      await nextTick()
      expect(wrapper.get('.add-button__hint').text()).toBe('Agregar un servicio')
    } finally {
      wrapper.unmount()
    }
  })
})

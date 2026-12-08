import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import FilterCombobox from '../FilterCombobox.vue'

describe('FilterCombobox', () => {
  it('lists first the suggestions that start with the text, each group in its order', async () => {
    const wrapper = mount(FilterCombobox, {
      props: {
        name: 'nota',
        label: 'Nota',
        hint: 'Escribe una nota.',
        value: 'vaini',
        suggestions: ['Absoluto De Vainilla', 'Acorde De Vainilla', 'Bergamota', 'Vainilla', 'Vainilla Bourbon'],
        unavailable: false,
        problem: null,
      },
    })

    await wrapper.get('input').trigger('click')

    expect(wrapper.findAll('[role="option"]').map((option) => option.text())).toEqual([
      'Vainilla',
      'Vainilla Bourbon',
      'Absoluto De Vainilla',
      'Acorde De Vainilla',
    ])
  })
})

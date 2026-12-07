import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import MonthCalendar from '../MonthCalendar.vue'

enableAutoUnmount(afterEach)

describe('month calendar', () => {
  const today = '2026-12-02'

  it('starts the week on Monday and marks today, the selected day and past days separately', async () => {
    const wrapper = mount(MonthCalendar, { props: { today, selected: '2026-12-05' } })
    const headers = wrapper.findAll('th')
    expect(headers.map((day) => day.text()).join('')).toBe('LMMJVSD')
    expect(headers.map((day) => day.attributes('abbr'))).toEqual([
      'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo',
    ])
    expect(wrapper.get('tbody tr:first-child td:first-child').text()).toBe('')
    expect(wrapper.get('button[value="2026-12-01"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('button[aria-current="date"]').attributes('value')).toBe(today)
    const selected = wrapper.get('button[aria-pressed="true"]')
    expect(selected.attributes('aria-label')).toBe('sábado 5 de diciembre de 2026')
    expect(selected.attributes('tabindex')).toBe('0')
    expect(wrapper.findAll('tbody button[tabindex="0"]')).toHaveLength(1)

    await wrapper.get('button[value="2026-12-06"]').trigger('click')
    expect(wrapper.emitted('select')).toEqual([['2026-12-06']])
  })

  it('browses across a year without selecting and stops at the current month', async () => {
    const wrapper = mount(MonthCalendar, { props: { today, selected: today } })
    const previous = wrapper.get('button[aria-label="Mes anterior"]')
    expect(previous.attributes('aria-disabled')).toBe('true')
    await previous.trigger('click')
    expect(wrapper.get('h2').text()).toBe('Diciembre 2026')

    await wrapper.get('button[aria-label="Mes siguiente"]').trigger('click')
    expect(wrapper.get('h2').text()).toBe('Enero 2027')
    expect(wrapper.find('button[aria-pressed="true"]').exists()).toBe(false)
    expect(wrapper.get('tbody button[tabindex="0"]').attributes('value')).toBe('2027-01-02')

    await previous.trigger('click')
    expect(wrapper.get('h2').text()).toBe('Diciembre 2026')
    expect(wrapper.emitted('select')).toBeUndefined()
  })

  it('moves focus with arrows, Home and End without changing the chosen day', async () => {
    const wrapper = mount(MonthCalendar, {
      props: { today, selected: '2026-12-09' },
      attachTo: document.body,
    })
    const movements = [
      ['Home', '2026-12-07'],
      ['End', '2026-12-13'],
      ['ArrowUp', '2026-12-06'],
      ['ArrowRight', '2026-12-07'],
      ['ArrowLeft', '2026-12-06'],
      ['ArrowDown', '2026-12-13'],
      ['ArrowUp', '2026-12-06'],
      ['Home', today],
      ['ArrowLeft', today],
    ]

    for (const [key, date] of movements) {
      await wrapper.get('tbody button[tabindex="0"]').trigger('keydown', { key })
      const focused = wrapper.get('tbody button[tabindex="0"]')
      expect(focused.attributes('value')).toBe(date)
      expect(document.activeElement).toBe(focused.element)
    }
    expect(wrapper.get('button[aria-pressed="true"]').attributes('value')).toBe('2026-12-09')
    expect(wrapper.emitted('select')).toBeUndefined()
  })

  it('moves by month and year with Page Up and Page Down, clamping to the last day of shorter months', async () => {
    const wrapper = mount(MonthCalendar, {
      props: { today, selected: '2027-01-31' },
      attachTo: document.body,
    })
    const current = () => wrapper.get('tbody button[tabindex="0"]')

    await current().trigger('keydown', { key: 'PageUp' })
    expect(current().attributes('value')).toBe('2026-12-31')
    await current().trigger('keydown', { key: 'PageDown' })
    expect(current().attributes('value')).toBe('2027-01-31')
    await current().trigger('keydown', { key: 'PageDown' })
    expect(current().attributes('value')).toBe('2027-02-28')
    await current().trigger('keydown', { key: 'PageDown', shiftKey: true })
    expect(current().attributes('value')).toBe('2028-02-28')
    await current().trigger('keydown', { key: 'PageUp', shiftKey: true })
    expect(current().attributes('value')).toBe('2027-02-28')
    expect(document.activeElement).toBe(current().element)
    expect(wrapper.emitted('select')).toBeUndefined()
  })
})

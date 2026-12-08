import { flushPromises } from '@vue/test-utils'
import { afterEach, expect, it } from 'vitest'

import { fakeApi, json, pendingResponse, problem } from '@/api/__tests__/fakeApi'
import { cleanUp, open, page, profile, showcasePerfume, STORE } from './fixtures'

afterEach(cleanUp)

it('loads one perfume per moment independently of the home collection and draws the decants', async () => {
  const morning = pendingResponse()
  const uncachedMorning = pendingResponse()
  let morningRequests = 0
  const perfume = showcasePerfume('p-1', 'Oud Nocturno', [[50, 85000]])
  const dayPhoto = 'https://archivum.test/day.jpg'
  const { requests } = fakeApi({
    [`GET /tiendas/${STORE}`]: () => json(200, { data: profile }),
    [`GET /tiendas/${STORE}/perfumes`]: (request) => {
      const query = new URL(request.url).searchParams
      if (query.get('momento') === 'dia') {
        morningRequests++
        return morningRequests === 1 ? morning.promise : uncachedMorning.promise
      }
      if (query.get('momento') === 'tarde') return json(200, page([]))
      if (query.get('momento') === 'noche') return problem(500, 'error-interno', 'Algo falló.')
      return json(200, page([perfume]))
    },
  })
  const { wrapper, router } = await open(`/tiendas/${STORE}`)

  expect(wrapper.get('.home-carousel .perfume-card').text()).toContain(perfume.nombre)
  expect(wrapper.findAll('.home-moment__art .bottle-art')).toHaveLength(3)
  // The wine panel keeps its drawn decants: a white-backed catalog photo clashed with it.
  expect(wrapper.find('.home-split img').exists()).toBe(false)
  expect(wrapper.findAll('.home-split__art .bottle-art')).toHaveLength(3)
  expect(wrapper.get(`main a[href="/tiendas/${STORE}/vitrina?con_decants=1"]`).text()).toBe('Ver perfumes con decants')
  const queries = requests.map(({ url }) => new URL(url).searchParams)
  expect(queries.filter((query) => query.get('por_pagina') === '1').map((query) => query.get('momento')))
    .toEqual(['dia', 'tarde', 'noche'])

  morning.respond(json(200, page([{ ...perfume, foto_url: dayPhoto }])))
  await flushPromises()
  expect(wrapper.get('.home-moment--dia img').attributes()).toMatchObject({ src: dayPhoto, alt: '' })
  expect(wrapper.findAll('.home-moment__art .bottle-art')).toHaveLength(2)

  await router.push(`/tiendas/${STORE}/vitrina`)
  await router.push(`/tiendas/${STORE}`)
  await flushPromises()
  expect(morningRequests).toBe(2)
  expect(wrapper.get('.home-moment--dia img').attributes('src')).toBe(dayPhoto)
  uncachedMorning.respond(json(200, page([])))
  await flushPromises()
  expect(wrapper.find('.home-moment--dia .bottle-art').exists()).toBe(true)
})

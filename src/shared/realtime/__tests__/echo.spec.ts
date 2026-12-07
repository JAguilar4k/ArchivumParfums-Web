import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeApi, json, problem } from '@/api/__tests__/fakeApi'
import { realtimeConfig } from '@/shared/config'

interface PusherOptions {
  wsHost: string
  forceTLS: boolean
  channelAuthorization: {
    customHandler: (params: { socketId: string; channelName: string }, callback: (error: Error | null, data: unknown) => void) => void
  }
}

const fake = vi.hoisted(() => ({
  options: null as unknown,
  state: (() => {}) as (change: { current: string; previous: string }) => void,
  channel: { listen: vi.fn(), subscribed: vi.fn(), error: vi.fn() },
  private: vi.fn(),
  disconnect: vi.fn(),
}))

vi.mock('pusher-js', () => ({
  default: class {
    connection = { bind: (_: string, callback: typeof fake.state) => { fake.state = callback }, unbind: vi.fn() }
    constructor(_: string, options: unknown) { fake.options = options }
  },
}))
vi.mock('laravel-echo', () => ({
  default: class {
    private = fake.private
    disconnect = fake.disconnect
  },
}))

const { connect } = await import('../echo')
const config = { key: 'clave', host: 'reverb.test', port: 443, scheme: 'https' } as const

describe('the connection to Reverb', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    fake.private.mockReturnValue(fake.channel)
    fake.channel.listen.mockReturnValue(fake.channel)
    fake.channel.subscribed.mockReturnValue(fake.channel)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('reads where Reverb is, and stays off without a key', () => {
    expect(realtimeConfig({ VITE_REVERB_APP_KEY: '', VITE_REVERB_HOST: 'reverb.test' })).toBeNull()
    expect(realtimeConfig({ VITE_REVERB_APP_KEY: 'clave', VITE_REVERB_HOST: 'reverb.test' })).toEqual(config)
    expect(realtimeConfig({
      VITE_REVERB_APP_KEY: 'clave', VITE_REVERB_HOST: '127.0.0.1', VITE_REVERB_PORT: '8080', VITE_REVERB_SCHEME: 'http',
    })).toEqual({ key: 'clave', host: '127.0.0.1', port: 8080, scheme: 'http' })
  })

  it('authorizes the channel with the API', async () => {
    const { requests } = fakeApi({ 'POST /panel/canales/autorizacion': () => json(200, { auth: 'clave:firma' }) })
    connect(config)
    const options = fake.options as PusherOptions
    expect(options).toMatchObject({ wsHost: 'reverb.test', forceTLS: true })

    const callback = vi.fn()
    options.channelAuthorization.customHandler({ socketId: '1.2', channelName: 'private-member.x.agenda' }, callback)
    await vi.waitFor(() => expect(callback).toHaveBeenCalledWith(null, { auth: 'clave:firma' }))
    expect(await requests[0]?.json()).toEqual({ socket_id: '1.2', channel_name: 'private-member.x.agenda' })
  })

  it('tells Pusher when the API refuses the channel', async () => {
    fakeApi({ 'POST /panel/canales/autorizacion': () => problem(404, 'no-encontrado', 'No existe.') })
    connect(config)
    const callback = vi.fn()
    ;(fake.options as PusherOptions).channelAuthorization.customHandler({ socketId: '1.2', channelName: 'x' }, callback)

    await vi.waitFor(() => expect(callback).toHaveBeenCalledWith(expect.any(Error), null))
  })

  it('listens to the full name of the event and closes', () => {
    const connection = connect(config)
    const [onEvent, onReady, onError] = [vi.fn(), vi.fn(), vi.fn()]
    connection.subscribe('business.x.agenda', 'agenda.actualizada', onEvent, onReady, onError)

    expect(fake.private).toHaveBeenCalledWith('business.x.agenda')
    expect(fake.channel.listen).toHaveBeenCalledWith('.agenda.actualizada', onEvent)
    expect(fake.channel.subscribed).toHaveBeenCalledWith(onReady)
    expect(fake.channel.error).toHaveBeenCalledWith(onError)

    connection.close()
    expect(fake.disconnect).toHaveBeenCalledOnce()
  })

  it('tells a lost connection from one that is still opening', () => {
    const listener = vi.fn()
    connect(config).onStateChange(listener)

    fake.state({ previous: 'initialized', current: 'connecting' })
    expect(listener).not.toHaveBeenCalled()
    fake.state({ previous: 'connecting', current: 'connected' })
    fake.state({ previous: 'connected', current: 'connecting' })
    fake.state({ previous: 'connecting', current: 'unavailable' })
    expect(listener.mock.calls).toEqual([[true], [false], [false]])
  })
})

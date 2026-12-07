import Echo from 'laravel-echo'
import Pusher from 'pusher-js'

import { api } from '@/api/client'
import { callApi } from '@/api/problem'
import type { RealtimeConfig } from '../config'

/** The connection to Reverb: what listen() needs from Laravel Echo, so the tests can replace it. */
export interface RealtimeConnection {
  /** Listens to an event of a private channel. `onReady` runs on every subscription, also after a reconnection. */
  subscribe(channel: string, event: string, onEvent: (payload: unknown) => void, onReady: () => void, onError: () => void): void
  /** Runs when the connection opens (true) or is lost (false). */
  onStateChange(listener: (connected: boolean) => void): void
  close(): void
}

/** The signature of a private channel, from the API with the token of the session. */
async function authorize(socketId: string, channelName: string): Promise<{ auth: string }> {
  const outcome = await callApi(() =>
    api.POST('/panel/canales/autorizacion', { body: { socket_id: socketId, channel_name: channelName } }),
  )

  if (outcome.problem) {
    throw new Error(outcome.problem.message)
  }

  return outcome.data
}

/** Opens the connection to Reverb with Laravel Echo. */
export function connect(config: RealtimeConfig): RealtimeConnection {
  const pusher = new Pusher(config.key, {
    cluster: '',
    wsHost: config.host,
    wsPort: config.port,
    wssPort: config.port,
    forceTLS: config.scheme === 'https',
    enabledTransports: ['ws', 'wss'],
    disableStats: true,
    channelAuthorization: {
      transport: 'ajax',
      endpoint: '/panel/canales/autorizacion',
      customHandler: ({ socketId, channelName }, callback) => {
        authorize(socketId, channelName).then(
          (data) => callback(null, data),
          (error: unknown) => callback(error instanceof Error ? error : new Error('No se autorizó el canal.'), null),
        )
      },
    },
  })
  const echo = new Echo({ broadcaster: 'reverb', key: config.key, client: pusher })

  return {
    subscribe(channel, event, onEvent, onReady, onError) {
      // The dot tells Echo that the name of the event is already complete.
      echo.private(channel).listen(`.${event}`, onEvent).subscribed(onReady).error(onError)
    },
    onStateChange(listener) {
      pusher.connection.bind('state_change', ({ current, previous }: { current: string; previous: string }) => {
        if (current === 'connected') {
          listener(true)
        } else if (previous === 'connected' || ['unavailable', 'failed', 'disconnected'].includes(current)) {
          listener(false)
        }
      })
    },
    close() {
      pusher.connection.unbind('state_change')
      echo.disconnect()
    },
  }
}

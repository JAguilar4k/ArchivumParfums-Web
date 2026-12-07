import { realtimeConfig } from '../config'

export interface RealtimeListener {
  channel: string
  event: string
  onEvent: (payload: unknown) => void
  /** The subscription is ready, the first time and after each reconnection: what happened before may be lost. */
  onReady: () => void
  /** The connection opened (true) or was lost (false). */
  onConnection: (connected: boolean) => void
}

/**
 * Listens to an event of a private channel of Reverb (Web #16) and returns how to stop. Without VITE_REVERB_APP_KEY the
 * client has no live updates and nothing happens. Echo and Pusher load only when a view listens.
 */
export function listen(listener: RealtimeListener): () => void {
  const config = realtimeConfig()
  let stopped = false
  let stop = () => {}

  if (config) {
    void import('./echo').then(({ connect }) => {
      if (stopped) return

      const connection = connect(config)
      stop = () => connection.close()
      connection.onStateChange(listener.onConnection)
      connection.subscribe(listener.channel, listener.event, listener.onEvent, listener.onReady, () => listener.onConnection(false))
    }, () => listener.onConnection(false))
  }

  return () => {
    stopped = true
    stop()
  }
}

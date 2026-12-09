import Echo from 'laravel-echo'
import Pusher from 'pusher-js'
import { apiUrl, getToken } from './api'

// Real-time updates of the live map (Laravel Reverb, WebSockets).
// The server only says "tracker X changed" on a PRIVATE channel that only its owner can join;
// the page then re-reads the data through the normal API. If WebSockets are not available
// (not configured, blocked network), the map keeps working with its regular refresh.

const KEY = import.meta.env.VITE_REVERB_APP_KEY as string | undefined

let echo: Echo<'reverb'> | null = null

function client(): Echo<'reverb'> | null {
  if (!KEY) return null
  if (!echo) {
    const scheme = (import.meta.env.VITE_REVERB_SCHEME as string | undefined) ?? 'http'
    const port = Number(import.meta.env.VITE_REVERB_PORT ?? (scheme === 'https' ? 443 : 8080))
    echo = new Echo({
      broadcaster: 'reverb',
      key: KEY,
      Pusher,
      wsHost: (import.meta.env.VITE_REVERB_HOST as string | undefined) ?? window.location.hostname,
      wsPort: port,
      wssPort: port,
      forceTLS: scheme === 'https',
      enabledTransports: ['ws', 'wss'],
      // Joining a private channel is authorised with the SAME login token as the API:
      // ".../api/v1" → ".../api/broadcasting/auth"
      authEndpoint: apiUrl('').replace(/\/v1\/?$/, '/broadcasting/auth'),
      auth: { headers: { Authorization: `Bearer ${getToken() ?? ''}`, Accept: 'application/json' } },
    })
  }
  return echo
}

/** Calls onUpdate each time the tracker sends news. Returns a function to stop listening. */
export function onTrackerUpdate(trackerId: string, onUpdate: () => void): () => void {
  const ws = client()
  if (!ws) return () => undefined
  const channel = `tracker.${trackerId}`
  ws.private(channel).listen('.tracker.updated', onUpdate)
  return () => ws.leave(channel)
}

export const realtimeEnabled = !!KEY

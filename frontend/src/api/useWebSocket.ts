import { useEffect, useRef, useState } from 'react'

export interface WsOrderEvent {
  event: string
  order_id?: string
  order_number?: string
  status?: string
  total_amount?: string
}

export function useOrderWebSocket(
  path: string | null,
  onMessage?: (event: WsOrderEvent) => void,
) {
  const [connected, setConnected] = useState(false)
  const onMessageRef = useRef(onMessage)
  onMessageRef.current = onMessage

  useEffect(() => {
    if (!path) return

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const url = `${protocol}//${window.location.host}${path}`

    let socket: WebSocket | null = null
    let reconnectTimer: number | null = null
    let stopped = false

    const connect = () => {
      if (stopped) return
      socket = new WebSocket(url)
      socket.onopen = () => setConnected(true)
      socket.onclose = () => {
        setConnected(false)
        if (!stopped) {
          reconnectTimer = window.setTimeout(connect, 3000)
        }
      }
      socket.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(evt.data) as WsOrderEvent
          onMessageRef.current?.(parsed)
        } catch {
          // ignore non-json frames
        }
      }
    }

    connect()

    return () => {
      stopped = true
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer)
      socket?.close()
    }
  }, [path])

  return { connected }
}

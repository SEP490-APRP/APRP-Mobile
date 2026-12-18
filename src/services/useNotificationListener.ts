import { useEffect, useRef } from 'react'
import { Client } from '@stomp/stompjs'
import { getShipperSettings } from '@/features/shipper/utils/shipperSettings'
import { stompBrokerUrl } from '@/features/tracking/utils/trackingRules'
import { queryClient } from '@/lib/queryClient'
import { useAuthStore, useServerConfigStore } from '@/stores'
import { ENV } from '@/utils/env'
import { showLocalNotificationAsync } from './pushNotification'
import type { NotificationItem } from './notification.types'

/** Đồng bộ toàn bộ cache liên quan khi có thông báo mới (WebSocket hoặc Push). */
export function invalidateQueriesForNotification() {
  void queryClient.invalidateQueries({ queryKey: ['notifications'] })
  void queryClient.invalidateQueries({ queryKey: ['wallet'] })
  void queryClient.invalidateQueries({ queryKey: ['shop'] })
  void queryClient.invalidateQueries({ queryKey: ['orders'] })
  void queryClient.invalidateQueries({ queryKey: ['pre-orders'] })
  void queryClient.invalidateQueries({ queryKey: ['shipper'] })
  void queryClient.invalidateQueries({ queryKey: ['shipper-returns'] })
  void queryClient.invalidateQueries({ queryKey: ['shipper-hub-trips'] })
  void queryClient.invalidateQueries({ queryKey: ['shipper-preorders'] })
  void queryClient.invalidateQueries({ queryKey: ['campaigns'] })
  void queryClient.invalidateQueries({ queryKey: ['shop-campaigns'] })
  void queryClient.invalidateQueries({ queryKey: ['campaign-proposals'] })
}

/**
 * Lắng nghe thông báo thời gian thực từ Backend qua STOMP WebSocket.
 * Khi nhận được thông báo mới, lập tức:
 * 1. Bật banner thông báo native của điện thoại (rung + phát chuông) qua Local Notification (chống trùng 2 queue).
 * 2. Cập nhật lại số lượng thông báo chưa đọc và danh sách thông báo.
 */
export function useNotificationListener() {
  const token = useAuthStore((s) => s.token)
  const user = useAuthStore((s) => s.user)
  const serverHydrated = useServerConfigStore((s) => s.hasHydrated)
  const serverRevision = useServerConfigStore((s) => s.revision)
  const seenRef = useRef<Map<string, number>>(new Map())

  useEffect(() => {
    if (!serverHydrated || !token || !user?.id) return

    const userId = String(user.id)
    const client = new Client({
      brokerURL: stompBrokerUrl(ENV.API_URL),
      connectHeaders: { Authorization: `Bearer ${token}` },
      reconnectDelay: 5000,
      forceBinaryWSFrames: true,
      appendMissingNULLonIncoming: true,
      onConnect: () => {
        const handleIncoming = (bodyText: string) => {
          try {
            const notif = JSON.parse(bodyText) as NotificationItem
            if (notif && notif.title) {
              const now = Date.now()
              const dedupKey = notif.id != null ? `id:${notif.id}` : `txt:${notif.type ?? ''}:${notif.title}:${notif.referenceId ?? ''}`
              const prevTs = seenRef.current.get(dedupKey)
              if (prevTs && now - prevTs < 30_000) {
                return
              }
              seenRef.current.set(dedupKey, now)
              if (seenRef.current.size > 100) {
                for (const [k, ts] of seenRef.current) {
                  if (now - ts > 60_000) seenRef.current.delete(k)
                }
              }

              const t = (notif.type ?? '').toUpperCase()
              const lower = `${notif.title ?? ''} ${notif.message ?? ''}`.toLowerCase()
              const isCampaignNotif =
                t === 'HUB_TRIP' ||
                t.startsWith('HUB_TRIP_') ||
                t.startsWith('CAMPAIGN_') ||
                t === 'SHIPPER_HUB_READY' ||
                lower.includes('chiến dịch') ||
                lower.includes('đơn đặt trước') ||
                lower.includes('báo hàng hư') ||
                lower.includes('báo hư') ||
                lower.includes('tại hub')
              void getShipperSettings().then((settings) => {
                if (user?.role === 'shipper' && t === 'SHIPPER_OFFER' && !settings.newOrderNotif) return
                const channelId = t.startsWith('RETURN_') ? 'order_updates' : t === 'CHAT_MESSAGE' ? 'chat_messages' : 'order_updates'
                return showLocalNotificationAsync(
                  notif.title,
                  notif.message || '',
                  {
                    id: notif.id,
                    type: isCampaignNotif && (!t || t === 'ORDER_STATUS') ? 'CAMPAIGN_PRE_ORDER' : notif.type,
                    orderId: isCampaignNotif ? undefined : notif.referenceId,
                    referenceId: notif.referenceId,
                  },
                  channelId,
                  { sound: user?.role === 'shipper' ? settings.sound : true },
                )
              })
            }
          } catch {
            /* ignore non-json frames */
          }
          invalidateQueriesForNotification()
        }

        // 1. Private STOMP user queue
        client.subscribe('/user/queue/notifications', (frame) => {
          handleIncoming(frame.body)
        })

        // 2. Direct user queue /queue/notifications.{userId}
        client.subscribe(`/queue/notifications.${userId}`, (frame) => {
          handleIncoming(frame.body)
        })
      },
    })

    client.activate()
    return () => {
      void client.deactivate()
    }
  }, [serverHydrated, serverRevision, token, user?.id])
}


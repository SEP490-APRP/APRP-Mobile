import { router } from 'expo-router'
import { CircleCheck, CircleX, Navigation, PackageCheck, Phone } from 'lucide-react-native'
import { useRef, useState } from 'react'
import { Linking, View } from 'react-native'
import { AppText, Button, ConfirmDialog } from '@/components/ui'
import { PickupCodeTag } from '@/features/order/components/PickupCodeTag'
import { orderIdOf } from '@/features/order/utils/orderStatus'
import { money } from '@/features/product'
import { useUiStore } from '@/stores'
import type { OrderResponse } from '@/types/order.types'
import { useBroadcastState } from '../hooks/useBroadcastLocation'
import { useCurrentPosition } from '../hooks/useCurrentPosition'
import { type DeliveryAction, type DeliveryProof, useDeliveryAction } from '../hooks/useShipperQueries'
import { codToCollect, directionsUrl, shipperErrorCode, shipperErrorMessage } from '../utils/shipperOrders'
import { DeliveryResultSheet } from './DeliveryResultSheet'

const ASK: Record<DeliveryAction, { title: string; confirm: string; done: string }> = {
  pickup: { title: 'Đối soát mã đơn', confirm: 'Xác nhận đã lấy hàng', done: 'Đã lấy hàng. Giao cho khách nhé!' },
  deliver: {
    title: 'Đã giao cho khách?',
    confirm: 'Giao thành công',
    done: 'Giao thành công! Cước giao đã được cộng thẳng vào số dư khả dụng của bạn.',
  },
  fail: {
    title: 'Báo giao thất bại?',
    confirm: 'Báo thất bại',
    done: 'Đã báo giao thất bại.',
  },
  return_shop: {
    title: 'Trả hàng về Shop',
    confirm: 'Đã trả hàng',
    done: 'Đã bàn giao hàng hoàn về nhà vườn thành công!',
  },
}

export interface ShipperDeliveryActionsProps {
  order: OrderResponse
  /** Khi đang ở sẵn màn hình Bản đồ thì ẩn nút "Mở bản đồ" trong cảnh báo GPS/Geofence */
  inMap?: boolean
  /** Hiện nút gọi & chỉ đường phía trên các nút xác nhận */
  showQuickContact?: boolean
  /** Ẩn thẻ mã đơn khi cha đã hiển thị trong phần thân */
  hidePickupCode?: boolean
  onSuccess?: (action: DeliveryAction) => void
}

/**
 * Bộ nút thao tác giao nhận cho Shipper ("Đã lấy hàng", "Giao thành công", "Thất bại", "Gọi", "Chỉ đường")
 * dùng chung trên Bản đồ realtime và Chi tiết đơn hàng.
 */
export function ShipperDeliveryActions({
  order,
  inMap = false,
  showQuickContact = true,
  hidePickupCode = false,
  onSuccess,
}: ShipperDeliveryActionsProps) {
  const act = useDeliveryAction()
  const gps = useCurrentPosition()
  const showToast = useUiStore((s) => s.showToast)
  const [ask, setAsk] = useState<DeliveryAction | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [preparing, setPreparing] = useState(false)
  const submittingRef = useRef(false)
  const [geoPrompt, setGeoPrompt] = useState<{ title: string; message: string } | null>(null)

  const id = orderIdOf(order)
  const picked = order.status === 'PICKED_UP'
  const returning = order.status === 'RETURNING_TO_SHOP'
  const isActive = order.status === 'SHIPPING' || picked || returning
  if (!isActive) return null

  const dirUrl = directionsUrl(order)
  const contactPhone = picked ? order.recipientPhone : order.shopPhone
  const contactLabel = picked ? 'Gọi khách' : 'Gọi vườn'

  const run = async (proof?: DeliveryProof) => {
    if (!ask || submittingRef.current) return
    submittingRef.current = true
    setPreparing(true)
    setSubmitError(null)
    const action = ask
    const { fakeScope, fakeCoords } = useBroadcastState.getState()
    let actionCoords = fakeScope?.kind === 'order' && fakeCoords ? fakeCoords : gps.position
    if (!actionCoords) {
      try {
        actionCoords = (await gps.refresh()) ?? null
      } catch {
        actionCoords = null
      }
    }
    setPreparing(false)
    act.mutate(
      {
        orderId: id,
        action,
        proof,
        coords: actionCoords,
      },
      {
        onSuccess: () => {
          submittingRef.current = false
          setAsk(null)
          showToast(ASK[action].done)
          onSuccess?.(action)
        },
        onError: (e) => {
          submittingRef.current = false
          const code = shipperErrorCode(e)
          const msg = shipperErrorMessage(e, 'Chưa cập nhật được đơn, thử lại nhé.')
          if (code === 7011) {
            setAsk(null)
            setGeoPrompt({
              title: 'Ngoài bán kính cho phép (>500m)',
              message: msg,
            })
          } else if (code === 7012) {
            setAsk(null)
            const gpsMsg = inMap
              ? 'Hãy bật GPS trên điện thoại hoặc dùng "Tới Vườn ngay" / "Tới Khách ngay" trong Demo Fake GPS.'
              : 'Vui lòng bật quyền truy cập vị trí trên điện thoại, hoặc mở Bản đồ để dùng Demo Fake GPS.'
            setGeoPrompt({
              title: 'Không xác định được vị trí GPS',
              message: gpsMsg,
            })
          } else {
            setSubmitError(msg)
          }
        },
      },
    )
  }

  const cod = codToCollect(order)

  return (
    <View className="gap-2.5">
      {!hidePickupCode && !picked && !returning && <PickupCodeTag orderId={id} variant="shipper" />}

      {showQuickContact && (Boolean(contactPhone) || Boolean(dirUrl)) && (
        <View className="flex-row gap-2">
          {Boolean(contactPhone) && (
            <Button
              title={contactLabel}
              icon={Phone}
              variant="outline"
              onPress={() => void Linking.openURL(`tel:${contactPhone}`)}
              className="min-h-[42px] flex-1 px-3"
              textClassName="text-sm"
              lines={1}
            />
          )}
          {Boolean(dirUrl) && (
            <Button
              title="Chỉ đường"
              icon={Navigation}
              variant="outline"
              onPress={() => void Linking.openURL(dirUrl!)}
              className="min-h-[42px] flex-1 px-3"
              textClassName="text-sm"
              lines={1}
            />
          )}
        </View>
      )}

      {returning ? (
        <Button
          title="Đã trả hàng về vườn"
          icon={PackageCheck}
          onPress={() => setAsk('return_shop')}
          className="min-h-[48px] w-full px-3"
          textClassName="text-sm"
          lines={1}
        />
      ) : picked ? (
        <View className="gap-2">
          {cod > 0 && (
            <View className="rounded-xl bg-amber-50 px-3 py-1.5">
              <ConfirmCodNote cod={cod} />
            </View>
          )}
          <View className="flex-row gap-2">
            <Button
              title="Thất bại"
              variant="danger-outline"
              icon={CircleX}
              onPress={() => {
                setSubmitError(null)
                setAsk('fail')
              }}
              className="min-h-[48px] flex-1 px-2.5"
              textClassName="text-sm"
              lines={1}
            />
            <Button
              title="Giao thành công"
              icon={CircleCheck}
              onPress={() => {
                setSubmitError(null)
                setAsk('deliver')
              }}
              className="min-h-[48px] flex-1 px-2.5"
              textClassName="text-sm"
              lines={1}
            />
          </View>
        </View>
      ) : (
        <View className="flex-row gap-2">
          <Button
            title="Không lấy được"
            variant="danger-outline"
            onPress={() => {
              setSubmitError(null)
              setAsk('fail')
            }}
            className="min-h-[48px] flex-1 px-2.5"
            textClassName="text-sm"
            lines={1}
          />
          <Button
            title="Đã lấy hàng"
            icon={PackageCheck}
            onPress={() => {
              setSubmitError(null)
              setAsk('pickup')
            }}
            className="min-h-[48px] flex-1 px-2.5"
            textClassName="text-sm"
            lines={1}
          />
        </View>
      )}

      <DeliveryResultSheet
        visible={ask != null}
        orderId={id}
        failed={ask === 'fail'}
        codAmount={cod}
        paymentMethod={order.paymentMethod}
        stage={ask === 'return_shop' ? 'return_shop' : picked ? 'delivery' : 'pickup'}
        loading={act.isPending || preparing}
        error={submitError}
        onSubmit={(proof) => void run(proof)}
        onClose={() => {
          setSubmitError(null)
          setAsk(null)
        }}
      />

      <ConfirmDialog
        visible={geoPrompt != null}
        title={geoPrompt?.title ?? ''}
        message={geoPrompt?.message}
        confirmLabel={inMap ? 'Đã hiểu' : 'Mở bản đồ điều hướng'}
        cancelLabel="Đã hiểu"
        hideCancel={inMap}
        onConfirm={() => {
          setGeoPrompt(null)
          if (!inMap) router.push(`/shipper/tracking/${id}` as any)
        }}
        onCancel={() => setGeoPrompt(null)}
      />
    </View>
  )
}

function ConfirmCodNote({ cod }: { cod: number }) {
  return (
    <AppText weight="bold" className="text-center text-xs text-amber-800">
      Thu hộ tiền mặt từ khách: {money(cod)}
    </AppText>
  )
}

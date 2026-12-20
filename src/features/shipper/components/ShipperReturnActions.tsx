import { router } from 'expo-router'
import { CircleCheck, PackageCheck } from 'lucide-react-native'
import { useRef, useState } from 'react'
import { View } from 'react-native'
import { Button, ConfirmDialog } from '@/components/ui'
import type { ReturnRequestResponse } from '@/services/return.types'
import { useUiStore } from '@/stores'
import { useBroadcastState } from '../hooks/useBroadcastLocation'
import { useCurrentPosition } from '../hooks/useCurrentPosition'
import {
  useShipperDeliverReturn,
  useShipperFailReturn,
  useShipperPickupReturn,
} from '../hooks/useShipperReturns'
import { shipperErrorCode, shipperErrorMessage } from '../utils/shipperOrders'
import { ReturnActionSheet, type ReturnActionKind } from './ReturnActionSheet'

export interface ShipperReturnActionsProps {
  returnItem: ReturnRequestResponse
  /** Khi đang ở sẵn màn hình Bản đồ hoàn hàng thì ẩn nút "Mở bản đồ hoàn hàng" */
  inMap?: boolean
  onSuccess?: (action: ReturnActionKind) => void
}

/**
 * Bộ nút thao tác cho Shipper ở đơn hoàn trả (Đã lấy từ khách / Đã giao về Shop / Báo thất bại),
 * dùng chung giữa màn Chi tiết đơn hoàn trả và Bản đồ realtime.
 */
export function ShipperReturnActions({ returnItem, inMap = false, onSuccess }: ShipperReturnActionsProps) {
  const showToast = useUiStore((s) => s.showToast)
  const gps = useCurrentPosition()
  const pickupReturn = useShipperPickupReturn()
  const deliverReturn = useShipperDeliverReturn()
  const failReturn = useShipperFailReturn()
  const [ask, setAsk] = useState<ReturnActionKind | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [preparing, setPreparing] = useState(false)
  const submittingRef = useRef(false)
  const [geoPrompt, setGeoPrompt] = useState<{ title: string; message: string } | null>(null)

  const isShipping = returnItem.status === 'RETURN_SHIPPING'
  const isPickedUp = returnItem.status === 'RETURN_PICKED_UP'
  if ((!isShipping && !isPickedUp) || !returnItem.shipperId) return null

  const loading = pickupReturn.isPending || deliverReturn.isPending || failReturn.isPending || preparing

  const handleSubmit = async (payload: { note?: string; proofImageUrl?: string }) => {
    if (!ask || submittingRef.current) return
    submittingRef.current = true
    setPreparing(true)
    setSubmitError(null)
    const action = ask
    const id = returnItem.id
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
    const body = {
      ...payload,
      latitude: actionCoords?.latitude,
      longitude: actionCoords?.longitude,
    }

    const onDone = (msg: string) => {
      submittingRef.current = false
      setAsk(null)
      showToast(msg)
      onSuccess?.(action)
    }
    const onErr = (err: unknown) => {
      submittingRef.current = false
      const code = shipperErrorCode(err)
      const msg = shipperErrorMessage(err, 'Không thể cập nhật đơn hoàn trả, thử lại nhé.')
      if (code === 7011) {
        setAsk(null)
        setGeoPrompt({
          title: 'Ngoài bán kính cho phép (>500m)',
          message: msg,
        })
      } else if (code === 7012) {
        setAsk(null)
        setGeoPrompt({
          title: 'Không xác định được vị trí GPS',
          message: inMap
            ? 'Hãy bật GPS trên điện thoại hoặc dùng Demo Fake GPS trên bản đồ để đối soát.'
            : 'Vui lòng bật quyền truy cập vị trí trên điện thoại, hoặc mở Bản đồ hoàn hàng để dùng Demo Fake GPS.',
        })
      } else {
        setSubmitError(msg)
      }
    }

    if (action === 'pickup') {
      pickupReturn.mutate(
        { id, data: body },
        {
          onSuccess: () => onDone(`Đã lấy hàng hoàn #${id} từ khách. Giao về nhà vườn nhé!`),
          onError: onErr,
        },
      )
    } else if (action === 'deliver') {
      deliverReturn.mutate(
        { id, data: body },
        {
          onSuccess: () => onDone(`Đã bàn giao hàng hoàn #${id} về nhà vườn thành công!`),
          onError: onErr,
        },
      )
    } else {
      failReturn.mutate(
        { id, data: body },
        {
          onSuccess: () =>
            onDone(
              isPickedUp
                ? `Đã báo giao về nhà vườn thất bại đơn hoàn #${id}.`
                : `Đã báo không lấy được hàng hoàn #${id}.`,
            ),
          onError: onErr,
        },
      )
    }
  }

  return (
    <>
      <View className="flex-row gap-2">
        <Button
          title={isPickedUp ? 'Thất bại' : 'Không lấy được'}
          variant="danger-outline"
          onPress={() => {
            setSubmitError(null)
            setAsk('fail')
          }}
          className="min-h-[48px] flex-1 px-2.5"
          textClassName="text-sm"
          lines={1}
        />
        {isPickedUp ? (
          <Button
            title="Đã giao vườn"
            icon={CircleCheck}
            onPress={() => {
              setSubmitError(null)
              setAsk('deliver')
            }}
            className="min-h-[48px] flex-1 px-2.5"
            textClassName="text-sm"
            lines={1}
          />
        ) : (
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
        )}
      </View>

      <ReturnActionSheet
        visible={ask !== null}
        returnId={returnItem.id}
        action={ask}
        isPickedUp={isPickedUp}
        loading={loading}
        error={submitError}
        onSubmit={(payload) => void handleSubmit(payload)}
        onClose={() => {
          setSubmitError(null)
          setAsk(null)
        }}
      />

      <ConfirmDialog
        visible={geoPrompt != null}
        title={geoPrompt?.title ?? ''}
        message={geoPrompt?.message}
        confirmLabel={inMap ? 'Đã hiểu' : 'Mở bản đồ hoàn hàng'}
        cancelLabel="Đã hiểu"
        hideCancel={inMap}
        onConfirm={() => {
          setGeoPrompt(null)
          if (!inMap) router.push({ pathname: '/shipper/return-tracking/[id]' as any, params: { id: String(returnItem.id) } })
        }}
        onCancel={() => setGeoPrompt(null)}
      />
    </>
  )
}


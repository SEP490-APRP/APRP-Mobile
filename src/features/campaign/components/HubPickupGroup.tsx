import { AlertTriangle, ChevronDown, ChevronUp, Map as MapIcon, Navigation, PackageCheck, Phone, Truck, Undo2, Warehouse } from 'lucide-react-native'
import { useState } from 'react'
import { ActivityIndicator, Linking, Pressable, View } from 'react-native'
import { AppText, Button, ConfirmDialog } from '@/components/ui'
import { shipperErrorCode, shipperErrorMessage } from '@/features/shipper'
import type { HubTripBox, PreOrderResponse } from '@/services'
import { useUiStore } from '@/stores'
import { colors } from '@/theme/colors'
import { getErrorMessage } from '@/utils/errors'
import { useShipperPreOrderAction } from '../hooks/useCampaignQueries'
import { directionsUrl, formatCrateBreakdown, formatVnd, hubConfirmText } from '../utils/campaignFormat'
import { crateTotals, isBoxFull } from '../utils/crates'
import type { HubGroup } from '../utils/hubRun'
import { CrateSheet } from './CrateSheet'
import { IssuePhotoSheet } from './IssuePhotoSheet'
import { ShipperPreOrderCard } from './ShipperPreOrderCard'

/** Thùng shipper đã kiểm, theo mã đơn; giữ ở màn hình để đóng màn kiểm không mất */
export type CrateTicks = Record<number, number[]>

const HUB_GEOFENCE_METERS = 500

/** Đơn đã nhận ở cùng một hub: kiểm đủ thùng của đơn nào thì đơn đó được lấy đi giao, hoặc bỏ nhận */
export function HubPickupGroup({
  hub,
  ticks,
  onTick,
  compact = false,
  onOpenMap,
  onPickedUp,
  onGeofenceError,
  actionCoords,
  distanceMeters,
}: {
  hub: HubGroup
  ticks: CrateTicks
  onTick: (orderId: number, crates: number[]) => void
  compact?: boolean
  onOpenMap?: () => void
  onPickedUp?: (pickedOrders: PreOrderResponse[]) => void
  onGeofenceError?: (error: unknown) => void
  actionCoords?: { latitude: number; longitude: number } | null
  distanceMeters?: number | null
}) {
  const { pickup, release, rejectAtHub } = useShipperPreOrderAction()
  const showToast = useUiStore((s) => s.showToast)
  const [open, setOpen] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [geoBlocked, setGeoBlocked] = useState(false)
  const [showCompactOrders, setShowCompactOrders] = useState(false)
  const [rejectOrder, setRejectOrder] = useState<PreOrderResponse | null>(null)
  const [dropOrder, setDropOrder] = useState<PreOrderResponse | null>(null)

  const info = hub.orders[0]
  if (!info) return null
  const waiting = (o: PreOrderResponse) => o.hubId != null && !o.hubReceivedAt
  const boxes: HubTripBox[] = hub.orders
    .filter((o) => !waiting(o))
    .map((o) => ({
      orderId: o.preOrderId,
      code: o.code,
      recipientName: o.recipientName,
      hubName: o.hubName,
      crateKg: o.crateKg,
      crates: o.crateQuantity,
      crateWeights: o.crateWeights,
      loaded: ticks[o.preOrderId] ?? [],
      qrCode: o.qrCode,
    }))
  const full = boxes.filter(isBoxFull)
  const { done, total } = crateTotals(boxes)
  const way = directionsUrl(info.hubLatitude, info.hubLongitude, info.hubAddress)
  const atHub = distanceMeters != null && distanceMeters <= HUB_GEOFENCE_METERS

  // Lấy lần lượt từng đơn đã đủ thùng; lỗi thì giữ nguyên CrateSheet và báo ngay bên trong (tránh xung đột 2 Modal trên iOS)
  const start = async () => {
    setSending(true)
    setError(null)
    setGeoBlocked(false)
    try {
      const updated: PreOrderResponse[] = []
      for (const b of full) {
        updated.push(
          await pickup.mutateAsync({
            id: b.orderId,
            crates: b.loaded,
            latitude: actionCoords?.latitude,
            longitude: actionCoords?.longitude,
          }),
        )
      }
      showToast(`Đã lấy ${full.length} đơn, bắt đầu giao.`)
      setOpen(false)
      onPickedUp?.(updated)
    } catch (e) {
      const code = shipperErrorCode(e)
      if (code === 7011 || code === 7012) {
        setGeoBlocked(true)
        setError(
          code === 7012
            ? 'Chưa xác định được vị trí GPS để lấy hàng tại Hub. Hãy bật GPS hoặc mở Bản đồ dùng Demo Fake GPS.'
            : shipperErrorMessage(e, 'Bạn đang ở ngoài bán kính 500m quanh Hub.'),
        )
      } else {
        setError(getErrorMessage(e, 'Chưa lấy hàng được.'))
      }
    } finally {
      setSending(false)
    }
  }

  const drop = (o: PreOrderResponse) => setDropOrder(o)

  return (
    <View className="gap-2">
      {compact ? (
        <View className="gap-2">
          {boxes.length > 0 ? (
            <>
              {atHub ? (
                <View className="rounded-xl border border-leaf-200 bg-leaf-50 px-3 py-2">
                  <AppText weight="bold" className="text-xs text-leaf-800">
                    ✓ Đã tới {info.hubName ?? hub.name} (~{distanceMeters}m) — kiểm đủ thùng để nhận hàng.
                  </AppText>
                </View>
              ) : (
                <View className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2">
                  <AppText weight="semibold" className="text-xs leading-snug text-amber-900">
                    {distanceMeters == null
                      ? `Chưa có vị trí GPS. Hãy bật GPS hoặc chạy tới ${info.hubName ?? hub.name} (≤ ${HUB_GEOFENCE_METERS}m) ở bảng điều khiển bên dưới để mở kiểm & lấy hàng.`
                      : `Hiện cách ${info.hubName ?? hub.name} ~${distanceMeters}m. Cần đến gần Hub (≤ ${HUB_GEOFENCE_METERS}m) mới được kiểm & lấy hàng.`}
                  </AppText>
                </View>
              )}
              <Button
                title={
                  atHub
                    ? `Kiểm & lấy hàng · ${done}/${total} thùng`
                    : distanceMeters == null
                      ? `Chưa có GPS · Cần tới Hub (≤ ${HUB_GEOFENCE_METERS}m)`
                      : `Cách Hub ~${distanceMeters}m · Tới Hub để lấy hàng`
                }
                icon={PackageCheck}
                lines={1}
                disabled={!atHub}
                className="min-h-[46px]"
                onPress={() => {
                  setError(null)
                  setGeoBlocked(false)
                  setOpen(true)
                }}
              />
            </>
          ) : (
            <View className="rounded-xl bg-amber-50 px-3 py-2">
              <AppText weight="bold" className="text-xs text-amber-800">
                Hub đang kiểm lại {hub.orders.length} đơn trước khi bạn lấy hàng.
              </AppText>
            </View>
          )}

          <Pressable
            onPress={() => setShowCompactOrders((x) => !x)}
            className="flex-row items-center justify-between rounded-xl border border-line bg-paper px-3 py-2 active:bg-slate-100"
          >
            <AppText weight="bold" className="text-xs text-ink">
              Chi tiết {hub.orders.length} đơn chờ lấy tại hub
            </AppText>
            {showCompactOrders ? <ChevronUp size={16} color={colors.inkMuted} /> : <ChevronDown size={16} color={colors.inkMuted} />}
          </Pressable>

          {showCompactOrders && (
            <View className="gap-2">
              {hub.orders.map((o) => (
                <View key={o.preOrderId} className="gap-2 rounded-2xl border border-line bg-white p-3">
                  <View className="flex-row items-start justify-between gap-2">
                    <View className="min-w-0 flex-1 gap-0.5">
                      <AppText weight="extrabold" numberOfLines={1} className="text-sm">
                        {o.code} · {o.recipientName}
                      </AppText>
                      <AppText numberOfLines={1} className="text-xs text-ink-muted">
                        {formatCrateBreakdown(o)} ({o.totalKg} kg) · Thu hộ {formatVnd(o.remainingAmount)}
                      </AppText>
                    </View>
                  </View>
                  {waiting(o) ? (
                    <AppText weight="bold" className="text-[11px] text-amber-700">
                      Hub đang kiểm lại{o.hubIssueNote ? `: ${o.hubIssueNote}` : ''}
                    </AppText>
                  ) : null}
                  <View className="flex-row gap-2">
                    {!waiting(o) && (
                      <Pressable
                        disabled={release.isPending || rejectAtHub.isPending}
                        onPress={() => setRejectOrder(o)}
                        accessibilityRole="button"
                        className="h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50/70 px-2.5 active:bg-amber-100"
                      >
                        <AlertTriangle size={14} color="#b45309" />
                        <AppText weight="bold" numberOfLines={1} className="text-xs text-amber-800">
                          Báo hàng lỗi
                        </AppText>
                      </Pressable>
                    )}
                    <Pressable
                      onPress={() => drop(o)}
                      disabled={release.isPending || rejectAtHub.isPending}
                      accessibilityRole="button"
                      className="h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border border-line-strong bg-white px-2.5 active:bg-paper"
                    >
                      {release.isPending && release.variables === o.preOrderId ? (
                        <ActivityIndicator size="small" color={colors.inkMuted} />
                      ) : (
                        <Undo2 size={14} color={colors.inkMuted} />
                      )}
                      <AppText weight="bold" numberOfLines={1} className="text-xs text-ink-muted">
                        Bỏ nhận
                      </AppText>
                    </Pressable>
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>
      ) : (
        <>
          <View className="gap-3 rounded-panel border border-leaf-200 bg-leaf-50 p-4">
            <View className="flex-row items-start gap-2">
              <Warehouse size={18} color={colors.leaf700} />
              <View className="min-w-0 flex-1">
                <AppText weight="extrabold" className="text-base text-leaf-800">
                  {info.hubName ? `Hub ${info.hubName.replace(/^hub\s+/i, '')}` : hub.name}
                </AppText>
                {!!hub.address && <AppText className="text-xs text-ink-muted">{hub.address}</AppText>}
                {(!!info.hubOpenHours || !!info.hubPhone) && (
                  <AppText className="text-xs text-ink-subtle">{[info.hubOpenHours, info.hubPhone].filter(Boolean).join(' · ')}</AppText>
                )}
              </View>
              {way && <IconLink icon={Navigation} label="Đường tới hub" url={way} />}
              {!!info.hubPhone && <IconLink icon={Phone} label="Gọi hub" url={`tel:${info.hubPhone}`} />}
            </View>
            {distanceMeters != null && boxes.length > 0 && (
              <AppText className="text-[11px] font-semibold text-ink-muted">
                Hiện cách {info.hubName ?? hub.name} ~{distanceMeters}m (yêu cầu ≤ 500m để lấy hàng)
              </AppText>
            )}
            {boxes.length > 0 && (
              atHub || !onOpenMap ? (
                <Button
                  title="Lấy hàng"
                  icon={PackageCheck}
                  lines={1}
                  disabled={!atHub}
                  className="min-h-[46px] rounded-xl px-3"
                  textClassName="text-sm"
                  onPress={() => {
                    setError(null)
                    setGeoBlocked(false)
                    setOpen(true)
                  }}
                />
              ) : (
                <Button
                  title="Đi tới Hub & lấy hàng trên bản đồ"
                  icon={MapIcon}
                  lines={1}
                  className="min-h-[46px] rounded-xl px-3"
                  textClassName="text-sm"
                  onPress={onOpenMap}
                />
              )
            )}
          </View>

          {hub.orders.map((o) => (
            <ShipperPreOrderCard
              key={o.preOrderId}
              o={o}
              hideHub
              onOpenMap={onOpenMap}
              action={
                <View className="gap-1.5">
                  {waiting(o) ? (
                    <View className="rounded-xl bg-amber-50 px-3 py-2">
                      <AppText weight="bold" className="text-xs text-amber-700">
                        Hub đang kiểm lại đơn này{o.hubIssueNote ? `: ${o.hubIssueNote}` : ''}
                      </AppText>
                    </View>
                  ) : (
                    !!hubConfirmText(o) && (
                      <AppText weight="bold" className="text-xs text-leaf-700">
                        ✓ {hubConfirmText(o)}
                      </AppText>
                    )
                  )}
                  <View className="flex-row gap-2">
                    {!waiting(o) && (
                      <Pressable
                        disabled={release.isPending || rejectAtHub.isPending}
                        onPress={() => setRejectOrder(o)}
                        accessibilityRole="button"
                        className="h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50/70 px-3 active:bg-amber-100"
                      >
                        <AlertTriangle size={15} color="#b45309" />
                        <AppText weight="bold" numberOfLines={1} className="text-[13px] text-amber-800">
                          Báo hàng lỗi
                        </AppText>
                      </Pressable>
                    )}
                    <Pressable
                      onPress={() => drop(o)}
                      disabled={release.isPending || rejectAtHub.isPending}
                      accessibilityRole="button"
                      className="h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border border-line-strong bg-white px-3 active:bg-paper"
                    >
                      {release.isPending && release.variables === o.preOrderId ? (
                        <ActivityIndicator size="small" color={colors.inkMuted} />
                      ) : (
                        <Undo2 size={15} color={colors.inkMuted} />
                      )}
                      <AppText weight="bold" numberOfLines={1} className="text-[13px] text-ink-muted">
                        Bỏ nhận
                      </AppText>
                    </Pressable>
                  </View>
                </View>
              }
            />
          ))}
        </>
      )}

      {open && boxes.length > 0 && (
        <CrateSheet
          title={`Lấy hàng tại ${info.hubName ?? hub.name}`}
          subtitle={hub.address}
          word="lấy"
          boxes={boxes}
          line={(b) => hub.orders.find((o) => o.preOrderId === b.orderId)?.shippingAddress ?? ''}
          saving={sending}
          error={error}
          errorAction={
            geoBlocked ? (
              <Button
                title={onOpenMap ? 'Mở bản đồ lộ trình' : 'Đóng để dùng Fake GPS'}
                variant="outline"
                icon={MapIcon}
                lines={1}
                className="min-h-[40px] px-3"
                textClassName="text-xs"
                onPress={() => {
                  setOpen(false)
                  setGeoBlocked(false)
                  if (onOpenMap) setTimeout(onOpenMap, 280)
                }}
              />
            ) : undefined
          }
          onSet={(b, loaded) => onTick(b.orderId, loaded)}
          onClose={() => {
            setOpen(false)
            setGeoBlocked(false)
          }}
          action={
            <Button
              title={full.length ? `Bắt đầu giao ${full.length} đơn` : 'Kiểm đủ thùng để giao'}
              icon={Truck}
              disabled={!full.length}
              loading={sending}
              onPress={() => void start()}
            />
          }
        />
      )}

      <IssuePhotoSheet
        visible={!!rejectOrder}
        title={rejectOrder ? `Báo hàng không hợp lệ · ${rejectOrder.code}` : 'Báo hàng không hợp lệ'}
        description="Chụp ảnh thùng hàng bị hư/thiếu ngay lúc nhận tại hub để xác minh. Bạn sẽ được gỡ ký quỹ và không chịu trách nhiệm bồi thường."
        noteLabel="Lý do từ chối nhận hàng *"
        notePlaceholder="VD: Thùng bị rách, rau củ dập nát không thể giao cho khách..."
        submitLabel="Xác nhận từ chối nhận"
        photoRequired
        busy={rejectAtHub.isPending}
        onClose={() => setRejectOrder(null)}
        onSubmit={(reason, photoUrl) => {
          if (!rejectOrder) return
          rejectAtHub.mutate(
            {
              id: rejectOrder.preOrderId,
              reason,
              photoUrl,
              latitude: actionCoords?.latitude,
              longitude: actionCoords?.longitude,
            },
            {
              onSuccess: () => {
                setRejectOrder(null)
                showToast('Đã báo hàng không hợp lệ tại hub và gỡ ký quỹ cho bạn.')
              },
              onError: (e) => {
                const code = shipperErrorCode(e)
                setRejectOrder(null)
                if ((code === 7011 || code === 7012) && onGeofenceError) {
                  setTimeout(() => onGeofenceError(e), 280)
                } else {
                  showToast(getErrorMessage(e, 'Không gửi được báo cáo.'))
                }
              },
            },
          )
        }}
      />

      <ConfirmDialog
        visible={!!dropOrder}
        title={dropOrder ? `Bỏ nhận đơn ${dropOrder.code}?` : ''}
        message="Đơn trở lại hub cho tài xế khác và bạn được gỡ ký quỹ."
        confirmLabel="Bỏ nhận"
        cancelLabel="Thôi"
        destructive
        loading={release.isPending}
        onConfirm={() => {
          if (!dropOrder) return
          release.mutate(dropOrder.preOrderId, {
            onSuccess: () => {
              setDropOrder(null)
              showToast('Đã bỏ nhận đơn và gỡ ký quỹ.')
            },
            onError: (e) => {
              setDropOrder(null)
              showToast(getErrorMessage(e, 'Chưa bỏ nhận được.'))
            },
          })
        }}
        onCancel={() => setDropOrder(null)}
      />
    </View>
  )
}

function IconLink({ icon: Icon, label, url }: { icon: typeof Phone; label: string; url: string }) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={label}
      onPress={() => void Linking.openURL(url)}
      className="h-10 w-10 items-center justify-center rounded-xl border border-leaf-200 bg-white active:bg-leaf-100"
    >
      <Icon size={16} color={colors.leaf700} />
    </Pressable>
  )
}

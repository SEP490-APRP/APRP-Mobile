import { router } from 'expo-router'
import { Image } from 'expo-image'
import { AlertTriangle, CalendarClock, Check, CheckCircle2, Map, Navigation, PackageCheck, Phone, Undo2 } from 'lucide-react-native'
import { useEffect, useState, type ReactNode } from 'react'
import { Pressable, View } from 'react-native'
import { AppText, Button, ConfirmDialog } from '@/components/ui'
import {
  isExecutingHubTrip,
  isHubTripTooEarly,
  shipperErrorCode,
  shipperErrorMessage,
  useActiveOrders,
  useBroadcastState,
  useCurrentPosition,
  useShipperMyReturns,
} from '@/features/shipper'
import { haversineMeters } from '@/features/tracking/utils/routeResample'
import type { HubTrip } from '@/services'
import { useUiStore } from '@/stores'
import { colors } from '@/theme/colors'
import { getErrorMessage } from '@/utils/errors'
import { useArriveSite, useArriveStop, useHubTripAction, useLoadBoxes, useMyHubTrips, useMyShipperPreOrders, useReportTripShortage, useStartTrip } from '../hooks/useCampaignQueries'
import { directionsUrl, fmtDate, fmtDateTime, formatKg, formatVnd, safeCallPhone, safeOpenUrl } from '../utils/campaignFormat'
import { boxesLeft } from '../utils/crates'
import { Notice, Pill } from './CampaignBits'
import { CrateSheet } from './CrateSheet'
import { IssuePhotoSheet } from './IssuePhotoSheet'
import { PhotoConfirm } from './PhotoConfirm'

const STATUS: Record<string, { label: string; tone: 'amber' | 'leaf' | 'blue' | 'gray' }> = {
  OPEN: { label: 'Đang chờ tài xế', tone: 'amber' },
  ACCEPTED: { label: 'Đã nhận lịch', tone: 'leaf' },
  ARRIVED_AT_SITE: { label: 'Đã tới điểm tập kết', tone: 'blue' },
  IN_TRANSIT: { label: 'Đang chở ra hub', tone: 'blue' },
  DELIVERED: { label: 'Đã giao tới hub', tone: 'leaf' },
  CANCELLED: { label: 'Đã huỷ', tone: 'gray' },
}

type Kind = 'accept' | 'decline' | 'release'

/** 4 chặng của một chuyến đã nhận; số = số chặng đã xong */
const STEPS = ['Nhận', 'Điểm gom', 'Bốc hàng', 'Tới hub']
const STEP_AT: Record<string, number> = { ACCEPTED: 1, ARRIVED_AT_SITE: 2, IN_TRANSIT: 3, DELIVERED: 4 }

/** Chuyến chở hàng chiến dịch từ điểm tập kết ra hub: nhận lịch, check-in điểm tập kết, bốc hàng, giao tới hub */
export function HubTripCard({ t, gpsPosition }: { t: HubTrip; gpsPosition?: { latitude: number; longitude: number } | null }) {
  const act = useHubTripAction()
  const arriveSite = useArriveSite()
  const start = useStartTrip()
  const arrive = useArriveStop()
  const load = useLoadBoxes(t.tripId)
  const reportShortage = useReportTripShortage()
  const activeOrders = useActiveOrders()
  const myReturns = useShipperMyReturns()
  const hubTrips = useMyHubTrips()
  const campaignOrders = useMyShipperPreOrders()
  const fallbackGps = useCurrentPosition(gpsPosition === undefined)
  const resolvedGps = gpsPosition !== undefined ? gpsPosition : fallbackGps.position
  const fakeScope = useBroadcastState((s) => s.fakeScope)
  const fakeCoords = useBroadcastState((s) => s.fakeCoords)
  const clearFakeGps = useBroadcastState((s) => s.clearFakeGps)
  const [checking, setChecking] = useState(false)
  const [shortageOpen, setShortageOpen] = useState(false)
  const [acceptConfirmOpen, setAcceptConfirmOpen] = useState(false)
  const [releaseConfirmOpen, setReleaseConfirmOpen] = useState(false)
  const [completedInfo, setCompletedInfo] = useState<{ tripNo: number; stopCount: number } | null>(null)
  const [geoPrompt, setGeoPrompt] = useState<{ title: string; message: string } | null>(null)
  const showToast = useUiStore((s) => s.showToast)
  const [pending, setPending] = useState<Kind | null>(null)
  const st = STATUS[t.status] ?? STATUS.OPEN

  const isFakeForThisTrip = fakeScope?.kind === 'trip' && fakeScope.id === t.tripId && fakeCoords != null
  const actionCoords = isFakeForThisTrip ? fakeCoords : resolvedGps

  useEffect(() => {
    if ((t.status === 'DELIVERED' || t.status === 'CANCELLED') && fakeScope?.kind === 'trip' && fakeScope.id === t.tripId) {
      clearFakeGps()
    }
  }, [t.status, t.tripId, fakeScope, clearFakeGps])
  const siteDistanceMeters =
    actionCoords && t.collectionSiteLatitude != null && t.collectionSiteLongitude != null
      ? Math.round(
          haversineMeters(
            { lat: actionCoords.latitude, lng: actionCoords.longitude },
            { lat: Number(t.collectionSiteLatitude), lng: Number(t.collectionSiteLongitude) },
          ),
        )
      : null

  const tripTooEarly = isHubTripTooEarly(t.pickupDate)
  const tripDateKey = t.pickupDate ? String(t.pickupDate).slice(0, 10) : null
  const hasOtherOrder = (activeOrders.data?.length ?? 0) > 0
  const hasOtherReturn = (myReturns.data ?? []).some((r) => r.status === 'RETURN_SHIPPING' || r.status === 'RETURN_PICKED_UP')
  const hasOtherPreOrder = (campaignOrders.data ?? []).some((o) => o.status === 'READY' || o.status === 'SHIPPING')
  const hasOtherTripConflict = (hubTrips.data ?? []).some(
    (m) =>
      m.tripId !== t.tripId &&
      m.status !== 'DELIVERED' &&
      m.status !== 'CANCELLED' &&
      (isExecutingHubTrip(m) || !tripDateKey || !m.pickupDate || String(m.pickupDate).slice(0, 10) === tripDateKey),
  )
  const tripBusyReason = hasOtherTripConflict
    ? 'Bạn đã có chuyến xe khác trùng ngày hoặc đang thực thi.'
    : !tripTooEarly
      ? hasOtherOrder
        ? 'Đang giao đơn thường — hoàn tất mới nhận được chuyến chạy hôm nay.'
        : hasOtherReturn
          ? 'Đang xử lý đơn hoàn trả — hoàn tất mới nhận được chuyến chạy hôm nay.'
          : hasOtherPreOrder
            ? 'Đang giữ đơn chiến dịch tại hub — hoàn tất mới nhận được chuyến chạy hôm nay.'
            : null
      : null

  const handleTripError = (e: unknown, fallback: string) => {
    const code = shipperErrorCode(e)
    const msg = shipperErrorMessage(e, fallback)
    if (code === 7011) {
      setGeoPrompt({ title: 'Ngoài bán kính cho phép (>500m)', message: msg })
    } else if (code === 7012) {
      setGeoPrompt({
        title: 'Không xác định được vị trí GPS',
        message: 'Hãy bật GPS trên điện thoại hoặc mở "Xem bản đồ tuyến" để dùng Demo Fake GPS tới điểm trước khi xác nhận.',
      })
    } else {
      showToast(msg)
    }
  }

  const run = async (kind: Kind, done: string) => {
    setPending(kind)
    try {
      await act.mutateAsync({ id: t.tripId, kind })
      if (kind === 'release' && fakeScope?.kind === 'trip' && fakeScope.id === t.tripId) {
        clearFakeGps()
      }
      showToast(done)
    } catch (e) {
      showToast(getErrorMessage(e, 'Thao tác chưa thành công.'))
    } finally {
      setPending(null)
    }
  }
  const accept = () => void run('accept', 'Đã nhận chuyến. CapNong sẽ báo khi chốt sau khi cân hàng.')

  // Chuyến đã bấm không nhận: thu gọn một khối, vẫn nhận lại được
  if (t.declined) {
    return (
      <View className="gap-2 rounded-panel border border-dashed border-line bg-white p-4">
        <AppText weight="bold" className="text-sm text-ink-muted">
          Bạn không nhận · Xe {t.tripNo} · {formatKg(t.totalKg)} · {formatVnd(t.netAmount)}
        </AppText>
        <AppText className="text-xs text-ink-subtle">{t.stops.map((s) => s.hubName).join(', ')}</AppText>
        <Button
          title={tripBusyReason ? 'Đang bận nhiệm vụ khác' : 'Nhận lại'}
          variant="outline"
          icon={CheckCircle2}
          className="min-h-[46px]"
          textClassName="text-sm"
          disabled={Boolean(tripBusyReason)}
          loading={pending === 'accept'}
          onPress={() => setAcceptConfirmOpen(true)}
        />
      </View>
    )
  }

  // Hàng chỉ rời điểm tập kết từ ngày cần xe (ngày kết thúc mở điểm tập kết)
  const tooEarly = isHubTripTooEarly(t.pickupDate)

  const left = boxesLeft(t)
  const canArriveSite = t.status === 'ACCEPTED' && t.confirmed && !tooEarly
  const canLoad = t.status === 'ARRIVED_AT_SITE' && t.confirmed && !tooEarly
  const canRelease = t.status === 'ACCEPTED' && (!t.confirmed || tooEarly) && !t.shortageReportedAt && (t.boxLoaded ?? 0) === 0
  const shortageLocked = Boolean(t.shortageReportedAt)
  const step = STEP_AT[t.status]
  const openCrates = () => {
    load.reset()
    setChecking(true)
  }

  let actions: ReactNode = null
  if (t.status === 'OPEN') {
    actions = (
      <View className="gap-2">
        {tripBusyReason && <Notice tone="amber">{tripBusyReason}</Notice>}
        <View className="flex-row gap-2.5">
          <View className="flex-1">
            <Button
              title="Không nhận"
              variant="outline"
              lines={1}
              disabled={pending !== null}
              loading={pending === 'decline'}
              onPress={() => void run('decline', 'Đã bỏ qua chuyến này. Bạn vẫn nhận lại được nếu chưa ai nhận.')}
              className="min-h-[46px] border-line-strong bg-white px-3 active:bg-paper"
              textClassName="text-sm text-ink-muted"
            />
          </View>
          <View className="flex-1">
            <Button
              title={tripBusyReason ? 'Đang bận' : 'Nhận chuyến'}
              icon={CheckCircle2}
              lines={1}
              disabled={Boolean(tripBusyReason) || pending !== null}
              loading={pending === 'accept'}
              onPress={() => setAcceptConfirmOpen(true)}
              className="min-h-[46px] px-3"
              textClassName="text-sm"
            />
          </View>
        </View>
      </View>
    )
  } else if (t.status === 'ACCEPTED') {
    actions = (
      <View className="gap-2">
        {!canArriveSite && (
          <Notice>
            {tooEarly
              ? `Lấy hàng từ ngày ${fmtDate(t.pickupDate!)}. Trước ngày chạy bạn vẫn có thể nhận giao các đơn thường khác.`
              : 'Chờ CapNong chốt xe sau khi cân hàng tại điểm tập kết.'}
          </Notice>
        )}
        {canArriveSite && (
          <>
            <Notice tone="blue">
              Đã chốt lịch chạy hôm nay. Khi tới điểm tập kết (trong bán kính 500m), bấm xác nhận bên dưới để mở kiểm thùng & bốc hàng.
              {siteDistanceMeters != null ? ` (Hiện cách điểm tập kết ~${siteDistanceMeters}m)` : ''}
            </Notice>
            <Button
              title="Xác nhận đã tới điểm tập kết"
              icon={Map}
              loading={arriveSite.isPending}
              onPress={() =>
                arriveSite.mutate(
                  { id: t.tripId, latitude: actionCoords?.latitude, longitude: actionCoords?.longitude },
                  {
                    onSuccess: () => showToast('Đã check-in tới điểm tập kết. Bạn có thể bốc hàng lên xe.'),
                    onError: (e) => handleTripError(e, 'Chưa xác nhận được tới điểm tập kết.'),
                  },
                )
              }
            />
          </>
        )}
        {canRelease ? (
          <Button
            title="Trả lịch chuyến"
            variant="outline"
            icon={Undo2}
            lines={1}
            loading={pending === 'release'}
            onPress={() => setReleaseConfirmOpen(true)}
            className="min-h-[46px] border-leaf-700/45 bg-leaf-50/70 active:bg-leaf-100"
            textClassName="text-sm"
          />
        ) : (
          <Notice tone="amber">
            Đã chốt lịch chạy hôm nay — không thể tự trả chuyến. Nếu gặp sự cố bất khả kháng, vui lòng liên hệ Admin điều phối.
          </Notice>
        )}
      </View>
    )
  } else if (t.status === 'ARRIVED_AT_SITE') {
    actions = (
      <View className="gap-2">
        {shortageLocked ? (
          <Notice tone="amber">Đang chờ Admin xử lý báo thiếu hàng trước khi tiếp tục bốc hàng hoặc xuất phát.</Notice>
        ) : (
          <>
            {canLoad && left > 0 && (
              <Button title={`Nhận hàng (${t.boxLoaded ?? 0}/${t.boxTotal ?? 0} thùng)`} icon={PackageCheck} onPress={openCrates} />
            )}
            {canLoad && left === 0 && (
              <>
                {(t.boxTotal ?? 0) > 0 && (
                  <Pressable accessibilityRole="button" onPress={openCrates} className="py-1">
                    <AppText weight="bold" className="text-xs text-leaf-700 underline">
                      Đã nhận đủ {t.boxTotal} thùng · Xem lại hàng
                    </AppText>
                  </Pressable>
                )}
                <PhotoConfirm
                  key={`start-${t.tripId}`}
                  subtitle="Chụp thùng hàng đã bốc lên xe"
                  captureLabel="Chụp ảnh hàng trên xe"
                  confirmLabel="Chạy ra hub"
                  busy={start.isPending}
                  onConfirm={(photoUrl) =>
                    start.mutate(
                      {
                        id: t.tripId,
                        photoUrl,
                        latitude: actionCoords?.latitude,
                        longitude: actionCoords?.longitude,
                      },
                      {
                        onSuccess: () => showToast('Đã ghi nhận lấy hàng, chúc bạn chạy an toàn.'),
                        onError: (e) => handleTripError(e, 'Thao tác chưa thành công.'),
                      },
                    )
                  }
                />
              </>
            )}
          </>
        )}
      </View>
    )
  } else if (t.status === 'IN_TRANSIT') {
    actions = (
      <Notice>
        Đã giao {t.stops.filter((s) => s.arrivedAt).length}/{t.stops.length} hub. Sau khi hoàn tất giao các Hub, tiền cước sẽ tự cộng vào ví khi Hub kiểm nhận đủ hàng.
      </Notice>
    )
  } else if (t.status === 'DELIVERED') {
    actions = (
      <Notice tone="leaf">
        {t.paidAt
          ? `Chuyến xe đã hoàn tất và đã cộng ${formatVnd(t.netAmount)} tiền cước vào ví.`
          : 'Đã giao đủ hàng tới tất cả Hub. Bạn đã rảnh nhận đơn khác; tiền cước sẽ tự cộng vào ví sau khi Hub kiểm nhận xong.'}
      </Notice>
    )
  } else if (t.status === 'CANCELLED') {
    actions = <Notice>Chuyến xe đã bị huỷ.</Notice>
  }

  return (
    <View className="overflow-hidden rounded-panel border border-line bg-white">
      <View className="flex-row items-start justify-between gap-3 bg-leaf-700 p-4">
        <View className="min-w-0 flex-1 gap-0.5">
          <AppText className="text-xs leading-snug text-white/75">
            {t.campaignTitle}
          </AppText>
          <AppText weight="extrabold" className="text-2xl text-white">
            Xe {t.tripNo}
          </AppText>
          <View className="flex-row items-center gap-1.5">
            <CalendarClock size={14} color={colors.sun300} />
            <AppText weight="bold" className="text-sm text-white">
              Cần xe ngày {t.pickupDate ? fmtDate(t.pickupDate) : 'chưa rõ'}
            </AppText>
          </View>
        </View>
        <Pill tone={st.tone} text={st.label} />
      </View>

      {/* 3 con số tài xế cần để quyết định */}
      <View className="flex-row border-b border-line">
        <View className="flex-[1.5] px-4 py-3">
          <AppText className="text-xs text-ink-subtle">{t.paidAt ? 'Bạn đã nhận' : 'Bạn nhận'}</AppText>
          <AppText weight="extrabold" className="text-xl text-leaf-700">
            {formatVnd(t.netAmount)}
          </AppText>
          <AppText className="text-xs text-ink-subtle">
            {t.serviceFeeRate > 0 ? `Cước ${formatVnd(t.feeAmount)}, phí ${Math.round(t.serviceFeeRate * 100)}%` : 'Đủ cước theo bảng giá'}
          </AppText>
        </View>
        <View className="flex-1 border-l border-line px-3 py-3">
          <AppText className="text-xs text-ink-subtle">Chở</AppText>
          <AppText weight="extrabold" className="text-base">
            {formatKg(t.totalKg)}
          </AppText>
        </View>
        <View className="flex-1 border-l border-line px-3 py-3">
          <AppText className="text-xs text-ink-subtle">Đường</AppText>
          <AppText weight="extrabold" className="text-base">
            {t.routeKm != null ? `${Math.round(t.routeKm)} km` : '—'}
          </AppText>
        </View>
      </View>

      {((t.depositAmount ?? 0) > 0 || (t.penaltyAmount ?? 0) > 0) && (
        <View
          className={`flex-row flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2 ${
            t.depositReleasedAt ? 'bg-emerald-50' : (t.depositAmount ?? 0) > 0 ? 'bg-amber-50' : 'bg-rose-50'
          }`}
        >
          {(t.depositAmount ?? 0) > 0 && (
            <AppText
              weight="bold"
              className={`text-xs ${t.depositReleasedAt ? 'text-emerald-800' : 'text-amber-900'}`}
            >
              {t.depositReleasedAt
                ? `Đã hoàn ký quỹ ${formatVnd((t.depositAmount ?? 0) - (t.penaltyAmount ?? 0))}`
                : (t.depositReleasedAmount ?? 0) > 0
                  ? `Đã hoàn ${formatVnd(t.depositReleasedAmount ?? 0)} / ${formatVnd(t.depositAmount ?? 0)} ký quỹ`
                  : `Đang ký quỹ: ${formatVnd(t.depositAmount ?? 0)}`}
            </AppText>
          )}
          {(t.penaltyAmount ?? 0) > 0 && (
            <AppText weight="extrabold" className="text-xs text-sale">
              Đã trừ thiếu/hư: {formatVnd(t.penaltyAmount ?? 0)}
            </AppText>
          )}
        </View>
      )}

      <View className="gap-4 p-4">
        {step != null && (
          <View accessibilityLabel="Tiến độ chuyến" className="flex-row gap-2">
            {STEPS.map((label, i) => (
              <View key={label} className={`flex-1 flex-row items-center gap-1 border-t-4 pt-1.5 ${i < step ? 'border-leaf-700' : 'border-line'}`}>
                {i < step && <Check size={12} color={colors.leaf700} />}
                <AppText weight="bold" className={`text-[11px] ${i < step ? 'text-leaf-700' : 'text-ink-subtle'}`}>
                  {label}
                </AppText>
              </View>
            ))}
          </View>
        )}
        {/* Lộ trình: lấy hàng rồi lần lượt từng hub */}
        <View>
          <Stop
            mark={<PackageCheck size={14} color={colors.white} />}
            markCls="bg-amber-500"
            kicker="Lấy hàng"
            title={t.collectionSiteName || 'Điểm tập kết'}
            address={t.collectionSiteAddress}
            href={directionsUrl(t.collectionSiteLatitude, t.collectionSiteLongitude, t.collectionSiteAddress)}
            last={t.stops.length === 0}
            footer={
              t.loadPhotoUrl ? (
                <View className="h-14 w-14 overflow-hidden rounded-xl border border-line">
                  <Image source={{ uri: t.loadPhotoUrl }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
                </View>
              ) : null
            }
          />
          {t.stops.map((s, i) => (
            <Stop
              key={`${s.hubId}-${i}`}
              mark={
                <AppText weight="extrabold" className="text-xs text-white">
                  {i + 1}
                </AppText>
              }
              markCls="bg-leaf-700"
              kicker={`Giao ${formatKg(s.kg)}${s.orderCount ? ` · ${s.orderCount} đơn` : ''}`}
              title={s.hubName || 'Hub'}
              address={s.hubAddress}
              contactName={s.hubManagerName}
              phone={s.hubManagerPhone || s.hubPhone}
              href={directionsUrl(s.hubLatitude, s.hubLongitude, s.hubAddress)}
              last={i === t.stops.length - 1}
              footer={(() => {
                const prevPending = t.stops.slice(0, i).find((prev) => !prev.arrivedAt || !prev.confirmed)
                if (s.arrivedAt) {
                  return (
                    <View className="flex-row items-center gap-2">
                      {!!s.photoUrl && (
                        <View className="h-14 w-14 overflow-hidden rounded-xl border border-line">
                          <Image source={{ uri: s.photoUrl }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
                        </View>
                      )}
                      <AppText weight="bold" className={`flex-1 text-xs ${s.confirmed ? 'text-leaf-700' : 'text-amber-700'}`}>
                        {s.confirmed
                          ? `✓ Đã giao ${fmtDateTime(s.arrivedAt)} · Admin hub đã xác nhận xong`
                          : `⏳ Đã giao ${fmtDateTime(s.arrivedAt)} · Đang chờ admin hub kiểm nhận xong mới được đi tiếp`}
                      </AppText>
                    </View>
                  )
                }
                if (t.status === 'IN_TRANSIT' && s.hubId != null) {
                  if (prevPending) {
                    return (
                      <Notice tone="amber">
                        {!prevPending.arrivedAt
                          ? `Cần hoàn tất giao hàng ở ${prevPending.hubName || 'hub trước'} trước mới giao tới hub này.`
                          : `Đang chờ Admin ${prevPending.hubName || 'hub trước'} xác nhận nhận hàng xong mới được di chuyển tiếp.`}
                      </Notice>
                    )
                  }
                  return (
                    <PhotoConfirm
                      key={`arrive-stop-${t.tripId}-${s.hubId}`}
                      subtitle={`Chụp thùng hàng tại ${s.hubName || 'hub'}`}
                      captureLabel="Chụp ảnh hàng tại hub"
                      confirmLabel={`Đã giao tới ${s.hubName || 'hub'}`}
                      busy={arrive.isPending && arrive.variables?.hubId === s.hubId}
                      onConfirm={(photoUrl) =>
                        arrive.mutate(
                          {
                            id: t.tripId,
                            hubId: s.hubId as number,
                            photoUrl,
                            latitude: actionCoords?.latitude,
                            longitude: actionCoords?.longitude,
                          },
                          {
                            onSuccess: (updated) => {
                              if (updated?.status === 'DELIVERED' || updated?.status === 'CANCELLED') {
                                if (fakeScope?.kind === 'trip' && fakeScope.id === t.tripId) clearFakeGps()
                              }
                              if (updated?.status === 'DELIVERED') {
                                setCompletedInfo({ tripNo: updated.tripNo, stopCount: updated.stops.length })
                                showToast(`Hoàn tất giao Xe ${updated.tripNo} tới tất cả Hub!`)
                              } else {
                                showToast(`Đã ghi nhận giao tới ${s.hubName || 'hub'}.`)
                              }
                            },
                            onError: (e) => handleTripError(e, 'Thao tác chưa thành công.'),
                          },
                        )
                      }
                    />
                  )
                }
                return null
              })()}
            />
          ))}
        </View>

        {!t.confirmed && t.status === 'OPEN' && <Notice>Kế hoạch dự kiến, chốt sau khi cân hàng.</Notice>}
        {t.status === 'ARRIVED_AT_SITE' && t.shortageReportedAt && (
          <View className="flex-row items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3">
            {!!t.shortagePhotoUrl && (
              <View className="h-12 w-12 overflow-hidden rounded-lg border border-amber-300">
                <Image source={{ uri: t.shortagePhotoUrl }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
              </View>
            )}
            <View className="min-w-0 flex-1">
              <AppText weight="extrabold" className="text-xs text-amber-900">
                Đã báo thiếu hàng tại điểm tập kết · Đang chờ Admin xử lý
              </AppText>
              {!!t.shortageNote && <AppText className="mt-0.5 text-[11px] text-amber-800">{t.shortageNote}</AppText>}
            </View>
          </View>
        )}
        {t.status === 'ARRIVED_AT_SITE' && !t.shortageReportedAt && t.shortageResolution === 'PARTIAL_DEPARTED' && (
          <Notice>Admin đã chốt chạy theo số thùng thực nhận. Hãy chụp ảnh và bấm Chạy ra hub.</Notice>
        )}
        {t.status === 'ARRIVED_AT_SITE' && !t.shortageReportedAt && t.shortageResolution === 'RESTOCKED' && (
          <Notice>Điểm tập kết đã bù đủ hàng. Hãy kiểm tra, chọn đủ thùng rồi bấm Chạy ra hub.</Notice>
        )}
        {t.status !== 'DELIVERED' && t.status !== 'CANCELLED' && (
          <View className="gap-2">
            {isFakeForThisTrip && (
              <View className="flex-row items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2">
                <AppText weight="bold" className="flex-1 text-[11px] text-amber-900">
                  ⚡ Đang dùng GPS giả lập trên bản đồ tuyến
                </AppText>
                <Pressable
                  onPress={() => {
                    clearFakeGps()
                    showToast('Đã tắt GPS giả lập, quay lại dùng GPS thật.')
                  }}
                  className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 active:bg-amber-100"
                >
                  <AppText weight="bold" className="text-[11px] text-amber-900">
                    Tắt GPS giả
                  </AppText>
                </Pressable>
              </View>
            )}
            <Button
              title="Xem bản đồ tuyến"
              variant="outline"
              icon={Map}
              onPress={() => router.push({ pathname: '/shipper/campaign-map' as any, params: { mode: 'trip', tripId: String(t.tripId) } })}
            />
          </View>
        )}
        {actions}
      </View>

      {checking && canLoad && (
        <CrateSheet
          title={`Nhận hàng lên xe ${t.tripNo}`}
          subtitle={t.collectionSiteName || 'Điểm tập kết'}
          word="nhận"
          boxes={t.boxes ?? []}
          line={(b) => `Giao tới ${b.hubName ?? 'hub'}`}
          saving={load.isPending}
          error={load.isError ? getErrorMessage(load.error, 'Chưa lưu được, kiểm tra lại các thùng vừa chọn.') : null}
          onSet={(b, loaded) => load.mutate({ orderId: b.orderId, loaded })}
          onClose={() => setChecking(false)}
          action={
            <View className="gap-2">
              {left > 0 && (
                <Button
                  title={`Báo thiếu ${left} thùng tại điểm tập kết`}
                  variant="outline"
                  icon={AlertTriangle}
                  disabled={load.isPending}
                  onPress={() => {
                    setChecking(false)
                    setTimeout(() => setShortageOpen(true), 220)
                  }}
                />
              )}
              <Button
                title={left === 0 ? 'Đủ hàng · chụp ảnh để chạy' : `Còn ${left} thùng, đóng lại`}
                variant={left === 0 ? 'primary' : 'outline'}
                disabled={load.isPending}
                onPress={() => setChecking(false)}
              />
            </View>
          }
        />
      )}

      <IssuePhotoSheet
        visible={shortageOpen}
        title="Báo thiếu hàng tại điểm tập kết"
        description={`Bạn đã nhận ${t.boxLoaded ?? 0}/${t.boxTotal ?? 0} thùng (thiếu ${left} thùng). Chụp ảnh thực tế tại điểm tập kết để Admin chọn Chờ bù hàng hoặc Chốt cho xe chạy sớm (bạn sẽ không bị trừ tiền phần thiếu này).`}
        noteLabel="Ghi chú tình trạng thiếu hàng *"
        notePlaceholder="VD: Kho tập kết báo chỉ còn 222/232 thùng, thiếu 10 thùng..."
        submitLabel="Gửi báo thiếu cho Admin"
        photoRequired
        busy={reportShortage.isPending}
        onClose={() => setShortageOpen(false)}
        onSubmit={(note, photoUrl) => {
          if (!photoUrl) return
          reportShortage.mutate(
            {
              id: t.tripId,
              note,
              photoUrl,
              latitude: actionCoords?.latitude,
              longitude: actionCoords?.longitude,
            },
            {
              onSuccess: () => {
                setShortageOpen(false)
                setChecking(false)
                showToast('Đã gửi báo thiếu hàng tại điểm tập kết cho Admin.')
              },
              onError: (e) => handleTripError(e, 'Không gửi được báo thiếu hàng.'),
            },
          )
        }}
      />

      <ConfirmDialog
        visible={acceptConfirmOpen}
        title={`Nhận lịch chở Xe ${t.tripNo}?`}
        message={`Lấy hàng tại ${t.collectionSiteName || 'điểm tập kết'} · giao qua ${t.stops.length} hub · dự kiến thực nhận ${formatVnd(t.netAmount)}.`}
        confirmLabel="Xác nhận nhận chuyến"
        loading={pending === 'accept'}
        onConfirm={() => {
          setAcceptConfirmOpen(false)
          accept()
        }}
        onCancel={() => setAcceptConfirmOpen(false)}
      />

      <ConfirmDialog
        visible={releaseConfirmOpen}
        title="Trả lịch chuyến xe?"
        message="Chuyến xe sẽ được mở lại để tài xế khác nhận thay. Bạn chắc chắn muốn trả lịch chuyến này?"
        confirmLabel="Trả lịch chuyến"
        destructive
        loading={pending === 'release'}
        onConfirm={() => {
          setReleaseConfirmOpen(false)
          void run('release', 'Đã trả lịch chuyến, tài xế khác có thể nhận.')
        }}
        onCancel={() => setReleaseConfirmOpen(false)}
      />

      <ConfirmDialog
        visible={geoPrompt != null}
        hideCancel={t.status === 'DELIVERED' || t.status === 'CANCELLED'}
        title={geoPrompt?.title ?? ''}
        message={geoPrompt?.message}
        confirmLabel="Mở bản đồ tuyến"
        cancelLabel="Đóng"
        onConfirm={() => {
          setGeoPrompt(null)
          router.push({ pathname: '/shipper/campaign-map' as any, params: { mode: 'trip', tripId: String(t.tripId) } })
        }}
        onCancel={() => setGeoPrompt(null)}
      />

      <ConfirmDialog
        visible={completedInfo != null}
        hideCancel
        title={completedInfo ? `Hoàn tất giao Xe ${completedInfo.tripNo}!` : ''}
        message={
          completedInfo
            ? `Bạn đã giao đủ hàng tới tất cả ${completedInfo.stopCount} Hub. Bạn đã có thể nhận đơn khác ngay; tiền cước sẽ tự động cộng vào ví sau khi Hub kiểm nhận xong.`
            : ''
        }
        confirmLabel="Đã hiểu"
        onConfirm={() => setCompletedInfo(null)}
        onCancel={() => setCompletedInfo(null)}
      />
    </View>
  )
}

/** Một điểm trên lộ trình, nối với điểm kế tiếp bằng đường kẻ dọc */
function Stop({ mark, markCls, kicker, title, address, contactName, phone, href, last, footer }: {
  mark: ReactNode
  markCls: string
  kicker: string
  title: string
  address?: string | null
  contactName?: string | null
  phone?: string | null
  href: string | null
  last: boolean
  footer?: ReactNode
}) {
  return (
    <View className="flex-row gap-3">
      <View className="items-center">
        <View className={`h-7 w-7 items-center justify-center rounded-full ${markCls}`}>{mark}</View>
        {!last && <View className="my-1 w-0.5 flex-1 bg-line" />}
      </View>
      <View className={`min-w-0 flex-1 ${last ? '' : 'pb-4'}`}>
        <AppText weight="bold" className="text-[11px] text-ink-subtle">
          {kicker}
        </AppText>
        <AppText weight="extrabold" className="text-sm">
          {title}
        </AppText>
        {!!address && <AppText className="text-[11px] text-ink-muted">{address}</AppText>}
        {(!!contactName || !!phone) && (
          <Pressable
            disabled={!phone}
            onPress={() => phone && void safeCallPhone(phone)}
            className="mt-1 flex-row items-center gap-1"
          >
            <Phone size={11} color={colors.leaf700} />
            <AppText weight="bold" className="text-[11px] text-leaf-700">
              {contactName ? `Trực hub: ${contactName}` : 'SĐT hub'}
              {phone ? ` · ${phone}` : ''}
            </AppText>
          </Pressable>
        )}
        {footer && <View className="mt-2">{footer}</View>}
      </View>
      {(phone || href) && (
        <View className="flex-row gap-1.5">
          {!!phone && (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`Gọi ${title}`}
              onPress={() => void safeCallPhone(phone)}
              className="h-9 w-9 items-center justify-center rounded-xl border border-line bg-leaf-50 active:bg-leaf-100"
            >
              <Phone size={15} color={colors.leaf700} />
            </Pressable>
          )}
          {!!href && (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`Chỉ đường tới ${title}`}
              onPress={() => void safeOpenUrl(href)}
              className="h-9 w-9 items-center justify-center rounded-xl border border-line active:bg-paper"
            >
              <Navigation size={15} color={colors.ink} />
            </Pressable>
          )}
        </View>
      )}
    </View>
  )
}

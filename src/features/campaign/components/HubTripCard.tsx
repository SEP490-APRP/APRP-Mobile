import { router } from 'expo-router'
import { Image } from 'expo-image'
import { AlertTriangle, Ban, CalendarClock, Check, CheckCircle2, Map, Navigation, PackageCheck, Phone, Undo2 } from 'lucide-react-native'
import { useState, type ReactNode } from 'react'
import { Linking, Pressable, View } from 'react-native'
import { AppText, Button } from '@/components/ui'
import { useActiveOrders, useShipperMyReturns } from '@/features/shipper'
import type { HubTrip } from '@/services'
import { useUiStore } from '@/stores'
import { colors } from '@/theme/colors'
import { getErrorMessage } from '@/utils/errors'
import { useArriveStop, useHubTripAction, useHubTrips, useLoadBoxes, useReportTripShortage, useShipperPreOrders, useStartTrip } from '../hooks/useCampaignQueries'
import { directionsUrl, fmtDate, fmtDateTime, formatKg, formatVnd } from '../utils/campaignFormat'
import { boxesLeft } from '../utils/crates'
import { Notice, Pill } from './CampaignBits'
import { CrateSheet } from './CrateSheet'
import { IssuePhotoSheet } from './IssuePhotoSheet'
import { PhotoConfirm } from './PhotoConfirm'

const STATUS: Record<string, { label: string; tone: 'amber' | 'leaf' | 'blue' | 'gray' }> = {
  OPEN: { label: 'Đang chờ tài xế', tone: 'amber' },
  ACCEPTED: { label: 'Bạn đã nhận', tone: 'leaf' },
  IN_TRANSIT: { label: 'Đang chở ra hub', tone: 'blue' },
  DELIVERED: { label: 'Đã giao tới hub', tone: 'leaf' },
}

type Kind = 'accept' | 'decline' | 'release'

/** 3 chặng của một chuyến đã nhận; số = số chặng đã xong */
const STEPS = ['Đã nhận', 'Lấy hàng', 'Tới hub']
const STEP_AT: Record<string, number> = { ACCEPTED: 1, IN_TRANSIT: 2, DELIVERED: 3 }

/** Chuyến chở hàng chiến dịch từ điểm tập kết ra hub: nhận hoặc không nhận chuyến, lấy hàng, giao tới hub */
export function HubTripCard({ t }: { t: HubTrip }) {
  const act = useHubTripAction()
  const start = useStartTrip()
  const arrive = useArriveStop()
  const load = useLoadBoxes(t.tripId)
  const reportShortage = useReportTripShortage()
  const activeOrders = useActiveOrders()
  const myReturns = useShipperMyReturns()
  const hubTrips = useHubTrips()
  const campaignOrders = useShipperPreOrders()
  const [checking, setChecking] = useState(false)
  const [shortageOpen, setShortageOpen] = useState(false)
  const showToast = useUiStore((s) => s.showToast)
  const [pending, setPending] = useState<Kind | null>(null)
  const st = STATUS[t.status] ?? STATUS.OPEN

  const hasOtherOrder = (activeOrders.data?.length ?? 0) > 0
  const hasOtherReturn = (myReturns.data ?? []).some((r) => r.status === 'RETURN_SHIPPING' || r.status === 'RETURN_PICKED_UP')
  const hasOtherPreOrder = (campaignOrders.mine.data ?? []).some((o) => o.status === 'READY' || o.status === 'SHIPPING')
  const hasOtherTrip = (hubTrips.mine.data ?? []).some((m) => m.tripId !== t.tripId && m.status !== 'DELIVERED')
  const tripBusyReason = hasOtherOrder
    ? 'Đang giao đơn thường — hoàn tất mới nhận được chuyến xe.'
    : hasOtherReturn
      ? 'Đang xử lý đơn hoàn trả — hoàn tất mới nhận được chuyến xe.'
      : hasOtherPreOrder
        ? 'Đang giữ đơn chiến dịch tại hub — hoàn tất mới nhận được chuyến xe.'
        : hasOtherTrip
          ? 'Bạn đang giữ 1 chuyến xe khác chưa giao xong.'
          : null

  const run = async (kind: Kind, done: string) => {
    setPending(kind)
    try {
      await act.mutateAsync({ id: t.tripId, kind })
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
        <Button title={tripBusyReason ? 'Đang bận nhiệm vụ khác' : 'Nhận lại'} variant="ghost" icon={CheckCircle2} disabled={Boolean(tripBusyReason)} loading={pending === 'accept'} onPress={accept} />
      </View>
    )
  }

  // Hàng chỉ rời điểm tập kết từ ngày cần xe (ngày kết thúc mở điểm tập kết)
  const tooEarly = !!t.pickupDate && new Date(`${String(t.pickupDate).slice(0, 10)}T00:00:00`).getTime() > Date.now()

  const left = boxesLeft(t)
  const canLoad = t.status === 'ACCEPTED' && t.confirmed && !tooEarly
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
        <View className="flex-row gap-2">
          <View className="flex-1">
            <Button title="Không nhận" variant="ghost" icon={Ban} loading={pending === 'decline'} onPress={() => void run('decline', 'Đã bỏ qua chuyến này. Bạn vẫn nhận lại được nếu chưa ai nhận.')} className="min-h-[48px] px-3" textClassName="text-sm" />
          </View>
          <View className="flex-[1.4]">
            <Button title={tripBusyReason ? 'Đang bận' : 'Nhận chuyến'} icon={CheckCircle2} disabled={Boolean(tripBusyReason)} loading={pending === 'accept'} onPress={accept} className="min-h-[48px] px-3" textClassName="text-sm" />
          </View>
        </View>
      </View>
    )
  } else if (t.status === 'ACCEPTED') {
    actions = (
      <View className="gap-2">
        {!canLoad && <Notice>{tooEarly ? `Lấy hàng từ ngày ${fmtDate(t.pickupDate!)}.` : 'Chờ CapNong chốt xe sau khi cân hàng.'}</Notice>}
        {canLoad && left > 0 && <Button title={`Nhận hàng (${t.boxLoaded ?? 0}/${t.boxTotal ?? 0} thùng)`} icon={PackageCheck} onPress={openCrates} />}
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
              subtitle="Chụp thùng hàng đã bốc lên xe"
              captureLabel="Chụp ảnh hàng trên xe"
              confirmLabel="Chạy ra hub"
              busy={start.isPending}
              onConfirm={(photoUrl) =>
                start.mutate(
                  { id: t.tripId, photoUrl },
                  { onSuccess: () => showToast('Đã ghi nhận lấy hàng, chúc bạn chạy an toàn.'), onError: (e) => showToast(getErrorMessage(e, 'Thao tác chưa thành công.')) },
                )
              }
            />
          </>
        )}
        <Button title="Không nhận nữa" variant="ghost" icon={Undo2} loading={pending === 'release'} onPress={() => void run('release', 'Đã trả chuyến, tài xế khác có thể nhận.')} />
      </View>
    )
  } else if (t.status === 'IN_TRANSIT') {
    actions = (
      <Notice>
        Đã giao {t.stops.filter((s) => s.arrivedAt).length}/{t.stops.length} hub. Admin tại Hub duyệt nhận đủ hàng hệ thống sẽ tự động giải ngân cước vào ví của bạn.
      </Notice>
    )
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
          <AppText className="text-[10px] text-ink-subtle">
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
                          : `⏳ Đã giao ${fmtDateTime(s.arrivedAt)} · Chờ admin hub xác nhận hàng xong`}
                      </AppText>
                    </View>
                  )
                }
                if (t.status === 'IN_TRANSIT' && s.hubId != null) {
                  if (prevPending) {
                    return (
                      <Notice tone="amber">
                        Chờ admin xác nhận hàng xong ở {prevPending.hubName || 'hub trước'} mới được giao tới hub này.
                      </Notice>
                    )
                  }
                  return (
                    <PhotoConfirm
                      subtitle={`Chụp thùng hàng tại ${s.hubName || 'hub'}`}
                      captureLabel="Chụp ảnh hàng tại hub"
                      confirmLabel={`Đã giao tới ${s.hubName || 'hub'}`}
                      busy={arrive.isPending && arrive.variables?.hubId === s.hubId}
                      onConfirm={(photoUrl) =>
                        arrive.mutate(
                          { id: t.tripId, hubId: s.hubId as number, photoUrl },
                          { onSuccess: () => showToast(`Đã ghi nhận giao tới ${s.hubName || 'hub'}.`), onError: (e) => showToast(getErrorMessage(e, 'Thao tác chưa thành công.')) },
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
        {t.status === 'ACCEPTED' && t.shortageReportedAt && (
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
        {t.status === 'ACCEPTED' && !t.shortageReportedAt && t.shortageResolution === 'PARTIAL_DEPARTED' && (
          <Notice>Admin đã chốt chạy theo số thùng thực nhận. Hãy chụp ảnh và bấm Chạy ra hub.</Notice>
        )}
        {t.status === 'ACCEPTED' && !t.shortageReportedAt && t.shortageResolution === 'RESTOCKED' && (
          <Notice>Điểm tập kết đã bù đủ hàng. Hãy kiểm tra, chọn đủ thùng rồi bấm Chạy ra hub.</Notice>
        )}
        {t.status !== 'DELIVERED' && (
          <Button
            title="Xem bản đồ tuyến"
            variant="outline"
            icon={Map}
            onPress={() => router.push({ pathname: '/shipper/campaign-map' as any, params: { mode: 'trip', tripId: String(t.tripId) } })}
          />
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
                  onPress={() => setShortageOpen(true)}
                />
              )}
              <Button
                title={left === 0 ? 'Đủ hàng · chụp ảnh để chạy' : `Còn ${left} thùng, đóng lại`}
                variant={left === 0 ? 'primary' : 'ghost'}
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
            { id: t.tripId, note, photoUrl },
            {
              onSuccess: () => {
                setShortageOpen(false)
                setChecking(false)
                showToast('Đã gửi báo thiếu hàng tại điểm tập kết cho Admin.')
              },
              onError: (e) => showToast(getErrorMessage(e, 'Không gửi được báo thiếu hàng.')),
            },
          )
        }}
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
            onPress={() => phone && void Linking.openURL(`tel:${phone}`)}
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
      <View className="flex-row gap-1.5">
        {!!phone && (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`Gọi ${title}`}
            onPress={() => void Linking.openURL(`tel:${phone}`)}
            className="h-9 w-9 items-center justify-center rounded-xl border border-line bg-leaf-50 active:bg-leaf-100"
          >
            <Phone size={15} color={colors.leaf700} />
          </Pressable>
        )}
        {href && (
          <Pressable accessibilityRole="link" accessibilityLabel={`Chỉ đường tới ${title}`} onPress={() => void Linking.openURL(href)} className="h-9 w-9 items-center justify-center rounded-xl border border-line active:bg-paper">
            <Navigation size={15} color={colors.ink} />
          </Pressable>
        )}
      </View>
    </View>
  )
}

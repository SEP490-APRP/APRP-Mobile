import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Image, View } from 'react-native'
import { AppText, BottomSheet, Button } from '@/components/ui'
import { campaignService, type FarmRegistrationResponse } from '@/services'
import { useUiStore } from '@/stores'
import { getErrorMessage } from '@/utils/errors'
import { FARMER_KEEP_RATE, fmtDate, formatKg, formatVnd, shelfLabel } from '../utils/campaignFormat'
import { CheckRow } from './CampaignBits'
import { MobileSignaturePad } from './MobileSignaturePad'

interface FarmContractSheetProps {
  r: FarmRegistrationResponse
  visible: boolean
  onClose: () => void
}

/** Xem chi tiết Hợp đồng cung ứng nông sản & ký điện tử Bên B (nếu đang AWAITING_SIGNATURE) */
export function FarmContractSheet({ r, visible, onClose }: FarmContractSheetProps) {
  const qc = useQueryClient()
  const showToast = useUiStore((s) => s.showToast)
  const [signature, setSignature] = useState<string | null>(null)
  const [agreed, setAgreed] = useState(false)

  const unitPrice = Number(r.effectivePricePerKg ?? r.agreedPricePerKg ?? r.campaignPricePerKg ?? r.proposedPricePerKg ?? 0)
  const supplementKg = Number(r.supplementKg ?? 0)
  const originalAllocatedKg =
    r.allocatedVolumeKg != null && supplementKg > 0 && Number(r.allocatedVolumeKg) > supplementKg
      ? Number(r.allocatedVolumeKg) - supplementKg
      : r.allocatedVolumeKg
  const targetKg = Number(originalAllocatedKg ?? r.surplusVolumeKg ?? 0)
  const estNet = Math.round(unitPrice * targetKg * FARMER_KEEP_RATE)
  const needSign = r.status === 'AWAITING_SIGNATURE'

  const signMut = useMutation({
    mutationFn: () => campaignService.signRegistrationContract(r.registrationId, signature!),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['shop-campaigns'] })
      showToast('Đã ký hợp đồng điện tử và chốt lô hàng!')
      onClose()
    },
    onError: (e) => showToast(getErrorMessage(e, 'Không lưu được chữ ký hợp đồng.')),
  })

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={r.status === 'PENDING' ? 'Biên bản cam kết cung ứng' : 'Hợp đồng cung ứng nông sản'}
      subtitle={`Mã: CN-HD-${r.campaignId}-${r.registrationId} · ${r.campaignTitle}`}
    >
      <View className="gap-3 pb-4">
        <View className="gap-1.5 rounded-2xl border border-[#e4ede0] bg-[#f6faf2] p-3.5">
          <AppText className="text-xs font-black text-[#326318]">I. THÔNG TIN CÁC BÊN</AppText>
          <AppText className="text-xs text-[#1c2216]">• <AppText className="font-bold">Bên A (CapNong):</AppText> {r.collectionSiteName || 'Theo thông báo chiến dịch'}</AppText>
          {r.collectionSiteAddress ? <AppText className="text-xs text-[#4c5746]">  Địa chỉ: {r.collectionSiteAddress}</AppText> : null}
          {r.deliveryDate ? <AppText className="text-xs text-[#4c5746]">  Ngày mở điểm tập kết: {fmtDate(r.deliveryDate)}</AppText> : null}
          <AppText className="mt-1 text-xs text-[#1c2216]">• <AppText className="font-bold">Bên B (Nhà vườn):</AppText> {r.shopName || `Shop #${r.shopId}`}</AppText>
          {r.shopPhone ? <AppText className="text-xs text-[#4c5746]">  SĐT: {r.shopPhone}</AppText> : null}
        </View>

        <View className="gap-1.5 rounded-2xl border border-neutral-200 bg-white p-3.5">
          <AppText className="text-xs font-black text-[#326318]">II. THÔNG TIN LÔ HÀNG & TÀI CHÍNH</AppText>
          <AppText className="text-xs text-[#1c2216]">• Nông sản: <AppText className="font-bold">{r.productName || 'Nông sản giải cứu'}</AppText></AppText>
          <AppText className="text-xs text-[#1c2216]">• Sản lượng đăng ký: <AppText className="font-bold">{formatKg(r.surplusVolumeKg)}</AppText> {originalAllocatedKg != null ? `(Phân bổ: ${formatKg(originalAllocatedKg)})` : ''}</AppText>
          <AppText className="text-xs text-[#1c2216]">• Ngày thu hoạch: <AppText className="font-bold">{fmtDate(r.harvestDate)}</AppText> · Bảo quản: <AppText className="font-bold">{shelfLabel(r.shelfLifeTier)}</AppText></AppText>
          <AppText className="text-xs text-[#1c2216]">• Giá thu mua: <AppText className="font-bold">{unitPrice > 0 ? `${formatVnd(unitPrice)}/kg` : '—'}</AppText> (Phí sàn 30%, nhận 70%)</AppText>
          {estNet > 0 ? <AppText className="text-xs text-[#326318]">• Ước tính thực nhận (70%): <AppText className="font-black">{formatVnd(estNet)}</AppText></AppText> : null}
        </View>

        <View className="gap-1.5 rounded-2xl border border-neutral-200 bg-white p-3.5">
          <AppText className="text-xs font-black text-[#326318]">III. ĐIỀU KIỆN CHẤT LƯỢNG ĐẦU VÀO</AppText>
          <AppText className="text-xs leading-5 text-[#4c5746]">1. Đúng giống/vườn, hết thời gian cách ly thuốc BVTV, không lẫn tạp chất hay mùi lạ.</AppText>
          <AppText className="text-xs leading-5 text-[#4c5746]">2. Độ chín thương mại phù hợp vận chuyển, không dập nát/thối nhũn/sâu đục (khuyết tật vỏ nhẹ ≤ 3%–5%).</AppText>
          <AppText className="text-xs leading-5 text-[#4c5746]">3. Cân thực tế tại điểm tập kết, tách riêng hàng hư hỏng; chỉ thanh toán phần đạt chuẩn.</AppText>
        </View>

        {r.intakeAt != null && (
          <View className="gap-1 rounded-2xl border border-[#e4ede0] bg-[#fbfdf9] p-3.5">
            <AppText className="text-xs font-black text-[#326318]">IV. KẾT QUẢ CÂN KIỂM THỰC TẾ</AppText>
            <AppText className="text-xs text-[#1c2216]">• Cân thực tế: <AppText className="font-bold">{formatKg(r.receivedWeightKg)}</AppText> · Hư/loại: <AppText className="font-bold">{formatKg(r.rejectedWeightKg)}</AppText></AppText>
            <AppText className="text-xs text-[#1c2216]">• Thiếu so cam kết: <AppText className="font-bold">{Number(r.shortfallKg ?? 0) > 0 ? formatKg(r.shortfallKg) : '0 kg'}</AppText> · Đạt chuẩn: <AppText className="font-bold text-[#326318]">{formatKg(r.countedWeightKg ?? r.acceptedWeightKg)}</AppText></AppText>
            {r.intakeNote ? <AppText className="text-[11px] italic text-[#5d6657]">Ghi chú: {r.intakeNote}</AppText> : null}
          </View>
        )}

        {supplementKg > 0 && (
          <View className="gap-1 rounded-2xl border border-[#e4ede0] bg-[#fbfdf9] p-3.5">
            <AppText className="text-xs font-black text-[#326318]">V. PHỤ LỤC BỔ SUNG SẢN LƯỢNG</AppText>
            <AppText className="text-xs text-[#1c2216]">• Sản lượng bổ sung: <AppText className="font-bold">+{formatKg(supplementKg)}</AppText></AppText>
            <AppText className="text-xs text-[#326318]">• Tiền bổ sung (70%): <AppText className="font-bold">{formatVnd(Math.round(supplementKg * unitPrice * FARMER_KEEP_RATE))}</AppText></AppText>
          </View>
        )}

        <View className="gap-2 rounded-2xl border border-neutral-200 bg-[#fbfdf9] p-3.5">
          <AppText className="text-xs font-black text-[#1c2216]">XÁC NHẬN CHỮ KÝ HAI BÊN</AppText>
          <View className="gap-2 sm:flex-row">
            <View className="rounded-xl border border-neutral-200 bg-white p-2.5">
              <AppText className="text-[11px] font-bold text-[#326318]">Bên A (CapNong)</AppText>
              {r.adminSignature ? (
                <Image source={{ uri: r.adminSignature }} className="mt-1 h-16 w-full" resizeMode="contain" />
              ) : (
                <AppText className="mt-1 text-[11px] text-neutral-500">{r.reviewedAt ? 'Đã duyệt trên hệ thống' : 'Chờ Admin duyệt'}</AppText>
              )}
            </View>
            {r.shopSignature ? (
              <View className="rounded-xl border border-neutral-200 bg-white p-2.5">
                <AppText className="text-[11px] font-bold text-[#326318]">Bên B ({r.shopName || 'Nhà vườn'})</AppText>
                <Image source={{ uri: r.shopSignature }} className="mt-1 h-16 w-full" resizeMode="contain" />
              </View>
            ) : null}
          </View>
        </View>

        {needSign && (
          <View className="gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-3.5">
            <MobileSignaturePad value={signature} onChange={setSignature} />
            <CheckRow checked={agreed} onChange={setAgreed}>
              Tôi đã đọc toàn bộ hợp đồng và ký điện tử xác nhận giao lô hàng đạt chuẩn.
            </CheckRow>
            <Button
              title={signMut.isPending ? 'Đang lưu chữ ký...' : 'Ký hợp đồng & Chốt lô hàng'}
              disabled={!signature || !agreed || signMut.isPending}
              onPress={() => signMut.mutate()}
            />
          </View>
        )}
      </View>
    </BottomSheet>
  )
}

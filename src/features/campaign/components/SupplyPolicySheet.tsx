import { ShieldCheck } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { AppText, BottomSheet, Button } from '@/components/ui'
import { CheckRow } from './CampaignBits'

interface SupplyPolicySheetProps {
  visible: boolean
  requireAccept?: boolean
  onClose: () => void
  onAccept?: () => void
}

export function SupplyPolicySheet({ visible, requireAccept = false, onClose, onAccept }: SupplyPolicySheetProps) {
  const [checked, setChecked] = useState(false)

  const close = () => {
    setChecked(false)
    onClose()
  }

  return (
    <BottomSheet
      visible={visible}
      onClose={close}
      title="Chính sách hàng hóa & Đầu vào"
      subtitle="Tiêu chuẩn chất lượng áp dụng cho toàn bộ nhà vườn CapNong"
    >
      <View className="gap-3 pb-4">
        <View className="gap-1.5 rounded-2xl border border-[#e4ede0] bg-[#f6faf2] p-3.5">
          <View className="flex-row items-center gap-1.5">
            <ShieldCheck size={16} color="#326318" />
            <AppText className="text-sm font-black text-[#326318]">1. Tiêu chuẩn chất lượng nông sản đầu vào</AppText>
          </View>
          <AppText className="text-xs leading-5 text-[#2c3428]">• <AppText className="font-bold">Nguồn gốc & An toàn:</AppText> Giao đúng giống/vườn đã đăng ký, hết thời gian cách ly phân bón, thuốc BVTV, không lẫn tạp chất hay mùi lạ.</AppText>
          <AppText className="text-xs leading-5 text-[#2c3428]">• <AppText className="font-bold">Độ chín & Bảo quản:</AppText> Đạt độ chín thương mại phù hợp gói bảo quản (2–3 ngày, 3–4 ngày, 5–6 ngày) để vận chuyển ra Hub và giao khách; không quá non hoặc chín nhũn.</AppText>
          <AppText className="text-xs leading-5 text-[#2c3428]">• <AppText className="font-bold">Dung sai dập nát / sâu bệnh:</AppText> Tuyệt đối không lẫn hàng dập nát chảy nước, thối nhũn, nấm mốc, sâu đục. Khuyết tật nhẹ ngoài vỏ tối đa ≤ 3%–5%.</AppText>
          <AppText className="text-xs leading-5 text-[#2c3428]">• <AppText className="font-bold">Đóng gói:</AppText> Sọt nhựa hoặc thùng thoáng khí, lót chống va đập, không chất đè gây dập cơ học.</AppText>
        </View>

        <View className="gap-1.5 rounded-2xl border border-neutral-200 bg-white p-3.5">
          <AppText className="text-sm font-black text-[#1c2216]">2. Nghiệm thu & Thanh toán</AppText>
          <AppText className="text-xs leading-5 text-[#4c5746]">• CapNong cân thực tế tại điểm tập kết, tách riêng hàng hư hỏng và chụp ảnh đối chứng.</AppText>
          <AppText className="text-xs leading-5 text-[#4c5746]">• Chỉ tính tiền trên sản lượng đạt chuẩn (tối đa theo mức phân bổ) × giá thu mua × 70% (phí sàn 30%). Lô vi phạm nặng có quyền từ chối nhận.</AppText>
        </View>

        {requireAccept ? (
          <View className="gap-3 pt-1">
            <CheckRow checked={checked} onChange={setChecked}>
              Tôi đã đọc và cam kết tuân thủ chính sách chất lượng hàng hóa đầu vào của CapNong.
            </CheckRow>
            <View className="flex-row gap-2">
              <Button title="Đóng" variant="outline" onPress={close} className="flex-1" />
              <Button
                title="Đồng ý & Tiếp tục"
                disabled={!checked}
                onPress={() => {
                  setChecked(false)
                  onAccept?.()
                }}
                className="flex-1"
              />
            </View>
          </View>
        ) : (
          <Button title="Đã hiểu" onPress={close} />
        )}
      </View>
    </BottomSheet>
  )
}

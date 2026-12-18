import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Flame,
  Gift,
  LayoutDashboard,
  Sprout,
  Store,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { Modal, Pressable, ScrollView, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AppText } from '@/components/ui'
import { colors } from '@/theme/colors'
import { cn } from '@/utils/helpers'

export const shopGuideStorageKey = (userId?: string | number | null) =>
  `capnong.shop.guide.v2.seen.${userId ?? 'default'}`

interface GuideStep {
  id: string
  icon: LucideIcon
  iconBg: string
  iconColor: string
  badge: string
  title: string
  description: string
  tips: readonly string[]
}

const GUIDE_STEPS: readonly GuideStep[] = [
  {
    id: 'overview',
    icon: LayoutDashboard,
    iconBg: 'bg-leaf-100',
    iconColor: colors.leaf700,
    badge: 'Tab Tổng quan',
    title: 'Nắm gọn doanh thu &\nviệc cần làm hôm nay',
    description:
      'Mở app lên là thấy ngay số dư khả dụng trong ví, các chiến dịch giải cứu đang kêu gọi và những đơn hàng cần xử lý gấp.',
    tips: [
      'Khối "Chiến dịch giải cứu" đặt ngay đầu Tổng quan giúp bạn nắm tức thì đợt thu mua đang mở và số lô đã góp.',
      'Bấm "Tuần này / Tháng này / Tất cả" để đối chiếu doanh thu, số đơn xong và số kg nông sản đã giải cứu.',
      'Mục "Cần Xử Lý Ngay" gom sẵn đơn chờ xác nhận và đơn chờ đóng gói — chạm vào là mở đúng danh sách.',
    ],
  },
  {
    id: 'campaigns',
    icon: Flame,
    iconBg: 'bg-orange-100',
    iconColor: '#ea580c',
    badge: 'Tab Chiến dịch · Quy trình chính',
    title: 'Góp lô giải cứu &\nđề xuất chiến dịch mới',
    description:
      'Tham gia các đợt thu mua tập trung do CapNong mở, ký hợp đồng điện tử, theo dõi cân nhận — hoặc rủ các vườn lân cận cùng mở chiến dịch.',
    tips: [
      '3 phân khu rõ ràng: "Đang kêu gọi" xem đợt cần hàng, "Lô của tôi" theo dõi duyệt/ký/cân/chi trả, "Đề xuất" tự tạo chiến dịch và rủ vườn lân cận.',
      'Khi đăng ký góp lô, chọn đúng độ bền bảo quản (2–3, 3–4 hoặc 5–6 ngày tính từ ngày chốt) và sản lượng cam kết (kg).',
      'Chi trả minh bạch 70/30: hoàn tất cân nhận và chiến dịch, nhà vườn thực nhận 70% tiền hàng vào ví (phí dịch vụ chiến dịch 30%).',
    ],
  },
  {
    id: 'products',
    icon: Sprout,
    iconBg: 'bg-emerald-100',
    iconColor: '#047857',
    badge: 'Tab Sản phẩm',
    title: 'Đăng bán nông sản chuẩn\nchỉ trong vài bước',
    description:
      'Chụp ảnh thật rõ nét để hệ thống kiểm duyệt nhanh, nhập giá theo kg và dùng AI hỗ trợ viết lời giới thiệu.',
    tips: [
      'Đơn vị tính cố định theo kg để hệ thống tính cước giao hàng chính xác; giá nhập có dấu chấm dễ nhìn.',
      'Chọn nhanh hạn sử dụng (+3, +7, +10 ngày…) hoặc bấm "Chọn lịch" theo ngày Việt Nam (DD/MM/YYYY).',
      'Bấm "AI gợi ý" để tự viết mô tả nông sản, rồi đọc lại cho đúng vườn mình trước khi đăng.',
    ],
  },
  {
    id: 'bundles',
    icon: Gift,
    iconBg: 'bg-amber-100',
    iconColor: '#b45309',
    badge: 'Combo & Túi mù',
    title: 'Tạo Combo & Túi mù\nbán nhanh nông sản cuối ngày',
    description:
      'Ghép nhiều loại rau củ đang có trong kho thành gói ưu đãi — hệ thống tự giữ tồn kho và tính sẵn mức tiết kiệm.',
    tips: [
      'Chọn tab "Combo món ăn" hoặc "Túi mù" ngay đầu màn hình tạo gói.',
      'Chọn nguyên liệu có sẵn trong kho trước, hệ thống sẽ báo tổng giá mua lẻ để bạn đặt giá bán hợp lý.',
      'Sửa gói bất cứ lúc nào; kho hiển thị rõ phần còn tự do và phần đang giữ trong gói.',
    ],
  },
  {
    id: 'orders',
    icon: ClipboardCheck,
    iconBg: 'bg-sky-100',
    iconColor: '#0369a1',
    badge: 'Tab Đơn hàng',
    title: 'Xác nhận, đóng gói &\ndán mã # cho tài xế',
    description:
      'Mỗi đơn hàng đều ghi rõ khách đã trả VietQR/Ví hay thu COD, tách rõ tiền hàng và phí giao hàng.',
    tips: [
      'Bước 1: Xác nhận đơn mới (tick cam kết cân đủ ký tươi sạch).',
      'Bước 2: Bấm "Đóng gói", kiểm tra checklist rồi bấm "Sẵn sàng giao" để gọi tài xế.',
      'Bước 3: Ghi rõ mã đơn (#4, #5…) lên túi hàng để tài xế đối chiếu trước khi lấy hàng.',
    ],
  },
  {
    id: 'wallet',
    icon: Wallet,
    iconBg: 'bg-emerald-100',
    iconColor: colors.leaf700,
    badge: 'Ví tiền & Quyết toán',
    title: 'Theo dõi tiền về,\nnạp ví & rút về ngân hàng',
    description:
      'Doanh thu bán hàng tự động về ví khi đơn hoàn tất; bạn có thể rút về ngân hàng hoặc nạp thêm qua PayOS khi cần.',
    tips: [
      'Số dư khả dụng là tiền đã quyết toán (sẵn sàng rút); Đang tạm giữ là tiền đơn đang giao chưa hoàn tất.',
      'Bấm "Rút tiền" (tối thiểu 50.000đ) để chuyển về ngân hàng, hoặc "Nạp tiền vào ví" qua PayOS khi cần trả cước hoàn hàng / bù số dư âm.',
      'Theo dõi minh bạch qua 3 tab: "Biến động", "Lịch sử nạp" và "Lịch sử rút" ngay trong màn Ví tiền.',
    ],
  },
  {
    id: 'account',
    icon: Store,
    iconBg: 'bg-leaf-100',
    iconColor: colors.leaf700,
    badge: 'Tab Gian hàng',
    title: 'Chủ động tạm nghỉ bán &\nquản lý gian hàng đầy đủ',
    description:
      'Tạm dừng nhận đơn chỉ với một chạm và truy cập nhanh Khiếu nại, Đánh giá, Bài viết, Mã giảm giá.',
    tips: [
      'Gạt tắt công tắc "Đang mở bán / Tạm nghỉ" trong tab Gian hàng khi vườn tạm nghỉ (khách vẫn xem được sản phẩm nhưng không đặt mua được).',
      'Trên từng thẻ ở tab Sản phẩm, bấm "Tạm ẩn" để ẩn nhanh 1 món vừa hết hàng trong ngày.',
      'Cần xem lại hướng dẫn? Bấm biểu tượng "?" ở góc trên Tổng quan hoặc mục "Hướng dẫn dùng app" trong Gian hàng.',
    ],
  },
] as const

export function ShopGuideModal({
  visible,
  onClose,
}: {
  visible: boolean
  onClose: () => void
}) {
  const [index, setIndex] = useState(0)

  useEffect(() => {
    if (visible) setIndex(0)
  }, [visible])

  const step = GUIDE_STEPS[index] ?? GUIDE_STEPS[0]
  const Icon = step.icon
  const isFirst = index === 0
  const isLast = index === GUIDE_STEPS.length - 1

  const handleNext = () => {
    if (isLast) {
      onClose()
      return
    }
    setIndex((i) => Math.min(GUIDE_STEPS.length - 1, i + 1))
  }

  const handlePrev = () => {
    setIndex((i) => Math.max(0, i - 1))
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <SafeAreaView className="flex-1 bg-[#fcf9f1]" edges={['top', 'bottom']}>
        {/* Header: số bước & nút Đóng / Bỏ qua */}
        <View className="flex-row items-center justify-between px-5 pb-2 pt-3">
          <View className="rounded-full bg-leaf-100 px-3 py-1">
            <AppText weight="bold" className="text-xs text-leaf-800">
              Hướng dẫn nhà vườn · {index + 1}/{GUIDE_STEPS.length}
            </AppText>
          </View>

          <Pressable
            onPress={onClose}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Đóng hướng dẫn"
            className="flex-row items-center gap-1 rounded-full px-3 py-1.5 active:bg-leaf-100"
          >
            <AppText weight="bold" className="text-sm text-ink-muted">
              {isLast ? 'Đóng' : 'Bỏ qua'}
            </AppText>
            <X size={16} color={colors.inkMuted} />
          </Pressable>
        </View>

        {/* Nội dung bước hiện tại */}
        <ScrollView
          className="flex-1"
          contentContainerClassName="px-5 pb-6 pt-3 gap-5"
          showsVerticalScrollIndicator={false}
        >
          <View className="items-center gap-3 pt-2">
            <View className={cn('h-20 w-20 items-center justify-center rounded-3xl', step.iconBg)}>
              <Icon size={38} color={step.iconColor} />
            </View>

            <View className="rounded-full border border-leaf-200 bg-white px-3 py-1">
              <AppText weight="bold" className="text-xs text-leaf-700">
                {step.badge}
              </AppText>
            </View>

            <AppText weight="extrabold" className="text-center text-2xl leading-tight text-leaf-900">
              {step.title}
            </AppText>

            <AppText className="max-w-[340px] text-center text-sm leading-relaxed text-ink-muted">
              {step.description}
            </AppText>
          </View>

          {/* 3 gạch đầu dòng thực hành */}
          <View className="gap-3 rounded-panel border border-line bg-white p-4">
            {step.tips.map((tip, i) => (
              <View key={i} className={cn('flex-row items-start gap-2.5', i > 0 && 'border-t border-line/70 pt-3')}>
                <View className="mt-0.5">
                  <CheckCircle2 size={18} color={colors.leaf700} />
                </View>
                <AppText className="flex-1 text-sm leading-relaxed text-ink">
                  {tip}
                </AppText>
              </View>
            ))}
          </View>
        </ScrollView>

        {/* Thanh tiến độ & nút điều hướng lớn */}
        <View className="gap-4 border-t border-line bg-[#fcf9f1] px-5 pb-6 pt-4">
          <View className="flex-row items-center justify-center gap-2">
            {GUIDE_STEPS.map((s, i) => (
              <Pressable
                key={s.id}
                onPress={() => setIndex(i)}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={`Bước ${i + 1}: ${s.badge}`}
                className={cn(
                  'h-2.5 rounded-full',
                  i === index ? 'w-7 bg-leaf-700' : 'w-2.5 bg-leaf-200',
                )}
              />
            ))}
          </View>

          <View className="flex-row items-center gap-3">
            {!isFirst && (
              <Pressable
                onPress={handlePrev}
                accessibilityRole="button"
                accessibilityLabel="Bước trước"
                className="min-h-[50px] flex-row items-center justify-center gap-1 rounded-full border border-line-strong bg-white px-5 active:bg-leaf-50"
              >
                <ChevronLeft size={18} color={colors.ink} />
                <AppText weight="bold" className="text-sm text-ink">
                  Trước
                </AppText>
              </Pressable>
            )}

            <Pressable
              onPress={handleNext}
              accessibilityRole="button"
              accessibilityLabel={isLast ? 'Bắt đầu bán hàng' : 'Bước tiếp theo'}
              className="min-h-[50px] flex-1 flex-row items-center justify-center gap-1.5 rounded-full bg-leaf-700 px-6 shadow-xs active:bg-leaf-800"
            >
              <AppText weight="extrabold" className="text-sm text-white">
                {isLast ? 'Bắt đầu bán hàng' : 'Tiếp theo'}
              </AppText>
              {!isLast && <ChevronRight size={18} color="#ffffff" />}
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  )
}

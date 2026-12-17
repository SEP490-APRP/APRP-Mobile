import { Image, Pressable, useWindowDimensions, View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { ShoppingBasket } from 'lucide-react-native'
import { AppText } from '@/components/ui'

const crateImage = require('../../../../assets/images/home-hero-crate-v2.jpg')

/** Hero trang chủ: bỏ badge đầu trang, tiêu đề lớn + nút mua giống Web và ảnh thùng rau củ phóng to cân đối như mẫu. */
export function HomeHero({ onShop }: { onShop: () => void }) {
  const { width } = useWindowDimensions()
  const imgHeight = Math.max(230, Math.min(310, Math.round(width * 0.66)))

  return (
    <View className="relative overflow-hidden bg-[#254017] pt-5">
      {/* Đám mây mềm và cánh chim góc phải cho bầu trời sinh động */}
      <View pointerEvents="none" className="absolute right-6 top-20 z-10 flex-row items-end opacity-30">
        <View className="h-5 w-5 rounded-full bg-white" />
        <View className="-ml-2.5 h-8 w-8 rounded-full bg-white" />
        <View className="-ml-2 h-6 w-6 rounded-full bg-white" />
      </View>

      <View pointerEvents="none" className="absolute right-4 top-[148px] z-10">
        <Svg width={92} height={64} viewBox="0 0 92 64">
          <Path
            d="M14 22 Q20 15 26 21 Q32 15 38 22"
            fill="none"
            stroke="rgba(255,255,255,0.45)"
            strokeWidth={2}
            strokeLinecap="round"
          />
          <Path
            d="M48 12 Q53 6 58 11 Q63 6 68 12"
            fill="none"
            stroke="rgba(255,255,255,0.38)"
            strokeWidth={1.8}
            strokeLinecap="round"
          />
          <Path
            d="M36 38 Q40 33 44 37 Q48 33 52 38"
            fill="none"
            stroke="rgba(255,255,255,0.32)"
            strokeWidth={1.6}
            strokeLinecap="round"
          />
        </Svg>
      </View>

      <View pointerEvents="none" className="absolute right-12 top-[210px] z-10 flex-row items-end opacity-20">
        <View className="h-4 w-4 rounded-full bg-white" />
        <View className="-ml-2 h-6 w-6 rounded-full bg-white" />
        <View className="-ml-1.5 h-4 w-4 rounded-full bg-white" />
      </View>

      <View className="z-10 px-5">
        <AppText weight="extrabold" className="text-[32px] leading-[38px] tracking-tight text-white">
          Nông sản xấu mã{'\n'}
          <AppText weight="extrabold" className="text-[32px] leading-[38px] text-[#ffba41]">
            Ngon thật,{'\n'}Rẻ thật.
          </AppText>
        </AppText>

        <AppText className="mt-2.5 max-w-[315px] text-[13px] leading-[19px] text-white/85">
          Cứu rau củ lỡ “mất dáng”, bảo vệ túi tiền{'\n'}
          gia đình và giúp bà con nông dân{'\n'}
          bán trọn vẹn từng mùa vụ tươi ngon.
        </AppText>

        {/* Nút CTA xanh lá (#4a7c2f) giống hệt nút trên Web */}
        <Pressable
          onPress={onShop}
          accessibilityRole="button"
          accessibilityLabel="Mua ngay hôm nay"
          className="mt-4 flex-row items-center gap-2 self-start rounded-full bg-[#4a7c2f] px-6 py-3 shadow-sm active:bg-[#326318]"
        >
          <ShoppingBasket size={18} color="#ffffff" />
          <AppText weight="bold" className="text-sm text-white">
            Mua ngay hôm nay
          </AppText>
        </Pressable>
      </View>

      {/* Ảnh thùng nông sản phóng to cân đối ~85% bề ngang, kéo sát lên gần nút mua */}
      <View className="-mt-14 w-full items-center overflow-hidden">
        <Image
          source={crateImage}
          resizeMode="cover"
          accessibilityLabel="Thùng nông sản tươi CapNong trên nền nông trại xanh"
          style={{ width: '118%', height: imgHeight }}
        />
      </View>

      {/* Thẻ 2 cột số liệu trên cùng nền #254017 */}
      <View className="-mt-4 px-5 pb-5">
        <View className="flex-row rounded-2xl border border-[#e5e2da] bg-[#fcf9f1] py-3 shadow-sm">
          <View className="flex-1 border-r border-[#e5e2da] px-4">
            <AppText className="text-[11px] text-[#42493c]">Đơn giải cứu</AppText>
            <AppText weight="extrabold" className="mt-0.5 text-[22px] leading-7 text-[#326318]">
              12.000+
            </AppText>
            <AppText weight="semibold" className="mt-0.5 text-[11px] text-[#4a7c2f]">
              500+ Nhà vườn liên kết
            </AppText>
          </View>

          <View className="flex-1 px-4">
            <AppText className="text-[11px] text-[#42493c]">Tránh lãng phí</AppText>
            <AppText weight="extrabold" className="mt-0.5 text-[22px] leading-7 text-[#1c1c17]">
              30 Tấn
            </AppText>
            <AppText weight="semibold" className="mt-0.5 text-[11px] text-[#4a7c2f]">
              Thu hoạch mỗi ngày
            </AppText>
          </View>
        </View>
      </View>
    </View>
  )
}

import { Image } from 'expo-image'
import { useRef, useState } from 'react'
import { FlatList, Pressable, useWindowDimensions, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AppText } from './AppText'

const SLIDES = [
  {
    id: 'farmer',
    image: require('../../../assets/images/onboarding-farmer.jpg'),
    title: 'Nông sản chuẩn vườn\nKiểm định minh bạch',
    description:
      'Kết nối trực tiếp với hơn 500+ nhà vườn, kiểm định độ tươi bằng AI trước khi giao đến tay bạn.',
  },
  {
    id: 'buyer',
    image: require('../../../assets/images/onboarding-buyer.jpg'),
    title: 'Đặt hàng tiện lợi\nGiải cứu mùa vụ',
    description:
      'Chọn rau củ tươi, Combo tiết kiệm hay tham gia chiến dịch giải cứu chỉ với vài chạm ngay trên điện thoại.',
  },
] as const

/** Màn hình Onboarding 2 bước sau SplashIntro, phong cách tối giản giống mẫu GreenGo. */
export function CapNongOnboarding({ onDone }: { onDone: () => void }) {
  const { width } = useWindowDimensions()
  const listRef = useRef<FlatList<(typeof SLIDES)[number]>>(null)
  const [index, setIndex] = useState(0)

  const onViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: Array<{ index?: number | null }> }) => {
      const first = viewableItems[0]?.index
      if (typeof first === 'number') setIndex(first)
    },
  ).current

  const isLast = index === SLIDES.length - 1

  const handleNext = () => {
    if (isLast) {
      onDone()
      return
    }
    const next = index + 1
    listRef.current?.scrollToIndex({ index: next, animated: true })
    setIndex(next)
  }

  return (
    <SafeAreaView
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 990,
        backgroundColor: '#fcf9f1',
      }}
      edges={['top', 'bottom']}
    >
      {/* Nút Bỏ qua góc trên phải */}
      <View className="flex-row items-center justify-end px-5 pt-2">
        {!isLast ? (
          <Pressable
            onPress={onDone}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Bỏ qua giới thiệu"
            className="rounded-full px-3 py-1.5 active:bg-[#e3f1da]"
          >
            <AppText weight="bold" style={{ color: '#5f6b57' }} className="text-sm">
              Bỏ qua
            </AppText>
          </Pressable>
        ) : (
          <View className="h-8" />
        )}
      </View>

      {/* 2 slide nhân vật 3D */}
      <FlatList
        ref={listRef}
        data={SLIDES}
        keyExtractor={(item) => item.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={{ itemVisiblePercentThreshold: 55 }}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        renderItem={({ item }) => {
          const imgSize = Math.min(width - 48, 310)
          return (
            <View style={{ width }} className="flex-1 items-center justify-center px-6">
              <Image
                source={item.image}
                contentFit="contain"
                style={{ width: imgSize, height: imgSize, borderRadius: 28 }}
                accessibilityLabel={item.title}
              />

              <AppText
                weight="extrabold"
                style={{ color: '#254b12' }}
                className="mt-6 text-center text-[25px] leading-[32px]"
              >
                {item.title}
              </AppText>
              <AppText
                style={{ color: '#5f6b57' }}
                className="mt-2.5 max-w-[310px] text-center text-sm leading-relaxed"
              >
                {item.description}
              </AppText>
            </View>
          )
        }}
      />

      {/* Dấu chấm & nút NEXT / START dạng viên thuốc xanh */}
      <View className="items-center gap-5 px-8 pb-8 pt-2">
        <View className="flex-row items-center justify-center gap-2">
          {SLIDES.map((s, i) => (
            <View
              key={s.id}
              className={
                i === index
                  ? 'h-2 w-6 rounded-full bg-[#4a7c2f]'
                  : 'h-2 w-2 rounded-full bg-[#cfe6c4]'
              }
            />
          ))}
        </View>

        <Pressable
          onPress={handleNext}
          accessibilityRole="button"
          accessibilityLabel={isLast ? 'Bắt đầu ngay' : 'Tiếp theo'}
          style={{ backgroundColor: '#326318' }}
          className="w-full max-w-[260px] items-center justify-center rounded-full py-3.5 shadow-sm active:opacity-90"
        >
          <AppText weight="extrabold" style={{ color: '#ffffff' }} className="text-sm uppercase tracking-wider">
            {isLast ? 'Bắt đầu ngay' : 'Tiếp theo'}
          </AppText>
        </Pressable>
      </View>
    </SafeAreaView>
  )
}

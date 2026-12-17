import { Image } from 'expo-image'
import { router } from 'expo-router'
import { ArrowRight, Flame } from 'lucide-react-native'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Animated, Easing, PanResponder, Pressable, useWindowDimensions, View } from 'react-native'
import { AppText } from '@/components/ui'
import type { CampaignResponse } from '@/services'
import { useCampaignsByPhase, useHomeBanners } from '../hooks/useCampaignQueries'
import { formatVnd } from '../utils/campaignFormat'

const fallbackCover = require('../../../../assets/images/hero-farmer.jpg')

const THEME_STYLES = {
  ORANGE: {
    soft: '#fff1e2',
    border: '#f7cfa9',
    accent: '#d95409',
    burst: '#d32f2f',
    ctaBg: '#ffea79',
    ctaText: '#1c2216',
  },
  GREEN: {
    soft: '#e6fffa',
    border: '#99f6e4',
    accent: '#0f766e',
    burst: '#ea580c',
    ctaBg: '#ffea79',
    ctaText: '#1c2216',
  },
  RED: {
    soft: '#fde3df',
    border: '#f5c2bb',
    accent: '#b71c1c',
    burst: '#326318',
    ctaBg: '#ffea79',
    ctaText: '#1c2216',
  },
} as const

const CARD_GAP = 12
const AUTO_SLIDE_MS = 4500

/** Banner chiến dịch trên Trang chủ đồng bộ bảng màu & bố cục 2 tầng như bản web, trượt mượt bằng native driver. */
export function HomeCampaignBanner() {
  const { width } = useWindowDimensions()
  const banners = useHomeBanners()
  const ongoing = useCampaignsByPhase('ONGOING', 0, 6)
  const [activeIndex, setActiveIndex] = useState(0)
  const activeRef = useRef(0)
  const draggingRef = useRef(false)
  const translateX = useRef(new Animated.Value(0)).current

  const fromHomeBanners = (banners.data?.campaigns ?? []).filter((c) => c.bannerOnHome !== false)
  const fromOngoing = (ongoing.data?.content ?? []).filter(
    (c) => c.status === 'ACTIVE' && c.bannerOnHome !== false && Date.parse(c.cutoffAt) > Date.now(),
  )
  const list: CampaignResponse[] = fromHomeBanners.length > 0 ? fromHomeBanners : fromOngoing

  const cardWidth = Math.round(width - 40)
  const snapInterval = cardWidth + CARD_GAP

  const slideTo = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(Math.max(0, list.length - 1), index))
      activeRef.current = clamped
      setActiveIndex(clamped)
      Animated.timing(translateX, {
        toValue: -clamped * snapInterval,
        duration: 650,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }).start()
    },
    [list.length, snapInterval, translateX],
  )

  const listLenRef = useRef(list.length)
  const snapRef = useRef(snapInterval)
  const slideToRef = useRef(slideTo)
  listLenRef.current = list.length
  snapRef.current = snapInterval
  slideToRef.current = slideTo

  useEffect(() => {
    if (list.length <= 1) {
      activeRef.current = 0
      setActiveIndex(0)
      translateX.setValue(0)
      return
    }
    const timer = setInterval(() => {
      if (draggingRef.current) return
      const next = (activeRef.current + 1) % list.length
      slideTo(next)
    }, AUTO_SLIDE_MS)
    return () => clearInterval(timer)
  }, [list.length, slideTo, translateX])

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) =>
        listLenRef.current > 1 && Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
      onPanResponderGrant: () => {
        draggingRef.current = true
        translateX.stopAnimation()
      },
      onPanResponderMove: (_, g) => {
        const step = snapRef.current
        const base = -activeRef.current * step
        const minX = -(listLenRef.current - 1) * step - 24
        const maxX = 24
        translateX.setValue(Math.max(minX, Math.min(maxX, base + g.dx)))
      },
      onPanResponderRelease: (_, g) => {
        draggingRef.current = false
        if (g.dx < -40 || g.vx < -0.35) {
          slideToRef.current(activeRef.current + 1)
        } else if (g.dx > 40 || g.vx > 0.35) {
          slideToRef.current(activeRef.current - 1)
        } else {
          slideToRef.current(activeRef.current)
        }
      },
      onPanResponderTerminate: () => {
        draggingRef.current = false
        slideToRef.current(activeRef.current)
      },
    }),
  ).current

  if (!list.length) return null

  return (
    <View className="gap-2.5">
      <View className="overflow-hidden" {...panResponder.panHandlers}>
        <Animated.View
          style={{
            flexDirection: 'row',
            gap: CARD_GAP,
            transform: [{ translateX }],
          }}
        >
      {list.map((c) => {
        const themeKey = c.bannerTheme ?? 'ORANGE'
        const palette = THEME_STYLES[themeKey] ?? THEME_STYLES.ORANGE
        const isImageBanner = c.bannerMode === 'IMAGE' && !!c.bannerImageUrl

        if (isImageBanner) {
          return (
            <Pressable
              key={c.campaignId}
              onPress={() => router.push(`/buyer/campaign/${c.campaignId}` as never)}
              accessibilityRole="button"
              accessibilityLabel={`Xem chiến dịch ${c.bannerHeadline || c.title}`}
              style={{ width: cardWidth }}
              className="h-44 overflow-hidden rounded-2xl border border-line active:opacity-90"
            >
              <Image
                source={{ uri: c.bannerImageUrl! }}
                contentFit="cover"
                style={{ width: '100%', height: '100%' }}
              />
              <View className="absolute bottom-2.5 right-2.5 flex-row items-center gap-1 rounded-full bg-[#ffea79] px-3 py-1.5">
                <AppText weight="extrabold" style={{ color: '#1c2216' }} className="text-xs">
                  {c.bannerCtaText || 'Đặt trước ngay'}
                </AppText>
                <ArrowRight size={13} color="#1c2216" />
              </View>
            </Pressable>
          )
        }

        const thumb = c.bannerImageUrl || c.coverImageUrl
        const depositPct = Math.round((c.depositPercent ?? 0.3) * 100)

        return (
          <Pressable
            key={c.campaignId}
            onPress={() => router.push(`/buyer/campaign/${c.campaignId}` as never)}
            accessibilityRole="button"
            accessibilityLabel={`Xem chiến dịch ${c.bannerHeadline || c.title}`}
            style={{ width: cardWidth, borderColor: palette.border, borderWidth: 1 }}
            className="overflow-hidden rounded-2xl active:opacity-95"
          >
            {/* Tầng trên nền sáng dịu theo theme web */}
            <View style={{ backgroundColor: palette.soft }} className="flex-row items-center gap-3 p-3.5">
              <View className="min-w-0 flex-1 gap-1.5">
                <View
                  style={{ backgroundColor: palette.burst }}
                  className="flex-row items-center gap-1 self-start rounded-full px-2.5 py-0.5"
                >
                  <Flame size={11} color="#ffffff" />
                  <AppText weight="extrabold" numberOfLines={1} style={{ color: '#ffffff' }} className="text-[10px] uppercase">
                    {c.bannerBadge || `Chỉ cọc ${depositPct}%`}
                  </AppText>
                </View>

                <AppText weight="extrabold" numberOfLines={2} style={{ color: '#1c2216' }} className="text-base leading-snug">
                  {c.bannerHeadline || c.title}
                </AppText>

                <AppText numberOfLines={1} style={{ color: '#475569' }} className="text-xs">
                  {c.bannerSubline || `${c.approvedFarmCount || 1} nhà vườn đang chờ bạn đặt trước`}
                </AppText>
              </View>

              <Image
                source={thumb ? { uri: thumb } : fallbackCover}
                contentFit="cover"
                style={{ width: 84, height: 84, borderRadius: 14, borderWidth: 2, borderColor: '#ffffff' }}
              />
            </View>

            {/* Tầng dưới nền màu chủ đề đậm */}
            <View
              style={{ backgroundColor: palette.accent }}
              className="flex-row items-center justify-between gap-2 px-3.5 py-2.5"
            >
              <View className="flex-row items-baseline gap-1.5">
                <AppText weight="extrabold" style={{ color: '#ffea79' }} className="text-sm">
                  {formatVnd(c.rescuePricePerKg)}/kg
                </AppText>
                <AppText style={{ color: 'rgba(255,255,255,0.85)' }} className="text-[11px]">
                  · {Math.round(c.progressPercent ?? 0)}% đã đặt
                </AppText>
              </View>

              <View
                style={{ backgroundColor: palette.ctaBg }}
                className="flex-row items-center gap-1 rounded-full px-3 py-1.5"
              >
                <AppText weight="extrabold" style={{ color: palette.ctaText }} className="text-[11px] uppercase">
                  {c.bannerCtaText || 'Đặt trước ngay'}
                </AppText>
                <ArrowRight size={12} color={palette.ctaText} />
              </View>
            </View>
          </Pressable>
        )
      })}
        </Animated.View>
      </View>

      {list.length > 1 && (
        <View className="flex-row items-center justify-center gap-1.5">
          {list.map((c, idx) => (
            <Pressable
              key={c.campaignId}
              onPress={() => slideTo(idx)}
              accessibilityRole="button"
              accessibilityLabel={`Xem banner ${idx + 1}`}
              hitSlop={6}
              className={
                idx === activeIndex
                  ? 'h-1.5 w-4 rounded-full bg-leaf-700'
                  : 'h-1.5 w-1.5 rounded-full bg-line-strong'
              }
            />
          ))}
        </View>
      )}
    </View>
  )
}

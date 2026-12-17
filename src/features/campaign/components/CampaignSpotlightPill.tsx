import AsyncStorage from '@react-native-async-storage/async-storage'
import { Image } from 'expo-image'
import { router, usePathname } from 'expo-router'
import { ChevronRight, Clock, Leaf, X } from 'lucide-react-native'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Animated, Easing, Modal, Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { AppText } from '@/components/ui'
import type { CampaignResponse } from '@/services'
import { useCampaignsByPhase, useHomeBanners } from '../hooks/useCampaignQueries'
import { formatVnd } from '../utils/campaignFormat'

const fallbackCover = require('../../../../assets/images/hero-farmer.jpg')
const logoIcon = require('../../../../assets/images/logo-icon.png')

const SEEN_KEY = 'capnong.campaignSpotlight.seen'

const HIDDEN_PATTERN =
  /^\/buyer\/(?:chatbot|checkout|payment|campaign-orders|campaign-map|tracking\/|return-tracking\/|meal-plan(?:\/|$)|messages\/|campaign\/)/

const THEME_COLORS = {
  ORANGE: { bg: '#d95409', soft: '#fff1e2', border: '#f7cfa9', ring: '#ff7a18', badge: '#d32f2f' },
  GREEN: { bg: '#0f766e', soft: '#e6fffa', border: '#99f6e4', ring: '#14b8a6', badge: '#ea580c' },
  RED: { bg: '#b71c1c', soft: '#fde3df', border: '#f5c2bb', ring: '#ff7a59', badge: '#326318' },
} as const

function seenKeyOf(c: { campaignId: number; bannerUpdatedAt?: string | null }) {
  return `${c.campaignId}@${c.bannerUpdatedAt ?? ''}`
}

function formatCountdown(cutoffAt?: string | null): string {
  if (!cutoffAt) return 'Đang mở'
  const diff = Math.max(0, Date.parse(cutoffAt) - Date.now())
  if (!Number.isFinite(diff) || diff <= 0) return '00:00:00'
  const totalSec = Math.floor(diff / 1000)
  const days = Math.floor(totalSec / 86400)
  const hrs = Math.floor((totalSec % 86400) / 3600)
  const mins = Math.floor((totalSec % 3600) / 60)
  const secs = totalSec % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  if (days > 0) return `${days}n ${pad(hrs)}:${pad(mins)}`
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`
}

/** Nút nổi chiến dịch góc phải kèm badge MỚI + Popup quảng bá khi có chiến dịch mới chưa xem. */
export function CampaignSpotlightPill() {
  const pathname = usePathname()
  const insets = useSafeAreaInsets()
  const homeBanners = useHomeBanners()
  const ongoing = useCampaignsByPhase('ONGOING', 0, 6)

  const campaigns: CampaignResponse[] = useMemo(() => {
    const fromBanner = (homeBanners.data?.campaigns ?? []).filter((c) => c.bannerOnHome !== false)
    const fromOngoing = (ongoing.data?.content ?? []).filter(
      (c) => c.status === 'ACTIVE' && c.bannerOnHome !== false && Date.parse(c.cutoffAt) > Date.now(),
    )
    return fromBanner.length > 0 ? fromBanner : fromOngoing
  }, [homeBanners.data, ongoing.data])

  const campaign = campaigns[0]
  const [expanded, setExpanded] = useState(false)
  const [popupOpen, setPopupOpen] = useState(false)
  const [countdown, setCountdown] = useState(() => formatCountdown(campaign?.cutoffAt))
  const anim = useRef(new Animated.Value(0)).current
  const checkedSeenRef = useRef(false)

  // Tự bật popup sau 1.5s nếu có chiến dịch mới mà user chưa xem
  useEffect(() => {
    if (!campaign || checkedSeenRef.current || HIDDEN_PATTERN.test(pathname)) return
    checkedSeenRef.current = true
    let timer: ReturnType<typeof setTimeout> | undefined
    AsyncStorage.getItem(SEEN_KEY)
      .then((raw) => {
        const parsed = raw ? (JSON.parse(raw) as unknown) : []
        const seen = Array.isArray(parsed) ? parsed.map(String) : []
        const key = seenKeyOf(campaign)
        if (!seen.includes(key)) {
          timer = setTimeout(() => setPopupOpen(true), 1500)
        }
      })
      .catch(() => {
        timer = setTimeout(() => setPopupOpen(true), 1500)
      })
    return () => {
      if (timer) clearTimeout(timer)
    }
  }, [campaign, pathname])

  const markSeen = async () => {
    if (!campaign) return
    try {
      const raw = await AsyncStorage.getItem(SEEN_KEY)
      const parsed = raw ? (JSON.parse(raw) as unknown) : []
      const seen = Array.isArray(parsed) ? parsed.map(String) : []
      const next = Array.from(new Set([...seen, ...campaigns.map(seenKeyOf)])).slice(-50)
      await AsyncStorage.setItem(SEEN_KEY, JSON.stringify(next))
    } catch {
      /* bỏ qua lỗi lưu local */
    }
  }

  const closePopup = () => {
    void markSeen()
    setPopupOpen(false)
  }

  const openCampaignFromPopup = () => {
    if (!campaign) return
    void markSeen()
    setPopupOpen(false)
    router.push(`/buyer/campaign/${campaign.campaignId}` as never)
  }

  useEffect(() => {
    if (!campaign) return
    setCountdown(formatCountdown(campaign.cutoffAt))
    const timer = setInterval(() => {
      setCountdown(formatCountdown(campaign.cutoffAt))
    }, 1000)
    return () => clearInterval(timer)
  }, [campaign])

  useEffect(() => {
    if (!campaign) return
    const toggle = setInterval(() => {
      setExpanded((prev) => !prev)
    }, 10_000)
    return () => clearInterval(toggle)
  }, [campaign])

  useEffect(() => {
    Animated.timing(anim, {
      toValue: expanded ? 1 : 0,
      duration: 500,
      easing: Easing.inOut(Easing.ease),
      useNativeDriver: false,
    }).start()
  }, [expanded, anim])

  if (!campaign || HIDDEN_PATTERN.test(pathname)) return null

  const themeKey = campaign.bannerTheme ?? 'ORANGE'
  const palette = THEME_COLORS[themeKey] ?? THEME_COLORS.ORANGE
  const thumbUri = campaign.bannerImageUrl || campaign.coverImageUrl
  const headline = campaign.bannerHeadline || campaign.productName || campaign.title
  const subline =
    campaign.bannerSubline ||
    `${campaign.approvedFarmCount || 1} nhà vườn đang chờ bạn đặt trước`
  const depositPct = Math.round((campaign.depositPercent ?? 0.3) * 100)

  const textWidth = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 152],
  })
  const textMargin = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 8],
  })
  const rightPad = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [4, 14],
  })

  return (
    <>
      <View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          right: 16,
          bottom: 154 + insets.bottom,
          zIndex: 40,
        }}
      >
        <Pressable
          onPress={() => setPopupOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={`Mở quảng bá chiến dịch ${headline}`}
        >
          <Animated.View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              height: 54,
              borderRadius: 27,
              borderWidth: 2,
              borderColor: '#ffffff',
              backgroundColor: palette.bg,
              paddingLeft: 4,
              paddingRight: rightPad,
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.22,
              shadowRadius: 8,
              elevation: 8,
            }}
          >
            {/* Vòng tròn ảnh kèm badge MỚI */}
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                backgroundColor: '#ffffff',
                borderWidth: 2.5,
                borderColor: palette.ring,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Image
                source={thumbUri ? { uri: thumbUri } : fallbackCover}
                contentFit="cover"
                style={{ width: 36, height: 36, borderRadius: 18 }}
              />
              <View
                style={{
                  position: 'absolute',
                  left: -7,
                  top: -6,
                  borderRadius: 999,
                  borderWidth: 1.5,
                  borderColor: '#ffffff',
                  backgroundColor: '#d32f2f',
                  paddingHorizontal: 5,
                  paddingVertical: 1.5,
                }}
              >
                <AppText weight="extrabold" style={{ color: '#ffffff' }} className="text-[8px] leading-none">
                  MỚI
                </AppText>
              </View>
            </View>

            <Animated.View
              style={{
                width: textWidth,
                marginLeft: textMargin,
                opacity: anim,
                overflow: 'hidden',
              }}
            >
              <AppText weight="bold" numberOfLines={1} style={{ color: '#ffffff' }} className="text-[11px]">
                {headline}
              </AppText>
              <View className="mt-0.5 flex-row items-center gap-1">
                <Clock size={11} color="#ffea79" />
                <AppText weight="extrabold" numberOfLines={1} style={{ color: '#ffea79' }} className="text-[11px]">
                  {countdown}
                </AppText>
              </View>
            </Animated.View>
          </Animated.View>
        </Pressable>
      </View>

      {/* Popup quảng bá chiến dịch giống mẫu web */}
      <Modal
        visible={popupOpen}
        transparent
        animationType="fade"
        onRequestClose={closePopup}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(15, 22, 10, 0.72)',
            justifyContent: 'center',
            alignItems: 'center',
            paddingHorizontal: 22,
          }}
        >
          <Pressable
            onPress={closePopup}
            style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
            accessibilityLabel="Đóng quảng bá chiến dịch"
          />

          <View className="relative w-full max-w-[350px]">
            {/* Nút X đóng ở góc trên phải */}
            <Pressable
              onPress={closePopup}
              accessibilityRole="button"
              accessibilityLabel="Đóng"
              style={{
                position: 'absolute',
                right: -8,
                top: -12,
                zIndex: 20,
                width: 34,
                height: 34,
                borderRadius: 17,
                backgroundColor: '#252920',
                borderWidth: 2,
                borderColor: '#ffffff',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <X size={16} color="#ffffff" />
            </Pressable>

            <View style={{ backgroundColor: palette.soft }} className="overflow-hidden rounded-[26px]">
              {/* Phần trên nền sáng theo theme web */}
              <View className="px-4 pb-5 pt-4">
                <View className="mb-3 flex-row items-center justify-between gap-2">
                  <View style={{ borderColor: palette.border }} className="flex-row items-center gap-1.5 rounded-full border bg-white px-3 py-1">
                    <Leaf size={12} color={palette.bg} />
                    <AppText weight="bold" style={{ color: palette.bg }} className="text-[11px]">
                      Còn {countdown}
                    </AppText>
                  </View>
                  <View
                    style={{ backgroundColor: palette.badge }}
                    className="rounded-full px-3 py-1"
                  >
                    <AppText weight="extrabold" style={{ color: '#ffffff' }} className="text-[11px] uppercase">
                      Chỉ cọc {depositPct}%
                    </AppText>
                  </View>
                </View>

                <View className="relative h-40 overflow-hidden rounded-2xl bg-leaf-100">
                  <Image
                    source={thumbUri ? { uri: thumbUri } : fallbackCover}
                    contentFit="cover"
                    style={{ width: '100%', height: '100%' }}
                  />
                  <View
                    style={{
                      position: 'absolute',
                      right: 10,
                      bottom: 24,
                      width: 44,
                      height: 44,
                      borderRadius: 22,
                      backgroundColor: '#ffffff',
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderWidth: 2,
                      borderColor: '#f3efe6',
                    }}
                  >
                    <Image source={logoIcon} contentFit="contain" style={{ width: 28, height: 28 }} />
                  </View>
                </View>

                <View className="-mt-6 rounded-2xl bg-white px-4 py-3.5 shadow-sm">
                  <AppText weight="extrabold" numberOfLines={2} className="text-center text-lg leading-snug text-ink">
                    {headline}
                  </AppText>
                  <AppText numberOfLines={2} className="mt-1 text-center text-xs text-ink-muted">
                    {subline}
                  </AppText>
                </View>
              </View>

              {/* Phần dưới theo màu chủ đề */}
              <View style={{ backgroundColor: palette.bg }} className="gap-3 px-4 pb-4 pt-4">
                <View className="flex-row gap-2.5">
                  <View className="flex-1 items-center rounded-2xl border border-white/25 bg-white/10 px-3 py-2.5">
                    <AppText style={{ color: 'rgba(255,255,255,0.85)' }} className="text-[11px]">
                      Giá giải cứu
                    </AppText>
                    <AppText weight="extrabold" style={{ color: '#ffea79' }} className="mt-0.5 text-base">
                      {formatVnd(campaign.rescuePricePerKg)}/kg
                    </AppText>
                  </View>
                  <View className="flex-1 items-center rounded-2xl border border-white/25 bg-white/10 px-3 py-2.5">
                    <AppText style={{ color: 'rgba(255,255,255,0.85)' }} className="text-[11px]">
                      Đã đặt · Thùng
                    </AppText>
                    <AppText weight="extrabold" style={{ color: '#ffffff' }} className="mt-0.5 text-base">
                      {Math.round(campaign.progressPercent ?? 0)}% · 5–15kg
                    </AppText>
                  </View>
                </View>

                <Pressable
                  onPress={openCampaignFromPopup}
                  accessibilityRole="button"
                  accessibilityLabel={campaign.bannerCtaText || 'Đặt trước ngay'}
                  style={{
                    backgroundColor: '#ffea79',
                    borderRadius: 999,
                    paddingVertical: 14,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    shadowColor: '#000',
                    shadowOffset: { width: 0, height: 2 },
                    shadowOpacity: 0.14,
                    shadowRadius: 4,
                    elevation: 3,
                  }}
                >
                  <AppText weight="extrabold" style={{ color: '#134e4a' }} className="text-sm uppercase">
                    {campaign.bannerCtaText || 'ĐẶT TRƯỚC NGAY'}
                  </AppText>
                  <ChevronRight size={16} color="#134e4a" />
                </Pressable>

                <AppText style={{ color: 'rgba(255,255,255,0.9)' }} className="text-center text-[11px]">
                  Hoàn 100% tiền cọc về ví nếu chưa đủ ngưỡng khi chốt
                </AppText>
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </>
  )
}

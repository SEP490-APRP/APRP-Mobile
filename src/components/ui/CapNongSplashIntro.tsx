import { Image } from 'expo-image'
import { useEffect, useRef, useState } from 'react'
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native'
import Svg, { Circle, Ellipse, Path } from 'react-native-svg'
import { AppText } from './AppText'

const logoIcon = require('../../../assets/images/logo-icon.png')

/**
 * Màn hình chuyển động mở đầu khi vừa vào app CapNong:
 * Logo giỏ nông sản lướt vào từ bên trái kèm độ nảy nhẹ, vòng sóng xanh lan tỏa,
 * tên thương hiệu hiện dần rồi mờ mượt để vào màn Đăng nhập / Trang chủ.
 */
export function CapNongSplashIntro({
  ready,
  onFinish,
}: {
  ready: boolean
  onFinish: () => void
}) {
  const { width } = useWindowDimensions()
  const [minElapsed, setMinElapsed] = useState(false)

  const logoX = useRef(new Animated.Value(-140)).current
  const logoY = useRef(new Animated.Value(0)).current
  const logoScale = useRef(new Animated.Value(0.75)).current
  const logoRotate = useRef(new Animated.Value(-10)).current

  const ringScale = useRef(new Animated.Value(0.6)).current
  const ringOpacity = useRef(new Animated.Value(0)).current

  const textOpacity = useRef(new Animated.Value(0)).current
  const textY = useRef(new Animated.Value(18)).current

  const hillY = useRef(new Animated.Value(48)).current
  const hillOpacity = useRef(new Animated.Value(0)).current
  const sway = useRef(new Animated.Value(0)).current

  const birdsX = useRef(new Animated.Value(-80)).current
  const birdsY = useRef(new Animated.Value(0)).current
  const logoExitY = useRef(new Animated.Value(0)).current

  const barScaleX = useRef(new Animated.Value(0.05)).current
  const containerOpacity = useRef(new Animated.Value(1)).current

  useEffect(() => {
    // 1. Logo lướt vào từ trái + nảy nhẹ
    Animated.parallel([
      Animated.spring(logoX, {
        toValue: 0,
        tension: 48,
        friction: 7,
        useNativeDriver: true,
      }),
      Animated.spring(logoScale, {
        toValue: 1,
        tension: 55,
        friction: 6,
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.timing(logoRotate, {
          toValue: 6,
          duration: 380,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.spring(logoRotate, {
          toValue: 0,
          tension: 70,
          friction: 6,
          useNativeDriver: true,
        }),
      ]),
      // Nhịp nhún nhẹ theo vòng lặp
      Animated.loop(
        Animated.sequence([
          Animated.timing(logoY, {
            toValue: -6,
            duration: 550,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(logoY, {
            toValue: 0,
            duration: 550,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ]),
      ),
      // Vòng sóng xanh lan tỏa
      Animated.sequence([
        Animated.delay(220),
        Animated.parallel([
          Animated.timing(ringOpacity, {
            toValue: 0.75,
            duration: 350,
            useNativeDriver: true,
          }),
          Animated.timing(ringScale, {
            toValue: 1.25,
            duration: 900,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
      ]),
      // Tên thương hiệu hiện lên
      Animated.sequence([
        Animated.delay(350),
        Animated.parallel([
          Animated.timing(textOpacity, {
            toValue: 1,
            duration: 450,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(textY, {
            toValue: 0,
            duration: 450,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
      ]),
      // Đồi cỏ cây trồi lên ở dưới + đung đưa nhẹ
      Animated.parallel([
        Animated.timing(hillOpacity, {
          toValue: 1,
          duration: 500,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.spring(hillY, {
          toValue: 0,
          tension: 45,
          friction: 8,
          useNativeDriver: true,
        }),
      ]),
      Animated.loop(
        Animated.sequence([
          Animated.timing(sway, {
            toValue: 1,
            duration: 900,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(sway, {
            toValue: -1,
            duration: 900,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ]),
      ),
      // Đàn chim bay ngang bầu trời
      Animated.timing(birdsX, {
        toValue: width + 40,
        duration: 2100,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
      }),
      Animated.loop(
        Animated.sequence([
          Animated.timing(birdsY, {
            toValue: -8,
            duration: 420,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(birdsY, {
            toValue: 4,
            duration: 420,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ]),
      ),
      // Thanh tiến trình chạy hết trong ~1.5s
      Animated.timing(barScaleX, {
        toValue: 1,
        duration: 1450,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start()

    const timer = setTimeout(() => setMinElapsed(true), 1650)
    return () => clearTimeout(timer)
  }, [barScaleX, birdsX, birdsY, hillOpacity, hillY, logoRotate, logoScale, logoX, logoY, ringOpacity, ringScale, sway, textOpacity, textY, width])

  useEffect(() => {
    if (!ready || !minElapsed) return
    Animated.parallel([
      // Logo bay nhẹ lên vị trí header màn Đăng nhập
      Animated.timing(logoExitY, {
        toValue: -155,
        duration: 460,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(logoScale, {
        toValue: 0.72,
        duration: 460,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }),
      // Vòng nền & chữ mờ đi trước
      Animated.timing(ringOpacity, {
        toValue: 0,
        duration: 240,
        useNativeDriver: true,
      }),
      Animated.timing(textOpacity, {
        toValue: 0,
        duration: 240,
        useNativeDriver: true,
      }),
      // Đồi cỏ trượt xuống
      Animated.timing(hillY, {
        toValue: 140,
        duration: 420,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      // Nền kem mờ dần lộ màn Đăng nhập
      Animated.sequence([
        Animated.delay(140),
        Animated.timing(containerOpacity, {
          toValue: 0,
          duration: 340,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    ]).start(({ finished }) => {
      if (finished) onFinish()
    })
  }, [ready, minElapsed, containerOpacity, hillY, logoExitY, logoScale, ringOpacity, textOpacity, onFinish])

  const spin = logoRotate.interpolate({
    inputRange: [-15, 15],
    outputRange: ['-15deg', '15deg'],
  })

  const swayDeg = sway.interpolate({
    inputRange: [-1, 1],
    outputRange: ['-5deg', '5deg'],
  })

  const swayOppDeg = sway.interpolate({
    inputRange: [-1, 1],
    outputRange: ['4deg', '-4deg'],
  })

  return (
    <Animated.View
      style={[
        styles.overlay,
        {
          opacity: containerOpacity,
        },
      ]}
    >
      {/* Đàn chim bay lướt ngang bầu trời */}
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: 0,
          top: 110,
          transform: [{ translateX: birdsX }, { translateY: birdsY }],
        }}
      >
        <Svg width={96} height={54} viewBox="0 0 96 54">
          <Path
            d="M10 26 Q17 17 24 25 Q31 17 38 26"
            fill="none"
            stroke="#5e9440"
            strokeWidth={2.4}
            strokeLinecap="round"
          />
          <Path
            d="M46 14 Q52 7 58 13 Q64 7 70 14"
            fill="none"
            stroke="#326318"
            strokeWidth={2.2}
            strokeLinecap="round"
          />
          <Path
            d="M32 40 Q37 34 42 39 Q47 34 52 40"
            fill="none"
            stroke="#88b86a"
            strokeWidth={2}
            strokeLinecap="round"
          />
        </Svg>
      </Animated.View>

      {/* Vòng tròn nền xanh lan tỏa */}
      <View className="items-center justify-center">
        <Animated.View
          style={[
            styles.ringOuter,
            {
              opacity: ringOpacity,
              transform: [{ scale: ringScale }],
            },
          ]}
        />
        <Animated.View style={[styles.ringInner, { opacity: ringOpacity }]} />

        {/* Logo CapNong lướt vào, nhún nhẹ rồi bay lên nối tiếp màn Đăng nhập */}
        <Animated.View
          style={{
            transform: [
              { translateX: logoX },
              { translateY: Animated.add(logoY, logoExitY) },
              { scale: logoScale },
              { rotate: spin },
            ],
          }}
        >
          <Image
            source={logoIcon}
            contentFit="contain"
            style={{ width: 112, height: 112 }}
            accessibilityLabel="Logo CapNong"
          />
        </Animated.View>
      </View>

      {/* Tên thương hiệu & thông điệp */}
      <Animated.View
        style={{
          marginTop: 28,
          alignItems: 'center',
          opacity: textOpacity,
          transform: [{ translateY: textY }],
        }}
      >
        <AppText weight="extrabold" style={{ color: '#254b12' }} className="text-3xl tracking-tight">
          CapNong
        </AppText>
        <AppText weight="semibold" style={{ color: '#5e9440' }} className="mt-1.5 text-sm">
          Nông sản xấu mã · Ngon thật, rẻ thật
        </AppText>
      </Animated.View>

      {/* Thanh chạy mượt phía trên thảm cỏ */}
      <Animated.View style={[styles.barTrack, { opacity: textOpacity }]}>
        <Animated.View
          style={[
            styles.barFill,
            {
              transform: [{ scaleX: barScaleX }],
            },
          ]}
        />
      </Animated.View>

      {/* Thảm cỏ, đồi xanh và mầm cây đung đưa ở đáy màn hình */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.hillsWrap,
          {
            opacity: hillOpacity,
            transform: [{ translateY: hillY }],
          },
        ]}
      >
        {/* Mầm cây trái đung đưa */}
        <Animated.View
          style={{
            position: 'absolute',
            left: 34,
            bottom: 84,
            transform: [{ rotate: swayDeg }],
          }}
        >
          <Svg width={44} height={48} viewBox="0 0 44 48">
            <Path
              d="M22 46 V20 M22 28 Q10 18 6 24 Q10 34 22 32 M22 22 Q34 12 38 18 Q34 28 22 26"
              fill="#5e9440"
              stroke="#326318"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </Animated.View>

        {/* Bụi lá phải đung đưa */}
        <Animated.View
          style={{
            position: 'absolute',
            right: 28,
            bottom: 74,
            transform: [{ rotate: swayOppDeg }],
          }}
        >
          <Svg width={50} height={50} viewBox="0 0 50 50">
            <Path
              d="M25 48 V16 M25 32 Q12 22 8 28 Q13 38 25 36 M25 24 Q38 14 42 20 Q37 30 25 28"
              fill="#4a7c2f"
              stroke="#254b12"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <Circle cx={25} cy={13} r={4} fill="#ffba41" />
          </Svg>
        </Animated.View>

        <Svg width={width} height={120} viewBox="0 0 400 120" preserveAspectRatio="none">
          {/* Đồi xa màu xanh nhạt */}
          <Path
            d="M0 78 Q95 28 210 62 T400 48 L400 120 L0 120 Z"
            fill="#cfe6c4"
          />
          {/* Đồi giữa màu xanh lá */}
          <Path
            d="M0 92 Q120 48 245 78 T400 68 L400 120 L0 120 Z"
            fill="#88b86a"
          />
          {/* Bụi cỏ gần màu xanh đậm */}
          <Path
            d="M0 100 Q80 78 175 96 T400 88 L400 120 L0 120 Z"
            fill="#4a7c2f"
          />
          {/* Bông hoa nhỏ điểm xuyết */}
          <Ellipse cx={118} cy={88} rx={4} ry={4} fill="#ffea79" />
          <Ellipse cx={292} cy={82} rx={3.5} ry={3.5} fill="#ffffff" />
          <Ellipse cx={210} cy={98} rx={3} ry={3} fill="#ffba41" />
        </Svg>
      </Animated.View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 999,
    backgroundColor: '#fcf9f1',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  ringOuter: {
    position: 'absolute',
    width: 156,
    height: 156,
    borderRadius: 78,
    backgroundColor: '#e3f1da',
  },
  ringInner: {
    position: 'absolute',
    width: 124,
    height: 124,
    borderRadius: 62,
    backgroundColor: '#f1f8ec',
    borderWidth: 2,
    borderColor: '#cfe6c4',
  },
  barTrack: {
    position: 'absolute',
    bottom: 142,
    width: 160,
    height: 4,
    borderRadius: 999,
    backgroundColor: '#e3f1da',
    overflow: 'hidden',
  },
  hillsWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 132,
    justifyContent: 'flex-end',
  },
  barFill: {
    width: '100%',
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#326318',
  },
})

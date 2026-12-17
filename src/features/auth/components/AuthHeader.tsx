import { useEffect, useRef } from 'react'
import { Animated, Easing, Image, Pressable, View } from 'react-native'
import { AppText } from '@/components/ui'

const logoIcon = require('../../../../assets/images/logo-icon.png')

export function AuthHeader({
  title,
  subtitle,
  onLogoLongPress,
}: {
  title: string
  subtitle?: string
  onLogoLongPress?: () => void
}) {
  const sway = useRef(new Animated.Value(0)).current
  const bob = useRef(new Animated.Value(0)).current

  useEffect(() => {
    const swayAnim = Animated.loop(
      Animated.sequence([
        Animated.timing(sway, {
          toValue: 1,
          duration: 1100,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(sway, {
          toValue: -1,
          duration: 1100,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    )
    const bobAnim = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, {
          toValue: -4,
          duration: 750,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(bob, {
          toValue: 2,
          duration: 750,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    )
    swayAnim.start()
    bobAnim.start()
    return () => {
      swayAnim.stop()
      bobAnim.stop()
    }
  }, [bob, sway])

  const rotate = sway.interpolate({
    inputRange: [-1, 1],
    outputRange: ['-7deg', '7deg'],
  })

  return (
    <View className="mb-6 items-center">
      <Pressable
        onLongPress={onLogoLongPress}
        delayLongPress={800}
        disabled={!onLogoLongPress}
        className="mb-4 h-28 w-28 items-center justify-center"
      >
        <View
          style={{
            position: 'absolute',
            width: 108,
            height: 108,
            borderRadius: 54,
            backgroundColor: '#e3f1da',
            opacity: 0.75,
          }}
        />
        <View
          style={{
            position: 'absolute',
            width: 88,
            height: 88,
            borderRadius: 44,
            backgroundColor: '#f1f8ec',
            borderWidth: 2,
            borderColor: '#cfe6c4',
          }}
        />
        <Animated.View style={{ transform: [{ translateY: bob }, { rotate }] }}>
          <Image
            source={logoIcon}
            style={{ width: 74, height: 74 }}
            resizeMode="contain"
            accessibilityLabel="CapNong"
          />
        </Animated.View>
      </Pressable>
      <AppText weight="extrabold" className="text-center text-2xl text-ink">
        {title}
      </AppText>
      {subtitle ? (
        <AppText className="mt-1.5 text-center text-sm leading-5 text-ink-muted">{subtitle}</AppText>
      ) : null}
    </View>
  )
}

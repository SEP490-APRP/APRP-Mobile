import { Image, type ImageContentFit } from 'expo-image'
import { useEffect, useState, type ReactNode } from 'react'
import { type StyleProp, View, type ImageStyle } from 'react-native'

/** Hiển thị ảnh từ URL và tự chuyển sang fallback khi URL trống hoặc tải lỗi (404/mạng). */
export function FallbackImage({
  uri,
  fallback,
  style,
  contentFit = 'cover',
  className,
}: {
  uri?: string | null
  fallback: ReactNode
  style?: StyleProp<ImageStyle>
  contentFit?: ImageContentFit
  className?: string
}) {
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setFailed(false)
  }, [uri])

  if (!uri || failed) {
    return <View className={className}>{fallback}</View>
  }

  return (
    <Image
      source={{ uri }}
      style={style}
      contentFit={contentFit}
      onError={() => setFailed(true)}
    />
  )
}

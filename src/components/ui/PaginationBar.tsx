import { View } from 'react-native'
import { AppText } from './AppText'
import { Button } from './Button'

/** Thanh chuyển trang gọn (Trang trước / X / Y / Trang sau) cho FlatList trên Mobile. */
export function PaginationBar({
  page,
  totalPages,
  onChange,
}: {
  page: number
  totalPages: number
  onChange: (nextPage: number) => void
}) {
  if (totalPages <= 1) return null
  return (
    <View className="mt-4 flex-row items-center justify-center gap-3">
      <Button
        title="Trang trước"
        variant="outline"
        disabled={page <= 0}
        onPress={() => onChange(Math.max(0, page - 1))}
      />
      <AppText weight="bold" className="text-sm">
        {page + 1} / {totalPages}
      </AppText>
      <Button
        title="Trang sau"
        variant="outline"
        disabled={page + 1 >= totalPages}
        onPress={() => onChange(Math.min(totalPages - 1, page + 1))}
      />
    </View>
  )
}

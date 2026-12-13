import { Modal, Pressable, View } from 'react-native'
import { AppText } from './AppText'
import { Button } from './Button'

/** Hộp xác nhận nhỏ giữa màn hình (Alert.alert không chạy trên web nên tự vẽ). */
export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Huỷ',
  hideCancel = false,
  destructive = false,
  loading = false,
  onConfirm,
  onCancel,
}: {
  visible: boolean
  title: string
  message?: string
  confirmLabel?: string
  cancelLabel?: string
  hideCancel?: boolean
  destructive?: boolean
  loading?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  const safeCancel = () => {
    if (!loading) onCancel()
  }
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={safeCancel}>
      <View className="flex-1 items-center justify-center bg-black/40 p-6">
        <Pressable accessibilityLabel="Đóng" disabled={loading} className="absolute inset-0" onPress={safeCancel} />
        <View accessibilityViewIsModal className="w-full max-w-sm gap-2 rounded-panel bg-white p-5">
          <AppText accessibilityRole="header" weight="extrabold" className="text-lg">
            {title}
          </AppText>
          {!!message && <AppText className="text-sm leading-relaxed text-ink-muted">{message}</AppText>}
          <View className="mt-3 flex-row gap-2.5">
            {!hideCancel && (
              <Button
                title={cancelLabel}
                variant="outline"
                disabled={loading}
                onPress={safeCancel}
                className="min-h-[48px] flex-[0.85] px-3"
                textClassName="text-sm"
              />
            )}
            <Button
              title={confirmLabel}
              loading={loading}
              variant={destructive ? 'danger' : 'primary'}
              onPress={onConfirm}
              className={hideCancel ? 'min-h-[48px] flex-1 px-4' : 'min-h-[48px] flex-[1.4] px-3'}
              textClassName="text-sm"
            />
          </View>
        </View>
      </View>
    </Modal>
  )
}

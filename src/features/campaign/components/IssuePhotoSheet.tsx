import { Image } from 'expo-image'
import { AlertTriangle, Camera, ImagePlus, X } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { AppText, Button } from '@/components/ui'
import { uploadImageUrl, usePickProductImage, type ImageSource } from '@/features/shop'
import { useUiStore } from '@/stores'
import { colors } from '@/theme/colors'
import { getErrorMessage } from '@/utils/errors'

/** Cửa sổ chụp ảnh xác minh + nhập lý do (dùng khi báo thiếu hàng tại điểm tập kết hoặc báo hàng hư tại hub) */
export function IssuePhotoSheet({
  visible,
  title,
  description,
  noteLabel,
  notePlaceholder,
  submitLabel,
  photoRequired = true,
  busy = false,
  onClose,
  onSubmit,
}: {
  visible: boolean
  title: string
  description: string
  noteLabel: string
  notePlaceholder: string
  submitLabel: string
  photoRequired?: boolean
  busy?: boolean
  onClose: () => void
  onSubmit: (note: string, photoUrl: string | undefined) => void
}) {
  const insets = useSafeAreaInsets()
  const pick = usePickProductImage()
  const showToast = useUiStore((s) => s.showToast)
  const [note, setNote] = useState('')
  const [photo, setPhoto] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)

  useEffect(() => {
    if (!visible) {
      setNote('')
      setPhoto(null)
    }
  }, [visible])

  const onPick = async (source: ImageSource) => {
    if (busy || uploading) return
    let file: Awaited<ReturnType<typeof pick>> = undefined
    try {
      file = await pick(source, [3, 4])
    } catch (e) {
      showToast(getErrorMessage(e, 'Không mở được camera hoặc thư viện ảnh.'))
      return
    }
    if (!file) return
    setUploading(true)
    try {
      setPhoto(await uploadImageUrl(file, 'pod'))
    } catch (e) {
      showToast(getErrorMessage(e, 'Không tải được ảnh, thử lại nhé.'))
    } finally {
      setUploading(false)
    }
  }

  const handleClose = () => {
    if (busy || uploading) return
    onClose()
  }

  const canSubmit = !!note.trim() && (!photoRequired || !!photo) && !uploading && !busy

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined} className="flex-1 justify-end bg-black/55">
        <View className="max-h-[85%] rounded-t-3xl bg-white px-5 pt-5" style={{ paddingBottom: Math.max(insets.bottom, 16) + 8 }}>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerClassName="gap-4">
          <View className="flex-row items-center justify-between gap-2">
            <View className="flex-1 flex-row items-center gap-2">
              <AlertTriangle size={20} color="#d97706" />
              <AppText weight="extrabold" className="text-base text-ink">
                {title}
              </AppText>
            </View>
            <Pressable
              disabled={busy || uploading}
              accessibilityRole="button"
              accessibilityLabel="Đóng"
              onPress={handleClose}
              className="h-8 w-8 items-center justify-center rounded-full bg-paper"
            >
              <X size={16} color={colors.ink} />
            </Pressable>
          </View>

          <AppText className="text-xs leading-5 text-ink-muted">{description}</AppText>

          <View className="gap-1.5">
            <AppText weight="bold" className="text-xs text-ink">
              {noteLabel}
            </AppText>
            <TextInput
              multiline
              editable={!busy && !uploading}
              numberOfLines={3}
              textAlignVertical="top"
              value={note}
              onChangeText={setNote}
              placeholder={notePlaceholder}
              placeholderTextColor={colors.inkSubtle}
              className="min-h-[84px] rounded-xl border border-line bg-paper px-3 py-2.5 text-sm text-ink"
            />
          </View>

          <View className="gap-2">
            <View className="flex-row items-center justify-between">
              <AppText weight="bold" className="text-xs text-ink">
                {photoRequired ? 'Ảnh xác minh (bắt buộc) *' : 'Ảnh minh chứng'}
              </AppText>
              {photo && (
                <AppText weight="semibold" className="text-xs text-leaf-700">
                  Đã tải ảnh
                </AppText>
              )}
            </View>
            {photo && (
              <View className="relative h-24 w-24 overflow-hidden rounded-xl border border-line bg-paper">
                <Image source={{ uri: photo }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
                <Pressable
                  disabled={busy || uploading}
                  onPress={() => setPhoto(null)}
                  accessibilityLabel="Xoá ảnh"
                  className="absolute right-1 top-1 h-6 w-6 items-center justify-center rounded-full bg-ink/75"
                >
                  <X size={12} color={colors.white} />
                </Pressable>
              </View>
            )}
            <View className="flex-row gap-2">
              <Button
                title="Chụp ảnh"
                variant="outline"
                icon={Camera}
                lines={1}
                disabled={busy || uploading}
                loading={uploading}
                className="min-h-[44px] flex-1 rounded-xl bg-white px-2.5"
                textClassName="text-sm"
                onPress={() => void onPick('camera')}
              />
              <Button
                title="Chọn ảnh"
                variant="outline"
                icon={ImagePlus}
                lines={1}
                disabled={busy || uploading}
                className="min-h-[44px] flex-1 rounded-xl bg-white px-2.5"
                textClassName="text-sm"
                onPress={() => void onPick('library')}
              />
            </View>
          </View>

          <View className="flex-row gap-2 pt-1">
            <View className="flex-1">
              <Button
                title="Hủy"
                variant="outline"
                lines={1}
                disabled={busy || uploading}
                className="min-h-[46px] border-line-strong bg-white px-3 active:bg-paper"
                textClassName="text-sm text-ink-muted"
                onPress={handleClose}
              />
            </View>
            <View className="flex-[1.5]">
              <Button
                title={submitLabel}
                lines={1}
                className="min-h-[46px] px-3"
                textClassName="text-sm"
                disabled={!canSubmit}
                loading={busy}
                onPress={() => onSubmit(note.trim(), photo ?? undefined)}
              />
            </View>
          </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

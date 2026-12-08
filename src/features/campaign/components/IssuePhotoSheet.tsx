import { Image } from 'expo-image'
import { AlertTriangle, Camera, X } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { KeyboardAvoidingView, Modal, Platform, Pressable, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { AppText, Button } from '@/components/ui'
import { ImageSourceSheet, uploadImageUrl, usePickProductImage, type ImageSource } from '@/features/shop'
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
  const [sourceOpen, setSourceOpen] = useState(false)

  useEffect(() => {
    if (!visible) {
      setNote('')
      setPhoto(null)
      setSourceOpen(false)
    }
  }, [visible])

  const onPick = async (source: ImageSource) => {
    setSourceOpen(false)
    const file = await pick(source, [3, 4])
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
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1 justify-end bg-black/55">
        <View className="gap-4 rounded-t-3xl bg-white px-5 pt-5" style={{ paddingBottom: Math.max(insets.bottom, 16) + 8 }}>
          <View className="flex-row items-center justify-between gap-2">
            <View className="flex-1 flex-row items-center gap-2">
              <AlertTriangle size={20} color="#d97706" />
              <AppText weight="extrabold" className="text-base text-ink">
                {title}
              </AppText>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Đóng" onPress={handleClose} className="h-8 w-8 items-center justify-center rounded-full bg-paper">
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
              numberOfLines={3}
              textAlignVertical="top"
              value={note}
              onChangeText={setNote}
              placeholder={notePlaceholder}
              placeholderTextColor={colors.inkSubtle}
              className="min-h-[84px] rounded-xl border border-line bg-paper px-3 py-2.5 text-sm text-ink"
            />
          </View>

          <View className="flex-row items-center gap-3">
            {photo && (
              <View className="h-16 w-16 overflow-hidden rounded-xl border border-line">
                <Image source={{ uri: photo }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
              </View>
            )}
            <View className="flex-1">
              <Button
                title={photo ? 'Chụp lại ảnh' : photoRequired ? 'Chụp ảnh xác minh *' : 'Chụp ảnh minh chứng'}
                variant="outline"
                icon={Camera}
                loading={uploading}
                onPress={() => setSourceOpen(true)}
              />
            </View>
          </View>

          <View className="flex-row gap-2 pt-1">
            <View className="flex-1">
              <Button title="Hủy" variant="ghost" disabled={busy || uploading} onPress={handleClose} />
            </View>
            <View className="flex-[1.5]">
              <Button
                title={submitLabel}
                disabled={!canSubmit}
                loading={busy}
                onPress={() => onSubmit(note.trim(), photo ?? undefined)}
              />
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>

      <ImageSourceSheet
        visible={sourceOpen}
        title="Ảnh minh chứng"
        subtitle={title}
        onClose={() => setSourceOpen(false)}
        onPick={(s) => void onPick(s)}
      />
    </Modal>
  )
}

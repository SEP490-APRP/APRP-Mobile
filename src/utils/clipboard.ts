import * as Clipboard from 'expo-clipboard'
import { useUiStore } from '@/stores'

/** Sao chép chuỗi vào clipboard và báo nhẹ qua Toast. */
export async function copyToClipboard(text: string, label = 'Đã sao chép'): Promise<void> {
  const value = String(text ?? '').trim()
  if (!value) return
  await Clipboard.setStringAsync(value).catch(() => undefined)
  useUiStore.getState().showToast(label)
}

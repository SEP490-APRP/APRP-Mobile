import Constants from 'expo-constants'
import { CheckCircle2, Globe, RotateCcw, Server, Wifi } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { Pressable, View } from 'react-native'
import { AppText, Banner, BottomSheet, Button, TextField } from '@/components/ui'
import { stompBrokerUrl } from '@/features/tracking/utils/trackingRules'
import { useServerConfigStore } from '@/stores/useServerConfigStore'
import { colors } from '@/theme/colors'
import { ENV, normalizeApiUrl, normalizeWebUrl } from '@/utils/env'

const API_PRESETS = [
  { label: 'Mặc định build', value: '' },
  { label: 'Emulator (10.0.2.2)', value: 'http://10.0.2.2:8080/api' },
  { label: 'USB / Localhost', value: 'http://localhost:8080/api' },
  { label: 'Mẫu IP LAN', value: 'http://192.168.1.10:8080/api' },
] as const

type PingStatus =
  | { tone: 'success'; message: string }
  | { tone: 'error'; message: string }
  | null

/**
 * Hộp thoại đổi URL Backend / Frontend ngay trên bản test/APK preview.
 * Tự ẩn hoàn toàn khi ENV.ALLOW_SERVER_OVERRIDE === false (bản production).
 */
export function ServerConfigModal({
  visible,
  onClose,
}: {
  visible: boolean
  onClose: () => void
}) {
  const customApiUrl = useServerConfigStore((s) => s.customApiUrl)
  const customWebUrl = useServerConfigStore((s) => s.customWebUrl)
  const setServerConfig = useServerConfigStore((s) => s.setServerConfig)
  const resetServerConfig = useServerConfigStore((s) => s.resetServerConfig)

  const [apiInput, setApiInput] = useState('')
  const [webInput, setWebInput] = useState('')
  const [error, setError] = useState('')
  const [testing, setTesting] = useState(false)
  const [pingResult, setPingResult] = useState<PingStatus>(null)

  useEffect(() => {
    if (!visible) return
    setApiInput(customApiUrl ?? '')
    setWebInput(customWebUrl ?? '')
    setError('')
    setPingResult(null)
  }, [visible, customApiUrl, customWebUrl])

  if (!ENV.ALLOW_SERVER_OVERRIDE) return null

  const buildProfile = String(
    (Constants.expoConfig?.extra as { buildProfile?: string } | undefined)?.buildProfile ?? 'development',
  )

  const previewApiUrl = (() => {
    if (!apiInput.trim()) return ENV.DEFAULT_API_URL
    try {
      return normalizeApiUrl(apiInput)
    } catch {
      return apiInput.trim()
    }
  })()

  const previewWebUrl = (() => {
    if (!webInput.trim()) return ENV.DEFAULT_WEB_URL
    try {
      return normalizeWebUrl(webInput)
    } catch {
      return webInput.trim()
    }
  })()

  const handleTestConnection = async () => {
    setError('')
    setPingResult(null)

    let targetApiUrl: string
    try {
      targetApiUrl = apiInput.trim() ? normalizeApiUrl(apiInput) : ENV.DEFAULT_API_URL
    } catch (err) {
      setError(err instanceof Error ? err.message : 'URL Backend không hợp lệ')
      return
    }

    setTesting(true)
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 5000)

    try {
      const started = Date.now()
      const res = await fetch(`${targetApiUrl}/categories`, {
        method: 'GET',
        signal: controller.signal,
      })
      const ms = Date.now() - started
      // Kể cả BE trả 401/403/404 vẫn xác nhận máy đã thông mạng tới Spring Boot
      setPingResult({
        tone: 'success',
        message: `Đã kết nối tới BE (${res.status} · ${ms}ms): ${targetApiUrl}`,
      })
    } catch (err) {
      const msg =
        err instanceof Error && err.name === 'AbortError'
          ? 'Quá thời gian chờ (5s). Kiểm tra IP LAN, Firewall port 8080 hoặc link deploy.'
          : `Không kết nối được tới ${targetApiUrl}. Kiểm tra máy chủ BE đang chạy và cùng mạng Wi-Fi.`
      setPingResult({ tone: 'error', message: msg })
    } finally {
      clearTimeout(timer)
      setTesting(false)
    }
  }

  const handleSave = () => {
    setError('')
    try {
      const nextApi = apiInput.trim() ? normalizeApiUrl(apiInput) : null
      const nextWeb = webInput.trim() ? normalizeWebUrl(webInput) : null
      setServerConfig({ apiUrl: nextApi, webUrl: nextWeb })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'URL không hợp lệ')
    }
  }

  const handleReset = () => {
    resetServerConfig()
    setApiInput('')
    setWebInput('')
    setError('')
    setPingResult({
      tone: 'success',
      message: `Đã khôi phục mặc định: ${ENV.DEFAULT_API_URL}`,
    })
  }

  return (
    <BottomSheet
      visible={visible}
      title="Cấu hình máy chủ (Test)"
      subtitle={`Profile: ${buildProfile} · Áp dụng ngay không cần build lại APK`}
      onClose={onClose}
      footer={
        <>
          <Button
            title="Mặc định"
            icon={RotateCcw}
            variant="outline"
            onPress={handleReset}
            className="min-h-[46px]"
          />
          <Button
            title="Lưu & Áp dụng"
            icon={CheckCircle2}
            onPress={handleSave}
            className="min-h-[46px] flex-1"
          />
        </>
      }
    >
      <Banner tone="error" message={error} />
      {pingResult ? <Banner tone={pingResult.tone} message={pingResult.message} /> : null}

      <View className="rounded-card border border-line bg-paper p-3">
        <AppText weight="semibold" className="text-xs text-ink-muted">
          Đang sử dụng thực tế
        </AppText>
        <AppText weight="bold" className="mt-1 text-xs text-leaf-700" numberOfLines={2}>
          API: {previewApiUrl}
        </AppText>
        <AppText className="mt-0.5 text-[11px] text-ink-muted" numberOfLines={2}>
          WS: {stompBrokerUrl(previewApiUrl)}
        </AppText>
        <AppText className="mt-0.5 text-[11px] text-ink-muted" numberOfLines={2}>
          Web (link chia sẻ): {previewWebUrl}
        </AppText>
      </View>

      <View className="gap-1.5">
        <AppText weight="semibold" className="text-xs text-ink-muted">
          Chọn nhanh mẫu địa chỉ BE
        </AppText>
        <View className="flex-row flex-wrap gap-1.5">
          {API_PRESETS.map((preset) => (
            <Pressable
              key={preset.label}
              onPress={() => {
                setApiInput(preset.value)
                setError('')
                setPingResult(null)
              }}
              className="rounded-full border border-line-strong bg-white px-3 py-1.5 active:bg-leaf-50"
            >
              <AppText weight="semibold" className="text-xs text-ink">
                {preset.label}
              </AppText>
            </Pressable>
          ))}
        </View>
      </View>

      <TextField
        label="Link Backend (API)"
        icon={Server}
        value={apiInput}
        onChangeText={(text) => {
          setApiInput(text)
          setError('')
        }}
        placeholder={ENV.DEFAULT_API_URL}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
      />
      <AppText className="-mt-1 text-[11px] leading-4 text-ink-muted">
        Để trống để dùng mặc định bản build. Hỗ trợ IP LAN (http://192.168.x.x:8080/api), ngrok hoặc link deploy (https://...). Thiếu /api ở cuối sẽ tự bổ sung.
      </AppText>

      <TextField
        label="Link Frontend Web (tùy chọn)"
        icon={Globe}
        value={webInput}
        onChangeText={(text) => {
          setWebInput(text)
          setError('')
        }}
        placeholder={ENV.DEFAULT_WEB_URL}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
      />

      <Pressable
        onPress={() => void handleTestConnection()}
        disabled={testing}
        className="mt-1 flex-row items-center justify-center gap-2 rounded-card border border-leaf-700/30 bg-leaf-50 px-4 py-3 active:bg-leaf-100"
      >
        <Wifi size={16} color={colors.leaf700} />
        <AppText weight="bold" className="text-sm text-leaf-700">
          {testing ? 'Đang kiểm tra kết nối...' : 'Kiểm tra kết nối tới Backend'}
        </AppText>
      </Pressable>
    </BottomSheet>
  )
}

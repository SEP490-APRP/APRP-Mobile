import { ChevronLeft, ChevronRight } from 'lucide-react-native'
import { useMemo, useState } from 'react'
import { Pressable, View } from 'react-native'
import { AppText, BottomSheet } from '@/components/ui'
import { colors } from '@/theme/colors'
import { cn } from '@/utils/helpers'
import { isoDate, isoToVnDate } from '../utils/productForm'

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const

function parseIsoDate(iso: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) return new Date()
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return Number.isNaN(d.getTime()) ? new Date() : d
}

/** Lịch chọn ngày dạng BottomSheet chuẩn Việt Nam (dùng chung cho Sản phẩm, Mã giảm giá). */
export function ExpiryCalendarSheet({
  visible,
  selectedIso,
  minIso,
  title = 'Chọn ngày hết hạn',
  onSelect,
  onClose,
}: {
  visible: boolean
  selectedIso: string
  /** Ngày tối thiểu cho phép chọn (YYYY-MM-DD). Mặc định hôm nay. */
  minIso?: string
  title?: string
  onSelect: (iso: string) => void
  onClose: () => void
}) {
  const todayIso = isoDate(new Date())
  const effectiveMin = minIso || todayIso
  const initial = parseIsoDate(selectedIso || effectiveMin)
  const [cursor, setCursor] = useState(() => new Date(initial.getFullYear(), initial.getMonth(), 1))

  const cells = useMemo(() => {
    const year = cursor.getFullYear()
    const month = cursor.getMonth()
    const firstDow = (new Date(year, month, 1).getDay() + 6) % 7
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const list: (string | null)[] = Array.from({ length: firstDow }, () => null)
    for (let day = 1; day <= daysInMonth; day += 1) {
      list.push(isoDate(new Date(year, month, day)))
    }
    while (list.length % 7 !== 0) list.push(null)
    return list
  }, [cursor])

  const changeMonth = (delta: number) =>
    setCursor((d) => new Date(d.getFullYear(), d.getMonth() + delta, 1))

  return (
    <BottomSheet visible={visible} title={title} onClose={onClose}>
      <View className="gap-3">
        <View className="flex-row items-center justify-between">
          <Pressable
            onPress={() => changeMonth(-1)}
            accessibilityRole="button"
            accessibilityLabel="Tháng trước"
            className="h-10 w-10 items-center justify-center rounded-full border border-line bg-white active:bg-leaf-50"
          >
            <ChevronLeft size={18} color={colors.ink} />
          </Pressable>
          <AppText weight="extrabold" className="text-base text-ink">
            Tháng {cursor.getMonth() + 1} / {cursor.getFullYear()}
          </AppText>
          <Pressable
            onPress={() => changeMonth(1)}
            accessibilityRole="button"
            accessibilityLabel="Tháng sau"
            className="h-10 w-10 items-center justify-center rounded-full border border-line bg-white active:bg-leaf-50"
          >
            <ChevronRight size={18} color={colors.ink} />
          </Pressable>
        </View>

        <View className="flex-row">
          {WEEKDAYS.map((w) => (
            <View key={w} className="flex-1 items-center py-1">
              <AppText weight="bold" className="text-xs text-ink-muted">
                {w}
              </AppText>
            </View>
          ))}
        </View>

        <View className="flex-row flex-wrap">
          {cells.map((iso, idx) => {
            if (!iso) return <View key={`empty-${idx}`} style={{ width: '14.285%' }} className="h-11" />
            const disabled = iso < effectiveMin
            const active = iso === selectedIso
            const isToday = iso === todayIso
            const dayNum = Number(iso.slice(8, 10))
            return (
              <View key={iso} style={{ width: '14.285%' }} className="h-11 items-center justify-center">
                <Pressable
                  disabled={disabled}
                  onPress={() => {
                    onSelect(iso)
                    onClose()
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Ngày ${isoToVnDate(iso)}`}
                  accessibilityState={{ selected: active, disabled }}
                  className={cn(
                    'h-10 w-10 items-center justify-center rounded-full',
                    active && 'bg-leaf-700',
                    !active && isToday && 'border border-leaf-600 bg-leaf-50',
                    disabled && 'opacity-30',
                  )}
                >
                  <AppText
                    weight={active || isToday ? 'bold' : 'medium'}
                    className={cn('text-sm', active ? 'text-white' : 'text-ink')}
                  >
                    {dayNum}
                  </AppText>
                </Pressable>
              </View>
            )
          })}
        </View>
      </View>
    </BottomSheet>
  )
}

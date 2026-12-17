import { CalendarClock, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react-native'
import { useMemo, useState } from 'react'
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native'
import { AppText, BottomSheet, ChoiceChips, TextField } from '@/components/ui'
import { money } from '@/features/product'
import type { CategoryResponse } from '@/services/category.types'
import { colors } from '@/theme/colors'
import { fontFamily } from '@/theme/fonts'
import { cn } from '@/utils/helpers'
import {
  addDays,
  digitsOnly,
  discountedPrice,
  EXPIRY_PRESETS,
  formatDigits,
  isoDate,
  isoToVnDate,
  type ProductFormErrors,
  type ProductFormValues,
} from '../utils/productForm'
import { daysUntil } from '../utils/shopListings'

const DISCOUNT_PRESETS = [0, 10, 20, 30] as const
const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const

function parseIsoDate(iso: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) return new Date()
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return Number.isNaN(d.getTime()) ? new Date() : d
}

/** Lịch chọn ngày hết hạn dạng BottomSheet (dùng ổn định trên cả Android, iOS và Web). */
function ExpiryCalendarSheet({
  visible,
  selectedIso,
  onSelect,
  onClose,
}: {
  visible: boolean
  selectedIso: string
  onSelect: (iso: string) => void
  onClose: () => void
}) {
  const todayIso = isoDate(new Date())
  const initial = parseIsoDate(selectedIso || todayIso)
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
    <BottomSheet visible={visible} title="Chọn ngày hết hạn" onClose={onClose}>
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
            const past = iso < todayIso
            const active = iso === selectedIso
            const isToday = iso === todayIso
            const dayNum = Number(iso.slice(8, 10))
            return (
              <View key={iso} style={{ width: '14.285%' }} className="h-11 items-center justify-center">
                <Pressable
                  disabled={past}
                  onPress={() => {
                    onSelect(iso)
                    onClose()
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Ngày ${isoToVnDate(iso)}`}
                  accessibilityState={{ selected: active, disabled: past }}
                  className={cn(
                    'h-10 w-10 items-center justify-center rounded-full',
                    active && 'bg-leaf-700',
                    !active && isToday && 'border border-leaf-600 bg-leaf-50',
                    past && 'opacity-30',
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

/** Các ô của form đăng bán / sửa nông sản (AddProduct + EditProductModal bản web). */
export function ProductFormFields({
  values,
  errors,
  onChange,
  categories,
  onSuggest,
  suggesting,
  aiNote,
}: {
  values: ProductFormValues
  errors: ProductFormErrors
  onChange: (patch: Partial<ProductFormValues>) => void
  categories: readonly CategoryResponse[]
  onSuggest: () => void
  suggesting: boolean
  aiNote?: boolean
}) {
  const [calendarOpen, setCalendarOpen] = useState(false)
  const price = Number(values.price) || 0
  const discount = Number(values.discountPercent) || 0
  const days = daysUntil(values.expiryDate)
  const vnExpiry = isoToVnDate(values.expiryDate)

  return (
    <View className="gap-5">
      <TextField
        label="Tên nông sản *"
        value={values.name}
        onChangeText={(name) => onChange({ name })}
        placeholder="VD: Cà chua bi Đà Lạt hơi méo"
        maxLength={100}
        error={errors.name}
      />

      <View className="gap-1.5">
        <ChoiceChips
          label="Danh mục *"
          options={categories.map((c) => ({ value: String(c.categoryId), label: c.name }))}
          value={values.categoryId ? String(values.categoryId) : ''}
          onChange={(v) => onChange({ categoryId: Number(v) })}
        />
        {categories.length === 0 && <AppText className="text-sm text-ink-muted">Đang tải danh mục…</AppText>}
        {!!errors.categoryId && <AppText className="text-caption text-sale">{errors.categoryId}</AppText>}
      </View>

      <View className="gap-1.5">
        <AppText weight="semibold" className="text-sm text-ink">
          Đơn vị bán
        </AppText>
        <View className="flex-row items-center gap-2.5 rounded-card border border-leaf-200 bg-leaf-50/70 px-3.5 py-2.5">
          <View className="rounded-full bg-leaf-700 px-3 py-0.5">
            <AppText weight="bold" className="text-xs text-white">
              kg
            </AppText>
          </View>
          <AppText className="flex-1 text-xs text-ink-muted">
            Cố định theo kg để tính cước vận chuyển chính xác
          </AppText>
        </View>
      </View>

      <View className="flex-row gap-3">
        <TextField
          label="Giá / kg (đ) *"
          value={formatDigits(values.price)}
          onChangeText={(v) => onChange({ price: digitsOnly(v) })}
          keyboardType="number-pad"
          placeholder="VD: 35.000"
          error={errors.price}
          className="flex-1"
        />
        <TextField
          label="Số lượng (kg) *"
          value={formatDigits(values.stock)}
          onChangeText={(v) => onChange({ stock: digitsOnly(v) })}
          keyboardType="number-pad"
          placeholder="VD: 50"
          error={errors.stock}
          className="flex-1"
        />
      </View>

      <View className="gap-2">
        <View className="flex-row gap-3">
          <TextField
            label="Giảm giá (%)"
            value={values.discountPercent}
            onChangeText={(v) => onChange({ discountPercent: digitsOnly(v).slice(0, 3) })}
            keyboardType="number-pad"
            placeholder="0"
            error={errors.discountPercent}
            className="w-28"
          />
          <View className="flex-1 justify-end pb-1">
            {price > 0 ? (
              <View className="rounded-card bg-leaf-50 px-3 py-2">
                <AppText className="text-xs text-ink-muted">Khách thấy giá</AppText>
                <AppText weight="extrabold" className="text-base text-leaf-700">
                  {money(discountedPrice(price, discount))}/kg
                </AppText>
                {discount > 0 && discount <= 100 && (
                  <AppText className="text-xs text-ink-muted">
                    Giá gốc <Text className="line-through">{money(price)}</Text> · giảm {discount}%
                  </AppText>
                )}
              </View>
            ) : (
              <View className="min-h-[52px] justify-center rounded-card border border-dashed border-line-strong bg-white px-3 py-2">
                <AppText className="text-xs text-ink-muted">
                  Nhập giá bán để xem giá khách thấy sau khi giảm
                </AppText>
              </View>
            )}
          </View>
        </View>
        <View className="flex-row flex-wrap gap-2">
          {DISCOUNT_PRESETS.map((pct) => {
            const active = discount === pct
            return (
              <Pressable
                key={pct}
                onPress={() => onChange({ discountPercent: pct === 0 ? '' : String(pct) })}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                className={cn(
                  'rounded-full border px-3 py-1.5',
                  active ? 'border-leaf-700 bg-leaf-50' : 'border-line-strong bg-white',
                )}
              >
                <AppText weight="semibold" className={cn('text-xs', active ? 'text-leaf-800' : 'text-ink-muted')}>
                  {pct === 0 ? 'Không giảm' : `Giảm ${pct}%`}
                </AppText>
              </Pressable>
            )
          })}
        </View>
      </View>

      <View className="gap-2">
        <AppText weight="semibold" className="text-sm text-ink">
          Hạn sử dụng *
        </AppText>
        <Pressable
          onPress={() => setCalendarOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={`Chọn hạn sử dụng, hiện tại ${vnExpiry}`}
          className={cn(
            'min-h-[52px] flex-row items-center justify-between rounded-card border bg-white px-3.5 active:bg-leaf-50',
            errors.expiryDate ? 'border-sale' : 'border-line-strong',
          )}
        >
          <View className="flex-row items-center gap-2.5">
            <CalendarClock size={18} color={colors.leaf700} />
            <AppText weight="semibold" className="text-base text-ink">
              {vnExpiry || 'Chọn ngày hết hạn'}
            </AppText>
          </View>
          <AppText weight="bold" className="text-xs text-leaf-700">
            Chọn lịch
          </AppText>
        </Pressable>
        {!!errors.expiryDate && <AppText className="text-caption text-sale">{errors.expiryDate}</AppText>}
        <View className="flex-row flex-wrap gap-2">
          {EXPIRY_PRESETS.map((d) => {
            const date = addDays(d)
            const active = values.expiryDate === date
            return (
              <Pressable
                key={d}
                onPress={() => onChange({ expiryDate: date })}
                accessibilityRole="button"
                accessibilityLabel={`Hết hạn sau ${d} ngày`}
                accessibilityState={{ selected: active }}
                className={cn(
                  'rounded-full border px-3 py-1.5',
                  active ? 'border-leaf-700 bg-leaf-50' : 'border-line-strong bg-white',
                )}
              >
                <AppText weight="semibold" className={cn('text-sm', active ? 'text-leaf-800' : 'text-ink-muted')}>
                  +{d} ngày
                </AppText>
              </Pressable>
            )
          })}
        </View>
        {days != null && days >= 0 && !errors.expiryDate && (
          <AppText className="text-xs text-ink-muted">
            {days === 0
              ? `Hết hạn hôm nay (${vnExpiry})`
              : `Hết hạn ngày ${vnExpiry} (còn ${days} ngày)`}
          </AppText>
        )}
        <ExpiryCalendarSheet
          visible={calendarOpen}
          selectedIso={values.expiryDate}
          onSelect={(expiryDate) => onChange({ expiryDate })}
          onClose={() => setCalendarOpen(false)}
        />
      </View>

      <View className="gap-1.5">
        <View className="flex-row items-center justify-between">
          <AppText weight="semibold" className="text-sm text-ink">
            Mô tả
          </AppText>
          <Pressable
            onPress={onSuggest}
            disabled={suggesting}
            accessibilityRole="button"
            accessibilityLabel="Nhờ AI gợi ý mô tả"
            className="min-h-[36px] flex-row items-center gap-1.5 rounded-full bg-leaf-50 px-3"
          >
            {suggesting ? (
              <ActivityIndicator size="small" color={colors.leaf700} />
            ) : (
              <Sparkles size={15} color={colors.leaf700} />
            )}
            <AppText weight="bold" className="text-sm text-leaf-700">
              {suggesting ? 'AI đang viết…' : 'AI gợi ý'}
            </AppText>
          </Pressable>
        </View>
        <TextInput
          value={values.description}
          onChangeText={(description) => onChange({ description })}
          placeholder="Nguồn gốc, độ tươi, vì sao hơi méo mà vẫn ngon…"
          placeholderTextColor={colors.inkSubtle}
          accessibilityLabel="Mô tả"
          multiline
          maxLength={2000}
          textAlignVertical="top"
          className={cn(
            'min-h-[120px] rounded-card border bg-white px-3.5 py-3 text-base text-ink',
            errors.description ? 'border-sale' : 'border-line-strong',
          )}
          style={{ fontFamily: fontFamily.regular }}
        />
        {aiNote && (
          <AppText className="text-xs text-amber-800">
            Mô tả do AI gợi ý. Đọc lại và sửa cho đúng nông sản của bạn trước khi lưu nhé.
          </AppText>
        )}
        {!!errors.description && <AppText className="text-caption text-sale">{errors.description}</AppText>}
      </View>
    </View>
  )
}

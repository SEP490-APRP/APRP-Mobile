import { CalendarClock, MapPin, Sparkles } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native'
import { AppText, ChoiceChips, TextField } from '@/components/ui'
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
  isoToVnDate,
  PRODUCT_ORIGIN_PRESETS,
  type ProductFormErrors,
  type ProductFormValues,
} from '../utils/productForm'
import { daysUntil } from '../utils/shopListings'
import { ExpiryCalendarSheet } from './ExpiryCalendarSheet'

const DISCOUNT_PRESETS = [0, 10, 20, 30] as const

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
  const isPresetOrigin = (PRODUCT_ORIGIN_PRESETS as readonly string[]).includes(values.origin)
  const [customOriginMode, setCustomOriginMode] = useState(
    () => Boolean(values.origin) && !isPresetOrigin,
  )

  useEffect(() => {
    if (values.origin && !(PRODUCT_ORIGIN_PRESETS as readonly string[]).includes(values.origin)) {
      setCustomOriginMode(true)
    } else if (isPresetOrigin) {
      setCustomOriginMode(false)
    }
  }, [values.origin, isPresetOrigin])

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

      <View className="gap-2">
        <View className="flex-row items-center gap-1.5">
          <MapPin size={15} color={colors.leaf700} />
          <AppText weight="semibold" className="text-sm text-ink">
            Vùng trồng / Xuất xứ *
          </AppText>
        </View>
        <View className="flex-row flex-wrap gap-2">
          {PRODUCT_ORIGIN_PRESETS.map((region) => {
            const active = !customOriginMode && values.origin === region
            return (
              <Pressable
                key={region}
                onPress={() => {
                  setCustomOriginMode(false)
                  onChange({ origin: region })
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                className={cn(
                  'min-h-[38px] items-center justify-center rounded-full border px-3 py-1.5',
                  active ? 'border-leaf-700 bg-leaf-50' : 'border-line-strong bg-white',
                )}
              >
                <AppText weight={active ? 'bold' : 'medium'} className={cn('text-xs', active ? 'text-leaf-800' : 'text-ink-muted')}>
                  {region}
                </AppText>
              </Pressable>
            )
          })}
          <Pressable
            onPress={() => {
              setCustomOriginMode(true)
              if (isPresetOrigin) onChange({ origin: '' })
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: customOriginMode }}
            className={cn(
              'min-h-[38px] items-center justify-center rounded-full border px-3 py-1.5',
              customOriginMode ? 'border-leaf-700 bg-leaf-50' : 'border-line-strong bg-white',
            )}
          >
            <AppText
              weight={customOriginMode ? 'bold' : 'medium'}
              className={cn('text-xs', customOriginMode ? 'text-leaf-800' : 'text-ink-muted')}
            >
              Vùng khác (tự nhập)
            </AppText>
          </Pressable>
        </View>
        {customOriginMode && (
          <TextField
            label="Tên vùng trồng"
            value={values.origin}
            onChangeText={(origin) => onChange({ origin })}
            placeholder="Nhập tỉnh/huyện trồng (VD: Củ Chi, TP.HCM)"
            maxLength={100}
            error={errors.origin}
          />
        )}
        {!customOriginMode && !!errors.origin && <AppText className="text-caption text-sale">{errors.origin}</AppText>}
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

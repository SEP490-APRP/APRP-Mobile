import { router } from 'expo-router'
import { Gift, Package, ShoppingBasket } from 'lucide-react-native'
import { ActivityIndicator, Pressable, View } from 'react-native'
import { AppText, Skeleton } from '@/components/ui'
import { money } from '@/features/product'
import { colors } from '@/theme/colors'
import { cn } from '@/utils/helpers'
import { discountLabel, type ComboCard } from '../utils/comboCards'
import { ComboImage } from './ComboImage'

export const openComboDetail = (c: Pick<ComboCard, 'kind' | 'id'>) =>
  router.push({ pathname: '/buyer/combo/[id]', params: { id: String(c.id), kind: c.kind } })

/** Thẻ combo / túi mù dạng ngang gọn. Nút thêm giỏ nằm ngoài vùng bấm mở chi tiết. */
export function ComboCardView({ card: c, adding, onAdd }: { card: ComboCard; adding: boolean; onAdd: () => void }) {
  const discount = discountLabel(c)
  const mystery = c.kind === 'MYSTERY_BOX'
  const soldOut = c.stock <= 0

  return (
    <View className="flex-row gap-3 overflow-hidden rounded-2xl border border-line bg-white p-3">
      <Pressable
        onPress={() => openComboDetail(c)}
        accessibilityRole="link"
        accessibilityLabel={`Xem ${c.name}`}
        className="relative h-28 w-28 shrink-0 overflow-hidden rounded-xl bg-leaf-50"
      >
        <ComboImage uri={c.imageUrl} kind={c.kind} alt={c.name} />
        {!!discount && (
          <View className="absolute left-1.5 top-1.5 rounded-md bg-sale px-1.5 py-0.5">
            <AppText weight="extrabold" className="text-[11px] text-white">
              {discount}
            </AppText>
          </View>
        )}
      </Pressable>

      <View className="min-w-0 flex-1 justify-between">
        <Pressable onPress={() => openComboDetail(c)} className="gap-1">
          <View className="flex-row items-center gap-1.5">
            <View
              className={cn(
                'flex-row items-center gap-1 rounded-md px-1.5 py-0.5',
                mystery ? 'bg-soil-50' : 'bg-leaf-50',
              )}
            >
              {mystery ? <Gift size={11} color={colors.soil600} /> : <Package size={11} color={colors.leaf700} />}
              <AppText weight="bold" className={cn('text-[11px]', mystery ? 'text-soil-700' : 'text-leaf-800')}>
                {mystery ? 'Túi mù' : 'Combo'}
              </AppText>
            </View>
            {!!c.shopName && (
              <AppText numberOfLines={1} className="flex-1 text-xs text-ink-muted">
                {c.shopName}
              </AppText>
            )}
          </View>

          <AppText weight="bold" numberOfLines={2} className="text-sm leading-snug text-ink">
            {c.name}
          </AppText>
        </Pressable>

        <View className="mt-1.5 flex-row items-end justify-between gap-2">
          <View className="min-w-0 flex-1">
            <View className="flex-row flex-wrap items-baseline gap-x-1.5">
              <AppText weight="extrabold" className="text-base text-leaf-800">
                {money(c.price)}
              </AppText>
              {c.original > c.price && (
                <AppText className="text-[11px] text-ink-subtle line-through">
                  {money(c.original)}
                </AppText>
              )}
            </View>
            <AppText className={cn('text-[11px]', soldOut ? 'text-sale' : 'text-ink-muted')}>
              Đã bán {c.sold} · {soldOut ? 'Tạm hết' : `Còn ${c.stock}`}
            </AppText>
          </View>

          <Pressable
            onPress={onAdd}
            disabled={soldOut || adding}
            accessibilityRole="button"
            accessibilityLabel={soldOut ? 'Tạm hết hàng' : `Thêm ${c.name} vào giỏ`}
            className={cn(
              'h-9 flex-row items-center justify-center gap-1.5 rounded-xl px-3',
              soldOut ? 'bg-line' : 'bg-leaf-700 active:bg-leaf-800',
            )}
          >
            {adding ? (
              <ActivityIndicator size="small" color={colors.white} />
            ) : (
              <ShoppingBasket size={14} color={soldOut ? colors.inkSubtle : colors.white} />
            )}
            <AppText weight="bold" className={cn('text-xs', soldOut ? 'text-ink-subtle' : 'text-white')}>
              {soldOut ? 'Hết' : 'Thêm giỏ'}
            </AppText>
          </Pressable>
        </View>
      </View>
    </View>
  )
}

export function ComboCardSkeleton() {
  return (
    <View className="flex-row gap-3 overflow-hidden rounded-2xl border border-line bg-white p-3">
      <Skeleton className="h-28 w-28 shrink-0 rounded-xl" />
      <View className="flex-1 justify-between py-0.5">
        <View className="gap-1.5">
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-4 w-5/6" />
        </View>
        <View className="flex-row items-end justify-between">
          <View className="gap-1">
            <Skeleton className="h-5 w-20" />
            <Skeleton className="h-3 w-24" />
          </View>
          <Skeleton className="h-9 w-24 rounded-xl" />
        </View>
      </View>
    </View>
  )
}

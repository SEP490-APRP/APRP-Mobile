import {
  ArrowRight,
  MapPin,
  ShoppingCart,
} from 'lucide-react-native'
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native'
import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg'
import { AppText, Button, EmptyState, ErrorState, Skeleton } from '@/components/ui'
import { SectionHeader } from '@/features/buyer'
import { ComboImage, discountLabel, openComboDetail, useComboCards, type ComboCard } from '@/features/combo'
import {
  discountPercent,
  money,
  openProductDetail,
  ProduceImage,
  useCategories,
  type Product,
} from '@/features/product'
import { colors } from '@/theme/colors'
import { cn } from '@/utils/helpers'

const BLOB_PATHS = [
  'M16,44 C12,20 34,8 62,12 C86,16 94,38 86,58 C78,76 48,80 28,72 C14,66 18,56 16,44 Z',
  'M14,38 C18,16 44,8 70,16 C90,22 92,48 80,64 C66,80 34,76 20,64 C10,54 12,48 14,38 Z',
  'M18,46 C14,24 30,10 56,10 C82,10 92,30 88,52 C84,72 54,78 32,74 C16,70 20,58 18,46 Z',
  'M12,42 C14,18 38,8 64,14 C88,20 94,42 82,62 C70,78 40,78 22,68 C10,60 12,52 12,42 Z',
] as const

export function CategoryWebArtwork({
  name,
  index,
  active = false,
  size = 'md',
}: {
  name: string
  index: number
  active?: boolean
  size?: 'sm' | 'md'
}) {
  const n = (name || '').toLowerCase()
  const blobFill = active ? colors.leaf700 : '#e1e6d5'
  const stroke = active ? colors.white : '#62754d'
  const blobPath = BLOB_PATHS[index % BLOB_PATHS.length]
  const w = size === 'sm' ? 52 : 72
  const h = size === 'sm' ? 44 : 60

  const renderIcon = () => {
    if (n === 'tất cả' || n === 'all') {
      return (
        <Path
          d="M24 24H40V40H24ZM48 24H64V40H48ZM24 48H40V64H24ZM48 48H64V64H48Z"
          fill="none"
          stroke={stroke}
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )
    }
    if (n.includes('lá') || n.includes('rau')) {
      return (
        <>
          <Path
            d="M44 72V32M44 32Q32 16 18 22Q20 40 44 42M44 32Q56 16 70 22Q68 40 44 42M44 48Q30 38 22 46Q28 58 44 56M44 48Q58 38 66 46Q60 58 44 56"
            fill="none"
            stroke={stroke}
            strokeWidth={2.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Ellipse cx={44} cy={74} rx={6} ry={3} fill="none" stroke={stroke} strokeWidth={2.5} />
        </>
      )
    }
    if (n.includes('củ')) {
      return (
        <Path
          d="M44 28L33 72Q44 77 55 72L44 28ZM44 28C44 18 34 12 27 15M44 28C44 18 54 12 61 15M44 28V10M37 42H50M35 54H53M39 65H49"
          fill="none"
          stroke={stroke}
          strokeWidth={2.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )
    }
    if (n.includes('trái') || n.includes('quả')) {
      return (
        <Path
          d="M44 26C30 26 22 38 22 54C22 70 32 76 44 76C56 76 66 70 66 54C66 38 58 26 44 26ZM44 26C44 18 48 14 54 14M44 20C40 16 34 18 32 22M34 50Q44 60 54 50"
          fill="none"
          stroke={stroke}
          strokeWidth={2.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )
    }
    if (n.includes('hữu cơ') || n.includes('vietgap')) {
      return (
        <Path
          d="M44 16C28 16 20 30 20 46C20 62 34 74 44 74C54 74 68 62 68 46C68 30 60 16 44 16ZM44 30V62M44 40Q34 34 28 40Q32 50 44 46M44 46Q54 38 60 44Q56 54 44 52"
          fill="none"
          stroke={stroke}
          strokeWidth={2.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )
    }
    if (n.includes('nấm') || n.includes('đậu')) {
      return (
        <>
          <Path
            d="M18 48C18 30 29 20 44 20C59 20 70 30 70 48C70 51 68 52 44 52C20 52 18 51 18 48Z"
            fill="none"
            stroke={stroke}
            strokeWidth={2.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d="M36 52V68C36 72 41 74 44 74C47 74 52 72 52 68V52"
            fill="none"
            stroke={stroke}
            strokeWidth={2.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Circle cx={34} cy={34} r={3} fill="none" stroke={stroke} strokeWidth={2.4} />
          <Circle cx={54} cy={36} r={2.5} fill="none" stroke={stroke} strokeWidth={2.4} />
          <Circle cx={44} cy={27} r={2.5} fill="none" stroke={stroke} strokeWidth={2.4} />
        </>
      )
    }
    if (n.includes('đặc sản') || n.includes('vùng miền')) {
      return (
        <>
          <Path
            d="M44 18C44 28 35 44 35 56C35 63 39 68 44 68C49 68 53 63 53 56C53 44 44 28 44 18Z"
            fill="none"
            stroke={stroke}
            strokeWidth={2.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d="M44 42C36 44 22 50 24 62C25 67 30 70 37 68C41 67 43 62 44 56"
            fill="none"
            stroke={stroke}
            strokeWidth={2.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d="M44 42C52 44 66 50 64 62C63 67 58 70 51 68C47 67 45 62 44 56"
            fill="none"
            stroke={stroke}
            strokeWidth={2.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Ellipse cx={44} cy={72} rx={16} ry={3} fill="none" stroke={stroke} strokeWidth={2.4} />
        </>
      )
    }
    if (n.includes('combo') || n.includes('túi mù') || n.includes('hộp') || n.includes('tiết kiệm')) {
      return (
        <Path
          d="M22 36L44 24L66 36V64L44 76L22 64ZM22 36L44 48L66 36M44 48V76M34 30L54 42M44 24V43M26 38L33 34M48 48L60 41"
          fill="none"
          stroke={stroke}
          strokeWidth={2.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )
    }
    return (
      <Path
        d="M16 68L36 34L48 52L60 30L72 68ZM16 68H72M32 44L44 62M54 42L64 60M26 24Q30 18 36 20Q34 28 26 24"
        fill="none"
        stroke={stroke}
        strokeWidth={2.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    )
  }

  return (
    <Svg width={w} height={h} viewBox="0 0 100 84">
      <Path d={blobPath} fill={blobFill} />
      <G transform="translate(22, 14) scale(0.64)">{renderIcon()}</G>
    </Svg>
  )
}

function pairs<T>(items: readonly T[]): (T | null)[][] {
  const rows: (T | null)[][] = []
  for (let i = 0; i < items.length; i += 2) rows.push([items[i], items[i + 1] ?? null])
  return rows
}

function HomeProductCard({
  product: p,
  onAdd,
  inCartQuantity = 0,
  adding = false,
}: {
  product: Product
  onAdd: (id: string) => void
  inCartQuantity?: number
  adding?: boolean
}) {
  const discount = discountPercent(p)
  const soldOut = p.stock <= 0
  const reachedStock = inCartQuantity >= p.stock
  const addDisabled = soldOut || reachedStock || adding
  const open = () => openProductDetail(p.id)

  return (
    <View className="flex-1 rounded-2xl border border-[#e8ece3] bg-white p-2.5">
      <Pressable
        onPress={open}
        accessibilityRole="link"
        accessibilityLabel={`Xem ${p.name}`}
        className="aspect-[4/3] overflow-hidden rounded-xl bg-[#faf7ef]"
      >
        <ProduceImage src={p.image} alt={p.name} />
        {discount > 0 && (
          <View className="absolute left-1.5 top-1.5 rounded-lg bg-[#e53935] px-1.5 py-0.5">
            <AppText weight="extrabold" className="text-[10px] text-white">
              -{discount}%
            </AppText>
          </View>
        )}
        <View className="absolute right-1.5 top-1.5 rounded-lg bg-leaf-700 px-2 py-0.5">
          <AppText weight="bold" className="text-[10px] text-white">
            {p.score > 0 ? `AI ${p.score}%` : 'Tươi sạch'}
          </AppText>
        </View>
      </Pressable>

      <View className="mt-2.5 flex-1 justify-between gap-1.5">
        <Pressable onPress={open}>
          <AppText weight="bold" numberOfLines={1} className="text-sm text-ink">
            {p.name}
          </AppText>
          <AppText numberOfLines={1} className="mt-0.5 text-xs text-ink-muted">
            {p.farm || 'Nhà vườn CapNong'}
          </AppText>
        </Pressable>

        <View className="mt-1 flex-row items-end justify-between gap-1">
          <View className="min-w-0 flex-1">
            <View className="flex-row items-baseline">
              <AppText weight="extrabold" className="text-sm text-ink">
                {money(p.price)}
              </AppText>
              <AppText className="text-[11px] text-ink-muted">/{p.unit}</AppText>
            </View>
            <View className="mt-0.5 flex-row items-center gap-1">
              <MapPin size={11} color={colors.inkMuted} />
              <AppText numberOfLines={1} className="flex-1 text-[11px] text-ink-muted">
                {soldOut ? 'Hết hàng' : p.region || `Còn ${p.stock} ${p.unit}`}
              </AppText>
            </View>
          </View>

          <Pressable
            onPress={() => onAdd(p.id)}
            disabled={addDisabled}
            accessibilityRole="button"
            accessibilityLabel={soldOut ? 'Hết hàng' : `Thêm ${p.name} vào giỏ`}
            className={cn(
              'h-9 w-9 items-center justify-center rounded-full',
              addDisabled ? 'bg-leaf-100' : 'bg-leaf-700 active:bg-leaf-800',
            )}
          >
            {adding ? (
              <ActivityIndicator size="small" color={colors.white} />
            ) : (
              <ShoppingCart size={16} color={addDisabled ? colors.inkSubtle : colors.white} />
            )}
          </Pressable>
        </View>
      </View>
    </View>
  )
}

function HomeComboCard({
  card: c,
  onAdd,
  adding = false,
}: {
  card: ComboCard
  onAdd: (card: ComboCard) => void
  adding?: boolean
}) {
  const discount = discountLabel(c)
  const mystery = c.kind === 'MYSTERY_BOX'
  const soldOut = c.stock <= 0
  const addDisabled = soldOut || adding
  const open = () => openComboDetail(c)

  return (
    <View className="flex-1 rounded-2xl border border-[#e8ece3] bg-white p-2.5">
      <Pressable
        onPress={open}
        accessibilityRole="link"
        accessibilityLabel={`Xem ${c.name}`}
        className="aspect-[4/3] overflow-hidden rounded-xl bg-leaf-50"
      >
        <ComboImage uri={c.imageUrl} kind={c.kind} alt={c.name} />
        {!!discount && (
          <View className="absolute left-1.5 top-1.5 rounded-lg bg-[#e53935] px-1.5 py-0.5">
            <AppText weight="extrabold" className="text-[10px] text-white">
              {discount}
            </AppText>
          </View>
        )}
        <View
          className={cn(
            'absolute right-1.5 top-1.5 rounded-lg px-2 py-0.5',
            mystery ? 'bg-soil-600' : 'bg-leaf-700',
          )}
        >
          <AppText weight="bold" className="text-[10px] text-white">
            {mystery ? 'Túi mù' : 'Combo'}
          </AppText>
        </View>
      </Pressable>

      <View className="mt-2.5 flex-1 justify-between gap-1.5">
        <Pressable onPress={open}>
          <AppText weight="bold" numberOfLines={1} className="text-sm text-ink">
            {c.name}
          </AppText>
          <AppText numberOfLines={1} className="mt-0.5 text-xs text-ink-muted">
            {c.shopName || c.portion || 'Nhà vườn CapNong'}
          </AppText>
        </Pressable>

        <View className="mt-1 flex-row items-end justify-between gap-1">
          <View className="min-w-0 flex-1">
            <View className="flex-row items-baseline">
              <AppText weight="extrabold" className="text-sm text-ink">
                {money(c.price)}
              </AppText>
              <AppText className="text-[11px] text-ink-muted">/{c.unit || 'gói'}</AppText>
            </View>
            <AppText numberOfLines={1} className="mt-0.5 text-[11px] text-ink-muted">
              {soldOut ? 'Hết hàng' : `Còn ${c.stock} ${c.unit || 'gói'}`}
            </AppText>
          </View>

          <Pressable
            onPress={() => onAdd(c)}
            disabled={addDisabled}
            accessibilityRole="button"
            accessibilityLabel={soldOut ? 'Hết hàng' : `Thêm ${c.name} vào giỏ`}
            className={cn(
              'h-9 w-9 items-center justify-center rounded-full',
              addDisabled ? 'bg-leaf-100' : 'bg-leaf-700 active:bg-leaf-800',
            )}
          >
            {adding ? (
              <ActivityIndicator size="small" color={colors.white} />
            ) : (
              <ShoppingCart size={16} color={addDisabled ? colors.inkSubtle : colors.white} />
            )}
          </Pressable>
        </View>
      </View>
    </View>
  )
}

export function HomeCatalogSection({
  products,
  status,
  onRetry,
  onAdd,
  onAddCombo,
  cart = {},
  addingId,
  pendingComboId,
  onSeeAll,
  onSeeAllCombos,
}: {
  products: readonly Product[]
  status: 'loading' | 'error' | 'success'
  onRetry: () => void
  onAdd: (id: string) => void
  onAddCombo: (card: ComboCard) => void
  cart?: Readonly<Record<string, number>>
  addingId?: string
  pendingComboId?: number | null
  onSeeAll: (category?: string) => void
  onSeeAllCombos: () => void
}) {
  const { data: categories = [], isPending: catsLoading } = useCategories()
  const comboCards = useComboCards()
  const featuredProducts = products.slice(0, 8)
  const featuredCombos = (comboCards.data ?? []).slice(0, 4)

  return (
    <View className="gap-5">
      {/* Thanh danh mục nằm ngang ngay dưới Hero */}
      <View className="gap-3">
        <SectionHeader title="Phân loại phong phú" actionLabel="Tất cả" onAction={() => onSeeAll()} />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          className="-mx-5"
          contentContainerClassName="gap-3 px-5"
        >
        {catsLoading
          ? [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-20 w-20 rounded-2xl" />)
          : categories.map((cat, idx) => (
              <Pressable
                key={cat.categoryId}
                onPress={() => onSeeAll(cat.name)}
                accessibilityRole="button"
                accessibilityLabel={`Xem danh mục ${cat.name}`}
                className="w-20 items-center gap-1.5 active:opacity-75"
              >
                <View pointerEvents="none">
                  <CategoryWebArtwork name={cat.name} index={idx} />
                </View>
                <AppText weight="bold" numberOfLines={2} className="text-center text-xs leading-tight text-ink">
                  {cat.name}
                </AppText>
              </Pressable>
            ))}
        </ScrollView>
      </View>

      {/* Lưới sản phẩm 2 cột */}
      <View className="gap-3">
        <SectionHeader title="Giải cứu hôm nay" />
        {status === 'loading' ? (
        <View className="gap-3">
          {[0, 1].map((r) => (
            <View key={r} className="flex-row gap-3">
              <Skeleton className="h-56 flex-1 rounded-2xl" />
              <Skeleton className="h-56 flex-1 rounded-2xl" />
            </View>
          ))}
        </View>
      ) : status === 'error' ? (
        <ErrorState description="Không thể tải danh sách nông sản." onRetry={onRetry} />
      ) : featuredProducts.length === 0 ? (
        <EmptyState
          title="Chưa có nông sản nào"
          description="Hiện chưa có sản phẩm giải cứu hôm nay."
          action={<Button title="Xem nông sản" onPress={() => onSeeAll()} />}
        />
      ) : (
        <View className="gap-3">
          {pairs(featuredProducts).map((row, idx) => (
            <View key={idx} className="flex-row gap-3">
              {row.map((item, col) =>
                item ? (
                  <HomeProductCard
                    key={item.id}
                    product={item}
                    onAdd={onAdd}
                    inCartQuantity={cart[item.id] ?? 0}
                    adding={addingId === item.id}
                  />
                ) : (
                  <View key={`empty-${col}`} className="flex-1" />
                ),
              )}
            </View>
          ))}
        </View>
      )}
      </View>

      {products.length > 0 && (
        <Pressable
          onPress={() => onSeeAll()}
          accessibilityRole="button"
          className="flex-row items-center justify-center gap-1.5 rounded-xl border border-leaf-700/30 bg-white py-2.5 active:bg-leaf-50"
        >
          <AppText weight="bold" className="text-sm text-leaf-700">
            Xem tất cả nông sản
          </AppText>
          <ArrowRight size={15} color={colors.leaf700} />
        </Pressable>
      )}

      {/* Lưới Combo & Túi mù 2 cột */}
      <View className="gap-3">
        <SectionHeader title="Combo & Túi Mù" />
        {comboCards.isPending ? (
          <View className="flex-row gap-3">
            <Skeleton className="h-56 flex-1 rounded-2xl" />
            <Skeleton className="h-56 flex-1 rounded-2xl" />
          </View>
        ) : comboCards.isError ? (
          <ErrorState description="Không thể tải danh sách Combo & Túi mù." onRetry={() => void comboCards.refetch()} />
        ) : featuredCombos.length === 0 ? (
          <EmptyState
            title="Chưa có combo nào đang bán"
            description="Các nhà vườn sẽ sớm mở bán combo và túi mù."
          />
        ) : (
          <View className="gap-3">
            {pairs(featuredCombos).map((row, idx) => (
              <View key={idx} className="flex-row gap-3">
                {row.map((item, col) =>
                  item ? (
                    <HomeComboCard
                      key={item.key}
                      card={item}
                      onAdd={onAddCombo}
                      adding={pendingComboId === item.id}
                    />
                  ) : (
                    <View key={`empty-combo-${col}`} className="flex-1" />
                  ),
                )}
              </View>
            ))}
          </View>
        )}

        {featuredCombos.length > 0 && (
          <Pressable
            onPress={onSeeAllCombos}
            accessibilityRole="button"
            className="flex-row items-center justify-center gap-1.5 rounded-xl border border-leaf-700/30 bg-white py-2.5 active:bg-leaf-50"
          >
            <AppText weight="bold" className="text-sm text-leaf-700">
              Xem tất cả Combo & Túi Mù
            </AppText>
            <ArrowRight size={15} color={colors.leaf700} />
          </Pressable>
        )}
      </View>
    </View>
  )
}

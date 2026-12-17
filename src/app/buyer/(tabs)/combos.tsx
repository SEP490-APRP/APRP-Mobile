import { router } from 'expo-router'
import { ArrowRight, ArrowUpDown, Check, CheckCircle2, Gift, RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react-native'
import { useEffect, useMemo, useRef, useState } from 'react'
import { FlatList, Pressable, RefreshControl, ScrollView, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AppText, BottomSheet, Button, EmptyState, ErrorState, PaginationBar } from '@/components/ui'
import { useAddProductToCart } from '@/features/cart'
import {
  COMBO_KINDS,
  COMBO_PRICES,
  COMBO_SORTS,
  ComboCardSkeleton,
  ComboCardView,
  filterCombos,
  useComboCards,
  type ComboFilterKind,
  type ComboPrice,
  type ComboSort,
} from '@/features/combo'
import { colors } from '@/theme/colors'
import { cn } from '@/utils/helpers'

const PERKS = [
  'Tiết kiệm 30% – 60% so với mua lẻ',
  'Thu hoạch tươi trong ngày',
  'Đổi trả 100% nếu nông sản hư hỏng',
] as const

const PAGE_SIZE = 10

/** Combo & Túi mù, chuyển từ pages/Combos.tsx: lọc theo loại, giá, sắp xếp và thêm vào giỏ. */
export default function CombosScreen() {
  const listRef = useRef<FlatList>(null)
  const didMount = useRef(false)
  const cards = useComboCards()
  const { addProduct, pendingId } = useAddProductToCart()
  const [kind, setKind] = useState<ComboFilterKind>('ALL')
  const [price, setPrice] = useState<ComboPrice>('all')
  const [sort, setSort] = useState<ComboSort>('featured')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const [filterSheet, setFilterSheet] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  const list = useMemo(() => {
    const base = filterCombos(cards.data ?? [], { kind, price, sort })
    const q = query.trim().toLowerCase()
    if (!q) return base
    return base.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.shopName ?? '').toLowerCase().includes(q) ||
        (c.description ?? '').toLowerCase().includes(q),
    )
  }, [cards.data, kind, price, sort, query])
  const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages - 1)
  const pagedList = useMemo(() => list.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE), [list, safePage])

  useEffect(() => {
    setPage(0)
  }, [kind, price, sort, query])

  useEffect(() => {
    if (!didMount.current) {
      didMount.current = true
      return
    }
    const id = requestAnimationFrame(() => {
      listRef.current?.scrollToOffset({ offset: 0, animated: false })
    })
    return () => cancelAnimationFrame(id)
  }, [safePage])
  const filtered = kind !== 'ALL' || price !== 'all' || sort !== 'featured' || query.trim().length > 0
  const activePriceLabel = price !== 'all' ? COMBO_PRICES.find((p) => p.id === price)?.label : undefined
  const activeFilterCount = (price !== 'all' ? 1 : 0) + (kind !== 'ALL' ? 1 : 0)

  const refresh = async () => {
    setRefreshing(true)
    await cards.refetch()
    setRefreshing(false)
  }

  const reset = () => {
    setKind('ALL')
    setPrice('all')
    setSort('featured')
    setQuery('')
  }

  const header = (
    <View className="gap-4 pb-4">
      {/* Segmented control: Loại gói */}
      <View className="flex-row rounded-2xl border border-line bg-white p-1">
        {COMBO_KINDS.map((it) => {
          const active = it.id === kind
          return (
            <Pressable
              key={it.id}
              onPress={() => setKind(it.id)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              className={cn(
                'h-10 flex-1 items-center justify-center rounded-xl',
                active ? 'bg-leaf-700' : 'bg-transparent active:bg-paper',
              )}
            >
              <AppText weight="bold" className={cn('text-sm', active ? 'text-white' : 'text-ink-muted')}>
                {it.label}
              </AppText>
            </Pressable>
          )
        })}
      </View>

      {/* Thanh công cụ gọn: số lượng + chip gỡ nhanh */}
      <View className="flex-row flex-wrap items-center gap-2">
        <AppText className="mr-auto text-sm text-ink-muted">
          <AppText weight="bold" className="text-sm text-ink">
            {cards.isPending ? '…' : list.length}
          </AppText>{' '}
          gói đang bán
        </AppText>

        {!!activePriceLabel && (
          <Pressable
            onPress={() => setPrice('all')}
            accessibilityRole="button"
            accessibilityLabel={`Bỏ lọc giá ${activePriceLabel}`}
            className="h-8 flex-row items-center gap-1 rounded-full border border-leaf-300 bg-leaf-50 pl-2.5 pr-2"
          >
            <AppText weight="bold" className="text-xs text-leaf-800">
              {activePriceLabel}
            </AppText>
            <X size={13} color={colors.leaf800} />
          </Pressable>
        )}
      </View>
    </View>
  )

  const footer = (
    <View className="gap-4 pt-2">
      <PaginationBar
        page={safePage}
        totalPages={totalPages}
        onChange={setPage}
      />
      <Pressable
        onPress={() => router.push('/buyer/combo/builder')}
        accessibilityRole="button"
        className="flex-row items-center gap-3 rounded-panel bg-leaf-800 p-5 active:opacity-90"
      >
        <View className="h-12 w-12 items-center justify-center rounded-2xl bg-white/15">
          <SlidersHorizontal size={22} color={colors.sun300} />
        </View>
        <View className="flex-1 gap-0.5">
          <AppText weight="extrabold" className="text-base text-white">
            Tự thiết kế combo
          </AppText>
          <AppText className="text-xs text-white/80">Chọn từng loại nông sản bạn thích cho tuần mới</AppText>
        </View>
        <ArrowRight size={20} color={colors.white} />
      </Pressable>
      <View className="gap-2.5 rounded-panel border-2 border-dashed border-leaf-200 bg-white p-4">
        <AppText weight="bold" className="text-sm">
          Đặc quyền khi mua combo
        </AppText>
        {PERKS.map((p) => (
          <View key={p} className="flex-row items-center gap-2">
            <CheckCircle2 size={16} color={colors.leaf600} />
            <AppText className="flex-1 text-sm text-ink-muted">{p}</AppText>
          </View>
        ))}
      </View>
    </View>
  )

  return (
    <SafeAreaView className="flex-1 bg-paper" edges={['top']}>
      {/* Thanh tìm kiếm, lọc và sắp xếp giống trang Nông sản */}
      <View className="gap-3 border-b border-line bg-paper px-4 pb-3 pt-2">
        <View className="flex-row gap-2">
          <View className="h-11 flex-1 flex-row items-center rounded-xl border border-line bg-white pl-3">
            <Search size={16} color={colors.inkSubtle} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Tìm theo tên, nhà vườn…"
              placeholderTextColor={colors.inkSubtle}
              accessibilityLabel="Tìm combo và túi mù"
              returnKeyType="search"
              className="h-full flex-1 px-2 text-sm text-ink"
              style={{ fontFamily: 'BeVietnamPro_400Regular' }}
            />
            {!!query && (
              <Pressable
                onPress={() => setQuery('')}
                accessibilityRole="button"
                accessibilityLabel="Xóa từ khóa"
                className="h-11 w-8 items-center justify-center"
              >
                <X size={16} color={colors.inkSubtle} />
              </Pressable>
            )}
          </View>
          <Pressable
            onPress={() => setFilterSheet(true)}
            accessibilityRole="button"
            accessibilityLabel={`Mở bộ lọc${activeFilterCount ? `, ${activeFilterCount} đang bật` : ''}`}
            className="h-11 flex-row items-center gap-1.5 rounded-xl border border-leaf-700 bg-white px-3 active:bg-leaf-50"
          >
            <SlidersHorizontal size={16} color={colors.leaf700} />
            {activeFilterCount > 0 && (
              <View className="h-5 min-w-[20px] items-center justify-center rounded-full bg-leaf-700 px-1">
                <AppText weight="bold" className="text-xs text-white">
                  {activeFilterCount}
                </AppText>
              </View>
            )}
          </Pressable>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          accessibilityLabel="Sắp xếp"
          contentContainerClassName="items-center gap-2"
        >
          <ArrowUpDown size={15} color={colors.leaf600} />
          {COMBO_SORTS.map((s) => {
            const active = sort === s.id
            return (
              <Pressable
                key={s.id}
                onPress={() => setSort(s.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                className={cn(
                  'h-9 justify-center rounded-full border px-3.5',
                  active ? 'border-leaf-700 bg-leaf-700' : 'border-line bg-white',
                )}
              >
                <AppText weight="bold" className={cn('text-xs', active ? 'text-white' : 'text-ink-muted')}>
                  {s.label}
                </AppText>
              </Pressable>
            )
          })}
        </ScrollView>
      </View>
      <FlatList
        ref={listRef}
        data={cards.isPending || cards.isError ? [] : pagedList}
        keyExtractor={(c) => c.key}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        contentContainerClassName="gap-4 p-4 pb-10"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={colors.leaf700}
            colors={[colors.leaf700]}
          />
        }
        ListEmptyComponent={
          cards.isPending ? (
            <View className="gap-4">
              <ComboCardSkeleton />
              <ComboCardSkeleton />
            </View>
          ) : cards.isError ? (
            <ErrorState onRetry={() => void cards.refetch()} />
          ) : (
            <EmptyState
              icon={<Gift size={30} color={colors.leaf600} />}
              title={filtered ? 'Không có gói phù hợp' : 'Chưa có combo nào đang bán'}
              description={
                filtered
                  ? 'Thử bỏ bớt bộ lọc để xem thêm.'
                  : 'Các nhà vườn sẽ sớm mở bán combo và túi mù. Bạn có thể tự thiết kế combo ở bên dưới.'
              }
              action={filtered ? <Button title="Xoá lọc" icon={RotateCcw} onPress={reset} /> : undefined}
            />
          )
        }
        renderItem={({ item }) => (
          <ComboCardView
            card={item}
            adding={pendingId === item.id}
            onAdd={() =>
              addProduct(item.id, {
                itemType: item.kind,
                successMessage: item.kind === 'MYSTERY_BOX' ? 'Đã thêm túi mù vào giỏ!' : 'Đã thêm combo vào giỏ!',
              })
            }
          />
        )}
      />
      <BottomSheet
        visible={filterSheet}
        onClose={() => setFilterSheet(false)}
        title="Lọc & Sắp xếp"
        footer={
          <View className="flex-row gap-3">
            <Button
              title="Đặt lại"
              variant="outline"
              disabled={!filtered}
              onPress={() => {
                reset()
                setFilterSheet(false)
              }}
              className="min-h-[46px] flex-1"
            />
            <Button
              title={`Xem ${list.length} gói`}
              onPress={() => setFilterSheet(false)}
              className="min-h-[46px] flex-[1.5]"
            />
          </View>
        }
      >
        <View className="gap-5 pb-2">
          <View className="gap-2.5">
            <AppText weight="bold" className="text-sm text-ink">
              Mức giá
            </AppText>
            <View className="flex-row flex-wrap gap-2">
              {COMBO_PRICES.map((it) => {
                const active = it.id === price
                return (
                  <Pressable
                    key={it.id}
                    onPress={() => setPrice(it.id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    className={cn(
                      'h-9 flex-row items-center gap-1.5 rounded-xl border px-3.5',
                      active ? 'border-leaf-700 bg-leaf-50' : 'border-line bg-white active:bg-paper',
                    )}
                  >
                    {active && <Check size={14} color={colors.leaf700} />}
                    <AppText weight="semibold" className={cn('text-xs', active ? 'text-leaf-800' : 'text-ink-muted')}>
                      {it.label}
                    </AppText>
                  </Pressable>
                )
              })}
            </View>
          </View>

          <View className="gap-2.5">
            <AppText weight="bold" className="text-sm text-ink">
              Sắp xếp theo
            </AppText>
            <View className="gap-2">
              {COMBO_SORTS.map((it) => {
                const active = it.id === sort
                return (
                  <Pressable
                    key={it.id}
                    onPress={() => setSort(it.id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    className={cn(
                      'h-11 flex-row items-center justify-between rounded-xl border px-3.5',
                      active ? 'border-leaf-700 bg-leaf-50' : 'border-line bg-white active:bg-paper',
                    )}
                  >
                    <AppText weight={active ? 'bold' : 'medium'} className={cn('text-sm', active ? 'text-leaf-800' : 'text-ink')}>
                      {it.label}
                    </AppText>
                    {active && <Check size={16} color={colors.leaf700} />}
                  </Pressable>
                )
              })}
            </View>
          </View>
        </View>
      </BottomSheet>
    </SafeAreaView>
  )
}

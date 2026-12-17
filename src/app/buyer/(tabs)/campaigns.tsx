import { router } from 'expo-router'
import {
  ArrowUpDown,
  Check,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react-native'
import { useMemo, useState } from 'react'
import { FlatList, Pressable, RefreshControl, ScrollView, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AppText, BottomSheet, Button, EmptyState, ErrorState, Skeleton } from '@/components/ui'
import { CampaignCard, useCampaignsByPhase } from '@/features/campaign'
import type { CampaignPhase, CampaignResponse } from '@/services'
import { colors } from '@/theme/colors'
import { cn } from '@/utils/helpers'

type Phase = { phase: CampaignPhase; label: string; empty: string; featured: string }
type CampaignSort = 'cutoff-asc' | 'progress-desc' | 'price-asc' | 'volume-desc'
type CampaignPriceRange = 'all' | 'under-20' | '20-40' | 'over-40'

const PHASES: Phase[] = [
  { phase: 'ONGOING', label: 'Đang mở đặt trước', empty: 'Hiện chưa có chiến dịch nào đang mở đặt trước.', featured: 'Sắp chốt · Cần bạn' },
  { phase: 'UPCOMING', label: 'Sắp mở', empty: 'Chưa có chiến dịch nào đang gom nhà vườn.', featured: 'Sắp mở bán' },
  { phase: 'DELIVERING', label: 'Đang giao', empty: 'Chưa có chiến dịch nào đang thu hoạch và giao hàng.', featured: 'Đang về tay bạn' },
  { phase: 'DONE', label: 'Đã giải cứu xong', empty: 'Chưa có chiến dịch nào hoàn thành.', featured: 'Câu chuyện thành công' },
]

const SORT_OPTIONS: { id: CampaignSort; label: string }[] = [
  { id: 'cutoff-asc', label: 'Sắp chốt' },
  { id: 'progress-desc', label: 'Gần đạt mục tiêu' },
  { id: 'price-asc', label: 'Giá tốt nhất' },
  { id: 'volume-desc', label: 'Còn nhiều hàng' },
]

const PRICE_RANGES: { id: CampaignPriceRange; label: string }[] = [
  { id: 'all', label: 'Tất cả mức giá' },
  { id: 'under-20', label: 'Dưới 20.000đ/kg' },
  { id: '20-40', label: '20.000đ – 40.000đ/kg' },
  { id: 'over-40', label: 'Trên 40.000đ/kg' },
]

const PAGE_SIZE = 10

/** Chiến dịch giải cứu: hỗ trợ tìm kiếm, lọc theo danh mục/giá/điểm nhận và sắp xếp. */
export default function CampaignsScreen() {
  const [current, setCurrent] = useState(PHASES[0])
  const [page, setPage] = useState(0)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<CampaignSort>('cutoff-asc')
  const [category, setCategory] = useState<string>('ALL')
  const [priceRange, setPriceRange] = useState<CampaignPriceRange>('all')
  const [pickupOnly, setPickupOnly] = useState(false)
  const [filterOpen, setFilterOpen] = useState(false)
  const q = useCampaignsByPhase(current.phase, page, PAGE_SIZE)
  const [refreshing, setRefreshing] = useState(false)

  const rawList = q.data?.content ?? []

  const categories = useMemo(() => {
    const set = new Set<string>()
    for (const c of rawList) {
      if (c.categoryName?.trim()) set.add(c.categoryName.trim())
    }
    return Array.from(set)
  }, [rawList])

  const activeFilterCount = (category !== 'ALL' ? 1 : 0) + (priceRange !== 'all' ? 1 : 0) + (pickupOnly ? 1 : 0)
  const hasFilter = activeFilterCount > 0 || query.trim().length > 0 || sort !== 'cutoff-asc'

  const filteredAndSorted: CampaignResponse[] = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    const filtered = rawList.filter((c) => {
      if (keyword) {
        const hay = `${c.title} ${c.productName ?? ''} ${c.categoryName ?? ''} ${c.collectionSiteName ?? ''} ${c.code}`.toLowerCase()
        if (!hay.includes(keyword)) return false
      }
      if (category !== 'ALL' && (c.categoryName ?? '').trim() !== category) return false
      if (pickupOnly && !c.pickupEnabled) return false
      const p = c.rescuePricePerKg ?? 0
      if (priceRange === 'under-20' && p >= 20_000) return false
      if (priceRange === '20-40' && (p < 20_000 || p > 40_000)) return false
      if (priceRange === 'over-40' && p <= 40_000) return false
      return true
    })

    const copy = [...filtered]
    if (sort === 'cutoff-asc') {
      if (current.phase === 'ONGOING') {
        copy.sort((a, b) => Date.parse(a.cutoffAt) - Date.parse(b.cutoffAt))
      }
    } else if (sort === 'progress-desc') {
      copy.sort((a, b) => (b.progressPercent ?? 0) - (a.progressPercent ?? 0))
    } else if (sort === 'price-asc') {
      copy.sort((a, b) => (a.rescuePricePerKg ?? 0) - (b.rescuePricePerKg ?? 0))
    } else if (sort === 'volume-desc') {
      copy.sort((a, b) => (b.remainingVolumeKg ?? 0) - (a.remainingVolumeKg ?? 0))
    }
    return copy
  }, [rawList, query, category, priceRange, pickupOnly, sort, current.phase])

  const resetFilters = () => {
    setQuery('')
    setSort('cutoff-asc')
    setCategory('ALL')
    setPriceRange('all')
    setPickupOnly(false)
  }

  const refresh = async () => {
    setRefreshing(true)
    await q.refetch()
    setRefreshing(false)
  }

  return (
    <SafeAreaView className="flex-1 bg-paper" edges={['top']}>
      {/* Thanh tìm kiếm + nút lọc + dải giai đoạn ghim cố định ở trên */}
      <View className="gap-3 border-b border-line bg-paper px-4 pb-3 pt-2">
        <View className="flex-row gap-2">
          <View className="h-11 flex-1 flex-row items-center rounded-xl border border-line bg-white pl-3">
            <Search size={16} color={colors.inkSubtle} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Tìm tên chiến dịch, nông sản, hub…"
              placeholderTextColor={colors.inkSubtle}
              accessibilityLabel="Tìm chiến dịch giải cứu"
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
            onPress={() => setFilterOpen(true)}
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
          accessibilityLabel="Sắp xếp chiến dịch"
          contentContainerClassName="items-center gap-2"
        >
          <ArrowUpDown size={15} color={colors.leaf600} />
          {SORT_OPTIONS.map((s) => {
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

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2">
          {PHASES.map((p) => (
            <PhaseTab
              key={p.phase}
              item={p}
              active={p.phase === current.phase}
              onPress={() => {
                setPage(0)
                setCurrent(p)
              }}
            />
          ))}
        </ScrollView>
      </View>

      <FlatList
        data={q.isPending || q.isError ? [] : filteredAndSorted}
        keyExtractor={(c) => String(c.campaignId)}
        contentContainerClassName="px-4 pb-10 pt-3"
        ItemSeparatorComponent={() => <View className="h-4" />}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.leaf700} colors={[colors.leaf700]} />}
        renderItem={({ item, index }) => (
          <CampaignCard
            c={item}
            featuredBadge={page === 0 && index === 0 ? current.featured : undefined}
            onPress={() => router.push(`/buyer/campaign/${item.campaignId}` as never)}
          />
        )}
        ListEmptyComponent={
          q.isPending ? (
            <View className="gap-4">
              <Skeleton className="h-80 rounded-panel" />
              <Skeleton className="h-80 rounded-panel" />
            </View>
          ) : q.isError ? (
            <ErrorState title="Chưa tải được danh sách chiến dịch" onRetry={() => void q.refetch()} />
          ) : (
            <EmptyState
              title={hasFilter ? 'Không có chiến dịch phù hợp' : current.empty}
              description={
                hasFilter
                  ? 'Thử bỏ bớt bộ lọc hoặc đổi từ khóa để xem thêm chiến dịch.'
                  : 'Khi một vùng trồng cần giải cứu, chiến dịch sẽ xuất hiện ở đây.'
              }
              action={
                hasFilter ? (
                  <Button title="Xóa bộ lọc" icon={RotateCcw} onPress={resetFilters} />
                ) : (
                  <Button title="Mua nông sản tươi" variant="outline" onPress={() => router.navigate('/buyer/fresh')} />
                )
              }
            />
          )
        }
        ListFooterComponent={
          q.data && q.data.totalPages > 1 ? (
            <View className="mt-6 flex-row items-center justify-center gap-3">
              <Button title="Trang trước" variant="outline" disabled={q.data.first} onPress={() => setPage((p) => Math.max(0, p - 1))} />
              <AppText weight="bold" className="text-sm">
                {q.data.page + 1} / {q.data.totalPages}
              </AppText>
              <Button title="Trang sau" variant="outline" disabled={q.data.last} onPress={() => setPage((p) => p + 1)} />
            </View>
          ) : undefined
        }
      />

      <BottomSheet
        visible={filterOpen}
        onClose={() => setFilterOpen(false)}
        title="Lọc chiến dịch"
        footer={
          <View className="w-full flex-row gap-3">
            <Button
              title="Đặt lại"
              variant="outline"
              onPress={() => {
                setSort('cutoff-asc')
                setCategory('ALL')
                setPriceRange('all')
                setPickupOnly(false)
              }}
              className="min-h-[46px] flex-1"
            />
            <Button title="Áp dụng" onPress={() => setFilterOpen(false)} className="min-h-[46px] flex-1" />
          </View>
        }
      >
        <View className="gap-5 pb-2">
          <View className="gap-2">
            <AppText weight="bold" className="text-sm text-ink">
              Sắp xếp theo
            </AppText>
            <View className="flex-row flex-wrap gap-2">
              {SORT_OPTIONS.map((s) => {
                const active = sort === s.id
                return (
                  <Pressable
                    key={s.id}
                    onPress={() => setSort(s.id)}
                    accessibilityRole="button"
                    className={cn(
                      'rounded-full border px-3.5 py-2',
                      active ? 'border-leaf-700 bg-leaf-700' : 'border-line bg-white',
                    )}
                  >
                    <AppText weight="semibold" className={cn('text-xs', active ? 'text-white' : 'text-ink')}>
                      {s.label}
                    </AppText>
                  </Pressable>
                )
              })}
            </View>
          </View>
          {categories.length > 0 && (
            <View className="gap-2">
              <AppText weight="bold" className="text-sm text-ink">
                Danh mục nông sản
              </AppText>
              <View className="flex-row flex-wrap gap-2">
                {['ALL', ...categories].map((cat) => {
                  const active = category === cat
                  return (
                    <Pressable
                      key={cat}
                      onPress={() => setCategory(cat)}
                      accessibilityRole="button"
                      className={cn(
                        'rounded-full border px-3.5 py-2',
                        active ? 'border-leaf-700 bg-leaf-700' : 'border-line bg-white',
                      )}
                    >
                      <AppText weight="semibold" className={cn('text-xs', active ? 'text-white' : 'text-ink')}>
                        {cat === 'ALL' ? 'Tất cả' : cat}
                      </AppText>
                    </Pressable>
                  )
                })}
              </View>
            </View>
          )}

          <View className="gap-2">
            <AppText weight="bold" className="text-sm text-ink">
              Giá giải cứu / kg
            </AppText>
            <View className="gap-2">
              {PRICE_RANGES.map((r) => {
                const active = priceRange === r.id
                return (
                  <Pressable
                    key={r.id}
                    onPress={() => setPriceRange(r.id)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: active }}
                    className={cn(
                      'flex-row items-center justify-between rounded-xl border px-3.5 py-2.5',
                      active ? 'border-leaf-700 bg-leaf-50' : 'border-line bg-white',
                    )}
                  >
                    <AppText weight={active ? 'bold' : 'medium'} className={cn('text-sm', active ? 'text-leaf-800' : 'text-ink')}>
                      {r.label}
                    </AppText>
                    {active && <Check size={16} color={colors.leaf700} />}
                  </Pressable>
                )
              })}
            </View>
          </View>

          <Pressable
            onPress={() => setPickupOnly((v) => !v)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: pickupOnly }}
            className={cn(
              'flex-row items-center justify-between rounded-xl border px-3.5 py-3',
              pickupOnly ? 'border-leaf-700 bg-leaf-50' : 'border-line bg-white',
            )}
          >
            <View className="flex-1 pr-3">
              <AppText weight="bold" className="text-sm text-ink">
                Hỗ trợ nhận tại điểm tập kết
              </AppText>
              <AppText className="text-xs text-ink-muted">Chỉ hiện chiến dịch cho phép tự đến lấy hàng</AppText>
            </View>
            <View
              className={cn(
                'h-5 w-5 items-center justify-center rounded-md border',
                pickupOnly ? 'border-leaf-700 bg-leaf-700' : 'border-line-strong bg-white',
              )}
            >
              {pickupOnly && <Check size={13} color={colors.white} />}
            </View>
          </Pressable>
        </View>
      </BottomSheet>
    </SafeAreaView>
  )
}

function PhaseTab({ item, active, onPress }: { item: Phase; active: boolean; onPress: () => void }) {
  const { data } = useCampaignsByPhase(item.phase, 0, 1)
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      className={cn('flex-row items-center gap-1.5 rounded-full border px-3.5 py-2', active ? 'border-leaf-700 bg-leaf-700' : 'border-line bg-white')}
    >
      <AppText weight="extrabold" className={cn('text-[13px]', active ? 'text-white' : 'text-ink')}>
        {item.label}
      </AppText>
      {data?.totalElements != null && (
        <View className={cn('min-w-5 rounded-full px-1.5', active ? 'bg-white/20' : 'bg-paper')}>
          <AppText weight="extrabold" className={cn('text-center text-[11px]', active ? 'text-white' : 'text-ink-muted')}>
            {data.totalElements}
          </AppText>
        </View>
      )}
    </Pressable>
  )
}

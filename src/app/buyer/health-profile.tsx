import { router } from 'expo-router'
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  HeartPulse,
  Lightbulb,
  Plus,
  RefreshCw,
  RotateCcw,
  Salad,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sprout,
  Utensils,
  X,
} from 'lucide-react-native'
import { useEffect, useMemo, useState } from 'react'
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AppText, Button, CapNongLoading, ErrorState } from '@/components/ui'
import { BackButton } from '@/features/auth/components'
import {
  useAllergensCatalog,
  useConfirmHealthProfile,
  useExtractHealthProfile,
  useHealthConditionsCatalog,
  useHealthProfile,
  useUpdateHealthProfile,
} from '@/features/meal-plan/hooks/useHealthProfileQueries'
import type { DietPreferenceValue, ProfileExtraction } from '@/services/healthProfile.service'
import { useUiStore } from '@/stores'
import { colors } from '@/theme/colors'
import { getErrorMessage } from '@/utils/errors'
import { cn } from '@/utils/helpers'

const DIET_OPTIONS: {
  value: DietPreferenceValue
  label: string
  subtitle: string
  icon: typeof Utensils
}[] = [
  {
    value: 'NON_VEGETARIAN',
    label: 'Ăn đa dạng',
    subtitle: 'Đầy đủ rau củ, thịt cá & ngũ cốc',
    icon: Utensils,
  },
  {
    value: 'VEGETARIAN',
    label: 'Ăn chay',
    subtitle: 'Thực vật, có thể dùng trứng & sữa',
    icon: Salad,
  },
  {
    value: 'VEGAN',
    label: 'Thuần chay',
    subtitle: '100% nguồn gốc thực vật',
    icon: Sprout,
  },
]

const AI_SAMPLES = [
  'Tôi bị đau dạ dày & dị ứng đậu nành',
  'Huyết áp cao, muốn ăn nhạt',
  'Thuần chay & dị ứng hải sản',
]

function normalizeDiet(diet?: string | null): DietPreferenceValue {
  if (diet === 'VEGAN') return 'VEGAN'
  if (diet === 'VEGETARIAN') return 'VEGETARIAN'
  return 'NON_VEGETARIAN'
}

function formatDietLabel(diet?: string | null): string {
  if (diet === 'VEGAN') return 'Thuần chay'
  if (diet === 'VEGETARIAN') return 'Ăn chay'
  return 'Ăn đa dạng'
}

function splitTokens(arr?: string[]): string[] {
  if (!Array.isArray(arr)) return []
  const out: string[] = []
  for (const raw of arr) {
    if (!raw) continue
    for (const part of raw.split(/[,;\n]+/)) {
      const clean = part.trim()
      if (clean && !out.some((x) => x.toLowerCase() === clean.toLowerCase())) {
        out.push(clean)
      }
    }
  }
  return out
}

function sameIdSet(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false
  const sA = [...a].sort((x, y) => x - y)
  const sB = [...b].sort((x, y) => x - y)
  return sA.every((v, idx) => v === sB[idx])
}

interface CatalogSectionProps {
  title: string
  description: string
  items: { id: number; name: string }[]
  selectedIds: number[]
  search: string
  onSearchChange: (v: string) => void
  searchPlaceholder: string
  onToggle: (id: number) => void
  isLoading: boolean
  isError: boolean
  onRetry: () => void
  tone: 'danger' | 'warn'
}

function CatalogSection({
  title,
  description,
  items,
  selectedIds,
  search,
  onSearchChange,
  searchPlaceholder,
  onToggle,
  isLoading,
  isError,
  onRetry,
  tone,
}: CatalogSectionProps) {
  const isDanger = tone === 'danger'
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return items
    return items.filter((item) => item.name.toLowerCase().includes(q))
  }, [items, search])

  return (
    <View className="gap-3 rounded-panel border border-line bg-white p-4">
      <View className="flex-row items-center justify-between gap-2">
        <View className="flex-row flex-1 items-center gap-2">
          {isDanger ? (
            <ShieldAlert size={18} color={colors.sale} />
          ) : (
            <HeartPulse size={18} color={colors.soil600} />
          )}
          <AppText weight="extrabold" className="text-sm text-ink">
            {title}
          </AppText>
        </View>
        {selectedIds.length > 0 && (
          <View
            className={cn(
              'rounded-full px-2.5 py-0.5',
              isDanger ? 'bg-red-50' : 'bg-amber-50',
            )}
          >
            <AppText
              weight="bold"
              className={cn('text-xs', isDanger ? 'text-sale' : 'text-soil-600')}
            >
              Đã chọn {selectedIds.length}
            </AppText>
          </View>
        )}
      </View>

      <AppText className="text-xs leading-relaxed text-ink-muted">{description}</AppText>

      <View className="flex-row items-center gap-2 rounded-xl border border-line bg-paper px-3 py-2">
        <Search size={15} color={colors.inkSubtle} />
        <TextInput
          value={search}
          onChangeText={onSearchChange}
          placeholder={searchPlaceholder}
          placeholderTextColor={colors.inkSubtle}
          className="flex-1 text-xs text-ink"
        />
        {search.length > 0 && (
          <Pressable onPress={() => onSearchChange('')}>
            <X size={14} color={colors.inkSubtle} />
          </Pressable>
        )}
      </View>

      {isError ? (
        <View className="flex-row items-center justify-between rounded-xl border border-red-200 bg-red-50 p-3">
          <View className="flex-row flex-1 items-center gap-2 pr-2">
            <AlertTriangle size={15} color={colors.sale} />
            <AppText className="text-xs text-sale">Không tải được danh mục.</AppText>
          </View>
          <Pressable
            onPress={onRetry}
            className="flex-row items-center gap-1 rounded-lg bg-white px-2.5 py-1.5"
          >
            <RefreshCw size={12} color={colors.sale} />
            <AppText weight="bold" className="text-xs text-sale">
              Thử lại
            </AppText>
          </Pressable>
        </View>
      ) : isLoading ? (
        <View className="flex-row items-center gap-2 py-2">
          <ActivityIndicator size="small" color={colors.leaf700} />
          <AppText className="text-xs text-ink-muted">Đang tải danh mục...</AppText>
        </View>
      ) : filtered.length === 0 ? (
        <AppText className="py-2 text-xs text-ink-muted">
          Không tìm thấy mục phù hợp với từ khóa.
        </AppText>
      ) : (
        <View className="flex-row flex-wrap gap-2">
          {filtered.map((item) => {
            const active = selectedIds.includes(item.id)
            return (
              <Pressable
                key={item.id}
                onPress={() => onToggle(item.id)}
                className={cn(
                  'flex-row items-center gap-1.5 rounded-xl border px-3 py-1.5',
                  active
                    ? isDanger
                      ? 'border-sale bg-sale'
                      : 'border-soil-600 bg-soil-600'
                    : 'border-line bg-paper',
                )}
              >
                {active ? (
                  <Check size={12} color={colors.white} />
                ) : (
                  <Plus size={12} color={colors.inkMuted} />
                )}
                <AppText
                  weight={active ? 'bold' : 'regular'}
                  className={cn('text-xs', active ? 'text-white' : 'text-ink')}
                >
                  {item.name}
                </AppText>
              </Pressable>
            )
          })}
        </View>
      )}
    </View>
  )
}

export default function HealthProfileScreen() {
  const showToast = useUiStore((s) => s.showToast)
  const profileQuery = useHealthProfile()
  const allergensQuery = useAllergensCatalog()
  const conditionsQuery = useHealthConditionsCatalog()
  const updateMutation = useUpdateHealthProfile()
  const extractMutation = useExtractHealthProfile()
  const confirmMutation = useConfirmHealthProfile()

  const [dietPreference, setDietPreference] = useState<DietPreferenceValue>('NON_VEGETARIAN')
  const [selectedAllergenIds, setSelectedAllergenIds] = useState<number[]>([])
  const [selectedConditionIds, setSelectedConditionIds] = useState<number[]>([])
  const [allergenSearch, setAllergenSearch] = useState('')
  const [conditionSearch, setConditionSearch] = useState('')

  const [aiPrompt, setAiPrompt] = useState('')
  const [extractedRequestId, setExtractedRequestId] = useState<number | null>(null)
  const [extractedDiff, setExtractedDiff] = useState<ProfileExtraction | null>(null)
  const [addAllergies, setAddAllergies] = useState<string[]>([])
  const [addConditions, setAddConditions] = useState<string[]>([])

  const savedDiet = normalizeDiet(profileQuery.data?.dietPreference)
  const savedAllergenIds = useMemo(
    () => (profileQuery.data?.allergens ?? []).map((a) => a.id).filter((id) => id > 0),
    [profileQuery.data?.allergens],
  )
  const savedConditionIds = useMemo(
    () => (profileQuery.data?.healthConditions ?? []).map((c) => c.id).filter((id) => id > 0),
    [profileQuery.data?.healthConditions],
  )

  useEffect(() => {
    if (!profileQuery.data) return
    setDietPreference(normalizeDiet(profileQuery.data.dietPreference))
    setSelectedAllergenIds(
      (profileQuery.data.allergens ?? []).map((a) => a.id).filter((id) => id > 0),
    )
    setSelectedConditionIds(
      (profileQuery.data.healthConditions ?? []).map((c) => c.id).filter((id) => id > 0),
    )
  }, [profileQuery.data])

  const isDirty = useMemo(() => {
    if (!profileQuery.data) return false
    return (
      dietPreference !== savedDiet ||
      !sameIdSet(selectedAllergenIds, savedAllergenIds) ||
      !sameIdSet(selectedConditionIds, savedConditionIds)
    )
  }, [
    profileQuery.data,
    dietPreference,
    savedDiet,
    selectedAllergenIds,
    savedAllergenIds,
    selectedConditionIds,
    savedConditionIds,
  ])

  const toggleAllergen = (id: number) => {
    setSelectedAllergenIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    )
  }

  const toggleCondition = (id: number) => {
    setSelectedConditionIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    )
  }

  const handleReset = () => {
    setDietPreference(savedDiet)
    setSelectedAllergenIds(savedAllergenIds)
    setSelectedConditionIds(savedConditionIds)
  }

  const handleSave = async () => {
    if (!isDirty || updateMutation.isPending) return
    try {
      await updateMutation.mutateAsync({
        dietPreference,
        allergenIds: selectedAllergenIds.filter((id) => id > 0),
        conditionIds: selectedConditionIds.filter((id) => id > 0),
      })
      showToast('Đã lưu hồ sơ dinh dưỡng & dị ứng!')
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Không thể lưu hồ sơ sức khỏe lúc này.'))
    }
  }

  const handleAiExtract = async () => {
    if (!aiPrompt.trim()) {
      showToast('Vui lòng nhập mô tả dị ứng hoặc tình trạng sức khỏe.')
      return
    }
    try {
      const res = await extractMutation.mutateAsync({ text: aiPrompt.trim() })
      const diffAny = res.diff as ProfileExtraction & {
        add_conditions?: string[]
        add_allergies?: string[]
      }
      setExtractedRequestId(res.requestId)
      setExtractedDiff(res.diff)
      setAddConditions(splitTokens(diffAny?.addConditions || diffAny?.add_conditions))
      setAddAllergies(splitTokens(diffAny?.addAllergies || diffAny?.add_allergies))
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Không thể phân tích bằng AI lúc này.'))
    }
  }

  const hasAiChanges =
    addConditions.length > 0 ||
    addAllergies.length > 0 ||
    (extractedDiff?.removeConditions?.length ?? 0) > 0 ||
    (extractedDiff?.removeAllergies?.length ?? 0) > 0 ||
    Boolean(extractedDiff?.dietPreference)

  const handleAiConfirm = async () => {
    if (!extractedRequestId || !extractedDiff || !hasAiChanges) return
    try {
      await confirmMutation.mutateAsync({
        requestId: extractedRequestId,
        data: {
          diff: {
            ...extractedDiff,
            addConditions,
            addAllergies,
          },
        },
      })
      setExtractedDiff(null)
      setExtractedRequestId(null)
      setAddConditions([])
      setAddAllergies([])
      setAiPrompt('')
      showToast('Đã áp dụng đề xuất AI vào hồ sơ sức khỏe!')
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Không thể lưu đề xuất AI lúc này.'))
    }
  }

  const header = (
    <View className="flex-row items-center justify-between border-b border-line bg-white px-3 py-2.5">
      <View className="flex-row items-center gap-1.5 flex-1">
        <BackButton onPress={() => (router.canGoBack() ? router.back() : router.replace('/buyer/account'))} />
        <AppText accessibilityRole="header" weight="extrabold" className="text-base text-ink">
          Dinh dưỡng & Dị ứng
        </AppText>
      </View>
      <Pressable
        onPress={() => router.push('/buyer/meal-plan' as any)}
        className="flex-row items-center gap-1 rounded-xl bg-leaf-50 px-3 py-1.5"
      >
        <Sparkles size={14} color={colors.leaf700} />
        <AppText weight="bold" className="text-xs text-leaf-700">
          Thực đơn AI
        </AppText>
      </Pressable>
    </View>
  )

  if (profileQuery.isLoading) return <CapNongLoading message="Đang tải hồ sơ sức khỏe..." />
  if (profileQuery.isError) {
    return (
      <SafeAreaView className="flex-1 bg-paper" edges={['top']}>
        {header}
        <View className="flex-1 justify-center p-5">
          <ErrorState
            description={getErrorMessage(profileQuery.error, 'Không tải được hồ sơ sức khỏe.')}
            onRetry={() => void profileQuery.refetch()}
          />
        </View>
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView className="flex-1 bg-paper" edges={['top', 'bottom']}>
      {header}
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1">
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="gap-4 p-4 pb-10">
          {/* Thẻ tóm tắt */}
          <View className="gap-2 rounded-panel border border-leaf-200 bg-leaf-50/70 p-4">
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-2">
                <ShieldCheck size={17} color={colors.leaf700} />
                <AppText weight="extrabold" className="text-sm text-leaf-800">
                  Đang bảo vệ an toàn thực phẩm
                </AppText>
              </View>
            </View>
            <AppText className="text-xs leading-relaxed text-ink-muted">
              AI tự động lọc món ăn an toàn và cảnh báo dị ứng khi bạn tạo thực đơn hoặc chọn combo.
            </AppText>
            <View className="flex-row flex-wrap gap-2 pt-1">
              <View className="rounded-lg border border-leaf-200 bg-white px-2.5 py-1">
                <AppText weight="semibold" className="text-xs text-ink">
                  Chế độ: {formatDietLabel(savedDiet)}
                </AppText>
              </View>
              <View className="rounded-lg border border-leaf-200 bg-white px-2.5 py-1">
                <AppText weight="semibold" className="text-xs text-ink">
                  Dị ứng: {savedAllergenIds.length}
                </AppText>
              </View>
              <View className="rounded-lg border border-leaf-200 bg-white px-2.5 py-1">
                <AppText weight="semibold" className="text-xs text-ink">
                  Bệnh lý: {savedConditionIds.length}
                </AppText>
              </View>
            </View>
          </View>

          {/* 1. Chế độ ăn uống ưu tiên */}
          <View className="gap-3 rounded-panel border border-line bg-white p-4">
            <AppText weight="extrabold" className="text-sm text-ink">
              1. Chế độ ăn uống ưu tiên
            </AppText>
            <View className="gap-2.5">
              {DIET_OPTIONS.map((opt) => {
                const Icon = opt.icon
                const active = dietPreference === opt.value
                return (
                  <Pressable
                    key={opt.value}
                    onPress={() => setDietPreference(opt.value)}
                    className={cn(
                      'flex-row items-center gap-3 rounded-2xl border p-3.5',
                      active ? 'border-leaf-600 bg-leaf-50/75' : 'border-line bg-paper',
                    )}
                  >
                    <View
                      className={cn(
                        'size-9 items-center justify-center rounded-xl border',
                        active ? 'border-leaf-200 bg-white' : 'border-line bg-white',
                      )}
                    >
                      <Icon size={18} color={active ? colors.leaf700 : colors.inkMuted} />
                    </View>
                    <View className="flex-1">
                      <AppText weight="bold" className="text-xs text-ink">
                        {opt.label}
                      </AppText>
                      <AppText className="mt-0.5 text-[11px] text-ink-muted">{opt.subtitle}</AppText>
                    </View>
                    <View
                      className={cn(
                        'size-5 items-center justify-center rounded-full border',
                        active ? 'border-leaf-600 bg-leaf-600' : 'border-line-strong bg-white',
                      )}
                    >
                      {active && <Check size={12} color={colors.white} />}
                    </View>
                  </Pressable>
                )
              })}
            </View>
          </View>

          {/* 2. Dị ứng thực phẩm */}
          <CatalogSection
            title="2. Dị ứng thực phẩm"
            description="Chọn các thực phẩm bạn bị dị ứng để hệ thống tự động loại bỏ khỏi thực đơn AI."
            items={allergensQuery.data ?? []}
            selectedIds={selectedAllergenIds}
            search={allergenSearch}
            onSearchChange={setAllergenSearch}
            searchPlaceholder="Tìm thực phẩm gây dị ứng..."
            onToggle={toggleAllergen}
            isLoading={allergensQuery.isLoading}
            isError={allergensQuery.isError}
            onRetry={() => void allergensQuery.refetch()}
            tone="danger"
          />

          {/* 3. Tình trạng sức khỏe */}
          <CatalogSection
            title="3. Tình trạng sức khỏe & bệnh lý"
            description="Giúp AI cân đối thực đơn phù hợp với thể trạng và nhu cầu dinh dưỡng của bạn."
            items={conditionsQuery.data ?? []}
            selectedIds={selectedConditionIds}
            search={conditionSearch}
            onSearchChange={setConditionSearch}
            searchPlaceholder="Tìm tình trạng sức khỏe..."
            onToggle={toggleCondition}
            isLoading={conditionsQuery.isLoading}
            isError={conditionsQuery.isError}
            onRetry={() => void conditionsQuery.refetch()}
            tone="warn"
          />

          {/* 4. Trợ lý AI phân tích & bổ sung hồ sơ */}
          <View className="gap-3 rounded-panel border border-leaf-200 bg-white p-4">
            <View className="flex-row items-center gap-2">
              <Sparkles size={17} color={colors.leaf700} />
              <AppText weight="extrabold" className="text-sm text-ink">
                4. Trợ lý AI bổ sung dị ứng / bệnh lý ngoài danh mục
              </AppText>
            </View>
            <AppText className="text-xs text-ink-muted">
              Mô tả triệu chứng hoặc thực phẩm cần kiêng, AI sẽ đề xuất và lưu trực tiếp vào hồ sơ.
            </AppText>

            <TextInput
              multiline
              numberOfLines={3}
              value={aiPrompt}
              onChangeText={setAiPrompt}
              placeholder="Ví dụ: Tôi bị trào ngược dạ dày và dị ứng tôm cua..."
              placeholderTextColor={colors.inkSubtle}
              textAlignVertical="top"
              className="min-h-[82px] rounded-xl border border-line-strong bg-paper p-3 text-xs text-ink"
            />

            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View className="flex-row gap-2">
                {AI_SAMPLES.map((sample) => (
                  <Pressable
                    key={sample}
                    onPress={() => setAiPrompt(sample)}
                    className="rounded-full border border-line bg-paper px-3 py-1.5"
                  >
                    <AppText weight="semibold" className="text-[11px] text-leaf-700">
                      {sample}
                    </AppText>
                  </Pressable>
                ))}
              </View>
            </ScrollView>

            <Button
              title={extractMutation.isPending ? 'Đang phân tích...' : 'Phân tích bằng AI'}
              icon={Sparkles}
              loading={extractMutation.isPending}
              disabled={!aiPrompt.trim() || extractMutation.isPending}
              onPress={handleAiExtract}
            />

            {extractedDiff && (
              <View className="gap-3 rounded-2xl border border-leaf-200 bg-leaf-50/50 p-3.5">
                <AppText weight="extrabold" className="text-xs text-leaf-800">
                  Đề xuất từ Trợ lý AI
                </AppText>

                {(extractedDiff.advice || extractedDiff.notes) && (
                  <View className="gap-1 rounded-xl border border-line bg-white p-3">
                    <View className="flex-row items-center gap-1.5">
                      <Lightbulb size={13} color={colors.soil600} />
                      <AppText weight="bold" className="text-xs text-leaf-700">
                        Lời khuyên dinh dưỡng
                      </AppText>
                    </View>
                    <AppText className="text-xs leading-relaxed text-ink">
                      {extractedDiff.advice || extractedDiff.notes}
                    </AppText>
                  </View>
                )}

                {extractedDiff.dietPreference && (
                  <AppText className="text-xs text-ink">
                    Chế độ ăn đề xuất:{' '}
                    <AppText weight="bold" className="text-leaf-700">
                      {formatDietLabel(extractedDiff.dietPreference)}
                    </AppText>
                  </AppText>
                )}

                {addAllergies.length > 0 && (
                  <View className="gap-1">
                    <AppText weight="bold" className="text-[11px] text-sale">
                      Dị ứng sẽ thêm:
                    </AppText>
                    <View className="flex-row flex-wrap gap-1.5">
                      {addAllergies.map((item) => (
                        <Pressable
                          key={item}
                          onPress={() => setAddAllergies((p) => p.filter((x) => x !== item))}
                          className="flex-row items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1"
                        >
                          <AppText weight="bold" className="text-xs text-sale">
                            + {item}
                          </AppText>
                          <X size={12} color={colors.sale} />
                        </Pressable>
                      ))}
                    </View>
                  </View>
                )}

                {addConditions.length > 0 && (
                  <View className="gap-1">
                    <AppText weight="bold" className="text-[11px] text-soil-600">
                      Tình trạng sẽ thêm:
                    </AppText>
                    <View className="flex-row flex-wrap gap-1.5">
                      {addConditions.map((item) => (
                        <Pressable
                          key={item}
                          onPress={() => setAddConditions((p) => p.filter((x) => x !== item))}
                          className="flex-row items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1"
                        >
                          <AppText weight="bold" className="text-xs text-soil-600">
                            + {item}
                          </AppText>
                          <X size={12} color={colors.soil600} />
                        </Pressable>
                      ))}
                    </View>
                  </View>
                )}

                {hasAiChanges && (
                  <Button
                    title={confirmMutation.isPending ? 'Đang lưu...' : 'Xác nhận & Lưu đề xuất AI'}
                    icon={CheckCircle2}
                    loading={confirmMutation.isPending}
                    onPress={handleAiConfirm}
                  />
                )}
              </View>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Thanh Lưu hồ sơ cố định ở đáy */}
      <View className="border-t border-line bg-white px-4 py-3">
        {isDirty ? (
          <View className="flex-row items-center gap-2.5">
            <Pressable
              onPress={handleReset}
              disabled={updateMutation.isPending}
              className="flex-row items-center gap-1.5 rounded-xl border border-line px-3.5 py-3"
            >
              <RotateCcw size={15} color={colors.inkMuted} />
              <AppText weight="bold" className="text-xs text-ink-muted">
                Hoàn tác
              </AppText>
            </Pressable>
            <View className="flex-1">
              <Button
                title="Lưu hồ sơ sức khỏe"
                loading={updateMutation.isPending}
                onPress={handleSave}
              />
            </View>
          </View>
        ) : (
          <View className="flex-row items-center justify-center gap-2 py-1">
            <ShieldCheck size={15} color={colors.leaf700} />
            <AppText weight="semibold" className="text-xs text-ink-muted">
              Hồ sơ đã được đồng bộ với Thực đơn AI
            </AppText>
          </View>
        )}
      </View>
    </SafeAreaView>
  )
}

import { router } from 'expo-router'
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  Bot,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  Circle,
  DollarSign,
  Flame,
  HeartPulse,
  Info,
  Layers,
  Lightbulb,
  ShoppingBag,
  Sparkles,
  Trash2,
  Utensils,
} from 'lucide-react-native'
import { useEffect, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ActivityIndicator, Modal, Pressable, ScrollView, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Image } from 'expo-image'
import { AppText, Button, ChoiceChips, ConfirmDialog, TextField } from '@/components/ui'
import { useMyCart } from '@/features/cart/hooks/useCartQueries'
import { money } from '@/features/product'
import PlanAiCopilotModal from '@/features/meal-plan/components/PlanAiCopilotModal'
import {
  buildPlanItemsSignature,
  useAddedMealPlansStore,
} from '@/features/meal-plan/stores/useAddedMealPlansStore'
import {
  useAddPlanToCart,
  useArchivePlan,
  useConfirmPlan,
  useDeletePlan,
  useGenerateAiPlan,
  useMyPlans,
  usePlanDetail,
  usePreCheckPlan,
  useToggleMealCompleted,
} from '@/features/meal-plan/hooks/useMealPlanQueries'
import { cartService } from '@/services'
import type {
  BuildPlanResponse,
  MealType,
  PlanMealResponse,
  PlanPreCheckResponse,
  PlanScenarioOption,
} from '@/services/mealPlan.service'
import { useUiStore } from '@/stores'
import { colors } from '@/theme/colors'
import { getErrorMessage } from '@/utils/errors'
import { cn } from '@/utils/helpers'

const GOAL_OPTIONS = [
  { value: 'Ăn lành mạnh, cân bằng dinh dưỡng', label: 'Cân bằng' },
  { value: 'Tiết kiệm chi phí với nông sản giải cứu', label: 'Tiết kiệm' },
  { value: 'Ăn chay thanh đạm, thuần nông sản', label: 'Ăn chay' },
  { value: 'Tăng cơ, giàu đạm thực vật', label: 'Tăng đạm' },
  { value: 'Giảm cân, thanh lọc cơ thể', label: 'Giảm cân' },
]

const DAY_PRESETS = [1, 2, 3, 5, 7] as const
const PEOPLE_PRESETS = [1, 2, 3, 4, 6] as const

const MEAL_TYPE_LABELS: Record<string, string> = {
  BREAKFAST: 'Bữa sáng',
  LUNCH: 'Bữa trưa',
  DINNER: 'Bữa tối',
  SNACK: 'Bữa phụ',
}

function parseBudgetDigits(raw: string): number | undefined {
  const clean = raw.replace(/\D/g, '')
  if (!clean) return undefined
  const num = Number(clean)
  return Number.isFinite(num) && num > 0 ? num : undefined
}

export default function MealPlanScreen() {
  const showToast = useUiStore((s) => s.showToast)
  const queryClient = useQueryClient()
  const myPlansQuery = useMyPlans()
  const plans = myPlansQuery.data ?? []
  const addedPlans = useAddedMealPlansStore((s) => s.addedPlans)
  const markPlanAdded = useAddedMealPlansStore((s) => s.markPlanAdded)
  const clearPlanAdded = useAddedMealPlansStore((s) => s.clearPlanAdded)
  const cartQuery = useMyCart((cart) => {
    const map: Record<number, number> = {}
    cart.shopCarts?.forEach((sc) => {
      sc.items?.forEach((item) => {
        if (item.itemType === 'BUILD_COMBO') {
          const comboId = item.buildComboId ?? item.itemId
          if (comboId) {
            map[comboId] = (map[comboId] ?? 0) + (item.quantity || 0)
          }
        }
      })
    })
    return map
  })
  const cartComboQuantities = cartQuery.data
  const isCartFetched = cartQuery.isFetched
  const [selectedPlanId, setSelectedPlanId] = useState<number | null>(null)
  const activePlanId =
    (selectedPlanId && plans.some((p) => p.planId === selectedPlanId) ? selectedPlanId : null) ||
    (plans.length > 0 ? plans[0].planId : null)

  const detailQuery = usePlanDetail(activePlanId)
  const plan: BuildPlanResponse | null =
    activePlanId && detailQuery.data?.planId === activePlanId ? detailQuery.data : null

  const [selectedDayIdx, setSelectedDayIdx] = useState(0)
  const [createModalVisible, setCreateModalVisible] = useState(false)
  const [copilotVisible, setCopilotVisible] = useState(false)
  const [copilotInitialPrompt, setCopilotInitialPrompt] = useState<string | null>(null)
  const [archiveConfirmVisible, setArchiveConfirmVisible] = useState(false)
  const [deleteConfirmVisible, setDeleteConfirmVisible] = useState(false)
  const [isAddingMissingToCart, setIsAddingMissingToCart] = useState(false)

  const openCopilotWithPrompt = (prompt?: string) => {
    setCopilotInitialPrompt(prompt ?? null)
    setCopilotVisible(true)
  }

  // Form tạo thực đơn AI
  const [goal, setGoal] = useState(GOAL_OPTIONS[0].value)
  const [days, setDays] = useState('3')
  const [people, setPeople] = useState('2')
  const [budget, setBudget] = useState('620000')
  const [budgetTouched, setBudgetTouched] = useState(false)
  const [preferredMeals, setPreferredMeals] = useState<MealType[]>(['BREAKFAST', 'LUNCH', 'DINNER'])
  const [modalStep, setModalStep] = useState<'INPUT' | 'ADVISORY'>('INPUT')
  const [preCheckData, setPreCheckData] = useState<PlanPreCheckResponse | null>(null)

  const preCheckMutation = usePreCheckPlan()
  const generateMutation = useGenerateAiPlan()
  const confirmMutation = useConfirmPlan()
  const archiveMutation = useArchivePlan()
  const toggleMealMutation = useToggleMealCompleted()
  const addToCartMutation = useAddPlanToCart()
  const deleteMutation = useDeletePlan()

  const parsedDays = Math.min(7, Math.max(1, Number(days) || 3))
  const parsedPeople = Math.min(20, Math.max(1, Number(people) || 2))
  const parsedBudget = parseBudgetDigits(budget)

  // Ước tính chi phí tham khảo realtime ở Step 1
  const realtimeEstimate = useMemo(() => {
    const combosPerMeal = Math.max(1, Math.ceil(parsedPeople / 3))
    let minPerDay = 0
    let stdPerDay = 0
    for (const m of preferredMeals) {
      const isBreakfast = m === 'BREAKFAST'
      minPerDay += (isBreakfast ? 45000 : 60000) * combosPerMeal
      stdPerDay += (isBreakfast ? 55000 : 75000) * combosPerMeal
    }
    return {
      minTotal: Math.round((minPerDay * parsedDays) / 10000) * 10000,
      stdTotal: Math.round((stdPerDay * parsedDays) / 10000) * 10000,
    }
  }, [parsedDays, parsedPeople, preferredMeals])

  // Tự động đồng bộ ngân sách tham khảo khi đổi ngày / người / bữa nếu user chưa tự nhập tay
  useEffect(() => {
    if (!budgetTouched) {
      setBudget(String(realtimeEstimate.stdTotal))
    }
  }, [realtimeEstimate.stdTotal, budgetTouched])

  // Reset về Ngày 1 mỗi khi đổi kế hoạch đang xem (kể cả sau khi xóa kế hoạch)
  useEffect(() => {
    setSelectedDayIdx(0)
  }, [activePlanId])

  // Tổng hợp chi phí & dinh dưỡng thực tế (ưu tiên field tổng từ BE, fallback cộng từ planDays)
  const planSummary = useMemo(() => {
    if (!plan) {
      return { totalPrice: 0, totalCalories: 0, totalProtein: 0, totalCarbs: 0 }
    }
    const bePrice = plan.totalCost ?? plan.totalEstimatedPrice
    const beCal = plan.totalCalories
    const bePro = plan.totalProtein
    const beCarbs = plan.totalCarbs

    let calcPrice = 0
    let calcCal = 0
    let calcPro = 0
    let calcCarbs = 0
    for (const day of plan.planDays ?? []) {
      for (const meal of day.planMeals ?? []) {
        for (const item of meal.planMealItems ?? []) {
          const qty = item.quantity || 1
          calcPrice += (item.unitPriceSnapshot ?? 0) * qty
          calcCal += (item.calories ?? 0) * qty
          calcPro += (item.protein ?? 0) * qty
          calcCarbs += (item.carbs ?? 0) * qty
        }
      }
    }

    return {
      totalPrice: bePrice && bePrice > 0 ? bePrice : calcPrice,
      totalCalories: beCal && beCal > 0 ? beCal : calcCal,
      totalProtein: bePro && bePro > 0 ? bePro : calcPro,
      totalCarbs: beCarbs && beCarbs > 0 ? beCarbs : calcCarbs,
    }
  }, [plan])

  const planAlerts = useMemo(() => {
    const emptyMap = new Map<number, number>()
    if (!plan?.planDays) {
      return { totalNeededByCombo: emptyMap, stockIssueCount: 0, overBudgetDelta: 0 }
    }
    for (const day of plan.planDays) {
      for (const meal of day.planMeals ?? []) {
        for (const item of meal.planMealItems ?? []) {
          const qty = item.quantity || 1
          emptyMap.set(item.comboId, (emptyMap.get(item.comboId) ?? 0) + qty)
        }
      }
    }
    let stockIssueCount = 0
    for (const day of plan.planDays) {
      for (const meal of day.planMeals ?? []) {
        for (const item of meal.planMealItems ?? []) {
          const qty = item.quantity || 1
          const rem = item.remainingStock ?? item.combo?.remainingStock
          const totalNeeded = emptyMap.get(item.comboId) ?? qty
          if (item.inStock === false || (rem !== undefined && (rem < qty || rem < totalNeeded))) {
            stockIssueCount++
          }
        }
      }
    }
    const overBudgetDelta =
      plan.targetBudget && plan.targetBudget > 0 && planSummary.totalPrice > plan.targetBudget
        ? planSummary.totalPrice - plan.targetBudget
        : 0
    return { totalNeededByCombo: emptyMap, stockIssueCount, overBudgetDelta }
  }, [plan, planSummary.totalPrice])

  const isDraftPlan = plan?.status === 'AI_DRAFT' || plan?.status === 'DRAFT'

  // Theo dõi trạng thái ĐÃ THÊM VÀO GIỎ theo từng planId kết hợp giỏ hàng thật (useMyCart)
  const cartSyncState = useMemo(() => {
    const emptyResult = {
      status: 'NO_PURCHASABLE_ITEMS' as
        | 'NO_PURCHASABLE_ITEMS'
        | 'NOT_ADDED'
        | 'PLAN_UPDATED_AFTER_ADD'
        | 'ALREADY_ADDED',
      purchasableItems: {} as Record<number, number>,
      signature: '',
      deltaItems: [] as { comboId: number; deltaQty: number }[],
      purchasableCount: 0,
    }
    if (!plan?.planDays) return emptyResult

    const stockByCombo = new Map<number, number>()
    const inStockFlagByCombo = new Map<number, boolean>()
    for (const day of plan.planDays) {
      for (const meal of day.planMeals ?? []) {
        for (const item of meal.planMealItems ?? []) {
          const rem = item.remainingStock ?? item.combo?.remainingStock
          if (rem !== undefined) {
            stockByCombo.set(item.comboId, rem)
          }
          if (item.inStock === false) {
            inStockFlagByCombo.set(item.comboId, false)
          } else if (!inStockFlagByCombo.has(item.comboId)) {
            inStockFlagByCombo.set(item.comboId, true)
          }
        }
      }
    }

    const purchasableItems: Record<number, number> = {}
    let purchasableCount = 0
    for (const [comboId, neededQty] of planAlerts.totalNeededByCombo.entries()) {
      const rem = stockByCombo.get(comboId)
      const flag = inStockFlagByCombo.get(comboId) !== false
      const purchasableQty =
        rem !== undefined ? (rem > 0 ? Math.min(neededQty, rem) : 0) : flag ? neededQty : 0
      if (purchasableQty <= 0) continue
      purchasableItems[comboId] = purchasableQty
      purchasableCount++
    }

    if (purchasableCount === 0) {
      return emptyResult
    }

    const signature = buildPlanItemsSignature(purchasableItems)
    const addedRecord = addedPlans[plan.planId]
    if (!addedRecord) {
      return {
        status: 'NOT_ADDED' as const,
        purchasableItems,
        signature,
        deltaItems: [],
        purchasableCount,
      }
    }

    const deltaItems: { comboId: number; deltaQty: number }[] = []
    for (const [cidStr, targetQty] of Object.entries(purchasableItems)) {
      const comboId = Number(cidStr)
      const inCartQty = cartComboQuantities?.[comboId] ?? 0
      const deltaQty = Math.max(0, targetQty - inCartQty)
      if (deltaQty > 0) {
        deltaItems.push({ comboId, deltaQty })
      }
    }

    if (addedRecord.signature === signature && deltaItems.length === 0) {
      return {
        status: 'ALREADY_ADDED' as const,
        purchasableItems,
        signature,
        deltaItems: [],
        purchasableCount,
      }
    }

    if (deltaItems.length > 0) {
      return {
        status: 'PLAN_UPDATED_AFTER_ADD' as const,
        purchasableItems,
        signature,
        deltaItems,
        purchasableCount,
      }
    }

    return {
      status: 'ALREADY_ADDED' as const,
      purchasableItems,
      signature,
      deltaItems: [],
      purchasableCount,
    }
  }, [plan, planAlerts.totalNeededByCombo, addedPlans, cartComboQuantities])

  // Tự động gỡ dấu đã thêm nếu người dùng đã xóa hết món của thực đơn này khỏi giỏ hoặc thanh toán xong
  useEffect(() => {
    if (!plan || !isCartFetched || !cartComboQuantities) return
    const record = addedPlans[plan.planId]
    if (!record) return
    const anyStillInCart = Object.keys(record.items).some(
      (cid) => (cartComboQuantities[Number(cid)] ?? 0) > 0,
    )
    if (!anyStillInCart) {
      clearPlanAdded(plan.planId)
    }
  }, [plan, isCartFetched, cartComboQuantities, addedPlans, clearPlanAdded])

  const toggleMealType = (m: MealType) => {
    setPreferredMeals((prev) => {
      if (prev.includes(m)) {
        return prev.length > 1 ? prev.filter((item) => item !== m) : prev
      }
      return [...prev, m]
    })
  }

  const openCreateModal = () => {
    setModalStep('INPUT')
    setPreCheckData(null)
    setBudgetTouched(false)
    setCreateModalVisible(true)
  }

  const triggerGenerate = async (
    targetDays: number,
    targetPeople: number,
    targetBudget: number | undefined,
    targetMeals: MealType[],
  ) => {
    try {
      const res = await generateMutation.mutateAsync({
        goal,
        numberOfDays: targetDays,
        numberOfPeople: targetPeople,
        targetBudget: targetBudget && targetBudget > 0 ? targetBudget : undefined,
        preferredMealTypes: targetMeals,
        mealTypes: targetMeals,
      })
      showToast('AI đã lên thực đơn thành công!')
      setCreateModalVisible(false)
      setModalStep('INPUT')
      if (res.result?.planId) {
        setSelectedPlanId(res.result.planId)
        setSelectedDayIdx(0)
      }
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Chưa thể sinh thực đơn lúc này. Vui lòng thử lại.'))
    }
  }

  const handleGenerate = async () => {
    try {
      const checkRes = await preCheckMutation.mutateAsync({
        goal,
        numberOfDays: parsedDays,
        numberOfPeople: parsedPeople,
        targetBudget: parsedBudget,
        preferredMealTypes: preferredMeals,
        mealTypes: preferredMeals,
      })

      // Chỉ mở bước Tư vấn khi thực sự thiếu ngân sách hoặc thiếu tồn kho/loại bữa.
      // 1-2 người đủ tiền & đủ kho tạo thẳng luôn!
      const needAdvisory =
        checkRes?.shouldShowAdvisory !== undefined
          ? checkRes.shouldShowAdvisory
          : Boolean(
              checkRes &&
                (!checkRes.isFeasible || checkRes.hasBudgetWarning || checkRes.hasStockShortage),
            )

      if (checkRes && needAdvisory) {
        setPreCheckData(checkRes)
        setModalStep('ADVISORY')
        return
      }

      await triggerGenerate(parsedDays, parsedPeople, parsedBudget, preferredMeals)
    } catch {
      await triggerGenerate(parsedDays, parsedPeople, parsedBudget, preferredMeals)
    }
  }

  const handleApplyScenario = async (sc: PlanScenarioOption) => {
    const daysToUse = sc.suggestedDays || sc.adjustedDays || parsedDays
    const rawBudget = sc.suggestedBudget || sc.adjustedBudget
    const budgetToUse =
      sc.estimatedCost && (!rawBudget || rawBudget < sc.estimatedCost)
        ? Math.round(sc.estimatedCost)
        : rawBudget || (sc.estimatedCost ? Math.round(sc.estimatedCost) : undefined)
    const rawMeals = sc.suggestedMealTypes || sc.adjustedMealTypes
    const mealsToUse = rawMeals && rawMeals.length > 0 ? (rawMeals as MealType[]) : preferredMeals

    await triggerGenerate(daysToUse, parsedPeople, budgetToUse, mealsToUse)
  }

  const scenariosList: PlanScenarioOption[] =
    preCheckData?.scenarios ?? preCheckData?.suggestedScenarios ?? []

  const canProceedOriginal =
    preCheckData?.canProceedAsRequested !== undefined
      ? preCheckData.canProceedAsRequested
      : !preCheckData?.hasStockShortage

  const handleAddToCart = async () => {
    if (!plan || addToCartMutation.isPending || isAddingMissingToCart) return
    if (cartSyncState.status === 'ALREADY_ADDED') {
      router.push('/buyer/(tabs)/cart')
      return
    }
    if (cartSyncState.status === 'NO_PURCHASABLE_ITEMS') {
      showToast('Tất cả combo trong thực đơn hiện đã hết hàng hoặc chưa có món.')
      return
    }
    if (cartSyncState.status === 'PLAN_UPDATED_AFTER_ADD' && cartSyncState.deltaItems.length > 0) {
      setIsAddingMissingToCart(true)
      try {
        for (const item of cartSyncState.deltaItems) {
          await cartService.addToCart({
            itemType: 'BUILD_COMBO',
            itemId: item.comboId,
            quantity: item.deltaQty,
          })
        }
        await queryClient.refetchQueries({ queryKey: ['cart'] })
        markPlanAdded(plan.planId, cartSyncState.signature, cartSyncState.purchasableItems)
        showToast(
          `Đã cập nhật thêm ${cartSyncState.deltaItems.length} combo mới vào giỏ hàng!`,
        )
      } catch (err: unknown) {
        showToast(getErrorMessage(err, 'Không thể cập nhật giỏ hàng lúc này.'))
      } finally {
        setIsAddingMissingToCart(false)
      }
      return
    }

    try {
      const res = await addToCartMutation.mutateAsync(plan.planId)
      const list = res?.result
      const items = list?.items ?? []
      const addedItems = items.filter((i) => i.stockAvailable > 0)
      const skippedCount = items.length - addedItems.length
      markPlanAdded(plan.planId, cartSyncState.signature, cartSyncState.purchasableItems)
      if (skippedCount > 0 || list?.allInStock === false) {
        showToast(
          `Đã thêm ${addedItems.length}/${items.length} combo còn hàng vào giỏ (một số món thiếu kho đã tự điều chỉnh).`,
        )
      } else {
        showToast(`Đã thêm ${addedItems.length || items.length} combo trong thực đơn vào giỏ hàng!`)
      }
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Không thể thêm vào giỏ hàng lúc này.'))
    }
  }

  const handleConfirmPlan = async () => {
    if (!plan) return
    try {
      await confirmMutation.mutateAsync(plan.planId)
      showToast('Đã chốt kế hoạch thực đơn!')
    } catch {
      showToast('Không thể xác nhận lúc này.')
    }
  }

  const handleArchivePlan = () => {
    if (!plan) return
    setArchiveConfirmVisible(true)
  }

  const confirmArchivePlan = async () => {
    if (!plan || archiveMutation.isPending) return
    try {
      await archiveMutation.mutateAsync(plan.planId)
      setArchiveConfirmVisible(false)
      showToast('Đã lưu trữ thực đơn vào lịch sử.')
    } catch (err: unknown) {
      setArchiveConfirmVisible(false)
      showToast(getErrorMessage(err, 'Không thể lưu trữ thực đơn lúc này.'))
    }
  }

  const handleDeletePlan = () => {
    if (!plan) return
    setDeleteConfirmVisible(true)
  }

  const confirmDeletePlan = async () => {
    if (!plan || deleteMutation.isPending) return
    const deletedId = plan.planId
    try {
      await deleteMutation.mutateAsync(deletedId)
      clearPlanAdded(deletedId)
      setDeleteConfirmVisible(false)
      setCopilotVisible(false)
      setCopilotInitialPrompt(null)
      const remaining = plans.filter((p) => p.planId !== deletedId)
      setSelectedPlanId(remaining.length > 0 ? remaining[0].planId : null)
      setSelectedDayIdx(0)
      showToast('Đã xóa thực đơn.')
    } catch (err: unknown) {
      setDeleteConfirmVisible(false)
      showToast(getErrorMessage(err, 'Không thể xóa thực đơn.'))
    }
  }

  const handleToggleMeal = async (meal: PlanMealResponse) => {
    if (!plan) return
    if (plan.status === 'ARCHIVED') {
      showToast('Thực đơn đã lưu trữ, không thể thay đổi trạng thái bữa ăn.')
      return
    }
    if (plan.status !== 'CONFIRMED') {
      showToast('Thực đơn đang ở chế độ Nháp. Hãy bấm "Xác nhận" trước để đánh dấu các bữa đã ăn!')
      return
    }
    try {
      await toggleMealMutation.mutateAsync({
        planId: plan.planId,
        mealId: meal.id,
        completed: !meal.completed,
      })
      showToast(!meal.completed ? 'Đã đánh dấu: Đã ăn' : 'Đã chuyển về: Chưa ăn')
    } catch {
      showToast('Không thể cập nhật trạng thái bữa ăn lúc này.')
    }
  }

  const currentDay = plan?.planDays?.[selectedDayIdx] ?? plan?.planDays?.[0]

  return (
    <SafeAreaView className="flex-1 bg-surface-base" edges={['top', 'bottom']}>
      {/* Header */}
      <View className="flex-row items-center justify-between border-b border-line bg-white px-4 py-3">
        <Pressable
          onPress={() => router.back()}
          className="size-10 items-center justify-center rounded-full bg-paper"
        >
          <ChevronLeft size={22} color={colors.ink} />
        </Pressable>
        <AppText weight="bold" className="text-base text-ink">
          Thực Đơn Dinh Dưỡng AI
        </AppText>
        <View className="flex-row items-center gap-2">
          <Pressable
            onPress={() => router.push('/buyer/health-profile' as any)}
            accessibilityLabel="Hồ sơ dinh dưỡng và dị ứng"
            className="size-10 items-center justify-center rounded-full bg-paper active:bg-leaf-50"
          >
            <HeartPulse size={19} color={colors.leaf700} />
          </Pressable>
          <Pressable
            onPress={openCreateModal}
            accessibilityLabel="Tạo thực đơn AI mới"
            className="size-10 items-center justify-center rounded-full bg-leaf-50 active:bg-leaf-100"
          >
            <Sparkles size={20} color={colors.leaf700} />
          </Pressable>
        </View>
      </View>

      {myPlansQuery.isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color={colors.leaf700} />
          <AppText className="mt-3 text-xs text-ink-muted">Đang tải thực đơn...</AppText>
        </View>
      ) : plans.length === 0 ? (
        <View className="flex-1 items-center justify-center p-6 text-center">
          <View className="size-20 items-center justify-center rounded-full bg-leaf-50">
            <Utensils size={40} color={colors.leaf700} />
          </View>
          <AppText weight="bold" className="mt-4 text-center text-lg text-ink">
            Chưa có kế hoạch thực đơn
          </AppText>
          <AppText className="mt-2 text-center text-xs leading-relaxed text-ink-muted">
            Hãy để AI thông minh giúp bạn tự động phối các combo nông sản giải cứu thành bữa ăn dinh dưỡng phù hợp với ngân sách.
          </AppText>
          <Button
            title="Tạo thực đơn AI ngay"
            icon={Sparkles}
            className="mt-6 w-full max-w-xs"
            onPress={openCreateModal}
          />
          <Pressable
            onPress={() => router.push('/buyer/health-profile' as any)}
            className="mt-3 flex-row items-center gap-1.5 rounded-xl border border-line bg-white px-4 py-2.5"
          >
            <HeartPulse size={15} color={colors.leaf700} />
            <AppText weight="bold" className="text-xs text-leaf-700">
              Cài đặt Dinh dưỡng & Dị ứng
            </AppText>
          </Pressable>
        </View>
      ) : (
        <ScrollView className="flex-1" contentContainerClassName="p-4 pb-24 gap-4">
          {/* Header chọn kế hoạch nếu có nhiều */}
          {plans.length > 1 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row">
              <View className="flex-row gap-2">
                {plans.map((p) => {
                  const isSel = p.planId === activePlanId
                  return (
                    <Pressable
                      key={p.planId}
                      onPress={() => {
                        setSelectedPlanId(p.planId)
                        setSelectedDayIdx(0)
                      }}
                      className={cn(
                        'rounded-xl border px-3.5 py-2',
                        isSel ? 'border-leaf-600 bg-leaf-600' : 'border-line bg-white',
                      )}
                    >
                      <AppText
                        weight={isSel ? 'bold' : 'regular'}
                        className={cn('text-xs', isSel ? 'text-white' : 'text-ink')}
                      >
                        {p.planName || `Kế hoạch #${p.planId}`}
                      </AppText>
                    </Pressable>
                  )
                })}
              </View>
            </ScrollView>
          )}

          {/* Card tổng quan kế hoạch */}
          {plan && (
            <View className="gap-3 rounded-2xl border border-line bg-white p-4">
              <View className="flex-row items-start justify-between">
                <View className="flex-1 pr-2">
                  <View className="flex-row items-center gap-1.5">
                    <Sparkles size={16} color={colors.leaf700} />
                    <AppText weight="bold" className="text-base text-ink">
                      {plan.planName}
                    </AppText>
                  </View>
                  <AppText className="mt-1 text-xs text-ink-muted">
                    {plan.numberOfDays} ngày · {plan.numberOfPeople} người ăn · Trạng thái:{' '}
                    <AppText weight="semibold" className="text-leaf-700">
                      {plan.status === 'CONFIRMED'
                        ? 'Đã xác nhận'
                        : plan.status === 'ARCHIVED'
                          ? 'Đã lưu trữ'
                          : 'Bản nháp AI'}
                    </AppText>
                  </AppText>
                </View>
                {(plan.status === 'DRAFT' || plan.status === 'AI_DRAFT') && (
                  <Pressable onPress={handleDeletePlan} className="p-1.5 opacity-70 active:opacity-100">
                    <Trash2 size={18} color={colors.sale} />
                  </Pressable>
                )}
              </View>

              {/* Dinh dưỡng & Giá */}
              <View className="flex-row items-center justify-between rounded-xl bg-leaf-50/70 p-3">
                <View className="items-center">
                  <AppText className="text-xs text-ink-muted">Ước tính</AppText>
                  <AppText weight="bold" className="text-sm text-leaf-700">
                    {money(planSummary.totalPrice)}
                  </AppText>
                </View>
                <View className="h-6 w-px bg-leaf-200" />
                <View className="items-center">
                  <View className="flex-row items-center gap-1">
                    <Flame size={12} color={colors.soil600} />
                    <AppText className="text-xs text-ink-muted">Tổng Calo</AppText>
                  </View>
                  <AppText weight="bold" className="text-sm text-ink">
                    {Math.round(planSummary.totalCalories).toLocaleString('vi-VN')} calo
                  </AppText>
                </View>
                <View className="h-6 w-px bg-leaf-200" />
                <View className="items-center">
                  <AppText className="text-xs text-ink-muted">Đạm / Bột đường</AppText>
                  <AppText weight="semibold" className="text-xs text-ink">
                    {Math.round(planSummary.totalProtein)}g / {Math.round(planSummary.totalCarbs)}g
                  </AppText>
                </View>
              </View>

              {/* Nút hành động */}
              {plan.status === 'ARCHIVED' ? (
                <View className="flex-row items-center justify-center gap-1.5 rounded-xl border border-line bg-paper-warm py-2.5">
                  <Archive size={14} color={colors.inkMuted} />
                  <AppText weight="semibold" className="text-xs text-ink-muted">
                    Thực đơn đã lưu trữ · Chế độ chỉ xem
                  </AppText>
                </View>
              ) : (
                <View className="flex-row gap-2 pt-1">
                  {(plan.status === 'DRAFT' || plan.status === 'AI_DRAFT') && (
                    <Button
                      title="Xác nhận"
                      variant="outline"
                      loading={confirmMutation.isPending}
                      onPress={handleConfirmPlan}
                      className="flex-1"
                    />
                  )}
                  {plan.status === 'CONFIRMED' && (
                    <Button
                      title="Lưu trữ"
                      icon={Archive}
                      variant="outline"
                      loading={archiveMutation.isPending}
                      onPress={handleArchivePlan}
                      className="flex-1"
                    />
                  )}
                  {cartSyncState.status === 'ALREADY_ADDED' ? (
                    <Button
                      title="Đã thêm · Xem giỏ"
                      icon={CheckCircle2}
                      variant="outline"
                      onPress={() => router.push('/buyer/(tabs)/cart')}
                      className="flex-1"
                    />
                  ) : (
                    <Button
                      title={
                        cartSyncState.status === 'NO_PURCHASABLE_ITEMS'
                          ? 'Hết hàng'
                          : cartSyncState.status === 'PLAN_UPDATED_AFTER_ADD'
                            ? 'Cập nhật giỏ hàng'
                            : 'Thêm vào giỏ'
                      }
                      icon={ShoppingBag}
                      disabled={cartSyncState.status === 'NO_PURCHASABLE_ITEMS'}
                      loading={addToCartMutation.isPending || isAddingMissingToCart}
                      onPress={handleAddToCart}
                      className="flex-1"
                    />
                  )}
                </View>
              )}
            </View>
          )}

          {/* Cảnh báo tồn kho / vượt ngân sách (shortcut 1 chạm sang AI Đồng Hành) */}
          {plan && isDraftPlan && planAlerts.stockIssueCount > 0 && (
            <View className="gap-2.5 rounded-2xl border border-sale/30 bg-sale-soft p-3.5">
              <View className="flex-row items-start gap-2.5">
                <AlertTriangle size={18} color={colors.sale} />
                <View className="flex-1 gap-0.5">
                  <AppText weight="bold" className="text-xs text-sale">
                    Có {planAlerts.stockIssueCount} món đang thiếu hoặc hết tồn kho
                  </AppText>
                  <AppText className="text-xs leading-relaxed text-ink">
                    Bạn có thể nhờ AI Đồng Hành tìm combo còn hàng thay thế ngay trước khi đặt đi chợ.
                  </AppText>
                </View>
              </View>
              <Pressable
                onPress={() =>
                  openCopilotWithPrompt('Đổi giúp tôi các món đang hết hoặc thiếu hàng trong thực đơn')
                }
                className="flex-row items-center justify-center gap-1.5 rounded-xl bg-sale py-2.5 active:opacity-85"
              >
                <Sparkles size={14} color={colors.white} />
                <AppText weight="bold" className="text-xs text-white">
                  Nhờ AI đổi món còn hàng
                </AppText>
              </Pressable>
            </View>
          )}

          {plan && isDraftPlan && planAlerts.stockIssueCount === 0 && planAlerts.overBudgetDelta > 0 && (
            <View className="gap-2.5 rounded-2xl border border-sun-500/45 bg-sun-100/70 p-3.5">
              <View className="flex-row items-start gap-2.5">
                <DollarSign size={18} color={colors.soil600} />
                <View className="flex-1 gap-0.5">
                  <AppText weight="bold" className="text-xs text-soil-900">
                    Chi phí vượt ngân sách khoảng +{money(planAlerts.overBudgetDelta)}
                  </AppText>
                  <AppText className="text-xs leading-relaxed text-soil-800">
                    Nhờ AI Đồng Hành gợi ý đổi sang combo tiết kiệm hơn nhưng vẫn đủ dinh dưỡng.
                  </AppText>
                </View>
              </View>
              <Pressable
                onPress={() =>
                  openCopilotWithPrompt(
                    'Chi phí thực đơn đang vượt ngân sách mục tiêu, hãy giúp tôi cân đối lại chi phí tiết kiệm hơn nhé!',
                  )
                }
                className="flex-row items-center justify-center gap-1.5 rounded-xl bg-soil-600 py-2.5 active:opacity-85"
              >
                <Sparkles size={14} color={colors.white} />
                <AppText weight="bold" className="text-xs text-white">
                  Nhờ AI cân đối tiết kiệm
                </AppText>
              </Pressable>
            </View>
          )}

          {/* Chọn ngày (Ngày 1 -> Ngày N) */}
          {plan && plan.planDays && plan.planDays.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row">
              <View className="flex-row gap-2">
                {plan.planDays.map((d, idx) => {
                  const isSel = idx === selectedDayIdx
                  return (
                    <Pressable
                      key={d.id || idx}
                      onPress={() => setSelectedDayIdx(idx)}
                      className={cn(
                        'items-center rounded-xl border px-4 py-2',
                        isSel ? 'border-leaf-600 bg-leaf-600' : 'border-line bg-white',
                      )}
                    >
                      <AppText
                        weight={isSel ? 'bold' : 'regular'}
                        className={cn('text-xs', isSel ? 'text-white' : 'text-ink-muted')}
                      >
                        Ngày {d.dayIndex || idx + 1}
                      </AppText>
                    </Pressable>
                  )
                })}
              </View>
            </ScrollView>
          )}

          {/* Danh sách bữa ăn trong ngày */}
          {currentDay ? (
            <View className="gap-3">
              {currentDay.planMeals.map((meal: PlanMealResponse) => {
                const label = MEAL_TYPE_LABELS[meal.mealType] || meal.mealType
                return (
                  <View key={meal.id} className="gap-2.5 rounded-2xl border border-line bg-white p-3.5">
                    <View className="flex-row items-center justify-between border-b border-line pb-2">
                      <View className="flex-row items-center gap-2">
                        <Utensils size={15} color={colors.leaf700} />
                        <AppText weight="bold" className="text-sm text-ink">
                          {label}
                        </AppText>
                      </View>
                      <Pressable
                        onPress={() => void handleToggleMeal(meal)}
                        className="flex-row items-center gap-1.5"
                      >
                        {meal.completed ? (
                          <CheckCircle2 size={16} color={colors.leaf700} />
                        ) : (
                          <Circle size={16} color={colors.inkSubtle} />
                        )}
                        <AppText
                          className={cn(
                            'text-xs',
                            meal.completed ? 'text-leaf-700' : 'text-ink-muted',
                          )}
                        >
                          {plan?.status !== 'CONFIRMED'
                            ? 'Bản nháp'
                            : meal.completed
                              ? 'Đã ăn'
                              : 'Chưa ăn'}
                        </AppText>
                      </Pressable>
                    </View>

                    {meal.planMealItems && meal.planMealItems.length > 0 ? (
                      meal.planMealItems.map((item) => {
                        const qty = item.quantity || 1
                        const rem = item.remainingStock ?? item.combo?.remainingStock
                        const totalNeeded = planAlerts.totalNeededByCombo.get(item.comboId) ?? qty
                        const isOut = rem !== undefined ? rem <= 0 : item.inStock === false
                        const isPartial =
                          !isOut &&
                          rem !== undefined &&
                          rem > 0 &&
                          (item.inStock === false || rem < totalNeeded)
                        return (
                          <View key={item.id} className="flex-row items-center gap-3 pt-1">
                            {item.imageUrl ? (
                              <Image
                                source={{ uri: item.imageUrl }}
                                className="size-14 rounded-xl bg-paper"
                              />
                            ) : (
                              <View className="size-14 items-center justify-center rounded-xl bg-leaf-50">
                                <Utensils size={20} color={colors.leaf700} />
                              </View>
                            )}
                            <View className="flex-1">
                              <AppText weight="bold" numberOfLines={1} className="text-sm text-ink">
                                {item.comboName}
                              </AppText>
                              <View className="mt-1 flex-row flex-wrap items-center gap-1.5">
                                {isOut ? (
                                  <View className="rounded-md bg-sale-soft px-2 py-0.5">
                                    <AppText weight="bold" className="text-xs text-sale">
                                      Hết hàng
                                    </AppText>
                                  </View>
                                ) : isPartial ? (
                                  <View className="rounded-md bg-sun-100 px-2 py-0.5">
                                    <AppText weight="bold" className="text-xs text-soil-800">
                                      Chỉ còn {rem}/{totalNeeded} suất
                                    </AppText>
                                  </View>
                                ) : null}
                                {!!item.aiReasonTag && (
                                  <View className="rounded-md bg-leaf-50 px-2 py-0.5">
                                    <AppText className="text-xs text-leaf-700">
                                      {item.aiReasonTag}
                                    </AppText>
                                  </View>
                                )}
                              </View>
                              <View className="mt-1 flex-row items-center justify-between">
                                <AppText className="text-xs text-ink-muted">
                                  SL: {item.quantity}
                                  {item.calories ? ` · ${Math.round(item.calories)} calo` : ''}
                                </AppText>
                                <AppText weight="bold" className="text-xs text-leaf-700">
                                  {money(item.unitPriceSnapshot)}
                                </AppText>
                              </View>
                            </View>
                          </View>
                        )
                      })
                    ) : (
                      <AppText className="py-2 text-center text-xs text-ink-muted">
                        Chưa có món trong bữa này
                      </AppText>
                    )}
                  </View>
                )
              })}
            </View>
          ) : (
            <View className="items-center rounded-2xl border border-line bg-white p-6">
              <AppText className="text-xs text-ink-muted">
                Chọn ngày để xem chi tiết bữa ăn
              </AppText>
            </View>
          )}
        </ScrollView>
      )}

      {/* Modal Tạo Thực Đơn AI Mới */}
      <Modal
        visible={createModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setCreateModalVisible(false)}
      >
        <View className="flex-1 justify-end bg-black/50">
          <View className="max-h-[90%] rounded-t-3xl bg-white p-5">
            <View className="flex-row items-center justify-between border-b border-line pb-3">
              <View className="flex-row items-center gap-2">
                <Sparkles size={18} color={colors.leaf700} />
                <AppText weight="bold" className="text-base text-ink">
                  {modalStep === 'INPUT' ? 'Tạo Thực Đơn Bằng AI' : 'Gợi Ý Điều Chỉnh Thực Đơn'}
                </AppText>
              </View>
              <Pressable onPress={() => setCreateModalVisible(false)} className="p-1">
                <AppText className="text-xs font-semibold text-ink-muted">Đóng</AppText>
              </Pressable>
            </View>

            {modalStep === 'INPUT' ? (
              <ScrollView className="py-4" contentContainerClassName="gap-4 pb-4">
                <View className="gap-1.5">
                  <AppText weight="semibold" className="text-xs text-ink">
                    Mục tiêu dinh dưỡng
                  </AppText>
                  <ChoiceChips
                    label="Mục tiêu dinh dưỡng"
                    options={GOAL_OPTIONS}
                    value={goal}
                    onChange={setGoal}
                  />
                </View>

                {/* Số ngày nhanh */}
                <View className="gap-1.5">
                  <AppText weight="semibold" className="text-xs text-ink">
                    Số ngày lên kế hoạch ({parsedDays} ngày)
                  </AppText>
                  <View className="flex-row gap-2">
                    {DAY_PRESETS.map((d) => {
                      const active = parsedDays === d
                      return (
                        <Pressable
                          key={d}
                          onPress={() => setDays(String(d))}
                          className={cn(
                            'flex-1 items-center rounded-xl border py-2.5',
                            active
                              ? 'border-leaf-600 bg-leaf-600'
                              : 'border-line bg-paper',
                          )}
                        >
                          <AppText
                            weight="bold"
                            className={cn('text-xs', active ? 'text-white' : 'text-ink-muted')}
                          >
                            {d}N
                          </AppText>
                        </Pressable>
                      )
                    })}
                  </View>
                </View>

                {/* Số người nhanh */}
                <View className="gap-1.5">
                  <AppText weight="semibold" className="text-xs text-ink">
                    Số người ăn ({parsedPeople} người)
                  </AppText>
                  <View className="flex-row gap-2">
                    {PEOPLE_PRESETS.map((p) => {
                      const active = parsedPeople === p
                      return (
                        <Pressable
                          key={p}
                          onPress={() => setPeople(String(p))}
                          className={cn(
                            'flex-1 items-center rounded-xl border py-2.5',
                            active
                              ? 'border-leaf-600 bg-leaf-600'
                              : 'border-line bg-paper',
                          )}
                        >
                          <AppText
                            weight="bold"
                            className={cn('text-xs', active ? 'text-white' : 'text-ink-muted')}
                          >
                            {p}N
                          </AppText>
                        </Pressable>
                      )
                    })}
                  </View>
                </View>

                {/* Gợi ý khẩu phần nhẹ ngay tại Step 1 */}
                {parsedPeople <= 2 && (
                  <View className="gap-2 rounded-xl border border-leaf-200 bg-leaf-50 p-3">
                    <View className="flex-row items-start gap-2">
                      <Info size={15} color={colors.leaf700} />
                      <AppText className="flex-1 text-xs leading-relaxed text-leaf-900">
                        Combo chuẩn 3–4 người. Với {parsedPeople} người bạn có thể chọn 2 bữa chính để tiết kiệm ~50%.
                      </AppText>
                    </View>
                    {preferredMeals.length >= 3 && (
                      <Pressable
                        onPress={() => setPreferredMeals(['LUNCH', 'DINNER'])}
                        className="self-start rounded-lg border border-leaf-600/30 bg-white px-3 py-1.5"
                      >
                        <AppText weight="bold" className="text-xs text-leaf-700">
                          Chọn nhanh 2 bữa chính
                        </AppText>
                      </Pressable>
                    )}
                  </View>
                )}

                <View className="gap-1.5">
                  <AppText weight="semibold" className="text-xs text-ink">
                    Các bữa ăn trong ngày
                  </AppText>
                  <View className="flex-row gap-2">
                    {(['BREAKFAST', 'LUNCH', 'DINNER'] as MealType[]).map((m) => {
                      const active = preferredMeals.includes(m)
                      return (
                        <Pressable
                          key={m}
                          onPress={() => toggleMealType(m)}
                          className={cn(
                            'flex-1 items-center rounded-xl border py-2.5',
                            active ? 'border-leaf-600 bg-leaf-50' : 'border-line bg-white',
                          )}
                        >
                          <AppText
                            weight={active ? 'bold' : 'medium'}
                            className={cn('text-xs', active ? 'text-leaf-800' : 'text-ink-muted')}
                          >
                            {MEAL_TYPE_LABELS[m]}
                          </AppText>
                        </Pressable>
                      )
                    })}
                  </View>
                </View>

                <View className="gap-2">
                  <TextField
                    label="Ngân sách tối đa (VNĐ)"
                    value={budget}
                    onChangeText={(t) => {
                      setBudgetTouched(true)
                      setBudget(t.replace(/\D/g, ''))
                    }}
                    keyboardType="number-pad"
                    placeholder="Để trống nếu không giới hạn"
                  />
                  <View className="flex-row flex-wrap gap-1.5">
                    <Pressable
                      onPress={() => {
                        setBudgetTouched(true)
                        setBudget(String(realtimeEstimate.minTotal))
                      }}
                      className="rounded-lg border border-line bg-paper px-2.5 py-1.5"
                    >
                      <AppText weight="semibold" className="text-xs text-ink-muted">
                        Tiết kiệm (~{money(realtimeEstimate.minTotal)})
                      </AppText>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        setBudgetTouched(false)
                        setBudget(String(realtimeEstimate.stdTotal))
                      }}
                      className="rounded-lg border border-line bg-paper px-2.5 py-1.5"
                    >
                      <AppText weight="semibold" className="text-xs text-ink-muted">
                        Vừa đủ (~{money(realtimeEstimate.stdTotal)})
                      </AppText>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        setBudgetTouched(true)
                        setBudget('')
                      }}
                      className={cn(
                        'rounded-lg border px-2.5 py-1.5',
                        !budget ? 'border-leaf-600 bg-leaf-50' : 'border-line bg-paper',
                      )}
                    >
                      <AppText
                        weight="semibold"
                        className={cn('text-xs', !budget ? 'text-leaf-700' : 'text-ink-muted')}
                      >
                        Không giới hạn
                      </AppText>
                    </Pressable>
                  </View>
                </View>

                <Button
                  title="Tạo thực đơn với AI"
                  icon={Sparkles}
                  loading={preCheckMutation.isPending || generateMutation.isPending}
                  onPress={handleGenerate}
                  className="mt-1"
                />
              </ScrollView>
            ) : (
              <ScrollView className="py-4" contentContainerClassName="gap-3.5 pb-6">
                {/* Tóm tắt */}
                <View className="flex-row rounded-2xl border border-line bg-paper p-3.5">
                  <View className="flex-1">
                    <AppText className="text-xs text-ink-muted">Cấu hình</AppText>
                    <AppText weight="bold" className="text-sm text-ink">
                      {parsedDays} ngày · {parsedPeople} người
                    </AppText>
                  </View>
                  <View className="flex-1">
                    <AppText className="text-xs text-ink-muted">Tối thiểu kho</AppText>
                    <AppText weight="bold" className="text-sm text-leaf-700">
                      {money(preCheckData?.estimatedMinCost ?? 0)}
                    </AppText>
                  </View>
                </View>

                {preCheckData?.hasStockShortage && preCheckData.stockShortageMessage && (
                  <View className="flex-row gap-2.5 rounded-2xl border border-sale/30 bg-sale-soft p-3.5">
                    <AlertTriangle size={18} color={colors.sale} />
                    <View className="flex-1 gap-1">
                      <AppText weight="bold" className="text-xs text-sale">
                        Kho nông sản chưa đáp ứng đủ
                      </AppText>
                      <AppText className="text-xs leading-relaxed text-ink">
                        {preCheckData.stockShortageMessage}
                      </AppText>
                    </View>
                  </View>
                )}

                {preCheckData?.hasBudgetWarning && preCheckData.budgetAdvice && (
                  <View className="flex-row gap-2.5 rounded-2xl border border-sun-500/45 bg-sun-100/70 p-3.5">
                    <AlertTriangle size={18} color={colors.soil600} />
                    <View className="flex-1 gap-1">
                      <AppText weight="bold" className="text-xs text-soil-900">
                        Ngân sách thấp hơn chi phí tối thiểu
                      </AppText>
                      <AppText className="text-xs leading-relaxed text-soil-800">
                        {preCheckData.budgetAdvice}
                      </AppText>
                    </View>
                  </View>
                )}

                {preCheckData?.hasPortionWarning && preCheckData.portionAdvice && (
                  <View className="flex-row gap-2.5 rounded-2xl border border-leaf-200 bg-leaf-50 p-3.5">
                    <Info size={18} color={colors.leaf700} />
                    <View className="flex-1 gap-1">
                      <AppText weight="bold" className="text-xs text-leaf-900">
                        Lưu ý khẩu phần (Chuẩn 3–4 người)
                      </AppText>
                      <AppText className="text-xs leading-relaxed text-leaf-800">
                        {preCheckData.portionAdvice}
                      </AppText>
                    </View>
                  </View>
                )}

                {scenariosList.length > 0 && (
                  <View className="gap-2.5 pt-1">
                    <View className="flex-row items-center gap-1.5">
                      <Lightbulb size={15} color={colors.soil600} />
                      <AppText weight="bold" className="text-xs text-ink">
                        Các phương án khả thi AI đề xuất:
                      </AppText>
                    </View>

                    {scenariosList.map((sc, idx) => {
                      const key = sc.scenarioKey || sc.scenarioId || `scenario-${idx}`
                      const isFits = sc.fitsBudget === true
                      const isDaysOpt = key === 'REDUCE_DAYS'
                      const isHybridOpt =
                        key === 'HYBRID_OPTIMIZE' || key === 'HYBRID_EXTEND_DAYS'
                      const isBudgetOpt =
                        key === 'REALISTIC_BUDGET' || key === 'MIN_STARTER'
                      const estCost = sc.estimatedCost || sc.suggestedBudget || sc.adjustedBudget
                      const delta = sc.budgetDelta ?? 0

                      return (
                        <View
                          key={key}
                          className={cn(
                            'gap-2.5 rounded-2xl border p-3.5',
                            idx === 0 && isFits
                              ? 'border-leaf-600/40 bg-leaf-50/70'
                              : 'border-line bg-white',
                          )}
                        >
                          <View className="flex-row items-start justify-between gap-2">
                            <View className="flex-1 flex-row items-center gap-1.5">
                              {isDaysOpt ? (
                                <Calendar size={14} color={colors.leaf700} />
                              ) : isHybridOpt ? (
                                <Layers size={14} color={colors.leaf700} />
                              ) : isBudgetOpt ? (
                                <DollarSign size={14} color={colors.soil600} />
                              ) : (
                                <Utensils size={14} color={colors.leaf700} />
                              )}
                              <AppText weight="bold" className="flex-1 text-xs text-ink">
                                {sc.title}
                              </AppText>
                            </View>
                            {!!sc.badge && (
                              <View
                                className={cn(
                                  'rounded-full px-2.5 py-0.5',
                                  isFits ? 'bg-leaf-600' : 'bg-soil-100',
                                )}
                              >
                                <AppText
                                  weight="bold"
                                  className={cn('text-xs', isFits ? 'text-white' : 'text-soil-800')}
                                >
                                  {sc.badge}
                                </AppText>
                              </View>
                            )}
                          </View>

                          <AppText className="text-xs leading-relaxed text-ink-muted">
                            {sc.description}
                          </AppText>

                          <View className="flex-row flex-wrap items-center gap-2">
                            {!!estCost && (
                              <View className="rounded-lg border border-line bg-white px-2.5 py-1">
                                <AppText weight="bold" className="text-xs text-leaf-700">
                                  Ước tính: {money(estCost)}
                                </AppText>
                              </View>
                            )}
                            {parsedBudget ? (
                              isFits ? (
                                <AppText weight="semibold" className="text-xs text-leaf-700">
                                  ✓ Vừa ngân sách
                                </AppText>
                              ) : delta > 0 ? (
                                <AppText weight="semibold" className="text-xs text-soil-700">
                                  Cần thêm +{money(delta)}
                                </AppText>
                              ) : null
                            ) : null}
                          </View>

                          <Button
                            title="Chọn phương án này"
                            icon={ArrowRight}
                            variant={idx === 0 ? 'primary' : 'outline'}
                            loading={generateMutation.isPending}
                            onPress={() => handleApplyScenario(sc)}
                          />
                        </View>
                      )
                    })}
                  </View>
                )}

                <View className="gap-2 border-t border-line pt-3">
                  {canProceedOriginal ? (
                    <Button
                      title="Vẫn tạo theo cấu hình ban đầu"
                      variant="outline"
                      loading={generateMutation.isPending}
                      onPress={() =>
                        triggerGenerate(parsedDays, parsedPeople, parsedBudget, preferredMeals)
                      }
                    />
                  ) : (
                    <AppText className="text-center text-xs text-sale">
                      Không thể tạo với cấu hình gốc do thiếu tồn kho — hãy chọn phương án trên hoặc quay lại chỉnh sửa.
                    </AppText>
                  )}
                  <Pressable onPress={() => setModalStep('INPUT')} className="items-center py-2">
                    <AppText weight="semibold" className="text-xs text-ink-muted">
                      ← Quay lại chỉnh sửa
                    </AppText>
                  </Pressable>
                </View>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
      {/* Nút AI Đồng Hành nổi góc dưới phải (đồng bộ phong cách Web) */}
      {plan && !copilotVisible && (
        <Pressable
          onPress={() => setCopilotVisible(true)}
          className="absolute right-4 bottom-6 flex-row items-center gap-2 rounded-full border border-leaf-500/40 bg-leaf-600 px-4 py-3 shadow-lg active:bg-leaf-700"
        >
          <View className="size-7 items-center justify-center rounded-full bg-sun-500">
            <Bot size={15} color={colors.ink} />
          </View>
          <AppText weight="bold" className="text-xs text-white">
            AI Đồng Hành
          </AppText>
        </Pressable>
      )}

      {/* Modal AI Đồng Hành Thực Đơn */}
      <PlanAiCopilotModal
        visible={copilotVisible}
        onClose={() => {
          setCopilotVisible(false)
          setCopilotInitialPrompt(null)
        }}
        plan={plan}
        initialPrompt={copilotInitialPrompt}
        onInitialPromptConsumed={() => setCopilotInitialPrompt(null)}
      />

      {/* Hộp xác nhận Lưu trữ (tương thích cả mobile native lẫn Expo Web) */}
      <ConfirmDialog
        visible={archiveConfirmVisible}
        title="Lưu trữ thực đơn?"
        message="Thực đơn sẽ được chuyển vào lịch sử lưu trữ (chỉ xem, không thể chỉnh sửa thêm)."
        confirmLabel="Lưu trữ"
        cancelLabel="Hủy"
        loading={archiveMutation.isPending}
        onConfirm={confirmArchivePlan}
        onCancel={() => !archiveMutation.isPending && setArchiveConfirmVisible(false)}
      />

      {/* Hộp xác nhận Xóa (tương thích cả mobile native lẫn Expo Web) */}
      <ConfirmDialog
        visible={deleteConfirmVisible}
        title="Xóa bản nháp thực đơn?"
        message="Thực đơn đã xóa không thể khôi phục. Bạn có chắc muốn xóa không?"
        confirmLabel="Xóa thực đơn"
        cancelLabel="Hủy"
        destructive
        loading={deleteMutation.isPending}
        onConfirm={confirmDeletePlan}
        onCancel={() => !deleteMutation.isPending && setDeleteConfirmVisible(false)}
      />
    </SafeAreaView>
  )
}

import {
  Bot,
  CheckCircle2,
  Clock,
  Lightbulb,
  RotateCcw,
  Send,
  Sparkles,
  User,
  X,
} from 'lucide-react-native'
import { useEffect, useRef, useState, type ComponentRef } from 'react'
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AppText } from '@/components/ui'
import { money } from '@/features/product'
import {
  useCopilotApply,
  useCopilotChat,
} from '@/features/meal-plan/hooks/useMealPlanQueries'
import type {
  BuildPlanResponse,
  CopilotChatMessage,
  PlanCopilotActionDto,
} from '@/services/mealPlan.service'
import { useUiStore } from '@/stores'
import { colors } from '@/theme/colors'
import { cn } from '@/utils/helpers'

interface PlanAiCopilotModalProps {
  visible: boolean
  onClose: () => void
  plan: BuildPlanResponse | null
}

interface MessageItem {
  id: string
  role: 'user' | 'assistant'
  content: string
  suggestedAction?: PlanCopilotActionDto | null
  canExecute?: boolean
  applied?: boolean
  timestamp: string
}

const MEAL_LABELS: Record<string, string> = {
  BREAKFAST: 'Bữa Sáng',
  LUNCH: 'Bữa Trưa',
  DINNER: 'Bữa Tối',
  SNACK: 'Bữa Phụ',
}

function formatMealLabel(mt?: string): string {
  if (!mt) return 'Bữa ăn'
  return MEAL_LABELS[mt.toUpperCase()] || mt
}

function computePlanContext(plan: BuildPlanResponse) {
  let stockIssueCount = 0
  let calcCost = 0
  for (const day of plan.planDays ?? []) {
    for (const meal of day.planMeals ?? []) {
      for (const item of meal.planMealItems ?? []) {
        const qty = item.quantity || 1
        calcCost += (item.unitPriceSnapshot || item.combo?.price || 0) * qty
        const rem = item.remainingStock ?? item.combo?.remainingStock
        if (item.inStock === false || (rem !== undefined && rem < qty)) {
          stockIssueCount++
        }
      }
    }
  }
  const totalCost = (plan.totalCost ?? plan.totalEstimatedPrice) || calcCost
  const isOverBudget = Boolean(
    plan.targetBudget && plan.targetBudget > 0 && totalCost > plan.targetBudget,
  )
  return { stockIssueCount, totalCost, isOverBudget }
}

function buildContextQuickChips(plan: BuildPlanResponse): string[] {
  if (plan.status === 'ARCHIVED') {
    return [
      'Tổng kết dinh dưỡng thực đơn này',
      'Thực đơn này cung cấp bao nhiêu calo mỗi ngày?',
      'Mẹo sơ chế và bảo quản nông sản tươi lâu',
    ]
  }
  if (plan.status === 'CONFIRMED') {
    return [
      'Tổng kết dinh dưỡng & tiến độ thực đơn',
      'Hướng dẫn đi chợ & đánh dấu bữa đã ăn',
      'Thực đơn này có phù hợp hồ sơ sức khỏe của tôi không?',
      'Cách bảo quản các combo nông sản trong tủ lạnh?',
    ]
  }
  const { stockIssueCount, isOverBudget } = computePlanContext(plan)
  const chips: string[] = []
  if (stockIssueCount > 0) {
    chips.push('Đổi giúp tôi các món đang hết hoặc thiếu hàng')
  }
  if (isOverBudget) {
    chips.push('Giúp tôi cân đối lại chi phí cho vừa ngân sách')
  }
  chips.push('Tại sao AI lại chọn các món này?')
  chips.push('Hướng dẫn sử dụng tính năng Thực đơn AI')
  if (chips.length < 4) {
    chips.push('Tối mai nhà tôi có thêm 2 khách, tăng khẩu phần')
  }
  if (chips.length < 4) {
    chips.push('Cách bảo quản nông sản trong tủ lạnh')
  }
  return chips.slice(0, 4)
}

function nowTimeLabel(): string {
  const d = new Date()
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

function buildWelcomeMessage(plan: BuildPlanResponse): MessageItem {
  const isDraft = plan.status === 'AI_DRAFT' || plan.status === 'DRAFT'
  const isConfirmed = plan.status === 'CONFIRMED'
  const { stockIssueCount, isOverBudget } = computePlanContext(plan)

  let text = `Xin chào! Tôi là **AI Đồng Hành Thực Đơn** của CapNong.\n\n`
  if (isDraft) {
    text += `Thực đơn **${plan.planName}** (${plan.numberOfDays} ngày · ${plan.numberOfPeople} người) đang ở chế độ **Bản nháp AI**.\n\n`
    if (stockIssueCount > 0) {
      text += `- Lưu ý: Có **${stockIssueCount} món** đang thiếu hoặc hết tồn kho — bạn có thể nhờ tôi tìm combo thay thế ngay.\n`
    }
    if (isOverBudget) {
      text += `- Lưu ý: Tổng chi phí hiện đang cao hơn ngân sách mục tiêu — tôi có thể giúp bạn cân đối lại.\n`
    }
    text += `Bạn có thể hỏi tôi **dinh dưỡng/calo**, **cách sử dụng tính năng**, hoặc yêu cầu **đổi món / tăng giảm khẩu phần** ngay tại đây!`
  } else if (isConfirmed) {
    text += `Thực đơn **${plan.planName}** đã được **Xác nhận**. Tôi sẵn sàng tổng kết dinh dưỡng/tiến độ, giải đáp hồ sơ sức khỏe, hướng dẫn đi chợ và mẹo bảo quản nông sản tươi lâu!`
  } else {
    text += `Thực đơn **${plan.planName}** đã được **Lưu trữ**. Tôi sẵn sàng hỗ trợ tổng kết dinh dưỡng và giải đáp mọi câu hỏi của bạn.`
  }

  return {
    id: `welcome-${plan.planId}-${Date.now()}`,
    role: 'assistant',
    content: text,
    timestamp: nowTimeLabel(),
  }
}

function FormattedText({ content, isUser }: { content: string; isUser: boolean }) {
  if (isUser) {
    return <AppText className="text-sm leading-relaxed text-white">{content}</AppText>
  }

  const lines = content.split('\n')

  const renderInline = (line: string) => {
    const parts = line.split(/(\*\*[^*]+\*\*)/g)
    return parts.map((part, idx) => {
      if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
        return (
          <AppText key={idx} weight="bold" className="text-sm text-leaf-800">
            {part.slice(2, -2)}
          </AppText>
        )
      }
      return (
        <AppText key={idx} className="text-sm text-ink">
          {part}
        </AppText>
      )
    })
  }

  return (
    <View className="gap-1">
      {lines.map((line, idx) => {
        const trimmed = line.trim()
        if (!trimmed) {
          return <View key={idx} className="h-1" />
        }
        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          return (
            <View key={idx} className="flex-row items-start gap-1.5 pl-1">
              <AppText weight="bold" className="text-sm text-leaf-700">
                •
              </AppText>
              <AppText className="flex-1 text-sm leading-relaxed text-ink">
                {renderInline(trimmed.slice(2))}
              </AppText>
            </View>
          )
        }
        return (
          <AppText key={idx} className="text-sm leading-relaxed text-ink">
            {renderInline(line)}
          </AppText>
        )
      })}
    </View>
  )
}

export default function PlanAiCopilotModal({
  visible,
  onClose,
  plan,
}: PlanAiCopilotModalProps) {
  const showToast = useUiStore((s) => s.showToast)
  const [inputMessage, setInputMessage] = useState('')
  const [messages, setMessages] = useState<MessageItem[]>([])
  const [quickChips, setQuickChips] = useState<string[]>([])
  const lastPlanIdRef = useRef<number | null>(null)
  const lastStatusRef = useRef<string | null>(null)
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null)

  const copilotChatMutation = useCopilotChat(plan?.planId || 0)
  const copilotApplyMutation = useCopilotApply(plan?.planId || 0)

  // Reset hội thoại khi đổi sang thực đơn khác
  useEffect(() => {
    if (plan?.planId && lastPlanIdRef.current !== plan.planId) {
      lastPlanIdRef.current = plan.planId
      lastStatusRef.current = plan.status
      setMessages([])
      setInputMessage('')
      setQuickChips(buildContextQuickChips(plan))
    }
  }, [plan])

  // Đồng bộ quick chips khi trạng thái kế hoạch đổi
  useEffect(() => {
    if (plan && lastStatusRef.current && lastStatusRef.current !== plan.status) {
      lastStatusRef.current = plan.status
      setQuickChips(buildContextQuickChips(plan))
    }
  }, [plan])

  // Khởi tạo lời chào khi mở modal
  useEffect(() => {
    if (visible && plan && messages.length === 0) {
      setMessages([buildWelcomeMessage(plan)])
      setQuickChips(buildContextQuickChips(plan))
    }
  }, [visible, plan, messages.length])

  useEffect(() => {
    if (visible) {
      const timer = setTimeout(() => {
        scrollRef.current?.scrollToEnd({ animated: true })
      }, 80)
      return () => clearTimeout(timer)
    }
  }, [messages, visible, copilotChatMutation.isPending])

  if (!plan) return null

  const isDraft = plan.status === 'AI_DRAFT' || plan.status === 'DRAFT'
  const isConfirmed = plan.status === 'CONFIRMED'

  const handleReset = () => {
    if (copilotChatMutation.isPending) return
    setMessages([buildWelcomeMessage(plan)])
    setQuickChips(buildContextQuickChips(plan))
    setInputMessage('')
  }

  const handleSend = async (overrideText?: string) => {
    const text = (overrideText ?? inputMessage).trim()
    if (!text || copilotChatMutation.isPending) return

    const userMsg: MessageItem = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: nowTimeLabel(),
    }
    setMessages((prev) => [...prev, userMsg])
    setInputMessage('')

    const history: CopilotChatMessage[] = messages.slice(-6).map((m) => ({
      role: m.role,
      content: m.content,
    }))

    try {
      const res = await copilotChatMutation.mutateAsync({ message: text, history })
      const data = res?.result
      const botMsg: MessageItem = {
        id: `bot-${Date.now()}`,
        role: 'assistant',
        content:
          data?.replyMessage ||
          'Tôi đã nhận được câu hỏi của bạn, bạn hãy thử hỏi chi tiết hơn nhé!',
        suggestedAction: data?.suggestedAction,
        canExecute: data?.canExecute,
        applied: false,
        timestamp: nowTimeLabel(),
      }
      setMessages((prev) => [...prev, botMsg])
      if (data?.quickSuggestions && data.quickSuggestions.length > 0) {
        setQuickChips(data.quickSuggestions)
      }
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.data?.message ||
        'Xin lỗi, kết nối tới AI Đồng Hành đang gặp sự cố. Vui lòng thử lại sau ít phút!'
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: msg,
          timestamp: nowTimeLabel(),
        },
      ])
    }
  }

  const handleApplyAction = async (msgId: string, action: PlanCopilotActionDto) => {
    if (!action || copilotApplyMutation.isPending) return
    if (!isDraft) {
      showToast('Thực đơn đã xác nhận hoặc lưu trữ, không thể chỉnh sửa trực tiếp qua AI.')
      return
    }
    try {
      await copilotApplyMutation.mutateAsync({
        actionType: action.actionType,
        targetMealId: action.targetMealId || 0,
        targetItemId: action.targetItemId || 0,
        newComboId: action.newComboId,
        quantity: action.quantity || 1,
      })
      setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, applied: true } : m)))
      const toastMsg =
        action.actionType === 'UPDATE_QUANTITY'
          ? `Đã cập nhật ${action.newComboName || 'món ăn'} thành ${action.quantity || 1} suất!`
          : `Đã áp dụng: Đổi sang ${action.newComboName || 'combo mới'}${action.quantity && action.quantity > 1 ? ` (×${action.quantity} suất)` : ''}!`
      showToast(toastMsg)
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.data?.message ||
        err?.message ||
        'Không thể áp dụng thay đổi lúc này.'
      showToast(msg)
    }
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView className="flex-1 bg-white" edges={['top', 'bottom']}>
        <KeyboardAvoidingView
          className="flex-1"
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          {/* Header */}
          <View className="flex-row items-center justify-between bg-leaf-700 px-4 py-3.5">
            <View className="flex-1 flex-row items-center gap-3 pr-2">
              <View className="size-10 items-center justify-center rounded-xl border border-white/25 bg-white/15">
                <Sparkles size={20} color={colors.sun300} />
              </View>
              <View className="flex-1">
                <AppText weight="bold" className="text-base text-white">
                  AI Đồng Hành Thực Đơn
                </AppText>
                <AppText className="text-xs text-leaf-100">
                  Phân tích & tối ưu thực đơn CapNong
                </AppText>
              </View>
            </View>

            <View className="flex-row items-center gap-1">
              <Pressable
                onPress={handleReset}
                disabled={copilotChatMutation.isPending}
                className="size-9 items-center justify-center rounded-full active:bg-white/15"
              >
                <RotateCcw size={17} color={colors.white} />
              </Pressable>
              <Pressable
                onPress={onClose}
                className="size-9 items-center justify-center rounded-full active:bg-white/15"
              >
                <X size={20} color={colors.white} />
              </Pressable>
            </View>
          </View>

          {/* Status Strip */}
          <View
            className={cn(
              'flex-row items-center gap-2 border-b px-4 py-2.5',
              isDraft
                ? 'border-sun-500/35 bg-sun-100/70'
                : isConfirmed
                  ? 'border-leaf-200 bg-leaf-50'
                  : 'border-line bg-paper',
            )}
          >
            {isDraft ? (
              <Sparkles size={14} color={colors.soil600} />
            ) : isConfirmed ? (
              <CheckCircle2 size={14} color={colors.leaf700} />
            ) : (
              <Clock size={14} color={colors.inkMuted} />
            )}
            <AppText
              className={cn(
                'flex-1 text-xs leading-snug',
                isDraft ? 'text-soil-900' : isConfirmed ? 'text-leaf-900' : 'text-ink-muted',
              )}
            >
              {isDraft
                ? 'Bản nháp AI: AI có thể đổi món & chỉnh số suất trực tiếp theo yêu cầu.'
                : isConfirmed
                  ? 'Đã xác nhận: AI hỗ trợ tổng kết dinh dưỡng, giải đáp sức khỏe & bảo quản.'
                  : 'Đã lưu trữ: Chế độ chỉ đọc, AI hỗ trợ tổng kết dinh dưỡng.'}
            </AppText>
          </View>

          {/* Messages */}
          <ScrollView
            ref={scrollRef}
            className="flex-1 bg-paper"
            contentContainerClassName="gap-3.5 p-4 pb-6"
            keyboardShouldPersistTaps="handled"
          >
            {messages.map((msg) => {
              const isUser = msg.role === 'user'
              return (
                <View
                  key={msg.id}
                  className={cn('flex-row gap-2', isUser ? 'justify-end' : 'justify-start')}
                >
                  {!isUser && (
                    <View className="size-8 items-center justify-center rounded-xl bg-leaf-600">
                      <Bot size={16} color={colors.sun300} />
                    </View>
                  )}

                  <View
                    className={cn(
                      'max-w-[82%] gap-2 rounded-2xl px-3.5 py-2.5',
                      isUser ? 'rounded-tr-xs bg-leaf-600' : 'rounded-tl-xs border border-line bg-white',
                    )}
                  >
                    <FormattedText content={msg.content} isUser={isUser} />

                    {msg.suggestedAction && (
                      <View className="mt-1 gap-2 rounded-xl border border-leaf-200 bg-leaf-50/70 p-2.5">
                        <View className="flex-row items-center gap-1.5">
                          <Sparkles size={13} color={colors.soil600} />
                          <AppText weight="bold" className="text-xs text-leaf-800">
                            {msg.suggestedAction.actionType === 'UPDATE_QUANTITY'
                              ? 'Đề xuất điều chỉnh khẩu phần'
                              : 'Đề xuất đổi món từ AI'}
                          </AppText>
                        </View>

                        <View className="gap-1 rounded-lg border border-line bg-white p-2.5">
                          <AppText weight="bold" className="text-sm text-ink">
                            {msg.suggestedAction.newComboName}
                          </AppText>
                          <View className="flex-row flex-wrap items-center gap-1.5">
                            <View className="rounded-md bg-leaf-100 px-2 py-0.5">
                              <AppText weight="bold" className="text-xs text-leaf-800">
                                Ngày {msg.suggestedAction.dayIndex} ·{' '}
                                {formatMealLabel(msg.suggestedAction.mealType)}
                              </AppText>
                            </View>
                            {msg.suggestedAction.actionType === 'UPDATE_QUANTITY' ? (
                              <View className="rounded-md bg-sun-100 px-2 py-0.5">
                                <AppText weight="bold" className="text-xs text-soil-800">
                                  Cập nhật: ×{msg.suggestedAction.quantity || 1} suất
                                </AppText>
                              </View>
                            ) : msg.suggestedAction.quantity && msg.suggestedAction.quantity > 1 ? (
                              <View className="rounded-md bg-paper px-2 py-0.5">
                                <AppText weight="bold" className="text-xs text-ink">
                                  ×{msg.suggestedAction.quantity} suất
                                </AppText>
                              </View>
                            ) : null}
                          </View>
                          {!!msg.suggestedAction.reason && (
                            <AppText className="text-xs text-ink-muted">
                              {msg.suggestedAction.reason}
                            </AppText>
                          )}
                          {!!msg.suggestedAction.newPrice && (
                            <AppText weight="bold" className="text-xs text-leaf-700">
                              {money(
                                msg.suggestedAction.newPrice *
                                  (msg.suggestedAction.quantity || 1),
                              )}
                            </AppText>
                          )}
                        </View>

                        {isDraft ? (
                          <Pressable
                            disabled={msg.applied || copilotApplyMutation.isPending}
                            onPress={() => void handleApplyAction(msg.id, msg.suggestedAction!)}
                            className={cn(
                              'flex-row items-center justify-center gap-1.5 rounded-xl py-2.5',
                              msg.applied
                                ? 'border border-leaf-200 bg-leaf-100'
                                : 'bg-leaf-600 active:bg-leaf-700',
                              copilotApplyMutation.isPending && 'opacity-60',
                            )}
                          >
                            {copilotApplyMutation.isPending ? (
                              <ActivityIndicator size="small" color={colors.white} />
                            ) : (
                              <CheckCircle2
                                size={14}
                                color={msg.applied ? colors.leaf700 : colors.white}
                              />
                            )}
                            <AppText
                              weight="bold"
                              className={cn('text-xs', msg.applied ? 'text-leaf-800' : 'text-white')}
                            >
                              {msg.applied
                                ? 'Đã áp dụng vào thực đơn'
                                : copilotApplyMutation.isPending
                                  ? 'Đang áp dụng...'
                                  : 'Áp dụng vào thực đơn'}
                            </AppText>
                          </Pressable>
                        ) : (
                          <AppText className="text-center text-xs text-ink-muted">
                            Thực đơn đã xác nhận, AI chỉ hỗ trợ tư vấn.
                          </AppText>
                        )}
                      </View>
                    )}

                    <AppText
                      className={cn(
                        'text-right text-xs',
                        isUser ? 'text-white/75' : 'text-ink-subtle',
                      )}
                    >
                      {msg.timestamp}
                    </AppText>
                  </View>

                  {isUser && (
                    <View className="size-8 items-center justify-center rounded-xl border border-line bg-white">
                      <User size={16} color={colors.inkMuted} />
                    </View>
                  )}
                </View>
              )
            })}

            {copilotChatMutation.isPending && (
              <View className="flex-row items-center gap-2">
                <View className="size-8 items-center justify-center rounded-xl bg-leaf-600">
                  <Bot size={16} color={colors.sun300} />
                </View>
                <View className="flex-row items-center gap-2 rounded-2xl rounded-tl-xs border border-line bg-white px-3.5 py-2.5">
                  <ActivityIndicator size="small" color={colors.leaf700} />
                  <AppText className="text-xs text-ink-muted">AI đang phân tích thực đơn...</AppText>
                </View>
              </View>
            )}
          </ScrollView>

          {/* Quick Chips */}
          {quickChips.length > 0 && (
            <View className="border-t border-line bg-white py-2.5">
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerClassName="items-center gap-2 px-3"
              >
                <Lightbulb size={15} color={colors.soil600} />
                {quickChips.map((chip, idx) => (
                  <Pressable
                    key={`${chip}-${idx}`}
                    disabled={copilotChatMutation.isPending}
                    onPress={() => void handleSend(chip)}
                    className="rounded-lg border border-line bg-paper px-3 py-1.5 active:border-leaf-600 active:bg-leaf-50"
                  >
                    <AppText weight="semibold" className="text-xs text-ink-muted">
                      {chip}
                    </AppText>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          )}

          {/* Input Bar */}
          <View className="border-t border-line bg-white px-3.5 py-3">
            <View className="flex-row items-center gap-2">
              <TextInput
                value={inputMessage}
                onChangeText={setInputMessage}
                placeholder={
                  isDraft
                    ? 'Hỏi AI dinh dưỡng, cách dùng hoặc đổi món...'
                    : 'Hỏi AI về dinh dưỡng, mẹo nấu, bảo quản...'
                }
                placeholderTextColor={colors.inkSubtle}
                editable={!copilotChatMutation.isPending}
                returnKeyType="send"
                onSubmitEditing={() => void handleSend()}
                className="flex-1 rounded-xl border border-line-strong bg-paper px-3.5 py-2.5 text-sm text-ink"
              />
              <Pressable
                disabled={!inputMessage.trim() || copilotChatMutation.isPending}
                onPress={() => void handleSend()}
                className={cn(
                  'size-11 items-center justify-center rounded-xl bg-leaf-600',
                  (!inputMessage.trim() || copilotChatMutation.isPending) && 'opacity-40',
                )}
              >
                <Send size={17} color={colors.white} />
              </Pressable>
            </View>
            <AppText className="mt-2 text-center text-xs text-ink-subtle">
              Gợi ý AI mang tính tham khảo, không thay thế tư vấn y khoa.
            </AppText>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  )
}

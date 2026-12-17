import { Image } from 'expo-image'
import { RotateCcw, User } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { Animated, Pressable, View } from 'react-native'
import { AppText } from '@/components/ui'
import { useAuth } from '@/stores'
import { colors } from '@/theme/colors'
import { cn } from '@/utils/helpers'
import { useChatbotStore } from '../stores/useChatbotStore'
import { splitBold, type ChatbotMessage } from '../utils/chatbotMessage'
import {
  GreenImpactCard,
  HumanHandoverCard,
  MealPlanBridgeCard,
  MysteryBoxQaCard,
  PreservationTipsCard,
  RecipeCard,
  RoleGuidanceCard,
  SeasonalCalendarCard,
  ShippingTipsCard,
  VoucherListCard,
} from './cards/AdvisoryCards'
import {
  CampaignListCard,
  PreOrderStatusCard,
  ReferralSummaryCard,
  RoleDashboardCard,
} from './cards/OperationalCards'
import {
  OrderCancelCard,
  OrderTrackingCard,
  PaymentAssistanceCard,
  ReturnGuidanceCard,
  UpdateShippingInfoCard,
  WalletInfoCard,
} from './cards/OrderCards'
import {
  BudgetComboCard,
  CartUpdatedCard,
  CheckoutDraftCard,
  FlashRescueCard,
  ItemOptionsCard,
  NavigationCard,
  ReorderCard,
} from './cards/ShoppingCards'

const logo = require('../../../../assets/images/logo-icon.png')

function BotAvatar() {
  return (
    <View className="h-8 w-8 items-center justify-center rounded-full border border-leaf-200 bg-white p-0.5">
      <Image source={logo} contentFit="contain" style={{ width: '100%', height: '100%' }} />
    </View>
  )
}

function UserAvatar() {
  const { user } = useAuth()
  const [imgError, setImgError] = useState(false)
  const rawAvatar = user?.avatar || (user as { logoUrl?: string; avatarUrl?: string } | null)?.logoUrl || (user as { avatarUrl?: string } | null)?.avatarUrl
  const avatarUrl = typeof rawAvatar === 'string' && rawAvatar.trim() ? rawAvatar.trim() : undefined
  const displayName = user?.name || (user as { fullName?: string; shopName?: string } | null)?.fullName || (user as { shopName?: string } | null)?.shopName
  const initial = displayName?.trim() ? displayName.trim().charAt(0).toUpperCase() : null

  useEffect(() => {
    setImgError(false)
  }, [avatarUrl])

  return (
    <View className="h-8 w-8 items-center justify-center overflow-hidden rounded-full border border-leaf-200 bg-leaf-50">
      {avatarUrl && !imgError ? (
        <Image
          source={{ uri: avatarUrl }}
          contentFit="cover"
          style={{ width: '100%', height: '100%' }}
          onError={() => setImgError(true)}
        />
      ) : initial ? (
        <AppText weight="bold" className="text-xs text-leaf-900">
          {initial}
        </AppText>
      ) : (
        <User size={16} color={colors.leaf700} />
      )}
    </View>
  )
}

function MessageCards({ message: m }: { message: ChatbotMessage }) {
  const hist = !!m.isHistory
  return (
    <>
      {!!m.itemOptions?.length && <ItemOptionsCard items={m.itemOptions} isHistory={hist} />}
      {m.responseType === 'PRODUCT_DETAIL' && !!m.selectedProduct && <ItemOptionsCard items={[m.selectedProduct]} isHistory={hist} />}
      {(m.responseType === 'CART_UPDATED' || !!m.cart) && <CartUpdatedCard cart={m.cart} selectedProduct={m.selectedProduct} />}
      {!!m.checkout && <CheckoutDraftCard checkout={m.checkout} />}
      {!!m.navigation && <NavigationCard navigation={m.navigation} />}
      {!!m.orderTracking && <OrderTrackingCard tracking={m.orderTracking} />}
      {!!m.returnGuidance && <ReturnGuidanceCard guidance={m.returnGuidance} />}
      {!!m.orderCancel && <OrderCancelCard orderCancel={m.orderCancel} />}
      {!!m.budgetCombo && <BudgetComboCard combo={m.budgetCombo} isHistory={hist} />}
      {!!m.recipe && <RecipeCard recipe={m.recipe} isHistory={hist} />}
      {!!m.mysteryBoxQa && <MysteryBoxQaCard mysteryBox={m.mysteryBoxQa} isHistory={hist} />}
      {!!m.vouchers && <VoucherListCard vouchers={m.vouchers} isHistory={hist} />}
      {!!m.shippingTips && <ShippingTipsCard tips={m.shippingTips} />}
      {!!m.preservationTips?.length && <PreservationTipsCard tips={m.preservationTips} />}
      {!!m.humanHandover && <HumanHandoverCard handover={m.humanHandover} />}
      {!!m.roleGuidance && <RoleGuidanceCard roleGuidance={m.roleGuidance} />}
      {!!m.reorder && <ReorderCard reorder={m.reorder} isHistory={hist} />}
      {!!m.flashRescue && <FlashRescueCard rescue={m.flashRescue} isHistory={hist} />}
      {!!m.mealPlanBridge && <MealPlanBridgeCard bridge={m.mealPlanBridge} isHistory={hist} />}
      {!!m.seasonalCalendar && <SeasonalCalendarCard calendar={m.seasonalCalendar} />}
      {!!m.greenImpact && <GreenImpactCard impact={m.greenImpact} />}
      {!!m.paymentAssistance && <PaymentAssistanceCard payment={m.paymentAssistance} />}
      {!!m.walletInfo && <WalletInfoCard wallet={m.walletInfo} />}
      {!!m.updateShippingInfo && <UpdateShippingInfoCard info={m.updateShippingInfo} />}
      {!!m.campaignList && <CampaignListCard data={m.campaignList} />}
      {!!m.preOrderStatus && <PreOrderStatusCard data={m.preOrderStatus} />}
      {!!m.roleDashboard && <RoleDashboardCard data={m.roleDashboard} />}
      {!!m.referralSummary && <ReferralSummaryCard data={m.referralSummary} />}
    </>
  )
}

function FormattedContent({
  content,
  className,
  isError,
}: {
  content: string
  className: string
  isError?: boolean
}) {
  const blocks = (content || '')
    .split(/(?:\r?\n){1,2}---+(?=\r?\n|$)/g)
    .map((b) => b.trim())
    .filter(Boolean)
  if (blocks.length === 0) return null
  return (
    <View className="gap-2">
      {blocks.map((block, bIdx) => (
        <View key={bIdx} className="gap-2">
          {bIdx > 0 && <View className="h-px bg-line" />}
          <AppText className={className}>
            {block.split(/(`[^`\n]+`)/g).map((seg, sIdx) =>
              seg.startsWith('`') && seg.endsWith('`') && seg.length > 2 ? (
                <AppText
                  key={`c-${sIdx}`}
                  weight="semibold"
                  className={cn(className, !isError && 'text-leaf-800')}
                >
                  {seg.slice(1, -1)}
                </AppText>
              ) : (
                splitBold(seg).map((part, pIdx) =>
                  part.bold ? (
                    <AppText key={`b-${sIdx}-${pIdx}`} weight="bold" className={className}>
                      {part.text}
                    </AppText>
                  ) : (
                    part.text
                  ),
                )
              ),
            )}
          </AppText>
        </View>
      ))}
    </View>
  )
}

const formatTime = (date: Date) => date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })

export function ChatbotMessageItem({ message, isLatest = false }: { message: ChatbotMessage; isLatest?: boolean }) {
  const sendMessage = useChatbotStore((s) => s.sendMessage)
  const retryLastFailed = useChatbotStore((s) => s.retryLastFailed)
  const lastFailedMessage = useChatbotStore((s) => s.lastFailedMessage)
  const isLoading = useChatbotStore((s) => s.isLoading)

  if (message.sender === 'user') {
    return (
      <View className="flex-row items-start justify-end gap-2">
        <View className="max-w-[78%] items-end gap-1">
          <View className="rounded-card rounded-tr-sm bg-leaf-700 px-3.5 py-2.5">
            <AppText className="text-sm leading-relaxed text-white">{message.content}</AppText>
          </View>
          <AppText className="px-1 text-caption text-ink-subtle">{formatTime(message.timestamp)}</AppText>
        </View>
        <UserAvatar />
      </View>
    )
  }

  const isError = message.status === 'error'
  const textClass = cn('text-sm leading-relaxed', isError ? 'text-sale' : 'text-ink')
  return (
    <View className="flex-row gap-2">
      <BotAvatar />
      <View className="flex-1 gap-2">
        {!!message.content?.trim() && (
          <View
            className={cn(
              'self-start rounded-card rounded-tl-sm border px-3.5 py-2.5',
              isError ? 'border-sale bg-sale-soft' : 'border-line bg-white',
            )}
          >
            <FormattedContent content={message.content} className={textClass} isError={isError} />
            {isError && isLatest && !!lastFailedMessage && (
              <Pressable
                disabled={isLoading}
                onPress={() => void retryLastFailed()}
                className="mt-2 flex-row items-center gap-1.5 self-start rounded-lg border border-sale bg-white px-2.5 py-1.5 active:opacity-80"
              >
                <RotateCcw size={13} color={colors.sale} />
                <AppText weight="bold" className="text-caption text-sale">
                  Thử gửi lại
                </AppText>
              </Pressable>
            )}
          </View>
        )}
        <MessageCards message={message} />
        {isLatest && !message.isHistory && !!message.quickReplies?.length && (
          <View className="flex-row flex-wrap gap-1.5 pt-0.5">
            {message.quickReplies.slice(0, 3).map((qr) => (
              <Pressable
                key={qr}
                disabled={isLoading}
                onPress={() => void sendMessage(qr)}
                className="rounded-full border border-leaf-200 bg-white px-3 py-1.5 active:bg-leaf-50"
              >
                <AppText weight="medium" className="text-caption text-leaf-800">
                  {qr}
                </AppText>
              </Pressable>
            ))}
          </View>
        )}
        <AppText className="px-1 text-caption text-ink-subtle">{formatTime(message.timestamp)}</AppText>
      </View>
    </View>
  )
}

function TypingDot({ delay }: { delay: number }) {
  const [offset] = useState(() => new Animated.Value(0))
  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(offset, { toValue: -5, duration: 300, useNativeDriver: true }),
        Animated.timing(offset, { toValue: 0, duration: 300, useNativeDriver: true }),
        Animated.delay(600 - delay),
      ]),
    )
    animation.start()
    return () => animation.stop()
  }, [delay, offset])
  return (
    <Animated.View style={{ transform: [{ translateY: offset }] }}>
      <View className="h-2 w-2 rounded-full bg-leaf-500" />
    </Animated.View>
  )
}

export function ChatbotTyping() {
  return (
    <View accessibilityLabel="Trợ lý đang trả lời" className="flex-row gap-2">
      <BotAvatar />
      <View className="flex-row items-center gap-1.5 rounded-card rounded-tl-sm border border-line bg-white px-4 py-3.5">
        <TypingDot delay={0} />
        <TypingDot delay={150} />
        <TypingDot delay={300} />
      </View>
    </View>
  )
}

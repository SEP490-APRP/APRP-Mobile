export type AiItemType = 'PRODUCT' | 'MYSTERY_BOX' | 'BUILD_COMBO' | 'COMBO'

export type AiResponseType =
  | 'TEXT'
  | 'ITEM_OPTIONS'
  | 'PRODUCT_DETAIL'
  | 'NAVIGATION'
  | 'CART_UPDATED'
  | 'CHECKOUT_DRAFT'
  | 'ERROR'
  | 'ORDER_TRACKING'
  | 'RETURN_GUIDANCE'
  | 'ORDER_CANCEL'
  | 'BUDGET_COMBO'
  | 'RECIPE_SUGGESTION'
  | 'MYSTERY_BOX_QA'
  | 'VOUCHER_LIST'
  | 'SHIPPING_TIPS'
  | 'SAFETY_STANDARDS'
  | 'PRESERVATION_TIPS'
  | 'HUMAN_HANDOVER'
  | 'ROLE_GUIDANCE'
  | 'REORDER_RECENT'
  | 'FLASH_RESCUE'
  | 'MEAL_PLAN_BRIDGE'
  | 'SEASONAL_CALENDAR'
  | 'GREEN_IMPACT'
  | 'PAYMENT_ASSISTANCE'
  | 'WALLET_INFO'
  | 'UPDATE_SHIPPING_INFO'
  | 'CAMPAIGN_LIST'
  | 'PRE_ORDER_STATUS'
  | 'ROLE_DASHBOARD'
  | 'REFERRAL_SUMMARY'

export type ChatbotPersona =
  | 'GUEST'
  | 'BUYER'
  | 'SHOP'
  | 'SHIPPER'
  | 'SYSTEM_ADMIN'
  | 'HUB_ADMIN'
  | 'CAMPAIGN_ADMIN'

export interface AiItemOption {
  itemType: AiItemType
  itemId: number
  name: string
  imageUrl?: string
  price?: number
  salePrice?: number
  discountPercent?: number
  unit?: string
  availableQuantity?: number
  description?: string
  isOutOfStock?: boolean
  orderQuantity?: number
}

export interface AiCartItem {
  itemType: AiItemType
  itemId: number
  name: string
  imageUrl?: string
  quantity: number
  unit?: string
  unitPrice?: number
  totalPrice?: number
}

export interface AiCartPreview {
  items: AiCartItem[]
  totalAmount?: number
}

export interface AiCheckoutDraft {
  checkoutUrl: string
  totalAmount?: number
}

export interface AiNavigationAction {
  url: string
  label: string
  routeKey?: string
}

export interface OrderTrackingDto {
  orderId: number
  orderStatus: string
  statusDescription: string
  shopName: string
  totalAmount: number
  recipientName?: string
  recipientPhone?: string
  shippingAddress?: string
  shipperName?: string
  shipperPhone?: string
  trackingUrl?: string
  createdAt?: string
}

export interface LatestReturnDto {
  returnId: number
  orderId?: number
  productName?: string
  /** Mã ReturnStatus của BE */
  status?: string
  statusLabel: string
  refundAmount?: number
  active: boolean
  createdAt?: string
}

export interface ReturnGuidanceDto {
  /** Đơn gần nhất còn trong hạn trả hàng */
  orderId?: number
  policyTitle: string
  policyContent: string
  actionUrl: string
  actionLabel: string
  /** Hạn chót gửi yêu cầu cho orderId */
  returnDeadline?: string
  latestReturn?: LatestReturnDto
}

export interface OrderCancelDto {
  orderId: number
  orderStatus: string
  canCancel: boolean
  message: string
  refundAmount?: number
}

export interface BudgetComboDto {
  targetBudget: number
  actualTotal: number
  title: string
  description: string
  items: AiItemOption[]
}

export interface RecipeSuggestionDto {
  dishName: string
  cookTime?: string
  description: string
  userIngredients?: string[]
  missingIngredients?: AiItemOption[]
}

export interface MysteryBoxQaDto {
  seasonalDescription: string
  userAllergies?: string[]
  boxItem?: AiItemOption
  note?: string
  isAllergyRisk?: boolean
  riskAllergen?: string
  safetyRecommendation?: string
}

export interface VoucherItemDto {
  voucherId?: number
  code: string
  title: string
  discountValue?: number
  minOrderValue?: number
  maxDiscount?: number
  expiryDate?: string
  voucherType?: string
  voucherScope?: string
  shopId?: number
  shopName?: string
  isCollected?: boolean
  isOutOfStock?: boolean
}

export interface ShippingTipDto {
  hasMultiShops: boolean
  shopCount: number
  shopNames: string[]
  tipMessage: string
}

export interface PreservationTipDto {
  category: string
  tips: string
  storageType?: string
}

export interface HumanHandoverDto {
  /** Chưa cấu hình trên BE thì không có, thẻ phải ẩn kênh đó. */
  hotline?: string
  zaloUrl?: string
  email?: string
  triggerP2pChat: boolean
  note?: string
}

export interface RoleGuidanceDto {
  role: string
  title: string
  guidance: string
  quickLinks: AiNavigationAction[]
}

export interface ReorderDto {
  orderId: number
  totalAmount: number
  orderDate?: string
  shopName: string
  orderStatus?: string
  items: AiItemOption[]
  canReorder: boolean
  availableItemsCount?: number
  outOfStockItemsCount?: number
  stockWarning?: string
}

export interface FlashRescueDto {
  title: string
  description: string
  discountRate: number
  items: AiItemOption[]
}

export interface MealPlanBridgeDto {
  topic?: string
  conditionName?: string
  suggestionSummary?: string
  healthAdvice?: string
  sampleDishes?: string[]
  sampleMeals?: string[]
  goodProduce?: string[]
  avoidProduce?: string[]
  recommendedProduce?: AiItemOption[]
  recommendedProducts?: AiItemOption[]
  suggestedConditions?: string[]
  ctaMessage?: string
  ctaUrl?: string
  planUrl?: string
  ctaLabel?: string
  actionLabel?: string
}

export interface SeasonalCalendarDto {
  currentMonth: number | string
  inSeasonFruits: string[]
  inSeasonVegetables?: string[]
  inSeasonVeggies?: string[]
  upcomingProduce?: string[]
  healthBenefitNote?: string
  highlights?: string
  note?: string
  isPastMonth?: boolean
  isFutureMonth?: boolean
}

export interface GreenImpactDto {
  totalRescuedKg?: number
  totalRescuedWeight?: number
  totalCo2SavedKg?: number
  co2SavedKg?: number
  treesEquivalent?: number
  ecoRank?: string
  badgeLevel?: string
  loyaltyPoints?: number
  shareMessage?: string
  impactMessage?: string
}

export interface PaymentAssistanceDto {
  orderId?: number
  paymentMethod?: string
  paymentStatus?: string
  guidance?: string
  hotline?: string
  bankName?: string
  bankAccount?: string
  accountHolder?: string
  amountDue?: number
  payosUrl?: string
  supportHotline?: string
  stepInstructions?: string[]
}

export interface WalletTransactionDto {
  description?: string
  /** Dương là cộng, âm là trừ */
  amount: number
  /** Bút toán tạm giữ, chưa đổi số dư rút được */
  hold: boolean
  createdAt?: string
}

export interface WalletInfoDto {
  walletStatus: string
  walletType?: 'BUYER' | 'SHOP' | 'SHIPPER'
  /** Số dư rút được; ví Shipper có thể âm khi giữ tiền mặt COD */
  balance?: number
  frozenBalance?: number
  totalWithdrawn?: number
  recentTransactions?: WalletTransactionDto[]
  /** Chỉ ví Khách mua */
  loyaltyPoints?: number
  linkedBankName?: string
  linkedBankAccount?: string
  message: string
  navigationUrl: string
  navigationLabel: string
  routeKey?: string
}

export interface UpdateShippingInfoDto {
  orderId: number
  orderStatus?: string
  canUpdate?: boolean
  updateType?: 'PHONE' | 'ADDRESS' | string
  currentAddress?: string
  currentPhone?: string
  shipperName?: string
  shipperPhone?: string
  suggestedAction?: string
  supportContact?: string
  guidance?: string
  note?: string
}

export interface CampaignSummaryDto {
  campaignId: number
  title: string
  status: string
  statusLabel: string
  produceName?: string
  collectionAddress?: string
  targetKg?: number
  bookedKg?: number
  progressPercent?: number
  pricePerKg?: number
  cutoffAt?: string
  farmCutoffAt?: string
  imageUrl?: string
  url: string
  routeKey?: string
}

export interface CampaignListDto {
  title: string
  subtitle?: string
  campaigns: CampaignSummaryDto[]
  navigationUrl?: string
  navigationLabel?: string
  routeKey?: string
}

export interface PreOrderItemDto {
  preOrderId: number
  campaignId?: number
  campaignTitle: string
  status: string
  statusLabel: string
  totalKg?: number
  crateSummary?: string
  fulfillmentMethod?: string
  depositAmount?: number
  remainingAmount?: number
  totalAmount?: number
  hubName?: string
  qrCode?: string
  hasDamageClaim?: boolean
  damageClaimStatus?: string
  createdAt?: string
  url?: string
  routeKey?: string
}

export interface PreOrderStatusDto {
  title: string
  preOrders: PreOrderItemDto[]
  navigationUrl?: string
  navigationLabel?: string
  routeKey?: string
}

export interface DashboardMetricDto {
  label: string
  value: string
  tone?: 'normal' | 'warn' | 'danger' | 'success' | string
  url?: string
  routeKey?: string
}

export interface RoleDashboardDto {
  persona: ChatbotPersona | string
  title: string
  subtitle?: string
  badge?: string
  highlights: DashboardMetricDto[]
  alerts: string[]
  actions: AiNavigationAction[]
}

export interface ReferralLinkItemDto {
  code: string
  targetType?: string
  targetName?: string
  clicks?: number
  orders?: number
  earned?: number
}

export interface ReferralSummaryDto {
  totalLinks: number
  successfulOrders: number
  earnedAmount: number
  pendingAmount: number
  commissionRatePercent?: number
  attributionDays?: number
  topLinks?: ReferralLinkItemDto[]
  navigationUrl?: string
  navigationLabel?: string
  routeKey?: string
}

export interface ChatbotSuggestionItem {
  id: string
  label: string
  prompt: string
  category?: string
}

export interface ChatbotConfigResponse {
  persona: ChatbotPersona
  assistantTitle: string
  assistantSubtitle: string
  roleBadge: string
  welcomeMessage: string
  inputPlaceholder: string
  vehicleType?: string
  scopedEntityName?: string
  suggestions: ChatbotSuggestionItem[]
}

export interface ChatbotMessageRequest {
  message?: string
  sessionId?: string
  selectedOptionId?: number
  selectedOptionType?: AiItemType
  selectedQuantity?: number
  client?: 'WEB' | 'MOBILE'
  currentPath?: string
}

export interface ChatbotMessageResponse {
  type: AiResponseType
  message: string
  persona?: ChatbotPersona | string
  quickReplies?: string[]
  itemOptions?: AiItemOption[]
  selectedProduct?: AiItemOption
  cart?: AiCartPreview
  checkout?: AiCheckoutDraft
  navigation?: AiNavigationAction
  orderTracking?: OrderTrackingDto
  returnGuidance?: ReturnGuidanceDto
  orderCancel?: OrderCancelDto
  budgetCombo?: BudgetComboDto
  recipe?: RecipeSuggestionDto
  mysteryBoxQa?: MysteryBoxQaDto
  vouchers?: VoucherItemDto[]
  shippingTips?: ShippingTipDto
  preservationTips?: PreservationTipDto[]
  humanHandover?: HumanHandoverDto
  roleGuidance?: RoleGuidanceDto
  reorder?: ReorderDto
  flashRescue?: FlashRescueDto
  mealPlanBridge?: MealPlanBridgeDto
  seasonalCalendar?: SeasonalCalendarDto
  greenImpact?: GreenImpactDto
  paymentAssistance?: PaymentAssistanceDto
  walletInfo?: WalletInfoDto
  updateShippingInfo?: UpdateShippingInfoDto
  campaignList?: CampaignListDto
  preOrderStatus?: PreOrderStatusDto
  roleDashboard?: RoleDashboardDto
  referralSummary?: ReferralSummaryDto
  timestamp?: string
}

export interface ChatHistoryItem {
  id: number
  role: 'user' | 'assistant'
  content: string
  createdAt: string
  responseType?: AiResponseType
  payload?: ChatbotMessageResponse
}


import { AlertCircle, ArrowRight, Copy, Flame, LayoutDashboard, PackageCheck, QrCode, Share2 } from 'lucide-react-native'
import { Pressable, View } from 'react-native'
import { AppText } from '@/components/ui'
import { money } from '@/features/product'
import type {
  CampaignListDto,
  PreOrderStatusDto,
  ReferralSummaryDto,
  RoleDashboardDto,
} from '@/services/chatbot.types'
import { colors } from '@/theme/colors'
import { buildReferralShareUrl, cn } from '@/utils/helpers'
import { copyText, openChatbotUrl } from '../../chatbotLinks'
import { CardText, CardTitle, ChatAction, ChatCard, Chip, InfoRow } from './CardParts'

const DAMAGE_CLAIM_LABELS: Record<string, string> = {
  PENDING: 'Đang chờ duyệt',
  APPROVED: 'Đã duyệt bồi thường',
  REJECTED: 'Đã từ chối',
}

export function CampaignListCard({ data }: { data: CampaignListDto }) {
  const items = data.campaigns ?? []
  return (
    <ChatCard tone="leaf">
      <CardTitle icon={Flame} title={data.title} subtitle={data.subtitle} />
      {items.length === 0 ? (
        <CardText muted>Hiện chưa có chiến dịch mở đặt trước.</CardText>
      ) : (
        <View className="gap-2">
          {items.map((c) => {
            const rawPct = Number(c.progressPercent)
            const pct = Number.isFinite(rawPct) ? Math.min(100, Math.max(0, rawPct)) : 0
            return (
              <Pressable
                key={c.campaignId}
                onPress={() => openChatbotUrl(c.url || `/chien-dich/${c.campaignId}`, c.routeKey)}
                accessibilityRole="button"
                className="gap-1.5 rounded-card border border-line bg-white p-2.5 active:bg-leaf-50"
              >
                <View className="flex-row flex-wrap items-start justify-between gap-1.5">
                  <AppText weight="bold" numberOfLines={2} className="min-w-[60%] flex-1 text-sm text-ink">
                    {c.title}
                  </AppText>
                  <Chip label={c.statusLabel} />
                </View>
                <View className="flex-row flex-wrap items-center justify-between gap-1">
                  <AppText weight="bold" className="text-sm text-sale">
                    {c.pricePerKg != null && c.pricePerKg > 0 ? `${money(c.pricePerKg)}/kg` : 'Đang cập nhật giá'}
                  </AppText>
                  <AppText className="text-caption text-ink-muted">
                    {c.bookedKg ?? 0}/{c.targetKg ?? 0} kg ({pct}%)
                  </AppText>
                </View>
                <View className="h-1.5 overflow-hidden rounded-full bg-leaf-100">
                  <View className="h-full rounded-full bg-leaf-600" style={{ width: `${pct}%` }} />
                </View>
              </Pressable>
            )
          })}
        </View>
      )}
      {!!data.navigationUrl && (
        <ChatAction
          label={data.navigationLabel || 'Xem tất cả Chiến dịch'}
          icon={ArrowRight}
          onPress={() => openChatbotUrl(data.navigationUrl, data.routeKey)}
        />
      )}
    </ChatCard>
  )
}

export function PreOrderStatusCard({ data }: { data: PreOrderStatusDto }) {
  const preOrders = data.preOrders ?? []
  return (
    <ChatCard tone="leaf">
      <CardTitle icon={PackageCheck} title={data.title || 'Đơn đặt trước chiến dịch'} />
      {preOrders.length === 0 ? (
        <CardText muted>Bạn chưa có đơn đặt trước chiến dịch nào.</CardText>
      ) : (
        <View className="gap-2">
          {preOrders.map((po) => {
            const claimLabel = po.damageClaimStatus
              ? (DAMAGE_CLAIM_LABELS[po.damageClaimStatus] ?? po.damageClaimStatus)
              : 'Đang xử lý'
            return (
              <Pressable
                key={po.preOrderId}
                onPress={() => openChatbotUrl(po.url || '/orders?tab=CAMPAIGN', po.routeKey)}
                accessibilityRole="button"
                className="gap-1.5 rounded-card border border-line bg-white p-2.5 active:bg-leaf-50"
              >
                <View className="gap-1">
                  <View className="flex-row flex-wrap items-center justify-between gap-1.5">
                    <AppText weight="bold" className="text-caption text-leaf-800">
                      Đơn chiến dịch #{po.preOrderId}
                    </AppText>
                    <Chip label={po.statusLabel} />
                  </View>
                  <AppText weight="bold" numberOfLines={2} className="text-sm text-ink">
                    {po.campaignTitle}
                  </AppText>
                </View>
                {!!po.crateSummary && <InfoRow label="Quy cách" value={po.crateSummary} />}
                {!!po.hubName && <InfoRow label="Điểm Hub" value={po.hubName} />}
                <InfoRow label="Đã cọc" value={money(po.depositAmount ?? 0)} />
                <InfoRow strong label="Còn lại" value={money(po.remainingAmount ?? 0)} />
                {(!!po.qrCode || !!po.hasDamageClaim) && (
                  <View className="flex-row flex-wrap items-center gap-1.5 pt-1">
                    {!!po.qrCode && (
                      <View className="max-w-full flex-row items-center gap-1 rounded-full bg-paper px-2 py-0.5">
                        <QrCode size={12} color={colors.leaf700} />
                        <AppText numberOfLines={1} className="shrink text-caption text-ink">
                          {po.qrCode}
                        </AppText>
                      </View>
                    )}
                    {!!po.hasDamageClaim && <Chip tone="sun" label={`Khiếu nại: ${claimLabel}`} />}
                  </View>
                )}
              </Pressable>
            )
          })}
        </View>
      )}
      {!!data.navigationUrl && (
        <ChatAction
          label={data.navigationLabel || 'Quản lý Đơn chiến dịch'}
          icon={ArrowRight}
          onPress={() => openChatbotUrl(data.navigationUrl, data.routeKey)}
        />
      )}
    </ChatCard>
  )
}

const METRIC_BOX: Record<string, string> = {
  warn: 'border-sun-500 bg-sun-100',
  danger: 'border-sale bg-sale-soft',
  success: 'border-leaf-200 bg-leaf-50',
  normal: 'border-line bg-white',
}

function renderBoldText(text: string) {
  const parts = (text || '').split(/(\*\*[\s\S]*?\*\*)/g)
  return parts.map((part, idx) =>
    part.startsWith('**') && part.endsWith('**') && part.length >= 4 ? (
      <AppText key={idx} weight="bold" className="text-caption leading-relaxed text-ink">
        {part.slice(2, -2)}
      </AppText>
    ) : (
      part
    ),
  )
}

export function RoleDashboardCard({ data }: { data: RoleDashboardDto }) {
  const highlights = data.highlights ?? []
  const rows: typeof highlights[] = []
  for (let i = 0; i < highlights.length; i += 2) {
    rows.push(highlights.slice(i, i + 2))
  }

  return (
    <ChatCard tone="leaf">
      <CardTitle
        icon={LayoutDashboard}
        title={data.title}
        subtitle={data.subtitle}
        right={data.badge ? <Chip label={data.badge} /> : undefined}
      />

      {rows.length > 0 && (
        <View className="gap-2">
          {rows.map((pair, rIdx) => (
            <View key={rIdx} className="flex-row gap-2">
              {pair.map((m, idx) => {
                const interactive = Boolean(m.url || m.routeKey)
                const content = (
                  <>
                    <AppText className="text-caption text-ink-muted">{m.label}</AppText>
                    <AppText weight="bold" className="mt-0.5 text-sm text-ink">
                      {m.value}
                    </AppText>
                  </>
                )
                if (!interactive) {
                  return (
                    <View
                      key={idx}
                      className={cn('flex-1 rounded-card border p-2.5', METRIC_BOX[m.tone || 'normal'] || METRIC_BOX.normal)}
                    >
                      {content}
                    </View>
                  )
                }
                return (
                  <Pressable
                    key={idx}
                    onPress={() => openChatbotUrl(m.url, m.routeKey)}
                    accessibilityRole="button"
                    className={cn('flex-1 rounded-card border p-2.5 active:opacity-80', METRIC_BOX[m.tone || 'normal'] || METRIC_BOX.normal)}
                  >
                    {content}
                  </Pressable>
                )
              })}
              {pair.length === 1 && <View className="flex-1" />}
            </View>
          ))}
        </View>
      )}

      {!!data.alerts?.length && (
        <View className="gap-1.5">
          {data.alerts.map((alert, idx) => (
            <View key={idx} className="flex-row items-start gap-1.5 rounded-card border border-line bg-white p-2.5">
              <AlertCircle size={15} color={colors.leaf700} style={{ marginTop: 2 }} />
              <AppText className="flex-1 text-caption leading-relaxed text-ink">{renderBoldText(alert)}</AppText>
            </View>
          ))}
        </View>
      )}

      {!!data.actions?.length && (
        <View className="gap-2">
          {data.actions.map((act, idx) => (
            <ChatAction
              key={`${act.url}-${act.label}`}
              label={act.label}
              icon={ArrowRight}
              variant={idx === 0 ? 'primary' : 'outline'}
              onPress={() => openChatbotUrl(act.url, act.routeKey)}
            />
          ))}
        </View>
      )}
    </ChatCard>
  )
}

export function ReferralSummaryCard({ data }: { data: ReferralSummaryDto }) {
  return (
    <ChatCard tone="leaf">
      <CardTitle
        icon={Share2}
        title="Tiếp thị liên kết (Affiliate)"
        subtitle={`Hoa hồng ${data.commissionRatePercent ?? 2}% · Ghi nhận ${data.attributionDays ?? 7} ngày`}
      />
      <InfoRow strong label="Hoa hồng đã nhận" value={money(data.earnedAmount ?? 0)} />
      <InfoRow label="Đang chờ quyết toán" value={money(data.pendingAmount ?? 0)} />
      <InfoRow label="Số link đã tạo" value={`${data.totalLinks ?? 0} link`} />
      <InfoRow label="Đơn thành công" value={`${data.successfulOrders ?? 0} đơn`} />
      {!!data.topLinks?.length && (
        <View className="gap-1.5">
          {data.topLinks.slice(0, 3).map((link) => (
            <Pressable
              key={link.code}
              onPress={() =>
                copyText(buildReferralShareUrl(link.code), `Đã sao chép link giới thiệu ${link.code}`)
              }
              className="flex-row items-center justify-between gap-2 rounded-card border border-line bg-white px-2.5 py-2 active:bg-leaf-50"
            >
              <AppText weight="semibold" numberOfLines={1} className="flex-1 text-caption text-leaf-800">
                {link.code} · {link.clicks ?? 0} lượt bấm
              </AppText>
              <Copy size={14} color={colors.leaf700} />
            </Pressable>
          ))}
        </View>
      )}
      {!!data.navigationUrl && (
        <ChatAction
          label={data.navigationLabel || 'Mở Ví & Affiliate'}
          icon={ArrowRight}
          onPress={() => openChatbotUrl(data.navigationUrl, data.routeKey)}
        />
      )}
    </ChatCard>
  )
}

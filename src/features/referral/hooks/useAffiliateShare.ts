import * as Clipboard from 'expo-clipboard'
import { useCallback, useState } from 'react'
import { Platform, Share } from 'react-native'
import type { ReferralTargetType } from '@/services/referral.types'
import { useAuth, useUiStore } from '@/stores'
import { absoluteUrl, buildReferralShareUrl } from '@/utils/helpers'
import { useCreateReferralLink } from './useReferralQueries'

export interface AffiliateShareInput {
  targetType: ReferralTargetType
  targetId: number
  title: string
  fallbackPath: string
  shareMessage: (url: string) => string
}

export function useAffiliateShare() {
  const { isAuthenticated, user } = useAuth()
  const showToast = useUiStore((s) => s.showToast)
  const createLink = useCreateReferralLink()
  const [isSharing, setIsSharing] = useState(false)

  const resolveShareUrl = useCallback(
    async (targetType: ReferralTargetType, targetId: number, fallbackPath: string) => {
      const fallbackUrl = absoluteUrl(fallbackPath)
      if (!isAuthenticated || user?.role !== 'buyer' || !targetId) {
        return { url: fallbackUrl, isAffiliate: false }
      }
      try {
        const link = await createLink.mutateAsync({ targetType, targetId })
        if (link?.referralCode || link?.shareUrl) {
          return {
            url: buildReferralShareUrl(link.referralCode, link.shareUrl),
            isAffiliate: true,
          }
        }
      } catch {
        showToast('Không tạo được link tiếp thị lúc này, tạm chia sẻ liên kết gốc.')
      }
      return { url: fallbackUrl, isAffiliate: false }
    },
    [isAuthenticated, user?.role, createLink, showToast],
  )

  const shareTarget = useCallback(
    async (input: AffiliateShareInput) => {
      if (isSharing) return
      setIsSharing(true)
      try {
        const { url } = await resolveShareUrl(input.targetType, input.targetId, input.fallbackPath)
        const message = input.shareMessage(url)
        await Share.share(
          Platform.OS === 'ios'
            ? { title: input.title, url }
            : { title: input.title, message },
        )
      } catch {
        // Người dùng đóng bảng chia sẻ
      } finally {
        setIsSharing(false)
      }
    },
    [isSharing, resolveShareUrl],
  )

  const copyTargetLink = useCallback(
    async (targetType: ReferralTargetType, targetId: number, fallbackPath: string) => {
      if (isSharing) return
      setIsSharing(true)
      try {
        const { url, isAffiliate } = await resolveShareUrl(targetType, targetId, fallbackPath)
        await Clipboard.setStringAsync(url)
        showToast(isAffiliate ? 'Đã sao chép link tiếp thị!' : 'Đã sao chép liên kết!')
      } catch {
        showToast('Không thể sao chép liên kết. Vui lòng thử lại.')
      } finally {
        setIsSharing(false)
      }
    },
    [isSharing, resolveShareUrl, showToast],
  )

  return {
    isSharing,
    isBuyer: isAuthenticated && user?.role === 'buyer',
    shareTarget,
    copyTargetLink,
  }
}

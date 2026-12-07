import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  healthProfileService,
  type ConfirmHealthProfileRequest,
  type HealthProfileExtractRequest,
  type ManualHealthProfileUpdateRequest,
} from '@/services/healthProfile.service'

export const HEALTH_PROFILE_KEYS = {
  profile: ['health-profile'] as const,
  allergens: ['allergens'] as const,
  conditions: ['health-conditions'] as const,
}

export function useHealthProfile(enabled = true) {
  return useQuery({
    queryKey: HEALTH_PROFILE_KEYS.profile,
    queryFn: () => healthProfileService.getMyProfile(),
    enabled,
  })
}

export function useAllergensCatalog(enabled = true) {
  return useQuery({
    queryKey: HEALTH_PROFILE_KEYS.allergens,
    queryFn: () => healthProfileService.getAllergens(),
    staleTime: 5 * 60 * 1000,
    enabled,
  })
}

export function useHealthConditionsCatalog(enabled = true) {
  return useQuery({
    queryKey: HEALTH_PROFILE_KEYS.conditions,
    queryFn: () => healthProfileService.getHealthConditions(),
    staleTime: 5 * 60 * 1000,
    enabled,
  })
}

export function useUpdateHealthProfile() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: ManualHealthProfileUpdateRequest) => healthProfileService.updateMyProfile(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: HEALTH_PROFILE_KEYS.profile })
      qc.invalidateQueries({ queryKey: ['profile', 'me'] })
      qc.invalidateQueries({ queryKey: ['meal-plans'] })
    },
  })
}

export function useExtractHealthProfile() {
  return useMutation({
    mutationFn: (data: HealthProfileExtractRequest) => healthProfileService.extractProfile(data),
  })
}

export function useConfirmHealthProfile() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ requestId, data }: { requestId: number; data: ConfirmHealthProfileRequest }) =>
      healthProfileService.confirmProfileUpdate(requestId, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: HEALTH_PROFILE_KEYS.profile })
      qc.invalidateQueries({ queryKey: HEALTH_PROFILE_KEYS.allergens })
      qc.invalidateQueries({ queryKey: HEALTH_PROFILE_KEYS.conditions })
      qc.invalidateQueries({ queryKey: ['profile', 'me'] })
      qc.invalidateQueries({ queryKey: ['meal-plans'] })
    },
  })
}

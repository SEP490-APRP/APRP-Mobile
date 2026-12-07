import axiosInstance from '@/services/api/axiosInstance'
import type { ApiResponse } from '@/types'

export type DietPreferenceValue = 'NON_VEGETARIAN' | 'VEGETARIAN' | 'VEGAN'

export interface AllergenItem {
  id: number
  name: string
  description?: string
}

export interface HealthConditionItem {
  id: number
  name: string
  description?: string
}

export interface UserHealthProfile {
  buyerId: number
  dietPreference?: DietPreferenceValue | string
  allergens: AllergenItem[]
  healthConditions: HealthConditionItem[]
}

export interface ProfileExtraction {
  addAllergies?: string[]
  removeAllergies?: string[]
  addConditions?: string[]
  removeConditions?: string[]
  dietPreference?: string
  advice?: string
  notes?: string
  suggestedOptions?: string[]
  needsClarification?: boolean
}

export interface HealthProfileExtractRequest {
  text: string
}

export interface HealthProfileExtractResponse {
  requestId: number
  diff: ProfileExtraction
  currentProfile?: UserHealthProfile
  needsClarification?: boolean
}

export interface ConfirmHealthProfileRequest {
  diff?: ProfileExtraction
}

export interface ManualHealthProfileUpdateRequest {
  dietPreference?: DietPreferenceValue | string
  allergenIds?: number[]
  conditionIds?: number[]
}

function unwrap<T>(res: unknown): T {
  if (res && typeof res === 'object') {
    if (
      'data' in res &&
      (res as { data: unknown }).data &&
      typeof (res as { data: unknown }).data === 'object' &&
      'result' in (res as { data: { result: unknown } }).data
    ) {
      return (res as { data: ApiResponse<T> }).data.result as T
    }
    if ('result' in res) {
      return (res as ApiResponse<T>).result as T
    }
  }
  return res as T
}

export const healthProfileService = {
  async getAllergens(): Promise<AllergenItem[]> {
    try {
      const res = await axiosInstance.get('/catalogs/allergens')
      return unwrap<AllergenItem[]>(res) ?? []
    } catch {
      const res = await axiosInstance.get('/allergens')
      return unwrap<AllergenItem[]>(res) ?? []
    }
  },

  async getHealthConditions(): Promise<HealthConditionItem[]> {
    try {
      const res = await axiosInstance.get('/catalogs/health-conditions')
      return unwrap<HealthConditionItem[]>(res) ?? []
    } catch {
      const res = await axiosInstance.get('/health-conditions')
      return unwrap<HealthConditionItem[]>(res) ?? []
    }
  },

  async getMyProfile(): Promise<UserHealthProfile> {
    const res = await axiosInstance.get('/health-profile/me')
    return unwrap<UserHealthProfile>(res)
  },

  async updateMyProfile(data: ManualHealthProfileUpdateRequest): Promise<UserHealthProfile> {
    const res = await axiosInstance.put('/health-profile/me', data)
    return unwrap<UserHealthProfile>(res)
  },

  async extractProfile(data: HealthProfileExtractRequest): Promise<HealthProfileExtractResponse> {
    const res = await axiosInstance.post('/health-profile/extract', data, { timeout: 60_000 })
    return unwrap<HealthProfileExtractResponse>(res)
  },

  async confirmProfileUpdate(
    requestId: number,
    data: ConfirmHealthProfileRequest,
  ): Promise<UserHealthProfile> {
    const res = await axiosInstance.post(`/health-profile/requests/${requestId}/confirm`, data)
    return unwrap<UserHealthProfile>(res)
  },
}

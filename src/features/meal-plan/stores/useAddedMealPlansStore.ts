import { create } from 'zustand'
import { persist, type PersistStorage } from 'zustand/middleware'
import { asyncStorage, readJson } from '@/stores/storage'

const STORAGE_KEY = 'capnong-added-meal-plans'

export interface AddedMealPlanRecord {
  signature: string
  items: Record<number, number>
}

interface AddedMealPlansState {
  addedPlans: Record<number, AddedMealPlanRecord>
  markPlanAdded: (planId: number, signature: string, items: Record<number, number>) => void
  clearPlanAdded: (planId: number) => void
}

function sanitizeAddedPlans(raw: unknown): Record<number, AddedMealPlanRecord> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const clean: Record<number, AddedMealPlanRecord> = {}
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const id = Number(k)
    if (!Number.isInteger(id) || id <= 0 || !v || typeof v !== 'object') continue
    const rec = v as { signature?: unknown; items?: unknown }
    if (typeof rec.signature !== 'string' || !rec.items || typeof rec.items !== 'object') continue
    const items: Record<number, number> = {}
    for (const [ck, q] of Object.entries(rec.items as Record<string, unknown>)) {
      const cid = Number(ck)
      if (Number.isInteger(cid) && cid > 0 && typeof q === 'number' && q > 0) {
        items[cid] = q
      }
    }
    clean[id] = { signature: rec.signature, items }
  }
  return clean
}

const storage: PersistStorage<Pick<AddedMealPlansState, 'addedPlans'>> = {
  getItem: async () => ({
    state: { addedPlans: sanitizeAddedPlans(await readJson(asyncStorage, STORAGE_KEY)) },
    version: 0,
  }),
  setItem: (_name, { state }) => asyncStorage.setItem(STORAGE_KEY, JSON.stringify(state.addedPlans)),
  removeItem: () => asyncStorage.removeItem(STORAGE_KEY),
}

export const useAddedMealPlansStore = create<AddedMealPlansState>()(
  persist(
    (set) => ({
      addedPlans: {},
      markPlanAdded: (planId, signature, items) =>
        set((s) => ({
          addedPlans: {
            ...s.addedPlans,
            [planId]: { signature, items },
          },
        })),
      clearPlanAdded: (planId) =>
        set((s) => {
          if (!s.addedPlans[planId]) return s
          const next = { ...s.addedPlans }
          delete next[planId]
          return { addedPlans: next }
        }),
    }),
    {
      name: STORAGE_KEY,
      storage,
      partialize: ({ addedPlans }) => ({ addedPlans }),
    },
  ),
)

export function buildPlanItemsSignature(items: Record<number, number>): string {
  return Object.entries(items)
    .map(([id, qty]) => [Number(id), qty] as const)
    .filter(([id, qty]) => Number.isFinite(id) && id > 0 && qty > 0)
    .sort((a, b) => a[0] - b[0])
    .map(([id, qty]) => `${id}:${qty}`)
    .join(',')
}

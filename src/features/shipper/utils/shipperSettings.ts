import AsyncStorage from '@react-native-async-storage/async-storage'

export const SHIPPER_SETTINGS_KEY = 'capnong_shipper_settings'

export interface ShipperSettings {
  vibration: boolean
  sound: boolean
  newOrderNotif: boolean
}

export const DEFAULT_SHIPPER_SETTINGS: ShipperSettings = {
  vibration: true,
  sound: true,
  newOrderNotif: true,
}

let cachedSettings: ShipperSettings | null = null

export async function getShipperSettings(): Promise<ShipperSettings> {
  if (cachedSettings) return cachedSettings
  try {
    const raw = await AsyncStorage.getItem(SHIPPER_SETTINGS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ShipperSettings>
      cachedSettings = {
        vibration: parsed.vibration ?? true,
        sound: parsed.sound ?? true,
        newOrderNotif: parsed.newOrderNotif ?? true,
      }
      return cachedSettings
    }
  } catch {
    // fallback defaults
  }
  cachedSettings = { ...DEFAULT_SHIPPER_SETTINGS }
  return cachedSettings
}

export async function saveShipperSettings(next: ShipperSettings): Promise<void> {
  cachedSettings = next
  await AsyncStorage.setItem(SHIPPER_SETTINGS_KEY, JSON.stringify(next))
}

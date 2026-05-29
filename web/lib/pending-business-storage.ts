export const PENDING_BUSINESS_STORAGE_KEY = "deliverypool_pending_business_v1"

export type PendingBusinessPayload = {
  name: string
  address: string
  phone: string
  email?: string
  payout_cbu?: string
  payout_alias?: string
  latitude?: number | null
  longitude?: number | null
}

export function readPendingBusiness(): PendingBusinessPayload | null {
  if (typeof window === "undefined") return null
  const raw = sessionStorage.getItem(PENDING_BUSINESS_STORAGE_KEY)
  if (!raw) return null
  try {
    const v = JSON.parse(raw) as PendingBusinessPayload
    if (v && typeof v.name === "string" && typeof v.address === "string" && typeof v.phone === "string") {
      return v
    }
  } catch {
    /* ignore */
  }
  sessionStorage.removeItem(PENDING_BUSINESS_STORAGE_KEY)
  return null
}

export function writePendingBusiness(payload: PendingBusinessPayload) {
  if (typeof window === "undefined") return
  sessionStorage.setItem(PENDING_BUSINESS_STORAGE_KEY, JSON.stringify(payload))
}

export function clearPendingBusiness() {
  if (typeof window === "undefined") return
  sessionStorage.removeItem(PENDING_BUSINESS_STORAGE_KEY)
}

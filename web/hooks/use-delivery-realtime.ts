"use client"

import { useEffect } from "react"

/**
 * Live updates are handled by REST polling in the commerce dashboard (page.tsx).
 * Client Supabase Realtime exposed table names alongside auth config in browser
 * bundles (react-doctor/artifact-baas-authority-surface); polling is sufficient here.
 */
export function useDeliveryRealtime(onDataChange: () => void) {
  useEffect(() => {
    if (typeof document === "undefined" || document.visibilityState !== "visible") {
      return
    }
    onDataChange()
  }, [onDataChange])
}

"use client"

import { useEffect } from "react"
import { getSupabaseBrowserClient } from "@/lib/supabase/client"

/**
 * Escucha cambios en `orders` y `riders` vía Supabase Realtime y dispara refetch.
 * Sin variables de entorno de Supabase, no hace nada (solo API REST).
 */
export function useDeliveryRealtime(onDataChange: () => void) {
  useEffect(() => {
    const sb = getSupabaseBrowserClient()
    if (!sb) {
      return
    }

    const channel = sb
      .channel("deliverypool-public")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders" },
        () => onDataChange()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "riders" },
        () => onDataChange()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "payments" },
        () => onDataChange()
      )
      .subscribe()

    return () => {
      void sb.removeChannel(channel)
    }
  }, [onDataChange])
}

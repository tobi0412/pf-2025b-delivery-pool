import Script from "next/script"
import { htmlSafeJsonStringify } from "@/lib/html-safe-json"

type Props = {
  apiBaseUrl: string
}

/** Injects runtime API base URL without blocking render (next/script + safe JSON). */
export function DeliveryApiBaseUrlScript({ apiBaseUrl }: Props) {
  const payload = htmlSafeJsonStringify(apiBaseUrl)
  return (
    <Script
      id="delivery-api-base-url"
      strategy="afterInteractive"
      dangerouslySetInnerHTML={{
        __html: `window.__DELIVERY_API_BASE_URL=${payload};`,
      }}
    />
  )
}

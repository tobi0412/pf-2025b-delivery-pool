/** Base URL del backend Spring. En producción (mismo ALB) usamos rutas relativas `/api/...`. */
export function resolveClientApiBaseUrl(explicit?: string): string {
  const injected =
    typeof window !== "undefined"
      ? (window as unknown as { __DELIVERY_API_BASE_URL?: string }).__DELIVERY_API_BASE_URL
      : undefined

  const candidate = (explicit ?? injected ?? process.env.NEXT_PUBLIC_API_URL ?? "").trim().replace(/\/$/, "")

  if (typeof window !== "undefined") {
    const host = window.location.hostname
    const isLocal = host === "localhost" || host === "127.0.0.1"
    if (!isLocal && (!candidate || candidate.includes("localhost") || candidate.includes("127.0.0.1"))) {
      return ""
    }
  }

  if (candidate) return candidate
  return typeof window !== "undefined" ? "" : "http://localhost:8080"
}

/** SSR / API routes del servidor Next (ECS). */
export function getServerApiBaseUrl(): string {
  const url =
    process.env.RUNTIME_API_BASE_URL?.trim() ||
    process.env.API_URL?.trim() ||
    process.env.NEXT_PUBLIC_API_URL?.trim() ||
    ""

  if (url) return url.replace(/\/$/, "")
  return "http://localhost:8080"
}

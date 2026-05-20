/** datetime-local (hora del navegador) → ISO UTC para POST /api/orders */
export function localDatetimeInputToUtcIso(value: string): string | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  const parsed = new Date(trimmed.length === 16 ? `${trimmed}:00` : trimmed)
  if (Number.isNaN(parsed.getTime())) return null
  return parsed.toISOString()
}

/** ISO UTC del API → hora local para mostrar */
export function formatUtcIsoForDisplay(iso: string | null | undefined): string {
  if (!iso?.trim()) return ""
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return iso
  return parsed.toLocaleString("es-AR", { dateStyle: "medium", timeStyle: "short" })
}

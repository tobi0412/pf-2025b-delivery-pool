"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Image from "next/image"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { ExternalLink } from "lucide-react"

export type ProofPreview = {
  title: string
  subtitle?: string
  url: string
  contentType: string
}

function isPdfContentType(contentType: string) {
  return contentType.toLowerCase().includes("pdf")
}

function isImageContentType(contentType: string) {
  const type = contentType.toLowerCase()
  return type.startsWith("image/") || type === "image/jpg"
}

async function resolveContentType(blob: Blob, headerType: string | null) {
  const header = (headerType ?? "").split(";")[0]?.trim().toLowerCase()
  if (header && header !== "application/octet-stream") {
    if (header === "image/jpg") return "image/jpeg"
    return header
  }
  if (blob.type && blob.type !== "application/octet-stream") {
    return blob.type === "image/jpg" ? "image/jpeg" : blob.type
  }

  const bytes = new Uint8Array(await blob.slice(0, 12).arrayBuffer())
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg"
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return "image/png"
  }
  if (
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46
  ) {
    return "application/pdf"
  }
  return header || blob.type || "application/octet-stream"
}

async function readProofError(res: Response) {
  if (res.status === 404) {
    return "No se encontró el archivo del comprobante. Si reiniciaste el servidor (Docker), el archivo pudo haberse borrado: volvé a subir la evidencia."
  }
  const fallback = `No se pudo cargar el comprobante (${res.status})`
  const contentType = res.headers.get("Content-Type") ?? ""
  try {
    if (contentType.includes("application/json")) {
      const data = (await res.json()) as { message?: string; error?: string }
      return data.message ?? data.error ?? fallback
    }
    const text = (await res.text()).trim()
    return text || fallback
  } catch {
    return fallback
  }
}

export function ProofPreviewDialog({
  open,
  preview,
  loading,
  error,
  onOpenChange,
}: {
  open: boolean
  preview: ProofPreview | null
  loading?: boolean
  error?: string | null
  onOpenChange: (open: boolean) => void
}) {
  const openedAtRef = useRef(open ? Date.now() : 0)

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) openedAtRef.current = Date.now()
    onOpenChange(nextOpen)
  }

  const guardAccidentalDismiss = (event: Event) => {
    if (loading || Date.now() - openedAtRef.current < 600) {
      event.preventDefault()
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="sm:max-w-2xl"
        onPointerDownOutside={guardAccidentalDismiss}
        onInteractOutside={guardAccidentalDismiss}
      >
        <DialogHeader>
          <DialogTitle>{preview?.title ?? "Comprobante"}</DialogTitle>
          <DialogDescription>
            {preview?.subtitle ?? "Evidencia de pago adjuntada."}
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-[200px]">
          {loading ? (
            <p className="py-12 text-center text-sm text-muted-foreground">Cargando comprobante…</p>
          ) : error ? (
            <p className="py-12 text-center text-sm text-destructive">{error}</p>
          ) : preview ? (
            <ProofPreviewBody preview={preview} />
          ) : (
            <p className="py-12 text-center text-sm text-muted-foreground">No se pudo cargar el comprobante.</p>
          )}
        </div>
        {preview && !loading && !error ? (
          <div className="flex justify-end border-t pt-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-2"
              onClick={() => window.open(preview.url, "_blank", "noopener,noreferrer")}
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Abrir en pestaña nueva
            </Button>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function openProofUrl(url: string) {
  window.open(url, "_blank", "noopener,noreferrer")
}

function ProofPreviewBody({ preview }: { preview: ProofPreview }) {
  const [imageFailed, setImageFailed] = useState(false)

  if (isPdfContentType(preview.contentType)) {
    return (
      <iframe
        title={preview.title}
        src={preview.url}
        sandbox="allow-downloads allow-popups allow-scripts"
        className="h-[min(70vh,640px)] w-full rounded-lg border bg-muted/20"
      />
    )
  }

  if (isImageContentType(preview.contentType)) {
    if (imageFailed) {
      return (
        <div className="space-y-3 rounded-lg border bg-muted/20 p-6 text-center text-sm">
          <p className="text-muted-foreground">No se pudo mostrar la imagen en el modal.</p>
          <Button type="button" variant="outline" size="sm" onClick={() => openProofUrl(preview.url)}>
            Abrir en pestaña nueva
          </Button>
        </div>
      )
    }
    return (
      <div className="flex justify-center rounded-lg border bg-muted/20 p-2">
        <Image
          src={preview.url}
          alt={preview.title}
          width={960}
          height={640}
          unoptimized
          className="max-h-[min(70vh,640px)] w-full object-contain"
          onError={() => setImageFailed(true)}
        />
      </div>
    )
  }

  return (
    <div className="space-y-3 rounded-lg border bg-muted/20 p-4 text-sm">
      <p className="text-muted-foreground">Vista previa no disponible para este tipo de archivo.</p>
      <Button type="button" variant="outline" size="sm" onClick={() => openProofUrl(preview.url)}>
        Abrir en pestaña nueva
      </Button>
    </div>
  )
}

export function useProofPreview() {
  const [open, setOpen] = useState(false)
  const [preview, setPreview] = useState<ProofPreview | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const objectUrlRef = useRef<string | null>(null)
  const loadingRef = useRef(false)

  const revokeObjectUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current)
      objectUrlRef.current = null
    }
  }, [])

  const close = useCallback(() => {
    revokeObjectUrl()
    setOpen(false)
    setPreview(null)
    setLoading(false)
    setError(null)
    loadingRef.current = false
  }, [revokeObjectUrl])

  const openProof = useCallback(
    async (
      fetchProof: () => Promise<Response>,
      title: string,
      subtitle?: string,
    ) => {
      revokeObjectUrl()
      setPreview(null)
      setError(null)
      setLoading(true)
      loadingRef.current = true
      setOpen(true)

      try {
        const res = await fetchProof()
        if (!res.ok) {
          throw new Error(await readProofError(res))
        }
        const blob = await res.blob()
        if (blob.size === 0) {
          throw new Error("El comprobante está vacío o no se encontró en el servidor.")
        }
        const contentType = await resolveContentType(
          blob,
          res.headers.get("Content-Type"),
        )
        const url = URL.createObjectURL(blob)
        objectUrlRef.current = url
        setPreview({ title, subtitle, url, contentType })
      } catch (caught) {
        const message =
          caught instanceof Error ? caught.message : "No se pudo cargar el comprobante."
        setError(message)
        setPreview(null)
        throw caught instanceof Error ? caught : new Error(message)
      } finally {
        setLoading(false)
        loadingRef.current = false
      }
    },
    [revokeObjectUrl],
  )

  useEffect(() => () => revokeObjectUrl(), [revokeObjectUrl])

  return {
    open,
    preview,
    loading,
    error,
    openProof,
    close,
    onOpenChange: (next: boolean) => {
      if (next) {
        setOpen(true)
        return
      }
      if (loadingRef.current) return
      close()
    },
  }
}

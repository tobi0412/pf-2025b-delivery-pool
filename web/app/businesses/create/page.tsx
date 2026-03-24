"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { AlertCircle, Store, ArrowLeft, CheckCircle2 } from "lucide-react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { GeoapifyContext } from "@geoapify/react-geocoder-autocomplete"
import "@geoapify/geocoder-autocomplete/styles/minimal.css"
import { CreateBusinessForm } from "@/components/CreateBusinessForm"

const API_CONFIG = {
  baseUrl:
    typeof window !== "undefined"
      ? (window as any).__DELIVERY_API_BASE_URL || "http://localhost:8080"
      : "http://localhost:8080",
}

// Geoapify API Key - puede configurarse mediante variable de entorno
const GEOAPIFY_API_KEY = process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY || ""

export default function CreateBusinessPage() {
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const router = useRouter()

  const handleSuccess = () => {
    setSuccess(true)
    setError(null)
    // Redirigir después de 2 segundos
    setTimeout(() => {
      router.push("/")
    }, 2000)
  }

  return (
    <GeoapifyContext apiKey={GEOAPIFY_API_KEY}>
      <main className="min-h-screen bg-gradient-to-br from-background via-muted to-background p-4 md:p-8">
        <div className="max-w-2xl mx-auto">
          {/* Header */}
          <div className="mb-8">
            <div className="flex items-center gap-4 mb-4">
              <Button
                variant="outline"
                onClick={() => router.push("/")}
                className="flex items-center gap-2"
              >
                <ArrowLeft className="h-4 w-4" />
                Volver
              </Button>
            </div>
            <div className="flex items-center gap-3">
              <div className="p-3 bg-primary rounded-lg shadow-lg">
                <Store className="h-8 w-8 text-primary-foreground" />
              </div>
              <div>
                <h1 className="text-4xl font-bold bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">
                  Crear Negocio
                </h1>
                <p className="text-muted-foreground font-medium">Registra un nuevo negocio en el sistema</p>
              </div>
            </div>
          </div>

          {/* Success Alert */}
          {success && (
            <div className="mb-6 p-4 bg-green-500/10 text-green-700 dark:bg-green-500/20 dark:text-green-300 border border-green-300/50 rounded-lg flex items-start gap-3 backdrop-blur-sm">
              <CheckCircle2 className="h-5 w-5 flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">¡Éxito!</p>
                <p className="text-sm">El negocio ha sido creado correctamente. Redirigiendo...</p>
              </div>
            </div>
          )}

          {/* Error Alert */}
          {error && (
            <div className="mb-6 p-4 bg-destructive/10 text-destructive border border-destructive/20 rounded-lg flex items-start gap-3 backdrop-blur-sm">
              <AlertCircle className="h-5 w-5 flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Error</p>
                <p className="text-sm">{error}</p>
              </div>
            </div>
          )}

          {/* Form */}
          <CreateBusinessForm
            onError={setError}
            apiBaseUrl={API_CONFIG.baseUrl}
            geoapifyApiKey={GEOAPIFY_API_KEY}
            onSuccess={handleSuccess}
          />
        </div>
      </main>
    </GeoapifyContext>
  )
}


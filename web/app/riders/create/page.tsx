"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Bike, CheckCircle2, AlertCircle } from "lucide-react"
import { Card } from "@/components/ui/card"
import { CreateRiderForm } from "@/components/CreateRiderForm"
import { CommerceAppScreen } from "@/components/CommerceAppScreen"

const API_CONFIG = {
  baseUrl:
    typeof window !== "undefined"
      ? (window as any).__DELIVERY_API_BASE_URL || "http://localhost:8080"
      : "http://localhost:8080",
}

export default function CreateRiderPage() {
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const router = useRouter()

  const handleSuccess = () => {
    setSuccess(true)
    setError(null)
    // Redirigir después de 2 segundos
    setTimeout(() => {
      router.push("/riders")
    }, 2000)
  }

  return (
    <CommerceAppScreen mainClassName="p-4 md:p-8">
      <div className="mx-auto max-w-2xl">
        <div className="mb-8">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-primary rounded-lg shadow-lg">
              <Bike className="h-8 w-8 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-4xl font-bold bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">
                Crear Rider
              </h1>
              <p className="text-muted-foreground font-medium">
                Registra un nuevo rider en el sistema
              </p>
            </div>
          </div>
        </div>

        {/* Success Alert */}
        {success && (
          <div className="mb-6 p-4 bg-green-500/10 text-green-700 dark:bg-green-500/20 dark:text-green-300 border border-green-300/50 rounded-lg flex items-start gap-3 backdrop-blur-sm">
            <CheckCircle2 className="h-5 w-5 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">¡Éxito!</p>
              <p className="text-sm">El rider ha sido creado correctamente. Redirigiendo...</p>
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
        <CreateRiderForm
          onError={setError}
          apiBaseUrl={API_CONFIG.baseUrl}
          onSuccess={handleSuccess}
        />
      </div>
    </CommerceAppScreen>
  )
}

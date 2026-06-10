import type React from "react"
import type { Metadata } from "next"
import { getServerApiBaseUrl } from "@/lib/api-base-url"
import "./globals.css"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "DeliveryPool - Panel de Gestión de Pedidos",
  description: "Panel de gestión de pedidos para delivery",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const apiBaseUrl = getServerApiBaseUrl()

  return (
    <html lang="es">
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `window.__DELIVERY_API_BASE_URL=${JSON.stringify(apiBaseUrl)};`,
          }}
        />
      </head>
      <body className="font-sans antialiased">{children}</body>
    </html>
  )
}

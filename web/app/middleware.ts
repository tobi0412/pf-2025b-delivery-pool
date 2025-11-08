import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

export function middleware(request: NextRequest) {
  const response = NextResponse.next()

  // Allow WebSocket upgrades
  response.headers.set("Connection", "upgrade")

  return response
}

export const config = {
  matcher: ["/:path*"],
}

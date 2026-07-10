"use client"

import Link from "next/link"
import { AtSign, Landmark, Mail, MapPin, Phone, UsersRound } from "lucide-react"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import {
  CommerceInfoRow,
  commercePanelClass,
  commercePanelHeaderClass,
} from "@/components/commerce/commerce-ui"
import type { BusinessDetail } from "@/components/commerce/EditBusinessProfileDialog"

type BusinessProfilePanelProps = {
  business: BusinessDetail
  initials: string
  userEmail: string | null
}

export default function BusinessProfilePanel({ business, initials, userEmail }: BusinessProfilePanelProps) {
  return (
    <Card className={commercePanelClass}>
      <div className={commercePanelHeaderClass}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <Avatar className="h-20 w-20 border-2 border-border shadow-md">
            <AvatarFallback className="bg-primary text-xl font-bold text-primary-foreground">
              {initials}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1 space-y-2">
            <p className="truncate text-xl font-bold text-foreground">{business.name || "Tu comercio"}</p>
            <p className="flex items-center gap-2 break-all text-sm text-muted-foreground">
              <Mail className="h-4 w-4 shrink-0" />
              {userEmail ?? "-"}
              <span className="text-xs">(acceso a la app)</span>
            </p>
            <div className="flex flex-wrap gap-2">
              <Badge variant={business.active === false ? "secondary" : "default"}>
                {business.active === false ? "Comercio inactivo" : "Comercio activo"}
              </Badge>
              {business.pool_id != null ? (
                <Badge variant="outline" className="gap-1 border-primary/30">
                  <UsersRound className="h-3 w-3" />
                  En cooperativa
                </Badge>
              ) : (
                <Badge variant="outline">Sin pool</Badge>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-6 p-5 sm:p-6">
        <div>
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Datos del local</p>
          <div className="space-y-4 rounded-xl border border-border/60 bg-muted/20 p-4">
            <CommerceInfoRow icon={MapPin} label="Dirección" value={business.address || "-"} />
            {business.phone ? <CommerceInfoRow icon={Phone} label="Teléfono" value={business.phone} /> : null}
            {business.email ? <CommerceInfoRow icon={Mail} label="Correo del comercio" value={business.email} /> : null}
          </div>
        </div>

        <div>
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Datos de cobro</p>
          <div className="space-y-4 rounded-xl border border-border/60 bg-muted/20 p-4">
            <CommerceInfoRow icon={Landmark} label="CBU" value={business.payout_cbu || "-"} />
            <CommerceInfoRow icon={AtSign} label="Alias" value={business.payout_alias || "-"} />
          </div>
        </div>

        <Separator />

        <div className="flex flex-wrap gap-2">
          {business.pool_id != null ? (
            <Button className="gap-2 font-semibold shadow-md" asChild>
              <Link href="/pools">
                <UsersRound className="h-4 w-4" />
                Ver cooperativa
              </Link>
            </Button>
          ) : (
            <Button variant="outline" className="gap-2 font-semibold" asChild>
              <Link href="/pools">Unirme o crear pool</Link>
            </Button>
          )}
          <Button variant="outline" asChild>
            <Link href="/">Ir a operaciones</Link>
          </Button>
        </div>
      </div>
    </Card>
  )
}

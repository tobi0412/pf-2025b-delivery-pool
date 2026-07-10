"use client"

import Link from "next/link"
import { AtSign, Landmark, Mail, ShieldCheck, UsersRound } from "lucide-react"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  CommerceInfoRow,
  commercePanelClass,
  commercePanelHeaderClass,
} from "@/components/commerce/commerce-ui"
import type { AdminProfile } from "./profile-page-state"

type AdminProfilePanelProps = {
  adminProfile: AdminProfile | null
  initials: string
  userEmail: string | null
  adminEditing: boolean
  adminName: string
  adminCbu: string
  adminAlias: string
  adminError: string | null
  onNameChange: (value: string) => void
  onCbuChange: (value: string) => void
  onAliasChange: (value: string) => void
  onCancel: () => void
  onSave: () => void
}

export default function AdminProfilePanel({
  adminProfile,
  initials,
  userEmail,
  adminEditing,
  adminName,
  adminCbu,
  adminAlias,
  adminError,
  onNameChange,
  onCbuChange,
  onAliasChange,
  onCancel,
  onSave,
}: AdminProfilePanelProps) {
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
            <p className="truncate text-xl font-bold text-foreground">{adminProfile?.name || "Administrador"}</p>
            <p className="flex items-center gap-2 break-all text-sm text-muted-foreground">
              <Mail className="h-4 w-4 shrink-0" />
              {userEmail ?? adminProfile?.email ?? "-"}
            </p>
            <Badge variant="default" className="gap-1">
              <ShieldCheck className="h-3 w-3" />
              Cuenta administradora
            </Badge>
          </div>
        </div>
      </div>
      <div className="space-y-6 p-5 sm:p-6">
        {adminEditing ? (
          <div className="space-y-4 rounded-xl border border-border/60 bg-muted/20 p-4">
            <div className="space-y-2">
              <Label htmlFor="admin-name">Nombre</Label>
              <Input id="admin-name" value={adminName} onChange={(e) => onNameChange(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-cbu">CBU de administración</Label>
              <Input id="admin-cbu" value={adminCbu} onChange={(e) => onCbuChange(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-alias">Alias</Label>
              <Input id="admin-alias" value={adminAlias} onChange={(e) => onAliasChange(e.target.value)} />
            </div>
            {adminError ? <p className="text-sm text-destructive">{adminError}</p> : null}
            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={onSave}>
                Guardar
              </Button>
              <Button type="button" variant="outline" onClick={onCancel}>
                Cancelar
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4 rounded-xl border border-border/60 bg-muted/20 p-4">
            <CommerceInfoRow icon={Landmark} label="CBU admin" value={adminProfile?.payout_cbu || "-"} />
            <CommerceInfoRow icon={AtSign} label="Alias admin" value={adminProfile?.payout_alias || "-"} />
          </div>
        )}
        <Button className="gap-2 font-semibold shadow-md" asChild>
          <Link href="/pools">
            <UsersRound className="h-4 w-4" />
            Administrar pools
          </Link>
        </Button>
      </div>
    </Card>
  )
}

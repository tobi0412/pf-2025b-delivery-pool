"use client"

import type { ReactNode } from "react"
import { ArrowLeft } from "lucide-react"
import { Button } from "@/components/ui/button"

type PageHeaderProps = {
  title: string
  description?: ReactNode
  actions?: ReactNode
  onBack?: () => void
  backLabel?: string
}

export function PageHeader({
  title,
  description,
  actions,
  onBack,
  backLabel = "Volver",
}: PageHeaderProps) {
  return (
    <div className="space-y-3">
      {onBack ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="-ml-2 w-fit gap-2 text-muted-foreground hover:bg-muted/60 hover:text-foreground"
          onClick={onBack}
        >
          <ArrowLeft className="h-4 w-4" />
          {backLabel}
        </Button>
      ) : null}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">{title}</h1>
          <div className="mt-2 h-1 w-16 rounded-full bg-gradient-to-r from-secondary to-primary" />
          {description ? (
            <p className="mt-3 max-w-md text-sm text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
      </div>
    </div>
  )
}

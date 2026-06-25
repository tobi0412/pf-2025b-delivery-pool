"use client"

import type { ReactNode } from "react"
import { ChevronDown } from "lucide-react"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"

type Props = {
  title: string
  description?: string
  collapsible?: boolean
  defaultOpen?: boolean
  loading?: boolean
  children: ReactNode
  actions?: ReactNode
}

export function MetricsSection({
  title,
  description,
  collapsible = false,
  defaultOpen = true,
  loading = false,
  children,
  actions,
}: Props) {
  const header = (
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{title}</h2>
        {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {actions}
    </div>
  )

  const body = loading ? <SectionSkeleton /> : children

  if (!collapsible) {
    return (
      <section className="space-y-4">
        {header}
        <Separator />
        {body}
      </section>
    )
  }

  return (
    <section className="space-y-4">
      {header}
      <Separator />
      <div className="md:hidden">
        <Collapsible defaultOpen={defaultOpen}>
          <CollapsibleTrigger className="mb-3 inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-muted">
            {defaultOpen ? "Ocultar" : "Ver detalle"}
            <ChevronDown className="h-4 w-4" />
          </CollapsibleTrigger>
          <CollapsibleContent>{body}</CollapsibleContent>
        </Collapsible>
      </div>
      <div className="hidden md:block">{body}</div>
    </section>
  )
}

function SectionSkeleton() {
  return (
    <div className="space-y-3">
      <Skeleton className="h-20 w-full rounded-xl" />
      <Skeleton className="h-32 w-full rounded-xl" />
    </div>
  )
}

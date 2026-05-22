import type { ComponentType, ReactNode } from "react"
import Link from "next/link"
import { cn } from "@/lib/utils"
import { Card } from "@/components/ui/card"

/** Panel principal (misma familia visual que OperationsDashboard / home). */
export const commercePanelClass =
  "overflow-hidden border border-border/70 bg-card shadow-xl before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:z-10 before:h-1 before:bg-gradient-to-r before:from-secondary before:via-primary before:to-secondary relative"

export const commercePanelHeaderClass =
  "border-b border-border/60 bg-gradient-to-br from-primary/[0.04] via-card to-secondary/[0.05] px-5 py-4 sm:px-6 sm:py-5"

export const commerceSectionClass = "space-y-4"

type CommercePanelTitleProps = {
  icon?: ComponentType<{ className?: string }>
  title: string
  subtitle?: ReactNode
}

/** Título de panel lateral (operaciones, mapa, sheet). */
export function CommercePanelTitle({ icon: Icon, title, subtitle }: CommercePanelTitleProps) {
  return (
    <div>
      <div className="flex items-center gap-2">
        {Icon ? (
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10">
            <Icon className="h-3.5 w-3.5 text-primary" />
          </span>
        ) : null}
        <h2 className="text-base font-bold tracking-tight text-foreground">{title}</h2>
      </div>
      <div className="mt-2 h-0.5 w-10 rounded-full bg-gradient-to-r from-secondary to-primary" />
      {subtitle ? (
        <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p>
      ) : null}
    </div>
  )
}

export const commerceListClass = "divide-y divide-border/60"

export const commerceListRowClass =
  "flex flex-wrap items-center justify-between gap-3 py-3.5 text-sm first:pt-0 last:pb-0"

type CommerceHeroProps = {
  eyebrow?: string
  title: string
  description?: ReactNode
  actions?: ReactNode
  className?: string
}

export function CommerceHero({
  eyebrow,
  title,
  description,
  actions,
  className,
}: CommerceHeroProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between",
        className,
      )}
    >
      <div className="min-w-0 space-y-2">
        {eyebrow ? (
          <p className="text-[11px] font-semibold uppercase tracking-widest text-primary">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">{title}</h1>
        <div className="h-1 w-14 rounded-full bg-gradient-to-r from-secondary to-primary" />
        {description ? (
          <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
    </div>
  )
}

type CommerceStatProps = {
  icon: ComponentType<{ className?: string }>
  label: string
  value: ReactNode
  hint?: string
}

export function CommerceStat({ icon: Icon, label, value, hint }: CommerceStatProps) {
  return (
    <div className="flex min-w-[7.5rem] flex-1 items-center gap-3 rounded-xl border border-border/60 bg-card/90 px-3.5 py-3 shadow-sm">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10">
        <Icon className="h-4 w-4 text-primary" />
      </span>
      <div className="min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        <p className="truncate text-base font-bold text-foreground">{value}</p>
        {hint ? <p className="truncate text-[11px] text-muted-foreground">{hint}</p> : null}
      </div>
    </div>
  )
}

type CommerceInfoRowProps = {
  icon: ComponentType<{ className?: string }>
  label: string
  value: ReactNode
}

export function CommerceInfoRow({ icon: Icon, label, value }: CommerceInfoRowProps) {
  return (
    <div className="flex gap-3 text-sm">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted/80">
        <Icon className="h-4 w-4 text-primary" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        <p className="mt-0.5 break-words font-medium text-foreground">{value}</p>
      </div>
    </div>
  )
}

type CommerceQuickLinkProps = {
  href: string
  icon: ComponentType<{ className?: string }>
  title: string
  description: string
}

export function CommerceQuickLink({ href, icon: Icon, title, description }: CommerceQuickLinkProps) {
  return (
    <Link
      href={href}
      className="group flex flex-1 min-w-[9rem] flex-col gap-2 rounded-xl border border-border/60 bg-card/90 p-4 shadow-sm transition-all hover:border-primary/25 hover:bg-card hover:shadow-md"
    >
      <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 transition-colors group-hover:bg-primary/15">
        <Icon className="h-5 w-5 text-primary" />
      </span>
      <div>
        <p className="font-semibold text-foreground">{title}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{description}</p>
      </div>
    </Link>
  )
}

type CommerceEmptyProps = {
  icon: ComponentType<{ className?: string }>
  title: string
  description: ReactNode
  action?: ReactNode
}

export function CommerceEmpty({ icon: Icon, title, description, action }: CommerceEmptyProps) {
  return (
    <Card className="border border-dashed border-primary/20 bg-gradient-to-br from-card via-card to-primary/[0.03] p-10 text-center shadow-lg">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 ring-1 ring-primary/15">
        <Icon className="h-7 w-7 text-primary" />
      </div>
      <p className="mt-4 text-lg font-bold text-foreground">{title}</p>
      <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
        {description}
      </p>
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
    </Card>
  )
}

type CommerceAlertProps = {
  children: ReactNode
  variant?: "error" | "info"
}

export function CommerceAlert({ children, variant = "error" }: CommerceAlertProps) {
  return (
    <div
      className={cn(
        "rounded-xl border px-4 py-3 text-sm backdrop-blur-sm",
        variant === "error" &&
          "border-destructive/20 bg-destructive/10 text-destructive",
        variant === "info" && "border-primary/20 bg-primary/5 text-foreground",
      )}
    >
      {children}
    </div>
  )
}

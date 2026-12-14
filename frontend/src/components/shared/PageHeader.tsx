import type { ReactNode } from 'react'

export function PageHeader({ eyebrow, title, subtitle, actions }: { eyebrow?: string; title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 pb-1">
      <div className="min-w-0">
        {eyebrow && (
          <p className="eyebrow flex items-center gap-2 !text-brand-ink">
            <span className="h-px w-5 bg-brand" aria-hidden />
            {eyebrow}
          </p>
        )}
        <h1 className="mt-1 text-2xl font-semibold sm:text-[28px]">{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl text-body text-ink-2">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}

export function Panel({
  title,
  subtitle,
  actions,
  children,
  className,
  bodyClassName = 'p-4',
}: {
  title?: string
  subtitle?: string
  actions?: ReactNode
  children: ReactNode
  className?: string
  bodyClassName?: string
}) {
  return (
    <section className={`panel flex min-w-0 flex-col ${className ?? ''}`}>
      {(title || actions) && (
        <header className="flex flex-wrap items-start justify-between gap-2 border-b border-line px-4 py-3">
          <div className="min-w-0">
            {title && <h2 className="text-sm font-semibold">{title}</h2>}
            {subtitle && <p className="text-xs text-ink-3">{subtitle}</p>}
          </div>
          {actions}
        </header>
      )}
      <div className={`min-h-0 flex-1 ${bodyClassName}`}>{children}</div>
    </section>
  )
}

/** Hairline-divided row of figures, the alternative to a wall of floating cards. */
export function StatStrip({ items }: { items: { label: string; value: string; hint?: string; accent?: string }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line lg:grid-cols-[repeat(auto-fit,minmax(0,1fr))] lg:[grid-auto-flow:column] lg:[grid-template-columns:none] lg:auto-cols-fr max-lg:[&>*:last-child:nth-child(odd)]:col-span-2">
      {items.map((s) => (
        <div key={s.label} className="bg-surface px-4 py-3.5">
          <dt className="flex items-center gap-1.5 text-xs text-ink-3">
            {s.accent && <span className="size-2 rounded-[2px]" style={{ background: s.accent }} aria-hidden />}
            {s.label}
          </dt>
          <dd className="mt-1 font-display text-2xl font-semibold">{s.value}</dd>
          {s.hint && <dd className="text-2xs text-ink-3">{s.hint}</dd>}
        </div>
      ))}
    </dl>
  )
}

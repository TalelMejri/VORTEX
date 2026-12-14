/**
 * Pen marks drawn over the data: an underline, a ring and an arrow with the unevenness of a
 * marker. They draw themselves once, and are purely decorative.
 */
import { cn } from '@/lib/cn'

const stroke = { fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round' } as const

export function Underline({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 300 24" preserveAspectRatio="none" className={cn('sketch pointer-events-none', className)} aria-hidden>
      <path {...stroke} strokeWidth="5" vectorEffect="non-scaling-stroke" d="M4 15C52 9 118 6 171 8c43 1 88 4 124 9" />
      <path {...stroke} strokeWidth="3" vectorEffect="non-scaling-stroke" opacity="0.8" d="M36 21c57-7 138-9 212-4" />
    </svg>
  )
}

export function Ring({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 90" preserveAspectRatio="none" className={cn('sketch pointer-events-none', className)} aria-hidden>
      <path {...stroke} strokeWidth="2.6" vectorEffect="non-scaling-stroke" d="M128 9C79 3 24 13 10 37c-13 25 29 43 87 46 62 3 114-12 113-39C209 19 166 8 112 9c-18 0-35 3-47 7" />
    </svg>
  )
}

export function Arrow({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 60" className={cn('sketch pointer-events-none', className)} aria-hidden>
      <path {...stroke} strokeWidth="2.2" d="M6 8c25-3 51 8 60 40" />
      <path {...stroke} strokeWidth="2.2" d="M52 40c5 4 10 8 14 10 1-6 3-12 6-17" />
    </svg>
  )
}

/**
 * VORTEX identity, original artwork: two orbital blades spiralling around a V that cradles a
 * signal point. The V and wordmark use currentColor, so light and dark variants come for free.
 */
import { cn } from '@/lib/cn'

export function LogoMark({ className, title = 'VORTEX' }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={cn('size-8 shrink-0', className)} role="img" aria-label={title} fill="none">
      <path d="M15.57 44.86A22.5 22.5 0 0 1 23.21 1.51A2.8 2.8 0 0 1 23.41 7.11A19.37 19.37 0 0 0 15.76 44.4Z" fill="#FF7900" />
      <path d="M32.43 3.14A22.5 22.5 0 0 1 24.79 46.49A2.8 2.8 0 0 1 24.59 40.89A19.37 19.37 0 0 0 32.24 3.6Z" fill="#FFB066" />
      <path d="M15 18L24 34L33 18" stroke="currentColor" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="24" cy="19.2" r="3.1" fill="#FF7900" />
      <path d="M18.8 14.9A6.6 6.6 0 0 1 29.2 14.9" stroke="#FF7900" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

/** Geometric wordmark drawn as strokes, independent of any installed font. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <svg viewBox="-2 -2 111 20" className={cn('h-3.5 w-auto shrink-0', className)} aria-hidden fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="square">
      <path d="M0 0L6.5 16L13 0" />
      <circle cx="28" cy="8" r="8" />
      <path d="M43 16V0H49.5a4.25 4.25 0 0 1 0 8.5H43M49 8.5L54.5 16" />
      <path d="M61 0H74M67.5 0V16" />
      <path d="M91 0H81V16H91M81 8H89" />
      <path d="M97 0L107 16M107 0L97 16" />
    </svg>
  )
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)} dir="ltr" role="img" aria-label="VORTEX">
      <LogoMark />
      <Wordmark />
    </span>
  )
}

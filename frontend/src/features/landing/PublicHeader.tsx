import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Logo } from '@/components/shared/Logo'
import { ThemeToggle } from '@/components/shared/Switchers'
import { LanguageSwitch } from './LanguageSwitch'

/** The header of the landing and sign-in pages. */
export function PublicHeader({ action }: { action?: ReactNode }) {
  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-2 bg-landing/90 px-5 backdrop-blur sm:gap-3 sm:px-10">
      <Link to="/" className="shrink-0">
        <Logo className="text-ink" />
      </Link>
      <div className="flex items-center gap-1 sm:gap-4">
        <LanguageSwitch />
        <ThemeToggle />
        {action}
      </div>
    </header>
  )
}

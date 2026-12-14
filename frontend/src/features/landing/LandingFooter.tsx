/**
 * The footer: a way in, a directory of the platform grouped like its sidebar, a title block as on a
 * survey drawing, and the wordmark. Every link leads somewhere that exists.
 */
import { ArrowRight, ArrowUp } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { NAV_GROUPS, SETTINGS_ITEM } from '@/components/layout/nav'
import { Logo, Wordmark } from '@/components/shared/Logo'
import { Button } from '@/components/ui/button'
import { useReducedMotionPref } from '@/hooks/useMedia'
import { useSession } from '@/stores/session'
import { LanguageSwitch } from './LanguageSwitch'

const COLUMNS = NAV_GROUPS.map((group) => ({ key: group.key, items: group.key === 'act' ? [...group.items, SETTINGS_ITEM] : [...group.items] }))

const SOURCES = [
  { label: 'geoBoundaries', href: 'https://www.geoboundaries.org' },
  { label: '© OpenStreetMap contributors (ODbL)', href: 'https://www.openstreetmap.org/copyright' },
]

const Cell = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="bg-landing-footer px-5 py-5 sm:px-10 md:px-6 md:first:ps-10">
    <dt className="mb-1.5 font-mono text-2xs text-ink-3">{label}</dt>
    <dd className="max-w-sm">{children}</dd>
  </div>
)

const link = 'inline-block py-1 underline-offset-4 hover:text-brand-ink hover:underline'

export function LandingFooter() {
  const { t } = useTranslation()
  const signedIn = useSession((s) => s.signedIn)
  const reduced = useReducedMotionPref()

  return (
    <footer className="overflow-hidden border-t-2 border-brand bg-landing-footer text-xs leading-relaxed text-ink-2">
      <div className="flex flex-col gap-5 border-b border-line px-5 py-10 sm:flex-row sm:items-end sm:justify-between sm:px-10 sm:py-12">
        <div className="max-w-xl">
          <h2 className="text-3xl leading-tight font-extrabold text-balance text-ink sm:text-4xl">{t('landing.ctaTitle')}</h2>
          <p className="mt-2 text-sm">{t('landing.ctaText')}</p>
        </div>
        <Button asChild variant="primary" size="lg" className="h-12 px-7">
          <Link to={signedIn ? '/overview' : '/login'}>
            {signedIn ? t('auth.continue') : t('auth.submit')}
            <ArrowRight className="rtl:rotate-180" />
          </Link>
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-x-6 gap-y-8 px-5 py-10 sm:grid-cols-3 sm:px-10 lg:grid-cols-[2.2fr_1fr_1fr_1fr]">
        <div className="col-span-2 sm:col-span-3 lg:col-span-1 lg:pe-10">
          <Logo className="text-ink" />
          <p dir="ltr" className="mt-4 text-start text-sm font-semibold text-ink rtl:text-right">
            {t('landing.tagline')}
          </p>
          <p className="mt-2 max-w-sm">{t('landing.about')}</p>
        </div>
        {COLUMNS.map((column) => (
          <nav key={column.key} aria-labelledby={`footer-${column.key}`} className={column.key === 'intelligence' ? 'max-sm:row-span-2' : undefined}>
            <h3 id={`footer-${column.key}`} className="mb-2 border-b border-line-strong pb-2 text-sm font-bold text-ink">
              {t(`nav.group.${column.key}`)}
            </h3>
            <ul className="grid gap-0.5">
              {column.items.map((item) => (
                <li key={item.key}>
                  <Link to={item.to} className={link}>
                    {t(`nav.${item.key}`)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>

      <dl className="grid gap-px border-y border-line bg-line md:grid-cols-3">
        <Cell label={t('settings.data')}>{t('landing.dataText')}</Cell>
        <Cell label={t('landing.project')}>{t('landing.projectText')}</Cell>
        <Cell label={t('landing.sources')}>
          <ul dir="ltr" className="flex flex-wrap gap-x-4 rtl:justify-end">
            {SOURCES.map((source) => (
              <li key={source.href}>
                <a href={source.href} target="_blank" rel="noopener noreferrer" className={link}>
                  {source.label}
                </a>
              </li>
            ))}
          </ul>
        </Cell>
      </dl>

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-4 sm:px-10">
        <p dir="ltr" className="font-mono text-2xs text-ink-3">
          VORTEX · Tunisia · 2026
        </p>
        <LanguageSwitch long />
        <Button variant="ghost" size="sm" onClick={() => window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' })}>
          <ArrowUp />
          {t('landing.backToTop')}
        </Button>
      </div>

      <div className="px-5 pt-2 pb-6 sm:px-10" aria-hidden>
        <Wordmark className="h-auto w-full text-ink/[0.07]" />
      </div>
    </footer>
  )
}

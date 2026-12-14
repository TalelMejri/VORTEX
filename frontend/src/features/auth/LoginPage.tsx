/** The sign-in page. It says what was asked for and shows it on the map before anything is typed. */
import { ArrowLeft } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import { Button } from '@/components/ui/button'
import { useGeoName } from '@/hooks/useGeoName'
import { GOVERNORATES, governorateById } from '@/contract/reference'
import { useSession } from '@/stores/session'
import { PublicHeader } from '../landing/PublicHeader'
import { SignInForm } from './SignInForm'
import { TunisiaDrawing } from './TunisiaDrawing'

export function LoginPage() {
  const { t } = useTranslation()
  const name = useGeoName()
  const location = useLocation()
  const signedIn = useSession((s) => s.signedIn)
  const email = useRef<HTMLInputElement>(null)

  const from = (location.state as { from?: string } | null)?.from
  const asked = from && from !== '/' && from !== '/login' ? from : null
  const wanted = asked?.match(/^\/map\/([^/]+)/)?.[1]
  const place = wanted && governorateById.has(wanted) ? wanted : null
  const message = place ? t('auth.requiredPlace', { place: name(place) }) : asked ? t('auth.required') : null

  useEffect(() => {
    document.title = `${t('auth.submit')} · VORTEX`
  }, [t])

  useEffect(() => {
    window.scrollTo(0, 0)
    // Only with a real keyboard: on touch screens focusing would raise one over the page.
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) email.current?.focus({ preventScroll: true })
  }, [])

  return (
    <div className="flex min-h-dvh flex-col bg-landing text-ink">
      <PublicHeader
        action={
          <Button asChild variant="ghost" className="max-sm:size-9 max-sm:px-0 max-[22.5rem]:hidden">
            <Link to="/">
              <ArrowLeft className="rtl:rotate-180" />
              <span className="max-sm:sr-only">{t('auth.back')}</span>
            </Link>
          </Button>
        }
      />

      <main className="grid flex-1 border-t border-line lg:grid-cols-[1.1fr_1fr]">
        <div className="relative hidden border-e border-line bg-landing-footer lg:block">
          <TunisiaDrawing highlight={place} className="absolute inset-0 p-8" />
          <p className="absolute start-8 bottom-6 bg-landing-footer py-1 font-mono text-2xs text-ink-3">{place ? name(place) : t('auth.drawing', { count: GOVERNORATES.length })}</p>
        </div>

        <div className="flex items-center justify-center px-5 py-8 sm:px-10">
          <section aria-labelledby="access-title" className="w-full max-w-sm">
            <p className="font-mono text-2xs text-ink-3">{t('landing.kicker')}</p>
            <h1 id="access-title" className="mt-2 text-3xl leading-tight font-extrabold text-balance text-ink sm:text-4xl">
              {signedIn ? t('auth.signedIn') : t('auth.title')}
            </h1>
            {message && !signedIn && (
              <p role="status" className="mt-4 border-s-4 border-brand bg-brand/12 px-3 py-2 text-body text-ink">
                {message}
              </p>
            )}
            <SignInForm emailRef={email} target={asked ?? '/overview'} />
            <p className="mt-6 border-t border-line pt-4 text-2xs leading-relaxed text-ink-3">{t('auth.notice')}</p>
          </section>
        </div>
      </main>

      <footer className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-line px-5 py-3 text-2xs text-ink-3 sm:px-10">
        <p>{t('landing.projectText')}</p>
        <p dir="ltr">geoBoundaries · © OpenStreetMap contributors (ODbL)</p>
      </footer>
    </div>
  )
}

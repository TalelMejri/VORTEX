/** Public entry page: the hero with its 3D survey model of Tunisia, and the footer. Nothing else. */
import { motion, type Variants } from 'framer-motion'
import { ArrowRight, ListChecks, LogOut, Map, Users, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Arrow, Underline } from '@/components/shared/Sketch'
import { project, type MapGovernorate } from '@/components/three/geo'
import { TunisiaVisual } from '@/components/three/TunisiaVisual'
import { Button } from '@/components/ui/button'
import { useGeoName } from '@/hooks/useGeoName'
import { useReducedMotionPref } from '@/hooks/useMedia'
import { cn } from '@/lib/cn'
import { DELEGATIONS, GOVERNORATES } from '@/contract/reference'
import { useSession } from '@/stores/session'
import { LandingFooter } from './LandingFooter'
import { PublicHeader } from './PublicHeader'

/** The order is the product's: locate the problem, find who it hurts, act. Each opens its page. */
const STEPS = [
  { key: 'find', to: '/map', icon: Map },
  { key: 'see', to: '/customers', icon: Users },
  { key: 'act', to: '/actions', icon: ListChecks },
] as const

/** Until the visitor takes over, the model presents one governorate after another. */
const TOUR = ['tunis', 'kasserine', 'sfax', 'sousse', 'gafsa', 'bizerte', 'tataouine', 'kairouan', 'gabes', 'nabeul']

const useTour = (running: boolean) => {
  const [step, setStep] = useState(-1)
  useEffect(() => {
    if (!running) return
    // The first pause lets the model finish assembling.
    const timer = window.setTimeout(() => setStep((s) => (s + 1) % TOUR.length), step < 0 ? 3200 : 2600)
    return () => window.clearTimeout(timer)
  }, [running, step])
  return running && step >= 0 ? TOUR[step] : null
}

const rise: Variants = { hidden: { opacity: 0, y: 18 }, shown: { opacity: 1, y: 0, transition: { duration: 0.5, ease: 'easeOut' } } }

export function LandingPage() {
  const { t, i18n } = useTranslation()
  const name = useGeoName()
  const { signedIn, signOut } = useSession()
  const reduced = useReducedMotionPref()
  const [place, setPlace] = useState<string | null>(null)
  /** The visitor has reached for the map: the tour and its hint step aside. */
  const [touched, setTouched] = useState(false)
  const open = useRef<HTMLAnchorElement>(null)
  const tour = useTour(!reduced && !touched && !place)

  useEffect(() => {
    window.scrollTo(0, 0)
    document.title = 'VORTEX · Telecom Network Intelligence'
  }, [])

  // Picking a governorate moves to its card, so Enter opens it.
  useEffect(() => {
    if (place) open.current?.focus({ preventScroll: true })
  }, [place])

  const arabic = i18n.language === 'ar'
  const regions: MapGovernorate[] = useMemo(() => {
    const byGovernorate = GOVERNORATES.map((g) => DELEGATIONS.filter((d) => d.governorateId === g.id))
    const most = Math.max(...byGovernorate.map((list) => list.length))
    return GOVERNORATES.map((g, i) => ({
      id: g.id,
      // Both scripts on every label, the reader's own first.
      title: arabic ? g.ar : g.name,
      secondary: arabic ? g.name : g.ar,
      detail: t('landing.delegations', { count: byGovernorate[i].length }),
      centre: project(g.center[0], g.center[1]),
      height: 0.1 + (byGovernorate[i].length / most) * 0.42,
      masts: byGovernorate[i].map((d) => project(d.center[0], d.center[1])),
    }))
  }, [arabic, t])
  const chosen = regions.find((r) => r.id === place)

  return (
    <div className="flex min-h-dvh flex-col bg-landing text-ink">
      <PublicHeader
        action={
          <Button asChild variant="secondary" className="hidden sm:inline-flex">
            <Link to={signedIn ? '/overview' : '/login'}>{signedIn ? t('auth.continue') : t('auth.submit')}</Link>
          </Button>
        }
      />

      <main className="grid lg:min-h-[min(calc(100svh-4rem),62rem)] lg:grid-cols-[minmax(0,min(48%,46rem))_minmax(0,1fr)]">
        <motion.div
          initial={reduced ? false : 'hidden'}
          animate="shown"
          variants={{ shown: { transition: { staggerChildren: 0.08 } } }}
          className="relative z-10 flex w-full max-w-[40rem] flex-col justify-center justify-self-center px-5 py-6 sm:px-10 lg:max-w-none lg:justify-self-stretch lg:py-10"
        >
          <motion.p variants={rise} className="flex items-center gap-2.5 font-mono text-2xs text-ink-3">
            <span className="h-0.5 w-8 bg-brand" aria-hidden />
            {t('landing.kicker')}
          </motion.p>
          <motion.h1 variants={rise} className="mt-3 text-[clamp(2.125rem,10.5vw,2.5rem)] leading-[1.03] font-extrabold text-balance text-ink [font-stretch:106%] sm:text-[3.5rem] lg:text-[clamp(2.75rem,4.4vw,4.75rem)]">
            {t('landing.titleLead')}{' '}
            <span className="relative inline-block">
              {t('landing.titleAccent')}
              <Underline className="absolute inset-x-0 -bottom-2 h-4 w-full text-brand" />
            </span>
          </motion.h1>
          <motion.p variants={rise} className="mt-5 max-w-lg text-lead leading-relaxed text-ink-2 sm:text-base xl:text-lg xl:leading-relaxed">
            {t('landing.lede')}
          </motion.p>

          <motion.div variants={rise} className="mt-7 flex flex-wrap items-center gap-x-4 gap-y-3">
            <Button asChild variant="primary" size="lg" className="h-12 w-full px-7 sm:w-auto">
              <Link to={signedIn ? '/overview' : '/login'}>
                {signedIn ? t('auth.continue') : t('auth.submit')}
                <ArrowRight className="rtl:rotate-180" />
              </Link>
            </Button>
            {signedIn ? (
              <Button size="lg" className="h-12 w-full sm:w-auto" onClick={signOut}>
                <LogOut className="rtl:-scale-x-100" />
                {t('profile.signOut')}
              </Button>
            ) : null}
          </motion.div>

          <motion.ol variants={rise} className="mt-9 grid gap-2 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
            {STEPS.map((step, i) => (
              <li key={step.key} className="grid">
                <Link
                  to={step.to}
                  className="group flex gap-3 border border-line bg-surface/70 p-3 transition duration-200 hover:-translate-y-0.5 hover:border-brand hover:bg-surface sm:block lg:flex xl:block"
                >
                  <span className="flex items-center justify-between gap-2">
                    <step.icon className="size-5 shrink-0 text-brand" aria-hidden />
                    <span className="hidden font-mono text-2xs text-ink-3 sm:inline lg:hidden xl:inline" aria-hidden>
                      0{i + 1}
                    </span>
                  </span>
                  <span className="min-w-0 flex-1 sm:mt-2 sm:block lg:mt-0 xl:mt-2">
                    <span className="flex items-center gap-1 text-sm font-semibold text-ink">
                      {t(`landing.steps.${step.key}.title`)}
                      <ArrowRight className="size-3.5 shrink-0 text-brand-ink opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 rtl:rotate-180" aria-hidden />
                    </span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-ink-3">{t(`landing.steps.${step.key}.text`)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </motion.ol>
        </motion.div>

        {/* The model takes the space the text does not need. */}
        <div className="relative flex flex-col">
          <div className="relative h-[460px] sm:h-[580px] lg:h-auto lg:flex-1" onPointerEnter={() => setTouched(true)} onPointerDown={() => setTouched(true)} onFocus={() => setTouched(true)}>
            <div className="survey-field pointer-events-none absolute inset-0 [mask-image:radial-gradient(closest-side,black_55%,transparent)]" aria-hidden />
            <TunisiaVisual regions={regions} selected={place ?? tour} onSelect={setPlace} className="absolute inset-0" />
            <p className={cn('pointer-events-none absolute start-[6%] top-[12%] hidden items-end gap-1 transition-opacity xl:flex', (touched || tour || place) && 'opacity-0')} aria-hidden>
              <span className="-rotate-3 font-hand text-2xl leading-none text-ink">{t('landing.pick')}</span>
              <Arrow className="h-9 w-12 translate-y-6 text-brand rtl:-scale-x-100" />
            </p>
          </div>
          <p className="px-5 pb-4 text-center font-mono text-2xs leading-relaxed text-ink-3 lg:px-6 lg:text-end">{t('landing.mapKey')}</p>

          {/* The chosen governorate. Fixed on small screens so it is never below the fold. */}
          <div aria-live="polite" className="fixed inset-x-3 bottom-3 z-30 empty:hidden sm:inset-x-auto sm:end-4 sm:w-80 lg:absolute lg:end-6 lg:bottom-14">
            {chosen && (
              <div className="border border-line-strong border-t-2 border-t-brand bg-surface p-4 shadow-pop" onKeyDown={(e) => e.key === 'Escape' && setPlace(null)}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xl font-bold text-ink">{chosen.title}</p>
                    <p className="text-xs text-ink-3">
                      <bdi>{chosen.secondary}</bdi> · {chosen.detail}
                    </p>
                  </div>
                  <Button variant="ghost" size="icon" className="-me-2 -mt-2 size-8" aria-label={t('common.close')} onClick={() => setPlace(null)}>
                    <X />
                  </Button>
                </div>
                <Button asChild variant="primary" size="lg" className="mt-3 w-full">
                  <Link ref={open} to={`/map/${chosen.id}`}>
                    {t('briefing.open', { gov: name(chosen.id) })}
                    <ArrowRight className="rtl:rotate-180" />
                  </Link>
                </Button>
              </div>
            )}
          </div>
        </div>
      </main>

      <LandingFooter />
    </div>
  )
}

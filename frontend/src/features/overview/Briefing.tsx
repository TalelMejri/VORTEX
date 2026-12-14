/** The day in two sentences, written for someone with thirty seconds. Every figure is a link. */
import { ArrowRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Arrow, Ring } from '@/components/shared/Sketch'
import { Button } from '@/components/ui/button'
import { useFormat } from '@/hooks/useFormat'
import { useGeoName } from '@/hooks/useGeoName'
import type { OverviewData } from '@/services'

const Circled = ({ children }: { children?: ReactNode }) => (
  <span className="relative inline-block whitespace-nowrap">
    {children}
    <Ring className="absolute -inset-x-3 -inset-y-1.5 h-[calc(100%+12px)] w-[calc(100%+24px)] text-brand" />
  </span>
)

const Figure = ({ to, children }: { to: string; children?: ReactNode }) => (
  <Link to={to} className="font-semibold text-ink underline decoration-brand decoration-2 underline-offset-4 hover:text-brand-ink">
    {children}
  </Link>
)

export function Briefing({ data }: { data: OverviewData }) {
  const { t } = useTranslation()
  const f = useFormat()
  const name = useGeoName()
  const { governorateId, sites, customers, cause } = data.decision
  const gov = name(governorateId)
  const mapHref = `/map/${governorateId}`

  return (
    <section aria-labelledby="briefing-title" className="relative pt-1 pb-2">
      <p className="flex flex-wrap items-center gap-x-3 border-b border-line pb-2 font-mono text-2xs text-ink-3">
        <span>{f.fullDate(data.asOf)}</span>
        <span aria-hidden>/</span>
        <span>{f.time(data.asOf)}</span>
        <span aria-hidden>/</span>
        <span>{t('briefing.kicker')}</span>
      </p>

      <h1 id="briefing-title" className="mt-5 max-w-4xl text-[30px] leading-[1.15] font-extrabold text-balance sm:text-[46px]">
        <Trans i18nKey={sites ? 'briefing.headline' : 'briefing.headlineExperience'} values={{ gov }} components={{ gov: <Circled /> }} />
      </h1>
      <p className="mt-4 max-w-3xl text-lead leading-relaxed text-ink-2 sm:text-[17px]">
        <Trans
          i18nKey={sites ? 'briefing.body' : 'briefing.bodyExperience'}
          values={{ sites: f.int(sites), customers: f.int(customers), risk: f.int(data.highRisk.value), cause: t(`briefing.cause.${cause}`) }}
          components={{ sites: <Figure to="/actions" />, customers: <Figure to={mapHref} />, risk: <Figure to="/churn" /> }}
        />
      </p>

      <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button asChild variant="primary" size="lg">
          <Link to={mapHref}>
            {t('briefing.open', { gov })}
            <ArrowRight className="rtl:rotate-180" />
          </Link>
        </Button>
        <span className="hidden items-start gap-1 ps-1 md:flex" aria-hidden>
          <Arrow className="h-9 w-11 -scale-x-100 text-brand rtl:scale-x-100" />
          <span className="-rotate-2 pt-3 font-hand text-xl leading-none text-ink-2">{t('briefing.note')}</span>
        </span>
      </div>
    </section>
  )
}

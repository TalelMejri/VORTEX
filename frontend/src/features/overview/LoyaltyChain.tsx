/**
 * The customer-experience story in four figures: network, experience, contacts, loyalty.
 * Each step is measured on the same customer base and links to the page that details it.
 */
import { ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useFormat } from '@/hooks/useFormat'
import type { OverviewData } from '@/services'

export function LoyaltyChain({ loyalty }: { loyalty: OverviewData['loyalty'] }) {
  const { t } = useTranslation()
  const f = useFormat()
  const ratio = loyalty.riskOthers > 0 ? loyalty.riskImpacted / loyalty.riskOthers : 0

  const steps = [
    { key: 'network', to: '/map', value: f.int(loyalty.sitesBelow), detail: {} },
    { key: 'experience', to: '/qoe', value: f.int(loyalty.impacted), detail: { share: f.percent0(loyalty.impacted / Math.max(1, loyalty.evaluated)) } },
    { key: 'contacts', to: '/typology', value: f.int(loyalty.contacted), detail: { share: f.percent0(loyalty.contacted / Math.max(1, loyalty.impacted)) } },
    { key: 'loyalty', to: '/churn', value: f.int(loyalty.atRisk), detail: {} },
  ] as const

  return (
    <section className="panel" aria-labelledby="loyalty-title">
      <header className="border-b-2 border-ink px-4 pt-3 pb-2.5">
        <h2 id="loyalty-title" className="text-xl font-extrabold">
          {t('loyalty.title')}
        </h2>
        <p className="text-xs text-ink-3">{t('loyalty.subtitle')}</p>
      </header>
      <ol className="grid gap-px bg-line sm:grid-cols-2 xl:grid-cols-4">
        {steps.map((step, i) => (
          <li key={step.key} className="relative bg-surface">
            <Link to={step.to} className="flex h-full flex-col gap-1 px-4 py-3.5 hover:bg-surface-2">
              <span className="font-mono text-2xs text-ink-3">{t(`loyalty.step.${step.key}`)}</span>
              <span className="font-display text-3xl font-extrabold">{step.value}</span>
              <span className="text-body text-ink-2">{t(`loyalty.meaning.${step.key}`, step.detail)}</span>
            </Link>
            {i < steps.length - 1 && <ArrowRight className="pointer-events-none absolute end-2 top-4 size-4 text-brand rtl:rotate-180" aria-hidden />}
          </li>
        ))}
      </ol>
      <p className="border-t border-line px-4 py-3 text-body">
        <span className="font-semibold">{t('loyalty.ratio', { ratio: f.decimal(Math.round(ratio * 10) / 10), impacted: f.percent(loyalty.riskImpacted), others: f.percent(loyalty.riskOthers) })}</span>{' '}
        <span className="text-ink-3">{t('loyalty.caveat')}</span>
      </p>
    </section>
  )
}

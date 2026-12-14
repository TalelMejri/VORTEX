/** Quick customer view, shared by tables and the map. */
import { ArrowUpRight, Lightbulb } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { GaugeChart, CHURN_SEGMENTS, QOE_SEGMENTS } from '@/components/charts/GaugeChart'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { useCustomerProfile } from '@/hooks/queries'
import { NextContactReason } from './NextContact'
import { useFormat } from '@/hooks/useFormat'
import { useGeoName } from '@/hooks/useGeoName'
import { bandOf } from '@/contract/score'
import { CUSTOMER_PLAYBOOK } from '@/contract/reference'
import { ChurnHistory, RiskIndicators } from './customer-parts'
import { LoadError, LoadingState } from './states'
import { RiskBadge } from './StatusBadge'

export function CustomerDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { t } = useTranslation()
  const f = useFormat()
  const name = useGeoName()
  const { data, isError, refetch } = useCustomerProfile(id)
  const c = data?.customer

  return (
    <Sheet open={id != null} onOpenChange={(open) => !open && onClose()} title={id ?? ''} description={c ? `${t(`product.${c.product}`)} · ${c.offer}` : undefined}>
      {isError ? (
        <LoadError onRetry={() => void refetch()} className="m-5" />
      ) : !c || !data ? (
        <LoadingState className="p-5" />
      ) : (
        <div className="grid gap-5 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <RiskBadge risk={c.risk} />
            <span className="text-xs text-ink-3">
              {t('customer.tenureMonths', { count: c.tenureMonths })} · {name(c.governorateId)} · <span className="font-mono">{c.siteId}</span>
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="panel p-3">
              <GaugeChart
                label={t('customer.churnScore')}
                value={c.churnProbability * 100}
                segments={CHURN_SEGMENTS}
                display={f.risk(c.churnProbability)}
                caption={t('customer.churnScore')}
              />
            </div>
            <div className="panel p-3">
              <GaugeChart label={t('customer.qoeScore')} value={c.qoe} segments={QOE_SEGMENTS} display={c.qoe == null ? '—' : f.int(c.qoe)} caption={t(`band.${bandOf(c.qoe)}`)} />
            </div>
          </div>
          <section>
            <h3 className="eyebrow mb-2">{t('customer.activity')}</h3>
            <ChurnHistory customer={c} />
          </section>
          <section>
            <h3 className="eyebrow mb-2">{t('customer.riskIndicators')}</h3>
            <RiskIndicators customer={c} contacts={data.contacts.length} />
          </section>
          <section className="rounded-md border border-line p-3">
            <NextContactReason next={data.nextContact} compact />
          </section>
          <section className="flex gap-3 rounded-md border border-brand/40 bg-brand-soft p-3">
            <Lightbulb className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
            <div>
              <h3 className="text-xs font-semibold">{t('customer.recommended')}</h3>
              <p className="text-body">{t(`playbook.${CUSTOMER_PLAYBOOK[c.reason]}`)}</p>
            </div>
          </section>
          <Button asChild variant="primary">
            <Link to={`/customers/${c.id}`} onClick={onClose}>
              {t('customer.open360')}
              <ArrowUpRight className="rtl:-scale-x-100" />
            </Link>
          </Button>
        </div>
      )}
    </Sheet>
  )
}

/** Layer switches, filters and legends for the network map. */
import { Activity, Gauge, RadioTower, Siren, TrendingDown } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Switch } from '@/components/ui/controls'
import { Select } from '@/components/ui/menu'
import type { MapLayers } from '@/components/maps/TunisiaMap'
import { useGeoName } from '@/hooks/useGeoName'
import { SEVERITY_VAR, SHARE_VAR } from '@/lib/palette'
import { SHARE_BANDS } from '@/contract/score'
import { DELEGATIONS, GOVERNORATES } from '@/contract/reference'
import type { NetworkFilters } from '@/services'
import { offerTypeSchema, productSchema, segmentSchema, severitySchema, technologySchema, usageSchema, type Severity } from '@/contract/schemas'

const LAYERS = [
  { key: 'health', icon: RadioTower },
  { key: 'qoe', icon: Gauge },
  { key: 'churn', icon: TrendingDown },
  { key: 'incidents', icon: Siren },
  { key: 'degradation', icon: Activity },
] as const

export interface MapFilters extends Required<NetworkFilters> {
  severity: Severity | 'all'
}

export const DEFAULT_FILTERS: MapFilters = { product: 'all', offerType: 'all', segment: 'all', usage: 'all', technology: 'all', severity: 'all' }

function Legend({ title, items }: { title: string; items: { color: string; label: string; shape?: 'dot' | 'square' | 'ring' | 'diamond' }[] }) {
  return (
    <div>
      <p className="mb-1.5 text-2xs font-semibold text-ink-2">{title}</p>
      <ul className="grid gap-1">
        {items.map((i) => (
          <li key={i.label} className="flex items-center gap-2 text-2xs text-ink-2">
            <span
              aria-hidden
              className={`size-2.5 shrink-0 ${i.shape === 'square' ? 'rounded-[2px]' : i.shape === 'diamond' ? 'rotate-45' : 'rounded-full'}`}
              style={i.shape === 'ring' ? { border: `2px solid ${i.color}`, background: `color-mix(in srgb, ${i.color} 30%, transparent)` } : { background: i.color }}
            />
            {i.label}
          </li>
        ))}
      </ul>
    </div>
  )
}

export function MapControls({
  layers,
  onLayers,
  filters,
  onFilters,
  gov,
  delegation,
  onZone,
}: {
  layers: MapLayers
  onLayers: (layers: MapLayers) => void
  filters: MapFilters
  onFilters: (filters: MapFilters) => void
  gov?: string
  delegation?: string
  onZone: (gov?: string, delegation?: string) => void
}) {
  const { t } = useTranslation()
  const name = useGeoName()
  const set = <K extends keyof MapFilters>(key: K, value: MapFilters[K]) => onFilters({ ...filters, [key]: value })
  const all = (label: string) => ({ value: 'all', label: t('filter.all', { label }) })

  const select = <K extends keyof MapFilters>(key: K, values: readonly string[], text: (v: string) => string) => (
    <Select
      label={t(`filter.${key}`)}
      value={filters[key]}
      onChange={(v) => set(key, v as MapFilters[K])}
      options={[all(t(`filter.${key}`)), ...values.map((v) => ({ value: v, label: text(v) }))]}
      className="w-full"
    />
  )

  return (
    <div className="grid content-start gap-4 p-3">
      <fieldset>
        <legend className="eyebrow mb-1.5">{t('map.layers')}</legend>
        <ul className="grid gap-0.5">
          {LAYERS.map(({ key, icon: Icon }) => (
            <li key={key} className="flex items-center gap-2.5 rounded-sm px-1 py-1.5">
              <Icon className="size-4 text-ink-3" aria-hidden />
              <span className="flex-1 text-body">{t(`map.layer.${key}`)}</span>
              <Switch label={t(`map.layer.${key}`)} checked={layers[key]} onChange={(v) => onLayers({ ...layers, [key]: v })} />
            </li>
          ))}
        </ul>
      </fieldset>

      <fieldset className="grid gap-1.5">
        <legend className="eyebrow mb-1.5">{t('map.filters')}</legend>
        <Select
          label={t('geo.governorate')}
          value={gov ?? 'all'}
          onChange={(v) => onZone(v === 'all' ? undefined : v)}
          options={[all(t('geo.governorate')), ...GOVERNORATES.map((g) => ({ value: g.id, label: name(g.id) })).sort((a, b) => a.label.localeCompare(b.label))]}
          className="w-full"
        />
        {gov && (
          <Select
            label={t('geo.delegation')}
            value={delegation ?? 'all'}
            onChange={(v) => onZone(gov, v === 'all' ? undefined : v)}
            options={[all(t('geo.delegation')), ...DELEGATIONS.filter((d) => d.governorateId === gov).map((d) => ({ value: d.id, label: name(d.id) })).sort((a, b) => a.label.localeCompare(b.label))]}
            className="w-full"
          />
        )}
        {select('technology', technologySchema.options, (v) => v)}
        {select('severity', severitySchema.options, (v) => t(`severity.${v}`))}
        {select('product', productSchema.options, (v) => t(`product.${v}`))}
        {select('offerType', offerTypeSchema.options, (v) => t(`offerType.${v}`))}
        {select('segment', segmentSchema.options, (v) => t(`segment.${v}`))}
        {select('usage', usageSchema.options, (v) => t(`usage.${v}`))}
        <button type="button" className="justify-self-start text-xs font-semibold text-brand-ink hover:underline" onClick={() => onFilters(DEFAULT_FILTERS)}>
          {t('filter.reset')}
        </button>
      </fieldset>

      <div className="grid gap-3 border-t border-line pt-3">
        <p className="eyebrow">{t('map.legend')}</p>
        {layers.health && (
          <Legend
            title={t('map.layer.health')}
            items={[
              { color: 'var(--band-good)', label: t('map.healthy') },
              { color: 'var(--band-degraded)', label: t('map.degraded') },
              { color: 'var(--band-severe)', label: t('map.severe') },
              { color: 'var(--band-critical)', label: t('map.critical') },
            ]}
          />
        )}
        {layers.qoe && (
          <Legend
            title={t('map.shareUnder65')}
            items={[...SHARE_BANDS, 'na' as const].map((b) => ({ color: SHARE_VAR[b], label: t(`shareBand.${b}`), shape: 'square' as const }))}
          />
        )}
        {layers.churn && <Legend title={t('map.layer.churn')} items={[{ color: 'var(--chart-4)', label: t('map.churnLegend'), shape: 'ring' }]} />}
        {layers.incidents && (
          <div className="grid gap-1.5">
            <Legend
              title={t('map.openIncidents')}
              items={(['critical', 'major', 'minor'] as const).map((s) => ({
                color: SEVERITY_VAR[s],
                label: t(`severity.${s}`),
                shape: 'diamond' as const,
              }))}
            />
            {layers.health && <p className="text-2xs text-ink-3">{t('map.incidentBadge')}</p>}
          </div>
        )}
        {layers.degradation && (
          <div>
            <p className="mb-1.5 text-2xs font-semibold text-ink-2">{t('map.layer.degradation')}</p>
            <div className="h-2 rounded-full" style={{ background: 'linear-gradient(to right, rgba(255,179,71,0.35), #ff8a1f, #e5484d, #b4256e)' }} aria-hidden />
            <p className="mt-1 flex justify-between text-2xs text-ink-3">
              <span>{t('map.low')}</span>
              <span>{t('map.high')}</span>
            </p>
          </div>
        )}
      </div>
    </div>
  )
}

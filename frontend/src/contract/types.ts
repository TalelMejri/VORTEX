/** What each API call returns, and the services the frontend calls. */
import type { Cause, Contact, Customer, Incident, KpiId, OfferType, Product, Segment, Site, Technology, Usage } from './schemas'
import type { Band } from './score'

export interface CustomerFilters {
  product?: Product | 'all'
  offerType?: OfferType | 'all'
  segment?: Segment | 'all'
  usage?: Usage | 'all'
}

export interface NetworkFilters extends CustomerFilters {
  technology?: Technology | 'all'
}

export type ScopeLevel = 'national' | 'governorate' | 'delegation' | 'site'

export interface Scope {
  level: ScopeLevel
  id: string
}

export interface SiteView extends Site {
  customers: number
  evaluated: number
  under65: number
  highRisk: number
  avgQoe: number | null
  /** Curative priority P = N x G x (1 + Rec). */
  priority: number
}

export interface DegradedKpi {
  id: KpiId
  /** Average value across the affected sites. */
  value: number
  sites: number
  severity: 'degraded' | 'bad'
}

export interface ScopeStats {
  level: ScopeLevel
  id: string
  customers: number
  evaluated: number
  avgQoe: number | null
  under65: number
  shareUnder65: number | null
  bands: Record<Band, number>
  highRisk: number
  mediumRisk: number
  lowRisk: number
  highRiskShare: number
  meanChurn: number
  sites: number
  sitesAtRisk: number
  health: number | null
  degradation: number
  openIncidents: number
  techMix: Record<Technology, number>
  impactedByUsage: Record<Usage, number>
  degradedKpis: DegradedKpi[]
  cause: Cause
  recurrenceWeeks: number
  worstSites: SiteView[]
  recentIncidents: Incident[]
}

export interface NetworkService {
  getSites(filters: NetworkFilters): Promise<SiteView[]>
  getRegions(level: 'governorate' | 'delegation', parentId: string | null, filters: NetworkFilters): Promise<ScopeStats[]>
  getScope(scope: Scope, filters: NetworkFilters): Promise<ScopeStats>
  getIncidents(): Promise<Incident[]>
}

export interface CustomerProfile {
  customer: Customer
  contacts: Contact[]
  site: SiteView
  incidents: Incident[]
  /** Monthly data usage in GB, January to September. */
  activity: number[]
  nextContact: NextContact | null
}

/** The contact reason the data points to for a customer, with the counts behind it. */
export interface NextContact {
  code: string
  /** own = this customer’s recorded contacts; group = customers with the same product and home-site condition. */
  basis: 'own' | 'group'
  matches: number
  total: number
  /** The same rule tried on each customer’s latest recorded contact, with that contact hidden. */
  test: { tested: number; hitRate: number; baseline: number }
}

export interface CustomerService {
  list(scope?: Scope, filters?: NetworkFilters): Promise<Customer[]>
  getProfile(id: string): Promise<CustomerProfile | null>
  search(query: string, limit?: number): Promise<Customer[]>
}

export interface Breakdown {
  key: string
  count: number
  high: number
  medium: number
  low: number
  meanProbability: number
}

export interface ChurnOverview {
  total: number
  high: number
  medium: number
  low: number
  meanProbability: number
  distribution: { from: number; to: number; mobile: number; maxbox: number }[]
  byProduct: Breakdown[]
  byOffer: Breakdown[]
  byTenure: Breakdown[]
  byGovernorate: Breakdown[]
  /** Observed share of lines inactive or boxes suspended, month by month. */
  monthly: { month: number; mobile: number; maxbox: number }[]
}

export interface ChurnService {
  getOverview(): Promise<ChurnOverview>
}

export interface TypologyOverview {
  total: number
  byFamily: { family: Contact['family']; count: number }[]
  topCodes: { code: string; family: Contact['family']; count: number }[]
  monthly: { month: string; technical: number; commercial: number; cancellation: number }[]
  byProduct: { product: Product; technical: number; commercial: number; cancellation: number }[]
  byGovernorate: { governorateId: string; technical: number; commercial: number; cancellation: number }[]
}

export interface TypologyService {
  getOverview(): Promise<TypologyOverview>
  listContacts(): Promise<Contact[]>
}

/** How much one T3 component counts, nationally and for customers below the action threshold. */
export interface ComponentStat {
  id: string
  weight: number
  national: number
  impacted: number
  pointsLost: number
}

export interface QoeOverview {
  average: number
  evaluated: number
  notEvaluated: number
  bands: Record<Band, number>
  histogram: { from: number; to: number; count: number }[]
  byProduct: { product: Product; average: number; shareUnder65: number }[]
  byGovernorate: { governorateId: string; average: number; shareUnder65: number }[]
  /** Share of each experience class that is in the high churn-risk group. */
  churnByBand: { band: Band; churnRate: number; count: number }[]
  components: ComponentStat[]
}

export interface QoeService {
  getOverview(): Promise<QoeOverview>
}

export interface Trend {
  value: number
  /** The earlier figure the variation is measured against. */
  previous: number
  /** Relative variation, as a ratio. */
  change: number
  /** Empty when there is nothing earlier to compare with. */
  series: number[]
}

export interface OverviewData {
  /** Network, experience, contacts and churn risk, measured on the same customer base. */
  loyalty: {
    sitesBelow: number
    evaluated: number
    impacted: number
    contacted: number
    atRisk: number
    riskImpacted: number
    riskOthers: number
  }
  asOf: string
  customers: Trend
  highRisk: Trend
  avgQoe: Trend
  health: Trend
  incidents: Trend
  sitesAtRisk: Trend
  history: { date: string; health: number; incidents: number }[]
  churnMonthly: ChurnOverview['monthly']
  histogram: QoeOverview['histogram']
  segments: { segment: Segment; bands: Record<Band, number> }[]
  incidentLog: { start: string; severity: Incident['severity'] }[]
  governorates: ScopeStats[]
  decision: { governorateId: string; sites: number; customers: number; cause: Cause }
}

export interface OverviewService {
  get(): Promise<OverviewData>
}

export type MetricFormat = 'integer' | 'percent' | 'score' | 'decimal' | 'points' | 'risk'

export interface Recommendation {
  id: string
  kind: 'customer' | 'site' | 'segment'
  rank: number
  level: 'p1' | 'p2' | 'p3'
  priority: number
  token: string
  href: string
  /** Entity context used for the card subtitle. */
  governorateId: string
  detail: { product?: Product; offerType?: OfferType }
  metric: { key: string; value: number; format: MetricFormat }
  reason: { key: string; params: Record<string, number | string> }
  action: string
  factors: Record<string, number>
}

export interface ActionService {
  getRecommendations(): Promise<Recommendation[]>
}

export const INSIGHT_IDS = ['churnGovernorates', 'sitesAttention', 'qoeDrivers', 'priorityCustomers', 'mobileVsMaxbox'] as const
export type InsightId = (typeof INSIGHT_IDS)[number]

export interface InsightAnswer {
  id: InsightId
  params: Record<string, number | string>
  metrics: { key: string; value: number; format: MetricFormat }[]
  table: { label: string; labelType: 'governorate' | 'site' | 'component' | 'token' | 'product'; value: number; format: MetricFormat; href: string }[]
  sources: { dataset: string; rows: number }[]
  href: string
}

export interface InsightService {
  answer(id: InsightId): Promise<InsightAnswer>
}

export interface NotificationItem {
  id: string
  type: 'incident' | 'churn'
  tone: 'critical' | 'warning' | 'info'
  params: Record<string, string | number>
  at: string
  href: string
}

export interface NotificationService {
  list(): Promise<NotificationItem[]>
}

export interface Services {
  network: NetworkService
  customer: CustomerService
  churn: ChurnService
  typology: TypologyService
  qoe: QoeService
  overview: OverviewService
  actions: ActionService
  insights: InsightService
  notifications: NotificationService
}

/** What the server says about the data it loaded. */
export interface Reference {
  asOf: string
  shown: number
  population: number
  /** Results that are not loaded; their figures are placeholders. */
  placeholders: string[]
  /** CRM typology code -> label, from the challenge files. */
  codes: Record<string, string>
  formula: { weights: Record<Product, Record<string, number>>; lambda: number; gamma: number } | null
}

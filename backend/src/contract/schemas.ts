/**
 * The data the API serves. This folder is the contract between the two halves and is identical in
 * backend/src/contract and frontend/src/contract (a frontend test fails when they differ).
 */
import { z } from 'zod'

export const technologySchema = z.enum(['2G', '3G', '4G', '5G'])
export const productSchema = z.enum(['mobile', 'maxbox'])
export const offerTypeSchema = z.enum(['prepaid', 'hybrid', 'postpaid'])
export const segmentSchema = z.enum(['consumer', 'pro', 'enterprise'])
export const usageSchema = z.enum(['voice', 'data', 'mixed'])
export const riskSchema = z.enum(['high', 'medium', 'low'])
export const valueSchema = z.enum(['high', 'medium', 'low'])
export const severitySchema = z.enum(['critical', 'major', 'minor'])
export const familySchema = z.enum(['technical', 'commercial', 'cancellation'])
export const causeSchema = z.enum(['congestion', 'availability', 'coverage', 'interference', 'none'])
export const kpiIdSchema = z.enum(['availability', 'setupSuccess', 'dropRate', 'prbLoad', 'dlThroughput', 'ulThroughput', 'cqi', 'interference', 'dlDelay'])
export const customerReasonSchema = z.enum(['lowQoe', 'isolatedQoe', 'pastChurn', 'repeatContact', 'newCustomer', 'riskScore', 'stable'])

const lngLat = z.tuple([z.number(), z.number()])

export const siteStateSchema = z.object({
  health: z.number().min(0).max(100),
  degradation: z.number().min(0).max(1),
  openIncidents: z.number().int().min(0),
})

export const siteSchema = z.object({
  id: z.string(),
  governorateId: z.string(),
  delegationId: z.string(),
  position: lngLat,
  technologies: z.array(technologySchema).min(1),
  /** Only the indicators the network files actually provide. */
  kpis: z.partialRecord(kpiIdSchema, z.number()),
  cause: causeSchema,
  weeksDegraded: z.number().int().min(0).max(4),
  state: siteStateSchema,
})

export const customerSchema = z.object({
  id: z.string(),
  product: productSchema,
  offerType: offerTypeSchema,
  offer: z.string(),
  segment: segmentSchema,
  usage: usageSchema,
  value: valueSchema,
  tenureMonths: z.number().int().min(1),
  siteId: z.string(),
  governorateId: z.string(),
  delegationId: z.string(),
  /** T3 experience score; null = not scored. */
  qoe: z.number().min(0).max(100).nullable(),
  /** T3 component notes (0 to 100) behind the score. */
  components: z.record(z.string(), z.number()).optional(),
  /** T1 churn score as a rank from 0 to 1. It orders customers; it is not a probability. */
  churnProbability: z.number().min(0).max(1),
  risk: riskSchema,
  /** Month indexes (0 = January 2026) in which the line was inactive or the box suspended. */
  churnedMonths: z.array(z.number().int().min(0).max(8)),
  /** The main reason to act for this customer, and its rank among all of them. */
  reason: customerReasonSchema,
  priority: z.number(),
})

export const contactSchema = z.object({
  id: z.string(),
  customerId: z.string(),
  siteId: z.string(),
  governorateId: z.string(),
  product: productSchema,
  date: z.string(),
  code: z.string(),
  family: familySchema,
  /** True when the code is the T2 model's prediction rather than the CRM's record. */
  predicted: z.boolean(),
  context: causeSchema,
})

export const incidentSchema = z.object({
  id: z.string(),
  siteIds: z.array(z.string()).min(1),
  governorateId: z.string(),
  delegationId: z.string(),
  type: z.enum(['site', 'service']),
  severity: severitySchema,
  cause: z.enum(['power', 'radio', 'transmission', 'software', 'environment']),
  technologies: z.array(technologySchema),
  start: z.string(),
  durationMinutes: z.number().int().positive(),
  status: z.enum(['open', 'resolved']),
  crisis: z.enum(['none', 'yellow', 'red']),
})

export type Technology = z.infer<typeof technologySchema>
export type Product = z.infer<typeof productSchema>
export type OfferType = z.infer<typeof offerTypeSchema>
export type Segment = z.infer<typeof segmentSchema>
export type Usage = z.infer<typeof usageSchema>
export type Risk = z.infer<typeof riskSchema>
export type Severity = z.infer<typeof severitySchema>
export type Family = z.infer<typeof familySchema>
export type Cause = z.infer<typeof causeSchema>
export type KpiId = z.infer<typeof kpiIdSchema>
export type CustomerReason = z.infer<typeof customerReasonSchema>
export type Site = z.infer<typeof siteSchema>
export type SiteState = z.infer<typeof siteStateSchema>
export type Customer = z.infer<typeof customerSchema>
export type Contact = z.infer<typeof contactSchema>
export type Incident = z.infer<typeof incidentSchema>

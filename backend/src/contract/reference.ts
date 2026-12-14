/** Names and fixed rules both halves need: places, playbooks, and the clock of the data. */
import type { Cause, CustomerReason, Family } from './schemas'

export { DELEGATIONS, GOVERNORATES, delegationById, governorateById, type Delegation, type Governorate } from './geo'

export const familyOf = (code: string): Family => (code.startsWith('RET') ? 'technical' : code.startsWith('REC') ? 'commercial' : 'cancellation')

/** The next step that goes with each situation. */
export const SITE_PLAYBOOK: Record<Cause, string> = {
  congestion: 'addCapacity',
  availability: 'restorePower',
  coverage: 'optimiseCoverage',
  interference: 'huntInterference',
  none: 'monitor',
}

export const CUSTOMER_PLAYBOOK: Record<CustomerReason, string> = {
  lowQoe: 'technicalCallback',
  isolatedQoe: 'indoorCheck',
  pastChurn: 'retentionCall',
  repeatContact: 'caseOwner',
  newCustomer: 'onboardingCall',
  riskScore: 'proactiveOffer',
  stable: 'monitor',
}

export type SegmentReason = 'experience' | 'churn'

export const SEGMENT_PLAYBOOK: Record<SegmentReason, string> = {
  experience: 'serviceGesture',
  churn: 'retentionCampaign',
}

/** Churn history runs from January to September 2026; October is the month the model predicts. */
export const OBSERVED_MONTHS = 9

export const HOUR = 3_600_000
export const DAY = 24 * HOUR

/** "Now" for this data: the day after the last day it covers. The server's reference data sets it. */
export let NOW = Date.UTC(2026, 11, 11)
export const setNow = (iso: string) => {
  NOW = Date.parse(iso)
}

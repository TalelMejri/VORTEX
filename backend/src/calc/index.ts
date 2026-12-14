import type { Services } from '../contract/types'
import { churnService, customerService, qoeService, typologyService } from './customers'
import { actionService, insightService, notificationService, overviewService } from './decisions'
import { networkService } from './network'

export const services: Services = {
  network: networkService,
  customer: customerService,
  churn: churnService,
  typology: typologyService,
  qoe: qoeService,
  overview: overviewService,
  actions: actionService,
  insights: insightService,
  notifications: notificationService,
}

import type { Services } from '@/contract/types'
import { useSession } from '@/stores/session'

export const api = async <T>(path: string, body?: unknown, method = body === undefined ? 'GET' : 'POST'): Promise<T> => {
  const response = await fetch(path, { method, credentials: 'same-origin', headers: body === undefined ? undefined : { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
  // The session expired: go back to the sign-in page.
  if (response.status === 401 && path !== '/api/login' && path !== '/api/session') useSession.getState().expire()
  if (!response.ok) {
    // An unread body would keep the request open.
    await response.text()
    throw new Error(String(response.status))
  }
  return (await response.json()) as T
}

const bind = <S extends object>(service: string, methods: (keyof S & string)[]) =>
  Object.fromEntries(methods.map((method) => [method, (...args: unknown[]) => api('/api/rpc', { service, method, args })])) as unknown as S

export const services: Services = {
  network: bind<Services['network']>('network', ['getSites', 'getRegions', 'getScope', 'getIncidents']),
  customer: bind<Services['customer']>('customer', ['list', 'getProfile', 'search']),
  churn: bind<Services['churn']>('churn', ['getOverview']),
  typology: bind<Services['typology']>('typology', ['getOverview', 'listContacts']),
  qoe: bind<Services['qoe']>('qoe', ['getOverview']),
  overview: bind<Services['overview']>('overview', ['get']),
  actions: bind<Services['actions']>('actions', ['getRecommendations']),
  insights: bind<Services['insights']>('insights', ['answer']),
  notifications: bind<Services['notifications']>('notifications', ['list']),
}

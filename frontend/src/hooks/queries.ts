/** TanStack Query bindings. Components read data only through these hooks. */
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { services, type InsightId, type NetworkFilters, type Scope } from '@/services'

export const useOverview = () => useQuery({ queryKey: ['overview'], queryFn: services.overview.get })

export const useSites = (filters: NetworkFilters) => useQuery({ queryKey: ['sites', filters], queryFn: () => services.network.getSites(filters), placeholderData: keepPreviousData })

export const useRegions = (level: 'governorate' | 'delegation', parentId: string | null, filters: NetworkFilters) =>
  useQuery({ queryKey: ['regions', level, parentId, filters], queryFn: () => services.network.getRegions(level, parentId, filters), placeholderData: keepPreviousData })

export const useScope = (scope: Scope | null, filters: NetworkFilters) =>
  useQuery({ queryKey: ['scope', scope, filters], queryFn: () => services.network.getScope(scope!, filters), enabled: scope != null, placeholderData: keepPreviousData })

export const useIncidents = () => useQuery({ queryKey: ['incidents'], queryFn: services.network.getIncidents })

export const useCustomers = (scope?: Scope, filters?: NetworkFilters) => useQuery({ queryKey: ['customers', scope, filters], queryFn: () => services.customer.list(scope, filters) })

export const useCustomerProfile = (id: string | null) => useQuery({ queryKey: ['customer', id], queryFn: () => services.customer.getProfile(id!), enabled: id != null })

export const useCustomerSearch = (query: string) =>
  useQuery({ queryKey: ['customer-search', query], queryFn: () => services.customer.search(query), enabled: query.trim().length > 0, placeholderData: keepPreviousData })

export const useChurn = () => useQuery({ queryKey: ['churn'], queryFn: services.churn.getOverview })
export const useTypology = () => useQuery({ queryKey: ['typology'], queryFn: services.typology.getOverview })
export const useContacts = () => useQuery({ queryKey: ['contacts'], queryFn: services.typology.listContacts })
export const useQoe = () => useQuery({ queryKey: ['qoe'], queryFn: services.qoe.getOverview })
export const useRecommendations = () => useQuery({ queryKey: ['recommendations'], queryFn: services.actions.getRecommendations })
export const useInsight = (id: InsightId) => useQuery({ queryKey: ['insight', id], queryFn: () => services.insights.answer(id) })
export const useNotifications = () => useQuery({ queryKey: ['notifications'], queryFn: services.notifications.list })

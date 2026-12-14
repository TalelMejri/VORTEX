import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { delegationById, governorateById } from '@/contract/reference'

/** Localised name of a governorate or delegation id (Arabic script in Arabic, Latin otherwise). */
export const useGeoName = () => {
  const { i18n } = useTranslation()
  const arabic = i18n.language === 'ar'
  return useCallback(
    (id: string) => {
      const place = governorateById.get(id) ?? delegationById.get(id)
      return place ? (arabic ? place.ar : place.name) : id
    },
    [arabic],
  )
}

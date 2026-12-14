/** The bundled governorate and delegation outlines, shared by the 2D map and the 3D landing map. */
import { useQuery } from '@tanstack/react-query'
import type { FeatureCollection } from 'geojson'

export const useBoundaries = () =>
  useQuery({
    queryKey: ['boundaries'],
    queryFn: async () => {
      const load = async (url: string) => {
        const response = await fetch(url)
        if (!response.ok) throw new Error(`${url}: ${response.status}`)
        return (await response.json()) as FeatureCollection
      }
      const [governorates, delegations] = await Promise.all([load('/geo/governorates.json'), load('/geo/delegations.json')])
      return { governorates, delegations }
    },
  })

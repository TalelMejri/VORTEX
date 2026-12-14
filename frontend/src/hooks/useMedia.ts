import { useSyncExternalStore } from 'react'
import { usePrefs } from '@/stores/prefs'

export const useMediaQuery = (query: string) =>
  useSyncExternalStore(
    (notify) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', notify)
      return () => list.removeEventListener('change', notify)
    },
    () => window.matchMedia(query).matches,
  )

export const useReducedMotionPref = () => {
  const system = useMediaQuery('(prefers-reduced-motion: reduce)')
  const chosen = usePrefs((s) => s.reduceMotion)
  return system || chosen
}

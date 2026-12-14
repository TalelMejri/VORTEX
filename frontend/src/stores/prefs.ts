import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import i18n, { type Language } from '@/lib/i18n'

export type ThemeSetting = 'dark' | 'light' | 'system'
export type Theme = 'dark' | 'light'
export const WORKSPACES = ['national', 'care', 'network', 'marketing'] as const
export type Workspace = (typeof WORKSPACES)[number]

interface Prefs {
  theme: ThemeSetting
  language: Language | null
  sidebarCollapsed: boolean
  reduceMotion: boolean
  workspace: Workspace
  resolvedTheme: Theme
  setTheme: (theme: ThemeSetting) => void
  setLanguage: (language: Language) => void
  toggleSidebar: () => void
  setReduceMotion: (value: boolean) => void
  setWorkspace: (id: Workspace) => void
}

const systemTheme = (): Theme => (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
const resolve = (theme: ThemeSetting): Theme => (theme === 'system' ? systemTheme() : theme)

const applyTheme = (theme: Theme, animate: boolean) => {
  const root = document.documentElement
  if (animate) {
    root.classList.add('theme-transition')
    window.setTimeout(() => root.classList.remove('theme-transition'), 300)
  }
  root.classList.toggle('dark', theme === 'dark')
  root.style.colorScheme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0C111C' : '#FFFFFF')
}

const applyLanguage = (language: Language) => {
  document.documentElement.lang = language
  document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr'
  void i18n.changeLanguage(language)
}

export const usePrefs = create<Prefs>()(
  persist(
    (set) => ({
      theme: 'dark',
      language: null,
      sidebarCollapsed: false,
      reduceMotion: false,
      workspace: 'national',
      resolvedTheme: document.documentElement.classList.contains('dark') ? 'dark' : 'light',
      setTheme: (theme) => {
        const resolvedTheme = resolve(theme)
        applyTheme(resolvedTheme, true)
        set({ theme, resolvedTheme })
      },
      setLanguage: (language) => {
        applyLanguage(language)
        set({ language })
      },
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      setReduceMotion: (reduceMotion) => {
        document.documentElement.classList.toggle('reduce-motion', reduceMotion)
        set({ reduceMotion })
      },
      setWorkspace: (workspace) => set({ workspace }),
    }),
    {
      name: 'vortex-prefs',
      partialize: ({ theme, language, sidebarCollapsed, reduceMotion, workspace }) => ({ theme, language, sidebarCollapsed, reduceMotion, workspace }),
      onRehydrateStorage: () => (state) => {
        if (!state) return
        document.documentElement.classList.toggle('reduce-motion', state.reduceMotion)
      },
    },
  ),
)

window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
  if (usePrefs.getState().theme !== 'system') return
  const resolvedTheme = systemTheme()
  applyTheme(resolvedTheme, true)
  usePrefs.setState({ resolvedTheme })
})

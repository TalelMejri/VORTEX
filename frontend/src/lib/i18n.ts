import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import ar from '@/locales/ar/translation.json'
import en from '@/locales/en/translation.json'
import fr from '@/locales/fr/translation.json'

export const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'fr', label: 'Français' },
  { code: 'ar', label: 'العربية' },
] as const

export type Language = (typeof LANGUAGES)[number]['code']

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, fr: { translation: fr }, ar: { translation: ar } },
  lng: document.documentElement.lang || 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  saveMissing: true,
  showSupportNotice: false,
  missingKeyHandler: (_lngs, _ns, key) => console.error(`Missing translation: ${key}`),
})

export default i18n

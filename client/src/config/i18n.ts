import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

// Import translation files
import enCommon from '@/locales/en/common.json';
import hiCommon from '@/locales/hi/common.json';
import bnCommon from '@/locales/bn/common.json';
import teCommon from '@/locales/te/common.json';
import mrCommon from '@/locales/mr/common.json';
import taCommon from '@/locales/ta/common.json';
import guCommon from '@/locales/gu/common.json';
import urCommon from '@/locales/ur/common.json';
import knCommon from '@/locales/kn/common.json';
import mlCommon from '@/locales/ml/common.json';
import paCommon from '@/locales/pa/common.json';

// Language resources
const resources = {
  en: { common: enCommon },
  hi: { common: hiCommon },
  bn: { common: bnCommon },
  te: { common: teCommon },
  mr: { common: mrCommon },
  ta: { common: taCommon },
  gu: { common: guCommon },
  ur: { common: urCommon },
  kn: { common: knCommon },
  ml: { common: mlCommon },
  pa: { common: paCommon },
};

// RTL languages
const rtlLanguages = ['ur'];

i18n
  .use(initReactI18next)
  .init({
    resources,
    lng: localStorage.getItem('language') || 'en',
    fallbackLng: 'en',
    defaultNS: 'common',
    ns: ['common'],
    
    interpolation: {
      escapeValue: false, // React already escapes
    },
    
    react: {
      useSuspense: false,
    },
  });

// Set document direction based on language
i18n.on('languageChanged', (lng) => {
  document.documentElement.dir = rtlLanguages.includes(lng) ? 'rtl' : 'ltr';
  document.documentElement.lang = lng;
  localStorage.setItem('language', lng);
});

export default i18n;

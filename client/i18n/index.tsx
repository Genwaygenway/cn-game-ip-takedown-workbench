import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { PolicyCheckItem } from '../../shared/types';
import { UI_DE } from './locales/de';
import { UI_EN, type TranslationDict, type TranslationKeys } from './locales/en';
import { UI_ES } from './locales/es';
import { UI_FR } from './locales/fr';
import { UI_JA } from './locales/ja';
import { UI_KO } from './locales/ko';
import { UI_PT_BR } from './locales/pt-BR';
import { UI_RU } from './locales/ru';
import { UI_ZH_CN } from './locales/zh-CN';
import { UI_ZH_TW } from './locales/zh-TW';
import {
  detectInitialLocale,
  LOCALE_STORAGE_KEY,
  SUPPORTED_LOCALES,
  type Locale,
} from './types';

export { SUPPORTED_LOCALES, type Locale } from './types';
export type { TranslationKeys } from './locales/en';

const DICTIONARIES: Record<Locale, TranslationDict> = {
  en: UI_EN,
  'zh-CN': UI_ZH_CN,
  'zh-TW': UI_ZH_TW,
  ja: UI_JA,
  ko: UI_KO,
  es: UI_ES,
  de: UI_DE,
  fr: UI_FR,
  'pt-BR': UI_PT_BR,
  ru: UI_RU,
};

export type EnumGroup =
  | 'partyType'
  | 'receiptType'
  | 'category'
  | 'strategy'
  | 'verification'
  | 'operation'
  | 'procedure'
  | 'fact'
  | 'right'
  | 'evidence'
  | 'sensitivity'
  | 'submission'
  | 'platform'
  | 'observation'
  | 'template';

interface I18nContextValue {
  locale: Locale;
  setLocale: (next: Locale) => void;
  t: (key: TranslationKeys, vars?: Record<string, string | number>) => string;
  enumLabel: (group: EnumGroup, code: string) => string;
  policyLabel: (check: PolicyCheckItem) => string;
  policyMessage: (check: PolicyCheckItem) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => detectInitialLocale());

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('lang', next);
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore history errors
    }
  }, []);

  const dict = DICTIONARIES[locale] || UI_EN;

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = dict['app.title'];
  }, [locale, dict]);

  const t = useCallback(
    (key: TranslationKeys, vars?: Record<string, string | number>): string => {
      let text = dict[key] ?? UI_EN[key] ?? key;
      if (vars) {
        for (const [k, v] of Object.entries(vars)) {
          text = text.replaceAll(`{${k}}`, String(v));
        }
      }
      return text;
    },
    [dict]
  );

  const enumLabel = useCallback(
    (group: EnumGroup, code: string): string => {
      const key = `enum.${group}.${code}` as TranslationKeys;
      return dict[key] ?? UI_EN[key] ?? code;
    },
    [dict]
  );

  const policyLabel = useCallback(
    (check: PolicyCheckItem): string => {
      if (locale === 'zh-CN') return check.label;
      const key = `policy.label.${check.code}` as TranslationKeys;
      return dict[key] ?? UI_EN[key] ?? check.label;
    },
    [dict, locale]
  );

  const policyMessage = useCallback(
    (check: PolicyCheckItem): string => {
      if (locale === 'zh-CN') return check.message;
      const prefix = check.passed ? 'policy.pass.' : 'policy.fail.';
      const key = `${prefix}${check.code}` as TranslationKeys;
      return dict[key] ?? UI_EN[key] ?? check.message;
    },
    [dict, locale]
  );

  const value = useMemo(
    () => ({ locale, setLocale, t, enumLabel, policyLabel, policyMessage }),
    [locale, setLocale, t, enumLabel, policyLabel, policyMessage]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within I18nProvider');
  return ctx;
}

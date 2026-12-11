export type Locale =
  | 'en'
  | 'zh-CN'
  | 'zh-TW'
  | 'ja'
  | 'ko'
  | 'es'
  | 'de'
  | 'fr'
  | 'pt-BR'
  | 'ru';

export interface LocaleMeta {
  code: Locale;
  nativeName: string;
  englishName: string;
}

export const SUPPORTED_LOCALES: LocaleMeta[] = [
  { code: 'en', nativeName: 'English', englishName: 'English' },
  { code: 'zh-CN', nativeName: '简体中文', englishName: 'Simplified Chinese' },
  { code: 'zh-TW', nativeName: '繁體中文', englishName: 'Traditional Chinese' },
  { code: 'ja', nativeName: '日本語', englishName: 'Japanese' },
  { code: 'ko', nativeName: '한국어', englishName: 'Korean' },
  { code: 'es', nativeName: 'Español', englishName: 'Spanish' },
  { code: 'de', nativeName: 'Deutsch', englishName: 'German' },
  { code: 'fr', nativeName: 'Français', englishName: 'French' },
  { code: 'pt-BR', nativeName: 'Português (BR)', englishName: 'Portuguese (Brazil)' },
  { code: 'ru', nativeName: 'Русский', englishName: 'Russian' },
];

export const LOCALE_STORAGE_KEY = 'cn_game_ip_workbench_locale';

export function normalizeLocale(raw?: string | null): Locale | null {
  if (!raw) return null;
  const v = raw.trim().toLowerCase().replace('_', '-');
  if (v === 'en' || v.startsWith('en-')) return 'en';
  if (v === 'zh-tw' || v === 'zh-hk' || v === 'zh-mo' || v === 'zh-hant' || v.startsWith('zh-hant-')) return 'zh-TW';
  if (v === 'zh' || v === 'zh-cn' || v === 'zh-sg' || v === 'zh-hans' || v.startsWith('zh-')) return 'zh-CN';
  if (v === 'ja' || v.startsWith('ja-')) return 'ja';
  if (v === 'ko' || v.startsWith('ko-')) return 'ko';
  if (v === 'es' || v.startsWith('es-')) return 'es';
  if (v === 'de' || v.startsWith('de-')) return 'de';
  if (v === 'fr' || v.startsWith('fr-')) return 'fr';
  if (v === 'pt' || v === 'pt-br' || v.startsWith('pt-')) return 'pt-BR';
  if (v === 'ru' || v.startsWith('ru-')) return 'ru';
  return null;
}

export function detectInitialLocale(): Locale {
  if (typeof window !== 'undefined') {
    const urlLang = new URLSearchParams(window.location.search).get('lang');
    const fromUrl = normalizeLocale(urlLang);
    if (fromUrl) return fromUrl;

    try {
      const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
      const fromStorage = normalizeLocale(saved);
      if (fromStorage) return fromStorage;
    } catch {
      // ignore storage errors
    }

    const browserLangs = navigator.languages?.length ? navigator.languages : [navigator.language];
    for (const lang of browserLangs) {
      const matched = normalizeLocale(lang);
      if (matched) return matched;
    }
  }
  return 'en';
}

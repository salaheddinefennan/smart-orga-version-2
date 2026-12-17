import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getDict } from '../i18n/translations';
import { sanitizeWhatsappDigits } from '../lib/validation';
import type { Language, PublicSiteBootstrap } from '../types/smartorga';

const LANG_STORAGE_KEY = 'smartorga_lang';

interface AnalyticsTrackPayload {
  type: 'visit' | 'section_view' | 'search';
  sectionId?: string;
  query?: string;
}

interface SiteContextValue {
  lang: Language;
  isRtl: boolean;
  setLang: (lang: Language) => void;
  t: ReturnType<typeof getDict>;
  data: PublicSiteBootstrap | null;
  loading: boolean;
  error: string | null;
  refreshSite: () => Promise<void>;
  buildWhatsappLink: (message?: string, slot?: 'primary' | 'secondary') => string;
  trackEvent: (payload: AnalyticsTrackPayload) => void;
  isPrivateQuoteModalOpen: boolean;
  openPrivateQuoteModal: () => void;
  closePrivateQuoteModal: () => void;
}

const SiteContext = createContext<SiteContextValue | null>(null);

function readStoredLang(): Language {
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'ar' || saved === 'fr') return saved;
  } catch {
    // Ignore storage access errors
  }
  return 'fr';
}

export const SiteProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Language>(readStoredLang);
  const [data, setData] = useState<PublicSiteBootstrap | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isPrivateQuoteModalOpen, setIsPrivateQuoteModalOpen] = useState(false);

  const openPrivateQuoteModal = useCallback(() => {
    setIsPrivateQuoteModalOpen(true);
  }, []);

  const closePrivateQuoteModal = useCallback(() => {
    setIsPrivateQuoteModalOpen(false);
  }, []);

  const setLang = useCallback((next: Language) => {
    setLangState(next);
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  const trackEvent = useCallback((payload: AnalyticsTrackPayload) => {
    try {
      fetch('/api/public/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true,
      }).catch(() => undefined);
    } catch {
      // Ignore non-critical analytics failures
    }
  }, []);

  // Track a single privacy-conscious session visit (no PII, no tracking cookies)
  useEffect(() => {
    try {
      const key = 'so_visit_recorded';
      if (!window.sessionStorage.getItem(key)) {
        window.sessionStorage.setItem(key, '1');
        trackEvent({ type: 'visit' });
      }
    } catch {
      // Ignore sessionStorage restrictions
    }
  }, [trackEvent]);

  const fetchBootstrap = useCallback(async () => {
    setError(null);
    try {
      const resp = await fetch('/api/public/bootstrap', {
        headers: { Accept: 'application/json' },
      });
      const contentType = resp.headers.get('content-type') || '';

      if (!contentType.includes('application/json')) {
        console.error('[SmartOrga] /api/public/bootstrap returned non-JSON content-type:', {
          status: resp.status,
          contentType,
        });
        throw new Error('NON_JSON_API_RESPONSE');
      }

      const json = (await resp.json()) as PublicSiteBootstrap & { error?: string; code?: string };

      if (!resp.ok) {
        console.error('[SmartOrga] /api/public/bootstrap failed:', {
          status: resp.status,
          code: json?.code,
        });
        throw new Error(json?.code || `HTTP_${resp.status}`);
      }

      if (
        !json ||
        typeof json !== 'object' ||
        !json.settings ||
        !json.homepage ||
        !Array.isArray(json.trips) ||
        !Array.isArray(json.travelSections)
      ) {
        console.error('[SmartOrga] /api/public/bootstrap returned an unexpected payload shape.');
        throw new Error('INVALID_BOOTSTRAP_PAYLOAD');
      }

      setData(json);
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'UNKNOWN_ERROR';
      if (reason === 'NON_JSON_API_RESPONSE') {
        setError(
          lang === 'ar'
            ? 'خدمة البيانات غير متاحة مؤقتاً. يرجى المحاولة مجدداً.'
            : 'Le service de données du site est momentanément indisponible. Veuillez réessayer.',
        );
      } else {
        setError(
          lang === 'ar'
            ? 'تعذر تحميل بيانات الموقع حالياً. يرجى المحاولة مجدداً.'
            : 'Impossible de charger les données du site pour le moment.',
        );
      }
    } finally {
      setLoading(false);
    }
  }, [lang]);

  useEffect(() => {
    fetchBootstrap();
  }, [fetchBootstrap]);

  const buildWhatsappLink = useCallback(
    (customMessage?: string, slot: 'primary' | 'secondary' = 'primary') => {
      const settings = data?.settings;
      const rawPhone =
        slot === 'secondary' && settings?.secondaryWhatsapp
          ? settings.secondaryWhatsapp
          : settings?.primaryWhatsapp || '+212663400968';
      const digits = sanitizeWhatsappDigits(rawPhone);
      const fallbackMsg =
        lang === 'ar'
          ? settings?.defaultWhatsappMessageAr || 'السلام عليكم سمارت أورغا'
          : settings?.defaultWhatsappMessageFr || 'Bonjour Smart Orga';
      const text = encodeURIComponent(customMessage || fallbackMsg);
      return `https://wa.me/${digits}?text=${text}`;
    },
    [data?.settings, lang],
  );

  const value = useMemo<SiteContextValue>(
    () => ({
      lang,
      isRtl: lang === 'ar',
      setLang,
      t: getDict(lang),
      data,
      loading,
      error,
      refreshSite: fetchBootstrap,
      buildWhatsappLink,
      trackEvent,
      isPrivateQuoteModalOpen,
      openPrivateQuoteModal,
      closePrivateQuoteModal,
    }),
    [
      lang,
      setLang,
      data,
      loading,
      error,
      fetchBootstrap,
      buildWhatsappLink,
      trackEvent,
      isPrivateQuoteModalOpen,
      openPrivateQuoteModal,
      closePrivateQuoteModal,
    ],
  );

  return <SiteContext.Provider value={value}>{children}</SiteContext.Provider>;
};

export function useSite() {
  const ctx = useContext(SiteContext);
  if (!ctx) throw new Error('useSite must be used inside SiteProvider');
  return ctx;
}

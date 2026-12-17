import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { X } from 'lucide-react';
import { useSite } from '../context/SiteContext';

const TOOLTIP_DISMISSED_KEY = 'so_wa_tooltip_dismissed';

function readTooltipDismissed(): boolean {
  try {
    return window.sessionStorage.getItem(TOOLTIP_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

const WhatsAppGlyph: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 32 32"
    fill="currentColor"
    aria-hidden="true"
    className={className}
  >
    <path d="M16.004 3.2C8.944 3.2 3.2 8.94 3.2 16c0 2.256.592 4.456 1.716 6.396L3.1 28.9l6.672-1.748A12.74 12.74 0 0 0 16.004 28.8c7.06 0 12.8-5.744 12.8-12.8 0-7.06-5.74-12.8-12.8-12.8Zm0 23.436a10.6 10.6 0 0 1-5.408-1.48l-.388-.232-3.96 1.036 1.056-3.86-.252-.4A10.58 10.58 0 0 1 5.364 16c0-5.864 4.772-10.636 10.64-10.636 5.864 0 10.636 4.772 10.636 10.636 0 5.868-4.772 10.636-10.636 10.636Zm5.832-7.964c-.32-.16-1.892-.932-2.184-1.04-.292-.104-.504-.16-.72.16-.212.32-.824 1.04-1.008 1.252-.188.212-.372.24-.692.08-.32-.16-1.352-.496-2.572-1.584-.952-.848-1.592-1.896-1.78-2.216-.184-.32-.02-.492.14-.652.144-.144.32-.372.48-.56.16-.188.212-.32.32-.532.108-.216.052-.4-.028-.56-.08-.16-.72-1.732-.984-2.372-.26-.624-.524-.54-.72-.548h-.612c-.212 0-.56.08-.852.4-.292.32-1.12 1.092-1.12 2.664s1.148 3.092 1.308 3.304c.16.212 2.256 3.448 5.468 4.832.764.328 1.36.524 1.824.672.768.244 1.464.208 2.016.128.616-.092 1.892-.772 2.156-1.52.268-.748.268-1.388.188-1.52-.08-.132-.292-.212-.612-.372Z" />
  </svg>
);

export const FloatingWhatsAppButton: React.FC = () => {
  const { buildWhatsappLink, lang, isRtl, t } = useSite();
  const { pathname } = useLocation();
  const [dismissed, setDismissed] = useState<boolean>(readTooltipDismissed);
  const [tooltipReady, setTooltipReady] = useState(false);

  const isTripDetail = /^\/sejours\/[^/]+/.test(pathname);
  const whatsappHref = buildWhatsappLink();

  useEffect(() => {
    if (dismissed) return;
    const timer = window.setTimeout(() => {
      setTooltipReady(true);
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [dismissed]);

  const handleDismissTooltip = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDismissed(true);
    setTooltipReady(false);
    try {
      window.sessionStorage.setItem(TOOLTIP_DISMISSED_KEY, '1');
    } catch {
      // Ignore storage restrictions
    }
  };

  const showTooltip = tooltipReady && !dismissed;

  const onlineTitle = lang === 'ar' ? 'مستشار متصل الآن' : 'Conseiller en ligne';
  const helperBody =
    lang === 'ar'
      ? 'تحتاج مساعدة لاختيار رحلتك أو التأكد من تاريخ؟ راسلنا عبر واتساب!'
      : "Besoin d'aide pour choisir votre séjour ou vérifier une date ? Écrivez-nous !";
  const buttonAriaLabel =
    lang === 'ar'
      ? 'تواصل معنا عبر واتساب Smart Orga'
      : 'Contacter Smart Orga sur WhatsApp';

  return (
    <div
      className={`fixed right-[max(1rem,env(safe-area-inset-right))] sm:right-[max(1.5rem,env(safe-area-inset-right))] z-40 pointer-events-none flex flex-col items-end gap-2.5 ${
        isTripDetail
          ? 'bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:bottom-[calc(1.5rem+env(safe-area-inset-bottom))]'
          : 'bottom-[calc(1rem+env(safe-area-inset-bottom))] sm:bottom-[calc(1.5rem+env(safe-area-inset-bottom))]'
      }`}
    >
      {/* Optional Welcome Tooltip */}
      {showTooltip && (
        <div
          dir={isRtl ? 'rtl' : 'ltr'}
          className={`pointer-events-auto relative w-[min(272px,calc(100vw-2rem))] rounded-2xl bg-white border border-slate-200/90 shadow-[0_10px_28px_rgba(15,23,42,0.13)] px-3.5 py-3 text-start transition-all duration-200 ${
            isTripDetail ? 'hidden lg:block' : 'block'
          }`}
        >
          <button
            type="button"
            onClick={handleDismissTooltip}
            aria-label={t.nav.close}
            className="absolute top-2 end-2 w-6 h-6 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="block pe-5 focus:outline-none focus-visible:underline"
          >
            <div className="flex items-center gap-1.5 mb-1">
              <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#25D366] opacity-70 motion-reduce:hidden" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-[#16A34A]" />
              </span>
              <span className="text-xs font-bold text-slate-900 leading-none">
                {onlineTitle}
              </span>
            </div>
            <p className="text-[12px] leading-snug text-slate-600">{helperBody}</p>
          </a>

          {/* Small downward pointer triangle aligned above the circular WhatsApp button */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-1.5 right-5 w-3 h-3 rotate-45 bg-white border-r border-b border-slate-200/90"
          />
        </div>
      )}

      {/* Fixed Circular WhatsApp Button */}
      <a
        href={whatsappHref}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={buttonAriaLabel}
        title={buttonAriaLabel}
        className="pointer-events-auto relative w-[50px] h-[50px] sm:w-[54px] sm:h-[54px] rounded-full bg-[#25D366] hover:bg-[#1EBE5D] active:scale-95 text-white flex items-center justify-center shadow-[0_8px_24px_rgba(37,211,102,0.38),0_2px_8px_rgba(15,23,42,0.14)] transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#25D366] focus-visible:ring-offset-2"
      >
        <WhatsAppGlyph className="w-7 h-7 sm:w-[30px] sm:h-[30px]" />
        {!dismissed && (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#0D8A4E] border-2 border-white text-[10px] font-bold leading-none text-white flex items-center justify-center shadow-xs"
          >
            1
          </span>
        )}
      </a>
    </div>
  );
};

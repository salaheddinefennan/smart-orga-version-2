import React, { useEffect, useRef } from 'react';
import { Building2, Compass, MessageCircle, Users, X } from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { PrivateQuoteForm } from './PrivateQuoteForm';

interface PrivateQuoteContentProps {
  headingId?: string;
  headingAs?: 'h1' | 'h2';
  headerClassName?: string;
}

export const PrivateQuoteContent: React.FC<PrivateQuoteContentProps> = ({
  headingId,
  headingAs = 'h1',
  headerClassName = '',
}) => {
  const { lang, t, buildWhatsappLink } = useSite();
  const HeadingTag = headingAs;

  return (
    <>
      <div className={`max-w-2xl mb-10 ${headerClassName}`}>
        <p className="text-sm font-semibold text-[#2D73A5] mb-2">Smart Orga Sur-Mesure</p>
        <HeadingTag
          id={headingId}
          className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight text-balance"
        >
          {t.privateQuote.title}
        </HeadingTag>
        <p className="mt-3 text-slate-600 leading-relaxed">{t.privateQuote.subtitle}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs">
          <PrivateQuoteForm />
        </div>

        <aside className="lg:col-span-4 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-start gap-3">
              <Users className="w-5 h-5 text-[#2D73A5] shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  {t.privateQuote.types.friends}
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  {lang === 'ar'
                    ? 'برامج مرنة للمجموعات والعائلات مع نقل خاص وإقامة مختارة.'
                    : 'Itinéraire privatisé, véhicule dédié et hébergement adapté à votre groupe.'}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Building2 className="w-5 h-5 text-[#119C63] shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  {t.privateQuote.types.teambuilding}
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  {lang === 'ar'
                    ? 'تنظيم متكامل لرحلات الشركات والأنشطة الجماعية في مختلف المدن.'
                    : 'Organisation clé en main pour entreprises, CE, séminaires et activités de cohésion.'}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Compass className="w-5 h-5 text-[#2D73A5] shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  {t.privateQuote.types.custom}
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  {lang === 'ar'
                    ? 'الصحراء، الأطلس، الداخلة أو الشمال — نضبط كل تفصيل حسب ميزانيتك.'
                    : 'Sahara, Atlas, Dakhla ou Nord : chaque étape est ajustée selon vos envies.'}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <p className="text-sm font-bold text-slate-900 mb-2">
              {lang === 'ar' ? 'تفضل التواصل المباشر؟' : 'Vous préférez échanger directement ?'}
            </p>
            <a
              href={buildWhatsappLink(
                lang === 'ar'
                  ? 'السلام عليكم سمارت أورغا، أرغب في تنظيم رحلة خاصة لمجموعة.'
                  : 'Bonjour Smart Orga, je souhaite organiser un voyage privé sur-mesure.',
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#119C63] px-4 py-3 text-sm font-semibold text-white hover:bg-[#0D8252]"
            >
              <MessageCircle className="w-4 h-4" />
              <span>WhatsApp Direct</span>
            </a>
          </div>
        </aside>
      </div>
    </>
  );
};

export const PrivateQuoteModal: React.FC = () => {
  const { isPrivateQuoteModalOpen, closePrivateQuoteModal, t } = useSite();
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isPrivateQuoteModalOpen) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closePrivateQuoteModal();
      }
    };
    document.addEventListener('keydown', handleKeyDown);

    // Move focus into the modal for keyboard accessibility
    const focusTimer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 0);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      previousFocusRef.current?.focus?.();
    };
  }, [isPrivateQuoteModalOpen, closePrivateQuoteModal]);

  if (!isPrivateQuoteModalOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="private-quote-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          closePrivateQuoteModal();
        }
      }}
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
    >
      <div className="relative w-full max-w-5xl max-h-[92vh] overflow-y-auto overscroll-contain rounded-2xl bg-slate-50 border border-slate-200 shadow-2xl">
        {/* Sticky top-right close button so it stays reachable while scrolling */}
        <div
          dir="ltr"
          className="sticky top-0 z-20 flex justify-end px-4 pt-4 -mb-10 pointer-events-none"
        >
          <button
            ref={closeButtonRef}
            type="button"
            onClick={closePrivateQuoteModal}
            aria-label={t.nav.close}
            className="pointer-events-auto inline-flex items-center justify-center w-10 h-10 rounded-full bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100 shadow-sm transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="px-5 pb-7 pt-5 sm:px-8 sm:pb-10 sm:pt-8">
          <PrivateQuoteContent
            headingId="private-quote-modal-title"
            headingAs="h2"
            headerClassName="pr-12"
          />
        </div>
      </div>
    </div>
  );
};

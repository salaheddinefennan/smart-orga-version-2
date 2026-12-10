import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  MessageCircle,
  Minus,
  Plus,
  Send,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import {
  formatIsoToDisplayDate,
  getAvailableScheduledDepartureDates,
  isValidPhoneNumber,
  parseManualDateInput,
} from '../lib/dateUtils';
import { getDepartureSeatStats, getTodayCasablancaIso } from '../lib/tripScheduling';
import type { EmailDeliveryStatus, Trip } from '../types/smartorga';
import { DepartureDatePicker } from './DepartureDatePicker';

interface BookingRequestFormProps {
  trip: Trip;
  selectedPricingOptionId: string;
  onSelectPricingOption: (id: string) => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function createIdempotencyKey() {
  return `bk-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export const BookingRequestForm: React.FC<BookingRequestFormProps> = ({
  trip,
  selectedPricingOptionId,
  onSelectPricingOption,
}) => {
  const { lang, isRtl, t, data, buildWhatsappLink } = useSite();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [preferredDeparture, setPreferredDeparture] = useState('');
  const availableDepartureCities =
    trip.departureCities.length > 0 ? trip.departureCities : ['Casablanca'];
  const [departureCity, setDepartureCity] = useState(availableDepartureCities[0]);
  const [travelersCount, setTravelersCount] = useState(1);
  const [notes, setNotes] = useState('');
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(createIdempotencyKey);

  const [fieldErrors, setFieldErrors] = useState<{
    phone?: string;
    email?: string;
    preferredDeparture?: string;
  }>({});
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successResult, setSuccessResult] = useState<{
    bookingReference: string;
    emailStatus: EmailDeliveryStatus;
  } | null>(null);

  const tripOccupancy = data?.tripDepartureOccupancy?.[trip.id];
  const parsedSelectedDate = parseManualDateInput(preferredDeparture, getTodayCasablancaIso());
  const selectedIso = parsedSelectedDate.status === 'valid' ? parsedSelectedDate.iso : null;
  const selectedSeatStats = useMemo(
    () =>
      trip.maxCapacity > 0 && selectedIso
        ? getDepartureSeatStats(trip.maxCapacity, tripOccupancy, selectedIso)
        : null,
    [trip.maxCapacity, tripOccupancy, selectedIso],
  );

  const baseMaxTravelers = Math.max(1, Math.min(100, trip.maxCapacity || 45));
  const maxAllowedTravelers =
    selectedSeatStats && selectedSeatStats.remainingSeats > 0
      ? Math.min(baseMaxTravelers, selectedSeatStats.remainingSeats)
      : baseMaxTravelers;
  const isTripAvailable = trip.isAvailable !== false;
  const scheduledDepartureDates = useMemo(
    () => getAvailableScheduledDepartureDates(trip),
    [trip],
  );

  // Only reset trip-dependent selections when navigating to a different trip
  useEffect(() => {
    setPreferredDeparture('');
    setDepartureCity(trip.departureCities[0] || 'Casablanca');
    setFieldErrors({});
    setErrorMsg(null);
  }, [trip.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const validatePhoneField = (val: string): string | undefined => {
    const trimmed = val.trim();
    if (!trimmed) return t.bookingForm.phoneRequired;
    if (!isValidPhoneNumber(trimmed)) return t.bookingForm.invalidPhone;
    return undefined;
  };

  const validateEmailField = (val: string): string | undefined => {
    const trimmed = val.trim();
    if (!trimmed) return t.bookingForm.emailRequired;
    if (!EMAIL_REGEX.test(trimmed)) return t.bookingForm.invalidEmail;
    return undefined;
  };

  const validateDateField = (val: string): string | undefined => {
    const res = parseManualDateInput(val);
    if (res.status === 'empty') return t.bookingForm.dateRequired;
    if (res.status === 'invalid') return t.bookingForm.invalidDate;
    if (res.status === 'past') return t.bookingForm.pastDate;
    return undefined;
  };

  const activeOption =
    trip.pricingOptions.find((o) => o.id === selectedPricingOptionId) || trip.pricingOptions[0];
  const unitPrice = activeOption ? activeOption.price : trip.startingPrice;
  const totalEstimate = unitPrice * Math.max(1, travelersCount);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedName = fullName.trim();
    const trimmedPhone = phone.trim();
    const trimmedEmail = email.trim();

    const phoneErr = validatePhoneField(trimmedPhone);
    const emailErr = validateEmailField(trimmedEmail);
    const dateErr = validateDateField(preferredDeparture);

    setFieldErrors({
      phone: phoneErr,
      email: emailErr,
      preferredDeparture: dateErr,
    });

    if (trimmedName.length < 2) {
      setErrorMsg(t.bookingForm.invalidName);
      return;
    }
    if (phoneErr) {
      setErrorMsg(phoneErr);
      return;
    }
    if (emailErr) {
      setErrorMsg(emailErr);
      return;
    }
    if (dateErr) {
      setErrorMsg(dateErr);
      return;
    }
    if (selectedSeatStats?.isFull) {
      setErrorMsg(
        lang === 'ar'
          ? 'عذراً، هذا الموعد مكتمل (0 مقاعد متبقية). يرجى اختيار تاريخ آخر.'
          : 'Ce départ est complet (0 place restante). Veuillez choisir une autre date.',
      );
      return;
    }
    if (selectedSeatStats && travelersCount > selectedSeatStats.remainingSeats) {
      setErrorMsg(
        lang === 'ar'
          ? `عدد المقاعد المتبقية لهذا التاريخ هو ${selectedSeatStats.remainingSeats} فقط.`
          : `Il ne reste que ${selectedSeatStats.remainingSeats} place(s) disponible(s) pour cette date.`,
      );
      return;
    }
    if (!privacyAccepted) {
      setErrorMsg(
        lang === 'ar'
          ? 'يرجى الموافقة على سياسة الخصوصية للمتابعة.'
          : 'Veuillez accepter la politique de confidentialité pour envoyer votre demande.',
      );
      return;
    }

    const parsedDate = parseManualDateInput(preferredDeparture);
    const formattedDeparture =
      parsedDate.status === 'valid'
        ? formatIsoToDisplayDate(parsedDate.iso, lang)
        : preferredDeparture.trim();

    setSubmitting(true);
    try {
      const resp = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tripSlug: trip.slug,
          fullName: trimmedName,
          phone: trimmedPhone,
          email: trimmedEmail,
          preferredDeparture: formattedDeparture,
          departureCity,
          travelersCount,
          pricingOptionId: activeOption?.id,
          notes,
          language: lang,
          privacyAccepted: true,
          idempotencyKey,
          website_url: honeypot,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        setErrorMsg(json.error || 'Veuillez vérifier les champs saisis.');
        return;
      }
      setSuccessResult({
        bookingReference: json.bookingReference,
        emailStatus: json.emailStatus,
      });
    } catch {
      setErrorMsg(
        lang === 'ar'
          ? 'حدث خطأ في الاتصال. يرجى المحاولة مجدداً أو التواصل عبر واتساب.'
          : 'Erreur réseau lors de l’envoi. Veuillez réessayer ou nous contacter sur WhatsApp.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (successResult) {
    const tripName = lang === 'ar' ? trip.titleAr : trip.titleFr;
    const waText =
      lang === 'ar'
        ? `السلام عليكم، أرسلت طلب حجز برقم مرجعي ${successResult.bookingReference} لرحلة: ${tripName} (${travelersCount} مسافرين، الانطلاق من ${departureCity}).`
        : `Bonjour Smart Orga, je viens d’envoyer une demande de réservation (Réf: ${successResult.bookingReference}) pour « ${tripName} » (${travelersCount} pers., départ ${departureCity}).`;

    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 space-y-4">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="w-6 h-6 text-[#119C63] shrink-0 mt-0.5" />
          <div>
            <h3 className="text-base font-bold text-slate-900">{t.bookingForm.successTitle}</h3>
            <p className="text-xs sm:text-sm text-slate-700 mt-1">
              {t.bookingForm.successDesc}{' '}
              <span className="font-mono-tabular font-bold text-slate-900 bg-white px-2 py-0.5 rounded border border-emerald-200">
                {successResult.bookingReference}
              </span>
            </p>
          </div>
        </div>

        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
          {successResult.emailStatus === 'sent'
            ? t.bookingForm.emailSentNote
            : t.bookingForm.emailPendingNote}
        </p>

        <div className="flex flex-col gap-2 pt-1">
          <a
            href={buildWhatsappLink(waText, trip.whatsappSlot)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#119C63] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0D8252] transition-colors"
          >
            <MessageCircle className="w-4 h-4" />
            <span>{t.bookingForm.whatsappFollowup}</span>
          </a>
          <button
            type="button"
            onClick={() => {
              setSuccessResult(null);
              setIdempotencyKey(createIdempotencyKey());
              setNotes('');
            }}
            className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            {t.bookingForm.newRequest}
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
      {/* Hidden anti-spam honeypot */}
      <input
        type="text"
        name="website_url"
        tabIndex={-1}
        autoComplete="off"
        value={honeypot}
        onChange={(e) => setHoneypot(e.target.value)}
        className="hidden"
        aria-hidden="true"
      />

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-xs sm:text-sm text-red-800"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {trip.pricingOptions.length > 1 && (
        <div>
          <label htmlFor="bk-option" className="block text-xs font-semibold text-slate-700 mb-1">
            {t.bookingForm.pricingOption}
          </label>
          <select
            id="bk-option"
            value={activeOption?.id || ''}
            onChange={(e) => onSelectPricingOption(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#2D73A5] focus:outline-none"
          >
            {trip.pricingOptions.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {lang === 'ar' ? opt.labelAr : opt.labelFr} — {opt.price} {trip.currency}
              </option>
            ))}
          </select>
        </div>
      )}

      <div>
        <label htmlFor="bk-name" className="block text-xs font-semibold text-slate-700 mb-1">
          {t.bookingForm.fullName} *
        </label>
        <input
          id="bk-name"
          type="text"
          required
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#2D73A5] focus:outline-none"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="bk-phone" className="block text-xs font-semibold text-slate-700 mb-1">
            {t.bookingForm.phone} *
          </label>
          <input
            id="bk-phone"
            type="tel"
            required
            dir="ltr"
            placeholder="+212 6..."
            value={phone}
            onChange={(e) => {
              const next = e.target.value;
              setPhone(next);
              if (fieldErrors.phone) {
                setFieldErrors((prev) => ({ ...prev, phone: validatePhoneField(next) }));
              }
            }}
            onBlur={() =>
              setFieldErrors((prev) => ({ ...prev, phone: validatePhoneField(phone) }))
            }
            aria-invalid={Boolean(fieldErrors.phone)}
            aria-describedby={fieldErrors.phone ? 'bk-phone-error' : undefined}
            className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none transition-colors ${
              isRtl ? 'text-right' : 'text-left'
            } ${
              fieldErrors.phone
                ? 'border-red-400 focus:border-red-500'
                : 'border-slate-200 focus:border-[#2D73A5]'
            }`}
          />
          {fieldErrors.phone && (
            <p id="bk-phone-error" className="mt-1 text-xs text-red-600">
              {fieldErrors.phone}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="bk-email" className="block text-xs font-semibold text-slate-700 mb-1">
            {t.bookingForm.email} *
          </label>
          <input
            id="bk-email"
            type="email"
            required
            dir="ltr"
            placeholder="nom@exemple.com"
            value={email}
            onChange={(e) => {
              const next = e.target.value;
              setEmail(next);
              if (fieldErrors.email) {
                setFieldErrors((prev) => ({ ...prev, email: validateEmailField(next) }));
              }
            }}
            onBlur={() =>
              setFieldErrors((prev) => ({ ...prev, email: validateEmailField(email) }))
            }
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={fieldErrors.email ? 'bk-email-error' : undefined}
            className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none transition-colors ${
              isRtl ? 'text-right' : 'text-left'
            } ${
              fieldErrors.email
                ? 'border-red-400 focus:border-red-500'
                : 'border-slate-200 focus:border-[#2D73A5]'
            }`}
          />
          {fieldErrors.email && (
            <p id="bk-email-error" className="mt-1 text-xs text-red-600">
              {fieldErrors.email}
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="bk-city" className="block text-xs font-semibold text-slate-700 mb-1">
            {t.bookingForm.departureCity} *
          </label>
          <select
            id="bk-city"
            value={departureCity}
            onChange={(e) => setDepartureCity(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#2D73A5] focus:outline-none"
          >
            {availableDepartureCities.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="bk-count" className="block text-xs font-semibold text-slate-700 mb-1">
            {t.bookingForm.travelersCount} *
          </label>
          <div className="flex items-center rounded-xl border border-slate-200 bg-white overflow-hidden">
            <button
              type="button"
              aria-label={lang === 'ar' ? 'إنقاص عدد المسافرين' : 'Diminuer le nombre de voyageurs'}
              disabled={travelersCount <= 1}
              onClick={() => setTravelersCount((c) => Math.max(1, c - 1))}
              className="min-h-[42px] px-3.5 text-slate-600 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <input
              id="bk-count"
              type="number"
              min={1}
              max={maxAllowedTravelers}
              required
              value={travelersCount}
              onChange={(e) =>
                setTravelersCount(
                  Math.max(1, Math.min(maxAllowedTravelers, Number(e.target.value) || 1)),
                )
              }
              className="w-full text-center py-2 text-sm font-bold text-slate-900 tabular-nums focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
            <button
              type="button"
              aria-label={lang === 'ar' ? 'زيادة عدد المسافرين' : 'Augmenter le nombre de voyageurs'}
              disabled={travelersCount >= maxAllowedTravelers}
              onClick={() => setTravelersCount((c) => Math.min(maxAllowedTravelers, c + 1))}
              className="min-h-[42px] px-3.5 text-slate-600 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      <div>
        <label htmlFor="bk-date" className="block text-xs font-semibold text-slate-700 mb-1">
          {t.bookingForm.preferredDeparture} *
        </label>
        <DepartureDatePicker
          id="bk-date"
          value={preferredDeparture}
          onChange={(next) => {
            setPreferredDeparture(next);
            const parsedNext = parseManualDateInput(next);
            if (parsedNext.status === 'valid') {
              setFieldErrors((prev) => ({ ...prev, preferredDeparture: undefined }));
            } else if (fieldErrors.preferredDeparture) {
              setFieldErrors((prev) => ({
                ...prev,
                preferredDeparture: validateDateField(next),
              }));
            }
          }}
          onBlur={() =>
            setFieldErrors((prev) => ({
              ...prev,
              preferredDeparture: validateDateField(preferredDeparture),
            }))
          }
          error={fieldErrors.preferredDeparture}
          scheduledDates={scheduledDepartureDates}
          isTripAvailable={isTripAvailable}
          departureSchedule={trip.departureSchedule}
          maxCapacity={trip.maxCapacity}
          departureOccupancy={tripOccupancy}
        />
        {selectedSeatStats && (
          <p
            className={`mt-1.5 text-[11.5px] font-semibold flex items-center justify-between rounded-lg px-2.5 py-1.5 border tabular-nums ${
              selectedSeatStats.isFull
                ? 'bg-rose-50 text-rose-700 border-rose-200'
                : selectedSeatStats.remainingSeats <= 5
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : 'bg-emerald-50/70 text-[#0D8252] border-emerald-200/80'
            }`}
          >
            <span>
              {selectedSeatStats.isFull
                ? lang === 'ar'
                  ? 'هذا الموعد مكتمل بالكامل'
                  : 'Départ complet pour cette date'
                : lang === 'ar'
                  ? 'المقاعد المتبقية لهذا الموعد:'
                  : 'Places restantes pour cette date :'}
            </span>
            <span>
              {selectedSeatStats.remainingSeats} / {selectedSeatStats.maxCapacity}
            </span>
          </p>
        )}
      </div>

      <div>
        <label htmlFor="bk-notes" className="block text-xs font-semibold text-slate-700 mb-1">
          {t.bookingForm.notes}
        </label>
        <textarea
          id="bk-notes"
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-[#2D73A5] focus:outline-none resize-none"
        />
      </div>

      <div className="flex items-center justify-between rounded-xl bg-slate-50 border border-slate-200/80 px-4 py-3 text-sm">
        <div>
          <span className="text-slate-600 font-medium block leading-tight text-xs sm:text-sm">
            {t.bookingForm.totalEstimate}
          </span>
          <span className="text-[11px] text-slate-500 tabular-nums">
            {unitPrice.toLocaleString('fr-FR')} {trip.currency} × {travelersCount}
          </span>
        </div>
        <span className="text-lg font-extrabold text-slate-900 tabular-nums">
          {totalEstimate.toLocaleString('fr-FR')} {trip.currency}
        </span>
      </div>

      <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer py-0.5">
        <input
          type="checkbox"
          checked={privacyAccepted}
          onChange={(e) => setPrivacyAccepted(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#2D73A5] shrink-0"
        />
        <span className="leading-relaxed">
          {t.bookingForm.privacyPrefix}{' '}
          <Link to="/confidentialite" className="text-[#2D73A5] underline">
            {t.bookingForm.privacyLink}
          </Link>{' '}
          {t.bookingForm.privacySuffix}
        </span>
      </label>

      <button
        type="submit"
        disabled={submitting || Boolean(selectedSeatStats?.isFull)}
        className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#2D73A5] px-5 py-3 text-sm font-semibold text-white hover:bg-[#235D87] active:bg-[#1D4E72] disabled:opacity-60 transition-colors cursor-pointer"
      >
        {submitting ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>{t.bookingForm.submitting}</span>
          </>
        ) : (
          <>
            <Send className="w-4 h-4" />
            <span>{t.bookingForm.submit}</span>
          </>
        )}
      </button>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <p className="text-[11px] text-slate-500 leading-relaxed flex-1 text-center">
          {t.bookingForm.disclaimer}
        </p>
      </div>
    </form>
  );
};

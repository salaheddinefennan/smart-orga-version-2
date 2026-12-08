import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, MessageCircle, Send } from 'lucide-react';
import { useSite } from '../context/SiteContext';

export const PrivateQuoteForm: React.FC = () => {
  const { lang, t, buildWhatsappLink } = useSite();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [groupSize, setGroupSize] = useState(12);
  const [desiredDestination, setDesiredDestination] = useState('');
  const [preferredDates, setPreferredDates] = useState('');
  const [budget, setBudget] = useState('');
  const [tripType, setTripType] = useState<string>(t.privateQuote.types.friends);
  const [requirements, setRequirements] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(
    () => `pv-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
  );

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reference, setReference] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const resp = await fetch('/api/private-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          phone,
          email,
          groupSize,
          desiredDestination,
          preferredDates,
          budget,
          tripType,
          requirements,
          language: lang,
          idempotencyKey,
          website_url: honeypot,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        setErrorMsg(json.error || 'Veuillez vérifier les informations saisies.');
        return;
      }
      setReference(json.requestReference);
    } catch {
      setErrorMsg(
        lang === 'ar'
          ? 'تعذر إرسال الطلب حالياً. يرجى المحاولة لاحقاً.'
          : 'Erreur réseau lors de l’envoi de votre demande de devis.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (reference) {
    const waText =
      lang === 'ar'
        ? `السلام عليكم سمارت أورغا، أرسلت طلب عرض سعر خاص برقم ${reference} لوجهة ${desiredDestination} (${groupSize} مشاركين).`
        : `Bonjour Smart Orga, j’ai envoyé une demande de devis privé (${reference}) pour ${desiredDestination} (${groupSize} participants).`;

    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-8 text-center space-y-4">
        <CheckCircle2 className="w-10 h-10 text-[#119C63] mx-auto" />
        <h3 className="text-xl font-bold text-slate-900">{t.privateQuote.successTitle}</h3>
        <p className="text-sm text-slate-700">
          {t.privateQuote.successDesc}{' '}
          <span className="font-mono-tabular font-bold bg-white px-2.5 py-1 rounded border border-emerald-200">
            {reference}
          </span>
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <a
            href={buildWhatsappLink(waText)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-xl bg-[#119C63] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0D8252]"
          >
            <MessageCircle className="w-4 h-4" />
            <span>{t.bookingForm.whatsappFollowup}</span>
          </a>
          <button
            type="button"
            onClick={() => {
              setReference(null);
              setIdempotencyKey(`pv-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`);
            }}
            className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            {t.bookingForm.newRequest}
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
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
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="pq-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
            {t.privateQuote.fullName} *
          </label>
          <input
            id="pq-name"
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#2D73A5] focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="pq-phone" className="block text-xs font-semibold text-slate-700 mb-1.5">
            {t.privateQuote.phone} *
          </label>
          <input
            id="pq-phone"
            type="tel"
            dir="ltr"
            required
            placeholder="+212 6..."
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#2D73A5] focus:outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="pq-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
            {t.privateQuote.email} *
          </label>
          <input
            id="pq-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#2D73A5] focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="pq-type" className="block text-xs font-semibold text-slate-700 mb-1.5">
            {t.privateQuote.tripType} *
          </label>
          <select
            id="pq-type"
            value={tripType}
            onChange={(e) => setTripType(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#2D73A5] focus:outline-none"
          >
            <option value={t.privateQuote.types.friends}>{t.privateQuote.types.friends}</option>
            <option value={t.privateQuote.types.corporate}>{t.privateQuote.types.corporate}</option>
            <option value={t.privateQuote.types.teambuilding}>{t.privateQuote.types.teambuilding}</option>
            <option value={t.privateQuote.types.custom}>{t.privateQuote.types.custom}</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label htmlFor="pq-dest" className="block text-xs font-semibold text-slate-700 mb-1.5">
            {t.privateQuote.destination} *
          </label>
          <input
            id="pq-dest"
            type="text"
            required
            placeholder="Merzouga, Imlil, Dakhla..."
            value={desiredDestination}
            onChange={(e) => setDesiredDestination(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#2D73A5] focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="pq-dates" className="block text-xs font-semibold text-slate-700 mb-1.5">
            {t.privateQuote.dates} *
          </label>
          <input
            id="pq-dates"
            type="text"
            required
            value={preferredDates}
            onChange={(e) => setPreferredDates(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#2D73A5] focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="pq-group" className="block text-xs font-semibold text-slate-700 mb-1.5">
            {t.privateQuote.groupSize} *
          </label>
          <input
            id="pq-group"
            type="number"
            min={1}
            max={500}
            required
            value={groupSize}
            onChange={(e) => setGroupSize(Math.max(1, Number(e.target.value) || 1))}
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm tabular-nums focus:border-[#2D73A5] focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label htmlFor="pq-budget" className="block text-xs font-semibold text-slate-700 mb-1.5">
          {t.privateQuote.budget}
        </label>
        <input
          id="pq-budget"
          type="text"
          placeholder="Ex: 1200 MAD / pers."
          value={budget}
          onChange={(e) => setBudget(e.target.value)}
          className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#2D73A5] focus:outline-none"
        />
      </div>

      <div>
        <label htmlFor="pq-req" className="block text-xs font-semibold text-slate-700 mb-1.5">
          {t.privateQuote.requirements}
        </label>
        <textarea
          id="pq-req"
          rows={4}
          value={requirements}
          onChange={(e) => setRequirements(e.target.value)}
          className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#2D73A5] focus:outline-none"
        />
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#119C63] px-7 py-3.5 text-sm font-semibold text-white hover:bg-[#0D8252] disabled:opacity-60 transition-colors cursor-pointer"
      >
        {submitting ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>{t.privateQuote.submitting}</span>
          </>
        ) : (
          <>
            <Send className="w-4 h-4" />
            <span>{t.privateQuote.submit}</span>
          </>
        )}
      </button>
    </form>
  );
};

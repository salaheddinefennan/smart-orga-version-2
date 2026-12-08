import React, { useMemo, useState } from 'react';
import {
  Download,
  Mail,
  MessageCircle,
  RefreshCw,
  Search,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { sanitizeWhatsappDigits } from '../lib/validation';
import type {
  BookingRequest,
  BookingStatus,
  PrivateTripRequest,
  Trip,
} from '../types/smartorga';
import { useAdminAuth } from './AdminAuthContext';

interface AdminBookingsTabProps {
  bookings: BookingRequest[];
  privateRequests: PrivateTripRequest[];
  trips: Trip[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}

const ALL_STATUSES: BookingStatus[] = [
  'new',
  'contacted',
  'pending_confirmation',
  'confirmed',
  'cancelled',
  'completed',
];

function csvEscape(v: string | number | undefined): string {
  const s = String(v ?? '').replace(/"/g, '""');
  return `"${s}"`;
}

export const AdminBookingsTab: React.FC<AdminBookingsTabProps> = ({
  bookings,
  privateRequests,
  trips,
  onRefresh,
  onNotify,
}) => {
  const { lang, t } = useSite();
  const { adminFetch } = useAdminAuth();

  const [mode, setMode] = useState<'group' | 'private'>('group');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [tripFilter, setTripFilter] = useState<string>('all');
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);

  const filteredBookings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookings.filter((b) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (tripFilter !== 'all' && b.tripSlug !== tripFilter) return false;
      if (q) {
        const hay = `${b.bookingReference} ${b.fullName} ${b.phone} ${b.email} ${b.tripTitle}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [bookings, search, statusFilter, tripFilter]);

  const filteredPrivate = useMemo(() => {
    const q = search.trim().toLowerCase();
    return privateRequests.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (q) {
        const hay = `${r.requestReference} ${r.fullName} ${r.phone} ${r.email} ${r.desiredDestination}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [privateRequests, search, statusFilter]);

  const selectedBooking = bookings.find((b) => b.id === selectedBookingId) || null;

  const updateBookingStatus = async (id: string, status: BookingStatus, internalNotes?: string) => {
    setSavingId(id);
    try {
      const resp = await adminFetch(`/api/admin/bookings/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, internalNotes }),
      });
      if (resp.ok) {
        await onRefresh();
        onNotify('Statut de réservation mis à jour.');
      }
    } finally {
      setSavingId(null);
    }
  };

  const retryBookingEmail = async (id: string) => {
    setSavingId(id);
    try {
      const resp = await adminFetch(`/api/admin/bookings/${id}/retry-email`, {
        method: 'POST',
      });
      const json = await resp.json();
      await onRefresh();
      onNotify(
        json.result?.status === 'sent'
          ? 'Notification e-mail envoyée via Resend.'
          : `Statut e-mail : ${json.result?.status || 'échec'} (${json.result?.error || ''})`,
      );
    } finally {
      setSavingId(null);
    }
  };

  const updatePrivateStatus = async (id: string, status: BookingStatus) => {
    setSavingId(id);
    try {
      const resp = await adminFetch(`/api/admin/private-requests/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      if (resp.ok) {
        await onRefresh();
        onNotify('Statut du devis privé mis à jour.');
      }
    } finally {
      setSavingId(null);
    }
  };

  const exportCsv = () => {
    const headers =
      mode === 'group'
        ? [
            'Référence',
            'Client',
            'Téléphone',
            'Email',
            'Séjour',
            'Départ',
            'Ville',
            'Voyageurs',
            'Formule',
            'Prix Unitaire',
            'Statut',
            'Email Resend',
            'Date',
          ]
        : [
            'Référence',
            'Client',
            'Téléphone',
            'Email',
            'Destination',
            'Type',
            'Participants',
            'Dates',
            'Budget',
            'Statut',
            'Date',
          ];

    const rows =
      mode === 'group'
        ? filteredBookings.map((b) => [
            b.bookingReference,
            b.fullName,
            b.phone,
            b.email,
            b.tripTitle,
            b.preferredDeparture,
            b.departureCity,
            b.travelersCount,
            b.pricingOptionLabel,
            b.pricingOptionPrice,
            b.status,
            b.emailStatus,
            b.createdAt,
          ])
        : filteredPrivate.map((r) => [
            r.requestReference,
            r.fullName,
            r.phone,
            r.email,
            r.desiredDestination,
            r.tripType,
            r.groupSize,
            r.preferredDates,
            r.budget,
            r.status,
            r.createdAt,
          ]);

    const csv = [headers, ...rows].map((row) => row.map(csvEscape).join(',')).join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `smartorga-${mode}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Sub-tabs + Export */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setMode('group')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              mode === 'group' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            {lang === 'ar' ? 'حجوزات الرحلات' : 'Demandes de réservation'} ({bookings.length})
          </button>
          <button
            type="button"
            onClick={() => setMode('private')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              mode === 'private' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            {lang === 'ar' ? 'عروض الرحلات الخاصة' : 'Devis privés & Entreprises'} ({privateRequests.length})
          </button>
        </div>

        <button
          type="button"
          onClick={exportCsv}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Exporter CSV</span>
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Référence, nom, téléphone..."
            className="w-full rounded-lg border border-slate-200 ps-9 pe-3 py-2 text-xs"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
        >
          <option value="all">Tous les statuts</option>
          {ALL_STATUSES.map((st) => (
            <option key={st} value={st}>
              {t.statuses[st]}
            </option>
          ))}
        </select>
        {mode === 'group' && (
          <select
            value={tripFilter}
            onChange={(e) => setTripFilter(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
          >
            <option value="all">Tous les séjours</option>
            {trips.map((tr) => (
              <option key={tr.id} value={tr.slug}>
                {tr.titleFr}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Group Bookings Table */}
      {mode === 'group' ? (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          {filteredBookings.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Aucune demande de réservation enregistrée pour ces critères.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-semibold text-start">Réf.</th>
                    <th className="px-4 py-3 font-semibold text-start">Client</th>
                    <th className="px-4 py-3 font-semibold text-start">Séjour & Départ</th>
                    <th className="px-4 py-3 font-semibold text-end">Pers.</th>
                    <th className="px-4 py-3 font-semibold text-start">Statut</th>
                    <th className="px-4 py-3 font-semibold text-start">E-mail</th>
                    <th className="px-4 py-3 font-semibold text-end">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredBookings.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono-tabular font-semibold text-slate-900 whitespace-nowrap">
                        {b.bookingReference}
                        <span className="block text-[10px] font-normal text-slate-400">
                          {new Date(b.createdAt).toLocaleDateString('fr-FR')}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{b.fullName}</p>
                        <p className="text-slate-500 tabular-nums" dir="ltr">
                          {b.phone} · {b.email}
                        </p>
                      </td>
                      <td className="px-4 py-3 max-w-xs">
                        <p className="font-medium text-slate-800 truncate">{b.tripTitle}</p>
                        <p className="text-slate-500">
                          {b.preferredDeparture} · {b.departureCity} · {b.pricingOptionPrice} MAD
                        </p>
                      </td>
                      <td className="px-4 py-3 text-end font-mono-tabular font-bold text-slate-900">
                        {b.travelersCount}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={b.status}
                          disabled={savingId === b.id}
                          onChange={(e) =>
                            updateBookingStatus(b.id, e.target.value as BookingStatus, b.internalNotes)
                          }
                          className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium bg-white"
                        >
                          {ALL_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {t.statuses[st]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`font-medium ${
                            b.emailStatus === 'sent'
                              ? 'text-[#119C63]'
                              : b.emailStatus === 'failed'
                                ? 'text-red-600'
                                : 'text-amber-700'
                          }`}
                        >
                          {b.emailStatus}
                        </span>
                        {b.emailStatus !== 'sent' && (
                          <button
                            type="button"
                            onClick={() => retryBookingEmail(b.id)}
                            title="Renvoyer la notification Resend"
                            className="ms-2 inline-flex items-center text-[#2D73A5] hover:underline cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                          </button>
                        )}
                      </td>
                      <td className="px-4 py-3 text-end whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedBookingId(b.id);
                            setNotesDraft(b.internalNotes || '');
                          }}
                          className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          Détails
                        </button>
                        <a
                          href={`https://wa.me/${sanitizeWhatsappDigits(b.phone)}?text=${encodeURIComponent(
                            `Bonjour ${b.fullName}, suite à votre demande Smart Orga (${b.bookingReference}) pour ${b.tripTitle}...`,
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="WhatsApp client"
                          className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-emerald-50 text-[#119C63] hover:bg-emerald-100"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                        </a>
                        <a
                          href={`mailto:${b.email}?subject=${encodeURIComponent(`Smart Orga — Demande ${b.bookingReference}`)}`}
                          aria-label="E-mail client"
                          className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-sky-50 text-[#2D73A5] hover:bg-sky-100"
                        >
                          <Mail className="w-3.5 h-3.5" />
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        /* Private Requests Table */
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          {filteredPrivate.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Aucune demande de devis sur-mesure enregistrée.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-semibold text-start">Réf.</th>
                    <th className="px-4 py-3 font-semibold text-start">Client</th>
                    <th className="px-4 py-3 font-semibold text-start">Projet</th>
                    <th className="px-4 py-3 font-semibold text-end">Groupe</th>
                    <th className="px-4 py-3 font-semibold text-start">Statut</th>
                    <th className="px-4 py-3 font-semibold text-end">Contact</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPrivate.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3 font-mono-tabular font-semibold">{r.requestReference}</td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{r.fullName}</p>
                        <p className="text-slate-500">{r.phone} · {r.email}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-800">{r.desiredDestination} ({r.tripType})</p>
                        <p className="text-slate-500">{r.preferredDates} · Budget : {r.budget || '—'}</p>
                        {r.requirements && <p className="text-slate-500 mt-1">{r.requirements}</p>}
                      </td>
                      <td className="px-4 py-3 text-end font-mono-tabular font-bold">{r.groupSize}</td>
                      <td className="px-4 py-3">
                        <select
                          value={r.status}
                          disabled={savingId === r.id}
                          onChange={(e) => updatePrivateStatus(r.id, e.target.value as BookingStatus)}
                          className="rounded-lg border border-slate-200 px-2 py-1 text-xs"
                        >
                          {ALL_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {t.statuses[st]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3 text-end whitespace-nowrap space-x-1.5">
                        <a
                          href={`https://wa.me/${sanitizeWhatsappDigits(r.phone)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-emerald-50 text-[#119C63]"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                        </a>
                        <a
                          href={`mailto:${r.email}`}
                          className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-sky-50 text-[#2D73A5]"
                        >
                          <Mail className="w-3.5 h-3.5" />
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Selected Booking Detail & Internal Notes Modal */}
      {selectedBooking && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Demande {selectedBooking.bookingReference}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedBookingId(null)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                Fermer
              </button>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-xs border-y border-slate-100 py-4">
              <div><dt className="text-slate-400">Client</dt><dd className="font-semibold">{selectedBooking.fullName}</dd></div>
              <div><dt className="text-slate-400">Téléphone</dt><dd className="font-semibold tabular-nums">{selectedBooking.phone}</dd></div>
              <div><dt className="text-slate-400">E-mail</dt><dd>{selectedBooking.email}</dd></div>
              <div><dt className="text-slate-400">Formule</dt><dd>{selectedBooking.pricingOptionLabel} ({selectedBooking.pricingOptionPrice} MAD)</dd></div>
              <div className="col-span-2"><dt className="text-slate-400">Notes client</dt><dd>{selectedBooking.notes || 'Aucune'}</dd></div>
            </dl>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Notes internes (équipe Smart Orga)</label>
              <textarea
                rows={3}
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                className="w-full rounded-xl border border-slate-200 p-3 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedBookingId(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={async () => {
                  await updateBookingStatus(selectedBooking.id, selectedBooking.status, notesDraft);
                  setSelectedBookingId(null);
                }}
                className="rounded-lg bg-[#2D73A5] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Enregistrer les notes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

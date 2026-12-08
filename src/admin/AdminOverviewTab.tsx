import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CalendarCheck,
  CheckCircle2,
  Compass,
  Eye,
  FileText,
  Mail,
  XCircle,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import type {
  ActivityLog,
  BookingRequest,
  IntegrationStatus,
  PrivateTripRequest,
  Trip,
} from '../types/smartorga';

interface AdminOverviewTabProps {
  trips: Trip[];
  bookings: BookingRequest[];
  privateRequests: PrivateTripRequest[];
  activityLogs: ActivityLog[];
  integrations: IntegrationStatus;
  onNavigateTab: (tab: string) => void;
}

type DateRangeKey = 'today' | '7d' | '30d' | '90d' | 'all' | 'custom';

export const AdminOverviewTab: React.FC<AdminOverviewTabProps> = ({
  trips,
  bookings,
  privateRequests,
  activityLogs,
  integrations,
  onNavigateTab,
}) => {
  const { lang } = useSite();
  const [range, setRange] = useState<DateRangeKey>('30d');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  const filteredBookings = useMemo(() => {
    const now = Date.now();
    return bookings.filter((b) => {
      const ts = new Date(b.createdAt).getTime();
      if (range === 'today') return now - ts <= 86400000;
      if (range === '7d') return now - ts <= 7 * 86400000;
      if (range === '30d') return now - ts <= 30 * 86400000;
      if (range === '90d') return now - ts <= 90 * 86400000;
      if (range === 'custom') {
        if (customFrom && ts < new Date(customFrom).getTime()) return false;
        if (customTo && ts > new Date(customTo).getTime() + 86400000) return false;
      }
      return true;
    });
  }, [bookings, range, customFrom, customTo]);

  const publishedTrips = trips.filter((t) => t.status === 'published').length;
  const draftTrips = trips.filter((t) => t.status === 'draft').length;
  const totalViews = trips.reduce((acc, t) => acc + (t.viewCount || 0), 0);

  const newBookings = filteredBookings.filter((b) => b.status === 'new').length;
  const confirmedBookings = filteredBookings.filter((b) => b.status === 'confirmed').length;
  const cancelledBookings = filteredBookings.filter((b) => b.status === 'cancelled').length;

  const topTrips = useMemo(
    () => [...trips].sort((a, b) => (b.viewCount || 0) - (a.viewCount || 0)).slice(0, 5),
    [trips],
  );

  const rangeButtons: { key: DateRangeKey; label: string }[] = [
    { key: 'today', label: lang === 'ar' ? 'اليوم' : 'Aujourd’hui' },
    { key: '7d', label: '7j' },
    { key: '30d', label: '30j' },
    { key: '90d', label: '90j' },
    { key: 'all', label: lang === 'ar' ? 'الكل' : 'Tout' },
    { key: 'custom', label: lang === 'ar' ? 'مخصص' : 'Personnalisé' },
  ];

  return (
    <div className="space-y-6">
      {/* Honest Environment / Integration Configuration Banner */}
      {integrations.storageMode === 'local_preview' || !integrations.resendEmail ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-amber-950">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">
                {lang === 'ar'
                  ? 'حالة الربط الخارجي (بيئة المعاينة)'
                  : 'Configuration des services externes'}
              </p>
              <p className="text-xs text-amber-900/90 mt-0.5 leading-relaxed">
                Supabase DB/Auth :{' '}
                <strong>{integrations.supabaseDatabase ? 'Connecté' : 'Mode local aperçu'}</strong> ·
                Resend E-mail :{' '}
                <strong>{integrations.resendEmail ? 'Connecté' : 'Clé RESEND_API_KEY requise'}</strong>.
                Consultez <code>README.md</code> pour connecter votre projet Supabase et votre clé Resend en production.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('settings')}
            className="rounded-lg bg-white border border-amber-300 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 whitespace-nowrap cursor-pointer"
          >
            {lang === 'ar' ? 'الإعدادات' : 'Paramètres'}
          </button>
        </div>
      ) : null}

      {/* Date Range Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {rangeButtons.map((btn) => (
            <button
              key={btn.key}
              type="button"
              onClick={() => setRange(btn.key)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                range === btn.key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>

        {range === 'custom' && (
          <div className="flex items-center gap-2 text-xs">
            <input
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5"
            />
            <span>→</span>
            <input
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5"
            />
          </div>
        )}
      </div>

      {/* KPI Metrics Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{lang === 'ar' ? 'الرحلات المنشورة' : 'Séjours publiés'}</span>
            <Compass className="w-4 h-4 text-[#2D73A5]" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums">
            {publishedTrips}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {draftTrips} {lang === 'ar' ? 'مسودة' : 'brouillon(s)'}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{lang === 'ar' ? 'طلبات الحجز' : 'Demandes de réservation'}</span>
            <CalendarCheck className="w-4 h-4 text-[#119C63]" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums">
            {filteredBookings.length}
          </p>
          <p className="text-xs text-amber-700 font-medium mt-1 tabular-nums">
            {newBookings} {lang === 'ar' ? 'طلب جديد' : 'nouvelle(s)'}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{lang === 'ar' ? 'الحجوزات المؤكدة' : 'Confirmées / Annulées'}</span>
            <CheckCircle2 className="w-4 h-4 text-[#119C63]" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums">
            {confirmedBookings}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {cancelledBookings} {lang === 'ar' ? 'ملغاة' : 'annulée(s)'} · {privateRequests.length}{' '}
            {lang === 'ar' ? 'عرض خاص' : 'devis privé(s)'}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{lang === 'ar' ? 'مشاهدات الرحلات' : 'Vues fiches séjours'}</span>
            <Eye className="w-4 h-4 text-[#2D73A5]" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums">
            {totalViews.toLocaleString('fr-FR')}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {lang === 'ar' ? 'إجمالي الزيارات المسجلة' : 'Cumul des consultations'}
          </p>
        </div>
      </div>

      {/* Popular Trips + Integration Health + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-slate-900">
              {lang === 'ar' ? 'الرحلات الأكثر مشاهدة' : 'Séjours les plus consultés'}
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('trips')}
              className="text-xs font-semibold text-[#2D73A5] hover:underline cursor-pointer"
            >
              {lang === 'ar' ? 'إدارة الرحلات' : 'Gérer les séjours'}
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {topTrips.map((trip) => (
              <div key={trip.id} className="py-3 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">
                    {lang === 'ar' ? trip.titleAr : trip.titleFr}
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    {trip.startingPrice} {trip.currency} · {trip.status}
                  </p>
                </div>
                <span className="font-mono-tabular text-xs font-semibold text-slate-700 shrink-0">
                  {trip.viewCount || 0} vues
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <h2 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#2D73A5]" />
              {lang === 'ar' ? 'حالة الخدمات' : 'Services connectés'}
            </h2>
            <ul className="space-y-2.5 text-xs">
              {[
                { label: 'Supabase PostgreSQL', ok: integrations.supabaseDatabase },
                { label: 'Supabase Auth (RBAC)', ok: integrations.supabaseAuth },
                { label: 'Supabase Storage', ok: integrations.supabaseStorage },
                { label: 'Resend Notifications', ok: integrations.resendEmail },
              ].map((s) => (
                <li key={s.label} className="flex items-center justify-between">
                  <span className="text-slate-700">{s.label}</span>
                  <span
                    className={`inline-flex items-center gap-1 font-semibold ${
                      s.ok ? 'text-[#119C63]' : 'text-amber-700'
                    }`}
                  >
                    {s.ok ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" /> Actif
                      </>
                    ) : (
                      <>
                        <XCircle className="w-3.5 h-3.5" /> À configurer
                      </>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#2D73A5]" />
                {lang === 'ar' ? 'آخر الأنشطة' : 'Activité récente'}
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTab('logs')}
                className="text-xs font-semibold text-[#2D73A5] hover:underline cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 inline me-1" />
                Tout voir
              </button>
            </div>
            <ul className="space-y-2.5 text-xs">
              {activityLogs.slice(0, 5).map((log) => (
                <li key={log.id} className="border-b border-slate-100 last:border-0 pb-2 last:pb-0">
                  <p className="font-medium text-slate-800">{log.details}</p>
                  <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                    {log.actorEmail} · {new Date(log.createdAt).toLocaleString('fr-FR')}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};

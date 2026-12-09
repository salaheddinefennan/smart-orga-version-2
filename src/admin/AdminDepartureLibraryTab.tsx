import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Check,
  Clock,
  Edit3,
  Loader2,
  MapPin,
  Plus,
  Power,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import {
  computeLibraryUsageSummary,
  normalizeLibraryText,
} from '../lib/departureLibrary';
import type {
  BookingRequest,
  DepartureCityRecord,
  MeetingPointRecord,
  Trip,
} from '../types/smartorga';
import { useAdminAuth } from './AdminAuthContext';

interface AdminDepartureLibraryTabProps {
  cities: DepartureCityRecord[];
  meetingPoints: MeetingPointRecord[];
  trips: Trip[];
  bookings: BookingRequest[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}

export const AdminDepartureLibraryTab: React.FC<AdminDepartureLibraryTabProps> = ({
  cities,
  meetingPoints,
  trips,
  bookings,
  onRefresh,
  onNotify,
}) => {
  const { lang } = useSite();
  const isAr = lang === 'ar';
  const { adminFetch } = useAdminAuth();

  // Cities state
  const [cityName, setCityName] = useState('');
  const [cityNameAr, setCityNameAr] = useState('');
  const [addingCity, setAddingCity] = useState(false);
  const [editingCityId, setEditingCityId] = useState<string | null>(null);
  const [editCityName, setEditCityName] = useState('');
  const [editCityNameAr, setEditCityNameAr] = useState('');
  const [confirmDeleteCityId, setConfirmDeleteCityId] = useState<string | null>(null);

  // Meeting points state
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCityId, setFilterCityId] = useState('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'inactive'>('all');

  const activeCities = useMemo(
    () => [...cities].filter((c) => c.isActive).sort((a, b) => a.sortOrder - b.sortOrder),
    [cities],
  );

  const [newMpCityId, setNewMpCityId] = useState<string>(() => activeCities[0]?.id || cities[0]?.id || '');
  const [newMpName, setNewMpName] = useState('');
  const [newMpNameAr, setNewMpNameAr] = useState('');
  const [newMpTime, setNewMpTime] = useState('');
  const [addingMp, setAddingMp] = useState(false);

  const [editingMpId, setEditingMpId] = useState<string | null>(null);
  const [editMpCityId, setEditMpCityId] = useState('');
  const [editMpName, setEditMpName] = useState('');
  const [editMpNameAr, setEditMpNameAr] = useState('');
  const [editMpTime, setEditMpTime] = useState('');
  const [confirmDeleteMpId, setConfirmDeleteMpId] = useState<string | null>(null);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const effectiveNewMpCityId = useMemo(() => {
    if (cities.some((c) => c.id === newMpCityId)) return newMpCityId;
    return activeCities[0]?.id || cities[0]?.id || '';
  }, [cities, activeCities, newMpCityId]);

  const usage = useMemo(
    () => computeLibraryUsageSummary(cities, meetingPoints, trips, bookings),
    [cities, meetingPoints, trips, bookings],
  );

  const filteredMeetingPoints = useMemo(() => {
    const q = normalizeLibraryText(searchQuery);
    return meetingPoints.filter((mp) => {
      if (filterCityId !== 'all' && mp.cityId !== filterCityId) return false;
      if (filterStatus === 'active' && !mp.isActive) return false;
      if (filterStatus === 'inactive' && mp.isActive) return false;
      if (!q) return true;
      return (
        normalizeLibraryText(mp.name).includes(q) ||
        normalizeLibraryText(mp.nameAr || '').includes(q) ||
        normalizeLibraryText(mp.cityName).includes(q)
      );
    });
  }, [meetingPoints, searchQuery, filterCityId, filterStatus]);

  /* ---------------- CITY ACTIONS ---------------- */
  const handleAddCity = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (cityName.trim().length < 2) {
      setErrorMsg(isAr ? 'اسم المدينة مطلوب.' : 'Le nom de la ville est requis (min. 2 car.).');
      return;
    }
    setAddingCity(true);
    try {
      const resp = await adminFetch('/api/admin/departure-library/cities', {
        method: 'POST',
        body: JSON.stringify({ name: cityName.trim(), nameAr: cityNameAr.trim() }),
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setErrorMsg(json.error || 'Impossible d’ajouter cette ville.');
        return;
      }
      setCityName('');
      setCityNameAr('');
      await onRefresh();
      onNotify(
        isAr
          ? `تمت إضافة مدينة « ${json.city.name} ».`
          : `Ville « ${json.city.name} » ajoutée à la bibliothèque.`,
      );
    } finally {
      setAddingCity(false);
    }
  };

  const handleSaveCityEdit = async (city: DepartureCityRecord) => {
    setErrorMsg(null);
    setBusyId(city.id);
    try {
      const resp = await adminFetch(`/api/admin/departure-library/cities/${city.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: editCityName.trim(),
          nameAr: editCityNameAr.trim(),
          isActive: city.isActive,
        }),
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setErrorMsg(json.error || 'Impossible de modifier cette ville.');
        return;
      }
      setEditingCityId(null);
      await onRefresh();
      onNotify(isAr ? 'تم تحديث المدينة.' : 'Ville mise à jour.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleCityActive = async (city: DepartureCityRecord) => {
    setErrorMsg(null);
    setBusyId(city.id);
    try {
      const resp = await adminFetch(`/api/admin/departure-library/cities/${city.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: city.name,
          nameAr: city.nameAr || '',
          isActive: !city.isActive,
        }),
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setErrorMsg(json.error || 'Impossible de changer le statut.');
        return;
      }
      await onRefresh();
      onNotify(
        !city.isActive
          ? isAr
            ? `تم تفعيل « ${city.name} ».`
            : `Ville « ${city.name} » réactivée.`
          : isAr
            ? `تم إيقاف « ${city.name} » مع الحفاظ على السجلات.`
            : `Ville « ${city.name} » désactivée (historique préservé).`,
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteCity = async (city: DepartureCityRecord) => {
    setErrorMsg(null);
    setBusyId(city.id);
    try {
      const resp = await adminFetch(`/api/admin/departure-library/cities/${city.id}`, {
        method: 'DELETE',
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setErrorMsg(json.error || 'Suppression impossible.');
        return;
      }
      setConfirmDeleteCityId(null);
      await onRefresh();
      onNotify(isAr ? 'تم حذف المدينة غير المستخدمة.' : 'Ville inutilisée supprimée.');
    } finally {
      setBusyId(null);
    }
  };

  /* ---------------- MEETING POINT ACTIONS ---------------- */
  const handleAddMeetingPoint = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!effectiveNewMpCityId) {
      setErrorMsg(isAr ? 'اختر مدينة أولاً.' : 'Sélectionnez d’abord une ville.');
      return;
    }
    if (newMpName.trim().length < 2) {
      setErrorMsg(
        isAr
          ? 'اسم نقطة التجمع مطلوب (حرفان على الأقل).'
          : 'Le nom du point de rencontre est requis (min. 2 car.).',
      );
      return;
    }
    setAddingMp(true);
    try {
      const resp = await adminFetch('/api/admin/departure-library/meeting-points', {
        method: 'POST',
        body: JSON.stringify({
          cityId: effectiveNewMpCityId,
          name: newMpName.trim(),
          nameAr: newMpNameAr.trim(),
          defaultTime: newMpTime.trim(),
        }),
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setErrorMsg(json.error || 'Impossible d’ajouter ce point de rencontre.');
        return;
      }
      setNewMpName('');
      setNewMpNameAr('');
      setNewMpTime('');
      await onRefresh();
      onNotify(
        isAr
          ? `تمت إضافة « ${json.meetingPoint.name} ».`
          : `Point « ${json.meetingPoint.name} » ajouté à la bibliothèque.`,
      );
    } finally {
      setAddingMp(false);
    }
  };

  const handleSaveMpEdit = async (mp: MeetingPointRecord) => {
    setErrorMsg(null);
    setBusyId(mp.id);
    try {
      const resp = await adminFetch(`/api/admin/departure-library/meeting-points/${mp.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          cityId: editMpCityId,
          name: editMpName.trim(),
          nameAr: editMpNameAr.trim(),
          defaultTime: editMpTime.trim(),
          isActive: mp.isActive,
        }),
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setErrorMsg(json.error || 'Impossible de modifier ce point.');
        return;
      }
      setEditingMpId(null);
      await onRefresh();
      onNotify(
        isAr
          ? 'تم تحديث نقطة التجمع (مع الحفاظ على الحجوزات السابقة).'
          : 'Point de rencontre mis à jour (réservations existantes préservées).',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleMpActive = async (mp: MeetingPointRecord) => {
    setErrorMsg(null);
    setBusyId(mp.id);
    try {
      const resp = await adminFetch(`/api/admin/departure-library/meeting-points/${mp.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          cityId: mp.cityId,
          name: mp.name,
          nameAr: mp.nameAr || '',
          defaultTime: mp.defaultTime || '',
          isActive: !mp.isActive,
        }),
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setErrorMsg(json.error || 'Impossible de changer le statut.');
        return;
      }
      await onRefresh();
      onNotify(
        !mp.isActive
          ? isAr
            ? `تم تفعيل « ${mp.name} ».`
            : `Point « ${mp.name} » réactivé.`
          : isAr
            ? `تم إيقاف « ${mp.name} » بأمان.`
            : `Point « ${mp.name} » désactivé (séjours et réservations existants préservés).`,
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteMp = async (mp: MeetingPointRecord) => {
    setErrorMsg(null);
    setBusyId(mp.id);
    try {
      const resp = await adminFetch(`/api/admin/departure-library/meeting-points/${mp.id}`, {
        method: 'DELETE',
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setErrorMsg(json.error || 'Suppression impossible.');
        return;
      }
      setConfirmDeleteMpId(null);
      await onRefresh();
      onNotify(isAr ? 'تم حذف نقطة التجمع.' : 'Point de rencontre supprimé.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Overview Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-[11px] font-semibold text-slate-500">
            {isAr ? 'مدن الانطلاق' : 'Villes de départ'}
          </p>
          <p className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{cities.length}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-[11px] font-semibold text-slate-500">
            {isAr ? 'المدن النشطة' : 'Villes actives'}
          </p>
          <p className="text-xl font-bold text-[#119C63] mt-1 tabular-nums">
            {activeCities.length}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-[11px] font-semibold text-slate-500">
            {isAr ? 'نقاط التجمع المسجلة' : 'Points de rencontre'}
          </p>
          <p className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
            {meetingPoints.length}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-[11px] font-semibold text-slate-500">
            {isAr ? 'النقاط النشطة' : 'Points actifs'}
          </p>
          <p className="text-xl font-bold text-[#2D73A5] mt-1 tabular-nums">
            {meetingPoints.filter((m) => m.isActive).length}
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800 flex items-start justify-between gap-2">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-red-500 hover:text-red-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 1. DEPARTURE CITIES LIBRARY */}
      <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#2D73A5]" />
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {isAr ? '1. مكتبة مدن الانطلاق' : '1. Bibliothèque des villes de départ'}
              </h2>
              <p className="text-[11px] text-slate-500">
                {isAr
                  ? 'المدن النشطة تظهر فوراً في نموذج إنشاء وتعديل الرحلات.'
                  : 'Les villes actives sont immédiatement réutilisables lors de la création ou modification de chaque séjour.'}
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleAddCity} className="flex flex-wrap items-center gap-2 bg-slate-50 rounded-xl p-3 border border-slate-200">
          <input
            type="text"
            value={cityName}
            onChange={(e) => setCityName(e.target.value)}
            placeholder={isAr ? 'اسم المدينة (FR) *' : 'Nom de la ville (ex : Tanger) *'}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs w-56"
          />
          <input
            type="text"
            dir="rtl"
            value={cityNameAr}
            onChange={(e) => setCityNameAr(e.target.value)}
            placeholder="الاسم بالعربية (اختياري)"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs w-48"
          />
          <button
            type="submit"
            disabled={addingCity}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2D73A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#235D87] disabled:opacity-60 cursor-pointer"
          >
            {addingCity ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
            <span>{isAr ? 'إضافة مدينة' : 'Ajouter une ville'}</span>
          </button>
        </form>

        <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
          {cities.map((city) => {
            const mpCount = usage.cityMeetingPointsCount[city.id] || 0;
            const tripCount = usage.cityTripsCount[city.id] || 0;
            const bookingCount = usage.cityBookingsCount[city.id] || 0;
            const isInUse = mpCount > 0 || tripCount > 0 || bookingCount > 0;
            const isEditing = editingCityId === city.id;
            const isConfirmingDel = confirmDeleteCityId === city.id;

            return (
              <div
                key={city.id}
                className={`px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs ${
                  city.isActive ? 'bg-white' : 'bg-slate-50/80'
                }`}
              >
                {isEditing ? (
                  <div className="flex flex-wrap items-center gap-2 flex-1">
                    <input
                      type="text"
                      value={editCityName}
                      onChange={(e) => setEditCityName(e.target.value)}
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs w-44"
                    />
                    <input
                      type="text"
                      dir="rtl"
                      value={editCityNameAr}
                      onChange={(e) => setEditCityNameAr(e.target.value)}
                      placeholder="الاسم بالعربية"
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs w-40"
                    />
                    <button
                      type="button"
                      disabled={busyId === city.id}
                      onClick={() => void handleSaveCityEdit(city)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#119C63] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{isAr ? 'حفظ' : 'Enregistrer'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingCityId(null)}
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 cursor-pointer"
                    >
                      {isAr ? 'إلغاء' : 'Annuler'}
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                    <span className="font-bold text-slate-900">{city.name}</span>
                    {city.nameAr && (
                      <span className="text-slate-500" dir="rtl">
                        ({city.nameAr})
                      </span>
                    )}
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                        city.isActive
                          ? 'bg-emerald-50 text-[#119C63] border border-emerald-200'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {city.isActive ? (isAr ? 'نشطة' : 'Active') : isAr ? 'موقوفة' : 'Inactive'}
                    </span>
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      {mpCount} pt(s) · {tripCount} séjour(s) · {bookingCount} résa(s)
                    </span>
                  </div>
                )}

                {!isEditing && (
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCityId(city.id);
                        setEditCityName(city.name);
                        setEditCityNameAr(city.nameAr || '');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>{isAr ? 'تعديل' : 'Modifier'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === city.id}
                      onClick={() => void handleToggleCityActive(city)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer ${
                        city.isActive
                          ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                          : 'border-emerald-200 bg-emerald-50 text-[#119C63] hover:bg-emerald-100'
                      }`}
                    >
                      <Power className="w-3 h-3" />
                      <span>
                        {city.isActive
                          ? isAr
                            ? 'إيقاف'
                            : 'Désactiver'
                          : isAr
                            ? 'تفعيل'
                            : 'Activer'}
                      </span>
                    </button>
                    {isInUse ? (
                      <span
                        title={
                          isAr
                            ? 'مستخدمة في رحلات أو نقاط تجمع أو حجوزات — استخدم الإيقاف لحماية السجل'
                            : 'Liée à des points, séjours ou réservations — utilisez Désactiver'
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1.5 text-[11px] font-medium text-slate-500"
                      >
                        <ShieldAlert className="w-3 h-3" />
                        <span>{isAr ? 'محمية' : 'Protégée'}</span>
                      </span>
                    ) : isConfirmingDel ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={busyId === city.id}
                          onClick={() => void handleDeleteCity(city)}
                          className="rounded-lg bg-red-600 px-2.5 py-1.5 text-[11px] font-semibold text-white cursor-pointer"
                        >
                          {isAr ? 'تأكيد الحذف' : 'Confirmer'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteCityId(null)}
                          className="rounded-lg border border-slate-200 px-2 py-1.5 text-[11px] text-slate-600 cursor-pointer"
                        >
                          {isAr ? 'إلغاء' : 'Annuler'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteCityId(city.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-[11px] font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>{isAr ? 'حذف' : 'Supprimer'}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. MEETING POINTS LIBRARY */}
      <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#119C63]" />
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {isAr
                  ? '2. مكتبة نقاط التجمع ومواقع الانطلاق'
                  : '2. Bibliothèque centrale des points de rencontre'}
              </h2>
              <p className="text-[11px] text-slate-500">
                {isAr
                  ? 'ابحث وعدّل نقاط التجمع؛ النقاط المرتبطة برحلات أو حجوزات محمية بالإيقاف الآمن دون المساس بالسجلات السابقة.'
                  : 'Recherchez, ajoutez ou modifiez vos points de rendez-vous. Les modifications n’altèrent jamais les réservations historiques.'}
              </p>
            </div>
          </div>
        </div>

        {/* Add new meeting point */}
        <form
          onSubmit={handleAddMeetingPoint}
          className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5"
        >
          <p className="text-xs font-bold text-slate-800">
            {isAr ? 'إضافة نقطة تجمع جديدة للمكتبة' : 'Ajouter un nouveau point de rencontre'}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
            <select
              value={effectiveNewMpCityId}
              onChange={(e) => setNewMpCityId(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs"
            >
              {cities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {!c.isActive ? '(Inactive)' : ''}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={newMpName}
              onChange={(e) => setNewMpName(e.target.value)}
              placeholder={isAr ? 'اسم نقطة التجمع *' : 'Lieu exact (ex : Marjane Hay Hassani) *'}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs lg:col-span-2"
            />
            <input
              type="text"
              dir="rtl"
              value={newMpNameAr}
              onChange={(e) => setNewMpNameAr(e.target.value)}
              placeholder="الاسم بالعربية (اختياري)"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs"
            />
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newMpTime}
                onChange={(e) => setNewMpTime(e.target.value)}
                placeholder="Heure (06:30)"
                className="w-28 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={addingMp}
                className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#119C63] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0D8252] disabled:opacity-60 cursor-pointer shrink-0"
              >
                {addingMp ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                <span>{isAr ? 'إضافة' : 'Ajouter'}</span>
              </button>
            </div>
          </div>
        </form>

        {/* Search & Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isAr
                  ? 'ابحث بالاسم أو المدينة...'
                  : 'Rechercher par nom de point ou ville...'
              }
              className="w-full rounded-lg border border-slate-200 ps-8 pe-3 py-2 text-xs bg-white"
            />
          </div>
          <select
            value={filterCityId}
            onChange={(e) => setFilterCityId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700"
          >
            <option value="all">{isAr ? 'جميع المدن' : 'Toutes les villes'}</option>
            {cities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as 'all' | 'active' | 'inactive')}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700"
          >
            <option value="all">{isAr ? 'الكل' : 'Tous les statuts'}</option>
            <option value="active">{isAr ? 'النشطة فقط' : 'Actifs uniquement'}</option>
            <option value="inactive">{isAr ? 'الموقوفة فقط' : 'Inactifs uniquement'}</option>
          </select>
        </div>

        {/* Meeting Points List */}
        {filteredMeetingPoints.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
            {isAr
              ? 'لا توجد نقاط تجمع مطابقة لمعايير البحث.'
              : 'Aucun point de rencontre ne correspond à vos filtres.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
            {filteredMeetingPoints.map((mp) => {
              const tripCount = usage.meetingPointTripsCount[mp.id] || 0;
              const bookingCount = usage.meetingPointBookingsCount[mp.id] || 0;
              const isInUse = tripCount > 0 || bookingCount > 0;
              const isEditing = editingMpId === mp.id;
              const isConfirmingDel = confirmDeleteMpId === mp.id;

              return (
                <div
                  key={mp.id}
                  className={`px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs ${
                    mp.isActive ? 'bg-white' : 'bg-slate-50/80'
                  }`}
                >
                  {isEditing ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 flex-1">
                      <select
                        value={editMpCityId}
                        onChange={(e) => setEditMpCityId(e.target.value)}
                        className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                      >
                        {cities.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={editMpName}
                        onChange={(e) => setEditMpName(e.target.value)}
                        className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        dir="rtl"
                        value={editMpNameAr}
                        onChange={(e) => setEditMpNameAr(e.target.value)}
                        placeholder="الاسم بالعربية"
                        className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        value={editMpTime}
                        onChange={(e) => setEditMpTime(e.target.value)}
                        placeholder="Heure (opt.)"
                        className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                      />
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyId === mp.id}
                          onClick={() => void handleSaveMpEdit(mp)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#119C63] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{isAr ? 'حفظ' : 'Enregistrer'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingMpId(null)}
                          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 cursor-pointer"
                        >
                          {isAr ? 'إلغاء' : 'Annuler'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span className="rounded-md bg-[#2D73A5]/10 text-[#2D73A5] px-2 py-0.5 text-[11px] font-bold">
                        {mp.cityName}
                      </span>
                      <span className="font-bold text-slate-900">{mp.name}</span>
                      {mp.nameAr && (
                        <span className="text-slate-500" dir="rtl">
                          ({mp.nameAr})
                        </span>
                      )}
                      {mp.defaultTime && (
                        <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10.5px] font-semibold text-slate-700 tabular-nums">
                          <Clock className="w-2.5 h-2.5" />
                          {mp.defaultTime}
                        </span>
                      )}
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                          mp.isActive
                            ? 'bg-emerald-50 text-[#119C63] border border-emerald-200'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {mp.isActive ? (isAr ? 'نشط' : 'Actif') : isAr ? 'موقوف' : 'Inactif'}
                      </span>
                      <span className="text-[11px] text-slate-500 tabular-nums">
                        {tripCount} séjour(s) · {bookingCount} résa(s)
                      </span>
                    </div>
                  )}

                  {!isEditing && (
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMpId(mp.id);
                          setEditMpCityId(mp.cityId);
                          setEditMpName(mp.name);
                          setEditMpNameAr(mp.nameAr || '');
                          setEditMpTime(mp.defaultTime || '');
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>{isAr ? 'تعديل' : 'Modifier'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === mp.id}
                        onClick={() => void handleToggleMpActive(mp)}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer ${
                          mp.isActive
                            ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                            : 'border-emerald-200 bg-emerald-50 text-[#119C63] hover:bg-emerald-100'
                        }`}
                      >
                        <Power className="w-3 h-3" />
                        <span>
                          {mp.isActive
                            ? isAr
                              ? 'إيقاف'
                              : 'Désactiver'
                            : isAr
                              ? 'تفعيل'
                              : 'Activer'}
                        </span>
                      </button>
                      {isInUse ? (
                        <span
                          title={
                            isAr
                              ? 'مرتبطة برحلات أو حجوزات — استخدم الإيقاف الآمن للحفاظ على السجل'
                              : 'Utilisé par des séjours ou réservations — utilisez Désactiver pour préserver l’historique'
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1.5 text-[11px] font-medium text-slate-500"
                        >
                          <ShieldAlert className="w-3 h-3" />
                          <span>{isAr ? 'محمية' : 'Utilisé · Protégé'}</span>
                        </span>
                      ) : isConfirmingDel ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={busyId === mp.id}
                            onClick={() => void handleDeleteMp(mp)}
                            className="rounded-lg bg-red-600 px-2.5 py-1.5 text-[11px] font-semibold text-white cursor-pointer"
                          >
                            {isAr ? 'تأكيد الحذف' : 'Confirmer'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteMpId(null)}
                            className="rounded-lg border border-slate-200 px-2 py-1.5 text-[11px] text-slate-600 cursor-pointer"
                          >
                            {isAr ? 'إلغاء' : 'Annuler'}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteMpId(mp.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-[11px] font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>{isAr ? 'حذف' : 'Supprimer'}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

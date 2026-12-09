import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Calendar,
  Check,
  Clock,
  GripVertical,
  Loader2,
  MapPin,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Star,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  DEFAULT_DEPARTURE_CITIES,
  formatDestinationsRoute,
  formatIsoToShortDisplay,
  generateDepartureFrequencyLabels,
  generateDurationLabels,
  getDepartureSeatStats,
  getScheduledDepartureOccurrences,
  normalizeDateToIso,
  ORDERED_WEEKDAYS,
  sortWeekdaysOrdered,
  WEEKDAY_NAMES,
} from '../lib/tripScheduling';
import {
  formatMeetingPointsSummary,
  normalizeLibraryText,
} from '../lib/departureLibrary';
import type {
  BookingRequest,
  DepartureCityRecord,
  Destination,
  MeetingPointRecord,
  TripDepartureMode,
  TripDepartureSchedule,
  TripDestinationStop,
  TripMeetingPointAssignment,
  WeekdayKey,
} from '../types/smartorga';

/* ==================== 1. MULTI-DESTINATION BUILDER ==================== */

interface MultiDestinationBuilderProps {
  stops: TripDestinationStop[];
  catalogDestinations: Destination[];
  onChange: (nextStops: TripDestinationStop[]) => void;
  isAr: boolean;
}

export const MultiDestinationBuilder: React.FC<MultiDestinationBuilderProps> = ({
  stops,
  catalogDestinations,
  onChange,
  isAr,
}) => {
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [selectedCatalogSlug, setSelectedCatalogSlug] = useState('');

  const ordered = useMemo(
    () => [...stops].sort((a, b) => a.sortOrder - b.sortOrder),
    [stops],
  );

  const normalizeStops = (list: TripDestinationStop[]): TripDestinationStop[] => {
    const mapped = list.map((s, idx) => ({ ...s, sortOrder: idx }));
    if (mapped.length > 0 && !mapped.some((s) => s.isPrimary)) {
      mapped[0].isPrimary = true;
    }
    return mapped;
  };

  const addBlankStop = () => {
    const newStop: TripDestinationStop = {
      id: `stop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      nameFr: '',
      nameAr: '',
      isPrimary: ordered.length === 0,
      sortOrder: ordered.length,
    };
    onChange(normalizeStops([...ordered, newStop]));
  };

  const addCatalogStop = (slug: string) => {
    if (!slug) return;
    const cat = catalogDestinations.find((d) => d.slug === slug);
    if (!cat) return;
    const newStop: TripDestinationStop = {
      id: `stop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      slug: cat.slug,
      nameFr: cat.nameFr,
      nameAr: cat.nameAr,
      isPrimary: ordered.length === 0,
      sortOrder: ordered.length,
    };
    onChange(normalizeStops([...ordered, newStop]));
    setSelectedCatalogSlug('');
  };

  const updateStop = (idx: number, patch: Partial<TripDestinationStop>) => {
    const next = ordered.map((s, i) => (i === idx ? { ...s, ...patch } : s));
    onChange(normalizeStops(next));
  };

  const setPrimaryStop = (idx: number) => {
    const next = ordered.map((s, i) => ({ ...s, isPrimary: i === idx }));
    onChange(normalizeStops(next));
  };

  const removeStop = (idx: number) => {
    const next = ordered.filter((_, i) => i !== idx);
    onChange(normalizeStops(next));
  };

  const moveStop = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= ordered.length || fromIdx === toIdx) return;
    const next = [...ordered];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    onChange(normalizeStops(next));
  };

  const routePreviewFr = formatDestinationsRoute(ordered, 'fr', ' → ');
  const routePreviewAr = formatDestinationsRoute(ordered, 'ar', ' ← ');

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MapPin className="w-4 h-4 text-[#2D73A5]" />
          <div>
            <h4 className="text-xs font-bold text-slate-900">
              {isAr ? 'الوجهات ومحطات المسار (متعددة وقابلة للترتيب)' : 'Destinations & Itinéraire des étapes *'}
            </h4>
            <p className="text-[11px] text-slate-500">
              {isAr
                ? 'أضف وجهة أو أكثر بالفرنسية والعربية، رتّبها بالسحب وحدد الوجهة الرئيسية.'
                : 'Ajoutez une ou plusieurs destinations (FR/AR), réorganisez l’ordre par glisser-déposer et définissez la destination principale.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {catalogDestinations.length > 0 && (
            <select
              value={selectedCatalogSlug}
              onChange={(e) => addCatalogStop(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
            >
              <option value="">{isAr ? '+ إضافة من الكتالوج...' : '+ Depuis le catalogue...'}</option>
              {catalogDestinations.map((d) => (
                <option key={d.id} value={d.slug}>
                  {isAr ? d.nameAr : d.nameFr}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={addBlankStop}
            className="inline-flex items-center gap-1 rounded-lg bg-[#2D73A5] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#235D87] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isAr ? 'إضافة وجهة' : 'Ajouter une destination'}</span>
          </button>
        </div>
      </div>

      {ordered.length === 0 ? (
        <div className="rounded-lg border border-dashed border-amber-300 bg-amber-50 p-3 text-xs text-amber-800 flex items-center justify-between gap-2">
          <span>
            {isAr ? 'أضف وجهة واحدة على الأقل لهذه الرحلة.' : 'Ajoutez au moins une destination pour ce séjour.'}
          </span>
          <button
            type="button"
            onClick={addBlankStop}
            className="rounded-md bg-white border border-amber-300 px-2.5 py-1 font-semibold text-amber-900 cursor-pointer"
          >
            + Ajouter
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {ordered.map((stop, idx) => (
            <div
              key={stop.id}
              draggable
              onDragStart={() => setDragIdx(idx)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (dragIdx !== null) {
                  moveStop(dragIdx, idx);
                  setDragIdx(null);
                }
              }}
              onDragEnd={() => setDragIdx(null)}
              className={`rounded-xl border bg-white p-2.5 flex flex-col lg:flex-row lg:items-center gap-2 transition-colors ${
                dragIdx === idx
                  ? 'border-[#2D73A5] ring-2 ring-[#2D73A5]/20 opacity-80'
                  : stop.isPrimary
                    ? 'border-[#2D73A5]/45 bg-[#EEF5FA]/25'
                    : 'border-slate-200'
              }`}
            >
              <div className="flex items-center gap-1.5 shrink-0">
                <span
                  title="Glisser-déposer pour réorganiser"
                  className="p-1 text-slate-400 hover:text-slate-600 cursor-grab active:cursor-grabbing"
                >
                  <GripVertical className="w-4 h-4" />
                </span>
                <span className="w-5 h-5 rounded-full bg-slate-100 text-[11px] font-bold text-slate-700 flex items-center justify-center tabular-nums">
                  {idx + 1}
                </span>
                <button
                  type="button"
                  onClick={() => setPrimaryStop(idx)}
                  title={isAr ? 'تحديد كوجهة رئيسية' : 'Définir comme destination principale'}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold border cursor-pointer transition-colors ${
                    stop.isPrimary
                      ? 'bg-[#2D73A5] text-white border-[#2D73A5]'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Star className={`w-3 h-3 ${stop.isPrimary ? 'fill-current' : ''}`} />
                  <span>{stop.isPrimary ? (isAr ? 'رئيسية' : 'Principale') : (isAr ? 'تعيين رئيسية' : 'Principale ?')}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 flex-1">
                <input
                  type="text"
                  placeholder="Destination (FR) ex : Tanger *"
                  value={stop.nameFr}
                  onChange={(e) => updateStop(idx, { nameFr: e.target.value })}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-white"
                />
                <input
                  type="text"
                  dir="rtl"
                  placeholder="الوجهة بالعربية مثال: طنجة *"
                  value={stop.nameAr}
                  onChange={(e) => updateStop(idx, { nameAr: e.target.value })}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-white"
                />
                <select
                  value={stop.slug || ''}
                  onChange={(e) => updateStop(idx, { slug: e.target.value || undefined })}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-white text-slate-700"
                >
                  <option value="">{isAr ? 'ربط بفلتر البحث (اختياري)' : 'Filtre catalogue (optionnel)'}</option>
                  {catalogDestinations.map((d) => (
                    <option key={d.id} value={d.slug}>
                      {isAr ? d.nameAr : d.nameFr}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1 justify-end shrink-0">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveStop(idx, idx - 1)}
                  title="Monter"
                  className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-30 cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === ordered.length - 1}
                  onClick={() => moveStop(idx, idx + 1)}
                  title="Descendre"
                  className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-30 cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={ordered.length <= 1}
                  onClick={() => removeStop(idx)}
                  title="Supprimer"
                  className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-30 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {(routePreviewFr || routePreviewAr) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1 text-[11px]">
          <div className="rounded-lg bg-white border border-slate-200 px-3 py-1.5 text-slate-700">
            <span className="font-semibold text-slate-500">Aperçu itinéraire (FR) : </span>
            <span className="font-bold text-slate-900">{routePreviewFr || '—'}</span>
          </div>
          <div dir="rtl" className="rounded-lg bg-white border border-slate-200 px-3 py-1.5 text-slate-700">
            <span className="font-semibold text-slate-500">معاينة المسار (AR) : </span>
            <span className="font-bold text-slate-900">{routePreviewAr || '—'}</span>
          </div>
        </div>
      )}
    </div>
  );
};

/* ==================== 2. DURATION AUTO-GENERATOR ==================== */

interface DurationAutoGeneratorProps {
  durationDays: number | null | undefined;
  durationNights: number | null | undefined;
  durationAutoGenerate: boolean;
  durationFr: string;
  durationAr: string;
  onChange: (patch: {
    durationDays?: number | null;
    durationNights?: number | null;
    durationAutoGenerate?: boolean;
    durationFr?: string;
    durationAr?: string;
  }) => void;
  isAr: boolean;
}

export const DurationAutoGenerator: React.FC<DurationAutoGeneratorProps> = ({
  durationDays,
  durationNights,
  durationAutoGenerate,
  durationFr,
  durationAr,
  onChange,
  isAr,
}) => {
  const daysVal = durationDays ?? '';
  const nightsVal = durationNights ?? '';

  const invalidNights =
    typeof durationDays === 'number' &&
    typeof durationNights === 'number' &&
    durationNights > durationDays;

  const handleNumbersChange = (nextDays: number | null, nextNights: number | null) => {
    const patch: Parameters<typeof onChange>[0] = {
      durationDays: nextDays,
      durationNights: nextNights,
    };
    if (
      durationAutoGenerate &&
      typeof nextDays === 'number' &&
      nextDays >= 1 &&
      (nextNights === null || (nextNights >= 0 && nextNights <= nextDays))
    ) {
      const generated = generateDurationLabels(nextDays, nextNights ?? Math.max(0, nextDays - 1));
      if (generated) {
        patch.durationFr = generated.durationFr;
        patch.durationAr = generated.durationAr;
      }
    }
    onChange(patch);
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-[#2D73A5]" />
          <h4 className="text-xs font-bold text-slate-900">
            {isAr ? 'المدة الزمنية (توليد تلقائي بالفرنسية والعربية)' : 'Durée du séjour (génération automatique FR & AR)'}
          </h4>
        </div>
        <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={durationAutoGenerate}
            onChange={(e) => {
              const checked = e.target.checked;
              const patch: Parameters<typeof onChange>[0] = { durationAutoGenerate: checked };
              if (checked && typeof durationDays === 'number' && durationDays >= 1) {
                const generated = generateDurationLabels(
                  durationDays,
                  typeof durationNights === 'number' ? durationNights : Math.max(0, durationDays - 1),
                );
                if (generated) {
                  patch.durationFr = generated.durationFr;
                  patch.durationAr = generated.durationAr;
                }
              }
              onChange(patch);
            }}
          />
          <span className="font-semibold">
            {isAr ? 'توليد النصوص تلقائياً' : 'Générer automatiquement FR / AR'}
          </span>
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
            {isAr ? 'عدد الأيام *' : 'Nombre de jours *'}
          </label>
          <input
            type="number"
            min={1}
            max={90}
            value={daysVal}
            onChange={(e) => {
              const raw = e.target.value;
              const d = raw === '' ? null : Math.max(1, Math.floor(Number(raw)));
              const currentNights =
                typeof durationNights === 'number'
                  ? durationNights
                  : d !== null
                    ? Math.max(0, d - 1)
                    : null;
              const clampedNights =
                d !== null && currentNights !== null && currentNights > d ? Math.max(0, d - 1) : currentNights;
              handleNumbersChange(d, clampedNights);
            }}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs tabular-nums"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
            {isAr ? 'عدد الليالي *' : 'Nombre de nuits *'}
          </label>
          <input
            type="number"
            min={0}
            max={typeof durationDays === 'number' ? durationDays : 90}
            value={nightsVal}
            onChange={(e) => {
              const raw = e.target.value;
              const n = raw === '' ? null : Math.max(0, Math.floor(Number(raw)));
              handleNumbersChange(durationDays ?? null, n);
            }}
            className={`w-full rounded-lg border bg-white px-3 py-2 text-xs tabular-nums ${
              invalidNights ? 'border-red-400' : 'border-slate-200'
            }`}
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
            Durée affichée (FR) *
          </label>
          <input
            type="text"
            value={durationFr}
            onChange={(e) => onChange({ durationFr: e.target.value, durationAutoGenerate: false })}
            className={`w-full rounded-lg border px-3 py-2 text-xs ${
              durationAutoGenerate
                ? 'border-slate-200 bg-slate-50 text-slate-800 font-semibold'
                : 'border-slate-200 bg-white text-slate-900'
            }`}
          />
        </div>

        <div dir="rtl">
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
            المدة المعروضة (AR) *
          </label>
          <input
            type="text"
            value={durationAr}
            onChange={(e) => onChange({ durationAr: e.target.value, durationAutoGenerate: false })}
            className={`w-full rounded-lg border px-3 py-2 text-xs ${
              durationAutoGenerate
                ? 'border-slate-200 bg-slate-50 text-slate-800 font-semibold'
                : 'border-slate-200 bg-white text-slate-900'
            }`}
          />
        </div>
      </div>

      {!durationAutoGenerate && (
        <p className="text-[11px] text-slate-500">
          {isAr
            ? 'الوضع اليدوي مفعّل: لن يتم استبدال النصوص المعدّلة يدوياً تلقائياً.'
            : 'Mode manuel actif : vos traductions FR/AR personnalisées sont conservées sans écrasement.'}
        </p>
      )}

      {invalidNights && (
        <p className="text-xs text-red-600 flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5" />
          <span>
            {isAr
              ? 'لا يمكن أن يتجاوز عدد الليالي عدد الأيام.'
              : 'Le nombre de nuits ne peut pas dépasser le nombre de jours.'}
          </span>
        </p>
      )}
    </div>
  );
};

/* ==================== 3. FLEXIBLE DEPARTURE SCHEDULE & CAPACITY ==================== */

interface DepartureScheduleBuilderProps {
  tripId?: string;
  schedule: TripDepartureSchedule;
  departureFrequencyFr: string;
  departureFrequencyAr: string;
  maxCapacity: number;
  bookings?: BookingRequest[];
  onChange: (patch: {
    departureSchedule?: TripDepartureSchedule;
    departureFrequencyFr?: string;
    departureFrequencyAr?: string;
    nextDepartureDate?: string;
    upcomingDates?: string[];
    maxCapacity?: number;
  }) => void;
  isAr: boolean;
}

export const DepartureScheduleBuilder: React.FC<DepartureScheduleBuilderProps> = ({
  tripId,
  schedule,
  departureFrequencyFr,
  departureFrequencyAr,
  maxCapacity,
  bookings = [],
  onChange,
  isAr,
}) => {
  const [newMultiDate, setNewMultiDate] = useState('');

  const applyScheduleUpdate = (nextSchedule: TripDepartureSchedule, syncFrequencyText = true) => {
    const generatedFreq = generateDepartureFrequencyLabels(nextSchedule);
    const upcoming = getScheduledDepartureOccurrences(
      {
        departureSchedule: nextSchedule,
        upcomingDates: [],
        departureFrequencyFr: generatedFreq.departureFrequencyFr,
        departureFrequencyAr: generatedFreq.departureFrequencyAr,
        isAvailable: true,
      },
      { horizonDays: 180, maxOccurrences: 24 },
    );

    const patch: Parameters<typeof onChange>[0] = {
      departureSchedule: nextSchedule,
      nextDepartureDate: upcoming[0] || '',
      upcomingDates: upcoming.slice(0, 12),
    };
    if (syncFrequencyText) {
      patch.departureFrequencyFr = generatedFreq.departureFrequencyFr;
      patch.departureFrequencyAr = generatedFreq.departureFrequencyAr;
    }
    onChange(patch);
  };

  const handleModeChange = (nextMode: TripDepartureMode) => {
    const nextSchedule: TripDepartureSchedule = {
      ...schedule,
      mode: nextMode,
      weekdays:
        nextMode === 'recurring_weekly'
          ? schedule.weekdays && schedule.weekdays.length > 0
            ? schedule.weekdays
            : ['fri']
          : schedule.weekdays,
      specificDates:
        nextMode === 'multiple_dates'
          ? schedule.specificDates && schedule.specificDates.length > 0
            ? schedule.specificDates
            : schedule.specificDate
              ? [schedule.specificDate]
              : []
          : schedule.specificDates,
    };
    applyScheduleUpdate(nextSchedule, true);
  };

  const toggleWeekday = (wd: WeekdayKey) => {
    const current = schedule.weekdays || [];
    const exists = current.includes(wd);
    const nextWeekdays = exists
      ? current.filter((w) => w !== wd)
      : sortWeekdaysOrdered([...current, wd]);
    applyScheduleUpdate({ ...schedule, mode: 'recurring_weekly', weekdays: nextWeekdays }, true);
  };

  const addSpecificMultiDate = () => {
    const iso = normalizeDateToIso(newMultiDate);
    if (!iso) return;
    const current = schedule.specificDates || [];
    if (!current.includes(iso)) {
      const nextDates = [...current, iso].sort();
      applyScheduleUpdate({ ...schedule, mode: 'multiple_dates', specificDates: nextDates }, true);
    }
    setNewMultiDate('');
  };

  const removeSpecificMultiDate = (iso: string) => {
    const nextDates = (schedule.specificDates || []).filter((d) => d !== iso);
    applyScheduleUpdate({ ...schedule, mode: 'multiple_dates', specificDates: nextDates }, true);
  };

  // Compute confirmed occupancy STRICTLY per departure date (ignoring cancelled bookings!)
  const perDateOccupancy = useMemo(() => {
    const map: Record<string, number> = {};
    if (!tripId) return map;
    for (const b of bookings) {
      if (b.tripId !== tripId || b.status !== 'confirmed') continue;
      const iso = normalizeDateToIso(b.preferredDeparture);
      if (!iso) continue;
      map[iso] = (map[iso] || 0) + Math.max(0, Number(b.travelersCount) || 0);
    }
    return map;
  }, [bookings, tripId]);

  const previewDates = useMemo(() => {
    const generated = getScheduledDepartureOccurrences(
      {
        departureSchedule: schedule,
        upcomingDates: [],
        departureFrequencyFr,
        departureFrequencyAr,
        isAvailable: true,
      },
      { horizonDays: 120, maxOccurrences: 8, includeUnavailable: true },
    );
    const bookedDates = Object.keys(perDateOccupancy);
    return Array.from(new Set([...generated, ...bookedDates])).sort().slice(0, 12);
  }, [schedule, departureFrequencyFr, departureFrequencyAr, perDateOccupancy]);

  const modes: Array<{ key: TripDepartureMode; titleFr: string; titleAr: string; descFr: string; descAr: string }> = [
    {
      key: 'single_date',
      titleFr: 'Date précise unique',
      titleAr: 'تاريخ محدد واحد',
      descFr: 'Un seul départ à une date exacte du calendrier',
      descAr: 'انطلاق واحد في تاريخ محدد',
    },
    {
      key: 'multiple_dates',
      titleFr: 'Plusieurs dates précises',
      titleAr: 'عدة تواريخ محددة',
      descFr: 'Liste de dates exactes gérées séparément',
      descAr: 'مجموعة تواريخ مستقلة',
    },
    {
      key: 'recurring_weekly',
      titleFr: 'Départ récurrent hebdomadaire',
      titleAr: 'انطلاق أسبوعي متكرر',
      descFr: 'Chaque semaine selon un ou plusieurs jours choisis',
      descAr: 'كل أسبوع حسب الأيام المختارة',
    },
  ];

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-[#119C63]" />
          <div>
            <h4 className="text-xs font-bold text-slate-900">
              {isAr ? 'برمجة مواعيد الانطلاق والسعة لكل رحلة' : 'Planification des départs & Capacité par départ'}
            </h4>
            <p className="text-[11px] text-slate-500">
              {isAr
                ? 'اختر نمط الجدولة المناسب؛ لكل تاريخ انطلاق عداد مقاعد مستقل.'
                : 'Choisissez le mode de planification adapté ; chaque date de départ suit ses propres places restantes.'}
            </p>
          </div>
        </div>
      </div>

      {/* Mode Selector */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        {modes.map((m) => {
          const active = schedule.mode === m.key;
          return (
            <button
              key={m.key}
              type="button"
              onClick={() => handleModeChange(m.key)}
              className={`text-start rounded-xl border p-3 transition-all cursor-pointer ${
                active
                  ? 'border-[#2D73A5] bg-white ring-2 ring-[#2D73A5]/15 shadow-xs'
                  : 'border-slate-200 bg-white/70 hover:bg-white'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900">
                  {isAr ? m.titleAr : m.titleFr}
                </span>
                <span
                  className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                    active ? 'border-[#2D73A5] bg-[#2D73A5] text-white' : 'border-slate-300'
                  }`}
                >
                  {active && <Check className="w-2.5 h-2.5" />}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">{isAr ? m.descAr : m.descFr}</p>
            </button>
          );
        })}
      </div>

      {/* Mode A: Single Specific Date */}
      {schedule.mode === 'single_date' && (
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2">
          <label className="block text-xs font-semibold text-slate-700">
            {isAr ? 'تاريخ الانطلاق المحدد *' : 'Date de départ précise *'}
          </label>
          <input
            type="date"
            value={schedule.specificDate || ''}
            onChange={(e) =>
              applyScheduleUpdate({ ...schedule, mode: 'single_date', specificDate: e.target.value }, true)
            }
            className="w-full sm:w-64 rounded-lg border border-slate-200 px-3 py-2 text-xs tabular-nums"
          />
          {!schedule.specificDate && (
            <p className="text-[11px] text-amber-700">
              {isAr ? 'يرجى تحديد تاريخ الانطلاق.' : 'Sélectionnez la date exacte du départ.'}
            </p>
          )}
        </div>
      )}

      {/* Mode B: Multiple Specific Dates */}
      {schedule.mode === 'multiple_dates' && (
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3">
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isAr ? 'إضافة تاريخ انطلاق' : 'Ajouter une date de départ'}
              </label>
              <input
                type="date"
                value={newMultiDate}
                onChange={(e) => setNewMultiDate(e.target.value)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs tabular-nums"
              />
            </div>
            <button
              type="button"
              onClick={addSpecificMultiDate}
              disabled={!newMultiDate}
              className="inline-flex items-center gap-1 rounded-lg bg-[#2D73A5] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#235D87] disabled:opacity-45 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isAr ? 'إضافة التاريخ' : 'Ajouter cette date'}</span>
            </button>
          </div>

          {(schedule.specificDates || []).length === 0 ? (
            <p className="text-xs text-amber-700">
              {isAr ? 'أضف تاريخاً واحداً على الأقل.' : 'Ajoutez au moins une date de départ.'}
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {(schedule.specificDates || []).map((iso) => (
                <span
                  key={iso}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-xs font-semibold text-emerald-900 tabular-nums"
                >
                  <span>{formatIsoToShortDisplay(iso, isAr ? 'ar' : 'fr')}</span>
                  <button
                    type="button"
                    onClick={() => removeSpecificMultiDate(iso)}
                    className="text-emerald-700 hover:text-red-600 cursor-pointer"
                    aria-label={`Retirer ${iso}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Mode C: Recurring Weekly */}
      {schedule.mode === 'recurring_weekly' && (
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3">
          {/* Status + Pause/Resume Control */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-bold ${
                  schedule.isPaused
                    ? 'bg-amber-100 text-amber-800 border border-amber-200'
                    : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    schedule.isPaused ? 'bg-amber-500' : 'bg-[#119C63]'
                  }`}
                />
                <span>
                  {schedule.isPaused
                    ? isAr
                      ? 'التكرار متوقف مؤقتاً'
                      : 'Planification en pause'
                    : schedule.endDate
                      ? isAr
                        ? `التكرار نشط إلى ${formatIsoToShortDisplay(schedule.endDate, 'ar')}`
                        : `Active jusqu’au ${formatIsoToShortDisplay(schedule.endDate, 'fr')}`
                      : isAr
                        ? 'نشطة — تكرار مستمر'
                        : 'Active — Répétition continue'}
                </span>
              </span>
            </div>

            <button
              type="button"
              onClick={() =>
                applyScheduleUpdate(
                  {
                    ...schedule,
                    mode: 'recurring_weekly',
                    isPaused: !schedule.isPaused,
                  },
                  false,
                )
              }
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                schedule.isPaused
                  ? 'border-[#119C63] bg-[#119C63] text-white hover:bg-[#0D8252]'
                  : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
              }`}
            >
              {schedule.isPaused ? (
                <>
                  <Play className="w-3.5 h-3.5" />
                  <span>{isAr ? 'استئناف التكرار' : 'Reprendre la récurrence'}</span>
                </>
              ) : (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  <span>{isAr ? 'إيقاف التكرار مؤقتاً' : 'Mettre en pause'}</span>
                </>
              )}
            </button>
          </div>

          {schedule.isPaused && (
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-900">
              {isAr
                ? 'التكرار الأسبوعي متوقف مؤقتاً: لن تظهر مواعيد جديدة للعملاء، مع الحفاظ الكامل على الحجوزات السابقة وحالة نشر الرحلة.'
                : 'La récurrence hebdomadaire est en pause : aucune nouvelle occurrence future n’est générée, tout en conservant les réservations existantes et le statut de publication du séjour.'}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              {isAr ? 'أيام الانطلاق الأسبوعية (اختر يوماً أو أكثر) *' : 'Jours de départ chaque semaine (sélection simple ou multiple) *'}
            </label>
            <div className="flex flex-wrap gap-2">
              {ORDERED_WEEKDAYS.map((wd) => {
                const selected = (schedule.weekdays || []).includes(wd);
                return (
                  <button
                    key={wd}
                    type="button"
                    onClick={() => toggleWeekday(wd)}
                    aria-pressed={selected}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#119C63] bg-[#119C63] text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {isAr ? WEEKDAY_NAMES[wd].fullAr : WEEKDAY_NAMES[wd].fullFr}
                  </button>
                );
              })}
            </div>
            {(schedule.weekdays || []).length === 0 && (
              <p className="text-[11px] text-amber-700 mt-1.5">
                {isAr ? 'اختر يوماً واحداً على الأقل من الأسبوع.' : 'Sélectionnez au moins un jour de la semaine.'}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-[11px] font-semibold text-slate-600">
                  {isAr ? 'تاريخ البداية (اختياري)' : 'Date de début (optionnelle)'}
                </label>
                {schedule.startDate && (
                  <button
                    type="button"
                    onClick={() =>
                      applyScheduleUpdate(
                        { ...schedule, mode: 'recurring_weekly', startDate: null },
                        false,
                      )
                    }
                    className="text-[10px] font-semibold text-slate-500 hover:text-red-600 cursor-pointer"
                  >
                    {isAr ? 'مسح' : 'Effacer'}
                  </button>
                )}
              </div>
              <input
                type="date"
                value={schedule.startDate || ''}
                onChange={(e) =>
                  applyScheduleUpdate(
                    {
                      ...schedule,
                      mode: 'recurring_weekly',
                      startDate: e.target.value ? e.target.value : null,
                    },
                    false,
                  )
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs tabular-nums"
              />
            </div>
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-[11px] font-semibold text-slate-600">
                  {isAr ? 'تاريخ النهاية (اختياري)' : 'Date de fin (optionnelle)'}
                </label>
                {schedule.endDate && (
                  <button
                    type="button"
                    onClick={() =>
                      applyScheduleUpdate(
                        { ...schedule, mode: 'recurring_weekly', endDate: null },
                        false,
                      )
                    }
                    className="text-[10px] font-semibold text-[#2D73A5] hover:text-red-600 cursor-pointer"
                  >
                    {isAr ? 'مسح (تكرار مستمر)' : 'Effacer'}
                  </button>
                )}
              </div>
              <input
                type="date"
                value={schedule.endDate || ''}
                onChange={(e) =>
                  applyScheduleUpdate(
                    {
                      ...schedule,
                      mode: 'recurring_weekly',
                      endDate: e.target.value ? e.target.value : null,
                    },
                    false,
                  )
                }
                className={`w-full rounded-lg border px-3 py-1.5 text-xs tabular-nums ${
                  schedule.startDate && schedule.endDate && schedule.endDate < schedule.startDate
                    ? 'border-red-400'
                    : 'border-slate-200'
                }`}
              />
              <p className="mt-1 text-[11px] text-slate-500">
                {schedule.endDate
                  ? isAr
                    ? `يتوقف التكرار بعد ${formatIsoToShortDisplay(schedule.endDate, 'ar')}`
                    : `Arrêt automatique après le ${formatIsoToShortDisplay(schedule.endDate, 'fr')}`
                  : isAr
                    ? 'بدون تاريخ نهاية — تكرار مستمر'
                    : 'Aucune date de fin — Répétition continue'}
              </p>
            </div>
          </div>

          {schedule.startDate && schedule.endDate && schedule.endDate < schedule.startDate && (
            <p className="text-xs text-red-600 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isAr
                  ? 'يجب أن يكون تاريخ النهاية مساوياً لتاريخ البداية أو بعده.'
                  : 'La date de fin doit être postérieure ou égale à la date de début.'}
              </span>
            </p>
          )}
        </div>
      )}

      {/* Displayed Frequency Labels + Capacity */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-[11px] font-semibold text-slate-700">Libellé affiché (FR) *</label>
            <button
              type="button"
              onClick={() => {
                const gen = generateDepartureFrequencyLabels(schedule);
                onChange({
                  departureFrequencyFr: gen.departureFrequencyFr,
                  departureFrequencyAr: gen.departureFrequencyAr,
                });
              }}
              className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#2D73A5] hover:underline cursor-pointer"
            >
              <RefreshCw className="w-2.5 h-2.5" />
              <span>Auto</span>
            </button>
          </div>
          <input
            type="text"
            value={departureFrequencyFr}
            onChange={(e) => onChange({ departureFrequencyFr: e.target.value })}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
          />
        </div>

        <div dir="rtl">
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
            صيغة الانطلاق (AR) *
          </label>
          <input
            type="text"
            value={departureFrequencyAr}
            onChange={(e) => onChange({ departureFrequencyAr: e.target.value })}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
            {isAr ? 'السعة القصوى لكل انطلاق *' : 'Capacité max par départ *'}
          </label>
          <div className="relative">
            <Users className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
            <input
              type="number"
              min={1}
              max={200}
              value={maxCapacity}
              onChange={(e) => onChange({ maxCapacity: Math.max(1, Number(e.target.value) || 1) })}
              className="w-full rounded-lg border border-slate-200 bg-white ps-8 pe-3 py-2 text-xs tabular-nums font-bold"
            />
          </div>
          <p className="mt-1 text-[10.5px] text-slate-500">
            {isAr
              ? 'تُحسب المقاعد المتبقية بشكل مستقل لكل تاريخ انطلاق.'
              : 'Calculée indépendamment pour chaque date de départ.'}
          </p>
        </div>
      </div>

      {/* Per-Departure Availability Breakdown */}
      {previewDates.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-800">
              {isAr
                ? 'المقاعد المتبقية لكل تاريخ انطلاق (الحجوزات المؤكدة فقط)'
                : 'Disponibilité par occurrence de départ (réservations confirmées uniquement)'}
            </span>
            <span className="text-[11px] text-slate-500">
              {isAr
                ? 'اكتمال تاريخ معيّن لا يمنع الحجز في التواريخ التالية'
                : 'Un départ complet ne bloque pas les dates suivantes'}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {previewDates.map((iso) => {
              const stats = getDepartureSeatStats(maxCapacity, perDateOccupancy, iso);
              return (
                <div
                  key={iso}
                  className={`rounded-lg border px-3 py-2 flex items-center justify-between gap-2 text-xs ${
                    stats.isFull
                      ? 'border-red-200 bg-red-50/70 text-red-900'
                      : 'border-slate-200 bg-slate-50/70 text-slate-800'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-bold truncate">{formatIsoToShortDisplay(iso, isAr ? 'ar' : 'fr')}</p>
                    <p className="text-[10px] text-slate-500 tabular-nums">
                      {stats.confirmedSeats} / {stats.maxCapacity}{' '}
                      {isAr ? 'مؤكد' : 'confirmées'}
                    </p>
                  </div>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-bold tabular-nums shrink-0 ${
                      stats.isFull
                        ? 'bg-red-100 text-red-700'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {stats.isFull
                      ? isAr
                        ? 'مكتمل'
                        : 'Complet'
                      : `${stats.remainingSeats} ${isAr ? 'متبقي' : 'restantes'}`}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

/* ==================== 4. DEPARTURE CITIES SELECTOR ==================== */

interface DepartureCitiesSelectorProps {
  selectedCities: string[];
  globalCities?: string[];
  libraryCities?: DepartureCityRecord[];
  onSaveCityToLibrary?: (cityName: string) => Promise<DepartureCityRecord | null>;
  onChange: (nextCities: string[]) => void;
  isAr: boolean;
}

export const DepartureCitiesSelector: React.FC<DepartureCitiesSelectorProps> = ({
  selectedCities,
  globalCities,
  libraryCities,
  onSaveCityToLibrary,
  onChange,
  isAr,
}) => {
  const [customCity, setCustomCity] = useState('');
  const [saveToLibrary, setSaveToLibrary] = useState(true);
  const [savingCity, setSavingCity] = useState(false);

  const availablePool = useMemo(() => {
    const activeLibNames =
      libraryCities && libraryCities.length > 0
        ? libraryCities.filter((c) => c.isActive).map((c) => c.name)
        : globalCities && globalCities.length > 0
          ? globalCities
          : DEFAULT_DEPARTURE_CITIES;
    return Array.from(
      new Set([...activeLibNames, ...selectedCities].map((c) => c.trim()).filter(Boolean)),
    );
  }, [libraryCities, globalCities, selectedCities]);

  const inactiveSelectedSet = useMemo(() => {
    if (!libraryCities || libraryCities.length === 0) return new Set<string>();
    const inactive = new Set<string>();
    for (const c of libraryCities) {
      if (!c.isActive) inactive.add(c.normalizedName);
    }
    return inactive;
  }, [libraryCities]);

  const toggleCity = (city: string) => {
    const exists = selectedCities.includes(city);
    if (exists) {
      if (selectedCities.length <= 1) return; // Keep at least 1 city selected
      onChange(selectedCities.filter((c) => c !== city));
    } else {
      onChange([...selectedCities, city]);
    }
  };

  const addCustomCity = async () => {
    const clean = customCity.trim();
    if (!clean) return;
    let resolvedName = clean;
    if (saveToLibrary && onSaveCityToLibrary) {
      setSavingCity(true);
      try {
        const saved = await onSaveCityToLibrary(clean);
        if (saved?.name) resolvedName = saved.name;
      } finally {
        setSavingCity(false);
      }
    }
    if (!selectedCities.some((c) => normalizeLibraryText(c) === normalizeLibraryText(resolvedName))) {
      onChange([...selectedCities, resolvedName]);
    }
    setCustomCity('');
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="block text-xs font-bold text-slate-700">
          {isAr ? 'مدن الانطلاق المتاحة *' : 'Villes de départ disponibles *'}
        </label>
        <span className="text-[11px] text-slate-500">
          {isAr
            ? 'اختر من المكتبة المركزية أو أضف مدينة جديدة.'
            : 'Cochez depuis la bibliothèque centrale ou ajoutez une nouvelle ville.'}
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        {availablePool.map((city) => {
          const checked = selectedCities.includes(city);
          const isInactiveInLib = inactiveSelectedSet.has(normalizeLibraryText(city));
          return (
            <label
              key={city}
              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                checked
                  ? 'border-[#2D73A5] bg-[#2D73A5]/10 text-[#2D73A5]'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => toggleCity(city)}
                className="accent-[#2D73A5]"
              />
              <span>{city}</span>
              {isInactiveInLib && (
                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-800">
                  {isAr ? 'موقوفة' : 'Inactive'}
                </span>
              )}
            </label>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <input
          type="text"
          placeholder={isAr ? 'إضافة مدينة جديدة...' : 'Ajouter une ville...'}
          value={customCity}
          onChange={(e) => setCustomCity(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void addCustomCity();
            }
          }}
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs w-52 bg-white"
        />
        <button
          type="button"
          disabled={savingCity || !customCity.trim()}
          onClick={() => void addCustomCity()}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#2D73A5] hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
        >
          {savingCity ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
          <span>{isAr ? 'إضافة' : 'Ajouter'}</span>
        </button>
        {onSaveCityToLibrary && (
          <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={saveToLibrary}
              onChange={(e) => setSaveToLibrary(e.target.checked)}
              className="accent-[#119C63]"
            />
            <span>
              {isAr ? 'حفظ في المكتبة المركزية' : 'Enregistrer dans la bibliothèque centrale'}
            </span>
          </label>
        )}
      </div>
    </div>
  );
};

/* ==================== 5. REUSABLE MEETING POINTS LIBRARY SELECTOR ==================== */

interface MeetingPointsLibrarySelectorProps {
  assignments: TripMeetingPointAssignment[];
  selectedCities: string[];
  libraryCities: DepartureCityRecord[];
  libraryMeetingPoints: MeetingPointRecord[];
  autoSyncText: boolean;
  onToggleAutoSyncText: (next: boolean) => void;
  onChangeAssignments: (
    nextAssignments: TripMeetingPointAssignment[],
    ensuredCityName?: string,
  ) => void;
  onSaveCityToLibrary: (cityName: string) => Promise<DepartureCityRecord | null>;
  onSaveMeetingPointToLibrary: (params: {
    cityId: string;
    name: string;
    nameAr?: string;
    defaultTime?: string;
  }) => Promise<MeetingPointRecord | null>;
  isAr: boolean;
}

export const MeetingPointsLibrarySelector: React.FC<MeetingPointsLibrarySelectorProps> = ({
  assignments,
  selectedCities,
  libraryCities,
  libraryMeetingPoints,
  autoSyncText,
  onToggleAutoSyncText,
  onChangeAssignments,
  onSaveCityToLibrary,
  onSaveMeetingPointToLibrary,
  isAr,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [cityFilter, setCityFilter] = useState<string>('all');

  // Inline custom meeting point creation
  const activeCities = useMemo(
    () => [...libraryCities].filter((c) => c.isActive).sort((a, b) => a.sortOrder - b.sortOrder),
    [libraryCities],
  );
  const [newCityId, setNewCityId] = useState<string>(() => activeCities[0]?.id || '__custom__');
  const [newCustomCityName, setNewCustomCityName] = useState('');
  const [newPointName, setNewPointName] = useState('');
  const [newPointNameAr, setNewPointNameAr] = useState('');
  const [newPointTime, setNewPointTime] = useState('');
  const [saveNewPointToLib, setSaveNewPointToLib] = useState(true);
  const [addingPoint, setAddingPoint] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const effectiveCityId = useMemo(() => {
    if (newCityId === '__custom__') return '__custom__';
    if (activeCities.some((c) => c.id === newCityId)) return newCityId;
    return activeCities[0]?.id || '__custom__';
  }, [newCityId, activeCities]);

  const inactivePointIds = useMemo(() => {
    const set = new Set<string>();
    for (const mp of libraryMeetingPoints) {
      if (!mp.isActive) set.add(mp.id);
    }
    return set;
  }, [libraryMeetingPoints]);

  const isPointSelected = (mp: MeetingPointRecord): boolean =>
    assignments.some(
      (a) =>
        a.meetingPointId === mp.id ||
        (normalizeLibraryText(a.cityName) === normalizeLibraryText(mp.cityName) &&
          normalizeLibraryText(a.meetingPointName) === normalizeLibraryText(mp.name)),
    );

  const filteredLibraryPoints = useMemo(() => {
    const q = normalizeLibraryText(searchQuery);
    const activePoints = libraryMeetingPoints.filter((mp) => mp.isActive);
    return activePoints.filter((mp) => {
      if (cityFilter !== 'all' && mp.cityId !== cityFilter) return false;
      if (!q) return true;
      return (
        normalizeLibraryText(mp.name).includes(q) ||
        normalizeLibraryText(mp.nameAr || '').includes(q) ||
        normalizeLibraryText(mp.cityName).includes(q)
      );
    });
  }, [libraryMeetingPoints, searchQuery, cityFilter]);

  const toggleLibraryPoint = (mp: MeetingPointRecord) => {
    const already = isPointSelected(mp);
    if (already) {
      const next = assignments.filter(
        (a) =>
          !(
            a.meetingPointId === mp.id ||
            (normalizeLibraryText(a.cityName) === normalizeLibraryText(mp.cityName) &&
              normalizeLibraryText(a.meetingPointName) === normalizeLibraryText(mp.name))
          ),
      );
      onChangeAssignments(next);
    } else {
      const nextItem: TripMeetingPointAssignment = {
        id: `assign-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        meetingPointId: mp.id,
        cityId: mp.cityId,
        cityName: mp.cityName,
        meetingPointName: mp.name,
        meetingPointNameAr: mp.nameAr || '',
        meetingTime: mp.defaultTime || '',
      };
      onChangeAssignments([...assignments, nextItem], mp.cityName);
    }
  };

  const updateAssignmentTime = (assignmentId: string, time: string) => {
    onChangeAssignments(
      assignments.map((a) => (a.id === assignmentId ? { ...a, meetingTime: time } : a)),
    );
  };

  const removeAssignment = (assignmentId: string) => {
    onChangeAssignments(assignments.filter((a) => a.id !== assignmentId));
  };

  const handleAddCustomPoint = async () => {
    setAddError(null);
    const cleanName = newPointName.trim();
    if (cleanName.length < 2) {
      setAddError(
        isAr
          ? 'يرجى إدخال اسم نقطة التجمع (حرفان على الأقل).'
          : 'Saisissez le nom exact du point de rencontre (min. 2 caractères).',
      );
      return;
    }

    let targetCity: DepartureCityRecord | null = null;
    let targetCityName = '';

    if (effectiveCityId === '__custom__') {
      const cleanCustomCity = newCustomCityName.trim();
      if (cleanCustomCity.length < 2) {
        setAddError(
          isAr ? 'يرجى إدخال اسم مدينة الانطلاق.' : 'Veuillez saisir le nom de la ville de départ.',
        );
        return;
      }
      targetCityName = cleanCustomCity;
      if (saveNewPointToLib) {
        setAddingPoint(true);
        try {
          targetCity = await onSaveCityToLibrary(cleanCustomCity);
          if (targetCity) targetCityName = targetCity.name;
        } finally {
          setAddingPoint(false);
        }
      }
    } else {
      targetCity = activeCities.find((c) => c.id === effectiveCityId) || null;
      targetCityName = targetCity?.name || '';
    }

    if (!targetCityName) {
      setAddError(isAr ? 'اختر مدينة الانطلاق.' : 'Sélectionnez une ville de départ.');
      return;
    }

    const dupInTrip = assignments.some(
      (a) =>
        normalizeLibraryText(a.cityName) === normalizeLibraryText(targetCityName) &&
        normalizeLibraryText(a.meetingPointName) === normalizeLibraryText(cleanName),
    );
    if (dupInTrip) {
      setAddError(
        isAr
          ? 'نقطة التجمع هذه مضافة بالفعل لهذه الرحلة.'
          : 'Ce point de rencontre est déjà sélectionné pour ce séjour.',
      );
      return;
    }

    let savedRecord: MeetingPointRecord | null = null;
    if (saveNewPointToLib && targetCity) {
      setAddingPoint(true);
      try {
        savedRecord = await onSaveMeetingPointToLibrary({
          cityId: targetCity.id,
          name: cleanName,
          nameAr: newPointNameAr.trim(),
          defaultTime: newPointTime.trim(),
        });
      } finally {
        setAddingPoint(false);
      }
    }

    const nextItem: TripMeetingPointAssignment = {
      id: `assign-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      meetingPointId: savedRecord?.id,
      cityId: savedRecord?.cityId || targetCity?.id,
      cityName: savedRecord?.cityName || targetCityName,
      meetingPointName: savedRecord?.name || cleanName,
      meetingPointNameAr: savedRecord?.nameAr || newPointNameAr.trim(),
      meetingTime: newPointTime.trim() || savedRecord?.defaultTime || '',
    };

    onChangeAssignments([...assignments, nextItem], nextItem.cityName);
    setNewPointName('');
    setNewPointNameAr('');
    setNewPointTime('');
    setNewCustomCityName('');
  };

  const summaryPreview = useMemo(
    () => formatMeetingPointsSummary(assignments, isAr ? 'ar' : 'fr'),
    [assignments, isAr],
  );

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MapPin className="w-4 h-4 text-[#119C63]" />
          <div>
            <h4 className="text-xs font-bold text-slate-900">
              {isAr
                ? 'نقاط التجمع القابلة لإعادة الاستخدام ومواعيدها'
                : 'Points de rencontre réutilisables (Bibliothèque centrale)'}
            </h4>
            <p className="text-[11px] text-slate-500">
              {isAr
                ? 'اختر نقاط التجمع المحفوظة أو أضف نقطة جديدة ليتم حفظها تلقائياً للرحلات القادمة.'
                : 'Sélectionnez des points existants ou ajoutez-en un nouveau pour l’enregistrer dans la bibliothèque centrale.'}
            </p>
          </div>
        </div>

        <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
          <input
            type="checkbox"
            checked={autoSyncText}
            onChange={(e) => onToggleAutoSyncText(e.target.checked)}
            className="accent-[#2D73A5]"
          />
          <span className="font-semibold">
            {isAr ? 'توليد النص تلقائياً للواجهة' : 'Synchroniser le texte affiché (FR / AR)'}
          </span>
        </label>
      </div>

      {/* Selected assignments for this trip */}
      {assignments.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] font-bold text-slate-700">
            {isAr
              ? `النقاط المختارة لهذه الرحلة (${assignments.length}) :`
              : `Points sélectionnés pour ce séjour (${assignments.length}) :`}
          </p>
          <div className="space-y-1.5">
            {assignments.map((item) => {
              const isDeactivated =
                Boolean(item.meetingPointId) && inactivePointIds.has(item.meetingPointId!);
              return (
                <div
                  key={item.id}
                  className="rounded-lg border border-emerald-200 bg-white px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="rounded-md bg-[#2D73A5]/10 text-[#2D73A5] px-2 py-0.5 text-[11px] font-bold">
                      {item.cityName}
                    </span>
                    <span className="font-semibold text-slate-900 truncate">
                      {item.meetingPointName}
                    </span>
                    {item.meetingPointNameAr && (
                      <span className="text-slate-500 text-[11px]" dir="rtl">
                        ({item.meetingPointNameAr})
                      </span>
                    )}
                    {isDeactivated && (
                      <span className="rounded bg-amber-100 border border-amber-200 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                        {isAr ? 'موقوفة في المكتبة' : 'Désactivé dans la bibliothèque'}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="relative">
                      <Clock className="w-3 h-3 text-slate-400 absolute top-1/2 -translate-y-1/2 start-2" />
                      <input
                        type="text"
                        placeholder={isAr ? 'الوقت (06:30)' : 'Heure (06:30)'}
                        value={item.meetingTime || ''}
                        onChange={(e) => updateAssignmentTime(item.id, e.target.value)}
                        className="w-28 rounded-md border border-slate-200 bg-slate-50 ps-6 pe-2 py-1 text-[11px] tabular-nums"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => removeAssignment(item.id)}
                      title={isAr ? 'إزالة من الرحلة' : 'Retirer de ce séjour'}
                      className="p-1 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Search & Select existing library points */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isAr
                  ? 'ابحث عن نقطة تجمع أو مدينة...'
                  : 'Rechercher un point de rencontre (ex : Marjane, Gare...)'
              }
              className="w-full rounded-lg border border-slate-200 ps-8 pe-3 py-1.5 text-xs bg-slate-50 focus:bg-white"
            />
          </div>
          <select
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700"
          >
            <option value="all">{isAr ? 'جميع المدن' : 'Toutes les villes'}</option>
            {activeCities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {selectedCities.some((sc) => normalizeLibraryText(sc) === c.normalizedName)
                  ? ' ✓'
                  : ''}
              </option>
            ))}
          </select>
        </div>

        {filteredLibraryPoints.length === 0 ? (
          <p className="text-xs text-slate-500 py-2">
            {isAr
              ? 'لا توجد نقاط مطابقة للبحث في المكتبة.'
              : 'Aucun point actif trouvé dans la bibliothèque pour ce filtre.'}
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-56 overflow-y-auto pe-1">
            {filteredLibraryPoints.map((mp) => {
              const selected = isPointSelected(mp);
              return (
                <button
                  key={mp.id}
                  type="button"
                  onClick={() => toggleLibraryPoint(mp)}
                  aria-pressed={selected}
                  className={`text-start rounded-lg border px-2.5 py-2 transition-colors cursor-pointer flex items-start gap-2 ${
                    selected
                      ? 'border-[#119C63] bg-emerald-50/70 text-emerald-950'
                      : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <span
                    className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                      selected
                        ? 'border-[#119C63] bg-[#119C63] text-white'
                        : 'border-slate-300 bg-white'
                    }`}
                  >
                    {selected && <Check className="w-3 h-3" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold truncate">{mp.name}</p>
                    <p className="text-[10.5px] text-slate-500 flex items-center gap-1.5">
                      <span>{mp.cityName}</span>
                      {mp.defaultTime && <span>· {mp.defaultTime}</span>}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Add new custom meeting point (+ save to central library by default) */}
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-3.5 space-y-2.5">
        <p className="text-xs font-bold text-slate-800">
          {isAr
            ? '+ إضافة نقطة تجمع جديدة'
            : '+ Ajouter un nouveau point de rencontre'}
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          <div>
            <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
              {isAr ? 'مدينة الانطلاق *' : 'Ville de départ *'}
            </label>
            <select
              value={effectiveCityId}
              onChange={(e) => setNewCityId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-white"
            >
              {activeCities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
              <option value="__custom__">
                {isAr ? '+ مدينة أخرى...' : '+ Nouvelle ville...'}
              </option>
            </select>
          </div>

          {effectiveCityId === '__custom__' && (
            <div>
              <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                {isAr ? 'اسم المدينة الجديدة *' : 'Nom de la ville *'}
              </label>
              <input
                type="text"
                value={newCustomCityName}
                onChange={(e) => setNewCustomCityName(e.target.value)}
                placeholder="Ex : Tanger"
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
              />
            </div>
          )}

          <div>
            <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
              {isAr ? 'نقطة التجمع الدقيقة *' : 'Lieu exact de rendez-vous *'}
            </label>
            <input
              type="text"
              value={newPointName}
              onChange={(e) => setNewPointName(e.target.value)}
              placeholder="Ex : Marjane Hay Hassani"
              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
          </div>

          <div>
            <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
              {isAr ? 'الاسم بالعربية (اختياري)' : 'Nom AR (optionnel)'}
            </label>
            <input
              type="text"
              dir="rtl"
              value={newPointNameAr}
              onChange={(e) => setNewPointNameAr(e.target.value)}
              placeholder="مثال: مرجان الحي الحسني"
              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
          </div>

          <div>
            <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
              {isAr ? 'ساعة التجمع (اختياري)' : 'Heure (optionnelle)'}
            </label>
            <input
              type="text"
              value={newPointTime}
              onChange={(e) => setNewPointTime(e.target.value)}
              placeholder="Ex : 06:30"
              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={saveNewPointToLib}
              onChange={(e) => setSaveNewPointToLib(e.target.checked)}
              className="accent-[#119C63]"
            />
            <span className="font-semibold">
              {isAr
                ? 'حفظ نقطة التجمع تلقائياً في المكتبة المركزية للرحلات القادمة'
                : 'Enregistrer aussi dans la bibliothèque centrale pour les prochains séjours'}
            </span>
          </label>

          <button
            type="button"
            disabled={addingPoint}
            onClick={() => void handleAddCustomPoint()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#119C63] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0D8252] disabled:opacity-60 cursor-pointer"
          >
            {addingPoint ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Plus className="w-3.5 h-3.5" />
            )}
            <span>{isAr ? 'إضافة نقطة التجمع' : 'Ajouter ce point'}</span>
          </button>
        </div>

        {addError && (
          <p className="text-xs text-red-600 flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{addError}</span>
          </p>
        )}
      </div>

      {summaryPreview && (
        <div className="rounded-lg bg-white border border-slate-200 px-3 py-2 text-[11px] text-slate-700">
          <span className="font-semibold text-slate-500">
            {isAr ? 'معاينة العرض :' : 'Aperçu récapitulatif : '}
          </span>
          <span className="font-semibold text-slate-900">{summaryPreview}</span>
        </div>
      )}
    </div>
  );
};

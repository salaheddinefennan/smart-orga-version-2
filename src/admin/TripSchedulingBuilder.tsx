import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Calendar,
  Check,
  Clock,
  GripVertical,
  MapPin,
  Plus,
  RefreshCw,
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
import type {
  BookingRequest,
  Destination,
  TripDepartureMode,
  TripDepartureSchedule,
  TripDestinationStop,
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
                  required
                  placeholder="Destination (FR) ex : Tanger *"
                  value={stop.nameFr}
                  onChange={(e) => updateStop(idx, { nameFr: e.target.value })}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-white"
                />
                <input
                  type="text"
                  required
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
            required
            readOnly={durationAutoGenerate}
            value={durationFr}
            onChange={(e) => onChange({ durationFr: e.target.value })}
            className={`w-full rounded-lg border px-3 py-2 text-xs ${
              durationAutoGenerate
                ? 'border-slate-200 bg-slate-100 text-slate-700 font-semibold'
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
            required
            readOnly={durationAutoGenerate}
            value={durationAr}
            onChange={(e) => onChange({ durationAr: e.target.value })}
            className={`w-full rounded-lg border px-3 py-2 text-xs ${
              durationAutoGenerate
                ? 'border-slate-200 bg-slate-100 text-slate-700 font-semibold'
                : 'border-slate-200 bg-white text-slate-900'
            }`}
          />
        </div>
      </div>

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
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                {isAr ? 'تاريخ البداية (اختياري)' : 'Date de début (optionnelle)'}
              </label>
              <input
                type="date"
                value={schedule.startDate || ''}
                onChange={(e) =>
                  applyScheduleUpdate({ ...schedule, mode: 'recurring_weekly', startDate: e.target.value }, false)
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                {isAr ? 'تاريخ النهاية (اختياري)' : 'Date de fin (optionnelle)'}
              </label>
              <input
                type="date"
                value={schedule.endDate || ''}
                onChange={(e) =>
                  applyScheduleUpdate({ ...schedule, mode: 'recurring_weekly', endDate: e.target.value }, false)
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs tabular-nums"
              />
            </div>
          </div>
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
            required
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
            required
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
              required
              min={1}
              max={200}
              value={maxCapacity}
              onChange={(e) => onChange({ maxCapacity: Math.max(1, Number(e.target.value) || 1) })}
              className="w-full rounded-lg border border-slate-200 bg-white ps-8 pe-3 py-2 text-xs tabular-nums font-bold"
            />
          </div>
        </div>
      </div>

      {/* Per-Departure Availability Breakdown */}
      {previewDates.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-800">
              {isAr
                ? 'المقاعد المتبقية لكل تاريخ انطلاق (الحجوزات المؤكدة فقط)'
                : 'Disponibilité par départ (basée uniquement sur les réservations confirmées)'}
            </span>
            <span className="text-[11px] text-slate-500">
              {isAr ? 'الحجوزات الملغاة لا تُخصم' : 'Les annulations ne sont pas déduites'}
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
  onChange: (nextCities: string[]) => void;
  isAr: boolean;
}

export const DepartureCitiesSelector: React.FC<DepartureCitiesSelectorProps> = ({
  selectedCities,
  globalCities,
  onChange,
  isAr,
}) => {
  const [customCity, setCustomCity] = useState('');

  const availablePool = useMemo(() => {
    const base = globalCities && globalCities.length > 0 ? globalCities : DEFAULT_DEPARTURE_CITIES;
    return Array.from(new Set([...base, ...selectedCities].map((c) => c.trim()).filter(Boolean)));
  }, [globalCities, selectedCities]);

  const toggleCity = (city: string) => {
    const exists = selectedCities.includes(city);
    if (exists) {
      if (selectedCities.length <= 1) return; // Keep at least 1 city selected
      onChange(selectedCities.filter((c) => c !== city));
    } else {
      onChange([...selectedCities, city]);
    }
  };

  const addCustomCity = () => {
    const clean = customCity.trim();
    if (!clean) return;
    if (!selectedCities.includes(clean)) {
      onChange([...selectedCities, clean]);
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
            ? 'اختر من القائمة العالمية أو أضف مدينة خاصة بهذه الرحلة.'
            : 'Cochez les villes concernées ou ajoutez une ville personnalisée.'}
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        {availablePool.map((city) => {
          const checked = selectedCities.includes(city);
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
            </label>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <input
          type="text"
          placeholder={isAr ? 'إضافة مدينة مخصصة...' : 'Ajouter une ville personnalisée...'}
          value={customCity}
          onChange={(e) => setCustomCity(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addCustomCity();
            }
          }}
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs w-52 bg-white"
        />
        <button
          type="button"
          onClick={addCustomCity}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#2D73A5] hover:bg-slate-50 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{isAr ? 'إضافة' : 'Ajouter'}</span>
        </button>
      </div>
    </div>
  );
};

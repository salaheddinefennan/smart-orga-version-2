import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import { useSite } from '../context/SiteContext';
import {
  formatIsoToDisplayDate,
  getMonthNames,
  getTodayLocalParts,
  getWeekdayLabels,
  normalizeAsciiDigits,
  parseManualDateInput,
  toIsoDate,
} from '../lib/dateUtils';
import { getDepartureSeatStats, isIsoMatchingSchedule } from '../lib/tripScheduling';
import type { TripDepartureSchedule } from '../types/smartorga';

interface DepartureDatePickerProps {
  id: string;
  value: string;
  onChange: (nextValue: string) => void;
  onBlur?: () => void;
  error?: string | null;
  scheduledDates: string[];
  isTripAvailable: boolean;
  departureSchedule?: TripDepartureSchedule;
  maxCapacity?: number;
  departureOccupancy?: Record<string, number>;
}

export const DepartureDatePicker: React.FC<DepartureDatePickerProps> = ({
  id,
  value,
  onChange,
  onBlur,
  error,
  scheduledDates,
  isTripAvailable,
  departureSchedule,
  maxCapacity,
  departureOccupancy,
}) => {
  const { lang, isRtl, t } = useSite();
  const today = getTodayLocalParts();
  const parsed = useMemo(() => parseManualDateInput(value, today.iso), [value, today.iso]);
  const selectedIso = parsed.status === 'valid' ? parsed.iso : null;

  const initialAnchor = useMemo(() => {
    if (parsed.status === 'valid') {
      return { year: parsed.year, month: parsed.month };
    }
    if (isTripAvailable && scheduledDates[0]) {
      const sched = parseManualDateInput(scheduledDates[0], today.iso);
      if (sched.status === 'valid') {
        return { year: sched.year, month: sched.month };
      }
    }
    return { year: today.year, month: today.month };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const [isOpen, setIsOpen] = useState(false);
  const [viewYear, setViewYear] = useState(initialAnchor.year);
  const [viewMonth, setViewMonth] = useState(initialAnchor.month);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Sync calendar view whenever the user manually types a valid future date
  useEffect(() => {
    if (parsed.status === 'valid') {
      setViewYear(parsed.year);
      setViewMonth(parsed.month);
    }
  }, [parsed.status, parsed.status === 'valid' ? parsed.year : 0, parsed.status === 'valid' ? parsed.month : 0]);

  // Close calendar when clicking/tapping outside or pressing Escape
  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        inputRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const monthNames = getMonthNames(lang);
  const weekdayLabels = getWeekdayLabels(lang);
  const isSchedulePaused = Boolean(
    departureSchedule?.mode === 'recurring_weekly' && departureSchedule.isPaused,
  );
  const effectiveAvailable = isTripAvailable && !isSchedulePaused;
  const scheduledSet = useMemo(
    () => new Set(effectiveAvailable ? scheduledDates : []),
    [effectiveAvailable, scheduledDates],
  );

  const yearOptions = useMemo(() => {
    const years: number[] = [];
    for (let y = today.year; y <= today.year + 3; y++) {
      years.push(y);
    }
    if (viewYear > today.year + 3 && viewYear <= 2100) {
      years.push(viewYear);
    }
    return years;
  }, [today.year, viewYear]);

  const canGoPrevMonth = viewYear > today.year || (viewYear === today.year && viewMonth > today.month);

  const handlePrevMonth = () => {
    if (!canGoPrevMonth) return;
    if (viewMonth === 1) {
      setViewYear((y) => y - 1);
      setViewMonth(12);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 12) {
      if (viewYear < 2100) {
        setViewYear((y) => y + 1);
        setViewMonth(1);
      }
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleMonthSelect = (nextMonth: number) => {
    if (viewYear === today.year && nextMonth < today.month) {
      setViewMonth(today.month);
      return;
    }
    setViewMonth(nextMonth);
  };

  const handleYearSelect = (nextYear: number) => {
    setViewYear(nextYear);
    if (nextYear === today.year && viewMonth < today.month) {
      setViewMonth(today.month);
    }
  };

  const calendarDays = useMemo(() => {
    const firstDayWeekday = (new Date(viewYear, viewMonth - 1, 1).getDay() + 6) % 7; // Mon=0..Sun=6
    const daysInMonth = new Date(viewYear, viewMonth, 0).getDate();
    const cells: Array<{ day: number; iso: string; isPast: boolean } | null> = [];

    for (let i = 0; i < firstDayWeekday; i++) {
      cells.push(null);
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const iso = toIsoDate(viewYear, viewMonth, day);
      cells.push({
        day,
        iso,
        isPast: iso < today.iso,
      });
    }
    return cells;
  }, [viewYear, viewMonth, today.iso]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const normalized = normalizeAsciiDigits(raw)
      .replace(/[^\d/\-.]/g, '')
      .replace(/([/\-.]){2,}/g, '$1');

    // Gentle forward-typing slash insertion (only when appending at end)
    let nextValue = normalized;
    const isAppendingAtEnd =
      normalized.length > value.length &&
      e.target.selectionStart === raw.length;
    if (isAppendingAtEnd && (/^\d{2}$/.test(normalized) || /^\d{2}\/\d{2}$/.test(normalized))) {
      nextValue = `${normalized}/`;
    }

    onChange(nextValue.slice(0, 10));
  };

  const handleInputBlur = () => {
    if (parsed.status === 'valid') {
      const formatted = formatIsoToDisplayDate(parsed.iso, lang);
      if (formatted !== value) {
        onChange(formatted);
      }
    }
    onBlur?.();
  };

  const handleToggleCalendar = () => {
    if (!isOpen) {
      if (parsed.status === 'valid') {
        setViewYear(parsed.year);
        setViewMonth(parsed.month);
      } else if (viewYear < today.year || (viewYear === today.year && viewMonth < today.month)) {
        setViewYear(today.year);
        setViewMonth(today.month);
      }
    }
    setIsOpen((prev) => !prev);
  };

  const handlePickIsoDate = (iso: string) => {
    if (iso < today.iso) return;
    if (typeof maxCapacity === 'number' && maxCapacity > 0) {
      const stats = getDepartureSeatStats(maxCapacity, departureOccupancy, iso);
      if (stats.isFull) return;
    }
    onChange(formatIsoToDisplayDate(iso, lang));
    setIsOpen(false);
  };

  const quickScheduledDates = useMemo(() => {
    if (!effectiveAvailable) return [];
    const available = scheduledDates.filter((iso) => {
      if (typeof maxCapacity !== 'number' || maxCapacity <= 0) return true;
      return !getDepartureSeatStats(maxCapacity, departureOccupancy, iso).isFull;
    });
    return available.slice(0, 4);
  }, [effectiveAvailable, scheduledDates, maxCapacity, departureOccupancy]);

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          type="text"
          inputMode="numeric"
          dir="ltr"
          required
          autoComplete="off"
          maxLength={10}
          placeholder={t.bookingForm.datePlaceholder}
          value={value}
          onChange={handleInputChange}
          onBlur={handleInputBlur}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`w-full rounded-xl border bg-white py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none transition-colors ${
            isRtl ? 'pl-10 pr-3.5 text-right' : 'pr-10 pl-3.5 text-left'
          } ${
            error
              ? 'border-red-400 focus:border-red-500'
              : 'border-slate-200 focus:border-[#2D73A5]'
          }`}
        />
        <button
          type="button"
          onClick={handleToggleCalendar}
          aria-label={t.bookingForm.openCalendar}
          aria-expanded={isOpen}
          aria-controls={`${id}-calendar`}
          className="absolute inset-y-0 end-0 flex items-center justify-center px-3 text-slate-500 hover:text-[#2D73A5] focus:text-[#2D73A5] focus:outline-none cursor-pointer"
        >
          <CalendarIcon className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {error && (
        <p id={`${id}-error`} className="mt-1 text-xs text-red-600">
          {error}
        </p>
      )}

      {isOpen && (
        <div
          id={`${id}-calendar`}
          role="dialog"
          aria-label={t.bookingForm.preferredDeparture}
          className="absolute z-30 top-full mt-1.5 start-0 w-full min-w-[268px] rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xl"
        >
          {/* Month & Year Navigation Header */}
          <div className="flex items-center justify-between gap-1.5 mb-3">
            <button
              type="button"
              onClick={handlePrevMonth}
              disabled={!canGoPrevMonth}
              aria-label={t.bookingForm.prevMonth}
              className="p-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer shrink-0"
            >
              <ChevronLeft className={`w-4 h-4 ${isRtl ? 'rotate-180' : ''}`} />
            </button>

            <div className="flex items-center gap-1.5 flex-1 min-w-0 justify-center">
              <select
                aria-label={t.bookingForm.selectMonth}
                value={viewMonth}
                onChange={(e) => handleMonthSelect(Number(e.target.value))}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-800 focus:border-[#2D73A5] focus:outline-none cursor-pointer truncate max-w-[120px]"
              >
                {monthNames.map((name, idx) => {
                  const mNum = idx + 1;
                  const disabledMonth = viewYear === today.year && mNum < today.month;
                  return (
                    <option key={name} value={mNum} disabled={disabledMonth}>
                      {name}
                    </option>
                  );
                })}
              </select>

              <select
                aria-label={t.bookingForm.selectYear}
                value={viewYear}
                onChange={(e) => handleYearSelect(Number(e.target.value))}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-800 tabular-nums focus:border-[#2D73A5] focus:outline-none cursor-pointer"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleNextMonth}
              aria-label={t.bookingForm.nextMonth}
              className="p-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
            >
              <ChevronRight className={`w-4 h-4 ${isRtl ? 'rotate-180' : ''}`} />
            </button>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1 mb-1">
            {weekdayLabels.map((wd) => (
              <div
                key={wd}
                className="text-center text-[11px] font-semibold text-slate-400 py-1 select-none"
              >
                {wd}
              </div>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-1">
            {calendarDays.map((cell, idx) => {
              if (!cell) {
                return <div key={`empty-${idx}`} className="h-9" />;
              }
              const isSelected = selectedIso === cell.iso;
              const isToday = cell.iso === today.iso;
              const isScheduled =
                effectiveAvailable &&
                (departureSchedule
                  ? isIsoMatchingSchedule(departureSchedule, cell.iso, today.iso)
                  : scheduledSet.has(cell.iso));

              return (
                <button
                  key={cell.iso}
                  type="button"
                  disabled={cell.isPast}
                  onClick={() => handlePickIsoDate(cell.iso)}
                  aria-label={formatIsoToDisplayDate(cell.iso, lang)}
                  aria-pressed={isSelected}
                  className={`relative h-9 w-full rounded-lg text-xs tabular-nums flex flex-col items-center justify-center transition-colors ${
                    cell.isPast
                      ? 'text-slate-300 cursor-not-allowed'
                      : isSelected
                        ? 'bg-[#2D73A5] text-white font-bold shadow-xs cursor-pointer'
                        : isScheduled
                          ? 'bg-emerald-50 text-[#0D8252] font-semibold border border-emerald-200 hover:bg-emerald-100 cursor-pointer'
                          : isToday
                            ? 'border border-slate-300 text-slate-900 font-semibold hover:bg-slate-100 cursor-pointer'
                            : 'text-slate-700 hover:bg-slate-100 cursor-pointer'
                  }`}
                >
                  <span>{cell.day}</span>
                  {isScheduled && !isSelected && (
                    <span
                      className="w-1 h-1 rounded-full bg-[#119C63] mt-0.5"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Footer: Trip availability / scheduled departures */}
          {(quickScheduledDates.length > 0 || !effectiveAvailable) && (
            <div className="mt-3 pt-2.5 border-t border-slate-100 space-y-2">
              {!effectiveAvailable ? (
                <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200/70 rounded-lg px-2.5 py-1.5 leading-snug">
                  {t.bookingForm.availabilityOnRequest}
                </p>
              ) : (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                    <span className="w-2 h-2 rounded-full bg-[#119C63]" aria-hidden="true" />
                    <span>{t.bookingForm.scheduledDeparture}</span>
                  </span>
                  <div className="flex flex-wrap gap-1.5 ms-auto">
                    {quickScheduledDates.map((iso) => (
                      <button
                        key={iso}
                        type="button"
                        onClick={() => handlePickIsoDate(iso)}
                        className="rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-semibold text-[#0D8252] hover:bg-emerald-100 tabular-nums cursor-pointer"
                      >
                        {formatIsoToDisplayDate(iso, lang)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

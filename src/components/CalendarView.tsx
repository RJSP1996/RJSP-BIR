/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  AlertCircle,
  X,
} from 'lucide-react';
import { computeAnnualComplianceCalendar, formatDateReadable } from '../../shared/birForms';
import type { CalendarDeadline, FiledReturn, TaxpayerProfile } from '../../shared/types';
import type { NavTab } from './Sidebar';

interface CalendarViewProps {
  profile: TaxpayerProfile;
  filedReturns: FiledReturn[];
  onNavigate: (tab: NavTab) => void;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

type StatusFilter = 'all' | 'action' | 'filed' | 'upcoming';

function statusMeta(status: CalendarDeadline['status']): {
  label: string;
  dot: string;
  text: string;
  rowHover: string;
} {
  switch (status) {
    case 'filed':
      return {
        label: 'Filed',
        dot: 'bg-[var(--accent)]',
        text: 'text-[var(--accent)]',
        rowHover: 'hover:bg-[var(--accent-soft)]',
      };
    case 'overdue':
      return {
        label: 'Overdue',
        dot: 'bg-red-400',
        text: 'text-red-400',
        rowHover: 'hover:bg-red-500/10',
      };
    case 'due-soon':
      return {
        label: 'Due Soon',
        dot: 'bg-amber-400',
        text: 'text-amber-400',
        rowHover: 'hover:bg-amber-500/10',
      };
    default:
      return {
        label: 'Upcoming',
        dot: 'bg-zinc-500',
        text: 'text-[var(--text-muted)]',
        rowHover: 'hover:bg-[var(--bg-surface-hover)]',
      };
  }
}

export function CalendarView({ profile, filedReturns, onNavigate }: CalendarViewProps) {
  const now = useMemo(() => new Date(), []);
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [selectedDeadline, setSelectedDeadline] = useState<CalendarDeadline | null>(null);

  const allDeadlines = useMemo(
    () => computeAnnualComplianceCalendar(profile.requiredForms, filedReturns, selectedYear, now),
    [profile.requiredForms, filedReturns, selectedYear, now]
  );

  const counts = useMemo(() => {
    let filed = 0;
    let overdue = 0;
    let dueSoon = 0;
    let upcoming = 0;
    for (const d of allDeadlines) {
      if (d.status === 'filed') filed++;
      else if (d.status === 'overdue') overdue++;
      else if (d.status === 'due-soon') dueSoon++;
      else upcoming++;
    }
    return { total: allDeadlines.length, filed, overdue, dueSoon, upcoming };
  }, [allDeadlines]);

  const filteredDeadlines = useMemo(() => {
    if (statusFilter === 'all') return allDeadlines;
    if (statusFilter === 'action') {
      return allDeadlines.filter((d) => d.status === 'overdue' || d.status === 'due-soon');
    }
    return allDeadlines.filter((d) => d.status === statusFilter);
  }, [allDeadlines, statusFilter]);

  const deadlinesByMonth = useMemo(() => {
    const map = new Map<number, CalendarDeadline[]>();
    for (let m = 1; m <= 12; m++) map.set(m, []);
    for (const d of filteredDeadlines) {
      map.get(d.month)?.push(d);
    }
    return map;
  }, [filteredDeadlines]);

  return (
    <div className="fade-enter space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Compliance Calendar
          </h1>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Annual BIR statutory deadlines computed from {profile.fullName || 'your active profile'}&apos;s required forms and synced returns.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5">
            <button
              type="button"
              aria-label="Previous year"
              onClick={() => setSelectedYear((y) => y - 1)}
              className="btn-tactile rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-white"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span
              data-testid="calendar-selected-year"
              className="font-mono-num min-w-[4rem] text-center text-xs font-semibold text-[var(--text-primary)]"
            >
              {selectedYear}
            </span>
            <button
              type="button"
              aria-label="Next year"
              onClick={() => setSelectedYear((y) => y + 1)}
              className="btn-tactile rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-white"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {selectedYear !== currentYear && (
            <button
              type="button"
              onClick={() => setSelectedYear(currentYear)}
              className="btn-tactile rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] whitespace-nowrap"
            >
              Today ({currentYear})
            </button>
          )}
        </div>
      </div>

      {/* Empty required forms state */}
      {profile.requiredForms.length === 0 ? (
        <section className="rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-10 text-center">
          <CalendarDays className="mx-auto h-8 w-8 text-[var(--text-muted)]" />
          <h2 className="font-display mt-3 text-base font-semibold text-[var(--text-primary)]">
            No BIR forms selected for this profile
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs text-[var(--text-muted)]">
            Select your required monthly, quarterly, or annual BIR forms in Taxpayer Profile to generate your statutory filing calendar.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="btn-tactile mt-4 inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold"
            style={{ backgroundColor: 'var(--accent-btn)', color: 'var(--accent-btn-fg)' }}
          >
            Configure Required Forms
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </section>
      ) : (
        <>
          {/* Summary Strip + Filter Bar */}
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:flex lg:items-center lg:gap-4">
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2">
                <div className="text-[11px] text-[var(--text-muted)]">Filed</div>
                <div className="font-mono-num text-base font-semibold text-[var(--accent)]">
                  {counts.filed}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2">
                <div className="text-[11px] text-[var(--text-muted)]">Due Soon (≤30d)</div>
                <div className="font-mono-num text-base font-semibold text-amber-400">
                  {counts.dueSoon}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2">
                <div className="text-[11px] text-[var(--text-muted)]">Overdue</div>
                <div className="font-mono-num text-base font-semibold text-red-400">
                  {counts.overdue}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2">
                <div className="text-[11px] text-[var(--text-muted)]">Upcoming</div>
                <div className="font-mono-num text-base font-semibold text-[var(--text-primary)]">
                  {counts.upcoming}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 text-xs">
              {(
                [
                  { id: 'all', label: `All (${counts.total})` },
                  { id: 'action', label: `Needs Action (${counts.overdue + counts.dueSoon})` },
                  { id: 'filed', label: `Filed (${counts.filed})` },
                  { id: 'upcoming', label: `Upcoming (${counts.upcoming})` },
                ] as { id: StatusFilter; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStatusFilter(opt.id)}
                  className={`btn-tactile rounded-md px-2.5 py-1 font-medium whitespace-nowrap ${
                    statusFilter === opt.id
                      ? 'bg-[var(--bg-surface-hover)] text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* 12-Month Compliance Grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {MONTH_NAMES.map((monthName, idx) => {
              const monthNum = idx + 1;
              const items = deadlinesByMonth.get(monthNum) ?? [];
              const isCurrentMonth = selectedYear === currentYear && monthNum === currentMonth;

              return (
                <section
                  key={monthName}
                  className={`flex min-h-[152px] flex-col rounded-lg border bg-[var(--bg-surface)] p-3.5 ${
                    isCurrentMonth
                      ? 'border-[var(--accent-border)]'
                      : 'border-[var(--border-subtle)]'
                  }`}
                >
                  <div className="mb-2.5 flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                    <h2 className="font-display text-[13px] font-semibold text-[var(--text-primary)]">
                      {monthName}
                    </h2>
                    <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
                      {isCurrentMonth ? 'Current' : `${items.length || '—'}`}
                    </span>
                  </div>

                  {items.length === 0 ? (
                    <div className="my-auto py-4 text-center text-[11px] text-[var(--text-muted)]">
                      No filings due
                    </div>
                  ) : (
                    <ul className="space-y-1.5">
                      {items.map((item) => {
                        const meta = statusMeta(item.status);
                        return (
                          <li key={item.id}>
                            <button
                              type="button"
                              onClick={() => setSelectedDeadline(item)}
                              className={`btn-tactile flex w-full items-center justify-between gap-2 rounded-md border border-transparent bg-[var(--bg-input)] px-2.5 py-1.5 text-left transition-colors hover:border-[var(--border-strong)] ${meta.rowHover}`}
                            >
                              <div className="min-w-0 flex items-center gap-2">
                                <span
                                  className={`h-2 w-2 shrink-0 rounded-full ${meta.dot}`}
                                  aria-hidden="true"
                                />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 text-xs">
                                    <span className="font-mono-num font-semibold text-[var(--text-primary)]">
                                      {item.formCode}
                                    </span>
                                    <span className="truncate text-[11px] text-[var(--text-muted)]">
                                      {item.periodLabel}
                                    </span>
                                  </div>
                                </div>
                              </div>
                              <span className="font-mono-num shrink-0 text-[11px] text-[var(--text-secondary)]">
                                {String(item.day).padStart(2, '0')}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[var(--accent)]" />
              Filed
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              Due within 30 days
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-red-400" />
              Overdue
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-zinc-500" />
              Upcoming
            </span>
            <span className="ml-auto">
              Verify official BIR Revenue Memorandum Circular extensions for holidays or weekends.
            </span>
          </div>
        </>
      )}

      {/* Deadline Detail Modal */}
      {selectedDeadline && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="deadline-detail-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={() => setSelectedDeadline(null)}
        >
          <div
            className="fade-enter w-full max-w-md rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3.5">
              <div>
                <h2
                  id="deadline-detail-title"
                  className="font-display text-lg font-semibold text-[var(--text-primary)]"
                >
                  BIR {selectedDeadline.formCode} · {selectedDeadline.periodLabel}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  {selectedDeadline.title}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close deadline details"
                onClick={() => setSelectedDeadline(null)}
                className="btn-tactile rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div className="flex items-center gap-2">
                {selectedDeadline.status === 'filed' && (
                  <CheckCircle2 className="h-4 w-4 text-[var(--accent)]" />
                )}
                {selectedDeadline.status === 'overdue' && (
                  <AlertCircle className="h-4 w-4 text-red-400" />
                )}
                {(selectedDeadline.status === 'due-soon' || selectedDeadline.status === 'upcoming') && (
                  <Clock
                    className={`h-4 w-4 ${
                      selectedDeadline.status === 'due-soon' ? 'text-amber-400' : 'text-[var(--text-muted)]'
                    }`}
                  />
                )}
                <span className={`font-semibold ${statusMeta(selectedDeadline.status).text}`}>
                  {statusMeta(selectedDeadline.status).label}
                  {selectedDeadline.status !== 'filed' && (
                    <span className="font-mono-num ml-1.5 font-normal text-[var(--text-muted)]">
                      {selectedDeadline.daysUntilDue < 0
                        ? `(${Math.abs(selectedDeadline.daysUntilDue)} day(s) past due)`
                        : selectedDeadline.daysUntilDue === 0
                          ? '(Due today)'
                          : `(${selectedDeadline.daysUntilDue} day(s) remaining)`}
                    </span>
                  )}
                </span>
              </div>

              <dl className="grid grid-cols-2 gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] p-3.5">
                <div>
                  <dt className="text-[var(--text-muted)]">Statutory Due Date</dt>
                  <dd className="font-mono-num mt-0.5 font-semibold text-[var(--text-primary)]">
                    {formatDateReadable(selectedDeadline.dueDate)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--text-muted)]">Filing Frequency</dt>
                  <dd className="mt-0.5 text-[var(--text-primary)]">
                    {selectedDeadline.frequency}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-[var(--text-muted)]">BIR Filing Rule</dt>
                  <dd className="mt-0.5 text-[var(--text-secondary)]">
                    {selectedDeadline.dueRule}
                  </dd>
                </div>
                {selectedDeadline.status === 'filed' && selectedDeadline.dateFiled && (
                  <>
                    <div>
                      <dt className="text-[var(--text-muted)]">Date Filed</dt>
                      <dd className="font-mono-num mt-0.5 text-[var(--accent)]">
                        {formatDateReadable(selectedDeadline.dateFiled)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--text-muted)]">Confirmation No.</dt>
                      <dd className="font-mono-num mt-0.5 break-all text-[var(--text-primary)]">
                        {selectedDeadline.confirmationNumber || 'Recorded'}
                      </dd>
                    </div>
                  </>
                )}
              </dl>
            </div>

            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedDeadline(null);
                  onNavigate('savings');
                }}
                className="btn-tactile rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-white"
              >
                Open Tax Savings
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedDeadline(null);
                  onNavigate('returns');
                }}
                className="btn-tactile rounded-lg px-3.5 py-1.5 text-xs font-semibold"
                style={{ backgroundColor: 'var(--accent-btn)', color: 'var(--accent-btn-fg)' }}
              >
                {selectedDeadline.status === 'filed' ? 'View Filed Returns' : 'Record Filing'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import React, { useMemo, useState } from 'react';
import {
  Download,
  Printer,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Flame,
  Calendar,
  FileSpreadsheet,
  Filter,
} from 'lucide-react';
import { DoseLog, Medication } from '../types/medication';
import { addDaysToDateStr, formatTimeFromISO } from '../services/safetyEngine';

interface ReportsAndExportViewProps {
  medications: Medication[];
  doseLogs: DoseLog[];
  todayStr: string;
}

export const ReportsAndExportView: React.FC<ReportsAndExportViewProps> = ({
  medications,
  doseLogs,
  todayStr,
}) => {
  const [selectedMedFilter, setSelectedMedFilter] = useState<string>('all');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('all');

  const medMap = useMemo(
    () => new Map(medications.map((m) => [m.id, m])),
    [medications]
  );

  // Calculate Daily, 7-Day Weekly, 14-Day Monthly adherence & streak
  const stats = useMemo(() => {
    const scheduledLogs = doseLogs.filter((l) => !l.isAsNeeded);

    const calcRate = (logsSubset: DoseLog[]) => {
      const actionable = logsSubset.filter(
        (l) => l.status === 'taken' || l.status === 'skipped' || l.status === 'missed'
      );
      if (actionable.length === 0) return 100;
      const takenCount = actionable.filter((l) => l.status === 'taken').length;
      return Math.round((takenCount / actionable.length) * 100);
    };

    const todayLogs = scheduledLogs.filter((l) => l.scheduledDate === todayStr);
    const todayTaken = todayLogs.filter((l) => l.status === 'taken').length;
    const todayTotal = todayLogs.length;
    const dailyRate =
      todayTotal > 0 ? Math.round((todayTaken / todayTotal) * 100) : 100;

    // 7-day window
    const sevenDaysAgo = new Date(`${todayStr}T00:00:00`);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
    const sevenDaysAgoStr = sevenDaysAgo.toISOString().slice(0, 10);

    const weeklyLogs = scheduledLogs.filter(
      (l) => l.scheduledDate >= sevenDaysAgoStr && l.scheduledDate <= todayStr
    );
    const weeklyRate = calcRate(weeklyLogs);
    const overallRate = calcRate(scheduledLogs);

    // Calculate consecutive day streak (100% taken of completed past days)
    let streakDays = 0;
    for (let offset = -1; offset >= -14; offset--) {
      const d = new Date(`${todayStr}T12:00:00`);
      d.setDate(d.getDate() + offset);
      const dStr = d.toISOString().slice(0, 10);
      const dayLogs = scheduledLogs.filter((l) => l.scheduledDate === dStr);
      if (dayLogs.length === 0) continue;
      const allTaken = dayLogs.every((l) => l.status === 'taken');
      if (allTaken) {
        streakDays++;
      } else {
        break;
      }
    }

    // Also build 14-day daily breakdown for visual bar matrix
    const last14Days: {
      dateStr: string;
      label: string;
      taken: number;
      skipped: number;
      missed: number;
      pending: number;
      rate: number;
    }[] = [];

    for (let offset = -13; offset <= 0; offset++) {
      const d = new Date(`${todayStr}T12:00:00`);
      d.setDate(d.getDate() + offset);
      const dStr = d.toISOString().slice(0, 10);
      const dayLogs = scheduledLogs.filter((l) => l.scheduledDate === dStr);
      const taken = dayLogs.filter((l) => l.status === 'taken').length;
      const skipped = dayLogs.filter((l) => l.status === 'skipped').length;
      const missed = dayLogs.filter((l) => l.status === 'missed').length;
      const pending = dayLogs.filter(
        (l) => l.status === 'pending' || l.status === 'snoozed'
      ).length;
      const denom = taken + skipped + missed;
      const rate = denom > 0 ? Math.round((taken / denom) * 100) : 100;

      last14Days.push({
        dateStr: dStr,
        label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        taken,
        skipped,
        missed,
        pending,
        rate,
      });
    }

    return {
      dailyRate,
      todayTaken,
      todayTotal,
      weeklyRate,
      overallRate,
      streakDays,
      last14Days,
    };
  }, [doseLogs, todayStr]);

  // Per-medication adherence summary
  const perMedicationSummary = useMemo(() => {
    return medications.map((med) => {
      const logs = doseLogs.filter((l) => l.medicationId === med.id);
      const taken = logs.filter((l) => l.status === 'taken').length;
      const skipped = logs.filter((l) => l.status === 'skipped').length;
      const missed = logs.filter((l) => l.status === 'missed').length;
      const actionable = taken + skipped + missed;
      const rate =
        med.frequencyType === 'as_needed'
          ? null
          : actionable > 0
          ? Math.round((taken / actionable) * 100)
          : 100;

      return {
        med,
        taken,
        skipped,
        missed,
        rate,
      };
    });
  }, [medications, doseLogs]);

  // Filtered log history
  const filteredLogs = useMemo(() => {
    return [...doseLogs]
      .filter((log) => {
        if (selectedMedFilter !== 'all' && log.medicationId !== selectedMedFilter)
          return false;
        if (selectedStatusFilter !== 'all' && log.status !== selectedStatusFilter)
          return false;
        return true;
      })
      .sort((a, b) => {
        const keyA = `${a.scheduledDate}T${a.scheduledTime}`;
        const keyB = `${b.scheduledDate}T${b.scheduledTime}`;
        return keyB.localeCompare(keyA);
      });
  }, [doseLogs, selectedMedFilter, selectedStatusFilter]);

  const handleExportCSV = () => {
    const headers = [
      'Date',
      'Scheduled Time',
      'Medication Name',
      'Generic Ingredient',
      'Strength',
      'Form',
      'Dose Taken',
      'Status',
      'Action Timestamp',
      'Prescribing Doctor',
      'Notes / Skip or Override Reason',
    ];

    const rows = filteredLogs.map((log) => {
      const med = medMap.get(log.medicationId);
      const noteText =
        log.overrideWarningAccepted ||
        log.skipReason ||
        (log.isAsNeeded ? 'PRN As-Needed Dose' : '');
      return [
        log.scheduledDate,
        log.scheduledTime,
        `"${(med?.name || 'Unknown').replace(/"/g, '""')}"`,
        `"${(med?.genericName || '').replace(/"/g, '""')}"`,
        `${med?.strengthValue || ''}${med?.strengthUnit || ''}`,
        med?.form || '',
        `${log.doseAmountTaken} ${med?.doseUnitLabel || ''}`,
        log.status.toUpperCase(),
        log.actionTimestamp || '',
        `"${(med?.prescribingDoctor || '').replace(/"/g, '""')}"`,
        `"${noteText.replace(/"/g, '""')}"`,
      ].join(',');
    });

    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `CuraDose_Physician_Adherence_Report_${todayStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handlePrintDoctorReport = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Header & Export Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div>
          <span className="text-xs font-mono uppercase tracking-wider text-teal-700 font-semibold">
            Clinical Consumption & Adherence Analytics
          </span>
          <h2 className="text-2xl font-bold text-slate-900 mt-0.5">
            Physician-Ready Adherence Report
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Patient: <strong>Eleanor Vance (DOB: 1954-04-12)</strong> · Report Generated:{' '}
            <span className="font-mono">{todayStr}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 no-print">
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="h-4 w-4 text-teal-700" />
            Export CSV History
          </button>
          <button
            type="button"
            onClick={handlePrintDoctorReport}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 transition-colors cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            Print / Save PDF for Doctor
          </button>
        </div>
      </div>

      {/* Top KPI Cards (Max 4 across, Max 3 data points per card) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Today's Completion
          </p>
          <p className="mt-2 text-3xl font-bold font-mono text-slate-900">
            {stats.dailyRate}%
          </p>
          <p className="mt-1 text-xs text-slate-600">
            {stats.todayTaken} of {stats.todayTotal} scheduled doses logged today
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            7-Day Weekly Adherence
          </p>
          <p className="mt-2 text-3xl font-bold font-mono text-teal-700">
            {stats.weeklyRate}%
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Target clinical threshold: ≥ 90%
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            30-Day / Cumulative Adherence
          </p>
          <p className="mt-2 text-3xl font-bold font-mono text-emerald-700">
            {stats.overallRate}%
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Across all active chronic & acute prescriptions
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Current Perfect Streak
            </p>
            <Flame className="h-5 w-5 text-amber-500" />
          </div>
          <p className="mt-2 text-3xl font-bold font-mono text-slate-900">
            {stats.streakDays} Days
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Consecutive days with 100% on-time doses
          </p>
        </div>
      </div>

      {/* 14-Day Visual Adherence Timeline */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              14-Day Daily Adherence Trend
            </h3>
            <p className="text-xs text-slate-500">
              Daily dose completion breakdown across the past two weeks
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span className="h-3 w-3 rounded-xs bg-emerald-600 inline-block" />
              100% Taken
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span className="h-3 w-3 rounded-xs bg-amber-500 inline-block" />
              Partial / Skipped
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span className="h-3 w-3 rounded-xs bg-slate-300 inline-block" />
              Today (In Progress)
            </span>
          </div>
        </div>

        <div className="grid grid-cols-7 sm:grid-cols-14 gap-2 pt-2">
          {stats.last14Days.map((day) => {
            const isToday = day.dateStr === todayStr;
            const barColor = isToday
              ? 'bg-teal-600'
              : day.rate === 100
              ? 'bg-emerald-600'
              : day.rate >= 75
              ? 'bg-amber-500'
              : 'bg-red-500';

            return (
              <div
                key={day.dateStr}
                className="flex flex-col items-center rounded-lg border border-slate-100 bg-slate-50 p-2 text-center"
              >
                <span className="text-[11px] font-mono text-slate-500">
                  {day.label}
                </span>
                <div className="my-2 flex h-20 w-5 items-end rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className={`w-full transition-all ${barColor}`}
                    style={{ height: `${Math.max(15, day.rate)}%` }}
                  />
                </div>
                <span className="text-xs font-mono font-bold text-slate-800">
                  {day.rate}%
                </span>
                <span className="text-[10px] text-slate-500">
                  {day.taken}/{day.taken + day.skipped + day.missed + day.pending}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Per-Medication Adherence Summary Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="border-b border-slate-200 px-6 py-4">
          <h3 className="text-base font-bold text-slate-900">
            Adherence Breakdown by Medication
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
                <th className="py-3 px-4">Medication</th>
                <th className="py-3 px-4">Strength & Regimen</th>
                <th className="py-3 px-4">Prescribing Physician</th>
                <th className="py-3 px-4 text-right">Doses Taken</th>
                <th className="py-3 px-4 text-right">Skipped / Missed</th>
                <th className="py-3 px-4 text-right">Adherence Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {perMedicationSummary.map(({ med, taken, skipped, missed, rate }) => (
                <tr key={med.id} className="hover:bg-slate-50/80">
                  <td className="py-3.5 px-4">
                    <div className="font-bold text-slate-900">{med.name}</div>
                    <div className="text-xs text-slate-500">
                      {med.genericName} · {med.purpose}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 font-mono text-xs text-slate-700">
                    {med.strengthValue}
                    {med.strengthUnit} ({med.form}) ·{' '}
                    {med.frequencyType === 'as_needed'
                      ? 'As Needed (PRN)'
                      : med.scheduledTimes.join(', ')}
                  </td>
                  <td className="py-3.5 px-4 text-slate-700">
                    {med.prescribingDoctor || '—'}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono font-semibold text-emerald-700">
                    {taken}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono text-slate-600">
                    {skipped} skipped / {missed} missed
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono font-bold">
                    {rate === null ? (
                      <span className="text-xs font-normal text-slate-500">
                        PRN (As Needed)
                      </span>
                    ) : (
                      <span
                        className={
                          rate >= 90
                            ? 'text-emerald-700'
                            : rate >= 75
                            ? 'text-amber-700'
                            : 'text-red-700'
                        }
                      >
                        {rate}%
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Complete Dose History Audit Log */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Detailed Consumption Audit Log ({filteredLogs.length} entries)
            </h3>
            <p className="text-xs text-slate-500">
              Complete timestamped log of every taken, skipped, snoozed, and PRN dose
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 no-print">
            <Filter className="h-4 w-4 text-slate-400" />
            <select
              value={selectedMedFilter}
              onChange={(e) => setSelectedMedFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
            >
              <option value="all">All Medications</option>
              {medications.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.strengthValue}
                  {m.strengthUnit})
                </option>
              ))}
            </select>

            <select
              value={selectedStatusFilter}
              onChange={(e) => setSelectedStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
            >
              <option value="all">All Statuses</option>
              <option value="taken">Taken</option>
              <option value="skipped">Skipped</option>
              <option value="missed">Missed</option>
              <option value="pending">Pending</option>
            </select>
          </div>
        </div>

        <div className="max-h-96 overflow-y-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-600">
              <tr>
                <th className="py-3 px-4">Date & Slot</th>
                <th className="py-3 px-4">Medication</th>
                <th className="py-3 px-4">Dose</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Logged At</th>
                <th className="py-3 px-4">Clinical / Audit Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {filteredLogs.slice(0, 60).map((log) => {
                const med = medMap.get(log.medicationId);
                return (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-800">
                      {log.scheduledDate} · <strong>{log.scheduledTime}</strong>
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-slate-900">
                      {med?.name || 'Unknown'}{' '}
                      <span className="font-mono text-xs font-normal text-slate-500">
                        ({med?.strengthValue}
                        {med?.strengthUnit})
                      </span>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-700">
                      {log.doseAmountTaken} {med?.doseUnitLabel}
                    </td>
                    <td className="py-2.5 px-4">
                      {log.status === 'taken' && (
                        <span className="inline-flex items-center gap-1 font-semibold text-xs text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Taken
                        </span>
                      )}
                      {log.status === 'skipped' && (
                        <span className="inline-flex items-center gap-1 font-semibold text-xs text-amber-700">
                          <XCircle className="h-3.5 w-3.5" /> Skipped
                        </span>
                      )}
                      {log.status === 'missed' && (
                        <span className="inline-flex items-center gap-1 font-semibold text-xs text-red-700">
                          <AlertCircle className="h-3.5 w-3.5" /> Missed
                        </span>
                      )}
                      {(log.status === 'pending' || log.status === 'snoozed') && (
                        <span className="inline-flex items-center gap-1 font-mono text-xs text-slate-500">
                          {log.status.toUpperCase()}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-600">
                      {log.actionTimestamp
                        ? formatTimeFromISO(log.actionTimestamp)
                        : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600">
                      {log.overrideWarningAccepted ? (
                        <span className="text-red-700 font-medium">
                          Override: {log.overrideWarningAccepted}
                        </span>
                      ) : log.skipReason ? (
                        <span>Reason: {log.skipReason}</span>
                      ) : log.isAsNeeded ? (
                        <span className="text-slate-500">PRN As-Needed intake</span>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

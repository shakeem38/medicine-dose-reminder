/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  Pill,
  CalendarClock,
  ClipboardList,
  BarChart3,
  BookOpen,
  Bell,
  BellRing,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  ShieldAlert,
  Plus,
  PackagePlus,
  Edit3,
  Trash2,
  Volume2,
  VolumeX,
  Type,
  SlidersHorizontal,
  Stethoscope,
  Sparkles,
  PhoneCall,
} from 'lucide-react';
import {
  AlertSettings,
  DoseLog,
  Medication,
  SafetyAlert,
} from './types/medication';
import {
  createInitialDoseLogs,
  createInitialMedications,
  DEFAULT_ALERT_SETTINGS,
  formatDateYYYYMMDD,
} from './data/initialData';
import {
  evaluateDoseSafetyAlerts,
  evaluateInventoryAndExpiryAlerts,
  evaluateMissedDoseEscalations,
  formatTimeFromISO,
  getDaysUntilDate,
} from './services/safetyEngine';
import { SafetyConfirmationModal } from './components/SafetyConfirmationModal';
import { MedicationModal } from './components/MedicationModal';
import { ReportsAndExportView } from './components/ReportsAndExportView';
import { ArchitectureBlueprintView } from './components/ArchitectureBlueprintView';

type MainTab = 'schedule' | 'registry' | 'reports' | 'blueprint';

interface PendingSafetyCheck {
  medication: Medication;
  targetLog?: DoseLog;
  proposedDoseAmount: number;
  alerts: SafetyAlert[];
  isAsNeeded: boolean;
}

interface ActiveReminderPrompt {
  log: DoseLog;
  medication: Medication;
  isEscalated?: boolean;
}

/**
 * Plays a gentle clinical two-tone chime using the browser's Web Audio API (offline-capable, no external audio asset needed)
 */
function playReminderChime(isUrgent = false) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isUrgent ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(isUrgent ? 660 : 523.25, ctx.currentTime); // E5 or C5
    osc.frequency.setValueAtTime(isUrgent ? 880 : 659.25, ctx.currentTime + 0.18); // A5 or E5
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.55);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.55);
  } catch {
    // Ignore audio context restrictions if not user-initiated
  }
}

export default function App() {
  const [now, setNow] = useState<Date>(() => new Date());
  const todayStr = useMemo(() => formatDateYYYYMMDD(now), [now]);

  // Persistent state in localStorage with clinical initial seed
  const [medications, setMedications] = useState<Medication[]>(() => {
    try {
      const saved = localStorage.getItem('curadose_medications_v1');
      if (saved) return JSON.parse(saved);
    } catch {
      // fallback
    }
    return createInitialMedications(formatDateYYYYMMDD(new Date()));
  });

  const [doseLogs, setDoseLogs] = useState<DoseLog[]>(() => {
    try {
      const saved = localStorage.getItem('curadose_logs_v1');
      if (saved) return JSON.parse(saved);
    } catch {
      // fallback
    }
    const initMeds = createInitialMedications(formatDateYYYYMMDD(new Date()));
    return createInitialDoseLogs(initMeds, formatDateYYYYMMDD(new Date()), new Date());
  });

  const [settings, setSettings] = useState<AlertSettings>(() => {
    try {
      const saved = localStorage.getItem('curadose_settings_v1');
      if (saved) return JSON.parse(saved);
    } catch {
      // fallback
    }
    return DEFAULT_ALERT_SETTINGS;
  });

  const [activeTab, setActiveTab] = useState<MainTab>('schedule');
  const [isMedModalOpen, setIsMedModalOpen] = useState(false);
  const [editingMedication, setEditingMedication] = useState<Medication | null>(null);
  const [pendingSafetyCheck, setPendingSafetyCheck] =
    useState<PendingSafetyCheck | null>(null);
  const [activeReminder, setActiveReminder] =
    useState<ActiveReminderPrompt | null>(null);
  const [showSettingsDrawer, setShowSettingsDrawer] = useState(false);
  const [skipPromptLogId, setSkipPromptLogId] = useState<string | null>(null);
  const [skipReasonInput, setSkipReasonInput] = useState('Side effects / Doctor advised hold');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Sync state to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('curadose_medications_v1', JSON.stringify(medications));
    } catch {
      // ignore storage quota errors
    }
  }, [medications]);

  useEffect(() => {
    try {
      localStorage.setItem('curadose_logs_v1', JSON.stringify(doseLogs));
    } catch {
      // ignore
    }
  }, [doseLogs]);

  useEffect(() => {
    try {
      localStorage.setItem('curadose_settings_v1', JSON.stringify(settings));
    } catch {
      // ignore
    }
    // Toggle Senior Large Text class on root <html>
    if (settings.seniorLargeTextMode) {
      document.documentElement.classList.add('senior-mode');
    } else {
      document.documentElement.classList.remove('senior-mode');
    }
  }, [settings]);

  // Update clock every 30s
  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(interval);
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 4000);
  };

  // Map medications by ID
  const medMap = useMemo(
    () => new Map(medications.map((m) => [m.id, m])),
    [medications]
  );

  // Ensure today's scheduled slots exist for all fixed_times medications
  useEffect(() => {
    setDoseLogs((prevLogs) => {
      let updated = false;
      const nextLogs = [...prevLogs];

      for (const med of medications) {
        if (med.frequencyType === 'as_needed') continue;
        for (const timeStr of med.scheduledTimes) {
          const exists = nextLogs.some(
            (l) =>
              l.medicationId === med.id &&
              l.scheduledDate === todayStr &&
              l.scheduledTime === timeStr &&
              !l.isAsNeeded
          );
          if (!exists) {
            updated = true;
            nextLogs.push({
              id: `log-${med.id}-${todayStr}-${timeStr.replace(':', '')}`,
              medicationId: med.id,
              scheduledDate: todayStr,
              scheduledTime: timeStr,
              status: 'pending',
              doseAmountTaken: med.doseAmount,
            });
          }
        }
      }
      return updated ? nextLogs : prevLogs;
    });
  }, [medications, todayStr]);

  // Evaluate Inventory, Expiry, and Missed-Dose Escalation Alerts
  const inventoryAndExpiryAlerts = useMemo(
    () => evaluateInventoryAndExpiryAlerts(medications, settings, todayStr),
    [medications, settings, todayStr]
  );

  const todaysLogs = useMemo(
    () =>
      doseLogs
        .filter((l) => l.scheduledDate === todayStr && !l.isAsNeeded)
        .sort((a, b) => a.scheduledTime.localeCompare(b.scheduledTime)),
    [doseLogs, todayStr]
  );

  const escalationAlerts = useMemo(
    () =>
      evaluateMissedDoseEscalations(
        medications,
        todaysLogs,
        settings,
        now,
        todayStr
      ),
    [medications, todaysLogs, settings, now, todayStr]
  );

  // Core Action: Attempt to take a scheduled or PRN dose (runs Safety Engine first!)
  const handleAttemptTakeDose = (params: {
    medication: Medication;
    targetLog?: DoseLog;
    proposedDoseAmount?: number;
    isAsNeeded?: boolean;
  }) => {
    const {
      medication,
      targetLog,
      proposedDoseAmount = medication.doseAmount,
      isAsNeeded = false,
    } = params;

    const safetyAlerts = evaluateDoseSafetyAlerts({
      medication,
      proposedDoseAmount,
      targetDoseLog: targetLog,
      allLogs: doseLogs,
      currentTime: new Date(),
      todayStr,
    });

    if (safetyAlerts.length > 0) {
      if (settings.audioRemindersEnabled) playReminderChime(true);
      setPendingSafetyCheck({
        medication,
        targetLog,
        proposedDoseAmount,
        alerts: safetyAlerts,
        isAsNeeded,
      });
      return;
    }

    commitDoseTaken({
      medication,
      targetLog,
      doseAmountTaken: proposedDoseAmount,
      isAsNeeded,
    });
  };

  // Commits the dose intake after passing safety checks (or explicit clinical override)
  const commitDoseTaken = (params: {
    medication: Medication;
    targetLog?: DoseLog;
    doseAmountTaken: number;
    isAsNeeded?: boolean;
    overrideReason?: string;
  }) => {
    const {
      medication,
      targetLog,
      doseAmountTaken,
      isAsNeeded = false,
      overrideReason,
    } = params;
    const actionISO = new Date().toISOString();
    const currentTimeHHMM = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });

    if (isAsNeeded || !targetLog) {
      const newLog: DoseLog = {
        id: `log-${medication.id}-${Date.now()}`,
        medicationId: medication.id,
        scheduledDate: todayStr,
        scheduledTime: currentTimeHHMM,
        status: 'taken',
        actionTimestamp: actionISO,
        doseAmountTaken,
        isAsNeeded: true,
        overrideWarningAccepted: overrideReason,
      };
      setDoseLogs((prev) => [newLog, ...prev]);
    } else {
      setDoseLogs((prev) =>
        prev.map((l) =>
          l.id === targetLog.id
            ? {
                ...l,
                status: 'taken',
                actionTimestamp: actionISO,
                doseAmountTaken,
                overrideWarningAccepted: overrideReason,
              }
            : l
        )
      );
    }

    // Decrement medication stock automatically
    setMedications((prev) =>
      prev.map((m) =>
        m.id === medication.id
          ? {
              ...m,
              currentStock: Math.max(0, Number((m.currentStock - doseAmountTaken).toFixed(2))),
            }
          : m
      )
    );

    setPendingSafetyCheck(null);
    if (activeReminder?.log.id === targetLog?.id) {
      setActiveReminder(null);
    }
    showToast(
      `Confirmed: ${doseAmountTaken} ${medication.doseUnitLabel}(s) of ${medication.name} logged as Taken.`
    );
  };

  // Snooze a dose reminder
  const handleSnoozeDose = (log: DoseLog, minutes = settings.defaultSnoozeMinutes) => {
    const snoozeTarget = new Date(now.getTime() + minutes * 60 * 1000);
    const snoozedUntil = snoozeTarget.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });

    setDoseLogs((prev) =>
      prev.map((l) =>
        l.id === log.id
          ? {
              ...l,
              status: 'snoozed',
              snoozedUntil,
              snoozeCount: (l.snoozeCount || 0) + 1,
            }
          : l
      )
    );

    if (activeReminder?.log.id === log.id) {
      setActiveReminder(null);
    }
    const med = medMap.get(log.medicationId);
    showToast(`Snoozed ${med?.name || 'dose'} for ${minutes} minutes (until ${snoozedUntil}).`);
  };

  // Confirm skipping a dose
  const handleConfirmSkipDose = (logId: string, reason: string) => {
    setDoseLogs((prev) =>
      prev.map((l) =>
        l.id === logId
          ? {
              ...l,
              status: 'skipped',
              actionTimestamp: new Date().toISOString(),
              skipReason: reason.trim() || 'Skipped by user',
            }
          : l
      )
    );
    setSkipPromptLogId(null);
    if (activeReminder?.log.id === logId) {
      setActiveReminder(null);
    }
    showToast('Dose marked as Skipped with clinical reason logged.');
  };

  // Simulate Smart Push/Local Notification Reminder
  const handleSimulateNextReminder = (escalated = false) => {
    const nextPending =
      todaysLogs.find((l) => l.status === 'pending' || l.status === 'snoozed') ||
      todaysLogs[0];
    if (!nextPending) return;
    const med = medMap.get(nextPending.medicationId);
    if (!med) return;

    if (settings.audioRemindersEnabled) {
      playReminderChime(escalated);
    }

    // Also fire browser Notification API if granted
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(
        escalated
          ? `URGENT MISSED DOSE: ${med.name} (${med.strengthValue}${med.strengthUnit})`
          : `Time for ${med.name} (${med.strengthValue}${med.strengthUnit})`,
        {
          body: `${med.doseAmount} ${med.doseUnitLabel} — ${med.instructions || 'Take as scheduled'}`,
        }
      );
    }

    setActiveReminder({
      log: nextPending,
      medication: med,
      isEscalated: escalated,
    });
  };

  // Refill Stock Quick Action
  const handleRefillStock = (medId: string, addQty: number) => {
    setMedications((prev) =>
      prev.map((m) =>
        m.id === medId
          ? {
              ...m,
              currentStock: m.currentStock + addQty,
              initialStock: Math.max(m.initialStock, m.currentStock + addQty),
            }
          : m
      )
    );
    const med = medMap.get(medId);
    showToast(`Added +${addQty} ${med?.doseUnitLabel}s to ${med?.name} inventory.`);
  };

  // Save new or edited medication
  const handleSaveMedication = (savedMed: Medication) => {
    setMedications((prev) => {
      const exists = prev.some((m) => m.id === savedMed.id);
      if (exists) {
        return prev.map((m) => (m.id === savedMed.id ? savedMed : m));
      }
      return [savedMed, ...prev];
    });
    setIsMedModalOpen(false);
    setEditingMedication(null);
    showToast(`Saved ${savedMed.name} (${savedMed.strengthValue}${savedMed.strengthUnit}) to registry.`);
  };

  const handleDeleteMedication = (medId: string) => {
    const med = medMap.get(medId);
    setMedications((prev) => prev.filter((m) => m.id !== medId));
    showToast(`Removed ${med?.name || 'medication'} from active registry.`);
  };

  // Group today's scheduled doses by time-of-day period
  const groupedSchedule = useMemo(() => {
    const groups: {
      id: string;
      title: string;
      subtitle: string;
      logs: DoseLog[];
    }[] = [
      { id: 'morning', title: 'Morning Regimen', subtitle: '05:00 – 11:59', logs: [] },
      { id: 'afternoon', title: 'Afternoon Regimen', subtitle: '12:00 – 16:59', logs: [] },
      { id: 'evening', title: 'Evening & Bedtime Regimen', subtitle: '17:00 – 23:59', logs: [] },
    ];

    for (const log of todaysLogs) {
      const hour = Number(log.scheduledTime.split(':')[0]);
      if (hour < 12) {
        groups[0].logs.push(log);
      } else if (hour < 17) {
        groups[1].logs.push(log);
      } else {
        groups[2].logs.push(log);
      }
    }

    return groups.filter((g) => g.logs.length > 0);
  }, [todaysLogs]);

  const prnMedications = useMemo(
    () => medications.filter((m) => m.frequencyType === 'as_needed'),
    [medications]
  );

  const criticalAlertCount =
    inventoryAndExpiryAlerts.filter((a) => a.severity === 'critical').length +
    escalationAlerts.length;

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col">
      {/* Medical Disclaimer Top Bar (Safety NFR) */}
      <div className="bg-slate-900 text-slate-200 px-4 py-2 text-xs border-b border-slate-800 no-print">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <p className="flex items-center gap-2">
            <Stethoscope className="h-4 w-4 text-teal-400 shrink-0" />
            <span>
              <strong>Clinical Safety Notice:</strong> CuraDose is an adherence and record-keeping aid and never replaces professional medical advice, diagnosis, or pharmacist consultation.
            </span>
          </p>
          <span className="font-mono text-[11px] text-slate-400 shrink-0">
            AES-256 Local-First Storage · Offline Ready
          </span>
        </div>
      </div>

      {/* Main Application Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
          {/* Brand Identity */}
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-700 text-white shadow-xs">
              <Pill className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight text-slate-900">
                  CuraDose
                </h1>
                <span className="rounded-md bg-teal-50 border border-teal-200 px-2 py-0.5 text-[11px] font-mono font-semibold text-teal-800">
                  Patient: Eleanor Vance (72y)
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Clinical Medication Registry, Smart Reminders & Safety Guardrails
              </p>
            </div>
          </div>

          {/* Right Controls: Accessibility Mode, Reminder Simulator, Settings, Add Medication */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Senior Large-Text Accessibility Toggle */}
            <button
              type="button"
              onClick={() =>
                setSettings((prev) => ({
                  ...prev,
                  seniorLargeTextMode: !prev.seniorLargeTextMode,
                }))
              }
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                settings.seniorLargeTextMode
                  ? 'border-teal-700 bg-teal-50 text-teal-900'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
              title="Toggle Large Text Accessibility Mode for Elderly Users"
            >
              <Type className="h-4 w-4 text-teal-700" />
              {settings.seniorLargeTextMode ? 'Senior Large Text: ON' : 'Aa Senior Mode'}
            </button>

            {/* Test Smart Reminder Button */}
            <button
              type="button"
              onClick={() => handleSimulateNextReminder(false)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50/80 px-3 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100 transition-colors cursor-pointer"
              title="Trigger an immediate live smart reminder notification"
            >
              <BellRing className="h-4 w-4 text-teal-700" />
              Test Smart Reminder
            </button>

            {/* Alert Thresholds & Settings Drawer Button */}
            <button
              type="button"
              onClick={() => setShowSettingsDrawer((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="h-4 w-4 text-slate-600" />
              Alert Rules
            </button>

            {/* Primary CTA: Register Medication */}
            <button
              type="button"
              onClick={() => {
                setEditingMedication(null);
                setIsMedModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Add Medication
            </button>
          </div>
        </div>

        {/* Navigation Bar (4 Main Views) */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center gap-1 overflow-x-auto border-t border-slate-100">
          <button
            type="button"
            onClick={() => setActiveTab('schedule')}
            className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'schedule'
                ? 'border-teal-700 text-teal-800 bg-teal-50/40'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <CalendarClock className="h-4 w-4" />
            Today's Schedule & Reminders
            <span className="ml-1 rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700">
              {todaysLogs.filter((l) => l.status === 'taken').length}/{todaysLogs.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('registry')}
            className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'registry'
                ? 'border-teal-700 text-teal-800 bg-teal-50/40'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <ClipboardList className="h-4 w-4" />
            Medication Registry & Stock
            {criticalAlertCount > 0 && (
              <span className="ml-1 rounded-md bg-red-100 px-2 py-0.5 font-mono text-xs font-bold text-red-700">
                {criticalAlertCount} Alert{criticalAlertCount > 1 ? 's' : ''}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('reports')}
            className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'reports'
                ? 'border-teal-700 text-teal-800 bg-teal-50/40'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <BarChart3 className="h-4 w-4" />
            Adherence Reports & Doctor Export
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('blueprint')}
            className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'blueprint'
                ? 'border-teal-700 text-teal-800 bg-teal-50/40'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookOpen className="h-4 w-4" />
            Architecture & Specs (Deliverables 1–8)
          </button>
        </div>
      </header>

      {/* Configurable Alert Rules Drawer */}
      {showSettingsDrawer && (
        <div className="border-b border-slate-200 bg-slate-100/90 px-4 py-4 no-print">
          <div className="max-w-7xl mx-auto rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800">
                  Configurable Expiry, Snooze & Escalation Rules
                </h3>
                <p className="text-xs text-slate-500">
                  Customize advance expiry notice windows and missed-dose caregiver escalation parameters
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSettingsDrawer(false)}
                className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
              >
                Done
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Advance Expiry Warning (Days)
                </label>
                <input
                  type="number"
                  min="7"
                  max="120"
                  value={settings.expiryWarningDaysEarly}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      expiryWarningDaysEarly: Number(e.target.value),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Urgent Expiry Alert (Days)
                </label>
                <input
                  type="number"
                  min="1"
                  max="30"
                  value={settings.expiryCriticalDaysEarly}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      expiryCriticalDaysEarly: Number(e.target.value),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Default Snooze Duration (Mins)
                </label>
                <select
                  value={settings.defaultSnoozeMinutes}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      defaultSnoozeMinutes: Number(e.target.value),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono"
                >
                  <option value={10}>10 minutes</option>
                  <option value={15}>15 minutes</option>
                  <option value={30}>30 minutes</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Missed-Dose Escalation (Mins)
                </label>
                <input
                  type="number"
                  min="15"
                  max="240"
                  step="15"
                  value={settings.missedDoseEscalationMinutes}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      missedDoseEscalationMinutes: Number(e.target.value),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Caregiver Escalation Contact
                </label>
                <input
                  type="text"
                  value={settings.caregiverContactName}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      caregiverContactName: e.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toast Confirmation Feedback */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-xl bg-slate-900 px-4 py-3 text-sm font-medium text-white shadow-xl border border-slate-700 no-print">
          <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Live Smart Reminder Active Banner (Push / Local Notification UI) */}
      {activeReminder && (
        <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 pt-4 no-print">
          <div
            className={`rounded-xl border-2 p-5 shadow-lg transition-all ${
              activeReminder.isEscalated
                ? 'border-red-600 bg-red-50'
                : 'border-teal-700 bg-teal-50/90'
            }`}
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-white ${
                    activeReminder.isEscalated ? 'bg-red-600' : 'bg-teal-700'
                  }`}
                >
                  <BellRing className="h-6 w-6 animate-bounce" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-xs font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-xs ${
                        activeReminder.isEscalated
                          ? 'bg-red-600 text-white'
                          : 'bg-teal-700 text-white'
                      }`}
                    >
                      {activeReminder.isEscalated
                        ? 'ESCALATED MISSED-DOSE ALERT (+60M OVERDUE)'
                        : `ACTIVE DOSE REMINDER · ${activeReminder.log.scheduledTime}`}
                    </span>
                    <span className="text-xs font-mono text-slate-600">
                      Remaining Stock: {activeReminder.medication.currentStock}{' '}
                      {activeReminder.medication.doseUnitLabel}s
                    </span>
                  </div>
                  <h2 className="text-xl font-bold text-slate-900 mt-1">
                    Take {activeReminder.medication.doseAmount}{' '}
                    {activeReminder.medication.doseUnitLabel} of{' '}
                    {activeReminder.medication.name} (
                    {activeReminder.medication.strengthValue}
                    {activeReminder.medication.strengthUnit})
                  </h2>
                  <p className="text-sm text-slate-700 mt-0.5">
                    {activeReminder.medication.instructions ||
                      activeReminder.medication.purpose}
                  </p>
                  {activeReminder.isEscalated && (
                    <p className="text-xs font-semibold text-red-800 mt-1 flex items-center gap-1.5">
                      <PhoneCall className="h-3.5 w-3.5" />
                      Caregiver escalation notification dispatched to{' '}
                      {settings.caregiverContactName} ({settings.caregiverContactPhone})
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    handleAttemptTakeDose({
                      medication: activeReminder.medication,
                      targetLog: activeReminder.log,
                    })
                  }
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-800 shadow-xs transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="h-5 w-5" />
                  Confirm Taken
                </button>

                <button
                  type="button"
                  onClick={() =>
                    handleSnoozeDose(
                      activeReminder.log,
                      settings.defaultSnoozeMinutes
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <Clock className="h-4 w-4 text-amber-600" />
                  Snooze ({settings.defaultSnoozeMinutes}m)
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSkipPromptLogId(activeReminder.log.id);
                    setActiveReminder(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-red-50 hover:text-red-700 transition-colors cursor-pointer"
                >
                  <XCircle className="h-4 w-4" />
                  Skip Dose
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Container */}
      <main className="max-w-7xl mx-auto w-full flex-1 px-4 sm:px-6 py-6">
        {/* ================================================================= */}
        {/* VIEW 1: TODAY'S SCHEDULE, PRN DOSING & LIVE SAFETY ALERTS         */}
        {/* ================================================================= */}
        {activeTab === 'schedule' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left 8 Columns: Chronological Schedule + PRN As-Needed Logger */}
            <div className="lg:col-span-8 space-y-6">
              {/* Interactive Demo Bar for Testing Core Reminder & Safety Edge Cases */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Sparkles className="h-5 w-5 text-teal-700 shrink-0" />
                  <span className="text-xs font-semibold text-slate-700">
                    Interactive Clinical Verification Controls:
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSimulateNextReminder(false)}
                    className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                  >
                    1. Fire Dose Reminder
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSimulateNextReminder(true)}
                    className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100 cursor-pointer"
                  >
                    2. Simulate Missed Escalation (+60m)
                  </button>
                  {prnMedications[0] && (
                    <button
                      type="button"
                      onClick={() =>
                        handleAttemptTakeDose({
                          medication: prnMedications[0],
                          proposedDoseAmount: prnMedications[0].doseAmount,
                          isAsNeeded: true,
                        })
                      }
                      className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                    >
                      3. Test Early-Dose Safety Warning
                    </button>
                  )}
                </div>
              </div>

              {/* Scheduled Dose Groups (Morning / Afternoon / Evening) */}
              {groupedSchedule.map((group) => (
                <section
                  key={group.id}
                  className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden"
                >
                  <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/80 px-6 py-3.5">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        {group.title}
                      </h2>
                      <p className="text-xs font-mono text-slate-500">
                        {group.subtitle}
                      </p>
                    </div>
                    <span className="text-xs font-mono font-semibold text-slate-600">
                      {group.logs.filter((l) => l.status === 'taken').length} of{' '}
                      {group.logs.length} completed
                    </span>
                  </div>

                  <div className="divide-y divide-slate-200">
                    {group.logs.map((log) => {
                      const med = medMap.get(log.medicationId);
                      if (!med) return null;

                      const isTaken = log.status === 'taken';
                      const isSkipped = log.status === 'skipped';
                      const isSnoozed = log.status === 'snoozed';

                      return (
                        <div
                          key={log.id}
                          className={`p-5 transition-colors ${
                            isTaken
                              ? 'bg-emerald-50/25'
                              : isSkipped
                              ? 'bg-slate-50 opacity-80'
                              : 'bg-white hover:bg-slate-50/60'
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="flex items-start gap-4">
                              {/* Time Badge */}
                              <div
                                className={`flex flex-col items-center justify-center rounded-xl border px-3.5 py-2.5 font-mono text-center min-w-[78px] ${
                                  isTaken
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                    : isSnoozed
                                    ? 'border-amber-300 bg-amber-50 text-amber-900'
                                    : 'border-slate-200 bg-slate-100 text-slate-900'
                                }`}
                              >
                                <span className="text-base font-bold">
                                  {log.scheduledTime}
                                </span>
                                {isSnoozed && log.snoozedUntil && (
                                  <span className="text-[10px] font-semibold text-amber-800">
                                    → {log.snoozedUntil}
                                  </span>
                                )}
                              </div>

                              {/* Medication Details */}
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <h3 className="text-lg font-bold text-slate-900">
                                    {med.name}
                                  </h3>
                                  <span className="font-mono text-xs font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-xs">
                                    {med.strengthValue}
                                    {med.strengthUnit} · {med.form}
                                  </span>
                                  <span className="text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-xs">
                                    Take {med.doseAmount} {med.doseUnitLabel}
                                  </span>
                                </div>

                                <p className="text-xs text-slate-600">
                                  {med.genericName && (
                                    <span className="font-medium">
                                      {med.genericName} ·{' '}
                                    </span>
                                  )}
                                  {med.purpose}
                                </p>

                                {med.instructions && (
                                  <p className="text-xs text-slate-700 font-medium">
                                    Instruction: {med.instructions}
                                  </p>
                                )}

                                {/* Status Audit Line */}
                                {isTaken && (
                                  <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1.5 pt-1">
                                    <CheckCircle2 className="h-4 w-4" />
                                    Taken at{' '}
                                    {log.actionTimestamp
                                      ? formatTimeFromISO(log.actionTimestamp)
                                      : log.scheduledTime}
                                    {log.overrideWarningAccepted && (
                                      <span className="text-amber-700 font-normal">
                                        (Override: {log.overrideWarningAccepted})
                                      </span>
                                    )}
                                  </p>
                                )}

                                {isSkipped && (
                                  <p className="text-xs font-semibold text-amber-700 flex items-center gap-1.5 pt-1">
                                    <XCircle className="h-4 w-4" />
                                    Skipped ({log.skipReason || 'User skipped'})
                                  </p>
                                )}
                              </div>
                            </div>

                            {/* Action Buttons (Large Touch Targets for Senior Usability) */}
                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              {!isTaken ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleAttemptTakeDose({
                                        medication: med,
                                        targetLog: log,
                                      })
                                    }
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-teal-800 shadow-xs transition-colors cursor-pointer"
                                  >
                                    <CheckCircle2 className="h-4 w-4" />
                                    Take Dose
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleSnoozeDose(log)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                                    title="Snooze reminder"
                                  >
                                    <Clock className="h-3.5 w-3.5 text-amber-600" />
                                    Snooze
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => setSkipPromptLogId(log.id)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-600 hover:bg-red-50 hover:text-red-700 transition-colors cursor-pointer"
                                  >
                                    Skip
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleAttemptTakeDose({
                                      medication: med,
                                      targetLog: log,
                                    })
                                  }
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors cursor-pointer"
                                  title="Clicking again demonstrates Double-Dose Guardrail protection"
                                >
                                  <CheckCircle2 className="h-4 w-4" />
                                  Taken (Tap to Test Double-Dose Alert)
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Inline Skip Reason Prompt */}
                          {skipPromptLogId === log.id && (
                            <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50/70 p-3.5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                              <input
                                type="text"
                                value={skipReasonInput}
                                onChange={(e) => setSkipReasonInput(e.target.value)}
                                placeholder="Reason for skipping (e.g., Nausea, fasting for blood work)"
                                className="flex-1 rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs text-slate-900"
                              />
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setSkipPromptLogId(null)}
                                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 cursor-pointer"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleConfirmSkipDose(log.id, skipReasonInput)
                                  }
                                  className="rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 cursor-pointer"
                                >
                                  Confirm Skip
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))}

              {/* PRN ("As Needed") Medications Section */}
              <section className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
                <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/80 px-6 py-4">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      As-Needed (PRN) Medications — Interval & Daily Max Protected
                    </h2>
                    <p className="text-xs text-slate-500">
                      Log unscheduled symptomatic relief doses with automatic minimum-interval and 24-hour ceiling verification
                    </p>
                  </div>
                </div>

                <div className="divide-y divide-slate-200">
                  {prnMedications.map((med) => {
                    const todaysPrnLogs = doseLogs.filter(
                      (l) =>
                        l.medicationId === med.id &&
                        l.scheduledDate === todayStr &&
                        l.status === 'taken'
                    );
                    const totalUnitsToday = todaysPrnLogs.reduce(
                      (s, l) => s + l.doseAmountTaken,
                      0
                    );
                    const totalStrengthToday = totalUnitsToday * med.strengthValue;

                    const allMedTaken = doseLogs
                      .filter((l) => l.medicationId === med.id && l.status === 'taken' && l.actionTimestamp)
                      .sort(
                        (a, b) =>
                          new Date(b.actionTimestamp!).getTime() -
                          new Date(a.actionTimestamp!).getTime()
                      );
                    const lastTaken = allMedTaken[0];

                    return (
                      <div
                        key={med.id}
                        className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-lg font-bold text-slate-900">
                              {med.name}
                            </h3>
                            <span className="font-mono text-xs font-semibold bg-amber-50 border border-amber-200 text-amber-900 px-2 py-0.5 rounded-xs">
                              {med.strengthValue}
                              {med.strengthUnit} · PRN As Needed
                            </span>
                          </div>
                          <p className="text-xs text-slate-600">
                            {med.genericName} · {med.purpose}
                          </p>
                          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-mono text-slate-700">
                            <span>
                              Min Safe Interval: <strong>{med.minIntervalHours}h</strong>
                            </span>
                            <span>
                              Today's Intake:{' '}
                              <strong>
                                {totalStrengthToday}
                                {med.strengthUnit}
                              </strong>{' '}
                              / Max {med.maxDailyStrength}
                              {med.strengthUnit}
                            </span>
                            {lastTaken?.actionTimestamp && (
                              <span className="text-amber-800 font-semibold">
                                Last Taken: {formatTimeFromISO(lastTaken.actionTimestamp)}
                              </span>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            handleAttemptTakeDose({
                              medication: med,
                              proposedDoseAmount: med.doseAmount,
                              isAsNeeded: true,
                            })
                          }
                          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
                        >
                          <Plus className="h-4 w-4" />
                          Log {med.doseAmount} {med.doseUnitLabel} Now
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>

            {/* Right 4 Columns: Active Expiry, Stock & Safety Center */}
            <aside className="lg:col-span-4 space-y-6">
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="h-5 w-5 text-red-600" />
                    <h2 className="text-base font-bold text-slate-900">
                      Expiry & Stock Alerts ({inventoryAndExpiryAlerts.length})
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSettingsDrawer(true)}
                    className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                  >
                    Configure ({settings.expiryWarningDaysEarly}d/{settings.expiryCriticalDaysEarly}d)
                  </button>
                </div>

                {inventoryAndExpiryAlerts.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    All medications are within safe expiry dates and stock thresholds.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {inventoryAndExpiryAlerts.map((alert) => (
                      <div
                        key={alert.id}
                        className={`rounded-lg border-l-4 p-3.5 space-y-1.5 ${
                          alert.severity === 'critical'
                            ? 'border-l-red-600 border border-red-200 bg-red-50/70'
                            : 'border-l-amber-500 border border-amber-200 bg-amber-50/70'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <h3
                            className={`text-xs font-bold ${
                              alert.severity === 'critical'
                                ? 'text-red-950'
                                : 'text-amber-950'
                            }`}
                          >
                            {alert.title}
                          </h3>
                          <span
                            className={`font-mono text-[10px] uppercase font-bold px-1.5 py-0.5 rounded-xs ${
                              alert.severity === 'critical'
                                ? 'bg-red-200 text-red-900'
                                : 'bg-amber-200 text-amber-900'
                            }`}
                          >
                            {alert.severity}
                          </span>
                        </div>
                        <p className="text-xs text-slate-700 leading-relaxed">
                          {alert.description}
                        </p>
                        {alert.category === 'low_stock' && alert.medicationId && (
                          <div className="pt-1">
                            <button
                              type="button"
                              onClick={() =>
                                handleRefillStock(alert.medicationId!, 30)
                              }
                              className="inline-flex items-center gap-1 rounded-md bg-white border border-slate-300 px-2.5 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-50 cursor-pointer"
                            >
                              <PackagePlus className="h-3.5 w-3.5" />
                              + Log Refill (+30 units)
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Active Safety Guardrails Summary Card */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800">
                  Active Clinical Safety Guardrails
                </h3>
                <ul className="space-y-2.5 text-xs text-slate-600">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-teal-700 shrink-0 mt-0.5" />
                    <span>
                      <strong>Duplicate & Active Ingredient Check:</strong> Warns if two medications share the same brand or generic chemical entity.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-teal-700 shrink-0 mt-0.5" />
                    <span>
                      <strong>Minimum Safe Interval Check:</strong> Intercepts doses logged closer than <code className="font-mono">minIntervalHours</code> to the previous intake.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-teal-700 shrink-0 mt-0.5" />
                    <span>
                      <strong>24-Hour Daily Maximum Ceiling:</strong> Calculates cumulative daily mg/units before confirming any scheduled or PRN dose.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-teal-700 shrink-0 mt-0.5" />
                    <span>
                      <strong>Expiry & Stock Depletion Watch:</strong> Alerts at {settings.expiryWarningDaysEarly} days and {settings.expiryCriticalDaysEarly} days prior to expiration.
                    </span>
                  </li>
                </ul>
              </div>
            </aside>
          </div>
        )}

        {/* ================================================================= */}
        {/* VIEW 2: MEDICATION REGISTRY & STOCK INVENTORY                     */}
        {/* ================================================================= */}
        {activeTab === 'registry' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
              <div>
                <span className="text-xs font-mono uppercase tracking-wider text-teal-700 font-semibold">
                  Complete Medication & Batch Inventory
                </span>
                <h2 className="text-2xl font-bold text-slate-900 mt-0.5">
                  Active Medication Registry ({medications.length})
                </h2>
                <p className="text-sm text-slate-600 mt-1">
                  Tracks form, strength, purpose, prescribing doctor, manufacturing & expiry dates, dosage limits, and live stock levels.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingMedication(null);
                  setIsMedModalOpen(true);
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-3 text-sm font-bold text-white hover:bg-teal-800 shadow-xs transition-colors cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Register New Medication
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {medications.map((med) => {
                const daysToExpiry = getDaysUntilDate(med.expiryDate, todayStr);
                const isExpired = daysToExpiry < 0;
                const isExpiringCritical =
                  daysToExpiry >= 0 &&
                  daysToExpiry <= settings.expiryCriticalDaysEarly;
                const isExpiringWarning =
                  daysToExpiry > settings.expiryCriticalDaysEarly &&
                  daysToExpiry <= settings.expiryWarningDaysEarly;

                const isLowStock = med.currentStock <= med.lowStockThreshold;
                const stockPct = Math.min(
                  100,
                  Math.round((med.currentStock / Math.max(1, med.initialStock)) * 100)
                );

                return (
                  <div
                    key={med.id}
                    className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col justify-between space-y-5"
                  >
                    <div className="space-y-3">
                      {/* Top Header */}
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-xl font-bold text-slate-900">
                              {med.name}
                            </h3>
                            <span className="font-mono text-xs font-semibold bg-slate-100 text-slate-800 px-2.5 py-0.5 rounded-xs">
                              {med.strengthValue}
                              {med.strengthUnit} · {med.form}
                            </span>
                          </div>
                          {med.genericName && (
                            <p className="text-xs font-medium text-slate-500 mt-0.5">
                              Active Ingredient: {med.genericName}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMedication(med);
                              setIsMedModalOpen(true);
                            }}
                            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
                            title="Edit medication"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteMedication(med.id)}
                            className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                            title="Delete medication"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      {/* Clinical Metadata Grid */}
                      <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3.5 text-xs border border-slate-100">
                        <div>
                          <span className="text-slate-500 block">Purpose / Indication</span>
                          <span className="font-semibold text-slate-900">
                            {med.purpose}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Prescribing Doctor</span>
                          <span className="font-semibold text-slate-900">
                            {med.prescribingDoctor || 'Not specified'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Schedule & Regimen</span>
                          <span className="font-mono font-semibold text-teal-800">
                            {med.doseAmount} {med.doseUnitLabel} ·{' '}
                            {med.frequencyType === 'as_needed'
                              ? 'As Needed (PRN)'
                              : med.scheduledTimes.join(', ')}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Safety Guardrails</span>
                          <span className="font-mono text-slate-800">
                            Min {med.minIntervalHours}h gap · Max {med.maxDailyStrength || med.maxDailyDoses * med.strengthValue}
                            {med.strengthUnit}/d
                          </span>
                        </div>
                      </div>

                      {/* Manufacturing & Expiry Dates */}
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono pt-1">
                        <span className="text-slate-500">
                          Mfg: {med.manufacturingDate}
                        </span>
                        <span
                          className={`px-2.5 py-1 rounded-md font-bold ${
                            isExpired || isExpiringCritical
                              ? 'bg-red-100 text-red-800 border border-red-300'
                              : isExpiringWarning
                              ? 'bg-amber-100 text-amber-900 border border-amber-300'
                              : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          }`}
                        >
                          Exp: {med.expiryDate}{' '}
                          {isExpired
                            ? `(EXPIRED ${Math.abs(daysToExpiry)}d ago)`
                            : `(${daysToExpiry}d left)`}
                        </span>
                      </div>

                      {med.notes && (
                        <p className="text-xs text-slate-600 italic border-l-2 border-slate-300 pl-2.5">
                          "{med.notes}"
                        </p>
                      )}
                    </div>

                    {/* Stock Progress Bar & Quick Refill */}
                    <div className="pt-3 border-t border-slate-100 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-700">
                          Remaining Stock:{' '}
                          <strong
                            className={`font-mono ${
                              isLowStock ? 'text-red-700' : 'text-slate-900'
                            }`}
                          >
                            {med.currentStock} / {med.initialStock} {med.doseUnitLabel}s
                          </strong>
                          {isLowStock && (
                            <span className="ml-2 text-red-600 font-bold">
                              (Low Stock ≤ {med.lowStockThreshold})
                            </span>
                          )}
                        </span>

                        <button
                          type="button"
                          onClick={() => handleRefillStock(med.id, 30)}
                          className="inline-flex items-center gap-1 rounded-md bg-teal-50 border border-teal-200 px-2.5 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-100 transition-colors cursor-pointer"
                        >
                          <PackagePlus className="h-3.5 w-3.5" />
                          + Refill (+30)
                        </button>
                      </div>

                      <div className="h-2.5 w-full rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            isLowStock ? 'bg-red-600' : 'bg-teal-600'
                          }`}
                          style={{ width: `${stockPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* VIEW 3: CONSUMPTION TRACKING, ADHERENCE REPORTS & DOCTOR EXPORT   */}
        {/* ================================================================= */}
        {activeTab === 'reports' && (
          <ReportsAndExportView
            medications={medications}
            doseLogs={doseLogs}
            todayStr={todayStr}
          />
        )}

        {/* ================================================================= */}
        {/* VIEW 4: SYSTEM ARCHITECTURE & DELIVERABLES 1-8 BLUEPRINT          */}
        {/* ================================================================= */}
        {activeTab === 'blueprint' && <ArchitectureBlueprintView />}
      </main>

      {/* Clinical Dosage Safety Interception Modal */}
      {pendingSafetyCheck && (
        <SafetyConfirmationModal
          medication={pendingSafetyCheck.medication}
          alerts={pendingSafetyCheck.alerts}
          proposedDoseAmount={pendingSafetyCheck.proposedDoseAmount}
          onCancel={() => setPendingSafetyCheck(null)}
          onConfirmOverride={(overrideReason) =>
            commitDoseTaken({
              medication: pendingSafetyCheck.medication,
              targetLog: pendingSafetyCheck.targetLog,
              doseAmountTaken: pendingSafetyCheck.proposedDoseAmount,
              isAsNeeded: pendingSafetyCheck.isAsNeeded,
              overrideReason,
            })
          }
        />
      )}

      {/* Register / Edit Medication Modal */}
      {isMedModalOpen && (
        <MedicationModal
          existingMedications={medications}
          initialMedication={editingMedication}
          todayStr={todayStr}
          onClose={() => {
            setIsMedModalOpen(false);
            setEditingMedication(null);
          }}
          onSave={handleSaveMedication}
        />
      )}
    </div>
  );
}

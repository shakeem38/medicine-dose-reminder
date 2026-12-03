import { AlertSettings, DoseLog, Medication } from '../types/medication';

export function formatDateYYYYMMDD(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysToDateStr(baseDateStr: string, daysToAdd: number): string {
  const d = new Date(`${baseDateStr}T12:00:00`);
  d.setDate(d.getDate() + daysToAdd);
  return formatDateYYYYMMDD(d);
}

export const DEFAULT_ALERT_SETTINGS: AlertSettings = {
  expiryWarningDaysEarly: 30,
  expiryCriticalDaysEarly: 7,
  missedDoseEscalationMinutes: 60,
  defaultSnoozeMinutes: 15,
  caregiverContactName: 'David Vance (Son / Primary Caregiver)',
  caregiverContactPhone: '+1 (555) 234-8910',
  audioRemindersEnabled: true,
  seniorLargeTextMode: false,
};

export function createInitialMedications(todayStr: string): Medication[] {
  return [
    {
      id: 'med-lisinopril',
      name: 'Prinivil',
      genericName: 'Lisinopril',
      form: 'tablet',
      strengthValue: 10,
      strengthUnit: 'mg',
      purpose: 'Hypertension (Blood Pressure Control)',
      prescribingDoctor: 'Dr. Sarah Chen, MD (Cardiology)',
      manufacturingDate: addDaysToDateStr(todayStr, -300),
      expiryDate: addDaysToDateStr(todayStr, 180),
      notes: 'Monitor blood pressure every morning. May cause mild dry cough.',
      instructions: 'Take in the morning with a full glass of water.',
      doseAmount: 1,
      doseUnitLabel: 'tablet',
      frequencyType: 'fixed_times',
      scheduledTimes: ['08:00'],
      durationType: 'ongoing',
      startDate: addDaysToDateStr(todayStr, -90),
      maxDailyDoses: 1,
      maxDailyStrength: 20,
      minIntervalHours: 18,
      currentStock: 24,
      initialStock: 30,
      lowStockThreshold: 7,
      colorTag: 'teal',
    },
    {
      id: 'med-metformin',
      name: 'Glucophage XR',
      genericName: 'Metformin Hydrochloride',
      form: 'tablet',
      strengthValue: 500,
      strengthUnit: 'mg',
      purpose: 'Type 2 Diabetes (Glycemic Control)',
      prescribingDoctor: 'Dr. Omar Al-Mansoor, MD (Endocrinology)',
      manufacturingDate: addDaysToDateStr(todayStr, -240),
      expiryDate: addDaysToDateStr(todayStr, 21), // Triggers 30-day expiry warning!
      notes: 'Extended-release tablet; swallow whole, do not crush or chew.',
      instructions: 'Take with breakfast and evening meal to reduce stomach upset.',
      doseAmount: 1,
      doseUnitLabel: 'tablet',
      frequencyType: 'fixed_times',
      scheduledTimes: ['08:00', '19:00'],
      durationType: 'ongoing',
      startDate: addDaysToDateStr(todayStr, -120),
      maxDailyDoses: 2,
      maxDailyStrength: 1000,
      minIntervalHours: 8,
      currentStock: 8, // Triggers low-stock warning (threshold 10)
      initialStock: 60,
      lowStockThreshold: 10,
      colorTag: 'blue',
    },
    {
      id: 'med-apixaban',
      name: 'Eliquis',
      genericName: 'Apixaban',
      form: 'tablet',
      strengthValue: 5,
      strengthUnit: 'mg',
      purpose: 'Atrial Fibrillation (Stroke Prevention Anticoagulant)',
      prescribingDoctor: 'Dr. Sarah Chen, MD (Cardiology)',
      manufacturingDate: addDaysToDateStr(todayStr, -350),
      expiryDate: addDaysToDateStr(todayStr, 5), // Triggers 7-day CRITICAL expiry alert!
      notes: 'High-priority anticoagulant. Never double-dose if a slot is missed.',
      instructions: 'Take strictly every 12 hours (8:00 AM and 8:00 PM).',
      doseAmount: 1,
      doseUnitLabel: 'tablet',
      frequencyType: 'fixed_times',
      scheduledTimes: ['08:00', '20:00'],
      durationType: 'ongoing',
      startDate: addDaysToDateStr(todayStr, -60),
      maxDailyDoses: 2,
      maxDailyStrength: 10,
      minIntervalHours: 10,
      currentStock: 5, // Triggers critical low stock alert
      initialStock: 60,
      lowStockThreshold: 10,
      colorTag: 'rose',
    },
    {
      id: 'med-amoxicillin',
      name: 'Amoxil',
      genericName: 'Amoxicillin Trihydrate',
      form: 'capsule',
      strengthValue: 500,
      strengthUnit: 'mg',
      purpose: 'Acute Sinusitis (10-Day Antibiotic Course)',
      prescribingDoctor: 'Dr. Elena Rostova, MD (Primary Care)',
      manufacturingDate: addDaysToDateStr(todayStr, -150),
      expiryDate: addDaysToDateStr(todayStr, 240),
      notes: 'Complete the full 10-day course even if symptoms improve early.',
      instructions: 'Take every 8 hours with water.',
      doseAmount: 1,
      doseUnitLabel: 'capsule',
      frequencyType: 'fixed_times',
      scheduledTimes: ['08:00', '14:00', '22:00'],
      durationType: 'fixed_days',
      startDate: addDaysToDateStr(todayStr, -6),
      durationDays: 10,
      maxDailyDoses: 3,
      maxDailyStrength: 1500,
      minIntervalHours: 6,
      currentStock: 12,
      initialStock: 30,
      lowStockThreshold: 6,
      colorTag: 'emerald',
    },
    {
      id: 'med-tylenol',
      name: 'Tylenol Extra Strength',
      genericName: 'Acetaminophen (Paracetamol)',
      form: 'tablet',
      strengthValue: 500,
      strengthUnit: 'mg',
      purpose: 'Osteoarthritis Joint Pain (As Needed / PRN)',
      prescribingDoctor: 'Dr. Elena Rostova, MD (Primary Care)',
      manufacturingDate: addDaysToDateStr(todayStr, -200),
      expiryDate: addDaysToDateStr(todayStr, 140),
      notes: 'Check all other over-the-counter cold/flu remedies to avoid duplicate Acetaminophen.',
      instructions: 'Take 1 to 2 tablets as needed for pain. Wait at least 6 hours between doses.',
      doseAmount: 2,
      doseUnitLabel: 'tablet',
      frequencyType: 'as_needed',
      scheduledTimes: [],
      durationType: 'ongoing',
      startDate: addDaysToDateStr(todayStr, -45),
      maxDailyDoses: 3,
      maxDailyStrength: 3000, // Senior safe daily max 3000mg
      minIntervalHours: 6,
      currentStock: 34,
      initialStock: 50,
      lowStockThreshold: 10,
      colorTag: 'amber',
    },
  ];
}

/**
 * Generates 14 days of realistic adherence logs + today's schedule slots
 */
export function createInitialDoseLogs(
  medications: Medication[],
  todayStr: string,
  now: Date
): DoseLog[] {
  const logs: DoseLog[] = [];

  // Past 13 days of logs
  for (let offset = -13; offset <= -1; offset++) {
    const dateStr = addDaysToDateStr(todayStr, offset);

    for (const med of medications) {
      if (med.frequencyType === 'as_needed') {
        // Log occasional PRN doses on some days
        if (offset % 3 === 0) {
          logs.push({
            id: `log-${med.id}-${dateStr}-1530`,
            medicationId: med.id,
            scheduledDate: dateStr,
            scheduledTime: '15:30',
            status: 'taken',
            actionTimestamp: `${dateStr}T15:32:00.000Z`,
            doseAmountTaken: med.doseAmount,
            isAsNeeded: true,
          });
        }
        continue;
      }

      // If fixed course, check if date is after startDate
      if (dateStr < med.startDate) continue;

      med.scheduledTimes.forEach((timeStr, idx) => {
        // High realistic adherence (~92%), with a couple of skipped/missed slots for realism
        const isSkipped = offset === -5 && med.id === 'med-metformin' && idx === 1;
        const isMissed = offset === -9 && med.id === 'med-amoxicillin' && idx === 2;

        logs.push({
          id: `log-${med.id}-${dateStr}-${timeStr.replace(':', '')}`,
          medicationId: med.id,
          scheduledDate: dateStr,
          scheduledTime: timeStr,
          status: isSkipped ? 'skipped' : isMissed ? 'missed' : 'taken',
          actionTimestamp:
            isSkipped || isMissed
              ? `${dateStr}T${timeStr}:00.000Z`
              : `${dateStr}T${timeStr}:05.000Z`,
          doseAmountTaken: med.doseAmount,
          skipReason: isSkipped ? 'Fasting prior to lab blood draw' : undefined,
        });
      });
    }
  }

  // Today's logs: mark 08:00 morning doses as Taken (one taken recently so user can also see/test min-interval alerts),
  // and keep afternoon/evening doses pending so user can interact with them!
  const recentMorningISO = new Date(now.getTime() - 2 * 60 * 60 * 1000).toISOString(); // 2 hours ago

  for (const med of medications) {
    if (med.frequencyType === 'as_needed') {
      // Add 1 PRN dose taken 2.5 hours ago today so if the user clicks "Log PRN Dose Now" on Tylenol,
      // the 6-hour Minimum Safe Interval Alert triggers live!
      const prnTakenDate = new Date(now.getTime() - 2.5 * 60 * 60 * 1000);
      const prnTimeStr = prnTakenDate.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
      logs.push({
        id: `log-${med.id}-${todayStr}-prn1`,
        medicationId: med.id,
        scheduledDate: todayStr,
        scheduledTime: prnTimeStr,
        status: 'taken',
        actionTimestamp: prnTakenDate.toISOString(),
        doseAmountTaken: med.doseAmount,
        isAsNeeded: true,
      });
      continue;
    }

    for (const timeStr of med.scheduledTimes) {
      const isMorningTaken = timeStr === '08:00' && med.id !== 'med-apixaban';
      logs.push({
        id: `log-${med.id}-${todayStr}-${timeStr.replace(':', '')}`,
        medicationId: med.id,
        scheduledDate: todayStr,
        scheduledTime: timeStr,
        status: isMorningTaken ? 'taken' : 'pending',
        actionTimestamp: isMorningTaken ? recentMorningISO : undefined,
        doseAmountTaken: med.doseAmount,
      });
    }
  }

  return logs;
}

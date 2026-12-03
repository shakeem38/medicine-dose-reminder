import {
  AlertSettings,
  DoseLog,
  Medication,
  SafetyAlert,
} from '../types/medication';

/**
 * Normalizes a string for clinical duplicate comparison
 */
function normalizeText(value?: string): string {
  return (value || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Checks if a newly proposed medication is a duplicate or shares an active ingredient
 * with an existing medication in the user's registry.
 */
export function checkDuplicateMedication(
  candidate: Partial<Medication>,
  existingMedications: Medication[],
  excludeId?: string
): SafetyAlert[] {
  const alerts: SafetyAlert[] = [];
  const candName = normalizeText(candidate.name);
  const candGeneric = normalizeText(candidate.genericName);

  if (!candName && !candGeneric) return alerts;

  for (const med of existingMedications) {
    if (excludeId && med.id === excludeId) continue;

    const existingName = normalizeText(med.name);
    const existingGeneric = normalizeText(med.genericName);

    const isSameBrand = candName && existingName && candName === existingName;
    const isSameGeneric =
      candGeneric &&
      existingGeneric &&
      candGeneric.length > 2 &&
      candGeneric === existingGeneric;
    const isBrandMatchingGeneric =
      (candName && existingGeneric && candName.includes(existingGeneric)) ||
      (candGeneric && existingName && existingName.includes(candGeneric));

    if (isSameBrand) {
      const sameStrength =
        Number(candidate.strengthValue) === med.strengthValue &&
        candidate.strengthUnit === med.strengthUnit;

      alerts.push({
        id: `dup-brand-${med.id}`,
        category: 'duplicate_medication',
        severity: sameStrength ? 'critical' : 'warning',
        medicationId: med.id,
        medicationName: med.name,
        title: sameStrength
          ? `Exact Duplicate Entry Detected: ${med.name} (${med.strengthValue}${med.strengthUnit})`
          : `Duplicate Medication Name: ${med.name}`,
        description: sameStrength
          ? `${med.name} ${med.strengthValue}${med.strengthUnit} (${med.form}) is already active in your registry. Registering it twice can cause accidental double reminders and double-dosing.`
          : `${med.name} is already registered at ${med.strengthValue}${med.strengthUnit}. Verify whether your doctor changed your dosage strength instead of adding a second concurrent entry.`,
        recommendation:
          'Edit the existing medication entry or confirm with your prescribing doctor before maintaining two active schedules.',
        canOverride: true,
      });
    } else if (isSameGeneric || isBrandMatchingGeneric) {
      alerts.push({
        id: `dup-generic-${med.id}`,
        category: 'duplicate_medication',
        severity: 'critical',
        medicationId: med.id,
        medicationName: med.name,
        title: `Overlapping Active Ingredient (${med.genericName || med.name})`,
        description: `This medication shares the active ingredient "${med.genericName || med.name}" with "${med.name}" already in your list. Taking two products with the same active ingredient is a primary cause of unintentional overdose.`,
        recommendation:
          'Do not take two medications containing the same active ingredient unless explicitly instructed by your physician.',
        canOverride: true,
      });
    }
  }

  return alerts;
}

/**
 * Evaluates all dosage safety rules right before a user marks a dose as "Taken"
 * Covers:
 * 1. Double-dosing on an already-taken slot
 * 2. Taking a dose too close to the previous dose (Min Interval check)
 * 3. Exceeding daily maximum doses or daily maximum strength (mg/units)
 * 4. Attempting to take an expired medication
 */
export function evaluateDoseSafetyAlerts(params: {
  medication: Medication;
  proposedDoseAmount: number;
  targetDoseLog?: DoseLog;
  allLogs: DoseLog[];
  currentTime: Date;
  todayStr: string;
}): SafetyAlert[] {
  const {
    medication,
    proposedDoseAmount,
    targetDoseLog,
    allLogs,
    currentTime,
    todayStr,
  } = params;
  const alerts: SafetyAlert[] = [];

  // 1. Check if medication is expired
  const daysToExpiry = getDaysUntilDate(medication.expiryDate, todayStr);
  if (daysToExpiry < 0) {
    alerts.push({
      id: `dose-expired-${medication.id}`,
      category: 'expired',
      severity: 'critical',
      medicationId: medication.id,
      medicationName: medication.name,
      title: `Expired Medication Alert (${medication.name})`,
      description: `This supply of ${medication.name} expired ${Math.abs(daysToExpiry)} day(s) ago on ${medication.expiryDate}. Expired medications can lose potency or degrade.`,
      recommendation:
        'Use a fresh, unexpired pack and safely dispose of expired stock at a pharmacy.',
      canOverride: true,
    });
  }

  // 2. Check if this exact scheduled dose slot was already taken
  if (targetDoseLog && targetDoseLog.status === 'taken') {
    alerts.push({
      id: `double-slot-${targetDoseLog.id}`,
      category: 'double_dose',
      severity: 'critical',
      medicationId: medication.id,
      medicationName: medication.name,
      title: `Double-Dose Warning: ${targetDoseLog.scheduledTime} Slot Already Taken`,
      description: `You already confirmed taking the ${targetDoseLog.scheduledTime} dose of ${medication.name} today${
        targetDoseLog.actionTimestamp
          ? ` at ${formatTimeFromISO(targetDoseLog.actionTimestamp)}`
          : ''
      }.`,
      recommendation:
        'Do not take a second dose for the same scheduled time slot.',
      canOverride: true,
    });
  }

  // Filter all 'taken' logs for this medication
  const medTakenLogs = allLogs.filter(
    (log) =>
      log.medicationId === medication.id &&
      log.status === 'taken' &&
      log.actionTimestamp
  );

  // 3. Check Minimum Safe Interval between doses
  if (medication.minIntervalHours > 0 && medTakenLogs.length > 0) {
    // Find the most recent taken timestamp
    const sortedRecent = [...medTakenLogs].sort(
      (a, b) =>
        new Date(b.actionTimestamp!).getTime() -
        new Date(a.actionTimestamp!).getTime()
    );
    const lastTaken = sortedRecent[0];
    if (lastTaken && lastTaken.actionTimestamp) {
      const lastTakenTime = new Date(lastTaken.actionTimestamp);
      const diffMs = currentTime.getTime() - lastTakenTime.getTime();
      const diffHours = diffMs / (1000 * 60 * 60);

      // Only alert if the last dose was taken in the past (diffHours >= 0) and is closer than minIntervalHours
      if (diffHours >= 0 && diffHours < medication.minIntervalHours) {
        const hoursAgoStr =
          diffHours < 1
            ? `${Math.max(1, Math.round(diffHours * 60))} minutes ago`
            : `${diffHours.toFixed(1)} hours ago`;
        const waitRemainingMinutes = Math.ceil(
          (medication.minIntervalHours - diffHours) * 60
        );
        const waitStr =
          waitRemainingMinutes >= 60
            ? `${(waitRemainingMinutes / 60).toFixed(1)} more hours`
            : `${waitRemainingMinutes} more minutes`;

        alerts.push({
          id: `min-interval-${medication.id}`,
          category: 'min_interval',
          severity: 'critical',
          medicationId: medication.id,
          medicationName: medication.name,
          title: `Dose Too Close to Previous Dose (${hoursAgoStr})`,
          description: `The minimum safe interval for ${medication.name} is ${medication.minIntervalHours} hours between doses. Your last recorded dose was taken ${hoursAgoStr} (${formatTimeFromISO(lastTaken.actionTimestamp)}).`,
          recommendation: `Wait at least ${waitStr} before taking the next dose to prevent unsafe peak blood concentration.`,
          canOverride: true,
        });
      }
    }
  }

  // 4. Check Daily Maximum Doses and Daily Maximum Strength (24h window / today)
  const todaysTakenLogs = allLogs.filter(
    (log) =>
      log.medicationId === medication.id &&
      log.scheduledDate === todayStr &&
      log.status === 'taken'
  );

  const dosesTakenTodayCount = todaysTakenLogs.length;
  const totalUnitsTakenToday = todaysTakenLogs.reduce(
    (sum, log) => sum + (log.doseAmountTaken || medication.doseAmount),
    0
  );
  const totalStrengthTakenToday =
    totalUnitsTakenToday * medication.strengthValue;

  const projectedDoseCount = dosesTakenTodayCount + 1;
  const projectedTotalUnits = totalUnitsTakenToday + proposedDoseAmount;
  const projectedTotalStrength =
    projectedTotalUnits * medication.strengthValue;

  if (
    medication.maxDailyStrength &&
    projectedTotalStrength > medication.maxDailyStrength
  ) {
    alerts.push({
      id: `max-strength-${medication.id}`,
      category: 'daily_max_exceeded',
      severity: 'critical',
      medicationId: medication.id,
      medicationName: medication.name,
      title: `Daily Maximum Limit Exceeded (${projectedTotalStrength}${medication.strengthUnit} / ${medication.maxDailyStrength}${medication.strengthUnit})`,
      description: `You have already taken ${totalStrengthTakenToday}${medication.strengthUnit} of ${medication.name} today. Taking this dose (${
        proposedDoseAmount * medication.strengthValue
      }${medication.strengthUnit}) will bring your 24-hour total to ${projectedTotalStrength}${medication.strengthUnit}, exceeding the safe daily limit of ${medication.maxDailyStrength}${medication.strengthUnit}.`,
      recommendation:
        'Do not exceed the maximum 24-hour dosage limit. Contact your doctor or pharmacist if symptoms persist.',
      canOverride: true,
    });
  } else if (
    medication.maxDailyDoses > 0 &&
    projectedDoseCount > medication.maxDailyDoses
  ) {
    alerts.push({
      id: `max-doses-${medication.id}`,
      category: 'daily_max_exceeded',
      severity: 'critical',
      medicationId: medication.id,
      medicationName: medication.name,
      title: `Daily Dose Count Limit Exceeded (${projectedDoseCount} of max ${medication.maxDailyDoses} doses)`,
      description: `You have already logged ${dosesTakenTodayCount} dose(s) of ${medication.name} today, which is the maximum daily frequency (${medication.maxDailyDoses} doses/day).`,
      recommendation:
        'Skip this additional dose unless explicitly directed by a clinician.',
      canOverride: true,
    });
  }

  return alerts;
}

/**
 * Evaluates Expiry and Stock alerts across the entire medication registry
 */
export function evaluateInventoryAndExpiryAlerts(
  medications: Medication[],
  settings: AlertSettings,
  todayStr: string
): SafetyAlert[] {
  const alerts: SafetyAlert[] = [];

  for (const med of medications) {
    const daysToExpiry = getDaysUntilDate(med.expiryDate, todayStr);

    // Expiry alerts
    if (daysToExpiry < 0) {
      alerts.push({
        id: `inv-expired-${med.id}`,
        category: 'expired',
        severity: 'critical',
        medicationId: med.id,
        medicationName: med.name,
        title: `EXPIRED: ${med.name} (${med.strengthValue}${med.strengthUnit})`,
        description: `Expired ${Math.abs(daysToExpiry)} day(s) ago on ${med.expiryDate}. Do not consume expired stock.`,
        recommendation: 'Request a replacement prescription and dispose of expired stock.',
        canOverride: false,
      });
    } else if (daysToExpiry <= settings.expiryCriticalDaysEarly) {
      alerts.push({
        id: `inv-exp-crit-${med.id}`,
        category: 'expiring_soon',
        severity: 'critical',
        medicationId: med.id,
        medicationName: med.name,
        title: `Expires in ${daysToExpiry} Day${daysToExpiry === 1 ? '' : 's'}: ${med.name}`,
        description: `Your supply of ${med.name} expires on ${med.expiryDate} (within your ${settings.expiryCriticalDaysEarly}-day urgent alert window).`,
        recommendation: 'Refill immediately so treatment is not interrupted.',
        canOverride: false,
      });
    } else if (daysToExpiry <= settings.expiryWarningDaysEarly) {
      alerts.push({
        id: `inv-exp-warn-${med.id}`,
        category: 'expiring_soon',
        severity: 'warning',
        medicationId: med.id,
        medicationName: med.name,
        title: `Expiring in ${daysToExpiry} Days: ${med.name}`,
        description: `Batch expires on ${med.expiryDate} (within your ${settings.expiryWarningDaysEarly}-day advance notice window).`,
        recommendation: 'Plan a pharmacy refill before expiry.',
        canOverride: false,
      });
    }

    // Stock alerts
    const dailyConsumption =
      med.frequencyType === 'fixed_times'
        ? med.scheduledTimes.length * med.doseAmount
        : med.doseAmount;
    const estimatedDaysLeft =
      dailyConsumption > 0
        ? Math.floor(med.currentStock / dailyConsumption)
        : null;

    if (med.currentStock <= 0) {
      alerts.push({
        id: `inv-stock-out-${med.id}`,
        category: 'low_stock',
        severity: 'critical',
        medicationId: med.id,
        medicationName: med.name,
        title: `Out of Stock: ${med.name}`,
        description: `0 ${med.doseUnitLabel}s remaining in inventory.`,
        recommendation: 'Log a refill immediately to continue scheduled doses.',
        canOverride: false,
      });
    } else if (med.currentStock <= med.lowStockThreshold) {
      alerts.push({
        id: `inv-stock-low-${med.id}`,
        category: 'low_stock',
        severity: med.currentStock <= Math.ceil(med.lowStockThreshold / 2) ? 'critical' : 'warning',
        medicationId: med.id,
        medicationName: med.name,
        title: `Low Stock: ${med.name} (${med.currentStock} ${med.doseUnitLabel}s left)`,
        description: `Remaining stock (${med.currentStock} ${med.doseUnitLabel}s) is at or below your alert threshold of ${med.lowStockThreshold}${
          estimatedDaysLeft !== null ? ` (~${estimatedDaysLeft} days of supply left)` : ''
        }.`,
        recommendation: 'Order a prescription refill from your pharmacy.',
        canOverride: false,
      });
    }
  }

  return alerts;
}

/**
 * Checks for missed doses today that have passed the escalation window
 */
export function evaluateMissedDoseEscalations(
  medications: Medication[],
  todaysLogs: DoseLog[],
  settings: AlertSettings,
  currentTime: Date,
  todayStr: string
): SafetyAlert[] {
  const alerts: SafetyAlert[] = [];
  const medMap = new Map(medications.map((m) => [m.id, m]));

  for (const log of todaysLogs) {
    if (log.scheduledDate !== todayStr) continue;
    if (log.status !== 'pending' && log.status !== 'snoozed') continue;

    const med = medMap.get(log.medicationId);
    if (!med || med.frequencyType === 'as_needed') continue;

    const effectiveTargetTime = log.snoozedUntil || log.scheduledTime;
    const [hours, minutes] = effectiveTargetTime.split(':').map(Number);
    const scheduledDateObj = new Date(currentTime);
    scheduledDateObj.setHours(hours, minutes, 0, 0);

    const overdueMinutes = Math.floor(
      (currentTime.getTime() - scheduledDateObj.getTime()) / (1000 * 60)
    );

    if (overdueMinutes >= settings.missedDoseEscalationMinutes) {
      alerts.push({
        id: `escalation-${log.id}`,
        category: 'missed_dose_escalation',
        severity: 'critical',
        medicationId: med.id,
        medicationName: med.name,
        title: `Missed Dose Escalation: ${med.name} (${log.scheduledTime})`,
        description: `The ${log.scheduledTime} dose of ${med.name} (${med.strengthValue}${med.strengthUnit}) is overdue by ${overdueMinutes} minutes (escalation threshold: ${settings.missedDoseEscalationMinutes}m). Caregiver notification ready for ${settings.caregiverContactName}.`,
        recommendation:
          'Confirm if taken now, skip with reason, or check minimum interval before taking a late dose.',
        canOverride: false,
      });
    }
  }

  return alerts;
}

/**
 * Helper: Calculate days between target YYYY-MM-DD and today YYYY-MM-DD
 */
export function getDaysUntilDate(targetDateStr: string, todayStr: string): number {
  const target = new Date(`${targetDateStr}T00:00:00`);
  const today = new Date(`${todayStr}T00:00:00`);
  const diffMs = target.getTime() - today.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

export function formatTimeFromISO(isoStr: string): string {
  try {
    const d = new Date(isoStr);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  } catch {
    return isoStr;
  }
}

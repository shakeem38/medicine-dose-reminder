export type MedicationForm =
  | 'tablet'
  | 'capsule'
  | 'syrup'
  | 'injection'
  | 'drops'
  | 'inhaler'
  | 'topical'
  | 'powder';

export type ScheduleFrequencyType =
  | 'fixed_times'
  | 'interval_hours'
  | 'as_needed';

export type DurationType = 'ongoing' | 'fixed_days';

export interface Medication {
  id: string;
  name: string;
  genericName?: string;
  form: MedicationForm;
  strengthValue: number; // e.g., 500
  strengthUnit: 'mg' | 'mcg' | 'g' | 'mL' | 'IU' | 'units' | 'puff';
  purpose: string;
  prescribingDoctor?: string;
  manufacturingDate: string; // YYYY-MM-DD
  expiryDate: string; // YYYY-MM-DD
  notes?: string;
  instructions?: string; // e.g. "Take with food"

  // Schedule & Dosage Rules
  doseAmount: number; // e.g., 1 (tablet) or 5 (mL)
  doseUnitLabel: string; // e.g., "tablet", "capsule", "mL", "unit"
  frequencyType: ScheduleFrequencyType;
  scheduledTimes: string[]; // Array of "HH:mm" in 24h format, e.g., ["08:00", "20:00"]
  intervalHours?: number; // If frequencyType === 'interval_hours'
  durationType: DurationType;
  startDate: string; // YYYY-MM-DD
  durationDays?: number; // If durationType === 'fixed_days'

  // Safety Guardrails (Dosage Alerts)
  maxDailyDoses: number; // Max number of doses allowed in 24h
  maxDailyStrength?: number; // Max total mg/units in 24h (e.g., 4000mg for Paracetamol)
  minIntervalHours: number; // Minimum safe hours between doses (e.g., 4h or 6h)

  // Stock & Expiry Tracking
  currentStock: number;
  initialStock: number;
  lowStockThreshold: number; // Alert when currentStock <= lowStockThreshold
  colorTag: 'teal' | 'blue' | 'amber' | 'emerald' | 'rose' | 'indigo';
}

export type DoseStatus = 'pending' | 'taken' | 'skipped' | 'snoozed' | 'missed';

export interface DoseLog {
  id: string;
  medicationId: string;
  scheduledDate: string; // YYYY-MM-DD
  scheduledTime: string; // HH:mm (or actual time for PRN)
  status: DoseStatus;
  actionTimestamp?: string; // ISO string when taken/skipped
  snoozedUntil?: string; // HH:mm
  snoozeCount?: number;
  doseAmountTaken: number;
  isAsNeeded?: boolean;
  skipReason?: string;
  overrideWarningAccepted?: string; // Records if user overrode a safety warning
}

export type AlertSeverity = 'critical' | 'warning' | 'info';

export type AlertCategory =
  | 'double_dose'
  | 'min_interval'
  | 'daily_max_exceeded'
  | 'duplicate_medication'
  | 'expired'
  | 'expiring_soon'
  | 'low_stock'
  | 'missed_dose_escalation';

export interface SafetyAlert {
  id: string;
  category: AlertCategory;
  severity: AlertSeverity;
  medicationId?: string;
  medicationName: string;
  title: string;
  description: string;
  recommendation: string;
  canOverride: boolean;
}

export interface AlertSettings {
  expiryWarningDaysEarly: number; // default 30 days
  expiryCriticalDaysEarly: number; // default 7 days
  missedDoseEscalationMinutes: number; // default 60 minutes
  defaultSnoozeMinutes: number; // default 15 minutes
  caregiverContactName: string;
  caregiverContactPhone: string;
  audioRemindersEnabled: boolean;
  seniorLargeTextMode: boolean;
}

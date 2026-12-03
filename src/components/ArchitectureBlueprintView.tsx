import React, { useState } from 'react';
import {
  FileText,
  Layers,
  Database,
  BellRing,
  Layout,
  Map,
  ShieldAlert,
  Code2,
  Copy,
  Check,
  HelpCircle,
} from 'lucide-react';

const DELIVERABLE_TABS = [
  { id: 'd1', label: '1. PRD & Personas', icon: FileText },
  { id: 'd2', label: '2. Tech Stack', icon: Layers },
  { id: 'd3', label: '3. Architecture & Data Model', icon: Database },
  { id: 'd4', label: '4. Reminder & Alert Logic', icon: BellRing },
  { id: 'd5', label: '5. UI/UX Flow & Screens', icon: Layout },
  { id: 'd6', label: '6. Roadmap & Estimates', icon: Map },
  { id: 'd7', label: '7. Testing & Risk Register', icon: ShieldAlert },
  { id: 'd8', label: '8. MVP Starter Code', icon: Code2 },
] as const;

const STARTER_CODE_SNIPPET = `// ============================================================================
// DELIVERABLE 8: MVP Core Module Starter Code (Registry + Smart Scheduler + Safety Guardrails)
// Language: TypeScript (Strict) | Works in React Native, Next.js/React Web, or Node.js
// ============================================================================

export type MedicationForm = 'tablet' | 'capsule' | 'syrup' | 'injection' | 'drops' | 'inhaler';
export type FrequencyType = 'fixed_times' | 'interval_hours' | 'as_needed';

export interface MedicationRecord {
  id: string;
  userId: string;
  brandName: string;
  genericIngredient: string; // Normalized active ingredient for duplicate/overdose checks
  form: MedicationForm;
  strengthValue: number;
  strengthUnit: 'mg' | 'mcg' | 'mL' | 'IU' | 'units';
  purpose: string;
  prescribingDoctor?: string;
  manufacturingDate: string; // ISO YYYY-MM-DD
  expiryDate: string;        // ISO YYYY-MM-DD
  notes?: string;
  // Schedule & Dosage Rules
  doseAmount: number;
  frequencyType: FrequencyType;
  scheduledTimesLocal: string[]; // ["08:00", "20:00"] anchored to local wall-clock or UTC
  timezoneAnchorMode: 'wall_clock_local' | 'strict_utc_interval';
  isOngoing: boolean;
  startDate: string;
  endDate?: string;
  // Clinical Safety Guardrails
  minIntervalHours: number;
  maxDailyDoses: number;
  maxDailyStrength: number;
  // Inventory
  currentStock: number;
  lowStockThreshold: number;
}

export interface DoseIntakeEvent {
  id: string;
  medicationId: string;
  scheduledSlotUTC?: string;
  actualTakenUTC: string;
  doseAmountTaken: number;
  status: 'taken' | 'skipped' | 'missed';
}

export interface SafetyValidationResult {
  allowedWithoutWarning: boolean;
  violations: {
    code: 'DUPLICATE_INGREDIENT' | 'MIN_INTERVAL_VIOLATION' | 'DAILY_MAX_EXCEEDED' | 'EXPIRED_STOCK';
    severity: 'CRITICAL' | 'WARNING';
    message: string;
  }[];
}

export class MedicationSafetyAndSchedulerEngine {
  /**
   * 1. Checks for duplicate brand or overlapping active ingredient before registry insertion
   */
  static checkRegistryDuplicates(
    candidate: MedicationRecord,
    existingRegistry: MedicationRecord[]
  ): SafetyValidationResult['violations'] {
    const violations: SafetyValidationResult['violations'] = [];
    const normIngredient = candidate.genericIngredient.trim().toLowerCase();

    for (const existing of existingRegistry) {
      if (existing.id === candidate.id) continue;
      if (existing.genericIngredient.trim().toLowerCase() === normIngredient) {
        violations.push({
          code: 'DUPLICATE_INGREDIENT',
          severity: 'CRITICAL',
          message: \`Overlapping active ingredient (\${candidate.genericIngredient}) already exists in "\${existing.brandName}".\`,
        });
      }
    }
    return violations;
  }

  /**
   * 2. Validates a proposed dose intake against minimum interval, rolling 24h max, and expiry date
   */
  static validateDoseIntake(
    med: MedicationRecord,
    proposedDoseAmount: number,
    recentLogs: DoseIntakeEvent[],
    nowUTC: Date = new Date()
  ): SafetyValidationResult {
    const violations: SafetyValidationResult['violations'] = [];

    // Check Expiry Date
    const expiryDate = new Date(\`\${med.expiryDate}T23:59:59Z\`);
    if (nowUTC > expiryDate) {
      violations.push({
        code: 'EXPIRED_STOCK',
        severity: 'CRITICAL',
        message: \`\${med.brandName} expired on \${med.expiryDate}. Do not consume expired stock.\`,
      });
    }

    const takenLogs = recentLogs
      .filter((l) => l.medicationId === med.id && l.status === 'taken')
      .sort((a, b) => new Date(b.actualTakenUTC).getTime() - new Date(a.actualTakenUTC).getTime());

    // Check Minimum Safe Interval
    if (takenLogs.length > 0 && med.minIntervalHours > 0) {
      const lastTakenTime = new Date(takenLogs[0].actualTakenUTC);
      const elapsedHours = (nowUTC.getTime() - lastTakenTime.getTime()) / 3_600_000;
      if (elapsedHours < med.minIntervalHours) {
        violations.push({
          code: 'MIN_INTERVAL_VIOLATION',
          severity: 'CRITICAL',
          message: \`Last dose was taken \${elapsedHours.toFixed(1)}h ago. Minimum safe interval is \${med.minIntervalHours}h.\`,
        });
      }
    }

    // Check Rolling 24-Hour Cumulative Strength & Dose Count
    const windowStart = new Date(nowUTC.getTime() - 24 * 3_600_000);
    const logsLast24h = takenLogs.filter((l) => new Date(l.actualTakenUTC) >= windowStart);
    const strengthLast24h = logsLast24h.reduce(
      (sum, l) => sum + l.doseAmountTaken * med.strengthValue,
      0
    );
    const projectedStrength = strengthLast24h + proposedDoseAmount * med.strengthValue;

    if (projectedStrength > med.maxDailyStrength) {
      violations.push({
        code: 'DAILY_MAX_EXCEEDED',
        severity: 'CRITICAL',
        message: \`Projected 24h intake (\${projectedStrength}\${med.strengthUnit}) exceeds maximum daily limit (\${med.maxDailyStrength}\${med.strengthUnit}).\`,
      });
    }

    return {
      allowedWithoutWarning: violations.length === 0,
      violations,
    };
  }
}`;

export const ArchitectureBlueprintView: React.FC = () => {
  const [activeSubTab, setActiveSubTab] = useState<string>('d1');
  const [copiedCode, setCopiedCode] = useState(false);

  const handleCopyCode = () => {
    navigator.clipboard.writeText(STARTER_CODE_SNIPPET);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Stated Assumptions & 3 Clarifying Questions Banner */}
      <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-6 space-y-4">
        <div className="flex items-start gap-3">
          <HelpCircle className="h-6 w-6 text-teal-700 shrink-0 mt-0.5" />
          <div className="space-y-2">
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-teal-800">
              Architectural Baseline — Assumptions & Clarifying Questions
            </span>
            <h2 className="text-xl font-bold text-slate-900">
              System Architecture & Product Specification (Deliverables 1–8)
            </h2>
            <p className="text-sm text-slate-700 leading-relaxed">
              Because the bracketed constraint placeholders (Platform, Preferred Stack, Team Size, Budget/Timeline) were left open, this blueprint proceeds with explicit, production-tested assumptions while highlighting the <strong>3 highest-impact clarifying questions</strong> below:
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
          <div className="rounded-lg border border-teal-200 bg-white p-4 space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-teal-800">
              Stated Engineering Assumptions
            </h3>
            <ul className="text-xs text-slate-700 space-y-1.5 list-disc pl-4">
              <li>
                <strong>Target Platform:</strong> Cross-Platform Mobile (iOS + Android) for OS-level offline alarm reliability + Responsive Web Companion for elderly/caregiver/physician review.
              </li>
              <li>
                <strong>Team & Timeline:</strong> 2–3 Full-Stack Engineers + 1 Product Designer targeting a <strong>10-Week MVP launch</strong> with a lean cloud budget.
              </li>
              <li>
                <strong>Regulatory Posture:</strong> HIPAA / GDPR-compliant consumer health tracker (non-SaMD / non-medical-device diagnosis), storing encrypted local-first SQLite records synced via TLS 1.3.
              </li>
            </ul>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              3 Clarifying Questions to Tailor Phase 2
            </h3>
            <ol className="text-xs text-slate-700 space-y-1.5 list-decimal pl-4">
              <li>
                <strong>Caregiver Escalation Channel:</strong> When a dose is missed past the 60-minute escalation window, should escalation fire via <em>Push Notification</em> to a linked family app account, or via <em>SMS / Automated Voice Call</em> (e.g., Twilio)?
              </li>
              <li>
                <strong>Drug Reference Catalog:</strong> Do you want medication entry in the MVP to be pure user/doctor free-text + local templates, or integrated with a licensed clinical drug database (e.g., RxNorm / OpenFDA / SFDA / EDA) for auto-populating max daily limits?
              </li>
              <li>
                <strong>Primary Geographic Market & Compliance:</strong> Which jurisdiction will you launch in first (e.g., US HIPAA, EU GDPR, MENA PDPL with Arabic RTL)?
              </li>
            </ol>
          </div>
        </div>
      </div>

      {/* Sub-navigation for the 8 Deliverables */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {DELIVERABLE_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                isActive
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Deliverable 1: Product Requirements Summary */}
      {activeSubTab === 'd1' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-6">
          <div>
            <span className="text-xs font-mono uppercase tracking-wider text-teal-700 font-semibold">
              Deliverable 1
            </span>
            <h3 className="text-xl font-bold text-slate-900">
              Product Requirements Summary (Personas, User Stories & Scope)
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2">
              <span className="text-xs font-mono font-semibold text-teal-700">
                Persona A — Elderly Polypharmacy Patient
              </span>
              <h4 className="font-bold text-slate-900">Eleanor, 72</h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                Manages 5 daily medications (hypertension, diabetes, anticoagulant, PRN pain). Has mild presbyopia and occasional short-term memory uncertainty ("Did I already take my 8 AM Eliquis?"). Needs oversized buttons, zero clutter, and double-dose protection.
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2">
              <span className="text-xs font-mono font-semibold text-teal-700">
                Persona B — Working Adult / Acute Course
              </span>
              <h4 className="font-bold text-slate-900">Tariq, 39</h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                Travels across timezones for work while taking a strict 10-day antibiotic course + daily inhaler. Needs smart snooze during meetings, stock-depletion warnings before trips, and timezone-aware scheduling.
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2">
              <span className="text-xs font-mono font-semibold text-teal-700">
                Persona C — Family Caregiver & Clinician
              </span>
              <h4 className="font-bold text-slate-900">David, 44 & Dr. Chen</h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                David helps manage his mother's refills and needs escalation alerts if a critical anticoagulant is missed by &gt;60 mins. Dr. Chen needs a 1-page printable PDF/CSV adherence summary during 15-minute clinic visits.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
                  <th className="py-3 px-4">Epic</th>
                  <th className="py-3 px-4">User Story</th>
                  <th className="py-3 px-4">Acceptance Criteria</th>
                  <th className="py-3 px-4">Scope</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                <tr>
                  <td className="py-3 px-4 font-bold text-slate-900">Registry</td>
                  <td className="py-3 px-4 text-slate-700">
                    As a patient, I want to record medication name, form, strength, purpose, doctor, mfg/expiry dates, and notes.
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    Validates required fields, checks for duplicate brand/active ingredient, and persists locally + cloud.
                  </td>
                  <td className="py-3 px-4 font-mono font-semibold text-teal-700">MVP Must-Have</td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-bold text-slate-900">Scheduling</td>
                  <td className="py-3 px-4 text-slate-700">
                    As a patient, I want to configure fixed daily times, interval courses, or PRN ("as needed") regimens.
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    Generates daily dose slots automatically; ends fixed-duration courses on completion date.
                  </td>
                  <td className="py-3 px-4 font-mono font-semibold text-teal-700">MVP Must-Have</td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-bold text-slate-900">Dosage Safety</td>
                  <td className="py-3 px-4 text-slate-700">
                    As an elderly user, I want an unmistakable warning if I try to log a dose too close to my previous dose or exceed my daily max.
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    Blocks one-tap logging with a high-contrast modal if elapsed time &lt; minIntervalHours or 24h total &gt; maxDailyStrength.
                  </td>
                  <td className="py-3 px-4 font-mono font-semibold text-teal-700">MVP Must-Have</td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-bold text-slate-900">Stock & Expiry</td>
                  <td className="py-3 px-4 text-slate-700">
                    As a user, I want alerts 30 days and 7 days before expiry and when remaining pills drop below threshold.
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    Auto-decrements stock on every "Taken" confirmation; triggers banner & notification at configurable thresholds.
                  </td>
                  <td className="py-3 px-4 font-mono font-semibold text-teal-700">MVP Must-Have</td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-bold text-slate-900">Phase 2+ Enhancements</td>
                  <td className="py-3 px-4 text-slate-700">
                    Family/dependent profiles, GS1/UPC barcode scanning, automated drug-drug interaction API, Arabic RTL localization.
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    Proposed in architecture & schema (`profile_id`, `ndc_barcode`, i18n RTL tokens) without bloating MVP UI.
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-500">Nice-to-Have (Phase 2/3)</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Deliverable 2: Recommended Tech Stack */}
      {activeSubTab === 'd2' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-6">
          <div>
            <span className="text-xs font-mono uppercase tracking-wider text-teal-700 font-semibold">
              Deliverable 2
            </span>
            <h3 className="text-xl font-bold text-slate-900">
              Recommended Tech Stack with Justification & Alternatives
            </h3>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
                  <th className="py-3 px-4">Layer</th>
                  <th className="py-3 px-4">Recommended Choice</th>
                  <th className="py-3 px-4">Architectural Justification</th>
                  <th className="py-3 px-4">Viable Alternatives</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                <tr>
                  <td className="py-3.5 px-4 font-bold text-slate-900">Mobile & Web Client</td>
                  <td className="py-3.5 px-4 font-mono font-semibold text-teal-700">
                    React Native (Expo) + React Web (TypeScript)
                  </td>
                  <td className="py-3.5 px-4 text-slate-700">
                    90% shared TypeScript domain logic (safety engine, schedule calculator) across iOS, Android, and Web; native bridge access to iOS Critical Alerts & Android Exact Alarms (`AlarmManager`).
                  </td>
                  <td className="py-3.5 px-4 text-slate-600">
                    <strong>Flutter (Dart):</strong> Great UI consistency; <strong>Kotlin Multiplatform + SwiftUI:</strong> Best native performance but 2x UI cost.
                  </td>
                </tr>
                <tr>
                  <td className="py-3.5 px-4 font-bold text-slate-900">Local Offline Storage</td>
                  <td className="py-3.5 px-4 font-mono font-semibold text-teal-700">
                    SQLite + SQLCipher (256-bit AES)
                  </td>
                  <td className="py-3.5 px-4 text-slate-700">
                    Guarantees 100% offline reliability for reminders and dose logging when airplane mode or rural dead zones occur; hardware-keychain-backed encryption at rest.
                  </td>
                  <td className="py-3.5 px-4 text-slate-600">
                    WatermelonDB, Realm, or IndexedDB (Web PWA with WebCrypto).
                  </td>
                </tr>
                <tr>
                  <td className="py-3.5 px-4 font-bold text-slate-900">Local & Push Notifications</td>
                  <td className="py-3.5 px-4 font-mono font-semibold text-teal-700">
                    Notifee (Local OS Alarms) + FCM / APNs
                  </td>
                  <td className="py-3.5 px-4 text-slate-700">
                    Local OS scheduled notifications fire even with zero internet connection. FCM/APNs handles server-driven caregiver escalations.
                  </td>
                  <td className="py-3.5 px-4 text-slate-600">
                    OneSignal, AWS SNS, or Expo Notifications.
                  </td>
                </tr>
                <tr>
                  <td className="py-3.5 px-4 font-bold text-slate-900">Backend & Cloud Sync</td>
                  <td className="py-3.5 px-4 font-mono font-semibold text-teal-700">
                    Node.js (Fastify/Express) + PostgreSQL
                  </td>
                  <td className="py-3.5 px-4 text-slate-700">
                    Strict relational integrity for medication schedules, audit logs, and HIPAA-compliant row-level security (RLS) with automated PDF/CSV report generation.
                  </td>
                  <td className="py-3.5 px-4 text-slate-600">
                    Supabase (PostgreSQL + Auth) or Firebase Firestore (faster setup, less relational querying).
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Deliverable 3: System Architecture & Data Model */}
      {activeSubTab === 'd3' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-6">
          <div>
            <span className="text-xs font-mono uppercase tracking-wider text-teal-700 font-semibold">
              Deliverable 3
            </span>
            <h3 className="text-xl font-bold text-slate-900">
              System Architecture & Relational Data Model
            </h3>
            <p className="text-xs text-slate-600 mt-1">
              Offline-first client-server architecture: Local Encrypted SQLite acts as the primary source of truth for zero-latency dose logging and OS alarm scheduling, syncing asynchronously via delta-sync CRDT/timestamps to Cloud PostgreSQL.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
                  <th className="py-3 px-4">Entity / Table</th>
                  <th className="py-3 px-4">Relationship</th>
                  <th className="py-3 px-4">Key Fields & Types</th>
                  <th className="py-3 px-4">Purpose & Constraints</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                <tr>
                  <td className="py-3 px-4 font-mono font-bold text-slate-900">users / profiles</td>
                  <td className="py-3 px-4 text-slate-600">1 : N medications</td>
                  <td className="py-3 px-4 font-mono text-slate-700">
                    id (UUID PK), full_name, dob, timezone_iana, senior_ui_enabled (BOOL), caregiver_phone
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    Supports future multi-profile family dependents without schema migration.
                  </td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-mono font-bold text-slate-900">medications</td>
                  <td className="py-3 px-4 text-slate-600">
                    N : 1 profile<br />1 : N schedules<br />1 : N inventory_batches
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-700">
                    id (UUID PK), profile_id (FK), brand_name, generic_ingredient, form (ENUM), strength_val (NUMERIC), strength_unit, purpose, doctor_name, min_interval_hours, max_daily_doses, max_daily_strength
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    Indexed on <code className="font-mono">(profile_id, generic_ingredient)</code> for instant duplicate and active-ingredient overlap checks.
                  </td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-mono font-bold text-slate-900">inventory_batches</td>
                  <td className="py-3 px-4 text-slate-600">N : 1 medication</td>
                  <td className="py-3 px-4 font-mono text-slate-700">
                    id (UUID PK), medication_id (FK), mfg_date (DATE), expiry_date (DATE), current_qty (DECIMAL), initial_qty (DECIMAL), low_stock_threshold (DECIMAL)
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    Allows tracking separate refill bottles with distinct expiry dates; auto-decremented on dose intake.
                  </td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-mono font-bold text-slate-900">schedules</td>
                  <td className="py-3 px-4 text-slate-600">N : 1 medication</td>
                  <td className="py-3 px-4 font-mono text-slate-700">
                    id (UUID PK), medication_id (FK), freq_type (FIXED | INTERVAL | PRN), dose_amount (DECIMAL), times_of_day (TIME[]), start_date (DATE), end_date (DATE NULL), tz_policy (WALL_CLOCK | STRICT_UTC)
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    Defines when local OS alarms are materialized for the rolling 7-day horizon.
                  </td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-mono font-bold text-slate-900">dose_logs</td>
                  <td className="py-3 px-4 text-slate-600">N : 1 medication</td>
                  <td className="py-3 px-4 font-mono text-slate-700">
                    id (UUID PK), medication_id (FK), scheduled_at_utc (TIMESTAMPTZ), action_at_utc (TIMESTAMPTZ), status (TAKEN | SKIPPED | MISSED | SNOOZED), dose_taken (DECIMAL), skip_reason, safety_override_reason
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    Immutable append-only clinical audit trail for adherence reports and rolling 24h overdose prevention.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Deliverable 4: Reminder & Alert Logic */}
      {activeSubTab === 'd4' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-6">
          <div>
            <span className="text-xs font-mono uppercase tracking-wider text-teal-700 font-semibold">
              Deliverable 4
            </span>
            <h3 className="text-xl font-bold text-slate-900">
              Reminder & Alert Engine (Scheduling Rules & Clinical Edge Cases)
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-lg border border-slate-200 p-4 space-y-2">
              <h4 className="font-bold text-slate-900 text-sm">
                1. Rolling 64-Slot Local OS Notification Queue
              </h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                iOS limits apps to 64 pending local notifications. Our scheduler pre-computes and registers the next <strong>48 upcoming dose alarms</strong> locally in the OS (`UNUserNotificationCenter` / Android `AlarmManager.setExactAndAllowWhileIdle`). Every time the app opens or a background notification action fires, the queue replenishes the horizon so reminders fire reliably even if the phone is offline for days.
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 p-4 space-y-2">
              <h4 className="font-bold text-slate-900 text-sm">
                2. Edge Case: Timezone Travel (`WALL_CLOCK` vs `STRICT_UTC`)
              </h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                When the device detects a timezone offset change:
                <br />• <strong>Routine Daily Meds (e.g., Lisinopril once daily at 08:00):</strong> Uses <code className="font-mono">WALL_CLOCK</code> policy (shifts to 08:00 local destination time while enforcing <code className="font-mono">minIntervalHours</code> so an eastward flight doesn't trigger two doses 14 hours apart without warning).
                <br />• <strong>Time-Critical Meds (e.g., Eliquis q12h / Antibiotics q8h):</strong> Uses <code className="font-mono">STRICT_UTC</code> interval policy and offers a guided 2-hour/day transition shift.
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 p-4 space-y-2">
              <h4 className="font-bold text-slate-900 text-sm">
                3. Edge Case: Late Dose Colliding with Next Scheduled Dose
              </h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                If a patient misses their 08:00 dose and attempts to log it as "Taken" at 15:00 when their next dose is at 19:00 (only 4 hours away, violating an 8-hour `minIntervalHours`), the engine:
                <br />1) Records the actual intake timestamp (`15:00`).
                <br />2) Prompts to automatically push back the 19:00 reminder to `23:00` or skip the overlapping slot to prevent toxic peak concentration.
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 p-4 space-y-2">
              <h4 className="font-bold text-slate-900 text-sm">
                4. Snooze & Missed Dose Escalation State Machine
              </h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                <code className="font-mono">SCHEDULED → DUE (T+0m) → SNOOZED (up to 3x 15m) → OVERDUE (T+45m High-Priority Chime) → ESCALATED_MISSED (T+60m)</code>. At <code className="font-mono">T+60m</code>, the dose transitions to <code className="font-mono">MISSED</code>, displays a critical banner explaining whether it is still safe to take late, and dispatches a caregiver alert.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Deliverable 5: UI/UX Flow & Key Screens */}
      {activeSubTab === 'd5' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-6">
          <div>
            <span className="text-xs font-mono uppercase tracking-wider text-teal-700 font-semibold">
              Deliverable 5
            </span>
            <h3 className="text-xl font-bold text-slate-900">
              UI/UX Flow & Elderly-Accessible Screen Architecture
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2">
              <h4 className="font-bold text-slate-900 text-sm">
                Screen 1: Today's Action Timeline (Home)
              </h4>
              <p className="text-slate-600 leading-relaxed">
                Grouped into clear chronological buckets (Morning, Afternoon, Evening, Bedtime + PRN As-Needed). Each card has oversized 48px+ touch targets: <strong>[✓ Mark Taken]</strong>, <strong>[Snooze 15m]</strong>, and <strong>[Skip]</strong>. Includes a persistent 1-click <strong>"Aa Senior Large Text"</strong> toggle in the header.
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2">
              <h4 className="font-bold text-slate-900 text-sm">
                Screen 2: Clinical Safety Interception Modal
              </h4>
              <p className="text-slate-600 leading-relaxed">
                Triggered only when a safety rule is breached (double-dose, minimum interval violation, 24h max exceeded, or expired batch). Uses high-contrast crimson header, plain-language explanation of the risk, and defaults focus to <strong>"Cancel & Do Not Take"</strong>.
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2">
              <h4 className="font-bold text-slate-900 text-sm">
                Screen 3: Medication Registry & Stock Cabinet
              </h4>
              <p className="text-slate-600 leading-relaxed">
                Displays all active medications with visual stock progress bars, days until expiry badges (30d Amber / 7d Red), one-tap <strong>"+ Log Refill"</strong> button, and configurable alert settings.
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2">
              <h4 className="font-bold text-slate-900 text-sm">
                Screen 4: Adherence Analytics & Physician Export
              </h4>
              <p className="text-slate-600 leading-relaxed">
                Shows Daily, 7-Day Weekly, and 30-Day Monthly adherence percentages, active streak, 14-day bar matrix, and one-click <strong>Export CSV</strong> or <strong>Print Doctor PDF Summary</strong>.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Deliverable 6: Development Roadmap */}
      {activeSubTab === 'd6' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-6">
          <div>
            <span className="text-xs font-mono uppercase tracking-wider text-teal-700 font-semibold">
              Deliverable 6
            </span>
            <h3 className="text-xl font-bold text-slate-900">
              Phased Development Roadmap & Engineering Effort Estimates
            </h3>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
                  <th className="py-3 px-4">Phase</th>
                  <th className="py-3 px-4">Duration & Effort</th>
                  <th className="py-3 px-4">Core Deliverables Included</th>
                  <th className="py-3 px-4">Key Milestone Exit Criteria</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                <tr>
                  <td className="py-3.5 px-4 font-bold text-teal-800">
                    Phase 1: MVP (Core Safety & Adherence)
                  </td>
                  <td className="py-3.5 px-4 font-mono text-slate-800">
                    Weeks 1–10 (~28 Person-Weeks)
                  </td>
                  <td className="py-3.5 px-4 text-slate-700">
                    Medication Registry, Fixed/Interval/PRN Scheduler, Local Offline Alarms, Dosage Safety Engine (duplicate, double-dose, min-interval, 24h max), Stock & Expiry Alerts (30d/7d), Adherence Reports & CSV/PDF Export, Senior Large-Text UI.
                  </td>
                  <td className="py-3.5 px-4 text-slate-600">
                    100% unit test coverage on Safety Engine; passes offline airplane-mode reminder test & WCAG AAA contrast audit.
                  </td>
                </tr>
                <tr>
                  <td className="py-3.5 px-4 font-bold text-slate-900">
                    Phase 2: Connected Care & Smart Input
                  </td>
                  <td className="py-3.5 px-4 font-mono text-slate-800">
                    Weeks 11–16 (~16 Person-Weeks)
                  </td>
                  <td className="py-3.5 px-4 text-slate-700">
                    Multi-profile family/dependents switcher, Caregiver SMS/Push missed-dose escalation, GS1/UPC barcode & pill-bottle OCR scanning, automated Pharmacy Refill reminders.
                  </td>
                  <td className="py-3.5 px-4 text-slate-600">
                    Caregiver receives escalation alert within 60s of missed threshold; barcode scan populates strength/expiry in &lt;3 seconds.
                  </td>
                </tr>
                <tr>
                  <td className="py-3.5 px-4 font-bold text-slate-900">
                    Phase 3: Clinical Intelligence & Global Scale
                  </td>
                  <td className="py-3.5 px-4 font-mono text-slate-800">
                    Weeks 17–22 (~15 Person-Weeks)
                  </td>
                  <td className="py-3.5 px-4 text-slate-700">
                    Clinical Drug-Drug Interaction (DDI) checker (RxNorm/DrugBank), Full Multilingual English + Arabic (RTL layout mirroring), Apple Health / Health Connect / FHIR EHR export.
                  </td>
                  <td className="py-3.5 px-4 text-slate-600">
                    Full RTL bidirectional layout audit passed; HIPAA/GDPR external penetration test sign-off.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Deliverable 7: Testing Strategy & Risk Register */}
      {activeSubTab === 'd7' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-6">
          <div>
            <span className="text-xs font-mono uppercase tracking-wider text-teal-700 font-semibold">
              Deliverable 7
            </span>
            <h3 className="text-xl font-bold text-slate-900">
              Testing Strategy & Clinical/Technical Risk Register
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-1.5">
              <h4 className="font-bold text-slate-900">1. Deterministic Time-Travel Unit Tests</h4>
              <p className="text-slate-600">
                100% branch coverage on <code className="font-mono">safetyEngine.ts</code> using mocked clocks across DST transitions, leap years, timezone hops, rolling 24h max boundaries, and min-interval edge cases.
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-1.5">
              <h4 className="font-bold text-slate-900">2. OS Battery-Optimization Chaos Testing</h4>
              <p className="text-slate-600">
                Test local notification delivery on Android Doze Mode (Samsung/Xiaomi aggressive battery killers) and iOS Low Power Mode with network disabled for 48 hours.
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-1.5">
              <h4 className="font-bold text-slate-900">3. Senior Usability & Accessibility QA</h4>
              <p className="text-slate-600">
                Moderated usability testing with 5+ adults aged 68+ testing 200% font scaling, screen readers (VoiceOver/TalkBack), and color-blind safe status icons.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
                  <th className="py-3 px-4">Risk Description</th>
                  <th className="py-3 px-4">Likelihood / Impact</th>
                  <th className="py-3 px-4">Engineering Mitigation Strategy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                <tr>
                  <td className="py-3 px-4 font-bold text-slate-900">
                    OS kills background process and silences dose reminder
                  </td>
                  <td className="py-3 px-4 font-mono text-red-700 font-semibold">
                    Medium / Critical
                  </td>
                  <td className="py-3 px-4 text-slate-700">
                    Pre-schedule 48 rolling native OS alarms via <code className="font-mono">AlarmManager.setExactAndAllowWhileIdle</code> + iOS Time-Sensitive Notifications; guide user to whitelist battery optimization on onboarding.
                  </td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-bold text-slate-900">
                    Accidental double-dosing due to sync lag across two devices
                  </td>
                  <td className="py-3 px-4 font-mono text-amber-700 font-semibold">
                    Low / Critical
                  </td>
                  <td className="py-3 px-4 text-slate-700">
                    Idempotent slot keys (<code className="font-mono">medId + scheduledDate + slotTime</code>) and optimistic local lock; if offline, show "Last synced X mins ago" warning when switching devices.
                  </td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-bold text-slate-900">
                    User misinterprets app as autonomous medical advice
                  </td>
                  <td className="py-3 px-4 font-mono text-amber-700 font-semibold">
                    Medium / High
                  </td>
                  <td className="py-3 px-4 text-slate-700">
                    Persistent clinical disclaimer on onboarding, safety modals, and PDF reports; never auto-alter prescribed dosages without explicit user confirmation.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Deliverable 8: MVP Starter Code */}
      {activeSubTab === 'd8' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-xs font-mono uppercase tracking-wider text-teal-700 font-semibold">
                Deliverable 8
              </span>
              <h3 className="text-xl font-bold text-slate-900">
                Production Starter Code — Core Registry, Scheduler & Safety Guardrails
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Note: This module is also fully live and interactive across the Today's Schedule, Registry, and Reports tabs of this application.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {copiedCode ? (
                <>
                  <Check className="h-4 w-4 text-emerald-400" />
                  Copied to Clipboard
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  Copy TypeScript Module
                </>
              )}
            </button>
          </div>

          <pre className="rounded-xl bg-slate-950 p-5 text-xs font-mono text-slate-100 overflow-x-auto leading-relaxed">
            <code>{STARTER_CODE_SNIPPET}</code>
          </pre>
        </div>
      )}
    </div>
  );
};

import React, { useState, useMemo } from 'react';
import {
  AlertTriangle,
  Plus,
  Trash2,
  X,
  Pill,
  Clock,
  ShieldCheck,
  Package,
} from 'lucide-react';
import {
  DurationType,
  Medication,
  MedicationForm,
  ScheduleFrequencyType,
} from '../types/medication';
import { checkDuplicateMedication } from '../services/safetyEngine';

interface MedicationModalProps {
  existingMedications: Medication[];
  initialMedication?: Medication | null;
  todayStr: string;
  onClose: () => void;
  onSave: (medication: Medication) => void;
}

const FORMS: { value: MedicationForm; label: string; defaultUnit: string }[] = [
  { value: 'tablet', label: 'Tablet', defaultUnit: 'tablet' },
  { value: 'capsule', label: 'Capsule', defaultUnit: 'capsule' },
  { value: 'syrup', label: 'Syrup / Liquid', defaultUnit: 'mL' },
  { value: 'injection', label: 'Injection', defaultUnit: 'unit' },
  { value: 'drops', label: 'Drops', defaultUnit: 'drop' },
  { value: 'inhaler', label: 'Inhaler', defaultUnit: 'puff' },
  { value: 'topical', label: 'Topical Cream/Gel', defaultUnit: 'application' },
  { value: 'powder', label: 'Powder Sachet', defaultUnit: 'sachet' },
];

export const MedicationModal: React.FC<MedicationModalProps> = ({
  existingMedications,
  initialMedication,
  todayStr,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState(initialMedication?.name || '');
  const [genericName, setGenericName] = useState(initialMedication?.genericName || '');
  const [form, setForm] = useState<MedicationForm>(initialMedication?.form || 'tablet');
  const [strengthValue, setStrengthValue] = useState<number>(
    initialMedication?.strengthValue ?? 500
  );
  const [strengthUnit, setStrengthUnit] = useState<Medication['strengthUnit']>(
    initialMedication?.strengthUnit || 'mg'
  );
  const [purpose, setPurpose] = useState(initialMedication?.purpose || '');
  const [prescribingDoctor, setPrescribingDoctor] = useState(
    initialMedication?.prescribingDoctor || ''
  );
  const [manufacturingDate, setManufacturingDate] = useState(
    initialMedication?.manufacturingDate || '2025-06-01'
  );
  const [expiryDate, setExpiryDate] = useState(
    initialMedication?.expiryDate || '2027-06-01'
  );
  const [instructions, setInstructions] = useState(
    initialMedication?.instructions || 'Take with water'
  );
  const [notes, setNotes] = useState(initialMedication?.notes || '');

  // Schedule & Dosage
  const [doseAmount, setDoseAmount] = useState<number>(
    initialMedication?.doseAmount ?? 1
  );
  const [doseUnitLabel, setDoseUnitLabel] = useState(
    initialMedication?.doseUnitLabel || 'tablet'
  );
  const [frequencyType, setFrequencyType] = useState<ScheduleFrequencyType>(
    initialMedication?.frequencyType || 'fixed_times'
  );
  const [scheduledTimes, setScheduledTimes] = useState<string[]>(
    initialMedication?.scheduledTimes?.length
      ? initialMedication.scheduledTimes
      : ['08:00', '20:00']
  );
  const [durationType, setDurationType] = useState<DurationType>(
    initialMedication?.durationType || 'ongoing'
  );
  const [durationDays, setDurationDays] = useState<number>(
    initialMedication?.durationDays ?? 7
  );
  const [startDate, setStartDate] = useState(
    initialMedication?.startDate || todayStr
  );

  // Safety Guardrails
  const [minIntervalHours, setMinIntervalHours] = useState<number>(
    initialMedication?.minIntervalHours ?? 6
  );
  const [maxDailyDoses, setMaxDailyDoses] = useState<number>(
    initialMedication?.maxDailyDoses ?? 2
  );
  const [maxDailyStrength, setMaxDailyStrength] = useState<number>(
    initialMedication?.maxDailyStrength ?? 1000
  );

  // Stock & Inventory
  const [currentStock, setCurrentStock] = useState<number>(
    initialMedication?.currentStock ?? 30
  );
  const [initialStock, setInitialStock] = useState<number>(
    initialMedication?.initialStock ?? 30
  );
  const [lowStockThreshold, setLowStockThreshold] = useState<number>(
    initialMedication?.lowStockThreshold ?? 7
  );
  const [colorTag, setColorTag] = useState<Medication['colorTag']>(
    initialMedication?.colorTag || 'teal'
  );

  // Live Duplicate Entry Check
  const duplicateAlerts = useMemo(() => {
    return checkDuplicateMedication(
      { name, genericName, form, strengthValue, strengthUnit },
      existingMedications,
      initialMedication?.id
    );
  }, [
    name,
    genericName,
    form,
    strengthValue,
    strengthUnit,
    existingMedications,
    initialMedication?.id,
  ]);

  const handleFormChange = (newForm: MedicationForm) => {
    setForm(newForm);
    const match = FORMS.find((f) => f.value === newForm);
    if (match) setDoseUnitLabel(match.defaultUnit);
  };

  const handleAddTimeSlot = () => {
    setScheduledTimes((prev) => [...prev, '14:00']);
  };

  const handleRemoveTimeSlot = (index: number) => {
    setScheduledTimes((prev) => prev.filter((_, i) => i !== index));
  };

  const handleTimeChange = (index: number, value: string) => {
    setScheduledTimes((prev) =>
      prev.map((t, i) => (i === index ? value : t)).sort()
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const newMed: Medication = {
      id: initialMedication?.id || `med-${Date.now()}`,
      name: name.trim(),
      genericName: genericName.trim() || undefined,
      form,
      strengthValue: Number(strengthValue) || 0,
      strengthUnit,
      purpose: purpose.trim() || 'General Care',
      prescribingDoctor: prescribingDoctor.trim() || undefined,
      manufacturingDate,
      expiryDate,
      instructions: instructions.trim() || undefined,
      notes: notes.trim() || undefined,
      doseAmount: Number(doseAmount) || 1,
      doseUnitLabel: doseUnitLabel.trim() || 'dose',
      frequencyType,
      scheduledTimes: frequencyType === 'as_needed' ? [] : scheduledTimes,
      durationType,
      startDate,
      durationDays: durationType === 'fixed_days' ? Number(durationDays) : undefined,
      maxDailyDoses: Number(maxDailyDoses) || 1,
      maxDailyStrength: Number(maxDailyStrength) || undefined,
      minIntervalHours: Number(minIntervalHours) || 0,
      currentStock: Number(currentStock) || 0,
      initialStock: Math.max(Number(initialStock) || 30, Number(currentStock) || 0),
      lowStockThreshold: Number(lowStockThreshold) || 5,
      colorTag,
    };

    onSave(newMed);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="med-modal-title"
    >
      <div className="w-full max-w-3xl rounded-xl border border-slate-200 bg-white shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-700 text-white">
              <Pill className="h-5 w-5" />
            </div>
            <div>
              <h2 id="med-modal-title" className="text-lg font-bold text-slate-900">
                {initialMedication ? 'Edit Medication & Schedule' : 'Register New Medication'}
              </h2>
              <p className="text-xs text-slate-500">
                Complete registry details, schedule times, and dosage safety guardrails
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-200 hover:text-slate-800 transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-6">
          {/* Live Duplicate Medication Warning */}
          {duplicateAlerts.length > 0 && (
            <div className="rounded-lg border-l-4 border-l-amber-600 border border-amber-200 bg-amber-50 p-4 space-y-2">
              {duplicateAlerts.map((alert) => (
                <div key={alert.id} className="flex items-start gap-3">
                  <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-bold text-amber-950">
                      {alert.title}
                    </h3>
                    <p className="text-xs text-amber-900 mt-0.5 leading-relaxed">
                      {alert.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Section 1: Medication Identity */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
              <Pill className="h-4 w-4 text-teal-700" />
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-700">
                1. Medication Registry Details
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Brand / Medication Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Eliquis, Glucophage XR, Tylenol"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Active Ingredient (Generic Name)
                </label>
                <input
                  type="text"
                  value={genericName}
                  onChange={(e) => setGenericName(e.target.value)}
                  placeholder="e.g., Apixaban, Metformin, Acetaminophen"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Dosage Form *
                </label>
                <select
                  value={form}
                  onChange={(e) => handleFormChange(e.target.value as MedicationForm)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                >
                  {FORMS.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Strength *
                  </label>
                  <input
                    type="number"
                    min="0.1"
                    step="any"
                    required
                    value={strengthValue}
                    onChange={(e) => setStrengthValue(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Unit *
                  </label>
                  <select
                    value={strengthUnit}
                    onChange={(e) =>
                      setStrengthUnit(e.target.value as Medication['strengthUnit'])
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-mono text-slate-900 focus:border-teal-600 focus:outline-none"
                  >
                    <option value="mg">mg</option>
                    <option value="mcg">mcg</option>
                    <option value="g">g</option>
                    <option value="mL">mL</option>
                    <option value="IU">IU</option>
                    <option value="units">units</option>
                    <option value="puff">puff</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Clinical Purpose / Condition *
                </label>
                <input
                  type="text"
                  required
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  placeholder="e.g., Hypertension / Blood Pressure"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Prescribing Doctor (Optional)
                </label>
                <input
                  type="text"
                  value={prescribingDoctor}
                  onChange={(e) => setPrescribingDoctor(e.target.value)}
                  placeholder="e.g., Dr. Sarah Chen, MD (Cardiology)"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Manufacturing Date *
                </label>
                <input
                  type="date"
                  required
                  value={manufacturingDate}
                  onChange={(e) => setManufacturingDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Expiry Date *
                </label>
                <input
                  type="date"
                  required
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Dosage & Schedule Management */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
              <Clock className="h-4 w-4 text-teal-700" />
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-700">
                2. Dosage & Schedule Management
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Dose Amount per Intake *
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="0.25"
                    step="any"
                    required
                    value={doseAmount}
                    onChange={(e) => setDoseAmount(Number(e.target.value))}
                    className="w-24 rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono text-slate-900"
                  />
                  <input
                    type="text"
                    value={doseUnitLabel}
                    onChange={(e) => setDoseUnitLabel(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                    placeholder="tablet / mL"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Schedule Frequency *
                </label>
                <select
                  value={frequencyType}
                  onChange={(e) =>
                    setFrequencyType(e.target.value as ScheduleFrequencyType)
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900"
                >
                  <option value="fixed_times">Scheduled Daily Times</option>
                  <option value="as_needed">As Needed (PRN / Symptomatic)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Treatment Duration *
                </label>
                <div className="flex items-center gap-2">
                  <select
                    value={durationType}
                    onChange={(e) => setDurationType(e.target.value as DurationType)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900"
                  >
                    <option value="ongoing">Ongoing (Chronic)</option>
                    <option value="fixed_days">Fixed Course (Days)</option>
                  </select>
                  {durationType === 'fixed_days' && (
                    <input
                      type="number"
                      min="1"
                      max="365"
                      value={durationDays}
                      onChange={(e) => setDurationDays(Number(e.target.value))}
                      className="w-20 rounded-lg border border-slate-300 px-2.5 py-2.5 text-sm font-mono text-slate-900"
                      title="Number of days"
                    />
                  )}
                </div>
              </div>
            </div>

            {frequencyType !== 'as_needed' && (
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Specific Daily Reminder Times (24h)
                  </span>
                  <button
                    type="button"
                    onClick={handleAddTimeSlot}
                    className="inline-flex items-center gap-1.5 rounded-md bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 transition-colors cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Dose Time
                  </button>
                </div>
                <div className="flex flex-wrap gap-3">
                  {scheduledTimes.map((time, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5"
                    >
                      <input
                        type="time"
                        value={time}
                        onChange={(e) => handleTimeChange(idx, e.target.value)}
                        className="font-mono text-sm font-semibold text-slate-900 focus:outline-none"
                      />
                      {scheduledTimes.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveTimeSlot(idx)}
                          className="text-slate-400 hover:text-red-600 p-1 cursor-pointer"
                          aria-label="Remove time slot"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Section 3: Dosage Safety Guardrails */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
              <ShieldCheck className="h-4 w-4 text-teal-700" />
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-700">
                3. Dosage Safety Alert Thresholds
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Min Safe Interval (Hours)
                </label>
                <input
                  type="number"
                  min="0"
                  max="72"
                  step="0.5"
                  value={minIntervalHours}
                  onChange={(e) => setMinIntervalHours(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono text-slate-900"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Warns if next dose is logged earlier than this interval.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Max Daily Doses (24h)
                </label>
                <input
                  type="number"
                  min="1"
                  max="24"
                  value={maxDailyDoses}
                  onChange={(e) => setMaxDailyDoses(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono text-slate-900"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Maximum intakes allowed within a single day.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Max Daily Total ({strengthUnit}/24h)
                </label>
                <input
                  type="number"
                  min="1"
                  step="any"
                  value={maxDailyStrength}
                  onChange={(e) => setMaxDailyStrength(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono text-slate-900"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Cumulative 24-hour ceiling in {strengthUnit}.
                </p>
              </div>
            </div>
          </div>

          {/* Section 4: Stock & Notes */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
              <Package className="h-4 w-4 text-teal-700" />
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-700">
                4. Inventory Stock & Clinical Instructions
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Current Remaining Stock
                </label>
                <input
                  type="number"
                  min="0"
                  value={currentStock}
                  onChange={(e) => setCurrentStock(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Full Pack Quantity
                </label>
                <input
                  type="number"
                  min="1"
                  value={initialStock}
                  onChange={(e) => setInitialStock(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Low-Stock Alert Threshold
                </label>
                <input
                  type="number"
                  min="1"
                  value={lowStockThreshold}
                  onChange={(e) => setLowStockThreshold(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono text-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Administration Instructions
                </label>
                <input
                  type="text"
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="e.g., Take with food and a full glass of water"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Additional Clinical Notes
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g., Do not crush; avoid grapefruit juice"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
                />
              </div>
            </div>
          </div>

          {/* Submit Footer */}
          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-teal-700 px-6 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 transition-colors cursor-pointer"
            >
              {initialMedication ? 'Save Changes' : 'Register Medication'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

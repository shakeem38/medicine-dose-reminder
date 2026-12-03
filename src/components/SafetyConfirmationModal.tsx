import React, { useState } from 'react';
import { AlertTriangle, ShieldAlert, X, CheckCircle2 } from 'lucide-react';
import { Medication, SafetyAlert } from '../types/medication';

interface SafetyConfirmationModalProps {
  medication: Medication;
  alerts: SafetyAlert[];
  proposedDoseAmount: number;
  onCancel: () => void;
  onConfirmOverride: (overrideNote: string) => void;
}

export const SafetyConfirmationModal: React.FC<SafetyConfirmationModalProps> = ({
  medication,
  alerts,
  proposedDoseAmount,
  onCancel,
  onConfirmOverride,
}) => {
  const [acknowledged, setAcknowledged] = useState(false);
  const [overrideReason, setOverrideReason] = useState('Directed by physician / correcting earlier log');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="safety-modal-title"
    >
      <div className="w-full max-w-xl rounded-xl border-2 border-red-600 bg-white shadow-2xl overflow-hidden">
        {/* High-Contrast Clinical Alert Header */}
        <div className="flex items-center justify-between bg-red-600 px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <ShieldAlert className="h-7 w-7 shrink-0" />
            <div>
              <span className="text-xs font-mono uppercase tracking-wider text-red-100 block">
                Clinical Dosage Guardrail Triggered
              </span>
              <h2 id="safety-modal-title" className="text-xl font-bold">
                Dosage Safety Warning — {medication.name}
              </h2>
            </div>
          </div>
          <button
            onClick={onCancel}
            className="rounded-lg p-1.5 text-red-100 hover:bg-red-700 hover:text-white transition-colors"
            aria-label="Close safety modal"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Attempted Action
              </p>
              <p className="text-base font-semibold text-slate-900">
                Log {proposedDoseAmount} {medication.doseUnitLabel}(s) of {medication.name} ({medication.strengthValue}
                {medication.strengthUnit})
              </p>
            </div>
            <span className="font-mono text-sm font-semibold text-red-700 bg-red-50 border border-red-200 px-3 py-1 rounded-md">
              {alerts.length} Safety Violation{alerts.length > 1 ? 's' : ''}
            </span>
          </div>

          {/* Detailed Alert Cards */}
          <div className="space-y-3">
            {alerts.map((alert) => (
              <div
                key={alert.id}
                className="rounded-lg border-l-4 border-l-red-600 border border-red-200 bg-red-50/70 p-4 space-y-2"
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h3 className="font-bold text-red-950 text-base">
                      {alert.title}
                    </h3>
                    <p className="text-sm text-red-900 leading-relaxed">
                      {alert.description}
                    </p>
                    <p className="text-xs font-semibold text-red-800 pt-1">
                      Recommended Action: {alert.recommendation}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Explicit Clinical Override Section */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={acknowledged}
                onChange={(e) => setAcknowledged(e.target.checked)}
                className="mt-1 h-5 w-5 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
              <span className="text-sm text-slate-700 leading-snug">
                <strong>I understand the dosage risk above</strong> and confirm that I am logging this dose under medical guidance or to record an already-consumed dose.
              </span>
            </label>

            {acknowledged && (
              <div className="pt-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Override Audit Reason (Saved to Doctor Report)
                </label>
                <input
                  type="text"
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                  placeholder="e.g., Directed by Dr. Chen / Logging earlier dose"
                />
              </div>
            )}
          </div>

          {/* Action Buttons - Primary safe button is Cancel */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-3 text-base font-semibold text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Cancel & Do Not Take
            </button>
            <button
              type="button"
              disabled={!acknowledged}
              onClick={() => onConfirmOverride(overrideReason)}
              className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm font-semibold transition-colors ${
                acknowledged
                  ? 'bg-red-600 text-white hover:bg-red-700 cursor-pointer'
                  : 'bg-slate-200 text-slate-400 cursor-not-allowed'
              }`}
            >
              <CheckCircle2 className="h-4 w-4" />
              Override Warning & Log Dose
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

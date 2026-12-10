// src/components/shared/FieldDetailDrawer.tsx
// "Press-for-Details" governance inspector: any read-only field opens this
// drawer to reveal its lock tier + Steward→Owner→Custodian accountability
// chain + policy version + outbox event + why-the-rule-applies.
// Shared across Admin steward, Principal owner, and Student views.

import { Info, X } from "lucide-react";

export interface LineageDetail {
  title: string;
  lockTier: string;
  steward: string;
  owner: string;
  custodian: string;
  policyVersion: string;
  outboxEvent?: string;
  explanation: string;
  nextAction?: string;
}

export default function FieldDetailDrawer({
  detail,
  onClose,
}: {
  detail: LineageDetail | null;
  onClose: () => void;
}) {
  if (!detail) return null;
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex justify-end">
      <div className="w-full max-w-md bg-white h-full shadow-2xl p-5 flex flex-col justify-between overflow-y-auto">
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <div className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-indigo-600">
                <Info className="w-3.5 h-3.5" /> FieldDetailDrawer · Press-for-Details
              </div>
              <h3 className="text-base font-bold text-slate-900 mt-0.5">{detail.title}</h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              aria-label="Close inspector"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="font-semibold text-slate-500 uppercase text-[10px]">Lock Tier</div>
              <div className="font-bold text-slate-900 mt-0.5">{detail.lockTier}</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="font-semibold text-slate-500 uppercase text-[10px]">
                Accountability Chain (Steward → Owner → Custodian)
              </div>
              <div className="font-bold text-slate-900 mt-0.5">
                {detail.steward} → {detail.owner} → {detail.custodian}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="font-semibold text-slate-500 uppercase text-[10px]">Policy Version</div>
                <div className="font-mono font-bold text-slate-900 mt-0.5">{detail.policyVersion}</div>
              </div>
              {detail.outboxEvent && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="font-semibold text-slate-500 uppercase text-[10px]">Outbox Event</div>
                  <div className="font-mono font-bold text-indigo-700 mt-0.5">{detail.outboxEvent}</div>
                </div>
              )}
            </div>
            <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-950 space-y-1">
              <div className="font-bold">Why This Rule Applies</div>
              <p>{detail.explanation}</p>
            </div>
            {detail.nextAction && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 space-y-1">
                <div className="font-bold">Allowed Next Action</div>
                <p>{detail.nextAction}</p>
              </div>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-6 w-full py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
        >
          Close Inspector
        </button>
      </div>
    </div>
  );
}

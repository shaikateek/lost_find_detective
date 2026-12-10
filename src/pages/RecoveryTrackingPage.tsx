import { useState } from 'react';
import { CheckCircle2, Loader2, MapPin, PackageCheck, ShieldCheck } from 'lucide-react';
import { motion } from 'motion/react';
import type { RecoveryRecord, RecoveryStage } from '../types/app';
import { formatDisplayDate, formatStatusLabel, getStatusAccentClass } from '../lib/format';

interface RecoveryTrackingPageProps {
  currentUserId: string;
  isAdmin: boolean;
  recoveries: RecoveryRecord[];
  onUpdateRecovery: (
    recovery: RecoveryRecord,
    updates: {
      pickupLocation: string;
      scheduledHandover?: string;
      notes?: string;
      stage: RecoveryStage;
    }
  ) => Promise<void>;
  onAdminConfirmRecovery: (recovery: RecoveryRecord) => Promise<void>;
}

const STAGES: { key: RecoveryStage; label: string }[] = [
  { key: 'verified', label: 'Verified' },
  { key: 'pickup_scheduled', label: 'Pickup Scheduled' },
  { key: 'handed_over', label: 'Handed Over' },
  { key: 'completed', label: 'RECOVERED' },
];

const USER_ALLOWED_STAGES: { key: Exclude<RecoveryStage, 'completed'>; label: string }[] = [
  { key: 'verified', label: 'Verified' },
  { key: 'pickup_scheduled', label: 'Pickup Scheduled' },
  { key: 'handed_over', label: 'Handed Over (Ready for Admin Confirmation)' },
];

export function RecoveryTrackingPage({
  currentUserId,
  isAdmin,
  recoveries,
  onUpdateRecovery,
  onAdminConfirmRecovery,
}: RecoveryTrackingPageProps) {
  const [drafts, setDrafts] = useState<
    Record<
      string,
      {
        pickupLocation: string;
        scheduledHandover: string;
        notes: string;
        stage: Exclude<RecoveryStage, 'completed'>;
      }
    >
  >({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [confirmedItemBanner, setConfirmedItemBanner] = useState<string | null>(null);

  const getDraft = (rec: RecoveryRecord) => {
    const safeStage: Exclude<RecoveryStage, 'completed'> =
      rec.stage === 'completed' ? 'handed_over' : rec.stage;
    return (
      drafts[rec.id] ?? {
        pickupLocation: rec.pickupLocation,
        scheduledHandover: rec.scheduledHandover ?? '',
        notes: rec.notes ?? '',
        stage: safeStage,
      }
    );
  };

  const patchDraft = (
    rec: RecoveryRecord,
    patch: Partial<{
      pickupLocation: string;
      scheduledHandover: string;
      notes: string;
      stage: Exclude<RecoveryStage, 'completed'>;
    }>
  ) => {
    const base = getDraft(rec);
    setDrafts((prev) => ({
      ...prev,
      [rec.id]: { ...base, ...patch },
    }));
  };

  const handleSave = async (rec: RecoveryRecord) => {
    const draft = getDraft(rec);
    setSavingId(rec.id);
    try {
      await onUpdateRecovery(rec, {
        pickupLocation: draft.pickupLocation.trim() || rec.pickupLocation,
        scheduledHandover: draft.scheduledHandover.trim() || undefined,
        notes: draft.notes.trim() || undefined,
        stage: draft.stage,
      });
    } finally {
      setSavingId(null);
    }
  };

  const handleAdminConfirm = async (rec: RecoveryRecord) => {
    setConfirmingId(rec.id);
    try {
      await onAdminConfirmRecovery(rec);
      setConfirmedItemBanner(rec.itemName);
    } finally {
      setConfirmingId(null);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="space-y-6"
    >
      <div>
        <h1 className="font-display font-bold text-2xl sm:text-3xl text-slate-50">
          Recovery Tracking
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Coordinate campus pickup locations and handover times. Final RECOVERED confirmation is
          authorized exclusively by campus administrators.
        </p>
      </div>

      {confirmedItemBanner && (
        <div
          role="status"
          className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <p className="text-sm text-emerald-200">
              Recovery confirmed for <span className="font-semibold">{confirmedItemBanner}</span> —
              lost report marked <span className="font-semibold">RECOVERED</span>, found item marked{' '}
              <span className="font-semibold">RETURNED</span>, and both removed from active listings.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setConfirmedItemBanner(null)}
            className="text-xs font-semibold text-emerald-300 hover:text-emerald-100 shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {recoveries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0B1528]/60 p-10 text-center space-y-2.5">
          <PackageCheck className="w-8 h-8 text-cyan-400 mx-auto" />
          <h2 className="font-display font-semibold text-lg text-slate-100">
            No active recoveries
          </h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Once an ownership claim is confirmed in Ownership Verification, a handover pipeline
            appears here automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {recoveries.map((rec) => {
            const draft = getDraft(rec);
            const currentStageIdx = STAGES.findIndex((s) => s.key === rec.stage);
            const isLocked = rec.stage === 'completed';
            const isOwner = rec.ownerId === currentUserId;
            const isBusy = savingId === rec.id;
            const isConfirming = confirmingId === rec.id;

            return (
              <article
                key={rec.id}
                className="rounded-2xl border border-slate-800 bg-[#0B1528] p-5 sm:p-6 space-y-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display font-semibold text-xl text-slate-100">
                      {rec.itemName}
                    </h2>
                    <p className="text-xs text-slate-400 mt-1 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-cyan-400" />
                      {rec.pickupLocation} · Your role:{' '}
                      <span className="text-slate-200 font-medium">
                        {isOwner ? 'Owner Picking Up' : 'Finder Handing Over'}
                      </span>
                    </p>
                  </div>
                  <span
                    className={`self-start sm:self-center px-3 py-1 rounded-md border text-xs font-semibold ${getStatusAccentClass(
                      rec.stage
                    )}`}
                  >
                    {isLocked ? 'RECOVERED' : formatStatusLabel(rec.stage)}
                  </span>
                </div>

                {/* 4-Stage Pipeline */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {STAGES.map((stage, idx) => {
                    const reached = idx <= currentStageIdx;
                    return (
                      <div
                        key={stage.key}
                        className={`rounded-xl border px-3 py-2.5 flex items-center gap-2 ${
                          reached
                            ? stage.key === 'completed'
                              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                              : 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300'
                            : 'border-slate-800 bg-[#060D1A] text-slate-500'
                        }`}
                      >
                        <CheckCircle2
                          className={`w-4 h-4 shrink-0 ${
                            reached
                              ? stage.key === 'completed'
                                ? 'text-emerald-400'
                                : 'text-cyan-400'
                              : 'text-slate-600'
                          }`}
                        />
                        <span className="text-xs font-semibold truncate">{stage.label}</span>
                      </div>
                    );
                  })}
                </div>

                {isLocked ? (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-200 space-y-1">
                    <p className="font-semibold">
                      Official Status: RECOVERED · Confirmed on{' '}
                      {formatDisplayDate(rec.recoveredAt ?? rec.updatedAt)}
                    </p>
                    {rec.confirmedByAdminEmail && (
                      <p className="text-xs text-emerald-300/90">
                        Verified by administrator: {rec.confirmedByAdminEmail}
                      </p>
                    )}
                    {rec.notes && <p className="text-xs text-emerald-200/90">Notes: {rec.notes}</p>}
                  </div>
                ) : (
                  <div className="rounded-xl border border-slate-800 bg-[#060D1A] p-4 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-slate-300">
                          Campus Pickup Location
                        </label>
                        <input
                          type="text"
                          maxLength={160}
                          value={draft.pickupLocation}
                          onChange={(e) =>
                            patchDraft(rec, { pickupLocation: e.target.value })
                          }
                          className="w-full min-h-[42px] rounded-xl border border-slate-800 bg-[#0B1528] px-3 text-sm text-slate-100 focus:outline-none focus:border-cyan-500"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-slate-300">
                          Scheduled Handover Time
                        </label>
                        <input
                          type="datetime-local"
                          value={draft.scheduledHandover}
                          onChange={(e) =>
                            patchDraft(rec, { scheduledHandover: e.target.value })
                          }
                          className="w-full min-h-[42px] rounded-xl border border-slate-800 bg-[#0B1528] px-3 text-sm text-slate-100 focus:outline-none focus:border-cyan-500"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-slate-300">
                          Handover Stage
                        </label>
                        <select
                          value={draft.stage}
                          onChange={(e) =>
                            patchDraft(rec, {
                              stage: e.target.value as Exclude<RecoveryStage, 'completed'>,
                            })
                          }
                          className="w-full min-h-[42px] rounded-xl border border-slate-800 bg-[#0B1528] px-3 text-sm text-slate-100 focus:outline-none focus:border-cyan-500"
                        >
                          {USER_ALLOWED_STAGES.map((st) => (
                            <option key={st.key} value={st.key}>
                              {st.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-slate-300">
                        Handover Notes
                      </label>
                      <input
                        type="text"
                        maxLength={500}
                        value={draft.notes}
                        onChange={(e) => patchDraft(rec, { notes: e.target.value })}
                        placeholder="e.g. Handed over at Student Union Desk; awaiting admin sign-off"
                        className="w-full min-h-[42px] rounded-xl border border-slate-800 bg-[#0B1528] px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
                      />
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                      <p className="text-xs text-slate-400">
                        Final <span className="text-emerald-400 font-semibold">RECOVERED</span>{' '}
                        closure requires administrator confirmation.
                      </p>

                      <div className="flex flex-wrap gap-2.5">
                        <button
                          type="button"
                          disabled={isBusy || isConfirming}
                          onClick={() => void handleSave(rec)}
                          className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-60 text-slate-950 font-semibold text-sm px-5 transition-colors"
                        >
                          {isBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                          Save Progress
                        </button>

                        {isAdmin && (
                          <button
                            type="button"
                            disabled={isBusy || isConfirming}
                            onClick={() => void handleAdminConfirm(rec)}
                            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-semibold text-sm px-5 transition-colors"
                          >
                            {isConfirming ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <ShieldCheck className="w-4 h-4" />
                            )}
                            Confirm Final Recovery
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </motion.div>
  );
}

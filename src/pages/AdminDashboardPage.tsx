import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  MapPin,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  confirmFinalRecoveryByAdmin,
  confirmMatchClaimAndStartRecovery,
  deleteFoundItem,
  deleteLostReport,
  fetchAdmins,
  fetchAllFoundItemsAdmin,
  fetchAllLostReportsAdmin,
  fetchAllMatchesAdmin,
  fetchAllRecoveriesAdmin,
  fetchPendingClaimsAdmin,
  grantAdminRole,
  rejectMatchClaim,
  updateFoundItemStatus,
  updateLostReportStatus,
} from '../lib/firestoreService';
import type { PendingClaimView } from '../lib/adminClaims';
import type {
  AdminRecord,
  FoundItem,
  ItemMatch,
  LostReport,
  RecoveryRecord,
} from '../types/app';
import {
  formatCategoryLabel,
  formatDisplayDate,
  formatStatusLabel,
  getStatusAccentClass,
} from '../lib/format';
import {
  isFoundItemActive,
  isFoundItemReturned,
  isLostReportActive,
  isLostReportRecovered,
} from '../lib/recoveryWorkflow';

interface AdminDashboardPageProps {
  isAdmin: boolean;
  onSuccessToast: (title: string, description?: string) => void;
  onErrorToast: (title: string, description?: string) => void;
  onGlobalRefresh: () => Promise<void>;
}

type AdminTab = 'claims' | 'recoveries' | 'matches' | 'lost' | 'found' | 'admins';
type HistoryFilter = 'all' | 'active' | 'recovered';

export function AdminDashboardPage({
  isAdmin,
  onSuccessToast,
  onErrorToast,
  onGlobalRefresh,
}: AdminDashboardPageProps) {
  const [tab, setTab] = useState<AdminTab>('claims');
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('all');
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [confirmingKey, setConfirmingKey] = useState<string | null>(null);
  const [reviewingClaimKey, setReviewingClaimKey] = useState<string | null>(null);
  const [pendingClaims, setPendingClaims] = useState<PendingClaimView[]>([]);
  const [lostList, setLostList] = useState<LostReport[]>([]);
  const [foundList, setFoundList] = useState<FoundItem[]>([]);
  const [matchList, setMatchList] = useState<ItemMatch[]>([]);
  const [recoveryList, setRecoveryList] = useState<RecoveryRecord[]>([]);
  const [admins, setAdmins] = useState<AdminRecord[]>([]);

  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [addingAdmin, setAddingAdmin] = useState(false);
  const [confirmationBanner, setConfirmationBanner] = useState<{
    recoveryId: string;
    itemName: string;
  } | null>(null);

  const loadAdminData = async () => {
    if (!isAdmin) return;
    setLoading(true);
    setLoadError(null);
    try {
      const [claims, lost, found, matches, recs, adminDocs] = await Promise.all([
        fetchPendingClaimsAdmin(),
        fetchAllLostReportsAdmin(),
        fetchAllFoundItemsAdmin(),
        fetchAllMatchesAdmin(),
        fetchAllRecoveriesAdmin(),
        fetchAdmins(),
      ]);
      setPendingClaims(claims);
      setLostList(lost);
      setFoundList(found);
      setMatchList(matches);
      setRecoveryList(recs);
      setAdmins(adminDocs);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to retrieve admin dashboard records.';
      setLoadError(msg);
      onErrorToast('Failed to load admin records', msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAdminData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  if (!isAdmin) {
    return (
      <div className="rounded-2xl border border-rose-500/30 bg-[#0B1528] p-8 text-center space-y-2 max-w-lg mx-auto">
        <ShieldAlert className="w-8 h-8 text-rose-400 mx-auto" />
        <h1 className="font-display font-bold text-xl text-slate-100">Admin Access Required</h1>
        <p className="text-sm text-slate-400">
          Your account is not listed in the campus administrator allowlist.
        </p>
      </div>
    );
  }

  const lostById = new Map(lostList.map((l) => [l.id, l]));
  const foundById = new Map(foundList.map((f) => [f.id, f]));

  const filteredLost = lostList.filter((item) => {
    if (historyFilter === 'recovered') return isLostReportRecovered(item);
    if (historyFilter === 'active') return isLostReportActive(item);
    return true;
  });

  const filteredFound = foundList.filter((item) => {
    if (historyFilter === 'recovered') return isFoundItemReturned(item);
    if (historyFilter === 'active') return isFoundItemActive(item);
    return true;
  });

  const recoveredCount = recoveryList.filter((r) => r.stage === 'completed').length;

  const handleConfirmFinalRecovery = async (
    key: string,
    payload: {
      matchId: string;
      lostId: string;
      foundId: string;
      ownerId: string;
      finderId: string;
      itemName: string;
      pickupLocation?: string;
      notes?: string;
    }
  ) => {
    setConfirmingKey(key);
    try {
      const recoveryId = await confirmFinalRecoveryByAdmin(payload);
      setConfirmationBanner({ recoveryId, itemName: payload.itemName });
      onSuccessToast(
        'Recovery confirmed (RECOVERED / RETURNED)',
        `"${payload.itemName}" removed from active listings, recovery record ${recoveryId} saved, and both users notified.`
      );
      await Promise.all([loadAdminData(), onGlobalRefresh()]);
    } catch (err) {
      onErrorToast(
        'Could not confirm final recovery',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setConfirmingKey(null);
    }
  };

  const handleApprovePendingClaim = async (claimKey: string, match: ItemMatch) => {
    setReviewingClaimKey(claimKey);
    try {
      const recoveryId = await confirmMatchClaimAndStartRecovery(match);
      onSuccessToast(
        'Claim approved',
        `Recovery pipeline ${recoveryId} started and claimant notified.`
      );
      await Promise.all([loadAdminData(), onGlobalRefresh()]);
    } catch (err) {
      onErrorToast(
        'Could not approve claim',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setReviewingClaimKey(null);
    }
  };

  const handleRejectPendingClaim = async (claimKey: string, match: ItemMatch) => {
    setReviewingClaimKey(claimKey);
    try {
      await rejectMatchClaim(match);
      onSuccessToast('Claim rejected', 'Claimant has been notified.');
      await Promise.all([loadAdminData(), onGlobalRefresh()]);
    } catch (err) {
      onErrorToast(
        'Could not reject claim',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setReviewingClaimKey(null);
    }
  };

  const handleGrantAdmin = async (e: FormEvent) => {
    e.preventDefault();
    if (!newAdminUid.trim() || !newAdminEmail.trim()) return;
    setAddingAdmin(true);
    try {
      await grantAdminRole(newAdminUid.trim(), newAdminEmail.trim());
      setNewAdminUid('');
      setNewAdminEmail('');
      onSuccessToast('Admin role granted');
      await loadAdminData();
    } catch (err) {
      onErrorToast('Could not add admin', err instanceof Error ? err.message : undefined);
    } finally {
      setAddingAdmin(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="space-y-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-slate-50">
            Admin Dashboard
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Authorize final item recoveries, review historical records, and manage campus
            administrators.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAdminData()}
          disabled={loading}
          className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-[#0B1528] hover:border-slate-700 px-4 text-sm font-medium text-slate-200 transition-colors"
        >
          <RefreshCw className={`w-4 h-4 text-cyan-400 ${loading ? 'animate-spin' : ''}`} />
          Reload All Records
        </button>
      </div>

      {confirmationBanner && (
        <div
          role="status"
          className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-emerald-200">
                Hand-back confirmed for &ldquo;{confirmationBanner.itemName}&rdquo;
              </p>
              <p className="text-xs text-emerald-300/90 mt-0.5">
                Lost report set to RECOVERED (active: false), found item set to RETURNED (active:
                false), recovery record <span className="font-mono">{confirmationBanner.recoveryId}</span>{' '}
                saved, and historical documents preserved.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setConfirmationBanner(null)}
            className="text-xs font-semibold text-emerald-300 hover:text-emerald-100 self-start sm:self-center"
          >
            Dismiss
          </button>
        </div>
      )}

      {loadError && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-rose-200">
                Could not load admin dashboard records
              </p>
              <p className="text-xs text-rose-300/90 mt-0.5">{loadError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadAdminData()}
            className="min-h-[38px] rounded-xl border border-rose-500/40 hover:bg-rose-500/20 text-rose-200 text-xs font-semibold px-3.5 shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <button
          type="button"
          onClick={() => setTab('claims')}
          className="rounded-2xl border border-slate-800 bg-[#0B1528] hover:border-amber-500/40 p-4 text-left transition-colors"
        >
          <p className="text-xs text-slate-400">Pending Claims</p>
          <p className="mt-1 text-2xl font-display font-bold text-amber-400 tabular-nums">
            {pendingClaims.length}
          </p>
        </button>
        <div className="rounded-2xl border border-slate-800 bg-[#0B1528] p-4">
          <p className="text-xs text-slate-400">Historical Lost Reports</p>
          <p className="mt-1 text-2xl font-display font-bold text-slate-100 tabular-nums">
            {lostList.length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-[#0B1528] p-4">
          <p className="text-xs text-slate-400">Historical Found Items</p>
          <p className="mt-1 text-2xl font-display font-bold text-cyan-400 tabular-nums">
            {foundList.length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-[#0B1528] p-4">
          <p className="text-xs text-slate-400">AI Matches</p>
          <p className="mt-1 text-2xl font-display font-bold text-slate-100 tabular-nums">
            {matchList.length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-[#0B1528] p-4">
          <p className="text-xs text-slate-400">Confirmed Recoveries</p>
          <p className="mt-1 text-2xl font-display font-bold text-emerald-400 tabular-nums">
            {recoveredCount}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-800 bg-[#0B1528] p-1.5">
          {(
            [
              ['claims', `Pending Claims (${pendingClaims.length})`],
              ['recoveries', `Recoveries (${recoveryList.length})`],
              ['matches', `Matches (${matchList.length})`],
              ['lost', `Lost Reports (${lostList.length})`],
              ['found', `Found Items (${foundList.length})`],
              ['admins', `Admins (${admins.length})`],
            ] as [AdminTab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
                tab === id ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {(tab === 'lost' || tab === 'found') && (
          <div className="inline-flex items-center gap-1 rounded-xl border border-slate-800 bg-[#0B1528] p-1 self-start">
            {(['all', 'active', 'recovered'] as HistoryFilter[]).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setHistoryFilter(f)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold capitalize transition-colors ${
                  historyFilter === f
                    ? 'bg-slate-700 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Pending Claims Tab */}
      {tab === 'claims' && (
        <div className="space-y-3">
          {loading && pendingClaims.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-[#0B1528] p-8 flex items-center justify-center gap-3 text-sm text-slate-300">
              <Loader2 className="w-4 h-4 text-cyan-400 animate-spin" />
              Loading pending ownership claims...
            </div>
          ) : pendingClaims.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 bg-[#0B1528]/60 p-8 text-center space-y-2">
              <ClipboardCheck className="w-7 h-7 text-cyan-400 mx-auto" />
              <p className="font-semibold text-slate-100">No pending ownership claims</p>
              <p className="text-xs text-slate-400">
                When an owner submits verification answers on a match, it appears here immediately
                for administrator review.
              </p>
            </div>
          ) : (
            pendingClaims.map((claim) => {
              const claimKey = `${claim.source}-${claim.id}`;
              const isBusy =
                reviewingClaimKey === claimKey || confirmingKey === `claim-rec-${claimKey}`;

              return (
                <article
                  key={claimKey}
                  className="rounded-xl border border-slate-800 bg-[#0B1528] p-4 sm:p-5 space-y-4"
                >
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-semibold text-base text-slate-100">
                          {claim.foundItemName && claim.lostItemName
                            ? `${claim.lostItemName} ↔ ${claim.foundItemName}`
                            : claim.itemName}
                        </h2>
                        {typeof claim.score === 'number' && (
                          <span className="text-xs font-bold text-cyan-400 tabular-nums">
                            {claim.score}% Match
                          </span>
                        )}
                        <span
                          className={`px-2.5 py-0.5 rounded-md border text-[11px] font-semibold ${getStatusAccentClass(
                            claim.status
                          )}`}
                        >
                          {formatStatusLabel(claim.status)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                        {claim.category && <span>Category: {formatCategoryLabel(claim.category)}</span>}
                        {(claim.location || claim.keptLocation) && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-cyan-400" />
                            {claim.location ? `Found: ${claim.location}` : ''}
                            {claim.location && claim.keptLocation ? ' · ' : ''}
                            {claim.keptLocation ? `Kept: ${claim.keptLocation}` : ''}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Calendar className="w-3.5 h-3.5 text-cyan-400" />
                          Submitted {formatDisplayDate(claim.submittedAt)}
                        </span>
                      </div>

                      {claim.reason && (
                        <p className="text-xs text-slate-400 pt-0.5">{claim.reason}</p>
                      )}
                    </div>

                    <span className="text-[11px] font-mono text-slate-500 shrink-0">
                      {claim.source}/{claim.id}
                    </span>
                  </div>

                  {/* Confidential Ownership Verification Answers */}
                  <div className="rounded-xl border border-slate-800 bg-[#060D1A] p-3.5 space-y-2.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                      Ownership Verification Answers (Admin Review)
                    </p>
                    {claim.claimAnswers.length === 0 ? (
                      <p className="text-xs text-slate-400">
                        No verification answers recorded on this claim document.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {claim.claimAnswers.map((qa, idx) => (
                          <div key={`${qa.question}-${idx}`} className="text-xs sm:text-sm">
                            <p className="text-slate-400 text-xs">{qa.question}</p>
                            <p className="text-slate-100 font-medium mt-0.5">{qa.answer}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {claim.match && (
                    <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleRejectPendingClaim(claimKey, claim.match!)}
                        className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 hover:bg-rose-500/15 disabled:opacity-60 text-rose-300 font-semibold text-xs px-3.5 transition-colors"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject Claim
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleApprovePendingClaim(claimKey, claim.match!)}
                        className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 hover:bg-cyan-500/25 disabled:opacity-60 text-cyan-200 font-semibold text-xs px-3.5 transition-colors"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve Claim
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void handleConfirmFinalRecovery(`claim-rec-${claimKey}`, {
                            matchId: claim.match!.id,
                            lostId: claim.match!.lostId,
                            foundId: claim.match!.foundId,
                            ownerId: claim.match!.lostOwnerId,
                            finderId: claim.match!.finderId,
                            itemName: claim.match!.foundItemName || claim.match!.lostItemName,
                            pickupLocation:
                              claim.match!.foundKeptLocation || claim.match!.foundLocation,
                          })
                        }
                        className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-semibold text-xs px-4 transition-colors"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Confirm Final Recovery
                      </button>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      )}

      {/* Recoveries Tab */}
      {tab === 'recoveries' && (
        <div className="space-y-3">
          {recoveryList.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 bg-[#0B1528]/60 p-8 text-center text-sm text-slate-400">
              No recovery records yet. Confirm claims or use the Matches tab to finalize a recovery.
            </div>
          ) : (
            recoveryList.map((r) => {
              const isCompleted = r.stage === 'completed';
              const key = `rec-${r.id}`;
              const isBusy = confirmingKey === key;

              return (
                <div
                  key={r.id}
                  className="rounded-xl border border-slate-800 bg-[#0B1528] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-slate-100">{r.itemName}</p>
                      <span
                        className={`px-2.5 py-0.5 rounded-md border text-[11px] font-semibold ${getStatusAccentClass(
                          r.stage
                        )}`}
                      >
                        {isCompleted ? 'RECOVERED' : formatStatusLabel(r.stage)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">
                      Pickup: {r.pickupLocation}
                      {r.scheduledHandover
                        ? ` · Scheduled: ${formatDisplayDate(r.scheduledHandover)}`
                        : ''}
                    </p>
                    {isCompleted && (
                      <p className="text-xs text-emerald-300 tabular-nums">
                        Recovered at {formatDisplayDate(r.recoveredAt ?? r.updatedAt)}
                        {r.confirmedByAdminEmail ? ` · Confirmed by ${r.confirmedByAdminEmail}` : ''}
                      </p>
                    )}
                  </div>

                  {!isCompleted ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void handleConfirmFinalRecovery(key, {
                          matchId: r.matchId,
                          lostId: r.lostId,
                          foundId: r.foundId,
                          ownerId: r.ownerId,
                          finderId: r.finderId,
                          itemName: r.itemName,
                          pickupLocation: r.pickupLocation,
                          notes: r.notes,
                        })
                      }
                      className="min-h-[42px] shrink-0 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-semibold text-xs px-4 transition-colors"
                    >
                      {isBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <ShieldCheck className="w-4 h-4" />
                      )}
                      Confirm Final Recovery
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 shrink-0">
                      <CheckCircle2 className="w-4 h-4" />
                      Historical Record Locked
                    </span>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Matches Tab */}
      {tab === 'matches' && (
        <div className="space-y-3">
          {matchList.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 bg-[#0B1528]/60 p-8 text-center text-sm text-slate-400">
              No AI matches recorded yet.
            </div>
          ) : (
            matchList.map((m) => {
            const lostDoc = lostById.get(m.lostId);
            const foundDoc = foundById.get(m.foundId);
            const alreadyRecovered =
              (lostDoc ? isLostReportRecovered(lostDoc) : false) ||
              (foundDoc ? isFoundItemReturned(foundDoc) : false) ||
              recoveryList.some((r) => r.matchId === m.id && r.stage === 'completed');
            const ownerConfirmed = m.status === 'claim_submitted' || m.status === 'claimed';
            const key = `match-${m.id}`;
            const isBusy = confirmingKey === key;

            return (
              <div
                key={m.id}
                className="rounded-xl border border-slate-800 bg-[#0B1528] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-slate-100">
                    {m.lostItemName} ↔ {m.foundItemName}
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">{m.reason}</p>
                  {!alreadyRecovered && !ownerConfirmed && (
                    <p className="text-xs text-amber-300/90 mt-1">
                      Awaiting owner match confirmation before admin hand-back sign-off.
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <span className="text-xs font-bold text-cyan-400 tabular-nums">{m.score}%</span>
                  <span
                    className={`px-2.5 py-1 rounded-md border text-xs font-semibold ${getStatusAccentClass(
                      alreadyRecovered ? 'RECOVERED' : m.status
                    )}`}
                  >
                    {alreadyRecovered ? 'RECOVERED' : formatStatusLabel(m.status)}
                  </span>

                  {!alreadyRecovered && ownerConfirmed && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void handleConfirmFinalRecovery(key, {
                          matchId: m.id,
                          lostId: m.lostId,
                          foundId: m.foundId,
                          ownerId: m.lostOwnerId,
                          finderId: m.finderId,
                          itemName: m.foundItemName || m.lostItemName,
                          pickupLocation: m.foundKeptLocation || m.foundLocation,
                        })
                      }
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-semibold text-xs px-3.5 transition-colors"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <ShieldCheck className="w-3.5 h-3.5" />
                      )}
                      Confirm Final Recovery
                    </button>
                  )}
                </div>
              </div>
            );
          })
          )}
        </div>
      )}

      {/* Lost Reports Tab (Preserves historical recovered items) */}
      {tab === 'lost' && (
        <div className="space-y-3">
          {filteredLost.map((item) => {
            const isRecovered = isLostReportRecovered(item);
            return (
              <div
                key={item.id}
                className="rounded-xl border border-slate-800 bg-[#0B1528] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-slate-100">{item.itemName}</p>
                    {isRecovered && (
                      <span className="px-2 py-0.5 rounded-md border border-emerald-500/30 bg-emerald-500/15 text-emerald-300 text-[11px] font-semibold">
                        RECOVERED
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400">
                    Owner: {item.ownerName} · {item.location} ·{' '}
                    {isRecovered
                      ? `Recovered ${formatDisplayDate(item.recoveredAt ?? item.updatedAt)}`
                      : formatDisplayDate(item.lastSeenAt)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {isRecovered ? (
                    <span className="text-xs text-slate-400">
                      Preserved (active: false · hidden from public)
                    </span>
                  ) : (
                    <>
                      <select
                        value={item.status}
                        aria-label={`Status for ${item.itemName}`}
                        onChange={async (e) => {
                          await updateLostReportStatus(
                            item.id,
                            e.target.value as LostReport['status']
                          );
                          onSuccessToast('Lost status updated');
                          await Promise.all([loadAdminData(), onGlobalRefresh()]);
                        }}
                        className="min-h-[40px] rounded-lg border border-slate-700 bg-[#060D1A] px-2.5 text-xs text-slate-100"
                      >
                        <option value="open">Open</option>
                        <option value="matched">Matched</option>
                        <option value="claimed">Claimed</option>
                        <option value="archived">Archived</option>
                      </select>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteLostReport(item.id);
                          onSuccessToast('Lost report deleted');
                          await Promise.all([loadAdminData(), onGlobalRefresh()]);
                        }}
                        aria-label="Delete lost report"
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-800 hover:border-rose-500/40 text-slate-400 hover:text-rose-300"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Found Items Tab (Preserves historical returned items) */}
      {tab === 'found' && (
        <div className="space-y-3">
          {filteredFound.map((item) => {
            const isReturned = isFoundItemReturned(item);
            return (
              <div
                key={item.id}
                className="rounded-xl border border-slate-800 bg-[#0B1528] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-slate-100">{item.itemName}</p>
                    {isReturned && (
                      <span className="px-2 py-0.5 rounded-md border border-emerald-500/30 bg-emerald-500/15 text-emerald-300 text-[11px] font-semibold">
                        {item.status === 'recovered' ? 'RECOVERED' : 'RETURNED'}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400">
                    Finder: {item.finderName} · Found: {item.location} · Kept: {item.keptLocation}
                    {isReturned
                      ? ` · Returned ${formatDisplayDate(item.recoveredAt ?? item.updatedAt)}`
                      : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {isReturned ? (
                    <span className="text-xs text-slate-400">
                      Preserved (active: false · hidden from public)
                    </span>
                  ) : (
                    <>
                      <select
                        value={item.status}
                        aria-label={`Status for ${item.itemName}`}
                        onChange={async (e) => {
                          await updateFoundItemStatus(
                            item.id,
                            e.target.value as FoundItem['status']
                          );
                          onSuccessToast('Found item status updated');
                          await Promise.all([loadAdminData(), onGlobalRefresh()]);
                        }}
                        className="min-h-[40px] rounded-lg border border-slate-700 bg-[#060D1A] px-2.5 text-xs text-slate-100"
                      >
                        <option value="available">Available</option>
                        <option value="matched">Matched</option>
                        <option value="claimed">Claimed</option>
                        <option value="archived">Archived</option>
                      </select>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteFoundItem(item.id);
                          onSuccessToast('Found item deleted');
                          await Promise.all([loadAdminData(), onGlobalRefresh()]);
                        }}
                        aria-label="Delete found item"
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-800 hover:border-rose-500/40 text-slate-400 hover:text-rose-300"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Admins Tab */}
      {tab === 'admins' && (
        <div className="space-y-4">
          <form
            onSubmit={handleGrantAdmin}
            className="rounded-xl border border-slate-800 bg-[#0B1528] p-4 flex flex-col sm:flex-row gap-3"
          >
            <input
              type="text"
              required
              value={newAdminUid}
              onChange={(e) => setNewAdminUid(e.target.value)}
              placeholder="Firebase User UID"
              className="flex-1 min-h-[42px] rounded-xl border border-slate-800 bg-[#060D1A] px-3 text-sm text-slate-100 placeholder:text-slate-500"
            />
            <input
              type="email"
              required
              value={newAdminEmail}
              onChange={(e) => setNewAdminEmail(e.target.value)}
              placeholder="Admin Email"
              className="flex-1 min-h-[42px] rounded-xl border border-slate-800 bg-[#060D1A] px-3 text-sm text-slate-100 placeholder:text-slate-500"
            />
            <button
              type="submit"
              disabled={addingAdmin}
              className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm px-4"
            >
              {addingAdmin ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
              Add Admin
            </button>
          </form>

          <div className="space-y-2">
            {admins.map((a) => (
              <div
                key={a.id}
                className="rounded-xl border border-slate-800 bg-[#0B1528] px-4 py-3 flex items-center justify-between text-sm"
              >
                <div>
                  <p className="font-medium text-slate-100">{a.email}</p>
                  <p className="text-xs font-mono text-slate-500">{a.uid}</p>
                </div>
                <span className="text-xs text-cyan-400 font-semibold">Admin</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </motion.div>
  );
}

import { useState } from 'react';
import { CheckCircle2, Loader2, ShieldCheck, UserCheck, XCircle } from 'lucide-react';
import { motion } from 'motion/react';
import type {
  ClaimAnswer,
  FoundItem,
  ItemMatch,
  LostReport,
  PageId,
  RecoveryRecord,
} from '../types/app';
import { formatStatusLabel, getStatusAccentClass } from '../lib/format';
import { isMatchClosedByRecovery } from '../lib/recoveryWorkflow';

interface VerificationPageProps {
  currentUserId: string;
  matches: ItemMatch[];
  recoveries: RecoveryRecord[];
  myLostReports: LostReport[];
  myFoundItems: FoundItem[];
  onSubmitClaimAnswers: (match: ItemMatch, answers: ClaimAnswer[]) => Promise<void>;
  onConfirmClaim: (match: ItemMatch) => Promise<void>;
  onRejectClaim: (match: ItemMatch) => Promise<void>;
  onNavigate: (page: PageId) => void;
}

export function VerificationPage({
  currentUserId,
  matches,
  recoveries,
  myLostReports,
  myFoundItems,
  onSubmitClaimAnswers,
  onConfirmClaim,
  onRejectClaim,
  onNavigate,
}: VerificationPageProps) {
  const [activeClaimId, setActiveClaimId] = useState<string | null>(null);
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string[]>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const openClaimForm = (match: ItemMatch) => {
    setActiveClaimId(match.id);
    setAnswerDrafts((prev) => {
      if (prev[match.id]) return prev;
      return {
        ...prev,
        [match.id]: match.distinguishingQuestions.map(() => ''),
      };
    });
  };

  const updateDraftAnswer = (matchId: string, idx: number, value: string) => {
    setAnswerDrafts((prev) => {
      const current = [...(prev[matchId] ?? [])];
      current[idx] = value;
      return { ...prev, [matchId]: current };
    });
  };

  const handleSubmitClaim = async (match: ItemMatch) => {
    const drafts = answerDrafts[match.id] ?? [];
    const answers: ClaimAnswer[] = match.distinguishingQuestions.map((question, idx) => ({
      question,
      answer: (drafts[idx] ?? '').trim(),
    }));

    setBusyId(match.id);
    try {
      await onSubmitClaimAnswers(match, answers);
      setActiveClaimId(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirm = async (match: ItemMatch) => {
    setBusyId(match.id);
    try {
      await onConfirmClaim(match);
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (match: ItemMatch) => {
    setBusyId(match.id);
    try {
      await onRejectClaim(match);
    } finally {
      setBusyId(null);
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
          Ownership Verification
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          AI matches never mark items recovered automatically. Owners must confirm the match and
          answer distinguishing questions, then the finder verifies ownership before an admin
          confirms final hand-back.
        </p>
      </div>

      {matches.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0B1528]/60 p-10 text-center space-y-3">
          <UserCheck className="w-8 h-8 text-cyan-400 mx-auto" />
          <h2 className="font-display font-semibold text-lg text-slate-100">
            No verification requests active
          </h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Run an AI match scan on your lost item or wait for a claimant to submit proof of
            ownership on an item you found.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('ai-matching')}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm px-5 transition-colors"
          >
            View AI Matching Results
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {matches.map((match) => {
            const isOwner = match.lostOwnerId === currentUserId;
            const isFinder = match.finderId === currentUserId;
            const isClaimingThis = activeClaimId === match.id;
            const drafts =
              answerDrafts[match.id] ?? match.distinguishingQuestions.map(() => '');
            const hasSubmittedAnswers = (match.claimAnswers?.length ?? 0) > 0;
            const isBusy = busyId === match.id;
            const isClosedByRecovery = isMatchClosedByRecovery(
              match,
              recoveries,
              myLostReports,
              myFoundItems
            );

            return (
              <article
                key={match.id}
                className="rounded-2xl border border-slate-800 bg-[#0B1528] p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display font-semibold text-lg text-slate-100">
                        {match.foundItemName}
                      </h2>
                      <span className="text-xs font-bold text-cyan-400 tabular-nums">
                        {match.score}% Match
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">
                      Lost report: {match.lostItemName} · Role:{' '}
                      <span className="text-slate-200 font-medium">
                        {isOwner ? 'Lost Item Owner' : 'Found Item Holder'}
                      </span>
                    </p>
                  </div>

                  <span
                    className={`self-start sm:self-center px-3 py-1 rounded-md border text-xs font-semibold ${getStatusAccentClass(
                      isClosedByRecovery ? 'RECOVERED' : match.status
                    )}`}
                  >
                    {isClosedByRecovery
                      ? 'RECOVERED'
                      : match.status === 'claimed'
                        ? 'Claimed'
                        : match.status === 'claim_submitted'
                          ? 'Owner Confirmed Match'
                          : formatStatusLabel(match.status)}
                  </span>
                </div>

                <p className="text-sm text-slate-300 leading-relaxed">{match.reason}</p>

                {/* Owner Match Confirmation & Claim Flow */}
                {!isClosedByRecovery && isOwner && match.status === 'pending' && (
                  <div className="pt-2">
                    {!isClaimingThis ? (
                      <button
                        type="button"
                        onClick={() => openClaimForm(match)}
                        className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm px-5 transition-colors"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        Confirm Match &amp; Claim
                      </button>
                    ) : (
                      <div className="rounded-xl border border-cyan-500/30 bg-[#060D1A] p-4 sm:p-5 space-y-4">
                        <p className="text-sm font-semibold text-cyan-300">
                          Confirm Match &amp; Answer Distinguishing Questions
                        </p>
                        <div className="space-y-3">
                          {match.distinguishingQuestions.map((question, idx) => (
                            <div key={question} className="space-y-1.5">
                              <label className="block text-sm text-slate-200 font-medium">
                                {idx + 1}. {question}
                              </label>
                              <input
                                type="text"
                                value={drafts[idx] ?? ''}
                                onChange={(e) =>
                                  updateDraftAnswer(match.id, idx, e.target.value)
                                }
                                placeholder="Enter specific details known only to the owner..."
                                className="w-full min-h-[44px] rounded-xl border border-slate-800 bg-[#0B1528] px-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
                              />
                            </div>
                          ))}
                        </div>
                        <div className="flex flex-wrap gap-2.5 pt-1">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleSubmitClaim(match)}
                            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-60 text-slate-950 font-semibold text-sm px-5 transition-colors"
                          >
                            {isBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                            Submit Match Confirmation
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setActiveClaimId(null)}
                            className="min-h-[44px] rounded-xl border border-slate-700 hover:bg-slate-800 text-slate-300 text-sm font-medium px-4 transition-colors"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Submitted Claim Answers View (Shown to Finder & Owner) */}
                {hasSubmittedAnswers && (
                  <div className="rounded-xl border border-slate-800 bg-[#060D1A] p-4 space-y-3">
                    <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
                      Submitted Ownership Answers
                    </p>
                    <div className="space-y-2.5">
                      {match.claimAnswers?.map((qa, idx) => (
                        <div key={`${qa.question}-${idx}`} className="text-sm">
                          <p className="text-slate-400 text-xs">{qa.question}</p>
                          <p className="text-slate-100 font-medium mt-0.5">{qa.answer}</p>
                        </div>
                      ))}
                    </div>

                    {/* Finder Confirmation Controls */}
                    {!isClosedByRecovery && isFinder && match.status === 'claim_submitted' && (
                      <div className="pt-3 border-t border-slate-800 flex flex-wrap gap-3">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleConfirm(match)}
                          className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-semibold text-sm px-5 transition-colors"
                        >
                          {isBusy ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4" />
                          )}
                          Confirm Ownership
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleReject(match)}
                          className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-rose-500/40 hover:bg-rose-500/15 disabled:opacity-60 text-rose-300 font-semibold text-sm px-4 transition-colors"
                        >
                          <XCircle className="w-4 h-4" />
                          Reject Claim
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {(isClosedByRecovery || match.status === 'claimed') && (
                  <div className="flex items-center justify-between gap-4 pt-1">
                    <p className="text-xs text-emerald-300">
                      {isClosedByRecovery
                        ? 'Item recovered and removed from active listings. Historical record preserved.'
                        : 'Ownership verified. Awaiting administrator hand-back confirmation in Recovery Tracking.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => onNavigate('recovery')}
                      className="min-h-[40px] rounded-xl border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 font-semibold text-xs px-4 transition-colors"
                    >
                      {isClosedByRecovery ? 'View Recovery Record' : 'Track Recovery'}
                    </button>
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

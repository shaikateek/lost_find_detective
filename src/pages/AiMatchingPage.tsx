import { useState } from 'react';
import { ArrowRight, ImageOff, Loader2, MapPin, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import type { FoundItem, ItemMatch, LostReport, PageId, RecoveryRecord } from '../types/app';
import { formatCategoryLabel, formatStatusLabel, getStatusAccentClass } from '../lib/format';
import { filterActiveMatches, isLostReportActive } from '../lib/recoveryWorkflow';

interface AiMatchingPageProps {
  currentUserId: string;
  myLostReports: LostReport[];
  myFoundItems: FoundItem[];
  matches: ItemMatch[];
  recoveries: RecoveryRecord[];
  onRunAiMatch: (lostItem: LostReport) => Promise<void>;
  onNavigate: (page: PageId) => void;
}

export function AiMatchingPage({
  currentUserId,
  myLostReports,
  myFoundItems,
  matches,
  recoveries,
  onRunAiMatch,
  onNavigate,
}: AiMatchingPageProps) {
  const scannableReports = myLostReports.filter((r) => isLostReportActive(r));
  const activeMatches = filterActiveMatches(matches, recoveries, myLostReports, myFoundItems);
  const [selectedLostId, setSelectedLostId] = useState<string>(scannableReports[0]?.id ?? '');
  const [scanning, setScanning] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const effectiveLostId =
    scannableReports.some((r) => r.id === selectedLostId)
      ? selectedLostId
      : scannableReports[0]?.id || '';
  const selectedLost = scannableReports.find((r) => r.id === effectiveLostId);

  const handleRunScan = async () => {
    if (!selectedLost) return;
    setScanning(true);
    try {
      await onRunAiMatch(selectedLost);
    } finally {
      setScanning(false);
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
            AI Matching Results
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Gemini AI evaluates visual details, categories, and campus locations to surface likely
            matches and verification questions. Recovered items are automatically excluded.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('verification')}
          className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-cyan-500/35 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 font-semibold text-sm px-4 transition-colors"
        >
          Go to Verification
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* Scanner Control Panel */}
      <div className="rounded-2xl border border-slate-800 bg-[#0B1528] p-5 flex flex-col md:flex-row items-stretch md:items-end gap-4">
        <div className="flex-1 space-y-1.5">
          <label htmlFor="scan-lost-select" className="block text-sm font-medium text-slate-200">
            Run Gemini AI Scan for Active Lost Report
          </label>
          {scannableReports.length === 0 ? (
            <p className="text-sm text-slate-400">
              You have no active lost reports available for scanning. Recovered reports are
              automatically excluded from AI matching.
            </p>
          ) : (
            <select
              id="scan-lost-select"
              value={effectiveLostId}
              onChange={(e) => setSelectedLostId(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-800 bg-[#060D1A] px-3.5 text-sm text-slate-100 focus:outline-none focus:border-cyan-500"
            >
              {scannableReports.map((report) => (
                <option key={report.id} value={report.id}>
                  {report.itemName} ({formatCategoryLabel(report.category)} · {report.location})
                </option>
              ))}
            </select>
          )}
        </div>

        {scannableReports.length > 0 ? (
          <button
            type="button"
            onClick={handleRunScan}
            disabled={scanning || !selectedLost}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-60 text-slate-950 font-semibold text-sm px-5 transition-colors"
          >
            {scanning ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Scanning Inventory...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                Scan Campus Found Items
              </>
            )}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onNavigate('report-lost')}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm px-5 transition-colors"
          >
            Report Lost Item
          </button>
        )}
      </div>

      {/* Results List */}
      {activeMatches.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0B1528]/60 p-10 text-center space-y-2.5">
          <Sparkles className="w-8 h-8 text-cyan-400 mx-auto" />
          <h2 className="font-display font-semibold text-lg text-slate-100">
            No active AI matches
          </h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Select one of your active lost reports above and run a scan, or wait for new found
            items to be logged on campus. Recovered items are automatically excluded.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {activeMatches.map((match) => {
            const isOwner = match.lostOwnerId === currentUserId;
            const imgBroken = failedImages[match.id];

            return (
              <article
                key={match.id}
                className="rounded-2xl border border-slate-800 bg-[#0B1528] p-5 flex flex-col justify-between gap-4"
              >
                <div className="flex items-start gap-4">
                  <div className="w-20 h-20 rounded-xl bg-[#111E36] border border-slate-800 overflow-hidden shrink-0 flex items-center justify-center">
                    {match.foundImageUrl && !imgBroken ? (
                      <img
                        src={match.foundImageUrl}
                        alt={match.foundItemName}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImages((prev) => ({ ...prev, [match.id]: true }))
                        }
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ImageOff className="w-5 h-5 text-slate-500" aria-hidden="true" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-medium text-cyan-400">
                          {isOwner ? 'Possible Match for Your Lost Item' : 'Match on Item You Found'}
                        </p>
                        <h3 className="font-display font-semibold text-lg text-slate-100 truncate">
                          {match.foundItemName}
                        </h3>
                      </div>
                      <span className="tabular-nums shrink-0 px-2.5 py-1 rounded-md border border-cyan-500/30 bg-cyan-500/15 text-cyan-300 text-xs font-bold">
                        {match.score}% Match
                      </span>
                    </div>

                    <p className="text-xs text-slate-400 mt-1">
                      Lost report: <span className="text-slate-200">{match.lostItemName}</span>
                      {match.foundCategory ? ` · ${formatCategoryLabel(match.foundCategory)}` : ''}
                    </p>

                    {match.foundLocation && (
                      <p className="mt-1.5 text-xs text-slate-400 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                        <span>
                          Found at {match.foundLocation}
                          {match.foundKeptLocation ? ` · Kept at ${match.foundKeptLocation}` : ''}
                        </span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800/80 bg-[#060D1A] p-3.5 space-y-2">
                  <p className="text-xs font-semibold text-slate-300">AI Match Rationale</p>
                  <p className="text-sm text-slate-300 leading-relaxed">{match.reason}</p>
                  <p className="text-xs text-slate-500 pt-1">
                    {match.distinguishingQuestions.length} verification{' '}
                    {match.distinguishingQuestions.length === 1 ? 'question' : 'questions'} ready
                  </p>
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <span
                    className={`px-2.5 py-1 rounded-md border text-xs font-semibold ${getStatusAccentClass(
                      match.status
                    )}`}
                  >
                    {formatStatusLabel(match.status)}
                  </span>

                  <button
                    type="button"
                    onClick={() => onNavigate('verification')}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs px-4 transition-colors"
                  >
                    {match.status === 'pending' && isOwner
                      ? 'Claim & Answer Questions'
                      : match.status === 'claim_submitted' && !isOwner
                        ? 'Review & Confirm Claim'
                        : 'Open Verification'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </motion.div>
  );
}

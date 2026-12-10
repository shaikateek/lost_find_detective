import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  PackageCheck,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Tag,
} from 'lucide-react';
import { motion } from 'motion/react';
import { ItemPreviewCard } from '../components/ItemPreviewCard';
import {
  ITEM_CATEGORIES,
  type FoundItem,
  type ItemMatch,
  type LostReport,
  type PageId,
  type RecoveryRecord,
} from '../types/app';
import {
  formatCategoryLabel,
  formatDisplayDate,
  formatStatusLabel,
  getStatusAccentClass,
} from '../lib/format';
import {
  filterActiveMatches,
  isFoundItemActive,
  isFoundItemReturned,
  isLostReportActive,
  isLostReportRecovered,
} from '../lib/recoveryWorkflow';

interface StudentDashboardPageProps {
  myLostReports: LostReport[];
  myFoundItems: FoundItem[];
  foundItems: FoundItem[];
  matches: ItemMatch[];
  recoveries: RecoveryRecord[];
  loading: boolean;
  onRefresh: () => void;
  onNavigate: (page: PageId) => void;
  onRunAiMatch: (lostItem: LostReport) => Promise<void>;
}

export function StudentDashboardPage({
  myLostReports,
  myFoundItems,
  foundItems,
  matches,
  recoveries,
  loading,
  onRefresh,
  onNavigate,
  onRunAiMatch,
}: StudentDashboardPageProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [activeTab, setActiveTab] = useState<'lost' | 'found' | 'recovered'>('lost');
  const [scanningId, setScanningId] = useState<string | null>(null);

  const activeLostReports = useMemo(
    () => myLostReports.filter((r) => isLostReportActive(r)),
    [myLostReports]
  );

  const activeFoundItems = useMemo(
    () => foundItems.filter((f) => isFoundItemActive(f)),
    [foundItems]
  );

  const recoveredLostReports = useMemo(
    () => myLostReports.filter((r) => isLostReportRecovered(r)),
    [myLostReports]
  );

  const recoveredFoundItems = useMemo(
    () => myFoundItems.filter((f) => isFoundItemReturned(f)),
    [myFoundItems]
  );

  const completedRecoveries = useMemo(
    () => recoveries.filter((r) => r.stage === 'completed'),
    [recoveries]
  );

  const activeMatches = useMemo(
    () => filterActiveMatches(matches, recoveries, myLostReports, myFoundItems),
    [matches, recoveries, myLostReports, myFoundItems]
  );

  const matchCountByLostId = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of activeMatches) {
      map.set(m.lostId, (map.get(m.lostId) ?? 0) + 1);
    }
    return map;
  }, [activeMatches]);

  const filteredLost = useMemo(() => {
    return activeLostReports.filter((item) => {
      const catOk = selectedCategory === 'all' || item.category === selectedCategory;
      const q = searchTerm.trim().toLowerCase();
      const textOk =
        !q ||
        item.itemName.toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q) ||
        item.color.toLowerCase().includes(q);
      return catOk && textOk;
    });
  }, [activeLostReports, selectedCategory, searchTerm]);

  const filteredFound = useMemo(() => {
    return activeFoundItems.filter((item) => {
      const catOk = selectedCategory === 'all' || item.category === selectedCategory;
      const q = searchTerm.trim().toLowerCase();
      const textOk =
        !q ||
        item.itemName.toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q) ||
        item.keptLocation.toLowerCase().includes(q) ||
        item.color.toLowerCase().includes(q);
      return catOk && textOk;
    });
  }, [activeFoundItems, selectedCategory, searchTerm]);

  const totalRecoveredCount = Math.max(
    completedRecoveries.length,
    recoveredLostReports.length + recoveredFoundItems.length
  );

  const handleScan = async (lost: LostReport) => {
    setScanningId(lost.id);
    try {
      await onRunAiMatch(lost);
    } finally {
      setScanningId(null);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="space-y-6"
    >
      {/* Header & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-slate-50">
            Student Dashboard
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Monitor active lost reports, browse campus found items, and track confirmed recoveries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-[#0B1528] hover:border-slate-700 px-3.5 text-sm font-medium text-slate-200 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 text-cyan-400 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => onNavigate('report-lost')}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm px-4 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Report Lost Item
          </button>
          <button
            type="button"
            onClick={() => onNavigate('report-found')}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-cyan-500/35 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 font-semibold text-sm px-4 transition-colors"
          >
            <Tag className="w-4 h-4" />
            Report Found Item
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-800 bg-[#0B1528] p-4">
          <p className="text-xs font-medium text-slate-400">Active Lost Reports</p>
          <p className="mt-1.5 text-2xl font-display font-bold text-slate-100 tabular-nums">
            {activeLostReports.length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-[#0B1528] p-4">
          <p className="text-xs font-medium text-slate-400">Active Found Items</p>
          <p className="mt-1.5 text-2xl font-display font-bold text-cyan-400 tabular-nums">
            {activeFoundItems.length}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('ai-matching')}
          className="rounded-2xl border border-slate-800 bg-[#0B1528] hover:border-cyan-500/40 p-4 text-left transition-colors"
        >
          <p className="text-xs font-medium text-slate-400">AI Match Candidates</p>
          <p className="mt-1.5 text-2xl font-display font-bold text-slate-100 tabular-nums">
            {activeMatches.length}
          </p>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('recovery')}
          className="rounded-2xl border border-slate-800 bg-[#0B1528] hover:border-emerald-500/40 p-4 text-left transition-colors"
        >
          <p className="text-xs font-medium text-slate-400">Items Recovered</p>
          <p className="mt-1.5 text-2xl font-display font-bold text-emerald-400 tabular-nums">
            {totalRecoveredCount}
          </p>
        </button>
      </div>

      {/* Visible Recovery Status Panel */}
      {recoveries.length > 0 && (
        <section
          aria-label="Recovery status summary"
          className="rounded-2xl border border-slate-800 bg-[#0B1528] p-5 space-y-3.5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <PackageCheck className="w-5 h-5 text-emerald-400 shrink-0" />
              <h2 className="font-display font-semibold text-base text-slate-100">
                Your Recovery Status
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('recovery')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-400 hover:text-cyan-300"
            >
              Open Recovery Tracking
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {recoveries.slice(0, 4).map((rec) => {
              const isDone = rec.stage === 'completed';
              return (
                <div
                  key={rec.id}
                  className="rounded-xl border border-slate-800 bg-[#060D1A] px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-100 truncate">{rec.itemName}</p>
                    <p className="text-xs text-slate-400 truncate mt-0.5">
                      {rec.pickupLocation}
                      {isDone && (rec.recoveredAt || rec.updatedAt)
                        ? ` · Recovered ${formatDisplayDate(rec.recoveredAt ?? rec.updatedAt)}`
                        : ''}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 px-2.5 py-1 rounded-md border text-[11px] font-semibold ${getStatusAccentClass(
                      rec.stage
                    )}`}
                  >
                    {isDone ? 'RECOVERED' : formatStatusLabel(rec.stage)}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Filter & View Switcher */}
      <div className="rounded-2xl border border-slate-800 bg-[#0B1528] p-4 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 bg-[#060D1A] p-1 rounded-xl border border-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab('lost')}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
              activeTab === 'lost'
                ? 'bg-cyan-500 text-slate-950'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            Active Lost ({filteredLost.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('found')}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
              activeTab === 'found'
                ? 'bg-cyan-500 text-slate-950'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            Active Found ({filteredFound.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('recovered')}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
              activeTab === 'recovered'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            Recovered ({recoveredLostReports.length + recoveredFoundItems.length})
          </button>
        </div>

        {activeTab !== 'recovered' && (
          <div className="flex flex-col sm:flex-row gap-2.5 flex-1 lg:max-w-lg">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search item, color, or location..."
                className="w-full min-h-[42px] rounded-xl border border-slate-800 bg-[#060D1A] pl-10 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
              />
            </div>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              aria-label="Filter by category"
              className="min-h-[42px] rounded-xl border border-slate-800 bg-[#060D1A] px-3 text-sm text-slate-200 focus:outline-none focus:border-cyan-500"
            >
              <option value="all">All Categories</option>
              {ITEM_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {formatCategoryLabel(cat)}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Lists */}
      {activeTab === 'lost' ? (
        filteredLost.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0B1528]/60 p-10 text-center space-y-3">
            <Sparkles className="w-8 h-8 text-cyan-400 mx-auto" />
            <h3 className="font-display font-semibold text-lg text-slate-100">
              No active lost reports
            </h3>
            <p className="text-sm text-slate-400 max-w-md mx-auto">
              Recovered items are moved out of active listings automatically. File a new lost item
              report if you misplaced something on campus.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('report-lost')}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm px-5 transition-colors"
            >
              Report Lost Item
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredLost.map((item) => {
              const count = matchCountByLostId.get(item.id) ?? 0;
              return (
                <ItemPreviewCard
                  key={item.id}
                  title={item.itemName}
                  category={item.category}
                  color={item.color}
                  brand={item.brand}
                  location={item.location}
                  dateLabel="Last seen"
                  dateValue={item.lastSeenAt}
                  status={item.status}
                  imageUrl={item.imageUrl}
                  description={item.description}
                  badgeText={count > 0 ? `${count} ${count === 1 ? 'Match' : 'Matches'}` : undefined}
                  actionLabel={
                    scanningId === item.id
                      ? 'Scanning with AI...'
                      : count > 0
                        ? 'View AI Matches'
                        : 'Run AI Match Scan'
                  }
                  onAction={() => {
                    if (count > 0) {
                      onNavigate('ai-matching');
                    } else {
                      void handleScan(item);
                    }
                  }}
                />
              );
            })}
          </div>
        )
      ) : activeTab === 'found' ? (
        filteredFound.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0B1528]/60 p-10 text-center space-y-3">
            <Tag className="w-8 h-8 text-cyan-400 mx-auto" />
            <h3 className="font-display font-semibold text-lg text-slate-100">
              No active found items match this filter
            </h3>
            <p className="text-sm text-slate-400 max-w-md mx-auto">
              Recovered items are excluded from active listings. Log a newly found item to help a
              fellow student.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('report-found')}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm px-5 transition-colors"
            >
              Report Found Item
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredFound.map((item) => (
              <ItemPreviewCard
                key={item.id}
                title={item.itemName}
                category={item.category}
                color={item.color}
                brand={item.brand}
                location={`Found at ${item.location}`}
                secondaryLocationLabel="Kept at"
                secondaryLocationValue={item.keptLocation}
                dateLabel="Logged"
                dateValue={item.createdAt}
                status={item.status}
                imageUrl={item.imageUrl}
                description={item.description}
                actionLabel="Check AI Matches"
                onAction={() => onNavigate('ai-matching')}
              />
            ))}
          </div>
        )
      ) : recoveredLostReports.length + recoveredFoundItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0B1528]/60 p-10 text-center space-y-2.5">
          <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
          <h3 className="font-display font-semibold text-lg text-slate-100">
            No recovered items yet
          </h3>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            When an administrator confirms final return of your lost or found item, it appears here
            as RECOVERED with its recovery timestamp.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {recoveredLostReports.map((item) => (
            <ItemPreviewCard
              key={`lost-${item.id}`}
              title={item.itemName}
              category={item.category}
              color={item.color}
              brand={item.brand}
              location={item.location}
              secondaryLocationLabel="Record type"
              secondaryLocationValue="Lost Report"
              dateLabel="Recovered"
              dateValue={item.recoveredAt ?? item.updatedAt}
              status="RECOVERED"
              imageUrl={item.imageUrl}
              description={item.description}
            />
          ))}
          {recoveredFoundItems.map((item) => (
            <ItemPreviewCard
              key={`found-${item.id}`}
              title={item.itemName}
              category={item.category}
              color={item.color}
              brand={item.brand}
              location={`Found at ${item.location}`}
              secondaryLocationLabel="Record type"
              secondaryLocationValue="Found Item"
              dateLabel="Returned"
              dateValue={item.recoveredAt ?? item.updatedAt}
              status={item.status === 'recovered' ? 'RECOVERED' : 'RETURNED'}
              imageUrl={item.imageUrl}
              description={item.description}
            />
          ))}
        </div>
      )}
    </motion.div>
  );
}

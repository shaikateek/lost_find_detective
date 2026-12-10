import { useState } from 'react';
import { Bell, CheckCheck, ExternalLink, Trash2 } from 'lucide-react';
import { motion } from 'motion/react';
import type { NotificationItem, PageId } from '../types/app';
import { formatDisplayDate } from '../lib/format';
import { countUnreadNotifications } from '../lib/notifications';

interface NotificationsPageProps {
  notifications: NotificationItem[];
  onMarkRead: (id: string) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onNavigate: (page: PageId) => void;
}

type NotificationFilter = 'all' | 'unread' | 'match' | 'claim' | 'recovery';

export function NotificationsPage({
  notifications,
  onMarkRead,
  onMarkAllRead,
  onDelete,
  onNavigate,
}: NotificationsPageProps) {
  const [filter, setFilter] = useState<NotificationFilter>('all');

  const unreadCount = countUnreadNotifications(notifications);
  const visible = notifications.filter((n) => {
    if (filter === 'unread') return !n.read;
    if (filter === 'match') return n.type === 'match';
    if (filter === 'claim') return n.type === 'claim' || n.type === 'confirmed';
    if (filter === 'recovery') return n.type === 'recovery';
    return true;
  });

  const destinationForType = (type: NotificationItem['type']): PageId => {
    switch (type) {
      case 'match':
        return 'ai-matching';
      case 'claim':
        return 'verification';
      case 'confirmed':
      case 'recovery':
        return 'recovery';
      default:
        return 'dashboard';
    }
  };

  const matchCount = notifications.filter((n) => n.type === 'match').length;
  const claimCount = notifications.filter(
    (n) => n.type === 'claim' || n.type === 'confirmed'
  ).length;
  const recoveryCount = notifications.filter((n) => n.type === 'recovery').length;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="space-y-6 max-w-4xl mx-auto"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="font-display font-bold text-2xl sm:text-3xl text-slate-50">
              Notifications
            </h1>
            {unreadCount > 0 && (
              <span className="tabular-nums px-2.5 py-0.5 rounded-md border border-cyan-500/40 bg-cyan-500/15 text-cyan-300 text-xs font-semibold">
                {unreadCount} Unread
              </span>
            )}
          </div>
          <p className="text-sm text-slate-400 mt-1">
            Real-time alerts for potential AI matches, reviewed ownership claims, and recovery
            approvals.
          </p>
        </div>

        <button
          type="button"
          disabled={unreadCount === 0}
          onClick={() => void onMarkAllRead()}
          className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-[#0B1528] hover:border-cyan-500/40 disabled:opacity-50 text-slate-200 text-sm font-medium px-4 transition-colors"
        >
          <CheckCheck className="w-4 h-4 text-cyan-400" />
          Mark All Read ({unreadCount})
        </button>
      </div>

      <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-800 bg-[#0B1528] p-1">
        {(
          [
            ['all', `All (${notifications.length})`],
            ['unread', `Unread (${unreadCount})`],
            ['match', `Matches (${matchCount})`],
            ['claim', `Claims (${claimCount})`],
            ['recovery', `Recoveries (${recoveryCount})`],
          ] as [NotificationFilter, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setFilter(id)}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
              filter === id ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0B1528]/60 p-10 text-center space-y-2.5">
          <Bell className="w-8 h-8 text-cyan-400 mx-auto" />
          <h2 className="font-display font-semibold text-lg text-slate-100">
            {filter === 'unread' ? 'All caught up' : 'No notifications in this view'}
          </h2>
          <p className="text-sm text-slate-400">
            Alerts appear automatically when potential matches, claim reviews, or recoveries occur.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((item) => (
            <div
              key={item.id}
              className={`rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                item.read
                  ? 'border-slate-800 bg-[#0B1528]'
                  : 'border-cyan-500/40 bg-[#0F1E38]'
              }`}
            >
              <div className="space-y-1 flex-1 min-w-0">
                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
                    {item.type}
                  </span>
                  {!item.read && (
                    <span className="text-[11px] font-semibold text-cyan-300">· Unread</span>
                  )}
                  <span className="text-xs text-slate-500 tabular-nums">
                    · {formatDisplayDate(item.createdAt)}
                  </span>
                </div>
                <h3 className="font-display font-semibold text-base text-slate-100">
                  {item.title}
                </h3>
                <p className="text-sm text-slate-300 leading-relaxed">{item.message}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    if (!item.read) await onMarkRead(item.id);
                    onNavigate(destinationForType(item.type));
                  }}
                  className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/30 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 text-xs font-semibold px-3.5 transition-colors"
                >
                  Open
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
                {!item.read && (
                  <button
                    type="button"
                    onClick={() => void onMarkRead(item.id)}
                    className="min-h-[42px] rounded-xl border border-slate-700 hover:bg-slate-800 text-slate-300 text-xs font-medium px-3 transition-colors"
                  >
                    Mark Read
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void onDelete(item.id)}
                  aria-label="Delete notification"
                  className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl border border-slate-800 hover:border-rose-500/40 hover:bg-rose-500/10 text-slate-400 hover:text-rose-300 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </motion.div>
  );
}

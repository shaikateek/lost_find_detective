export function formatDisplayDate(input?: unknown): string {
  if (!input) return 'Recently';

  let parsed: Date | null = null;
  if (typeof input === 'string' || typeof input === 'number') {
    const d = new Date(input);
    if (!Number.isNaN(d.getTime())) parsed = d;
  } else if (typeof input === 'object' && input !== null) {
    const maybeTs = input as { toDate?: () => Date; seconds?: number };
    if (typeof maybeTs.toDate === 'function') {
      parsed = maybeTs.toDate();
    } else if (typeof maybeTs.seconds === 'number') {
      parsed = new Date(maybeTs.seconds * 1000);
    }
  }

  if (!parsed || Number.isNaN(parsed.getTime())) {
    return typeof input === 'string' ? input : 'Recently';
  }

  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(parsed);
}

export function formatCategoryLabel(category: string): string {
  if (!category) return 'Other';
  if (category.toLowerCase() === 'id card') return 'ID Card';
  return category.charAt(0).toUpperCase() + category.slice(1);
}

export function formatStatusLabel(status: string): string {
  if (!status) return 'Open';
  const low = status.toLowerCase();
  if (low === 'recovered') return 'RECOVERED';
  if (low === 'returned') return 'RETURNED';
  return status.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function getStatusAccentClass(status: string): string {
  switch (status.toLowerCase()) {
    case 'claimed':
    case 'recovered':
    case 'returned':
    case 'completed':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
    case 'matched':
    case 'claim_submitted':
    case 'verified':
    case 'pickup_scheduled':
      return 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30';
    case 'handed_over':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
    case 'rejected':
    case 'archived':
      return 'bg-rose-500/15 text-rose-300 border-rose-500/30';
    default:
      return 'bg-slate-800 text-slate-300 border-slate-700';
  }
}

import { useState } from 'react';
import { ImageOff, MapPin } from 'lucide-react';
import {
  formatCategoryLabel,
  formatDisplayDate,
  formatStatusLabel,
  getStatusAccentClass,
} from '../lib/format';

interface ItemPreviewCardProps {
  title: string;
  category: string;
  color: string;
  brand?: string;
  location: string;
  secondaryLocationLabel?: string;
  secondaryLocationValue?: string;
  dateLabel?: string;
  dateValue?: unknown;
  status: string;
  imageUrl?: string;
  description?: string;
  badgeText?: string;
  onAction?: () => void;
  actionLabel?: string;
}

export function ItemPreviewCard({
  title,
  category,
  color,
  brand,
  location,
  secondaryLocationLabel,
  secondaryLocationValue,
  dateLabel,
  dateValue,
  status,
  imageUrl,
  description,
  badgeText,
  onAction,
  actionLabel,
}: ItemPreviewCardProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <article className="rounded-2xl border border-slate-800 bg-[#0B1528] hover:border-slate-700 transition-colors overflow-hidden flex flex-col">
      <div className="aspect-[16/9] w-full bg-[#111E36] relative overflow-hidden border-b border-slate-800/80">
        {imageUrl && !imgError ? (
          <img
            src={imageUrl}
            alt={title}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-slate-500">
            <ImageOff className="w-6 h-6" aria-hidden="true" />
            <span className="text-xs font-medium">{formatCategoryLabel(category)}</span>
          </div>
        )}
        <div className="absolute top-3 right-3">
          <span
            className={`inline-flex items-center px-2.5 py-1 rounded-md border text-[11px] font-semibold backdrop-blur-md ${getStatusAccentClass(
              status
            )}`}
          >
            {formatStatusLabel(status)}
          </span>
        </div>
      </div>

      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div>
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-display font-semibold text-base text-slate-100 leading-snug line-clamp-1">
              {title}
            </h3>
            {badgeText && (
              <span className="shrink-0 text-xs font-semibold text-cyan-400 tabular-nums">
                {badgeText}
              </span>
            )}
          </div>

          <p className="mt-1 text-xs text-slate-400">
            {formatCategoryLabel(category)} · {color}
            {brand ? ` · ${brand}` : ''}
          </p>

          {description && (
            <p className="mt-2.5 text-sm text-slate-300 line-clamp-2 leading-relaxed">
              {description}
            </p>
          )}
        </div>

        <div className="pt-3 border-t border-slate-800/80 space-y-1.5 text-xs text-slate-400">
          <div className="flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span className="truncate">{location}</span>
          </div>
          {secondaryLocationValue && (
            <p className="text-slate-400 truncate">
              <span className="text-slate-500">{secondaryLocationLabel}: </span>
              {secondaryLocationValue}
            </p>
          )}
          {dateValue !== undefined && (
            <p className="text-slate-500 tabular-nums">
              {dateLabel ? `${dateLabel}: ` : ''}
              {formatDisplayDate(dateValue)}
            </p>
          )}

          {onAction && actionLabel && (
            <button
              type="button"
              onClick={onAction}
              className="mt-2 w-full min-h-[44px] rounded-xl border border-cyan-500/30 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 font-semibold text-xs transition-colors"
            >
              {actionLabel}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

import { useState, type FormEvent } from 'react';
import { ArrowLeft, Loader2, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import { PhotoDropzone } from '../components/PhotoDropzone';
import { ITEM_CATEGORIES, type PageId } from '../types/app';
import { formatCategoryLabel } from '../lib/format';

interface ReportLostPageProps {
  onSubmitLost: (input: {
    itemName: string;
    category: string;
    color: string;
    brand?: string;
    description: string;
    location: string;
    lastSeenAt: string;
    imageUrl?: string;
  }) => Promise<void>;
  onNavigate: (page: PageId) => void;
  onErrorToast: (title: string, description?: string) => void;
}

export function ReportLostPage({
  onSubmitLost,
  onNavigate,
  onErrorToast,
}: ReportLostPageProps) {
  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState<string>('ID card');
  const [color, setColor] = useState('');
  const [brand, setBrand] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [lastSeenAt, setLastSeenAt] = useState(() => {
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    return now.toISOString().slice(0, 16);
  });
  const [imageUrl, setImageUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!itemName.trim() || !color.trim() || !description.trim() || !location.trim()) {
      onErrorToast('Missing required fields', 'Please fill in item name, color, description, and location.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmitLost({
        itemName: itemName.trim(),
        category,
        color: color.trim(),
        brand: brand.trim() || undefined,
        description: description.trim(),
        location: location.trim(),
        lastSeenAt: lastSeenAt || new Date().toISOString(),
        imageUrl: imageUrl || undefined,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="max-w-3xl mx-auto space-y-6"
    >
      <div className="flex items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-cyan-300 mb-2 min-h-[36px]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Dashboard
          </button>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-slate-50">
            Report Lost Item
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Provide clear details. When submitted, Gemini AI immediately scans reported found
            items for matches.
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-800 bg-[#0B1528] p-5 sm:p-7 space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="lost-name" className="block text-sm font-medium text-slate-200">
              Item Name <span className="text-cyan-400">*</span>
            </label>
            <input
              id="lost-name"
              type="text"
              required
              maxLength={120}
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder="e.g. MacBook Pro 14-inch"
              className="w-full min-h-[44px] rounded-xl border border-slate-800 bg-[#060D1A] px-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="lost-category" className="block text-sm font-medium text-slate-200">
              Category <span className="text-cyan-400">*</span>
            </label>
            <select
              id="lost-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-800 bg-[#060D1A] px-3.5 text-sm text-slate-100 focus:outline-none focus:border-cyan-500"
            >
              {ITEM_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {formatCategoryLabel(cat)}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="lost-color" className="block text-sm font-medium text-slate-200">
              Primary Color <span className="text-cyan-400">*</span>
            </label>
            <input
              id="lost-color"
              type="text"
              required
              maxLength={60}
              value={color}
              onChange={(e) => setColor(e.target.value)}
              placeholder="e.g. Space Black"
              className="w-full min-h-[44px] rounded-xl border border-slate-800 bg-[#060D1A] px-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="lost-brand" className="block text-sm font-medium text-slate-200">
              Brand <span className="text-slate-500 font-normal">(optional)</span>
            </label>
            <input
              id="lost-brand"
              type="text"
              maxLength={80}
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              placeholder="e.g. Apple, Herschel, Yeti"
              className="w-full min-h-[44px] rounded-xl border border-slate-800 bg-[#060D1A] px-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="lost-location" className="block text-sm font-medium text-slate-200">
              Last Seen Location <span className="text-cyan-400">*</span>
            </label>
            <input
              id="lost-location"
              type="text"
              required
              maxLength={160}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Science Library 2nd Floor"
              className="w-full min-h-[44px] rounded-xl border border-slate-800 bg-[#060D1A] px-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="lost-datetime" className="block text-sm font-medium text-slate-200">
              Date & Time Last Seen <span className="text-cyan-400">*</span>
            </label>
            <input
              id="lost-datetime"
              type="datetime-local"
              required
              value={lastSeenAt}
              onChange={(e) => setLastSeenAt(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-800 bg-[#060D1A] px-3.5 text-sm text-slate-100 focus:outline-none focus:border-cyan-500"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="lost-desc" className="block text-sm font-medium text-slate-200">
            Description & Distinguishing Clues <span className="text-cyan-400">*</span>
          </label>
          <textarea
            id="lost-desc"
            required
            rows={4}
            maxLength={1000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Include stickers, protective case details, keychains, or anything that helps prove ownership."
            className="w-full rounded-xl border border-slate-800 bg-[#060D1A] p-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
          />
        </div>

        <PhotoDropzone
          imageUrl={imageUrl}
          onUploaded={setImageUrl}
          onError={(msg) => onErrorToast('Upload failed', msg)}
        />

        <div className="pt-2 flex flex-col sm:flex-row items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="w-full sm:w-auto min-h-[46px] rounded-xl border border-slate-700 hover:bg-slate-800 text-slate-200 text-sm font-medium px-5 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="w-full sm:w-auto min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-60 text-slate-950 font-semibold text-sm px-6 transition-colors"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Saving & Scanning...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                Submit Lost Report & Run AI Match
              </>
            )}
          </button>
        </div>
      </form>
    </motion.div>
  );
}

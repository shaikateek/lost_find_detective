import { useRef, useState, type ChangeEvent } from 'react';
import { Loader2, Trash2, UploadCloud } from 'lucide-react';
import { uploadItemPhoto } from '../lib/firestoreService';
import { formatFileSize } from '../lib/format';

interface PhotoDropzoneProps {
  imageUrl: string;
  onUploaded: (url: string) => void;
  onError: (msg: string) => void;
}

export function PhotoDropzone({ imageUrl, onUploaded, onError }: PhotoDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [fileMeta, setFileMeta] = useState<string>('');

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      onError('Please choose an image file (JPG, PNG, WebP, or GIF).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      onError('Image must be 5 MB or smaller.');
      return;
    }

    setUploading(true);
    try {
      const url = await uploadItemPhoto(file);
      setFileMeta(`${file.name} (${formatFileSize(file.size)})`);
      onUploaded(url);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-slate-200">
        Item Photo <span className="text-slate-500 font-normal">(optional, max 5 MB)</span>
      </label>

      {imageUrl ? (
        <div className="rounded-xl border border-slate-800 bg-[#111E36] p-3 flex items-center gap-4">
          <img
            src={imageUrl}
            alt="Uploaded item preview"
            referrerPolicy="no-referrer"
            className="w-20 h-20 rounded-lg object-cover border border-slate-700 shrink-0"
          />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-slate-100 truncate">
              {fileMeta || 'Photo attached'}
            </p>
            <p className="text-xs text-cyan-400 mt-0.5">Uploaded securely</p>
          </div>
          <button
            type="button"
            onClick={() => {
              onUploaded('');
              setFileMeta('');
            }}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-slate-700 hover:border-rose-500/40 hover:bg-rose-500/10 text-slate-400 hover:text-rose-300 transition-colors"
            aria-label="Remove uploaded photo"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="w-full min-h-[120px] rounded-xl border border-dashed border-slate-700 hover:border-cyan-500/60 bg-[#081020] hover:bg-[#0F1B33] transition-colors flex flex-col items-center justify-center gap-2 p-4 text-center"
        >
          {uploading ? (
            <>
              <Loader2 className="w-6 h-6 text-cyan-400 animate-spin" />
              <span className="text-sm font-medium text-slate-200">Uploading photo...</span>
            </>
          ) : (
            <>
              <UploadCloud className="w-6 h-6 text-cyan-400" />
              <span className="text-sm font-medium text-slate-200">
                Tap to upload an image
              </span>
              <span className="text-xs text-slate-500">JPG, PNG, WebP, or GIF up to 5 MB</span>
            </>
          )}
        </button>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
      />
    </div>
  );
}
